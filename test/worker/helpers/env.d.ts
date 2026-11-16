// A script file (no top-level import or export) so the `declare module` below is an ambient declaration.
// The fields of Cloudflare.Env repeat TestEnv in ./db.ts; keep the two in step.

declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    SOULS: R2Bucket;
    OAUTH_KV: KVNamespace;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
    MODEL_STUB: string;
    KEY_PEPPER: string;
    IP_SALT: string;
  }
}

// Vite's `?raw` import: the file's text as a string.
declare module "*?raw" {
  const text: string;
  export default text;
}
