import { Router } from "express";
import { db, workersTable, ordersTable, workerHoursTable, customersTable } from "@workspace/db";
import { eq, sql, desc } from "drizzle-orm";
import {
  CreateWorkerBody,
  GetWorkerParams,
  UpdateWorkerBody,
  UpdateWorkerParams,
  DeleteWorkerParams,
  GetWorkerOrdersParams,
} from "@workspace/api-zod";

const router = Router();

// GET /workers
router.get("/workers", async (req, res) => {
  try {
    const workers = await db.select().from(workersTable).orderBy(workersTable.name);
    const enriched = await Promise.all(
      workers.map(async (w) => {
        const [stats] = await db
          .select({ currentOrdersCount: sql<number>`count(*)::int` })
          .from(ordersTable)
          .where(sql`${ordersTable.workerId} = ${w.id} and ${ordersTable.status} != 'delivered'`);
        return { ...w, createdAt: w.createdAt.toISOString(), currentOrdersCount: stats?.currentOrdersCount ?? 0 };
      })
    );
    res.json(enriched);
  } catch (err) {
    req.log.error({ err }, "Error listing workers");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /workers
router.post("/workers", async (req, res) => {
  try {
    const body = CreateWorkerBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }
    const { hourlyRate, ...rest } = body.data;
    const [worker] = await db.insert(workersTable).values({
      ...rest,
      ...(hourlyRate !== undefined ? { hourlyRate: String(hourlyRate) } : {}),
    }).returning();
    res.status(201).json({ ...worker, createdAt: worker.createdAt.toISOString(), currentOrdersCount: 0 });
  } catch (err) {
    req.log.error({ err }, "Error creating worker");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /workers/:id
router.get("/workers/:id", async (req, res) => {
  try {
    const { id } = GetWorkerParams.parse(req.params);
    const [worker] = await db.select().from(workersTable).where(eq(workersTable.id, id));
    if (!worker) { res.status(404).json({ error: "Not found" }); return; }
    const [stats] = await db
      .select({ currentOrdersCount: sql<number>`count(*)::int` })
      .from(ordersTable)
      .where(sql`${ordersTable.workerId} = ${id} and ${ordersTable.status} != 'delivered'`);
    res.json({ ...worker, createdAt: worker.createdAt.toISOString(), currentOrdersCount: stats?.currentOrdersCount ?? 0 });
  } catch (err) {
    req.log.error({ err }, "Error getting worker");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /workers/:id
router.patch("/workers/:id", async (req, res) => {
  try {
    const { id } = UpdateWorkerParams.parse(req.params);
    const body = UpdateWorkerBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }
    const { hourlyRate, ...rest } = body.data;
    const [worker] = await db.update(workersTable).set({
      ...rest,
      ...(hourlyRate !== undefined ? { hourlyRate: String(hourlyRate) } : {}),
    }).where(eq(workersTable.id, id)).returning();
    if (!worker) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...worker, createdAt: worker.createdAt.toISOString(), currentOrdersCount: 0 });
  } catch (err) {
    req.log.error({ err }, "Error updating worker");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /workers/:id
router.delete("/workers/:id", async (req, res) => {
  try {
    const { id } = DeleteWorkerParams.parse(req.params);
    // remove/detach dependents first to avoid FK violations (transactional)
    await db.transaction(async (tx) => {
      await tx.update(ordersTable).set({ workerId: null }).where(eq(ordersTable.workerId, id));
      await tx.delete(workerHoursTable).where(eq(workerHoursTable.workerId, id));
      await tx.delete(workersTable).where(eq(workersTable.id, id));
    });
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting worker");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /workers/:id/orders
router.get("/workers/:id/orders", async (req, res) => {
  try {
    const { id } = GetWorkerOrdersParams.parse(req.params);
    const rows = await db
      .select({
        order: ordersTable,
        customerName: customersTable.name,
      })
      .from(ordersTable)
      .leftJoin(customersTable, eq(ordersTable.customerId, customersTable.id))
      .where(eq(ordersTable.workerId, id))
      .orderBy(desc(ordersTable.createdAt));
    const mapped = rows.map(({ order: o, customerName }) => ({
      ...o,
      customerName: customerName ?? null,
      price: Number(o.price),
      paidAmount: Number(o.paidAmount),
      createdAt: o.createdAt.toISOString(),
    }));
    res.json(mapped);
  } catch (err) {
    req.log.error({ err }, "Error getting worker orders");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
