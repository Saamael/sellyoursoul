# Tasks: Sell Your Soul

Status: Draft 2, approved 13 Nov. Date: 2026-11-13. Requirements: `requirements.md` (draft 2, approved). Design: `design.md`. Deadline: 2026-12-04 14:00 PST.

## How to read this file

- `- [ ] N.M Title`: one task. Sub-bullets say what to do and which requirement ids it meets (`_Requirements: ..._`).
- `Owns:` the files the builder may edit. Two tasks never own the same file. If a task needs a change in a file it does not own, it asks the owner or the lead.
- `Depends:` tasks that must be done first. `Group:` tasks with the same group letter and no dependency between them can run at the same time, with different builders.
- `Props:` the numbered properties in `design.md` section 13 that the task's tests must cover. Property tests are written with the code, not later.
- Every task ends green: `npm test` (node tests and workerd tests), `npx tsc --noEmit`, and for page tasks the quality bar in `design-principles.md` (screenshots 1440x900 and 390x844, no console errors, copy check against `voice.md`).
- "Founder runs" marks steps that need his terminal, his Cloudflare, Anthropic or Stripe logins. Builders never run `wrangler login`, never read `.dev.vars`, and never put a secret in a file.
- **Anti-farming (R-Y8, R-Y12 to R-Y16, design section 9b)** touches several tasks: 1.6 and 3.2 (free key mint, 1 per IP hash a day, Turnstile), 1.7 (tables), 1.9 (free balances and postings), 1.13 (funding choice), 1.14 and 1.15 (API and MCP shapes), 2.3 and 3.5 (ranking and ratings by paying buyers), 2.6 (free tastes count), 3.4 (x402 payers). Properties P43 to P47 are written by the task that owns the code.
- **`BUYER-KEY-NAME` (R-D7).** The buyer's key will have a fun name and a felt prop, chosen in a design brainstorm. Any UI copy that names the key keeps "API key" as a placeholder and carries the marker `BUYER-KEY-NAME` (an HTML comment in pages, a `TODO BUYER-KEY-NAME` comment in scripts and copy tables). Technical text keeps "API key" and `sak_`. Task 5.7 lists every marker left.
- **Steering changes.** The lead applies `design.md` section 17 to `security.md`, `product.md` and `voice.md` before task 1.6 starts, so builders work to the new wording. Builders do not edit the steering files.
- Page files are in `design/round-2/landing/` (HTML, `assets/js/*.js`, `assets/css/*.css`). Backend files are under `src/`, `migrations/`, `test/worker/`.

## Parallel map

| After | Can run together |
|---|---|
| 1.1 | 1.2, 1.3, 1.4, 1.5, 1.6, 1.10, 1.18 |
| 1.4 and 1.2 | 1.7 |
| 1.7 | 1.8, 1.9, 1.11 (1.11 also needs 1.5, 1.6, 1.10) |
| 1.8, 1.9, 1.11 | 1.12, 1.13 |
| 1.13 | 1.14, 1.15 |
| 1.14 | 1.16, 1.17 |
| M2 | 2.1, 2.3, 2.5, 2.6, 2.8, 2.9 mostly independent (see each) |
| M3 | 3.2, 3.4, 3.5 after 3.1; 3.7 any time |
| M4 | 4.1 then 4.2 to 4.4; 4.5 and 4.6 are independent of Stripe |
| M5 | 5.2, 5.3 in parallel; 5.4 after 5.1 and 5.2; steering applied by the lead first |

---

## Milestone 1: It answers (target 19 Nov)

Goal: the Worker is deployed with D1 and R2. A soul is uploaded through the drop page and through the seller prompt. It is asked through MCP and the web chat, with free demo credit. Stripe and x402 come later.

