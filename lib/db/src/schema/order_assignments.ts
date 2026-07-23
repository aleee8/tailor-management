import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { ordersTable } from "./orders";
import { workersTable } from "./workers";

export const orderAssignmentsTable = pgTable("order_assignments", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => ordersTable.id, { onDelete: "cascade" }),
  workerId: integer("worker_id").references(() => workersTable.id),
  // Snapshot of the worker's name at assignment time — stays readable even if the worker is later renamed/removed
  workerName: text("worker_name"),
  assignedAt: timestamp("assigned_at").defaultNow().notNull(),
});
