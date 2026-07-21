import { Router } from "express";
import { db, ordersTable, customersTable, workersTable, paymentsTable } from "@workspace/db";
import { eq, ilike, or, sql, desc, and } from "drizzle-orm";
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
    notes: o.notes,
    createdAt: o.createdAt instanceof Date ? o.createdAt.toISOString() : o.createdAt,
  };
}

async function generateOrderNumber(): Promise<string> {
  const [result] = await db.select({ count: sql<number>`count(*)::int` }).from(ordersTable);
  const num = (result?.count ?? 0) + 1;
  return `ORD-${String(num).padStart(5, "0")}`;
}

// GET /orders
router.get("/orders", async (req, res) => {
  try {
    const q = ListOrdersQueryParams.safeParse(req.query);
    const params = q.success ? q.data : {};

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
            : undefined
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
    const orderNumber = await generateOrderNumber();
    const { price, paidAmount, ...rest } = body.data;
    const [order] = await db
      .insert(ordersTable)
      .values({
        ...rest,
        orderNumber,
        price: price !== undefined ? String(price) : "0",
        paidAmount: paidAmount !== undefined ? String(paidAmount) : "0",
      })
      .returning();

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
    // Workers may only update status
    if ((req as any).sessionData?.role === "worker") {
      const { status } = req.body ?? {};
      if (!status) { res.status(403).json({ error: "العمال لا يمكنهم تعديل هذا الحقل" }); return; }
      const [order] = await db.update(ordersTable).set({ status }).where(eq(ordersTable.id, id)).returning();
      if (!order) { res.status(404).json({ error: "Not found" }); return; }
      res.json(mapOrder(order, null, null, null));
      return;
    }
    const body = UpdateOrderBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }
    const { price, paidAmount, ...rest } = body.data;
    const updateData: Record<string, unknown> = { ...rest };
    if (price !== undefined) updateData.price = String(price);
    if (paidAmount !== undefined) updateData.paidAmount = String(paidAmount);
    const [order] = await db.update(ordersTable).set(updateData as any).where(eq(ordersTable.id, id)).returning();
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

    const [order] = await db.update(ordersTable).set(updateData).where(eq(ordersTable.id, id)).returning();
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
    const { price, paidAmount } = req.body;
    const updateData: Record<string, string> = {};
    if (price       !== undefined) updateData.price       = String(Number(price));
    if (paidAmount  !== undefined) updateData.paidAmount  = String(Number(paidAmount));
    if (!Object.keys(updateData).length) { res.status(400).json({ error: "لا يوجد شيء للتحديث" }); return; }
    await db.update(ordersTable).set(updateData).where(eq(ordersTable.id, id));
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
    const [order] = await db
      .update(ordersTable)
      .set({ workerId: workerId ?? null })
      .where(eq(ordersTable.id, id))
      .returning();
    if (!order) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Error assigning worker");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /orders/:id
router.delete("/orders/:id", async (req, res) => {
  try {
    const { id } = DeleteOrderParams.parse(req.params);
    await db.delete(paymentsTable).where(eq(paymentsTable.orderId, id));
    await db.delete(ordersTable).where(eq(ordersTable.id, id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting order");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
