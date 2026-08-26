/**
 * Connectivity check: proves DATABASE_URL points at a reachable Postgres, then
 * reports which of the app's tables exist and how many rows each holds.
 *
 * Run with: pnpm --filter @workspace/db run check
 */
import { config as loadEnv } from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
// override: a stale user-level DATABASE_URL on this machine would otherwise
// win over the project's own .env — see artifacts/api-server/src/lib/env.ts.
loadEnv({ path: path.join(here, "../../../.env"), override: true, quiet: true });

const { pool } = await import("./index");

const EXPECTED = [
  "customers",
  "workers",
  "orders",
  "payments",
  "worker_hours",
  "order_assignments",
  "tafseel_orders",
  "sessions",
];

try {
  const info = await pool.query<{ version: string; db: string }>(
    "select version() as version, current_database() as db",
  );
  const { version, db: dbName } = info.rows[0]!;
  console.log(`[check] connected to "${dbName}" — ${version.split(",")[0]}`);

  const { rows } = await pool.query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = 'public'",
  );
  const present = new Set(rows.map((r) => r.table_name));

  const missing = EXPECTED.filter((t) => !present.has(t));

  for (const table of EXPECTED) {
    if (!present.has(table)) {
      console.log(`[check]   ${table.padEnd(18)} MISSING`);
      continue;
    }
    // Table names come from the fixed EXPECTED list, never from user input.
    const count = await pool.query<{ n: string }>(`select count(*)::text as n from "${table}"`);
    console.log(`[check]   ${table.padEnd(18)} ${count.rows[0]!.n} rows`);
  }

  if (missing.length) {
    console.error(
      `[check] ${missing.length} table(s) missing — run: pnpm run db:push`,
    );
    process.exitCode = 1;
  } else {
    console.log("[check] schema is up to date");
  }
} finally {
  await pool.end();
}
