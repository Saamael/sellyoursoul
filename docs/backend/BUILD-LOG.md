TOOLING READY

# Build log

One line per finished task.

- 1.1 done. `npm test` = `test:node` (node --test "src/**/*.test.ts", 89 tests) + `test:worker` (vitest in workerd, test/worker/**). `npm run typecheck` = tsc --noEmit. Helpers in test/worker/helpers/: `db.ts` (applyMigrations, countRows, sqlError), `stub-client.ts` (createStubClient, scripted outcomes, importable from node tests too), `setup.ts` (applies migrations before each worker test file). Plugin is `@cloudflare/vitest-plugin` (the renamed pool package; the old one pins an older wrangler and has audit findings).
- 1.2 done. wrangler.jsonc has D1 `DB`, R2 `SOULS`, 4 rate limits (ids 1001-1004 prod, 2001-2004 preview), crons, vars, cpu_ms 30000, for the default env and `preview`. Placeholders the lead fills: `REPLACE_WITH_PROD_D1_ID`, `REPLACE_WITH_PREVIEW_D1_ID`, `REPLACE_WITH_PUBLIC_HOUSE_ADDRESS` (both envs), `REPLACE_WITH_PREVIEW_URL`. `STRIPE_API_VERSION` is `2026-10-28.endive` until task 4.1 re-reads the docs. `deploy --dry-run` passes for both envs. `src/env.ts`, `src/config.ts` (+ `src/config.test.ts`, 5 tests), `.dev.vars.example` written. No KV yet (milestone 3).
- 1.4 done (local D1 only). `test/worker/spike-batch.test.ts` (7 tests) and `docs/backend/spikes/S5-d1-batch.md`. Remote run left to the lead.
- 1.7 done. `migrations/0001_init.sql` and `0002_fund_promo.sql` (US$500 = 500,000,000 micro-USD, one sealed posting `genesis:promo`) applied locally with `wrangler d1 migrations apply DB --local --env=`. `test/worker/migrations.test.ts` (5 tests). One fix to the design SQL: in `answers` the table CHECK on `funding` sat between two columns, which SQLite rejects; it now follows `UNIQUE (api_key_id, idem_key)`. Same rule. Design owner: please correct section 3.
- Remote apply of the migrations is for the lead: `npx wrangler d1 migrations apply DB --remote --env preview` after the ids are filled.
