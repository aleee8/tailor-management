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

if (!ADMIN_PASSWORD || !RECEPTION_PASSWORD || !WORKER_PASSWORD || !DELIVERY_PASSWORD) {
  if (process.env["NODE_ENV"] === "production") {
    console.error("[auth] FATAL: ADMIN_PASSWORD, RECEPTION_PASSWORD, WORKER_PASSWORD, and DELIVERY_PASSWORD must be set in production. Set them in Replit Secrets and restart.");
    process.exit(1);
  }
  if (!ADMIN_PASSWORD)     console.warn("[auth] ADMIN_PASSWORD not set — using default 'admin'");
  if (!RECEPTION_PASSWORD) console.warn("[auth] RECEPTION_PASSWORD not set — using default 'reception'");
  if (!WORKER_PASSWORD)    console.warn("[auth] WORKER_PASSWORD not set — using default 'worker'");
  if (!DELIVERY_PASSWORD)  console.warn("[auth] DELIVERY_PASSWORD not set — using default 'delivery'");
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

// POST /auth/login
router.post("/auth/login", async (req, res) => {
  const { password } = req.body ?? {};

  if (typeof password !== "string" || !password.trim()) {
    res.status(400).json({ error: "يجب إرسال كلمة المرور" });
    return;
  }

  const p = password.trim();

  if (safeCompare(p, _ADMIN_PASSWORD)) {
    const token = createSession({ role: "admin" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "admin", token });
    return;
  }

  if (safeCompare(p, _RECEPTION_PASSWORD)) {
    const token = createSession({ role: "reception" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "reception", token });
    return;
  }

  if (safeCompare(p, _WORKER_PASSWORD)) {
    const token = createSession({ role: "worker" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "worker", token });
    return;
  }

  if (safeCompare(p, _DELIVERY_PASSWORD)) {
    const token = createSession({ role: "delivery" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "delivery", token });
    return;
  }

  res.status(401).json({ error: "كلمة المرور غير صحيحة" });
});

// POST /auth/logout
router.post("/auth/logout", (req, res) => {
  const token = extractToken(req);
  if (token) deleteSession(token);
  res.clearCookie("sid");
  res.status(204).send();
});

// GET /auth/me
router.get("/auth/me", (req, res) => {
  const token = extractToken(req);
  if (!token) { res.status(401).json({ error: "Not authenticated" }); return; }
  const session = getSession(token);
  if (!session) { res.clearCookie("sid"); res.status(401).json({ error: "Session expired" }); return; }
  res.json(session);
});

export default router;
