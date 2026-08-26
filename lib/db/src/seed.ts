/**
 * Seeds the shop's starting roster. Safe to re-run: a worker whose name is
 * already in the table is left untouched, so this never duplicates rows or
 * overwrites edits made in the UI.
 *
 * Run with: pnpm --filter @workspace/db run seed
 */
import { config as loadEnv } from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
// override: a stale user-level DATABASE_URL on this machine would otherwise
// win over the project's own .env — see artifacts/api-server/src/lib/env.ts.
loadEnv({ path: path.join(here, "../../../.env"), override: true, quiet: true });

const { db, pool, workersTable } = await import("./index");

// ─── Edit this list to match the real shop roster ──────────────────────────
// specialty must be one of: خياط عام، تفصيل رجالي، تفصيل نسائي، تطريز، كوي، قصاص
const WORKERS: Array<{ name: string; specialty: string; hourlyRate?: string }> = [
  { name: "عامل ١", specialty: "خياط عام" },
  { name: "عامل ٢", specialty: "خياط عام" },
  { name: "عامل ٣", specialty: "تفصيل رجالي" },
  { name: "عامل ٤", specialty: "تفصيل رجالي" },
  { name: "عامل ٥", specialty: "تفصيل نسائي" },
  { name: "عامل ٦", specialty: "تفصيل نسائي" },
  { name: "عامل ٧", specialty: "تطريز" },
  { name: "عامل ٨", specialty: "تطريز" },
  { name: "عامل ٩", specialty: "كوي" },
  { name: "عامل ١٠", specialty: "قصاص" },
  { name: "عامل ١١", specialty: "خياط عام" },
];
// ───────────────────────────────────────────────────────────────────────────

async function main() {
  const existing = await db.select({ name: workersTable.name }).from(workersTable);
  const known = new Set(existing.map((w) => w.name));

  const toInsert = WORKERS.filter((w) => !known.has(w.name));

  if (toInsert.length) {
    await db.insert(workersTable).values(
      toInsert.map((w) => ({
        name: w.name,
        specialty: w.specialty,
        hourlyRate: w.hourlyRate ?? null,
        active: true,
      })),
    );
  }

  console.log(
    `[seed] workers: ${toInsert.length} added, ${WORKERS.length - toInsert.length} already present ` +
      `(${existing.length + toInsert.length} total in table)`,
  );
}

try {
  await main();
} finally {
  await pool.end();
}
