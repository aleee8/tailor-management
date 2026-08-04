import { Request, Response, NextFunction } from "express";
import { getSession, SessionData } from "../lib/sessions";

declare global {
  namespace Express {
    interface Request { sessionData?: SessionData; }
  }
}

function extractToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  return req.cookies?.sid as string | undefined;
}

// Public — no session needed
const PUBLIC: Array<{ method: string; path: string }> = [
  { method: "POST", path: "/auth/login" },
  { method: "POST", path: "/auth/logout" },
  { method: "GET",  path: "/auth/me" },
  { method: "GET",  path: "/healthz" },
];

// Reception can access
const RECEPTION_ALLOWED: Array<{ method: string; pathPattern: RegExp }> = [
  { method: "GET",   pathPattern: /^\/orders.*/ },
  { method: "POST",  pathPattern: /^\/orders$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/price$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/status$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/assign$/ },
  { method: "GET",   pathPattern: /^\/customers.*/ },
  { method: "POST",  pathPattern: /^\/customers$/ },
  { method: "PATCH", pathPattern: /^\/customers\/\d+$/ },
  { method: "GET",   pathPattern: /^\/workers$/ },
  { method: "POST",  pathPattern: /^\/payments$/ },
  { method: "GET",   pathPattern: /^\/dashboard\/.*/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/delivery$/ },
];

// Delivery (shared account) can access — brings orders back and forth, reports
// collections for orders handed to them, without seeing the whole order book
const DELIVERY_ALLOWED: Array<{ method: string; pathPattern: RegExp }> = [
  { method: "GET",   pathPattern: /^\/orders.*/ },
  { method: "POST",  pathPattern: /^\/orders$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/confirm-delivery$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/status$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/assign$/ },
  { method: "GET",   pathPattern: /^\/customers.*/ },
  { method: "POST",  pathPattern: /^\/customers$/ },
  { method: "GET",   pathPattern: /^\/workers$/ },
];

// Worker (shared account) can access
const WORKER_ALLOWED: Array<{ method: string; pathPattern: RegExp }> = [
  { method: "GET",   pathPattern: /^\/orders.*/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/status$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/assign$/ },
  { method: "PATCH", pathPattern: /^\/orders\/\d+\/price$/ },
  { method: "GET",   pathPattern: /^\/workers$/ },
  // Needed by /worker/:id (the worker-portal page opened by scanning a worker's own barcode)
  { method: "GET",   pathPattern: /^\/workers\/\d+$/ },
  { method: "GET",   pathPattern: /^\/workers\/\d+\/orders$/ },
  { method: "GET",   pathPattern: /^\/worker-hours.*/ },
];

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const { method, path } = req;

  // Public routes
  if (PUBLIC.some(p => p.method === method && p.path === path)) return next();

  const token = extractToken(req);
  const session = token ? await getSession(token) : null;
  if (!session) return res.status(401).json({ error: "يجب تسجيل الدخول أولاً" });

  req.sessionData = session;

  // Admin: unrestricted
  if (session.role === "admin") return next();

  // Reception
  if (session.role === "reception") {
    if (RECEPTION_ALLOWED.some(r => r.method === method && r.pathPattern.test(path))) return next();
    return res.status(403).json({ error: "ممنوع" });
  }

  // Worker (shared)
  if (session.role === "worker") {
    if (WORKER_ALLOWED.some(r => r.method === method && r.pathPattern.test(path))) return next();
    return res.status(403).json({ error: "ممنوع" });
  }

  // Delivery (shared)
  if (session.role === "delivery") {
    if (DELIVERY_ALLOWED.some(r => r.method === method && r.pathPattern.test(path))) return next();
    return res.status(403).json({ error: "ممنوع" });
  }

  return res.status(403).json({ error: "ممنوع" });
}
