import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, type PoolClient, type PoolConfig } from "pg";
import type { ConnectionOptions } from "node:tls";
import { config } from "../config.js";

let sharedPool: Pool | null = null;

function buildTlsConfig(): ConnectionOptions {
  const caEnv = process.env.SUPABASE_CA_CERT_PEM?.trim();
  if (caEnv) {
    return {
      rejectUnauthorized: true,
      ca: caEnv.replace(/\\n/g, "\n"),
    };
  }

  if (fs.existsSync(config.supabaseCaCertPath)) {
    return {
      rejectUnauthorized: true,
      ca: fs.readFileSync(config.supabaseCaCertPath, "utf8"),
    };
  }

  // Strict verification using Node's trusted root store; never disable rejectUnauthorized.
  return {
    rejectUnauthorized: true,
  };
}

/**
 * Creates a centralized PostgreSQL connection pool reading DATABASE_URL from env
 * and enforcing verified TLS.
 */
export function createPool(): Pool {
  if (!config.databaseUrl) {
    throw new Error(
      "DATABASE_URL is not configured. Set it in backend/.env before starting the backend."
    );
  }

  const poolConfig: PoolConfig = {
    connectionString: config.databaseUrl,
    ssl: buildTlsConfig(),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };

  const pool = new Pool(poolConfig);
  pool.on("error", (err) => {
    console.error("[CareSetu:Postgres] Unexpected idle client error:", err.message);
  });

  return pool;
}

export function getPool(): Pool {
  if (!sharedPool) {
    sharedPool = createPool();
  }
  return sharedPool;
}

export async function closePool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end();
    sharedPool = null;
  }
}

export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Executes SQL migrations in backend/src/db/migrations idempotently.
 */
export async function runMigrations(pool: Pool): Promise<string[]> {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidateDir = path.resolve(currentDir, "migrations");
  const migrationsDir = fs.existsSync(candidateDir)
    ? candidateDir
    : path.resolve(process.cwd(), "src", "db", "migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const applied: string[] = [];
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    await withTransaction(pool, async (client) => {
      await client.query(sql);
      await client.query(
        `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
        [file]
      );
    });
    applied.push(file);
  }
  return applied;
}

/**
 * Verifies live PostgreSQL connectivity without exposing credentials or patient data.
 */
export async function checkDatabaseHealth(pool: Pool): Promise<{ ok: boolean; error?: string }> {
  try {
    await pool.query("SELECT 1");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Database connectivity check failed",
    };
  }
}
