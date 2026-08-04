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

    // Order-level metrics (price/count filtered by order creation date).
    // USD and LBP orders are never summed together — LBP prices are stored as
    // raw ل.ل, not a USD-equivalent, so each money figure is split by currency.
    const [orders] = await db
      .select({
        totalRevenueUSD:    sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        totalRevenueLBP:    sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where ${ordersTable.currency} = 'LBP'), 0)`,
        outstandingDebtUSD: sql<number>`coalesce(sum(${ordersTable.price}::numeric - ${ordersTable.paidAmount}::numeric) filter (where ${ordersTable.price}::numeric > ${ordersTable.paidAmount}::numeric and ${ordersTable.status} != 'delivered' and coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        outstandingDebtLBP: sql<number>`coalesce(sum(${ordersTable.price}::numeric - ${ordersTable.paidAmount}::numeric) filter (where ${ordersTable.price}::numeric > ${ordersTable.paidAmount}::numeric and ${ordersTable.status} != 'delivered' and ${ordersTable.currency} = 'LBP'), 0)`,
        totalOrders:     sql<number>`count(*)::int`,
        deliveredCount:  sql<number>`count(*) filter (where ${ordersTable.status} = 'delivered')::int`,
      })
      .from(ordersTable)
      .where(and(...dateFilter(ordersTable.createdAt, from, to)));

    // Cash collected = sum of payments made on their actual payment date, split
    // by the paid order's currency.
    const [collected] = await db
      .select({
        totalCollectedUSD: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        totalCollectedLBP: sql<number>`coalesce(sum(${paymentsTable.amount}::numeric) filter (where ${ordersTable.currency} = 'LBP'), 0)`,
      })
      .from(paymentsTable)
      .leftJoin(ordersTable, eq(paymentsTable.orderId, ordersTable.id))
      .where(and(...dateFilter(paymentsTable.createdAt, from, to)));

    // Wage entries carry their own currency — split the same way collections are split.
    const [wages] = await db
      .select({
        totalWagesUSD: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where coalesce(${workerHoursTable.currency}, 'USD') = 'USD'), 0)`,
        totalWagesLBP: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where ${workerHoursTable.currency} = 'LBP'), 0)`,
      })
      .from(workerHoursTable)
      .where(and(...dateFilter(workerHoursTable.createdAt, from, to)));

    const totalCollectedUSD = Number(collected?.totalCollectedUSD ?? 0);
    const totalCollectedLBP = Number(collected?.totalCollectedLBP ?? 0);
    const totalWagesUSD = Number(wages?.totalWagesUSD ?? 0);
    const totalWagesLBP = Number(wages?.totalWagesLBP ?? 0);

    res.json({
      totalRevenueUSD:    Number(orders?.totalRevenueUSD ?? 0),
      totalRevenueLBP:    Number(orders?.totalRevenueLBP ?? 0),
      totalCollectedUSD,
      totalCollectedLBP,
      outstandingDebtUSD: Number(orders?.outstandingDebtUSD ?? 0),
      outstandingDebtLBP: Number(orders?.outstandingDebtLBP ?? 0),
      totalWagesUSD,
      totalWagesLBP,
      netProfitUSD:    totalCollectedUSD - totalWagesUSD,
      netProfitLBP:    totalCollectedLBP - totalWagesLBP,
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

    // Orders grouped by creation date. USD and LBP orders are never summed
    // together — LBP prices are stored as raw ل.ل, not a USD-equivalent.
    const orderRows = await db.execute(sql`
      SELECT
        date(${ordersTable.createdAt}) as date,
        count(*)::int as "newOrders",
        count(*) filter (where ${ordersTable.status} = 'delivered')::int as "deliveredOrders",
        coalesce(sum(${ordersTable.price}::numeric) filter (where coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0) as "revenueUSD",
        coalesce(sum(${ordersTable.price}::numeric) filter (where ${ordersTable.currency} = 'LBP'), 0) as "revenueLBP"
      FROM ${ordersTable}
      WHERE 1=1
        ${from ? sql`AND date(${ordersTable.createdAt}) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(${ordersTable.createdAt}) <= ${to}::date`   : sql``}
      GROUP BY date(${ordersTable.createdAt})
      ORDER BY date(${ordersTable.createdAt}) ASC
    `);

    // Payments collected, grouped by actual payment date and the paid order's currency
    const payRows = await db.execute(sql`
      SELECT
        date(p.created_at) as date,
        coalesce(sum(p.amount::numeric) filter (where coalesce(o.currency, 'USD') = 'USD'), 0) as "collectedUSD",
        coalesce(sum(p.amount::numeric) filter (where o.currency = 'LBP'), 0) as "collectedLBP"
      FROM payments p
      LEFT JOIN orders o ON o.id = p.order_id
      WHERE 1=1
        ${from ? sql`AND date(p.created_at) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(p.created_at) <= ${to}::date`   : sql``}
      GROUP BY date(p.created_at)
    `);

    const payMap: Record<string, { collectedUSD: number; collectedLBP: number }> = {};
    for (const r of payRows.rows as any[]) {
      payMap[String(r.date)] = { collectedUSD: Number(r.collectedUSD), collectedLBP: Number(r.collectedLBP) };
    }

    res.json(orderRows.rows.map((r: any) => ({
      date:            String(r.date),
      newOrders:       Number(r.newOrders),
      deliveredOrders: Number(r.deliveredOrders),
      collectedUSD:    payMap[String(r.date)]?.collectedUSD ?? 0,
      collectedLBP:    payMap[String(r.date)]?.collectedLBP ?? 0,
      revenueUSD:      Number(r.revenueUSD),
      revenueLBP:      Number(r.revenueLBP),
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

    // Orders per worker in range (filtered by order creation date). USD and LBP
    // orders are never summed together — LBP prices are raw ل.ل, not USD.
    const orderRows = await db
      .select({
        workerId:    workersTable.id,
        workerName:  workersTable.name,
        ordersCount: sql<number>`count(${ordersTable.id})::int`,
        revenueUSD:  sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        revenueLBP:  sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where ${ordersTable.currency} = 'LBP'), 0)`,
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

    // Cash collected per worker — from payments table filtered by payment date, split by currency
    const collectedRows = await db.execute(sql`
      SELECT o.worker_id as "workerId",
        coalesce(sum(p.amount::numeric) filter (where coalesce(o.currency, 'USD') = 'USD'), 0) as "collectedUSD",
        coalesce(sum(p.amount::numeric) filter (where o.currency = 'LBP'), 0) as "collectedLBP"
      FROM payments p
      JOIN orders o ON p.order_id = o.id
      WHERE o.worker_id IS NOT NULL
        ${from ? sql`AND date(p.created_at) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(p.created_at) <= ${to}::date`   : sql``}
      GROUP BY o.worker_id
    `);
    const collectedMap: Record<number, { collectedUSD: number; collectedLBP: number }> = {};
    for (const r of collectedRows.rows as any[]) {
      collectedMap[Number(r.workerId)] = { collectedUSD: Number(r.collectedUSD), collectedLBP: Number(r.collectedLBP) };
    }

    // Wages per worker in range — wage entries carry their own currency
    const wageRows = await db
      .select({
        workerId:      workerHoursTable.workerId,
        totalWagesUSD: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where coalesce(${workerHoursTable.currency}, 'USD') = 'USD'), 0)`,
        totalWagesLBP: sql<number>`coalesce(sum(${workerHoursTable.amount}::numeric) filter (where ${workerHoursTable.currency} = 'LBP'), 0)`,
        totalHours:    sql<number>`coalesce(sum(${workerHoursTable.hoursWorked}::numeric), 0)`,
      })
      .from(workerHoursTable)
      .where(and(...dateFilter(workerHoursTable.createdAt, from, to)))
      .groupBy(workerHoursTable.workerId);

    const wageMap = Object.fromEntries(
      wageRows.map(w => [w.workerId, { wagesUSD: Number(w.totalWagesUSD), wagesLBP: Number(w.totalWagesLBP), hours: Number(w.totalHours) }])
    );

    res.json(orderRows.map(r => {
      const collected = collectedMap[r.workerId] ?? { collectedUSD: 0, collectedLBP: 0 };
      const wageData  = wageMap[r.workerId] ?? { wagesUSD: 0, wagesLBP: 0, hours: 0 };
      return {
        workerId:    r.workerId,
        workerName:  r.workerName,
        ordersCount: r.ordersCount,
        revenueUSD:  Number(r.revenueUSD),
        revenueLBP:  Number(r.revenueLBP),
        collectedUSD: collected.collectedUSD,
        collectedLBP: collected.collectedLBP,
        wagesUSD:    wageData.wagesUSD,
        wagesLBP:    wageData.wagesLBP,
        hours:       wageData.hours,
        profitUSD:   collected.collectedUSD - wageData.wagesUSD,
        profitLBP:   collected.collectedLBP - wageData.wagesLBP,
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

    // Orders per customer (filtered by order creation date). USD and LBP orders
    // are never summed together — LBP prices are raw ل.ل, not USD. Ranked by
    // order count rather than a spend total, since a blended spend total across
    // currencies isn't a meaningful ranking key.
    const rows = await db
      .select({
        customerId:    customersTable.id,
        customerName:  customersTable.name,
        totalOrders:   sql<number>`count(${ordersTable.id})::int`,
        totalSpentUSD: sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        totalSpentLBP: sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where ${ordersTable.currency} = 'LBP'), 0)`,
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
      .orderBy(desc(sql`count(${ordersTable.id})`))
      .limit(limit);

    // Actual cash paid per customer — from payments filtered by payment date, split by currency
    const paidRows = await db.execute(sql`
      SELECT o.customer_id as "customerId",
        coalesce(sum(p.amount::numeric) filter (where coalesce(o.currency, 'USD') = 'USD'), 0) as "totalPaidUSD",
        coalesce(sum(p.amount::numeric) filter (where o.currency = 'LBP'), 0) as "totalPaidLBP"
      FROM payments p
      JOIN orders o ON p.order_id = o.id
      WHERE o.customer_id IS NOT NULL
        ${from ? sql`AND date(p.created_at) >= ${from}::date` : sql``}
        ${to   ? sql`AND date(p.created_at) <= ${to}::date`   : sql``}
      GROUP BY o.customer_id
    `);
    const paidMap: Record<number, { totalPaidUSD: number; totalPaidLBP: number }> = {};
    for (const r of paidRows.rows as any[]) {
      paidMap[Number(r.customerId)] = { totalPaidUSD: Number(r.totalPaidUSD), totalPaidLBP: Number(r.totalPaidLBP) };
    }

    res.json(rows.map(r => {
      const paid = paidMap[r.customerId] ?? { totalPaidUSD: 0, totalPaidLBP: 0 };
      return {
        customerId:    r.customerId,
        customerName:  r.customerName,
        totalOrders:   r.totalOrders,
        totalSpentUSD: Number(r.totalSpentUSD),
        totalSpentLBP: Number(r.totalSpentLBP),
        totalPaidUSD:  paid.totalPaidUSD,
        totalPaidLBP:  paid.totalPaidLBP,
      };
    }));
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
