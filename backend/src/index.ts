import "dotenv/config";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { closePool, getPool, runMigrations } from "./db/postgres.js";
import { seedDatabase } from "./db/seed.js";

const pool = getPool();
await runMigrations(pool);
await seedDatabase(pool);

const app = createApp(pool);

const server = app.listen(config.port, () => {
  console.log(`CareSetu backend listening on port ${config.port}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}; shutting down CareSetu backend...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
