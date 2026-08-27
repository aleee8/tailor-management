import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { authMiddleware } from "./middleware/auth";

const app: Express = express();

// Replit terminates TLS at a proxy, so without this req.ip is the proxy hop and
// the login throttle in routes/auth.ts would bucket every user together.
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
const allowedOrigin = process.env["FRONTEND_ORIGIN"]
  ? process.env["FRONTEND_ORIGIN"].split(",").map(o => o.trim())
  : true; // dev fallback — restrict via FRONTEND_ORIGIN env var in production
app.use(cors({ credentials: true, origin: allowedOrigin }));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", authMiddleware);
app.use("/api", router);

// Express 5 forwards a rejected async handler here. Without this, failures
// leave as an HTML "Internal Server Error" page that the Arabic UI cannot parse,
// and the underlying reason never reaches the logs — a driver error wraps the
// real fault in `cause`, which pino's default serializer drops.
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const causes: string[] = [];
  for (let c = err?.cause, depth = 0; c && depth < 5; c = c.cause, depth++) {
    causes.push(`${c.code ? c.code + ": " : ""}${c.message ?? String(c)}`);
  }
  logger.error({ err, causes, code: err?.code }, "Unhandled request error");
  if (res.headersSent) return;
  res.status(500).json({ error: "خطأ في الخادم" });
});

export default app;
