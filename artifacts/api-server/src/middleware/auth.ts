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

/** Extract token from Authorization: Bearer header OR cookie */
function extractToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  return req.cookies?.sid as string | undefined;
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
  { method: "GET",   pathPattern: /^\/workers\/(\d+)$/,         checkId: "path" },
  { method: "GET",   pathPattern: /^\/workers\/(\d+)\/orders$/, checkId: "path" },
  { method: "GET",   pathPattern: /^\/worker-hours$/,           checkId: "workerIdQuery" },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/status$/ },
  { method: "GET",   pathPattern: /^\/orders\/scan\/.+$/ },
];

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const { method, path } = req;

  // ── Public routes ──
  if (PUBLIC.some(p => p.method === method && (typeof p.path === "string" ? p.path === path : p.path.test(path)))) {
    return next();
  }

  // ── Read session (Bearer header takes priority over cookie) ──
  const token = extractToken(req);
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
