import { randomBytes } from "crypto";
import { db, sessionsTable } from "@workspace/db";
import { eq, lt } from "drizzle-orm";

export type Role = "admin" | "reception" | "worker" | "delivery";

export type SessionData =
  | { role: "admin" }
  | { role: "reception" }
  | { role: "worker" }
  | { role: "delivery" };

const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const VALID_ROLES: readonly string[] = ["admin", "reception", "worker", "delivery"];

export async function createSession(data: SessionData): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessionsTable).values({
    token,
    role: data.role,
    expiresAt: new Date(Date.now() + TTL_MS),
  });
  return token;
}

export async function getSession(token: string): Promise<SessionData | null> {
  const [row] = await db.select().from(sessionsTable).where(eq(sessionsTable.token, token));
  if (!row) return null;
  if (row.expiresAt.getTime() < Date.now()) {
    await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
    return null;
  }
  // Guard against a role value that is no longer recognised (e.g. a role removed
  // in a later version) rather than trusting whatever text is in the column.
  if (!VALID_ROLES.includes(row.role)) return null;
  return { role: row.role as Role } as SessionData;
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
}

/** Drop rows that are past their TTL so the table doesn't grow without bound. */
export async function purgeExpiredSessions(): Promise<void> {
  await db.delete(sessionsTable).where(lt(sessionsTable.expiresAt, new Date()));
}
