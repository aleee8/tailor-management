import { readFileSync } from "fs";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL must be set. Copy .env.example to .env in the repo root and " +
      "paste your Postgres connection string, then restart.",
  );
}

/**
 * Local Postgres speaks plaintext; hosted providers (Supabase, Neon, RDS…)
 * refuse unencrypted connections. Decide from the host rather than making every
 * developer remember an sslmode query parameter.
 */
function sslFor(url: string): pg.PoolConfig["ssl"] {
  if (process.env.DATABASE_SSL === "false") return undefined;

  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    // Unparseable URL — let pg produce the connection error instead of guessing.
  }
  const isLocal =
    host === "" || host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (isLocal && process.env.DATABASE_SSL !== "true") return undefined;

  // Supabase serves a certificate signed by its own CA, which Node's default
  // trust store doesn't carry. Point PGSSLROOTCERT at the CA file downloaded
  // from the project's database settings to verify the chain properly;
  // without it, encrypt the connection but skip chain verification.
  const caPath = process.env.PGSSLROOTCERT;
  if (caPath) return { ca: readFileSync(caPath, "utf8") };
  return { rejectUnauthorized: false };
}

export const pool = new Pool({
  connectionString,
  ssl: sslFor(connectionString),
  // A shop floor runs a handful of concurrent requests; Supabase's free tier
  // caps direct connections, so stay well under it.
  max: Number(process.env.DATABASE_POOL_MAX ?? 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
});

// An idle client dropped by the provider emits 'error' on the pool. Without a
// listener Node treats it as an unhandled error event and kills the server.
pool.on("error", (err) => {
  console.error("[db] idle client error", err);
});

export const db = drizzle(pool, { schema });

export * from "./schema";
