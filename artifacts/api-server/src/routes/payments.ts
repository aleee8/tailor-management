import { Router } from "express";
import { db, paymentsTable, ordersTable } from "@workspace/db";
import { desc, sql } from "drizzle-orm";
import { eq } from "drizzle-orm";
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

    const amountStr = String(body.data.amount);

    const [payment] = await db.transaction(async (tx) => {
      const [p] = await tx.insert(paymentsTable).values({
        ...body.data,
        amount: amountStr,
      }).returning();

      // Atomic increment — avoids read-modify-write race condition
      await tx.execute(
        sql`UPDATE orders SET paid_amount = paid_amount + ${amountStr}::numeric WHERE id = ${body.data.orderId}`
      );

      return [p];
    });

    res.status(201).json({ ...payment, amount: Number(payment.amount), createdAt: payment.createdAt instanceof Date ? payment.createdAt instanceof Date ? payment.createdAt.toISOString() : payment.createdAt : payment.createdAt });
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
    res.json(payments.map((p) => ({ ...p, amount: Number(p.amount), createdAt: p.createdAt instanceof Date ? p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt : p.createdAt })));
  } catch (err) {
    req.log.error({ err }, "Error listing payments");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
