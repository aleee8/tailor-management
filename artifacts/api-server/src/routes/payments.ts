import { Router } from "express";
import { db, paymentsTable, ordersTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import {
  CreatePaymentBody,
  ListOrderPaymentsParams,
} from "@workspace/api-zod";

const router = Router();

// POST /payments
router.post("/payments", async (req, res) => {
  try {
    const body = CreatePaymentBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }

    const [payment] = await db.insert(paymentsTable).values({
      ...body.data,
      amount: String(body.data.amount),
    }).returning();

    // Update paidAmount on the order
    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, body.data.orderId));
    if (order) {
      const newPaid = Number(order.paidAmount) + Number(body.data.amount);
      await db.update(ordersTable).set({ paidAmount: String(newPaid) }).where(eq(ordersTable.id, body.data.orderId));
    }

    res.status(201).json({ ...payment, amount: Number(payment.amount), createdAt: payment.createdAt.toISOString() });
  } catch (err) {
    req.log.error({ err }, "Error creating payment");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /payments/order/:orderId
router.get("/payments/order/:orderId", async (req, res) => {
  try {
    const { orderId } = ListOrderPaymentsParams.parse(req.params);
    const payments = await db
      .select()
      .from(paymentsTable)
      .where(eq(paymentsTable.orderId, orderId))
      .orderBy(desc(paymentsTable.createdAt));
    res.json(payments.map((p) => ({ ...p, amount: Number(p.amount), createdAt: p.createdAt.toISOString() })));
  } catch (err) {
    req.log.error({ err }, "Error listing payments");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
