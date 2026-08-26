import { defineConfig } from "drizzle-kit";
import { config as loadEnv } from "dotenv";
import path from "path";

// drizzle-kit is a CLI, so it can't be given node's --env-file flag the way the
// API server is. Load the repo-root .env here instead.
loadEnv({ path: path.join(__dirname, "../../.env"), override: true, quiet: true });

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Copy .env.example to .env in the repo root and " +
      "paste your Postgres connection string.",
  );
}

const host = (() => {
  try {
    return new URL(process.env.DATABASE_URL).hostname;
  } catch {
    return "";
  }
})();
const isLocal = host === "" || host === "localhost" || host === "127.0.0.1" || host === "::1";

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts").split(path.sep).join("/"),
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
    // Same reasoning as lib/db/src/index.ts: hosted Postgres requires TLS, and
    // Supabase's CA isn't in Node's default trust store.
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
  },
});
