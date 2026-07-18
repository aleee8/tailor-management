import { Router } from "express";
import { db, ordersTable, customersTable } from "@workspace/db";
import { eq, sql, desc } from "drizzle-orm";
import { GetDailyReportQueryParams, GetTopCustomersQueryParams } from "@workspace/api-zod";

const router = Router();

// GET /reports/daily
router.get("/reports/daily", async (req, res) => {
  try {
    const q = GetDailyReportQueryParams.safeParse(req.query);
    const days = q.success ? (q.data.days ?? 30) : 30;

    const rows = await db.execute(
      sql`
        SELECT
          date(${ordersTable.createdAt}) as date,
          count(*)::int as "newOrders",
          count(*) filter (where ${ordersTable.status} = 'delivered')::int as "deliveredOrders",
          coalesce(sum(${ordersTable.paidAmount}::numeric), 0) as revenue
        FROM ${ordersTable}
        WHERE ${ordersTable.createdAt} >= now() - (${days} || ' days')::interval
        GROUP BY date(${ordersTable.createdAt})
        ORDER BY date(${ordersTable.createdAt}) ASC
      `
    );

    res.json(
      rows.rows.map((r: any) => ({
        date: String(r.date),
        newOrders: Number(r.newOrders),
        deliveredOrders: Number(r.deliveredOrders),
        revenue: Number(r.revenue),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Error getting daily report");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /reports/top-customers
router.get("/reports/top-customers", async (req, res) => {
  try {
    const q = GetTopCustomersQueryParams.safeParse(req.query);
    const limit = q.success ? (q.data.limit ?? 10) : 10;

    const rows = await db
      .select({
        customerId: customersTable.id,
        customerName: customersTable.name,
        totalOrders: sql<number>`count(${ordersTable.id})::int`,
        totalSpent: sql<number>`coalesce(sum(${ordersTable.price}::numeric), 0)`,
      })
      .from(customersTable)
      .leftJoin(ordersTable, eq(ordersTable.customerId, customersTable.id))
      .groupBy(customersTable.id, customersTable.name)
      .orderBy(desc(sql`sum(${ordersTable.price}::numeric)`))
      .limit(limit);

    res.json(
      rows.map((r) => ({
        customerId: r.customerId,
        customerName: r.customerName,
        totalOrders: r.totalOrders,
        totalSpent: Number(r.totalSpent),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Error getting top customers");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /reports/status-breakdown
router.get("/reports/status-breakdown", async (req, res) => {
  try {
    const [result] = await db
      .select({
        pending: sql<number>`count(*) filter (where ${ordersTable.status} = 'pending')::int`,
        inProgress: sql<number>`count(*) filter (where ${ordersTable.status} = 'in_progress')::int`,
        ready: sql<number>`count(*) filter (where ${ordersTable.status} = 'ready')::int`,
        delivered: sql<number>`count(*) filter (where ${ordersTable.status} = 'delivered')::int`,
      })
      .from(ordersTable);

    res.json({
      pending: result?.pending ?? 0,
      inProgress: result?.inProgress ?? 0,
      ready: result?.ready ?? 0,
      delivered: result?.delivered ?? 0,
    });
  } catch (err) {
    req.log.error({ err }, "Error getting status breakdown");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
