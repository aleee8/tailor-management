import { Router } from "express";
import { db, workersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { createSession, deleteSession, getSession } from "../lib/sessions";

const router = Router();

const ADMIN_PASSWORD = process.env["ADMIN_PASSWORD"] ?? "admin";

if (!process.env["ADMIN_PASSWORD"]) {
  console.warn("[auth] ADMIN_PASSWORD not set — using default 'admin'. Set it in Replit Secrets!");
}

/** Extract token from cookie OR Authorization: Bearer header */
function extractToken(req: any): string | undefined {
  const authHeader = req.headers.authorization as string | undefined;
  if (authHeader?.startsWith("Bearer ")) return authHeader.slice(7);
  return req.cookies?.sid as string | undefined;
}

// POST /auth/login
router.post("/auth/login", async (req, res) => {
  const { password, workerCode } = req.body ?? {};

  // ── Worker login via barcode (WRK-012) ──
  if (typeof workerCode === "string") {
    const match = workerCode.trim().match(/^WRK-?0*(\d+)$/i);
    if (!match) { res.status(400).json({ error: "رمز عامل غير صالح" }); return; }
    const workerId = parseInt(match[1], 10);
    const [worker] = await db.select().from(workersTable).where(eq(workersTable.id, workerId));
    if (!worker || !worker.active) { res.status(404).json({ error: "العامل غير موجود أو غير نشط" }); return; }
    const token = createSession({ role: "worker", workerId: worker.id, workerName: worker.name });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "worker", workerId: worker.id, workerName: worker.name, token });
    return;
  }

  // ── Admin login via password ──
  if (typeof password === "string") {
    if (password !== ADMIN_PASSWORD) { res.status(401).json({ error: "كلمة المرور غير صحيحة" }); return; }
    const token = createSession({ role: "admin" });
    res.cookie("sid", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.json({ role: "admin", token });
    return;
  }

  res.status(400).json({ error: "يجب إرسال password أو workerCode" });
});

// POST /auth/logout
router.post("/auth/logout", (req, res) => {
  const token = extractToken(req);
  if (token) deleteSession(token);
  res.clearCookie("sid");
  res.status(204).send();
});

// GET /auth/me — accepts cookie OR Authorization: Bearer header
router.get("/auth/me", (req, res) => {
  const token = extractToken(req);
  if (!token) { res.status(401).json({ error: "Not authenticated" }); return; }
  const session = getSession(token);
  if (!session) { res.clearCookie("sid"); res.status(401).json({ error: "Session expired" }); return; }
  res.json(session);
});

export default router;