- [x] 1.1 Tooling and test harness
  - Add TypeScript (`tsc --noEmit`), Vitest with the Cloudflare workerd integration, and fast-check. Exact versions pinned. Scripts: `npm test` runs `node --test "src/**/*.test.ts"` and the workerd suite in `test/worker/`; `npm run typecheck`. A test helper applies `migrations/` to local D1 and builds a stub `AnthropicClient` (`MODEL_STUB=1`) with scripted outcomes and usage.
  - Disclose each new dependency in `README.md` (R-H1).
  - Owns: `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `test/worker/helpers/`, `README.md` (dependency list section only).
  - _Requirements: R-H1, R-X1, R-X3_

- [x] 1.2 Bindings, config and secrets template (Group A)
  - Add the D1, R2, rate-limit and cron bindings and the vars of design section 1.1 to `wrangler.jsonc`, for the default environment and `preview`. Write `src/env.ts` (the `Env` type) and `src/config.ts` (parse and validate vars: models, cap, price; reject a missing secret at start with a message that names the variable, never its value).
  - Update `.dev.vars.example` with every secret name (no values). Founder runs: the `wrangler d1 create`, `r2 bucket create` commands from `docs/deploy/DEPLOY.md` section 4 for preview first, then production.
  - Owns: `wrangler.jsonc`, `src/env.ts`, `src/config.ts`, `.dev.vars.example`.
  - Depends: 1.1.
  - _Requirements: R-T1, R-S5, R-L1_

- [x] 1.3 Spike: D1 FTS5 on the acceptance questions (Group A)
  - Load the arch-viz soul from the founder's path (outside the repo, read as data, never copied in) into local D1 with `chunk_fts` as in design section 3. Run the 15 acceptance questions of `CHUNKED-SOULS-FOUNDER.md` section 6 and the sourdough question. Record top-3 hits, the lowest score of a real question, and the score of the sourdough question. Repeat on remote preview D1 once 1.2 is done.
  - Write `src/answer/fts.ts`: the `ChunkSearch` interface and the FTS5 implementation (bound parameters, safe MATCH builder, lower-casing at index and query time). If FTS5 fails or ranks worse, add the second implementation over `src/anthropic/search.ts` and report.
  - Report in `docs/backend/spikes/S4-fts5.md`.
  - Owns: `src/answer/fts.ts`, `src/answer/fts.test.ts`, `docs/backend/spikes/S4-fts5.md`.
  - Depends: 1.1.
  - Props: P18 (fence), acceptance test.
  - _Requirements: R-A2, R-A4_

- [x] 1.4 Spike: D1 batch semantics (Group A)
  - In local and remote D1 prove: a CHECK failure mid-batch rolls back everything; the seal trick; the foreign key on a missing balance; an FTS5 insert inside a batch rolls back with it; the error message strings for mapping; whether triggers work in a migration (bonus). Report in `docs/backend/spikes/S5-d1-batch.md`. 2 hours.
  - Owns: `docs/backend/spikes/S5-d1-batch.md`, `test/worker/spike-batch.test.ts`.
  - Depends: 1.1.
  - _Requirements: R-Y6_

- [x] 1.5 HTTP helpers, error table and the one logger (Group A)
  - `src/http/`: JSON and NDJSON responders with the security headers from `src/index.ts`, input validators (size caps first, then shape), the error table of design section 7.3 as one typed map, with each message copied exactly. `src/log/redact.ts`: `log(event, fields)` that passes every string through the key regex and the scrubber and never logs headers, bodies or IPs. A test greps `src/` for `console.log` on request data. Built as `src/http/` (`errors.ts` with the typed map and `messages`, `ndjson.ts`, `respond.ts`, `validate.ts`, `index.ts`) and `src/log/redact.ts`. A voice test checks every message for curly apostrophes and a "what was kept safe" line. Codes still missing from the map (`free_limit`, `rating_not_allowed`, `rating_closed`, `not_in_format` checks) are added by the task that first needs them, as one new row each in `src/http/errors.ts`, and each such task lists the file under `Owns:` for that row only.
  - Owns: `src/http/`, `src/log/`.
  - Depends: 1.1.
  - Props: P13, P15 (logger part).
  - _Requirements: R-S6, R-S10, R-D6_

- [ ] 1.6 Keys (Group A)
  - `src/keys/`: codec (prefix, 32 base32 characters, CRC-32 checksum, the shared regex), HMAC hash with `KEY_PEPPER` and `hash_version`, store (lookup by hash only, bad checksum answers without reading D1), the daily IP hash (`IP_SALT`), quota helper (`quota.ts`: `utcDay`, `quotaBump`, `takeQuota`), Turnstile verify (`turnstile.ts`), and `mintDemoKey` in `mint.ts` (the design calls it the free-key mint): one batch with the quota bump (`DEMO_KEYS_PER_IP_PER_DAY` = 1 per IP hash per UTC day), the paid and free balances, the key row and the `grant` posting (`promo` to `free:key`) through the `GrantLedger` interface (`grantStatements` in `src/ledger/service.ts`, built in 1.9). Built: the Turnstile check and rate limits run in the route before `mintDemoKey` is called, so routes 1.14 and 3.2 must verify Turnstile first (they own that check and the P46 route test). `mintDemoKey` is the only function that mints a key with free credit. Files: `codec.ts`, `hash.ts`, `store.ts`, `quota.ts`, `turnstile.ts`, `mint.ts`, `db.ts`, `keys.test.ts`.
  - Keys in tests are generated at runtime. No key-shaped literal anywhere.
  - Owns: `src/keys/`.
  - Depends: 1.1. The mint wiring to the real ledger is done (1.9 is built); the lead ticks this task.
  - Props: P11, P12, P13, P45 (mint part). P46 is proved by the routes (1.14, 3.2), because Turnstile runs there.
  - _Requirements: R-S1, R-S2, R-S4, R-W3, R-Y1, R-Y14, R-Y15_

- [x] 1.7 Migrations 0001 and 0002
  - Write `migrations/0001_init.sql` from design section 3 exactly, including the `free` balance kind, `escrow_free` and `promo_spent`, `free_taste`, `soul_payers`, `funding` on `answers` and the `free_tastes_count` and `paying_buyers` columns. `0002_fund_promo.sql` funds the $500 pool. Apply locally and to preview. Add a test that every CHECK and UNIQUE in the design is present, including the answers CHECK that a free answer has `seller_micro = 0`. Built differently from the design sketch in two ways, and the design now says so: that CHECK is a table constraint that sits after `UNIQUE (api_key_id, idem_key)` (a table CHECK cannot sit between two columns), and every TEXT PRIMARY KEY is written NOT NULL (SQLite lets a non-integer primary key hold NULL unless told otherwise). `test/worker/migrations.test.ts` covers both. Later migrations: 0003 ratings and routing (task 2.10), 0004 map jobs (4.5), 0005 buyer keys (5.2), 0006 pots (5.6).
  - Owns: `migrations/`.
  - Depends: 1.2, 1.4.
  - _Requirements: R-T1, R-Y6, R-Y10, R-Y12, R-Y13, R-Y14_

- [ ] 1.8 Model client factory, spend cap and model call log (Group B)
  - `src/answer/spend.ts` (built: `reserve`, `settle`, `release`, `releaseStale`, `writeModelCall`, `guardedCall` with the fall-back, `estimateFor`, `spendStatus`, `monthOf`, `rateCardFor`; tests in `src/answer/spend.test.ts` and `test/worker/spend.test.ts`), with `worstCaseNano` added to `src/anthropic/cost.ts` if not yet there. A `model_calls` writer. A client factory from `ANTHROPIC_API_KEY`. Measure real latency of a pick and an Opus answer from a deployed preview Worker and write the numbers into the S5 note (time to first token, total time) so the 5-minute hold timeout can be confirmed.
  - Owns: `src/answer/spend.ts`, `src/answer/spend.test.ts`, `src/anthropic/cost.ts` (one function added), `src/anthropic/client-factory.ts`.
  - Depends: 1.7.
  - Props: P30, P31, P32.
  - _Requirements: R-L1 to R-L5, R-A10_

- [x] 1.9 Ledger (Group B)
  - `src/ledger/`: `split.ts`, `post.ts` (the one write primitive: posting row, entries with balance updates, seal, extra statements, one `batch()`), `service.ts` (grant; hold, capture and release for paid funding; hold, capture and release for free funding as in design 6.3 and section 9; topup, x402 and rotate added later). Built: `grant`, `grantStatements`, `chooseFunding` (free first, then paid; `free_limit` and `no_credit` reasons), `hold`, `capture`, `release`, `sweepExpired`, `errors.ts`, with `capture` and `release` taking an `extra` statement list so callers add their own rows in the same batch. The free capture posts `escrow_free` to `promo_spent` and has no seller entry. The free hold bumps `free_taste` (CHECK 5) and the free release gives it back. The paid capture writes `soul_payers` with `INSERT OR IGNORE` and bumps `paying_buyers` only when a row was added. Source grep test: no UPDATE or DELETE on `ledger_entries`, `postings`, `posting_seals`.
  - Owns: `src/ledger/`.
  - Depends: 1.7.
  - Props: P1, P2, P3, P4, P5, P6, P7, P43, P44, P45, P47 (ledger part).
  - _Requirements: R-Y4 to R-Y7, R-Y10, R-Y12 to R-Y14_

- [x] 1.10 Secret scrubber, injection rules (Group A)
  - `src/scrub/`: catalogue of design/doc 03 section 3.3 with keyword pre-filters, our own key prefixes, allowlist; the injection rule patterns and invisible-character handling; `scan(text)` returning verdict, classes and line numbers only. NFKC copy for scanning, original text kept. Contact-data replacement moves to 2.5.
  - Fixtures are made at runtime from generators.
  - Owns: `src/scrub/`.
  - Depends: 1.1.
  - Props: P16, P15.
  - _Requirements: R-S3, R-U3, R-U6, R-U12_

- [ ] 1.11 Upload pipeline and publish (Group B)
  - `src/souls/upload.ts`: stages `read, size, format, secrets, injection, check, commit` (design 5.2) with NDJSON events; `check.ts` wraps `buildCheckRequest` and `parseCheck`; `store.ts` writes R2 then one D1 batch (soul, key, version as `draft`, chunks, FTS rows from `indexStatements` and `deleteIndexStatement` in `src/answer/fts.ts`, hashes; the soul key insert is `soulKeyInsert` from `src/keys/store.ts`); `publish.ts` implements design 5.5 including superseding. Intake fields are parsed and stored. A failing stage stores nothing. `soul-format.ts` `maxBytes` becomes 750,000 (its tests updated by this task).
  - Owns: `src/souls/upload.ts`, `src/souls/check.ts`, `src/souls/store.ts`, `src/souls/publish.ts`, `src/anthropic/soul-format.ts` (limit only), their tests.
  - Depends: 1.3, 1.5, 1.6, 1.7, 1.8, 1.10.
  - Props: P17, P18, P19, P20.
  - _Requirements: R-F2 to R-F5, R-U1 to R-U4, R-U6 to R-U9, R-U12_

- [x] 1.12 Output guards (Group C)
  - `src/answer/guards.ts`: G1 to G5 as `guardAnswer(modelText, input)` (input: loaded chunks and `aboutText`), `screenInput` and `inputHasKeyShape` (key-shaped input and the extraction pre-check, `isExtractionAttempt`), `sanitiseMarkdown`, `redactKeys`, `hasAgentOrders`, and the fixed texts `WITHDRAWN_MESSAGE`, `EXTRACTION_REFUSAL` and `KEY_SHAPED_REFUSAL`. The verbatim retry rule lives in 1.13.
  - Owns: `src/answer/guards.ts`, `src/answer/guards.test.ts`.
  - Depends: 1.1.
  - Props: P22, P23, P25 (guard part), P28.
  - _Requirements: R-A7, R-A8, R-A9, R-A11, R-S9_

- [ ] 1.13 Answer service (Group C)
  - `src/answer/adapter.ts` builds a `PreparedSoul` from D1 rows. `src/answer/service.ts` runs design 6.1: replay, validate (`screenInput`), balance read, FTS (`FtsChunkSearch`), gated pick, not-covered and needs-context free replies, funding choice (`chooseFunding`) and hold (`hold`), reserve and call through `guardedCall` in `src/answer/spend.ts`, guards (`guardAnswer`) with one verbatim retry, capture or release (`capture`, `release`). `capture` is called with an `extra` list built by a `captureExtras(answer)` hook that returns an empty list now; tasks 2.10 and 3.5 register the `payer_souls` and rating-signal rows there, so this task does not change when routing is wired. Changes to `src/anthropic/ask.ts`: injected `ChunkSearch`, default `maxChunks` 2, `CallLog.purpose` gains `check` and `map`. Finishes inside `ctx.waitUntil` if the client drops.
  - Owns: `src/answer/adapter.ts`, `src/answer/service.ts`, `src/answer/*.test.ts` (except guards, fts, spend), `src/anthropic/ask.ts`.
  - Depends: 1.3, 1.8, 1.9, 1.11, 1.12.
    - Funding choice before the hold (design 6.3) is `chooseFunding` in `src/ledger/service.ts` (built): free credit first while the key has some and fewer than 5 tastes from this soul, then paid credit; `free_limit` (free, before any model call) when a free key has used its 5 on this soul and has no paid credit. The funding is fixed on the answer row. The reply carries `funding`.
  - Props: P5, P6, P24, P25, P26, P27, P33, P43, P45 (ask part).
  - _Requirements: R-A1 to R-A8, R-Y7, R-Y8, R-Y12, R-Y14, R-I3 to R-I7_

- [ ] 1.14 REST routes and router (Group D)
  - `src/index.ts` routes `/api/*` to `src/api/`. Build `souls.ts` (upload, card, list), `ask.ts`, `keys.ts` (`POST /api/keys/demo` calls `mintDemoKey` from 1.6; balance returns paid and free credit apart), `stats.ts` (paid answers and free tastes as two figures; nothing ranked by them). Soul cards and lists return `paying_buyers`, not an answer count. Same service functions that MCP will call. Soul search here is a simple name and domain match; 2.3 replaces it with `soul_fts`.
  - Owns: `src/index.ts`, `src/api/souls.ts`, `src/api/ask.ts`, `src/api/keys.ts`, `src/api/stats.ts`.
  - Depends: 1.13.
  - Props: P13, P34 (REST shape), P46 (REST routes mint no key without Turnstile).
  - _Requirements: R-W2, R-U1, R-Y1, R-Y13, R-Y15_

- [ ] 1.15 MCP server, header auth only (Group D)
  - `src/mcp/`: `createMcpHandler`, the four tools with the schemas and descriptions of design 8.2, annotations, server instructions, the third-party preface on soul text, idempotency key rule. Bearer API key only (the key door is 3.2). `/x402/mcp` stays 503.
  - Owns: `src/mcp/handler.ts`, `src/mcp/tools.ts`, `src/mcp/schemas.ts`, and the MCP route lines in `src/index.ts` (the lead merges, see note).
  - Depends: 1.13.
  - `search_souls` returns `paying_buyers`, never an answer count. `get_balance` returns paid and free credit apart. `ask_soul` results carry `funding`. No tool mints a key.
  - Props: P13, P14, P34, P35, P46 (no MCP tool mints a key).
  - _Requirements: R-M1 to R-M7, R-Y13, R-Y15_
  - Note: 1.14 and 1.15 both touch the router. 1.14 owns the file; 1.15 delivers a handler `handleMcp(request, env, ctx)` and 1.14 mounts it.

- [ ] 1.16 Drop page wired to the backend (Group E)
  - `drop.js` and `drop.html`: `POST /api/souls` with NDJSON, checklist stages, errors from design 7.3 with line numbers, key download built in the browser, claim link, "Confirm this version" button, changed-chunk list. Live region for scan states. Drop zone and file picker.
  - Owns: `design/round-2/landing/drop.html`, `assets/js/drop.js`, `assets/css/drop.css`.
  - Depends: 1.14.
  - _Requirements: R-U2, R-U9, R-Q3, R-D6_

- [ ] 1.17 Summon page wired to the backend (Group E)
  - `summon.js` and `summon.html`: soul list and card from the API, free key through Turnstile once on the one button (dummy keys locally; 1 free key per network a day), summoning, answer with "Drawn from" titles and the cost line (a free taste reads "Free taste: nothing goes to the soul."; a paid answer shows the 3.5¢ and 1.5¢ split), not-covered, refused, no-credit, `free_limit` and error states. Free and paid credit shown apart. "Demo soul" badge. Every line that names the key carries `BUYER-KEY-NAME` (R-D7).
  - Owns: `design/round-2/landing/summon.html`, `assets/js/summon.js`, `assets/css/summon.css`.
  - Depends: 1.14.
  - _Requirements: R-W1 to R-W4, R-J1, R-Y8, R-Y14, R-D7_

- [x] 1.18 Seller prompt and sample soul in the chunk format (Group A)
  - Rewrite `prompts/sell-your-soul.md` for the chunk format (steps 8 to 11 of R-P3, caps, no frontmatter, the error list of design 7.3, upload then confirm). Rewrite `design/round-2/landing/assets/samples/test-soul.md` as a chunk-format soul that parses with 0 problems. Update the build warning in `scripts/build-site.mjs` only if the prompt path changes.
  - Owns: `prompts/sell-your-soul.md`, `design/round-2/landing/assets/samples/test-soul.md`.
  - Depends: 1.1.
  - _Requirements: R-P1 to R-P6, R-F2, R-J3_

- [ ] 1.19 Deploy to preview and smoke test
  - Founder runs the secrets (`ANTHROPIC_API_KEY`, `KEY_PEPPER`, `IP_SALT`, `TURNSTILE_SECRET_KEY`, `ADMIN_SECRET`) and `npm run deploy:preview`. `scripts/smoke.mjs`: upload the sample, publish, ask over REST and over MCP with a minted demo key, check "No charge" on a not-covered question. Fix whatever it finds.
  - Owns: `scripts/smoke.mjs`.
  - Depends: 1.15, 1.16, 1.17, 1.18.
  - _Requirements: R-H3, R-X2_

- [ ] 1.20 Founder test (M1)
  - **Web:** open the preview URL, go to Drop, drag the sample soul onto the page. Expect the checklist to run, a key file to download, a draft summary with changed chunks. Press "Confirm this version". Go to Summon, pick the soul, press the free credit button, ask a question from the sample's topic. Expect an answer in about 5 to 8 seconds, a "Drawn from" list of chunk titles, and "Free taste: nothing goes to the soul." (free credit pays the seller 0¢; the 3.5¢ and 1.5¢ split shows once there is paid credit, from milestone 4). Ask the same soul 5 times, then a sixth: expect `free_limit` and no charge. Try a second free key from the same network: expect "This network has had its free keys for today." Ask about sourdough. Expect "Not covered in this soul. Ask me directly." and "No charge".
  - **Seller prompt:** paste the prompt into Claude Code in a folder of notes. Expect it to write a chunked soul and, after a yes, upload it and save a key file.
  - **MCP:** `claude mcp add --transport http sell-your-soul <preview>/mcp --header "Authorization: Bearer $SELL_YOUR_SOUL_API_KEY"` (or the same entry in Kiro's `mcp.json`) with a demo key from the web page. Ask "find a soul for X, then ask it". Expect `search_souls` then `ask_soul`, an answer and the cost line.
  - **Check:** `GET /api/admin/spend` is not live yet; look at the Anthropic console for the spend of the test. Open the soul's owner view when it exists (2.6); until then, `wrangler d1 execute` on preview shows `free_tastes_count` up and the seller balance still 0.

---

## Milestone 2: Whole souls, intake, search and the owner page (target 24 Nov)

- [ ] 2.1 Intake end to end (Group F)
  - Wire `context` through REST and MCP. `needs_context` replies. The `context_schema` and `intake` on soul cards and search results. Question text from the author's lines only.
  - Owns: `src/api/ask.ts` (intake part, by agreement with 1.14's owner), `src/mcp/tools.ts` (intake part), `src/answer/intake-wire.ts`, tests.
  - Depends: M1.
  - Props: P27, P28, P36.
  - _Requirements: R-I1 to R-I7_

- [ ] 2.2 Summon page: needs-context form (Group F)
  - A small form built from `questions`, ask again with `context` and a new idem key. Live region message.
  - Owns: `assets/js/summon.js` (needs-context part; same owner as 1.17).
  - Depends: 2.1.
  - _Requirements: R-W5_

- [ ] 2.3 Soul search on `soul_fts` and soul cards (Group F)
  - `src/souls/search.ts`, `src/souls/card.ts` as in design 5.4. Reason line from the best chunk title. Three suggested questions on cards (seeded for demo souls). `GET /api/souls?q=` and `search_souls` use it. Order and ties: Verified, then `paying_buyers`, then rating from paid answers. Results and cards return `paying_buyers`, never an answer count or a free-taste count. The ranking lives in `src/souls/ranking.ts` so a test can prove free tastes and repeat answers do not move it.
  - Owns: `src/souls/search.ts`, `src/souls/card.ts`, `src/souls/ranking.ts`, `src/api/souls.ts` (list and card handlers).
  - Depends: 1.3, 1.9, 1.11.
  - Props: P20 (drafts never in search), P21, P36, P47.
  - _Requirements: R-M2, R-W1, R-J1, R-Y13_

- [ ] 2.4 Calibrate the not-covered floor and run acceptance on remote D1 (Group G)
  - Run the 15 acceptance questions and a harder set (synonyms, two-topic questions, no word overlap; 20 questions written from the sample souls) against the live pick plus FTS. Set `NOT_COVERED_FLOOR` and the soul-search floor. Log in `docs/backend/spikes/S6-pick-quality.md`. Add the acceptance test to the suite (stub model, real FTS).
  - Owns: `docs/backend/spikes/S6-pick-quality.md`, `test/worker/acceptance.test.ts`, `src/anthropic/ask.ts` (the floor constant only; agreed with 1.13's owner).
  - Depends: 1.19.
  - _Requirements: R-A2, R-A4, R-X1_

- [ ] 2.5 Scrubber completion and red-team (Group G)
  - Contact-data replacement (`[email]`, `[phone]`, `[iban]`, `[card]`), the extraction pre-check patterns, 30 extraction prompts and 15 planted injections run by hand against the sample soul and the real model. Target: no copied run over 20 words, no agent-directed orders. Log in `docs/backend/spikes/S7-red-team.md`.
  - Owns: `src/scrub/contact.ts`, `src/scrub/contact.test.ts`, `docs/backend/spikes/S7-red-team.md`, `src/answer/guards.ts` (patterns only; agreed with 1.12's owner).
  - Depends: 1.19.
  - Props: P16, P22, P28.
  - _Requirements: R-S3, R-U6, R-A5, R-A7_

- [ ] 2.6 Owner page: open, versions, confirm, replace, delete (Group F)
  - `src/api/soul-owner.ts`: `POST /api/soul/open`, `PUT /api/soul`, publish, delete. `key.js` and `key.html`: claim fragment read and cleared, counts only (paid answers and "free tastes" as two separate counts, paying buyers, not covered, needs context, refused; never question text), rating, balance (free tastes add nothing to it), "Payouts are not live yet", an email field marked "coming soon".
  - Owns: `src/api/soul-owner.ts`, `src/souls/delete.ts`, `design/round-2/landing/key.html`, `assets/js/key.js`, `assets/css/key.css`.
  - Depends: 1.11.
  - Props: P13, P20, P21.
  - _Requirements: R-U7 to R-U11, R-U13, R-S2, R-S8_

- [ ] 2.7 Cron jobs (Group F)
  - `src/cron/sweep.ts` (hold expiry, stale spend reservations, stuck deletes) and `daily.ts` (quota cleanup, 30-day text purge, unconfirmed drafts), wired into `scheduled()`. Tests with a fake clock.
  - Owns: `src/cron/`.
  - Depends: 1.9, 1.8.
  - Props: P2, P3, P21, P30.
  - _Requirements: R-Y7, R-S7, R-S8_

- [ ] 2.8 Agent discovery files (Group F)
  - `robots.txt` (allow all, points to `/llms.txt` and `/sell-your-soul.md`), `llms.txt` (what the site does, MCP and x402 addresses, prompt address), added to the build. `scripts/check-site.mjs` checks both exist. Founder checks the zone settings of R-G5.
  - Owns: `design/round-2/landing/robots.txt`, `design/round-2/landing/llms.txt`, `scripts/build-site.mjs`, `scripts/check-site.mjs`.
  - Depends: M1.
  - _Requirements: R-G1 to R-G5_

- [ ] 2.9 Demo souls (Group F)
  - 4 synthetic souls in the chunk format, each labelled "Demo soul", each with about 12 to 20 chunks and one with an `intake` chunk. `scripts/seed-demo.mjs` uploads them through the real pipeline with `is_demo = 1`. A second script loads the founder's arch-viz soul from a path he gives (never copied into the repo). `docs/` notes how to rerun.
  - Owns: `demo/` (new folder for the synthetic souls), `scripts/seed-demo.mjs`.
  - Depends: M1.
  - _Requirements: R-J1, R-J3_

- [ ] 2.10 Founder test (M2)
  - **Web:** on Summon, type a question in plain words. Expect 3 souls with a "Knows <title>" line and the "Demo soul" badge on synthetic ones. Ask the intake-enabled soul a question without saying your setup. Expect a small form with 1 to 3 questions, no charge, then an answer after you fill it in.
  - **Owner page:** open `/key`, drop the key file. Expect counts, rating, balance, the version list. Upload an edited sample, expect a changed-chunk list, confirm it, ask again. Delete the soul and expect it to vanish from search at once.
  - **MCP:** from Claude Code, call `ask_soul` without `context` for the intake soul. Expect `needs_context` with questions, then ask again with context.
  - **Check:** `https://<preview>/robots.txt` and `/llms.txt` load.

---

## Milestone 3: Agents (target 28 Nov)

- [ ] 3.1 Spike: MCP, OAuth library and x402 versions together
  - Deploy a hello `/mcp` with the dual validator (header key and OAuth) and a stub key door to preview. Connect from Claude Code, Kiro, Cursor and claude.ai if a plan allows. Pin `agents`, the MCP SDK, the OAuth library and `@x402/*` exact versions. Report in `docs/backend/spikes/S8-mcp-auth.md`. 1 day.
  - Owns: `docs/backend/spikes/S8-mcp-auth.md`, `package.json` (version pins only; coordinate with 1.1's owner).
  - Depends: M2.
  - _Requirements: R-M1, R-M5_

- [ ] 3.2 Key door (Group H)
  - `src/mcp/door.ts` with `validateToken`, OAuth props with `api_key_id` only, token lifetimes of design 8.5, KV binding. `authorize.html` and `authorize.js`: browser key, paste a key, free key with Turnstile (the person passes it once; the door calls `mintDemoKey` from 1.6, so 1 free key per IP hash a day and 5 answers per soul apply), client name and redirect host, loopback warning. One $1 per key. This is the only way an agent gets free credit; agents with a wallet use x402. Copy that names the key carries `BUYER-KEY-NAME`.
  - Owns: `src/mcp/door.ts`, `design/round-2/landing/authorize.html`, `assets/js/authorize.js`, `assets/css/authorize.css`, `wrangler.jsonc` (KV binding lines; coordinate with 1.2's owner).
  - Depends: 3.1.
  - Props: P14.
  - _Requirements: R-M1, R-G1_

- [ ] 3.3 Spike: MCP elicitation with the stateless handler (Group H)
  - Prove whether `createMcpHandler` lets the server send `elicitation/create` during a tool call in Claude Code and Kiro. If yes, pass `deps.elicit` to `ask()` and add tests; if no, leave it off and say so in the connect page. Half a day.
  - Owns: `src/mcp/elicit.ts`, `docs/backend/spikes/S9-elicitation.md`.
  - Depends: 3.1.
  - _Requirements: R-I5_

- [ ] 3.4 x402 rail and the Kiro bridge (Group H)
  - `src/x402/hook.ts`, `/x402/mcp` with `search_souls` free and `ask_soul` as a `paidTool` at 50,000; the ledger posting; nonce and transaction uniqueness; free outcomes return `isError`. `tools/x402-bridge/bridge.mjs` (stdio, cap of 50,000 an answer, session budget). `.kiro/settings/mcp.json` entries with variable names only; the x402 entry disabled. Founder runs: two throwaway base-sepolia wallets, faucet USDC, `SYS_DEMO_WALLET_KEY` in his shell. A contract test fails if `paidTool` stops calling `registerTool` or renames its `_meta` keys.
  - Owns: `src/x402/`, `tools/x402-bridge/`, `.kiro/settings/mcp.json`, `src/ledger/service.ts` (the x402 posting function only; agreed with 1.9's owner).
  - Depends: 3.1.
  - The x402 posting pays the seller (it is paid money) and writes `soul_payers` with `payer_id = 'x402:' + HMAC(KEY_PEPPER, payer address)`, so a wallet counts as one paying buyer. No key is needed on this rail.
  - Props: P5, P8, P13, P43 (x402 pays the seller), P47 (x402 payers).
  - _Requirements: R-Y3, R-Y13, R-Y15, R-S5_

- [ ] 3.5 Ratings and stats (Group H)
  - `rate_answer` and `POST /api/answers/:id/rating`, rating averages on souls from paid answers only (a rating of a free taste is stored and shown to its giver but changes no average), `GET /api/stats` with real counts (paid answers and free tastes as two figures) and the labelled seed.
  - Owns: `src/api/ratings.ts`, `src/api/stats.ts` (changes), their tests.
  - Depends: M2.
  - Props: P35, P47 (rating part).
  - _Requirements: R-M2, R-D3, R-Y13_

- [ ] 3.6 Spend admin and the connect page (Group H)
  - `GET /api/admin/spend` with `ADMIN_SECRET` (constant-time compare). `connect.html` and `connect.js`: five client tabs with the browser's key filled in on the page, the ChatGPT plan note, the x402 panel.
  - Owns: `src/api/admin.ts`, `design/round-2/landing/connect.html`, `assets/js/connect.js`, `assets/css/connect.css`.
  - Depends: M2.
  - _Requirements: R-L5, R-M1_

- [ ] 3.7 Kiro hooks (Group H)
  - `.kiro/hooks/`: run the property tests on changes under `src/ledger`, `src/keys`, `src/scrub`, `src/souls`, `src/answer`, `src/stripe`, `src/x402`, `src/anthropic/soul-format.ts`; remind to screenshot and copy-check on page changes; check tasks for drift on spec changes; list every `BUYER-KEY-NAME` marker still in the pages and scripts. Hooks hold no secret.
  - Owns: `.kiro/hooks/`.
  - Depends: 1.1.
  - _Requirements: R-K2, R-H5_

- [ ] 3.8 Founder test (M3)
  - **MCP, no header:** in claude.ai add the connector with only the URL. Expect the key door page. Choose "Use this browser's key". Ask a question in Claude. Expect the answer and the cost.
  - **x402 from Kiro:** enable the bridge, ask "What should I charge for a 3-day dusk exterior?". Expect `search_souls`, `ask_soul`, an answer, "5¢ in test USDC" and a Base Sepolia transaction link. Ask something not covered. Expect no payment.
  - **Free credit at the door:** a second free key from the same network is refused. On the key door page, press "Get a free key" and pass Turnstile once. Ask one soul 6 times: the 6th says `free_limit`. The soul's `free_tastes_count` goes up and its seller balance stays 0. The x402 answer pays the soul 3.5¢.
  - **Spend:** `curl -H "Authorization: Bearer $ADMIN_SECRET" <preview>/api/admin/spend` shows the month's spend against $200 and the fall-back count. Set `MONTHLY_SPEND_CAP_USD` to 1, ask twice, expect the second answer to come from Haiku and the cap to hold.

---

## Milestone 4: Card top-ups and map mode (target 28 Nov to 1 Dec)

- [ ] 4.1 Stripe test-mode set-up and doc check (Group I)
  - Founder runs: Stripe test-mode keys, an event destination for preview, `stripe listen` locally. Builder re-reads the live Stripe pages in design 10.4 (signature scheme, Checkout parameters, `customer_details.email`, API version, test cards) and fixes the `STRIPE_API_VERSION` var. Note the findings in `docs/payments/STRIPE-PLAN.md` with URLs.
  - Owns: `docs/payments/STRIPE-PLAN.md`, `.dev.vars.example` (names only).
  - Depends: M3.
  - _Requirements: R-B2, R-B7_

- [ ] 4.2 Checkout and webhook (Group I)
  - `src/stripe/checkout.ts`, `webhook.ts` (raw-body HMAC with Web Crypto, 5-minute tolerance, constant-time compare, `stripe_events` dedupe), `topups.ts`, `src/api/topups.ts`; the `topup` posting in `src/ledger/service.ts`. Credit comes from our stored pack. Refuse to start with a live key.
  - Owns: `src/stripe/` (except `payouts.ts`), `src/api/topups.ts`, `src/ledger/service.ts` (the topup function only).
  - Depends: 4.1.
  - Top-ups credit the `buyer:` (paid) balance only, never the `free:` balance.
  - Props: P2, P3, P9, P13, P44.
  - _Requirements: R-B1 to R-B4, R-Y2, R-Y12_

- [ ] 4.3 Summon: add credit (Group I)
  - "Add credit" with packs 5, 10, 20, the test-mode line, return from Stripe with polling, the `no_credit` and `free_limit` copy of design 7.3. Paid credit and free credit shown apart. Copy that names the key carries `BUYER-KEY-NAME`.
  - Owns: `assets/js/summon.js` (top-up part; same owner as 1.17), `summon.html`.
  - Depends: 4.2.
  - _Requirements: R-B1, R-Y2_

- [ ] 4.4 Refunds, disputes, payouts stub (Group I)
  - `charge.refunded` and `charge.dispute.created` handlers, the `refund` posting, shortfall log. `src/stripe/payouts.ts` returns `501 payouts_not_live`; the owner page keeps "Payouts are not live yet."
  - Owns: `src/stripe/refunds.ts`, `src/stripe/payouts.ts`.
  - Depends: 4.2.
  - Props: P10.
  - _Requirements: R-B5, R-B6, R-Y9_

- [ ] 4.5 Map mode (Group J)
  - Queue binding and consumer, `0004_map_jobs.sql`, the map job and approval routes, `checkMap`, the chunk file built from approved line ranges, polling. `MAP_MODE=on`. Limits of 120,000 tokens and 150 chunks. A job expires after an hour.
  - Owns: `src/souls/map.ts`, `migrations/0004_map_jobs.sql`, `src/api/map.ts`, `wrangler.jsonc` (queue lines).
  - Depends: M3.
  - Props: P19, P17.
  - _Requirements: R-U5_

- [ ] 4.6 Drop page: map approval (Group J)
  - The "not in the format" path: waiting state, the proposed map as a list (ids, titles, `Load when:`), "Approve this map" and "Cancel", then the normal key step.
  - Owns: `assets/js/drop.js` (map part; same owner as 1.16).
  - Depends: 4.5.
  - _Requirements: R-U5_

- [ ] 4.7 Founder test (M4)
  - **Top-up:** spend the demo key's credit down (or use a fresh key). Press "Add credit", choose $5, pay with a Stripe test card. Expect to come back to Summon, see "Credit added" and a balance of $5. Reload the webhook event from the Stripe dashboard: expect no second credit.
  - **Map mode:** upload a plain markdown file with no chunk headings. Expect "Waiting", then a proposed map. Approve it. Expect a key and a working soul. Nothing is saved before you approve.
  - **Paid answers earn:** ask a soul with the paid credit (use up or skip free credit first; free credit is spent first). Expect "5¢: 3.5¢ to the soul, 1.5¢ to the house", and on the owner page one paid answer, one paying buyer and a balance of 3.5¢. Ask 5 more times: still one paying buyer. Free tastes stay a separate count and never touch the balance.
  - **Check:** the page says "Test mode: no real money moves." The owner page says "Payouts are not live yet."

---

## Milestone 5: Buyer key safety, demo content, judge path, submission (target 2 to 4 Dec)

Items 5.1 to 5.7 follow `design.md` section 10.5 and `docs/product/BUYER-IDENTITY.md`. The founder approved them on 13 Nov (Q-Z1: the key file download; Q-Z2: the peppered email hash). The new `security.md` wording is in `design.md` section 17 and is applied by the lead before 5.3 starts. Free keys get no email hash and no recovery (R-Z13). Every line that names the key carries `BUYER-KEY-NAME` (R-D7) until the brainstorm picks the name.

- [ ] 5.1 Spike E1: email sender and Stripe email field
  - Send one real message from `sellyoursoul.dev` with Cloudflare email sending. Confirm that test-mode Checkout asks for an email and returns `customer_details.email`, and whether test mode sends receipts. Half a day. If not ready by 28 Nov, 5.4 and 5.5 ship the "coming soon" copy (R-Z11). Report in `docs/payments/STRIPE-PLAN.md` (append).
  - Owns: `docs/payments/STRIPE-PLAN.md` (appendix).
  - Depends: 4.1.
  - _Requirements: R-Z3, R-Z11_

- [ ] 5.2 Replace this key and the daily limit (Group K)
  - `migrations/0005_buyer_keys.sql` (`daily_cap_micro`, `label`, `replaced_by`, `daily_spend`), `POST /api/keys/replace`, `GET` and `PATCH /api/keys/limits`, the rotation posting, the limit CHECK in the hold batch. Summon page: the limit line and the "Replace this key" dialog with the copy from `BUYER-IDENTITY.md` section 6.1, with `BUYER-KEY-NAME` where the key is named. The rotation moves both balances (paid and free) and keeps the `free_taste` counts.
  - Owns: `migrations/0005_buyer_keys.sql`, `src/api/keys.ts` (replace and limits), `src/keys/rotate.ts`, `src/ledger/service.ts` (rotate function only), `assets/js/summon.js` (key safety part).
  - Depends: 4.2.
  - Props: P37, P41, P42, P45 (a replace never resets the 5-per-soul limit).
  - _Requirements: R-Z7, R-Z8, R-D7_

- [ ] 5.3 Key file and the top-up gate (Group K)
  - `.apikey` made in the browser, the "Download your key" step before the pay buttons unlock, "I'll keep the key myself". Approved (Q-Z1). The file is named after the chosen buyer key name once it exists (`BUYER-KEY-NAME`); until then it is `.apikey`.
  - Owns: `assets/js/summon.js` (gate part), `assets/js/keyfile.js`.
  - Depends: 4.3, and the lead's update of `security.md` (design section 17).
  - _Requirements: R-Z1, R-Z2, R-D7_

- [ ] 5.4 Email hash and recovery routes (Group L)
  - `EMAIL_PEPPER` secret, the hash written on the first paid top-up inside the webhook batch, `recovery` and `recovery_links`, `POST /api/recover` (always 202, constant time through `waitUntil`), `POST /api/recover/use`, the one plain-text email, the 15-minute and per-address limits, `get_topup_link` on MCP. Approved (Q-Z2). Only paid keys get a hash (R-Z13).
  - Owns: `src/api/recover.ts`, `src/stripe/email-hash.ts`, `src/mcp/tools.ts` (`get_topup_link` only), `migrations/0005_buyer_keys.sql` (recovery tables; same owner as 5.2, agreed).
  - Depends: 5.1, 5.2, and the lead's update of `security.md` (design section 17).
  - Props: P37, P38, P39, P40, P42.
  - _Requirements: R-Z3 to R-Z6, R-Z9, R-Z10, R-Z11_

- [ ] 5.5 Recovery pages (Group L)
  - `/key/recover` (request page and link page) with the copy of `BUYER-IDENTITY.md` section 6.1 step 5, added to the build and the CSP. Copy check against `voice.md`: no "account", "sign in", "token", "password". `BUYER-KEY-NAME` markers where the key is named.
  - Owns: `design/round-2/landing/recover.html`, `assets/js/recover.js`, `assets/css/recover.css`, `scripts/build-site.mjs` (page list line only).
  - Depends: 5.4.
  - _Requirements: R-Z4, R-Z5, R-D6_

- [ ] 5.6 Stretch: one pot, several named keys
  - Only if 5.2 to 5.5 are done by 27 Nov (founder Q-Z7). Drop `UNIQUE` on `api_keys.balance_id`, add a key label, make the key door create a named key, a per-key limit and revoke.
  - Owns: `migrations/0006_pots.sql`, `src/keys/pots.ts`, `src/mcp/door.ts` (named key part; same owner as 3.2).
  - Depends: 5.2, 3.2.
  - _Requirements: R-Z12_

- [ ] 5.7 Final demo content and the judge path end to end
  - Loads the founder's arch-viz soul and the demo souls into production (founder runs the seed script). A Playwright script runs the judge path of R-J2 on preview and on production: landing, summon a soul, drop the sample, copy the MCP URL. Screenshots at 1440x900 and 390x844 into `design/` and a self-critique in `design/critiques/`.
  - A grep for `BUYER-KEY-NAME` lists every marker left; each is filled in with the chosen name and felt prop, or the lead decides to ship with "API key". Check that no page ranks or shows souls by an answer count.
  - Owns: `scripts/judge-path.mjs`, `design/critiques/`.
  - Depends: M4.
  - _Requirements: R-J1 to R-J4, R-H3, R-D5_

- [ ] 5.8 Tests green and security review
  - All properties P1 to P47 pass. A grep finds no key-shaped literal and no `console.log` of request data. Check every response for the key-echo property. Check CSP lists, the zone settings (R-G5), and that no secret is in the repo or in `.kiro/`.
  - Owns: `test/worker/security-sweep.test.ts`.
  - Depends: 5.7.
  - _Requirements: R-X1, R-X4, R-S1 to R-S11_

- [ ] 5.9 Submission (3 to 4 Dec, no new features)
  - README (what it is, dependencies, hackathon disclosures, the Opus cost note R-L7, the gitleaks-derived catalogue note, the self-asking known limit R-Y16), MIT licence file, 3-minute video script and shot list, the Kiro write-up (specs, steering, hooks, MCP, property tests), production deploy with `npm run deploy`, final smoke run.
  - Owns: `README.md`, `LICENSE`, `docs/submission/`.
  - Depends: 5.8.
  - _Requirements: R-H1, R-H2, R-H4, R-H5_

- [ ] 5.10 Founder test (M5, final)
  - **Judge path:** in a clean browser, open `https://sellyoursoul.dev`. Press "Summon a soul", ask, see the answer, the chunk titles and the cost split. Press "Sell your soul", drop the sample, get a key. Copy the MCP URL and the free key into Claude Code or Kiro and ask.
  - **Key safety:** on Summon press "Replace this key". Expect the old key to fail and the new one to hold the same credit. Add credit with a test card: expect the "Download your key" step first. Lose the key (clear storage), open `/key/recover`, type the email you paid with, open the link from the email. Expect a new key with the same credit. Type a different email. Expect the same reply and no email.
  - **Free credit rules:** the free key gets 5 answers from one soul, then `free_limit`. The soul's owner page shows them as free tastes and the balance has not moved. A second free key from the same network is refused.
  - **Spend:** `GET /api/admin/spend` shows the month's total and the cap.
  - **Agents:** `curl https://sellyoursoul.dev/llms.txt` and `/robots.txt`. No challenge page on `/mcp`.

---

## Task counts

| Milestone | Tasks | Founder test |
|---|---|---|
| M1 It answers | 20 | 1.20 |
| M2 Whole souls, intake, search | 10 | 2.10 |
| M3 Agents | 8 | 3.8 |
| M4 Card top-ups and map mode | 7 | 4.7 |
| M5 Buyer key safety, judge path, submission | 10 | 5.10 |
