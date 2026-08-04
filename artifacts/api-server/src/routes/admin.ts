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
      } else {
        // Orders are being kept, but customers/workers they reference are about to
        // be wiped — detach the FK first or the deletes below fail with a
        // constraint violation.
        if (customers) await tx.update(ordersTable).set({ customerId: null });
        if (workers) await tx.update(ordersTable).set({ workerId: null });
      }
      // worker_hours.worker_id is NOT NULL (can't be detached like orders' FKs
      // above), so clearing workers must also clear their hour records even if
      // the workerHours checkbox itself wasn't ticked — otherwise this throws.
      if (workerHours || workers) {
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
