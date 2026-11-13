// Runs before every worker test file: brings local D1 to the schema in migrations/.
import { env } from "cloudflare:test";
import { applyMigrations } from "./db.ts";

await applyMigrations(env);
