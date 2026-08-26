/**
 * Loads the repo-root `.env` before anything else reads `process.env`.
 *
 * Import this first in `index.ts` — several modules (routes/auth.ts, lib/db)
 * read their configuration at module-evaluation time, and ESM evaluates imports
 * in order, so anything imported ahead of this would see an empty environment.
 *
 * `override: true` is deliberate. This machine carries a stale user-level
 * `DATABASE_URL` left over from an earlier local-Postgres setup, and neither
 * dotenv's default nor node's `--env-file` replaces a variable that is already
 * set — the checked-out project's own config would silently lose to it. In a
 * real deployment there is no `.env` file at all (it's gitignored), so platform
 * secrets are never at risk of being overridden.
 */
import { existsSync } from "fs";
import path from "path";
import { config as loadEnv } from "dotenv";

function findEnvFile(): string | undefined {
  // dist/index.mjs sits at artifacts/api-server/dist, so the repo root is a few
  // levels up. Start from cwd too, since `node dist/index.mjs` may be invoked
  // from anywhere.
  const starts = [__dirname, process.cwd()];
  for (const start of starts) {
    let dir = start;
    for (let i = 0; i < 5; i++) {
      const candidate = path.join(dir, ".env");
      if (existsSync(candidate)) return candidate;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return undefined;
}

const envPath = findEnvFile();

if (envPath) {
  loadEnv({ path: envPath, override: true, quiet: true });
  console.log(`[env] loaded ${envPath}`);
} else {
  console.log("[env] no .env file found — using the ambient environment");
}
