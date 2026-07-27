import { pgTable, serial, integer, text, numeric, timestamp, jsonb } from "drizzle-orm/pg-core";
import { customersTable } from "./customers";

export type TafseelMeasurements = {
  chest?: string;     // صدر
  shoulder?: string;  // كتف
  waist?: string;     // خصر
  hip?: string;       // ورك
  length?: string;    // طول
  sleeve?: string;    // كم
  neck?: string;      // رقبة
  inseam?: string;    // طول الداخل
  thigh?: string;     // فخذ
  extra?: string;     // إضافي / ملاحظة قياسات
};

export const tafseelOrdersTable = pgTable("tafseel_orders", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").references(() => customersTable.id, { onDelete: "set null" }),
  customerName: text("customer_name"),
  type: text("type").notNull(),             // النوع: بدلة، قميص، بنطال…
  quantity: integer("quantity").notNull().default(1),  // الاعداد
  deadline: text("deadline"),               // الوقت (YYYY-MM-DD)
  measurements: jsonb("measurements").$type<TafseelMeasurements>(),
  status: text("status").notNull().default("pending"),
  price: numeric("price", { precision: 12, scale: 2 }).notNull().default("0"),
  paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
