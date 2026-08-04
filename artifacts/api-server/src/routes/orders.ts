import { Router } from "express";
import { db, ordersTable, customersTable, workersTable, paymentsTable, orderAssignmentsTable } from "@workspace/db";
import { eq, ilike, or, sql, desc, and, asc } from "drizzle-orm";
import {
  ListOrdersQueryParams,
  CreateOrderBody,
  GetOrderParams,
  UpdateOrderBody,
  UpdateOrderParams,
  DeleteOrderParams,
  ScanOrderBarcodeParams,
  UpdateOrderStatusParams,
  UpdateOrderStatusBody,
} from "@workspace/api-zod";

const router = Router();

function mapOrder(o: any, customerName?: string | null, workerName?: string | null, customerPhone?: string | null) {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    customerId: o.customerId,
    customerName: customerName ?? o.customerName ?? null,
    customerPhone: customerPhone ?? o.customerPhone ?? null,
    workerId: o.workerId,
    workerName: workerName ?? o.workerName ?? null,
    bagColor: o.bagColor,
    piecesCount: o.piecesCount,
    status: o.status,
    deliveryDate: o.deliveryDate,
    deliveryTime: o.deliveryTime ?? null,
    price: Number(o.price),
    paidAmount: Number(o.paidAmount),
    currency: o.currency ?? "USD",
    notes: o.notes,
    addedByRole: o.addedByRole ?? null,
    outForDelivery: !!o.outForDelivery,
    createdAt: o.createdAt instanceof Date ? o.createdAt.toISOString() : o.createdAt,
  };
}

