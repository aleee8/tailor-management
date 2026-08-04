import { randomBytes } from "crypto";

export type SessionData =
  | { role: "admin" }
  | { role: "reception" }
  | { role: "worker" }
  | { role: "delivery" };

type Entry = { data: SessionData; expiresAt: number };

const store = new Map<string, Entry>();

const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function createSession(data: SessionData): string {
  const token = randomBytes(32).toString("hex");
  store.set(token, { data, expiresAt: Date.now() + TTL_MS });
  return token;
}

export function getSession(token: string): SessionData | null {
  const entry = store.get(token);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) { store.delete(token); return null; }
  return entry.data;
}

export function deleteSession(token: string): void {
  store.delete(token);
}
