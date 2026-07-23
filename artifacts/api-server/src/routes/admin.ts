import { Router } from "express";
import { db, ordersTable, paymentsTable, workerHoursTable, customersTable, workersTable } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

// POST /admin/reset  — admin only (enforced by auth middleware)
router.post("/admin/reset", async (req, res) => {
  if (req.sessionData?.role !== "admin") {
    return res.status(403).json({ error: "ممنوع" });
  }

  const { orders, workerHours, customers, workers } = req.body as {
    orders?: boolean;
    workerHours?: boolean;
    customers?: boolean;
    workers?: boolean;
  };

  try {
    await db.transaction(async (tx) => {
      // Always delete payments first (FK → orders)
      if (orders) {
        await tx.delete(paymentsTable);
        await tx.delete(ordersTable);
      }
      if (workerHours) {
        await tx.delete(workerHoursTable);
      }
      // customers after orders (FK)
      if (customers) {
        await tx.delete(customersTable);
      }
      // workers after orders & workerHours (FK)
      if (workers) {
        await tx.delete(workersTable);
      }

      // Reset order number sequences if orders were cleared
      if (orders) {
        await tx.execute(sql`
          SELECT setval(pg_get_serial_sequence('orders', 'id'), 1, false)
        `);
      }
    });

    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error resetting data");
    return res.status(500).json({ error: "فشل حذف البيانات" });
  }
});

export default router;
