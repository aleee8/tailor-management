import { Router } from "express";
import { db, workerHoursTable, workersTable } from "@workspace/db";
import { eq, desc, and, gte, lte } from "drizzle-orm";

const router = Router();

function calcHours(fromTime: string, toTime: string): number {
  const [fh, fm] = fromTime.split(":").map(Number);
  const [th, tm] = toTime.split(":").map(Number);
  let diff = (th * 60 + tm) - (fh * 60 + fm);
  if (diff < 0) diff += 24 * 60; // overnight shift — only when to is genuinely earlier than from
  return diff / 60;
}

// GET /worker-hours
router.get("/worker-hours", async (req, res) => {
  try {
    const workerIdRaw = req.query.workerId;
    const dateFrom = req.query.dateFrom as string | undefined;
    const dateTo = req.query.dateTo as string | undefined;
    const workerId = workerIdRaw ? parseInt(workerIdRaw as string) : undefined;

    const conditions: ReturnType<typeof eq>[] = [];
    if (workerId && !isNaN(workerId)) conditions.push(eq(workerHoursTable.workerId, workerId) as any);
    if (dateFrom) conditions.push(gte(workerHoursTable.date, dateFrom) as any);
    if (dateTo) conditions.push(lte(workerHoursTable.date, dateTo) as any);

    const rows = await db
      .select({
        id: workerHoursTable.id,
        workerId: workerHoursTable.workerId,
        workerName: workersTable.name,
        date: workerHoursTable.date,
        fromTime: workerHoursTable.fromTime,
        toTime: workerHoursTable.toTime,
        hoursWorked: workerHoursTable.hoursWorked,
        hourlyRate: workerHoursTable.hourlyRate,
        amount: workerHoursTable.amount,
        currency: workerHoursTable.currency,
        notes: workerHoursTable.notes,
        createdAt: workerHoursTable.createdAt,
      })
      .from(workerHoursTable)
      .innerJoin(workersTable, eq(workerHoursTable.workerId, workersTable.id))
      .where(conditions.length ? and(...(conditions as any)) : undefined)
      .orderBy(desc(workerHoursTable.date), desc(workerHoursTable.createdAt));

    res.json(rows.map(r => ({
      ...r,
      hoursWorked: Number(r.hoursWorked),
      hourlyRate: Number(r.hourlyRate),
      amount: Number(r.amount),
      createdAt: r.createdAt.toISOString(),
    })));
  } catch (err) {
    req.log.error({ err }, "Error listing worker hours");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /worker-hours
router.post("/worker-hours", async (req, res) => {
  try {
    const { workerId, date, fromTime, toTime, hourlyRate, currency, notes } = req.body;

    if (!workerId || !date || !fromTime || !toTime || hourlyRate == null) {
      res.status(400).json({ error: "workerId, date, fromTime, toTime, hourlyRate are required" });
      return;
    }
    const wageCurrency = currency === "LBP" ? "LBP" : "USD";

    if (fromTime === toTime) {
      res.status(400).json({ error: "توقيت البداية والنهاية لا يمكن أن يكونا متطابقين" });
      return;
    }

    const [worker] = await db.select().from(workersTable).where(eq(workersTable.id, Number(workerId)));
    if (!worker) { res.status(404).json({ error: "Worker not found" }); return; }

    const hoursWorked = calcHours(fromTime, toTime);
    if (hoursWorked <= 0) { res.status(400).json({ error: "toTime must be after fromTime" }); return; }

    const amount = hoursWorked * Number(hourlyRate);

    const [entry] = await db.insert(workerHoursTable).values({
      workerId: Number(workerId),
      date,
      fromTime,
      toTime,
      hoursWorked: String(hoursWorked),
      hourlyRate: String(hourlyRate),
      amount: String(amount),
      currency: wageCurrency,
      notes: notes || null,
    }).returning();

    res.status(201).json({
      id: entry.id,
      workerId: entry.workerId,
      workerName: worker.name,
      date: entry.date,
      fromTime: entry.fromTime,
      toTime: entry.toTime,
      hoursWorked: Number(entry.hoursWorked),
      hourlyRate: Number(entry.hourlyRate),
      amount: Number(entry.amount),
      currency: entry.currency,
      notes: entry.notes,
      createdAt: entry.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Error creating worker hours");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /worker-hours/:id
router.delete("/worker-hours/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    await db.delete(workerHoursTable).where(eq(workerHoursTable.id, id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting worker hours");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
