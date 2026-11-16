// Test helpers for local D1 (workerd). The same SQL files as `wrangler d1 migrations apply`.
import { applyD1Migrations } from "cloudflare:test";
import type { D1Migration } from "cloudflare:test";

export interface TestEnv {
  DB: D1Database;
  SOULS: R2Bucket;
  OAUTH_KV: KVNamespace;
  TEST_MIGRATIONS: D1Migration[];
  MODEL_STUB: string;
  KEY_PEPPER: string;
  IP_SALT: string;
}

/** Apply every file in migrations/ that is not applied yet. Safe to call again. */
export async function applyMigrations(env: Pick<TestEnv, "DB" | "TEST_MIGRATIONS">): Promise<void> {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
}

/** Row count of a table. The name comes from the test code, never from input. */
export async function countRows(db: D1Database, table: string): Promise<number> {
  if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error("bad table name");
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
  return row?.n ?? 0;
}

/** Run a statement and return the error message, or null when it succeeded. */
export async function sqlError(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
