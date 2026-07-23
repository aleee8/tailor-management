import { Router } from "express";
import { db, ordersTable, customersTable, workersTable, workerHoursTable, paymentsTable } from "@workspace/db";
import { eq, sql, desc, and, gte, lte } from "drizzle-orm";
import { GetDailyReportQueryParams, GetTopCustomersQueryParams } from "@workspace/api-zod";

const router = Router();

function dateFilter(col: any, from?: string, to?: string) {
  const filters = [];
  if (from) filters.push(gte(sql`date(${col})`, sql`${from}::date`));
  if (to)   filters.push(lte(sql`date(${col})`, sql`${to}::date`));
  return filters;
}

// GET /reports/daily  (legacy — kept for dashboard)
router.get("/reports/daily", async (req, res) => {
  try {
    const q = GetDailyReportQueryParams.safeParse(req.query);
    const days = q.success ? (q.data.days ?? 30) : 30;

    // Orders grouped by creation date
    const orderRows = await db.execute(sql`
      SELECT
        date(${ordersTable.createdAt}) as date,
        count(*)::int as "newOrders",
        count(*) filter (where ${ordersTable.status} = 'delivered')::int as "deliveredOrders"
      FROM ${ordersTable}
      WHERE ${ordersTable.createdAt} >= now() - (${days} || ' days')::interval
      GROUP BY date(${ordersTable.createdAt})
      ORDER BY date(${ordersTable.createdAt}) ASC
    `);

    // Payments grouped by actual payment date (not order date)
    const payRows = await db.execute(sql`
      SELECT
        date(${paymentsTable.createdAt}) as date,
        coalesce(sum(${paymentsTable.amount}::numeric), 0) as revenue
      FROM ${paymentsTable}
      WHERE ${paymentsTable.createdAt} >= now() - (${days} || ' days')::interval
      GROUP BY date(${paymentsTable.createdAt})
    `);

    const payMap: Record<string, number> = {};
    for (const r of payRows.rows as any[]) payMap[String(r.date)] = Number(r.revenue);

    res.json(orderRows.rows.map((r: any) => ({
      date: String(r.date),
      newOrders: Number(r.newOrders),
      deliveredOrders: Number(r.deliveredOrders),
      revenue: payMap[String(r.date)] ?? 0,
    })));
  } catch (err) {
    req.log.error({ err }, "Error getting daily report");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /reports/financial?from=&to=
router.get("/reports/financial", async (req, res) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };

    // Order-level metrics (price/count filtered by order creation date)
    const [orders] = await db
      .select({
        totalRevenue:    sql<number>`coalesce(sum(${ordersTable.price}::numeric), 0)`,
        outstandingDebt: sql<number>`coalesce(sum(${ordersTable.price}::numeric - ${ordersTable.paidAmount}::numeric) filter (where ${ordersTable.price}::numeric > ${ordersTable.paidAmount}::numeric and ${ordersTable.status} != 'delivered'), 0)`,
        totalOrders:     sql<number>`count(*)::int`,
        deliveredCount:  sql<number>`count(*) filter (where ${ordersTable.status} = 'delivered')::int`,
      })
      .from(ordersTable)
      .where(and(...dateFilter(ordersTable.createdAt, from, to)));

    // Cash collected = sum of payments made on their actual payment date
    const [collected] = await db
      .select({
        totalCollected: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric), 0)`,
      })
      .from(paymentsTable)
      .where(and(...dateFilter(paymentsTable.createdAt, from, to)));

    const [wages] = await db
      .select({
        totalWages: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric), 0)`,
      })
      .from(workerHoursTable)
      .where(and(...dateFilter(workerHoursTable.createdAt, from, to)));

    const totalCollected = Number(collected?.totalCollected ?? 0);
    const totalWages = Number(wages?.totalWages ?? 0);

    res.json({
      totalRevenue:    Number(orders?.totalRevenue ?? 0),
      totalCollected,
      outstandingDebt: Number(orders?.outstandingDebt ?? 0),
      totalWages,
      netProfit:       totalCollected - totalWages,
      totalOrders:     orders?.totalOrders ?? 0,
      deliveredCount:  orders?.deliveredCount ?? 0,
    });
  } catch (err) {
    req.log.error({ err }, "Error getting financial report");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /reports/orders-trend?from=&to=
router.get("/reports/orders-trend", async (req, res) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };

    // Orders grouped by creation date
    const orderRows = await db.execute(sql`
      SELECT
        date(${ordersTable.createdAt}) as date,
        count(*)::int as "newOrders",
        count(*) filter (where ${ordersTable.status} = 'delivered')::int as "deliveredOrders",
        coalesce(sum(${ordersTable.price}::numeric), 0) as revenue
      FROM ${ordersTable}
      WHERE 1=1
        ${from ? sql`AND date(${ordersTable.createdAt}) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(${ordersTable.createdAt}) <= ${to}::date`   : sql``}
      GROUP BY date(${ordersTable.createdAt})
      ORDER BY date(${ordersTable.createdAt}) ASC
    `);

    // Payments collected, grouped by actual payment date
    const payRows = await db.execute(sql`
      SELECT
        date(${paymentsTable.createdAt}) as date,
        coalesce(sum(${paymentsTable.amount}::numeric), 0) as collected
      FROM ${paymentsTable}
      WHERE 1=1
        ${from ? sql`AND date(${paymentsTable.createdAt}) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(${paymentsTable.createdAt}) <= ${to}::date`   : sql``}
      GROUP BY date(${paymentsTable.createdAt})
    `);

    const payMap: Record<string, number> = {};
    for (const r of payRows.rows as any[]) payMap[String(r.date)] = Number(r.collected);

    res.json(orderRows.rows.map((r: any) => ({
      date:            String(r.date),
      newOrders:       Number(r.newOrders),
      deliveredOrders: Number(r.deliveredOrders),
      collected:       payMap[String(r.date)] ?? 0,
      revenue:         Number(r.revenue),
    })));
  } catch (err) {
    req.log.error({ err }, "Error getting orders trend");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /reports/worker-performance?from=&to=
router.get("/reports/worker-performance", async (req, res) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };

    // Orders per worker in range (filtered by order creation date)
    const orderRows = await db
      .select({
        workerId:    workersTable.id,
        workerName:  workersTable.name,
        ordersCount: sql<number>`count(${ordersTable.id})::int`,
        revenue:     sql<number>`coalesce(sum(${ordersTable.price}::numeric), 0)`,
        pieces:      sql<number>`coalesce(sum(${ordersTable.piecesCount}), 0)`,
      })
      .from(workersTable)
      .leftJoin(
        ordersTable,
        and(
          eq(ordersTable.workerId, workersTable.id),
          ...(from ? [gte(sql`date(${ordersTable.createdAt})`, sql`${from}::date`)] : []),
          ...(to   ? [lte(sql`date(${ordersTable.createdAt})`, sql`${to}::date`)]   : []),
        )
      )
      .where(eq(workersTable.active, true))
      .groupBy(workersTable.id, workersTable.name)
      .orderBy(desc(sql`count(${ordersTable.id})`));

    // Cash collected per worker — from payments table filtered by payment date
    const collectedRows = await db.execute(sql`
      SELECT o.worker_id as "workerId", coalesce(sum(p.amount::numeric), 0) as collected
      FROM payments p
      JOIN orders o ON p.order_id = o.id
      WHERE o.worker_id IS NOT NULL
        ${from ? sql`AND date(p.created_at) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(p.created_at) <= ${to}::date`   : sql``}
      GROUP BY o.worker_id
    `);
    const collectedMap: Record<number, number> = {};
    for (const r of collectedRows.rows as any[]) collectedMap[Number(r.workerId)] = Number(r.collected);

    // Wages per worker in range
    const wageRows = await db
      .select({
        workerId:   workerHoursTable.workerId,
        totalWages: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric), 0)`,
        totalHours: sql<number>`coalesce(sum(${workerHoursTable.hoursWorked}::numeric), 0)`,
      })
      .from(workerHoursTable)
      .where(and(...dateFilter(workerHoursTable.createdAt, from, to)))
      .groupBy(workerHoursTable.workerId);

    const wageMap = Object.fromEntries(
      wageRows.map(w => [w.workerId, { wages: Number(w.totalWages), hours: Number(w.totalHours) }])
    );

    res.json(orderRows.map(r => {
      const collected = collectedMap[r.workerId] ?? 0;
      const wageData  = wageMap[r.workerId] ?? { wages: 0, hours: 0 };
      return {
        workerId:    r.workerId,
        workerName:  r.workerName,
        ordersCount: r.ordersCount,
        revenue:     Number(r.revenue),
        collected,
        wages:       wageData.wages,
        hours:       wageData.hours,
        profit:      collected - wageData.wages,
        pieces:      Number(r.pieces),
      };
    }));
  } catch (err) {
    req.log.error({ err }, "Error getting worker performance");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /reports/top-customers?from=&to=&limit=
router.get("/reports/top-customers", async (req, res) => {
  try {
    const q = GetTopCustomersQueryParams.safeParse(req.query);
    const limit = q.success ? (q.data.limit ?? 10) : 10;
    const { from, to } = req.query as { from?: string; to?: string };

    // Orders per customer (filtered by order creation date)
    const rows = await db
      .select({
        customerId:   customersTable.id,
        customerName: customersTable.name,
        totalOrders:  sql<number>`count(${ordersTable.id})::int`,
        totalSpent:   sql<number>`coalesce(sum(${ordersTable.price}::numeric), 0)`,
      })
      .from(customersTable)
      .leftJoin(
        ordersTable,
        and(
          eq(ordersTable.customerId, customersTable.id),
          ...(from ? [gte(sql`date(${ordersTable.createdAt})`, sql`${from}::date`)] : []),
          ...(to   ? [lte(sql`date(${ordersTable.createdAt})`, sql`${to}::date`)]   : []),
        )
      )
      .groupBy(customersTable.id, customersTable.name)
      .orderBy(desc(sql`coalesce(sum(${ordersTable.price}::numeric), 0)`))
      .limit(limit);

    // Actual cash paid per customer — from payments filtered by payment date
    const paidRows = await db.execute(sql`
      SELECT o.customer_id as "customerId", coalesce(sum(p.amount::numeric), 0) as "totalPaid"
      FROM payments p
      JOIN orders o ON p.order_id = o.id
      WHERE o.customer_id IS NOT NULL
        ${from ? sql`AND date(p.created_at) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(p.created_at) <= ${to}::date`   : sql``}
      GROUP BY o.customer_id
    `);
    const paidMap: Record<number, number> = {};
    for (const r of paidRows.rows as any[]) paidMap[Number(r.customerId)] = Number(r.totalPaid);

    res.json(rows.map(r => ({
      customerId:   r.customerId,
      customerName: r.customerName,
      totalOrders:  r.totalOrders,
      totalSpent:   Number(r.totalSpent),
      totalPaid:    paidMap[r.customerId] ?? 0,
    })));
  } catch (err) {
    req.log.error({ err }, "Error getting top customers");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /reports/status-breakdown?from=&to=
router.get("/reports/status-breakdown", async (req, res) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const [result] = await db
      .select({
        pending:    sql<number>`count(*) filter (where ${ordersTable.status} = 'pending')::int`,
        inProgress: sql<number>`count(*) filter (where ${ordersTable.status} = 'in_progress')::int`,
        ready:      sql<number>`count(*) filter (where ${ordersTable.status} = 'ready')::int`,
        delivered:  sql<number>`count(*) filter (where ${ordersTable.status} = 'delivered')::int`,
      })
      .from(ordersTable)
      .where(and(...dateFilter(ordersTable.createdAt, from, to)));

    res.json({
      pending:    result?.pending    ?? 0,
      inProgress: result?.inProgress ?? 0,
      ready:      result?.ready      ?? 0,
      delivered:  result?.delivered  ?? 0,
    });
  } catch (err) {
    req.log.error({ err }, "Error getting status breakdown");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
