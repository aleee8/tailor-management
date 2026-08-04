import { Router } from "express";
import { db, customersTable, ordersTable } from "@workspace/db";
import { eq, ilike, or, sql, desc, and } from "drizzle-orm";
import {
  ListCustomersQueryParams,
  CreateCustomerBody,
  GetCustomerParams,
  UpdateCustomerBody,
  UpdateCustomerParams,
  DeleteCustomerParams,
  GetCustomerOrdersParams,
} from "@workspace/api-zod";

const router = Router();

// GET /customers
router.get("/customers", async (req, res) => {
  try {
    const query = ListCustomersQueryParams.safeParse(req.query);
    const search = query.success ? query.data.search : undefined;

    // Delivery accounts only browse the customers they personally added,
    // not the whole customer book.
    const deliveryScope = req.sessionData?.role === "delivery"
      ? eq(customersTable.addedByRole, "delivery")
      : undefined;

    const customers = await db
      .select()
      .from(customersTable)
      .where(
        and(
          search ? or(ilike(customersTable.name, `%${search}%`), ilike(customersTable.phone, `%${search}%`)) : undefined,
          deliveryScope
        )
      )
      .orderBy(desc(customersTable.createdAt));

    const enriched = await Promise.all(
      customers.map(async (c) => {
        // USD and LBP orders are never summed together — LBP prices are stored
        // as raw ل.ل, not a USD-equivalent.
        const [stats] = await db
          .select({
            totalOrders: sql<number>`count(*)::int`,
            totalSpentUSD: sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
            totalSpentLBP: sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where ${ordersTable.currency} = 'LBP'), 0)`,
          })
          .from(ordersTable)
          .where(eq(ordersTable.customerId, c.id));
        return {
          ...c,
          createdAt: c.createdAt.toISOString(),
          totalOrders: stats?.totalOrders ?? 0,
          totalSpentUSD: Number(stats?.totalSpentUSD ?? 0),
          totalSpentLBP: Number(stats?.totalSpentLBP ?? 0),
        };
      })
    );

    res.json(enriched);
  } catch (err) {
    req.log.error({ err }, "Error listing customers");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /customers
router.post("/customers", async (req, res) => {
  try {
    const body = CreateCustomerBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }
    const [customer] = await db
      .insert(customersTable)
      .values({ ...body.data, addedByRole: req.sessionData?.role ?? null })
      .returning();
    res.status(201).json({ ...customer, createdAt: customer.createdAt.toISOString(), totalOrders: 0, totalSpentUSD: 0, totalSpentLBP: 0 });
  } catch (err) {
    req.log.error({ err }, "Error creating customer");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /customers/:id
router.get("/customers/:id", async (req, res) => {
  try {
    const { id } = GetCustomerParams.parse(req.params);
    const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, id));
    if (!customer) { res.status(404).json({ error: "Not found" }); return; }
    // USD and LBP orders are never summed together — LBP prices are stored as
    // raw ل.ل, not a USD-equivalent.
    const [stats] = await db
      .select({
        totalOrders: sql<number>`count(*)::int`,
        totalSpentUSD: sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where coalesce(${ordersTable.currency}, 'USD') = 'USD'), 0)`,
        totalSpentLBP: sql<number>`coalesce(sum(${ordersTable.price}::numeric) filter (where ${ordersTable.currency} = 'LBP'), 0)`,
      })
      .from(ordersTable)
      .where(eq(ordersTable.customerId, id));
    res.json({
      ...customer,
      createdAt: customer.createdAt.toISOString(),
      totalOrders: stats?.totalOrders ?? 0,
      totalSpentUSD: Number(stats?.totalSpentUSD ?? 0),
      totalSpentLBP: Number(stats?.totalSpentLBP ?? 0),
    });
  } catch (err) {
    req.log.error({ err }, "Error getting customer");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /customers/:id
router.patch("/customers/:id", async (req, res) => {
  try {
    const { id } = UpdateCustomerParams.parse(req.params);
    const body = UpdateCustomerBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Invalid input" }); return; }
    const [customer] = await db.update(customersTable).set(body.data).where(eq(customersTable.id, id)).returning();
    if (!customer) { res.status(404).json({ error: "Not found" }); return; }
    res.json({ ...customer, createdAt: customer.createdAt.toISOString(), totalOrders: 0, totalSpentUSD: 0, totalSpentLBP: 0 });
  } catch (err) {
    req.log.error({ err }, "Error updating customer");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /customers/:id
router.delete("/customers/:id", async (req, res) => {
  try {
    const { id } = DeleteCustomerParams.parse(req.params);
    // nullify customerId on related orders first to avoid FK violation
    await db.update(ordersTable).set({ customerId: null }).where(eq(ordersTable.customerId, id));
    await db.delete(customersTable).where(eq(customersTable.id, id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Error deleting customer");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /customers/:id/orders
router.get("/customers/:id/orders", async (req, res) => {
  try {
    const { id } = GetCustomerOrdersParams.parse(req.params);
    const orders = await db.select().from(ordersTable).where(eq(ordersTable.customerId, id)).orderBy(desc(ordersTable.createdAt));
    const mapped = orders.map((o) => ({
      ...o,
      price: Number(o.price),
      paidAmount: Number(o.paidAmount),
      createdAt: o.createdAt.toISOString(),
    }));
    res.json(mapped);
  } catch (err) {
    req.log.error({ err }, "Error getting customer orders");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
