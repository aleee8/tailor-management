import { Router } from "express";
import { db, customersTable } from "@workspace/db";
import { tafseelOrdersTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

const router = Router();

function mapRow(r: typeof tafseelOrdersTable.$inferSelect) {
  return {
    id: r.id,
    customerId: r.customerId ?? null,
    customerName: r.customerName ?? null,
    type: r.type,
    quantity: r.quantity,
    deadline: r.deadline ?? null,
    measurements: r.measurements ?? {},
    status: r.status,
    price: Number(r.price),
    paidAmount: Number(r.paidAmount),
    notes: r.notes ?? null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
  };
}

// GET /tafseel
router.get("/tafseel", async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(tafseelOrdersTable)
      .orderBy(desc(tafseelOrdersTable.createdAt));
    res.json(rows.map(mapRow));
  } catch (err) {
    req.log.error({ err }, "Error listing tafseel orders");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /tafseel
router.post("/tafseel", async (req, res) => {
  try {
    const { customerId, customerName: nameOverride, type, quantity, deadline, measurements, status, price, paidAmount, notes } = req.body;

    if (!type) { res.status(400).json({ error: "type is required" }); return; }

    let customerName = nameOverride ?? null;
    if (customerId && !customerName) {
      const [c] = await db.select().from(customersTable).where(eq(customersTable.id, customerId));
      customerName = c?.name ?? null;
    }

    const [row] = await db
      .insert(tafseelOrdersTable)
      .values({
        customerId: customerId ?? null,
        customerName,
        type,
        quantity: quantity ?? 1,
        deadline: deadline ?? null,
        measurements: measurements ?? {},
        status: status ?? "pending",
        price: String(Number(price ?? 0)),
        paidAmount: String(Number(paidAmount ?? 0)),
        notes: notes ?? null,
      })
      .returning();

    res.status(201).json(mapRow(row));
  } catch (err) {
    req.log.error({ err }, "Error creating tafseel order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /tafseel/:id
router.get("/tafseel/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const [row] = await db.select().from(tafseelOrdersTable).where(eq(tafseelOrdersTable.id, id));
    if (!row) { res.status(404).json({ error: "Not found" }); return; }
    res.json(mapRow(row));
  } catch (err) {
    req.log.error({ err }, "Error getting tafseel order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /tafseel/:id
router.patch("/tafseel/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const { customerId, customerName: nameOverride, type, quantity, deadline, measurements, status, price, paidAmount, notes } = req.body;
    const patch: Record<string, unknown> = {};

    if (customerId !== undefined) {
      patch.customerId = customerId;
      let cn = nameOverride ?? null;
      if (customerId && !cn) {
        const [c] = await db.select().from(customersTable).where(eq(customersTable.id, customerId));
        cn = c?.name ?? null;
      }
      patch.customerName = cn;
    }
    if (type !== undefined) patch.type = type;
    if (quantity !== undefined) patch.quantity = quantity;
    if (deadline !== undefined) patch.deadline = deadline;
    if (measurements !== undefined) patch.measurements = measurements;
    if (status !== undefined) patch.status = status;
    if (price !== undefined) patch.price = String(Number(price));
    if (paidAmount !== undefined) patch.paidAmount = String(Number(paidAmount));
    if (notes !== undefined) patch.notes = notes;

    const [row] = await db
      .update(tafseelOrdersTable)
      .set(patch as any)
      .where(eq(tafseelOrdersTable.id, id))
      .returning();

    if (!row) { res.status(404).json({ error: "Not found" }); return; }
    res.json(mapRow(row));
  } catch (err) {
    req.log.error({ err }, "Error updating tafseel order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /tafseel/:id
router.delete("/tafseel/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    await db.delete(tafseelOrdersTable).where(eq(tafseelOrdersTable.id, id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting tafseel order");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
