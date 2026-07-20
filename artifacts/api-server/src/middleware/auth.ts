import { Request, Response, NextFunction } from "express";
import { getSession, SessionData } from "../lib/sessions";

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      sessionData?: SessionData;
    }
  }
}

// Paths that need no session at all
const PUBLIC: Array<{ method: string; path: string | RegExp }> = [
  { method: "POST", path: "/auth/login" },
  { method: "POST", path: "/auth/logout" },
  { method: "GET",  path: "/auth/me" },
  { method: "GET",  path: "/healthz" },
];

// Paths a worker session may access (their own data only)
const WORKER_ALLOWED: Array<{ method: string; pathPattern: RegExp; checkId?: "path" | "workerIdQuery" }> = [
  // GET /workers/:id  — must match session.workerId
  { method: "GET",   pathPattern: /^\/workers\/(\d+)$/,         checkId: "path" },
  // GET /workers/:id/orders — must match session.workerId
  { method: "GET",   pathPattern: /^\/workers\/(\d+)\/orders$/, checkId: "path" },
  // GET /worker-hours?workerId=X — must match session.workerId
  { method: "GET",   pathPattern: /^\/worker-hours$/,           checkId: "workerIdQuery" },
  // PATCH /orders/:id — worker can toggle status (guarded further in route)
  { method: "PATCH", pathPattern: /^\/orders\/\d+$/  },
];

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const { method, path } = req;

  // ── Public routes ──
  if (PUBLIC.some(p => p.method === method && (typeof p.path === "string" ? p.path === path : p.path.test(path)))) {
    return next();
  }

  // ── Read session ──
  const token = req.cookies?.sid as string | undefined;
  const session = token ? getSession(token) : null;

  if (!session) {
    return res.status(401).json({ error: "يجب تسجيل الدخول أولاً" });
  }

  req.sessionData = session;

  // ── Admin: unrestricted ──
  if (session.role === "admin") return next();

  // ── Worker: only their own endpoints ──
  for (const rule of WORKER_ALLOWED) {
    if (rule.method !== method) continue;
    const m = path.match(rule.pathPattern);
    if (!m) continue;

    if (rule.checkId === "path") {
      const pathId = parseInt(m[1], 10);
      if (pathId !== session.workerId) {
        return res.status(403).json({ error: "ممنوع" });
      }
    }

    if (rule.checkId === "workerIdQuery") {
      const qId = parseInt(req.query.workerId as string, 10);
      if (qId !== session.workerId) {
        return res.status(403).json({ error: "ممنوع" });
      }
    }

    return next();
  }

  return res.status(403).json({ error: "ممنوع — للمدير فقط" });
}
