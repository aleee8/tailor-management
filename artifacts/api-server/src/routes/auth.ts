import { Router } from "express";
import { createSession, deleteSession, getSession } from "../lib/sessions";

const router = Router();

const ADMIN_PASSWORD     = process.env["ADMIN_PASSWORD"];
const RECEPTION_PASSWORD = process.env["RECEPTION_PASSWORD"];
const WORKER_PASSWORD    = process.env["WORKER_PASSWORD"];

if (!ADMIN_PASSWORD || !RECEPTION_PASSWORD || !WORKER_PASSWORD) {
  if (process.env["NODE_ENV"] === "production") {
    console.error("[auth] FATAL: ADMIN_PASSWORD, RECEPTION_PASSWORD, and WORKER_PASSWORD must be set in production. Set them in Replit Secrets and restart.");
    process.exit(1);
  }
  if (!ADMIN_PASSWORD)     console.warn("[auth] ADMIN_PASSWORD not set — using default 'admin'");
  if (!RECEPTION_PASSWORD) console.warn("[auth] RECEPTION_PASSWORD not set — using default 'reception'");
  if (!WORKER_PASSWORD)    console.warn("[auth] WORKER_PASSWORD not set — using default 'worker'");
}

const _ADMIN_PASSWORD     = ADMIN_PASSWORD     ?? "admin";
const _RECEPTION_PASSWORD = RECEPTION_PASSWORD ?? "reception";
const _WORKER_PASSWORD    = WORKER_PASSWORD    ?? "worker";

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

  if (p === _ADMIN_PASSWORD) {
    const token = createSession({ role: "admin" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "admin", token });
    return;
  }

  if (p === _RECEPTION_PASSWORD) {
    const token = createSession({ role: "reception" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "reception", token });
    return;
  }

  if (p === _WORKER_PASSWORD) {
    const token = createSession({ role: "worker" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "worker", token });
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
