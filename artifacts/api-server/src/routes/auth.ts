import { Router } from "express";
import { timingSafeEqual } from "crypto";
import { createSession, deleteSession, getSession } from "../lib/sessions";

const router = Router();

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  // timingSafeEqual throws on length mismatch, so pad to a common length first —
  // otherwise the length check itself would leak timing information.
  if (bufA.length !== bufB.length) {
    const padded = Buffer.alloc(bufA.length);
    timingSafeEqual(bufA, padded);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

const ADMIN_PASSWORD     = process.env["ADMIN_PASSWORD"];
const RECEPTION_PASSWORD = process.env["RECEPTION_PASSWORD"];
const WORKER_PASSWORD    = process.env["WORKER_PASSWORD"];
const DELIVERY_PASSWORD  = process.env["DELIVERY_PASSWORD"];

// Guessable fallbacks are only ever acceptable on a local machine. The previous
// check keyed on NODE_ENV === "production", but the Replit run script sets
// NODE_ENV=development, so a publicly-reachable deployment silently ran with the
// passwords "admin"/"reception"/"worker". Default to refusing to start instead,
// and require an explicit opt-in for local dev.
const ALLOW_DEFAULT_PASSWORDS = process.env["ALLOW_DEFAULT_PASSWORDS"] === "true";

const missing = [
  !ADMIN_PASSWORD     && "ADMIN_PASSWORD",
  !RECEPTION_PASSWORD && "RECEPTION_PASSWORD",
  !WORKER_PASSWORD    && "WORKER_PASSWORD",
  !DELIVERY_PASSWORD  && "DELIVERY_PASSWORD",
].filter(Boolean);

if (missing.length) {
  if (!ALLOW_DEFAULT_PASSWORDS) {
    console.error(
      `[auth] FATAL: missing ${missing.join(", ")}. Set them in Replit Secrets and restart. ` +
      `To run locally with insecure defaults, set ALLOW_DEFAULT_PASSWORDS=true.`
    );
    process.exit(1);
  }
  console.warn(`[auth] INSECURE: using default passwords for ${missing.join(", ")} — local development only.`);
}

const _ADMIN_PASSWORD     = ADMIN_PASSWORD     ?? "admin";
const _RECEPTION_PASSWORD = RECEPTION_PASSWORD ?? "reception";
const _WORKER_PASSWORD    = WORKER_PASSWORD    ?? "worker";
const _DELIVERY_PASSWORD  = DELIVERY_PASSWORD  ?? "delivery";

function extractToken(req: any): string | undefined {
  const auth = req.headers.authorization as string | undefined;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  return req.cookies?.sid as string | undefined;
}

// Brute-force throttle. /auth/login is public and only guards four shared
// passwords, so unlimited guessing would crack it quickly. Tracks failures per
// client and locks that client out briefly once they pile up.
const MAX_FAILURES = 8;
const LOCKOUT_MS = 10 * 60 * 1000;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;

type Attempt = { failures: number; firstFailureAt: number; lockedUntil: number };
const attempts = new Map<string, Attempt>();

function clientKey(req: any): string {
  // Behind Replit's proxy req.ip needs `trust proxy` (set in app.ts) to be the
  // real client rather than the proxy hop.
  return req.ip ?? "unknown";
}

function checkLockout(key: string): number {
  const a = attempts.get(key);
  if (!a) return 0;
  if (a.lockedUntil > Date.now()) return Math.ceil((a.lockedUntil - Date.now()) / 1000);
  // Lockout elapsed, or the failure window rolled over — start fresh.
  if (a.lockedUntil || Date.now() - a.firstFailureAt > FAILURE_WINDOW_MS) attempts.delete(key);
  return 0;
}

function recordFailure(key: string): void {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a) {
    attempts.set(key, { failures: 1, firstFailureAt: now, lockedUntil: 0 });
    return;
  }
  a.failures += 1;
  if (a.failures >= MAX_FAILURES) {
    a.lockedUntil = now + LOCKOUT_MS;
    a.failures = 0;
    a.firstFailureAt = now;
  }
}

// Keep the attempts map from growing without bound on a long-running server.
setInterval(() => {
  const now = Date.now();
  for (const [key, a] of attempts) {
    if (a.lockedUntil < now && now - a.firstFailureAt > FAILURE_WINDOW_MS) attempts.delete(key);
  }
}, 10 * 60 * 1000).unref();

const ROLE_PASSWORDS: Array<{ role: "admin" | "reception" | "worker" | "delivery"; password: string }> = [
  { role: "admin",     password: _ADMIN_PASSWORD },
  { role: "reception", password: _RECEPTION_PASSWORD },
  { role: "worker",    password: _WORKER_PASSWORD },
  { role: "delivery",  password: _DELIVERY_PASSWORD },
];

// POST /auth/login
router.post("/auth/login", async (req, res) => {
  const key = clientKey(req);
  const retryAfter = checkLockout(key);
  if (retryAfter) {
    res.status(429).json({ error: `محاولات كثيرة. حاول مجدداً بعد ${Math.ceil(retryAfter / 60)} دقيقة` });
    return;
  }

  const { password } = req.body ?? {};

  if (typeof password !== "string" || !password.trim()) {
    res.status(400).json({ error: "يجب إرسال كلمة المرور" });
    return;
  }

  const p = password.trim();

  // Compare against every role rather than short-circuiting, so response time
  // doesn't reveal which password matched.
  let matched: (typeof ROLE_PASSWORDS)[number] | null = null;
  for (const candidate of ROLE_PASSWORDS) {
    if (safeCompare(p, candidate.password)) matched = matched ?? candidate;
  }

  if (!matched) {
    recordFailure(key);
    res.status(401).json({ error: "كلمة المرور غير صحيحة" });
    return;
  }

  attempts.delete(key);
  const token = await createSession({ role: matched.role });
  res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
  res.json({ role: matched.role, token });
});

// POST /auth/logout
router.post("/auth/logout", async (req, res) => {
  const token = extractToken(req);
  if (token) await deleteSession(token);
  res.clearCookie("sid");
  res.status(204).send();
});

// GET /auth/me
router.get("/auth/me", async (req, res) => {
  const token = extractToken(req);
  if (!token) { res.status(401).json({ error: "Not authenticated" }); return; }
  const session = await getSession(token);
  if (!session) { res.clearCookie("sid"); res.status(401).json({ error: "Session expired" }); return; }
  res.json(session);
});

export default router;
