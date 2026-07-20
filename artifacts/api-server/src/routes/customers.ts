import { Router } from "express";
import { db, customersTable, ordersTable } from "@workspace/db";
import { eq, ilike, or, sql, desc } from "drizzle-orm";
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

    let customers;
    if (search) {
      customers = await db
        .select()
        .from(customersTable)
        .where(or(ilike(customersTable.name, `%${search}%`), ilike(customersTable.phone, `%${search}%`)))
        .orderBy(desc(customersTable.createdAt));
    } else {
      customers = await db.select().from(customersTable).orderBy(desc(customersTable.createdAt));
    }

    const enriched = await Promise.all(
      customers.map(async (c) => {
        const [stats] = await db
          .select({
            totalOrders: sql<number>`count(*)::int`,
            totalSpent: sql<number>`coalesce(sum(${ordersTable.price}::numeric), 0)`,
          })
          .from(ordersTable)
          .where(eq(ordersTable.customerId, c.id));
        return {
          ...c,
          createdAt: c.createdAt.toISOString(),
          totalOrders: stats?.totalOrders ?? 0,
          totalSpent: Number(stats?.totalSpent ?? 0),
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
    const [customer] = await db.insert(customersTable).values(body.data).returning();
    res.status(201).json({ ...customer, createdAt: customer.createdAt.toISOString(), totalOrders: 0, totalSpent: 0 });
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
    const [stats] = await db
      .select({
        totalOrders: sql<number>`count(*)::int`,
        totalSpent: sql<number>`coalesce(sum(${ordersTable.price}::numeric), 0)`,
      })
      .from(ordersTable)
      .where(eq(ordersTable.customerId, id));
    res.json({
      ...customer,
      createdAt: customer.createdAt.toISOString(),
      totalOrders: stats?.totalOrders ?? 0,
      totalSpent: Number(stats?.totalSpent ?? 0),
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
    res.json({ ...customer, createdAt: customer.createdAt.toISOString(), totalOrders: 0, totalSpent: 0 });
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
