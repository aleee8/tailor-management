import "./lib/env";
import app from "./app";
import { logger } from "./lib/logger";
import { purgeExpiredSessions } from "./lib/sessions";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Expired session rows are only removed lazily on lookup, so sweep them
  // periodically to stop the table growing without bound.
  const sweep = () => {
    purgeExpiredSessions().catch((err) => logger.error({ err }, "Failed to purge expired sessions"));
  };
  sweep();
  setInterval(sweep, 6 * 60 * 60 * 1000).unref();
});
