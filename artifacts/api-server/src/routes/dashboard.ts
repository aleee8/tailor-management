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

    // Revenue from actual payment dates (payments table), not order creation dates.
    // Split by the paid order's currency — USD and LBP are different units and
    // must never be summed into one blended number (LBP orders store raw ل.ل,
    // not a USD-equivalent, so adding them to a USD total is meaningless).
    const [payRevenue] = await db
      .select({
        revenueTodayUSD:     sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where date(${paymentsTable.createdAt}) = ${todayStr}::date and coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        revenueTodayLBP:     sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where date(${paymentsTable.createdAt}) = ${todayStr}::date and ${ordersTable.currency} = 'LBP'), 0)`,
        revenueThisMonthUSD: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where ${paymentsTable.createdAt} >= ${monthStart}::timestamp and coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        revenueThisMonthLBP: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where ${paymentsTable.createdAt} >= ${monthStart}::timestamp and ${ordersTable.currency} = 'LBP'), 0)`,
      })
      .from(paymentsTable)
      .leftJoin(ordersTable, eq(paymentsTable.orderId, ordersTable.id));

    const [revenue] = await db
      .select({
        outstandingDebtUSD: sql<number>`coalesce(sum(${ordersTable.price}::numeric - ${ordersTable.paidAmount}::numeric) filter (where ${ordersTable.price}::numeric > ${ordersTable.paidAmount}::numeric and ${ordersTable.status} != 'delivered' and coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        outstandingDebtLBP: sql<number>`coalesce(sum(${ordersTable.price}::numeric - ${ordersTable.paidAmount}::numeric) filter (where ${ordersTable.price}::numeric > ${ordersTable.paidAmount}::numeric and ${ordersTable.status} != 'delivered' and ${ordersTable.currency} = 'LBP'), 0)`,
      })
      .from(ordersTable);

    // Wage entries carry their own currency (a worker can be paid in $ one day
    // and ل.ل another) — split the same way order revenue is split.
    const [wages] = await db
      .select({
        wagesTodayUSD:     sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where date(${workerHoursTable.createdAt}) = ${todayStr}::date and coalesce(${workerHoursTable.currency}, 'USD') = 'USD'), 0)`,
        wagesTodayLBP:     sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where date(${workerHoursTable.createdAt}) = ${todayStr}::date and ${workerHoursTable.currency} = 'LBP'), 0)`,
        wagesThisMonthUSD: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where ${workerHoursTable.createdAt} >= ${monthStart}::timestamp and coalesce(${workerHoursTable.currency}, 'USD') = 'USD'), 0)`,
        wagesThisMonthLBP: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where ${workerHoursTable.createdAt} >= ${monthStart}::timestamp and ${workerHoursTable.currency} = 'LBP'), 0)`,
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
      revenueTodayUSD: Number(payRevenue?.revenueTodayUSD ?? 0),
      revenueTodayLBP: Number(payRevenue?.revenueTodayLBP ?? 0),
      revenueThisMonthUSD: Number(payRevenue?.revenueThisMonthUSD ?? 0),
      revenueThisMonthLBP: Number(payRevenue?.revenueThisMonthLBP ?? 0),
      outstandingDebtUSD: Number(revenue?.outstandingDebtUSD ?? 0),
      outstandingDebtLBP: Number(revenue?.outstandingDebtLBP ?? 0),
      overdueCount: overdueCount?.overdueCount ?? 0,
      wagesTodayUSD: Number(wages?.wagesTodayUSD ?? 0),
      wagesTodayLBP: Number(wages?.wagesTodayLBP ?? 0),
      wagesThisMonthUSD: Number(wages?.wagesThisMonthUSD ?? 0),
      wagesThisMonthLBP: Number(wages?.wagesThisMonthLBP ?? 0),
      profitTodayUSD: Number(payRevenue?.revenueTodayUSD ?? 0) - Number(wages?.wagesTodayUSD ?? 0),
      profitTodayLBP: Number(payRevenue?.revenueTodayLBP ?? 0) - Number(wages?.wagesTodayLBP ?? 0),
      profitThisMonthUSD: Number(payRevenue?.revenueThisMonthUSD ?? 0) - Number(wages?.wagesThisMonthUSD ?? 0),
      profitThisMonthLBP: Number(payRevenue?.revenueThisMonthLBP ?? 0) - Number(wages?.wagesThisMonthLBP ?? 0),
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

// GET /dashboard/delivery-stats
router.get("/dashboard/delivery-stats", async (req, res) => {
  try {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthStartStr = monthStart.toISOString();

    const [added] = await db
      .select({
        ordersAddedThisMonth: sql<number>`count(*) filter (where ${ordersTable.createdAt} >= ${monthStartStr}::timestamp)::int`,
        ordersAddedTotal: sql<number>`count(*)::int`,
      })
      .from(ordersTable)
      .where(eq(ordersTable.addedByRole, "delivery"));

    // Delivery collections are payments tagged at confirm-delivery time (see
    // PATCH /orders/:id/confirm-delivery) — split by currency like every other
    // money total, since USD and LBP are never summed together.
    const [collected] = await db
      .select({
        confirmedThisMonth: sql<number>`count(*) filter (where ${paymentsTable.createdAt} >= ${monthStartStr}::timestamp)::int`,
        collectedThisMonthUSD: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where ${paymentsTable.createdAt} >= ${monthStartStr}::timestamp and coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        collectedThisMonthLBP: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where ${paymentsTable.createdAt} >= ${monthStartStr}::timestamp and ${ordersTable.currency} = 'LBP'), 0)`,
      })
      .from(paymentsTable)
      .leftJoin(ordersTable, eq(paymentsTable.orderId, ordersTable.id))
      .where(eq(paymentsTable.notes, "دفعة توصيل - تأكيد استلام"));

    res.json({
      ordersAddedThisMonth: added?.ordersAddedThisMonth ?? 0,
      ordersAddedTotal: added?.ordersAddedTotal ?? 0,
      confirmedThisMonth: collected?.confirmedThisMonth ?? 0,
      collectedThisMonthUSD: Number(collected?.collectedThisMonthUSD ?? 0),
      collectedThisMonthLBP: Number(collected?.collectedThisMonthLBP ?? 0),
    });
  } catch (err) {
    req.log.error({ err }, "Error getting delivery stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