// GET /orders
router.get("/orders", async (req, res) => {
  try {
    const q = ListOrdersQueryParams.safeParse(req.query);
    const params = q.success ? q.data : {};

    // Delivery accounts don't browse the whole order book — only orders handed
    // to them for delivery, plus orders they personally took in the field.
    const deliveryScope = req.sessionData?.role === "delivery"
      ? or(eq(ordersTable.outForDelivery, true), eq(ordersTable.addedByRole, "delivery"))
      : undefined;

    const rows = await db
      .select({
        order: ordersTable,
        customerName: customersTable.name,
        customerPhone: customersTable.phone,
        workerName: workersTable.name,
      })
      .from(ordersTable)
      .leftJoin(customersTable, eq(ordersTable.customerId, customersTable.id))
      .leftJoin(workersTable, eq(ordersTable.workerId, workersTable.id))
      .where(
        and(
          params.status ? eq(ordersTable.status, params.status as any) : undefined,
          params.workerId ? eq(ordersTable.workerId, params.workerId) : undefined,
          params.customerId ? eq(ordersTable.customerId, params.customerId) : undefined,
          params.search
            ? or(
                ilike(ordersTable.orderNumber, `%${params.search}%`),
                ilike(customersTable.name, `%${params.search}%`)
              )
            : undefined,
          deliveryScope
        )
      )
      .orderBy(desc(ordersTable.createdAt));

    res.json(rows.map((r) => mapOrder(r.order, r.customerName, r.workerName, r.customerPhone)));
  } catch (err) {
    req.log.error({ err }, "Error listing orders");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /orders
router.post("/orders", async (req, res) => {
  try {
    const body = CreateOrderBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input", details: body.error }); return; }
    const { price, paidAmount, ...rest } = body.data;

    // Insert first to get the real auto-increment id, then set orderNumber from it.
    // This avoids count(*)-based collisions on deletions and concurrent inserts.
    const [order] = await db.transaction(async (tx) => {
      const tempNum = `ORD-TMP-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
      const [inserted] = await tx
        .insert(ordersTable)
        .values({
          ...rest,
          orderNumber: tempNum,
          price: price !== undefined ? String(price) : "0",
          paidAmount: paidAmount !== undefined ? String(paidAmount) : "0",
          addedByRole: req.sessionData?.role ?? null,
        })
        .returning();
      const orderNumber = `ORD-${String(inserted.id).padStart(5, "0")}`;
      const [updated] = await tx
        .update(ordersTable)
        .set({ orderNumber })
        .where(eq(ordersTable.id, inserted.id))
        .returning();

      // Record initial assignment history if a worker was set at creation time
      if (rest.workerId) {
        const [w] = await tx.select().from(workersTable).where(eq(workersTable.id, rest.workerId));
        await tx.insert(orderAssignmentsTable).values({
          orderId: updated.id,
          workerId: rest.workerId,
          workerName: w?.name ?? null,
        });
      }

      // paidAmount is a derived total of the payments ledger (see PATCH /:id/price) —
      // an upfront deposit collected at intake is real revenue and must be recorded
      // in the ledger too, or it stays invisible to the dashboard/reports totals
      // that are computed exclusively from the payments table.
      if (paidAmount !== undefined && Number(paidAmount) !== 0) {
        await tx.insert(paymentsTable).values({
          orderId: updated.id,
          amount: String(paidAmount),
          notes: "دفعة أولية عند إنشاء الطلبية",
        });
      }

      return [updated];
    });

    let customerName: string | null = null;
    let customerPhone: string | null = null;
    let workerName: string | null = null;
    if (order.customerId) {
      const [c] = await db.select().from(customersTable).where(eq(customersTable.id, order.customerId));
      customerName = c?.name ?? null;
      customerPhone = c?.phone ?? null;
    }
    if (order.workerId) {
      const [w] = await db.select().from(workersTable).where(eq(workersTable.id, order.workerId));
      workerName = w?.name ?? null;
    }

    res.status(201).json(mapOrder(order, customerName, workerName, customerPhone));
  } catch (err) {
    req.log.error({ err }, "Error creating order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /orders/scan/:orderNumber  — must be before /:id
router.get("/orders/scan/:orderNumber", async (req, res) => {
  try {
    const { orderNumber } = ScanOrderBarcodeParams.parse(req.params);
    const [row] = await db
      .select({
        order: ordersTable,
        customerName: customersTable.name,
        customerPhone: customersTable.phone,
        workerName: workersTable.name,
      })
      .from(ordersTable)
      .leftJoin(customersTable, eq(ordersTable.customerId, customersTable.id))
      .leftJoin(workersTable, eq(ordersTable.workerId, workersTable.id))
      .where(eq(ordersTable.orderNumber, orderNumber));

    if (!row) { res.status(404).json({ error: "Order not found" }); return; }
    res.json(mapOrder(row.order, row.customerName, row.workerName, row.customerPhone));
  } catch (err) {
    req.log.error({ err }, "Error scanning order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /orders/:id/assignment-history  — must be before /:id
router.get("/orders/:id/assignment-history", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    // Verify the order exists
    const [order] = await db.select({ id: ordersTable.id }).from(ordersTable).where(eq(ordersTable.id, id));
    if (!order) { res.status(404).json({ error: "Order not found" }); return; }

    const rows = await db
      .select()
      .from(orderAssignmentsTable)
      .where(eq(orderAssignmentsTable.orderId, id))
      .orderBy(asc(orderAssignmentsTable.assignedAt));

    res.json(rows.map(r => ({
      id: r.id,
      orderId: r.orderId,
      workerId: r.workerId ?? null,
      workerName: r.workerName ?? null,
      assignedAt: r.assignedAt instanceof Date ? r.assignedAt.toISOString() : r.assignedAt,
    })));
  } catch (err) {
    req.log.error({ err }, "Error fetching assignment history");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /orders/:id
router.get("/orders/:id", async (req, res) => {
  try {
    const { id } = GetOrderParams.parse(req.params);
    const [row] = await db
      .select({
        order: ordersTable,
        customerName: customersTable.name,
        customerPhone: customersTable.phone,
        workerName: workersTable.name,
      })
      .from(ordersTable)
      .leftJoin(customersTable, eq(ordersTable.customerId, customersTable.id))
      .leftJoin(workersTable, eq(ordersTable.workerId, workersTable.id))
      .where(eq(ordersTable.id, id));

    if (!row) { res.status(404).json({ error: "Not found" }); return; }
    res.json(mapOrder(row.order, row.customerName, row.workerName, row.customerPhone));
  } catch (err) {
    req.log.error({ err }, "Error getting order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /orders/:id
router.patch("/orders/:id", async (req, res) => {
  try {
    const { id } = UpdateOrderParams.parse(req.params);
    const body = UpdateOrderBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }
    const { price, paidAmount, ...rest } = body.data;
    const updateData: Record<string, unknown> = { ...rest };
    if (price !== undefined) updateData.price = String(price);
    if (paidAmount !== undefined) updateData.paidAmount = String(paidAmount);

    const [order] = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(ordersTable).where(eq(ordersTable.id, id));
      if (!current) return [null as any];

      const [updated] = await tx.update(ordersTable).set(updateData as any).where(eq(ordersTable.id, id)).returning();

      // Keep assignment history consistent even when the worker is changed
      // through this general-purpose edit route (not just PATCH /:id/assign)
      if ("workerId" in updateData && updateData.workerId !== current.workerId) {
        const newWorkerId = (updateData.workerId as number | null | undefined) ?? null;
        let workerName: string | null = null;
        if (newWorkerId) {
          const [w] = await tx.select().from(workersTable).where(eq(workersTable.id, newWorkerId));
          workerName = w?.name ?? null;
        }
        await tx.insert(orderAssignmentsTable).values({
          orderId: id,
          workerId: newWorkerId,
          workerName,
        });
      }

      return [updated];
    });

    if (!order) { res.status(404).json({ error: "Not found" }); return; }

    let customerName: string | null = null;
    let customerPhone: string | null = null;
    let workerName: string | null = null;
    if (order.customerId) {
      const [c] = await db.select().from(customersTable).where(eq(customersTable.id, order.customerId));
      customerName = c?.name ?? null;
      customerPhone = c?.phone ?? null;
    }
    if (order.workerId) {
      const [w] = await db.select().from(workersTable).where(eq(workersTable.id, order.workerId));
      workerName = w?.name ?? null;
    }

    res.json(mapOrder(order, customerName, workerName, customerPhone));
  } catch (err) {
    req.log.error({ err }, "Error updating order");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /orders/:id/status
router.patch("/orders/:id/status", async (req, res) => {
  try {
    const { id } = UpdateOrderStatusParams.parse(req.params);
    const body = UpdateOrderStatusBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }

    const updateData: any = { status: body.data.status };
    if (body.data.workerId !== undefined) updateData.workerId = body.data.workerId;

    const [order] = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(ordersTable).where(eq(ordersTable.id, id));
      if (!current) return [null as any];

      const [updated] = await tx.update(ordersTable).set(updateData).where(eq(ordersTable.id, id)).returning();

      // Keep assignment history consistent — this route can also change workerId,
      // same as PATCH /:id and PATCH /:id/assign, so it must record it the same way.
      if ("workerId" in updateData && updateData.workerId !== current.workerId) {
        const newWorkerId = (updateData.workerId as number | null | undefined) ?? null;
        let workerName: string | null = null;
        if (newWorkerId) {
          const [w] = await tx.select().from(workersTable).where(eq(workersTable.id, newWorkerId));
          workerName = w?.name ?? null;
        }
        await tx.insert(orderAssignmentsTable).values({
          orderId: id,
          workerId: newWorkerId,
          workerName,
        });
      }

      return [updated];
    });
    if (!order) { res.status(404).json({ error: "Not found" }); return; }

    let customerName: string | null = null;
    let customerPhone: string | null = null;
    let workerName: string | null = null;
    if (order.customerId) {
      const [c] = await db.select().from(customersTable).where(eq(customersTable.id, order.customerId));
      customerName = c?.name ?? null;
      customerPhone = c?.phone ?? null;
    }
    if (order.workerId) {
      const [w] = await db.select().from(workersTable).where(eq(workersTable.id, order.workerId));
      workerName = w?.name ?? null;
    }

    res.json(mapOrder(order, customerName, workerName, customerPhone));
  } catch (err) {
    req.log.error({ err }, "Error updating order status");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /orders/:id/price — update price / paid amount (accessible to reception + worker)
router.patch("/orders/:id/price", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const { price, paidAmount, currency } = req.body;
    const priceNum = price !== undefined ? Number(price) : undefined;
    const paidAmountNum = paidAmount !== undefined ? Number(paidAmount) : undefined;

    if (priceNum !== undefined && !Number.isFinite(priceNum)) { res.status(400).json({ error: "السعر غير صالح" }); return; }
    if (paidAmountNum !== undefined && !Number.isFinite(paidAmountNum)) { res.status(400).json({ error: "المبلغ المدفوع غير صالح" }); return; }

    const updateData: Record<string, string> = {};
    if (priceNum   !== undefined) updateData.price    = String(priceNum);
    if (currency   !== undefined) updateData.currency = String(currency);
    if (!Object.keys(updateData).length && paidAmountNum === undefined) {
      res.status(400).json({ error: "لا يوجد شيء للتحديث" });
      return;
    }

    const notFound = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(ordersTable).where(eq(ordersTable.id, id));
      if (!current) return true;

      if (Object.keys(updateData).length) {
        await tx.update(ordersTable).set(updateData).where(eq(ordersTable.id, id));
      }

      // paidAmount is a derived total of the payments ledger, not a free-standing field.
      // Apply the change as a delta (atomic increment + a matching payments row) so
      // manual price-screen edits stay reconciled with everything reports/dashboard
      // compute from the payments table — instead of silently overwriting the total
      // and leaving the ledger out of sync.
      if (paidAmountNum !== undefined) {
        const delta = paidAmountNum - Number(current.paidAmount);
        if (delta !== 0) {
          const deltaStr = String(delta);
          await tx.execute(
            sql`UPDATE orders SET paid_amount = paid_amount + ${deltaStr}::numeric WHERE id = ${id}`
          );
          await tx.insert(paymentsTable).values({
            orderId: id,
            amount: deltaStr,
            notes: "تعديل يدوي من شاشة السعر",
          });
        }
      }

      return false;
    });

    if (notFound) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Error updating price");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /orders/:id/assign — change worker (accessible to worker role)
router.patch("/orders/:id/assign", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const { workerId } = req.body;
    const newWorkerId: number | null = workerId ?? null;

    const [order] = await db.transaction(async (tx) => {
      // Fetch current state to detect whether the worker actually changed
      const [current] = await tx.select().from(ordersTable).where(eq(ordersTable.id, id));
      if (!current) return [null as any];

      const [updated] = await tx
        .update(ordersTable)
        .set({ workerId: newWorkerId })
        .where(eq(ordersTable.id, id))
        .returning();

      // Only record a history entry when the worker genuinely changed
      if (current.workerId !== newWorkerId) {
        let workerName: string | null = null;
        if (newWorkerId) {
          const [w] = await tx.select().from(workersTable).where(eq(workersTable.id, newWorkerId));
          workerName = w?.name ?? null;
        }
        await tx.insert(orderAssignmentsTable).values({
          orderId: id,
          workerId: newWorkerId,
          workerName,
        });
      }

      return [updated];
    });

    if (!order) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Error assigning worker");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /orders/:id/delivery — reception/admin hands an order off to the delivery role (or pulls it back)
router.patch("/orders/:id/delivery", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const outForDelivery = !!req.body?.outForDelivery;

    const [order] = await db
      .update(ordersTable)
      .set({ outForDelivery })
      .where(eq(ordersTable.id, id))
      .returning();

    if (!order) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ success: true, outForDelivery: order.outForDelivery });
  } catch (err) {
    req.log.error({ err }, "Error setting delivery flag");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /orders/:id/confirm-delivery — delivery role reports back what they collected
router.patch("/orders/:id/confirm-delivery", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const amountNum = Number(req.body?.amountCollected ?? 0);
    if (!Number.isFinite(amountNum) || amountNum < 0) { res.status(400).json({ error: "المبلغ غير صالح" }); return; }

    const notFound = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(ordersTable).where(eq(ordersTable.id, id));
      if (!current) return true;

      // paidAmount is a derived total of the payments ledger — record the collection
      // as a real payment row, tagged so dashboard delivery-stats can find it, rather
      // than overwriting the field directly.
      if (amountNum > 0) {
        const amountStr = String(amountNum);
        await tx.insert(paymentsTable).values({
          orderId: id,
          amount: amountStr,
          notes: "دفعة توصيل - تأكيد استلام",
        });
        await tx.execute(
          sql`UPDATE orders SET paid_amount = paid_amount + ${amountStr}::numeric WHERE id = ${id}`
        );
      }

      await tx
        .update(ordersTable)
        .set({ status: "delivered", outForDelivery: false })
        .where(eq(ordersTable.id, id));

      return false;
    });

    if (notFound) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Error confirming delivery");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /orders/:id
router.delete("/orders/:id", async (req, res) => {
  try {
    const { id } = DeleteOrderParams.parse(req.params);
    // payments has no ON DELETE CASCADE, so its rows must go first — wrap both in
    // a transaction or a failure on the second leaves the ledger already gutted.
    await db.transaction(async (tx) => {
      await tx.delete(paymentsTable).where(eq(paymentsTable.orderId, id));
      await tx.delete(ordersTable).where(eq(ordersTable.id, id));
    });
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting order");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
