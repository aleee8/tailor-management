import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";

/**
 * Login sessions. Persisted rather than held in memory so a server restart,
 * redeploy, or platform sleep doesn't log every employee out mid-shift.
 */
export const sessionsTable = pgTable("sessions", {
  token: text("token").primaryKey(),
  role: text("role").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("sessions_expires_at_idx").on(t.expiresAt),
]);

export type Session = typeof sessionsTable.$inferSelect;
