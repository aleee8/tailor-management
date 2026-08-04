import { pgTable, serial, text, integer, numeric, timestamp, pgEnum, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { customersTable } from "./customers";
import { workersTable } from "./workers";

export const orderStatusEnum = pgEnum("order_status", ["pending", "in_progress", "ready", "delivered"]);

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: text("order_number").notNull().unique(),
  customerId: integer("customer_id").references(() => customersTable.id),
  workerId: integer("worker_id").references(() => workersTable.id),
  bagColor: text("bag_color"),
  piecesCount: integer("pieces_count").notNull().default(1),
  status: orderStatusEnum("status").notNull().default("pending"),
  deliveryDate: text("delivery_date"),
  deliveryTime: text("delivery_time"),
  price: numeric("price", { precision: 12, scale: 2 }).notNull().default("0"),
  paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  currency: text("currency").notNull().default("USD"),
  notes: text("notes"),
  addedByRole: text("added_by_role"),
  outForDelivery: boolean("out_for_delivery").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertOrderSchema = createInsertSchema(ordersTable).omit({ id: true, orderNumber: true, createdAt: true });
export type InsertOrder = (typeof insertOrderSchema extends { parse: (x: any) => infer O } ? O : never);
export type Order = typeof ordersTable.$inferSelect;
