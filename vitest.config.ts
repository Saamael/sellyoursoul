// Worker tests: run inside workerd with local D1 and R2 (Miniflare). Only test/worker/ runs here.
// The plain TypeScript tests under src/ run with `node --test` (see the `test:node` script).
import path from "node:path";
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));
  return {
    plugins: [
      cloudflareTest({
        main: "./src/index.ts",
        miniflare: {
          compatibilityDate: "2026-11-13",
          compatibilityFlags: ["nodejs_compat"],
          modulesRules: [{ type: "CompiledWasm", include: ["**/*.wasm"], fallthrough: true }],
          d1Databases: ["DB"],
          r2Buckets: ["SOULS"],
          // The key door's storage (src/mcp/door.ts). Only test/worker/door.test.ts passes it on to the Worker.
          kvNamespaces: ["OAUTH_KV"],
          bindings: {
            TEST_MIGRATIONS: migrations,
            MODEL_STUB: "1",
            // Test-only values. Not secrets, not key-shaped.
            KEY_PEPPER: "test-pepper-not-a-secret",
            IP_SALT: "test-ip-salt-not-a-secret"
          }
        }
      })
    ],
    test: {
      include: ["test/worker/**/*.test.ts"],
      setupFiles: ["./test/worker/helpers/setup.ts"]
    }
  };
});
