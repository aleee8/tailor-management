import { pgTable, serial, integer, numeric, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { ordersTable } from "./orders";

export const paymentsTable = pgTable("payments", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => ordersTable.id),
  // precision must match orders.price/paid_amount (12,2) — LBP amounts are stored
  // raw (input ×1000), so a large LBP order overflows numeric(10,2) and the
  // payment insert throws while the order itself saves fine.
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPaymentSchema = createInsertSchema(paymentsTable).omit({ id: true, createdAt: true });
export type InsertPayment = (typeof insertPaymentSchema extends { parse: (x: any) => infer O } ? O : never);
export type Payment = typeof paymentsTable.$inferSelect;
