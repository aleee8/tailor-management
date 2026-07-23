import { Router } from "express";
import { db, ordersTable, customersTable, workersTable, workerHoursTable, paymentsTable } from "@workspace/db";
import { eq, sql, desc, lt, and } from "drizzle-orm";
import { GetRecentOrdersQueryParams } from "@workspace/api-zod";

const router = Router();

// GET /dashboard/summary
router.get("/dashboard/summary", async (req, res) => {
  try {
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const monthStart = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;

    const [statusCounts] = await db
      .select({
        totalPending: sql<number>`count(*) filter (where ${ordersTable.status} = 'pending')::int`,
        totalInProgress: sql<number>`count(*) filter (where ${ordersTable.status} = 'in_progress')::int`,
        totalReady: sql<number>`count(*) filter (where ${ordersTable.status} = 'ready')::int`,
        totalDelivered: sql<number>`count(*) filter (where ${ordersTable.status} = 'delivered')::int`,
      })
      .from(ordersTable);

    // Revenue from actual payment dates (payments table), not order creation dates
    const [payRevenue] = await db
      .select({
        revenueToday:     sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where date(${paymentsTable.createdAt}) = ${todayStr}::date), 0)`,
        revenueThisMonth: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where ${paymentsTable.createdAt} >= ${monthStart}::timestamp), 0)`,
      })
      .from(paymentsTable);

    const [revenue] = await db
      .select({
        outstandingDebt: sql<number>`coalesce(sum(${ordersTable.price}::numeric - ${ordersTable.paidAmount}::numeric) filter (where ${ordersTable.price}::numeric > ${ordersTable.paidAmount}::numeric and ${ordersTable.status} != 'delivered'), 0)`,
      })
      .from(ordersTable);

    const [wages] = await db
      .select({
        wagesToday: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where date(${workerHoursTable.createdAt}) = ${todayStr}::date), 0)`,
        wagesThisMonth: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where ${workerHoursTable.createdAt} >= ${monthStart}::timestamp), 0)`,
      })
      .from(workerHoursTable);

    const [overdueCount] = await db
      .select({ overdueCount: sql<number>`count(*)::int` })
      .from(ordersTable)
      .where(
        and(
          sql`${ordersTable.deliveryDate} is not null`,
          sql`${ordersTable.deliveryDate}::date < current_date`,
          sql`${ordersTable.status} not in ('delivered')`
        )
      );

    res.json({
      totalPending: statusCounts?.totalPending ?? 0,
      totalInProgress: statusCounts?.totalInProgress ?? 0,
      totalReady: statusCounts?.totalReady ?? 0,
      totalDelivered: statusCounts?.totalDelivered ?? 0,
      revenueToday: Number(payRevenue?.revenueToday ?? 0),
      revenueThisMonth: Number(payRevenue?.revenueThisMonth ?? 0),
      outstandingDebt: Number(revenue?.outstandingDebt ?? 0),
      overdueCount: overdueCount?.overdueCount ?? 0,
      profitToday: Number(payRevenue?.revenueToday ?? 0) - Number(wages?.wagesToday ?? 0),
      profitThisMonth: Number(payRevenue?.revenueThisMonth ?? 0) - Number(wages?.wagesThisMonth ?? 0),
    });
  } catch (err) {
    req.log.error({ err }, "Error getting dashboard summary");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /dashboard/recent-orders
router.get("/dashboard/recent-orders", async (req, res) => {
  try {
    const q = GetRecentOrdersQueryParams.safeParse(req.query);
    const limit = q.success ? (q.data.limit ?? 10) : 10;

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
      .orderBy(desc(ordersTable.createdAt))
      .limit(limit);

    res.json(
      rows.map((r) => ({
        ...r.order,
        price: Number(r.order.price),
        paidAmount: Number(r.order.paidAmount),
        createdAt: r.order.createdAt.toISOString(),
        customerName: r.customerName ?? null,
        customerPhone: r.customerPhone ?? null,
        workerName: r.workerName ?? null,
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Error getting recent orders");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /dashboard/worker-stats
router.get("/dashboard/worker-stats", async (req, res) => {
  try {
    const workers = await db.select().from(workersTable).where(eq(workersTable.active, true));

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const stats = await Promise.all(
      workers.map(async (w) => {
        const [active] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(ordersTable)
          .where(and(eq(ordersTable.workerId, w.id), sql`${ordersTable.status} not in ('delivered')`));

        const [completed] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(ordersTable)
          .where(
            and(
              eq(ordersTable.workerId, w.id),
              eq(ordersTable.status, "delivered"),
              sql`${ordersTable.createdAt} >= ${monthStart.toISOString()}::timestamp`
            )
          );

        return {
          workerId: w.id,
          workerName: w.name,
          activeOrders: active?.count ?? 0,
          completedThisMonth: completed?.count ?? 0,
        };
      })
    );

    res.json(stats);
  } catch (err) {
    req.log.error({ err }, "Error getting worker stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /dashboard/overdue-orders
router.get("/dashboard/overdue-orders", async (req, res) => {
  try {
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
          sql`${ordersTable.deliveryDate} is not null`,
          sql`${ordersTable.deliveryDate}::date < current_date`,
          sql`${ordersTable.status} not in ('delivered')`
        )
      )
      .orderBy(ordersTable.deliveryDate);

    res.json(
      rows.map((r) => ({
        ...r.order,
        price: Number(r.order.price),
        paidAmount: Number(r.order.paidAmount),
        createdAt: r.order.createdAt.toISOString(),
        customerName: r.customerName ?? null,
        customerPhone: r.customerPhone ?? null,
        workerName: r.workerName ?? null,
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Error getting overdue orders");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
