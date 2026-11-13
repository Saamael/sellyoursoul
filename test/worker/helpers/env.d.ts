import type { TestEnv } from "./db.ts";

declare global {
  namespace Cloudflare {
    interface Env extends TestEnv {}
  }
}
