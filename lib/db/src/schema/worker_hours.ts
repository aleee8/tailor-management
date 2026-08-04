import { pgTable, serial, integer, text, numeric, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { workersTable } from "./workers";

export const workerHoursTable = pgTable("worker_hours", {
  id: serial("id").primaryKey(),
  workerId: integer("worker_id").notNull().references(() => workersTable.id),
  date: date("date").notNull(),
  fromTime: text("from_time").notNull(),   // e.g. "08:00"
  toTime: text("to_time").notNull(),       // e.g. "14:30"
  hoursWorked: numeric("hours_worked", { precision: 5, scale: 2 }).notNull(),
  // LBP wages are stored raw (input ×1000, same convention as orders), so these
  // need the same headroom as orders.price — numeric(10,2) overflows on large
  // LBP rates and the insert throws.
  hourlyRate: numeric("hourly_rate", { precision: 12, scale: 2 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("USD"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertWorkerHoursSchema = createInsertSchema(workerHoursTable).omit({ id: true, createdAt: true });
export type InsertWorkerHours = (typeof insertWorkerHoursSchema extends { parse: (x: any) => infer O } ? O : never);
export type WorkerHours = typeof workerHoursTable.$inferSelect;
