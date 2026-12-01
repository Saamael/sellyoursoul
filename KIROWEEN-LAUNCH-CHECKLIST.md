# Kiroween 2026 launch checklist

Deadline: **4 Dec 2026, 14:00 PST** (22:00 UTC); our own target is Thu 3 Dec. Branch: `main`, pushed to the private repo.
Production runs version `07c2f382` (deployed 1 Dec 2026, 00:41 +04, from branch `x402-live-ledger`: x402 on Base mainnet, paid to Igor's Ledger). `main` is merged with that branch only after Igor's test payment, so until then production is ahead of `main`. The Vision Soul runs `6c2947b0` (engine fix, 30 Nov). Updated 1 Dec 2026.

Part 1 is what the repo proves on its own, with the results of the last run. Part 2 is what is done live and what is
left for the founder. Part 3 is what is not done.

## 1. Automated and green now

Last run: 30 Nov 2026, on `main` and again on the filtered public copy (`~/Projects/sell-your-soul-public`, see 2e).

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | exit 0 |
| Unit and property tests | `npm run test:node` | exit 0, 359 of 359 pass |
| Worker tests, workerd with local D1 and R2 | `npm run test:worker` | exit 0, 29 files, 475 pass, 6 skipped |
| Red-team suite | `npm run test:security` | exit 0, 86 Node tests and 15 Worker tests pass |
| Prompt, parser and scrubber locked together | `node prompts/tests/run-tests.mjs` | exit 0, 33 of 33 |
| Leftover placeholder marker | `npm run check:markers` | exit 0, none in pages, scripts, src or prompts |
| Build and dry run, both environments | `npm run deploy:check` | exit 0, 2,067 KiB upload (434 KiB gzip), nothing deployed |
| Attack battery, before and after | `node scripts/security-battery.ts --ref HEAD` and without `--ref` | see the table in `docs/SECURITY.md` section 5 |
| Local run | `npm run start:local` | a free agent key, `tools/list` shows `kotsu` and `kotsu_vision`, `check_setup` answers on the wallet door with no key |

What is in the repo for Kiro: `.kiro/specs/sell-your-soul/` (requirements, design, tasks), `.kiro/steering/` (product,
security, voice, design), `.kiro/settings/mcp.json` (both doors) and `.kiro/hooks/` (task 3.7: property tests when money
or safety code is saved, screenshot and copy check when a page changes, task drift check when a spec changes, fail on a
leftover placeholder marker; Kiro IDE 1.0 `v1` JSON files, checked by `src/security/kiro-hooks.test.ts`).

## 2. Live, and what is left for the founder

### 2a. Decisions (made 29 to 30 Nov 2026)

- [x] Google sign-in emails: stored only as `HMAC(EMAIL_PEPPER, email)`, no display name (migration 0015).
- [x] `/mcp` wrong-key message: no "Sign in with Google", only the free key route.
- [x] Seller prompt cap: 2,400 words.
- [x] `.kiro/settings/mcp.json` stays in the public repo.
- [x] Payouts: US bank payouts through Stripe stay on (`PAYOUTS_ENABLED: "true"`).
- [x] Answers come from Opus 5.5 with 6 of the soul's chunks (room for 8), Haiku as the fallback; spend cap $1,000 a month.
- [x] The vision engine runs on the Vision Soul, a private Worker at `vision.kotsulab.org/mcp` behind a shared secret; this repo only calls it.
- [x] `ADMIN_SECRET` was replaced on production on 30 Nov 2026; the founder keeps it outside git.

### 2b. Preview: done

- [x] Migrations through `0015_google_email_digest.sql` applied; `EMAIL_PEPPER` and `VISION_MCP_BEARER_TOKEN` set.
- [ ] Left as is on purpose: preview has an empty `ANTHROPIC_API_KEY`, so uploads there answer `scan_unavailable`. Judges use production.

### 2c. Production: done and checked live on 30 Nov 2026

- [x] Migrations applied, `EMAIL_PEPPER`, `VISION_MCP_BEARER_TOKEN` and `ADMIN_SECRET` set; `mcp.kotsulab.org` routes to the Worker (`/mcp` answers 401 with no key).
- [x] The 12 demo souls are seeded with their landing-page addresses (`scripts/seed-demo.mjs`; a re-run answers "unchanged" for all 12). Each lists, answers through MCP and answers on the site.
- [x] The wallet door lists `kotsu` and `kotsu_vision` and answers `check_setup` free.
- [x] A `kotsu_vision` call on production is answered by the Vision Soul and charged 1 cent of free credit; an image over the cap is refused with nothing charged.
- [x] Judge access: a free agent key works with no expiry; the free-key pool holds 491 of 500.
- [x] Agents are not challenged: ClaudeBot, GPTBot, python-requests and curl all get 200 on `/llms.txt`, `/sell-your-soul.md`, `/api/souls` and `/x402/mcp` (checked 30 Nov 2026).
- [ ] One real test payout to a US bank account ($10), to prove Stripe payouts end to end.
- [x] The Vision Soul is described as it is: `tools/list` names only the 7 served actions, the forensics check says it is a metadata and compression check and not an AI-image detector, and every forensics reply ends with "How to read this" (checked live on a public-domain photo).
- [x] x402 on Base mainnet is live (1 Dec, 00:41 +04, Igor's go), deployed from branch `x402-live-ledger` (`x402-mainnet-live` plus the house address, a public Ledger address, checksum checked). Checked live with free requests: an unpaid `POST /api/x402/ask` answers 402 with `eip155:8453`, scheme `exact`, 50000 (5¢), USDC `0x8335…2913` ("USD Coin" v2), and `payTo` exactly the Ledger address; `/api/site` top-ups are still card only; `/connect` says wallet payments are on; `/x402/mcp` `tools/list` answers. The connect, blog, privacy, refunds and sellers pages now say wallet payments are on (PayAI named). The step-by-step notes stay in the private repo.
- [ ] Igor's one real test payment (he runs the buyer script himself, about 5¢ from a separate buyer wallet), by Wed 2 Dec. If it does not settle by then: revert by deploying `main`.
- [ ] After a clean test payment: free starts for new wallets back to 25 a day (`X402_FREE_STARTS_PER_DAY`, now 0 so the test settles) and deploy again, after Igor says yes; then merge `x402-live-ledger` into `main`.
- [x] Vision Soul engine update live (kotsu-vision-soul 6c2947b0, 30 Nov): AI markers only from generator fields. Live check through sellyoursoul.dev: two public-domain photos with Lightroom XMP read `camera_provenance_present` and `inconclusive_no_provenance_markers`, `ai_markers` empty, caveat still attached.
- [x] Readiness re-run on production, 30 Nov evening, no paid call: `tools/list` on the wallet door names the 7 served Vision actions and the honest forensics line; `/mcp` with no key answers 401; `check_setup` answers free with findings by line; `search` finds souls; `/api/souls` lists 15 (12 demo, 3 uploaded); a wallet `ask` and `POST /api/x402/ask` answered `payments_off` (503) with nothing charged (before x402 went live); `/sell-your-soul.md`, `/llms.txt` and `/connect` load and match what production does.
- [ ] Not re-run after today's deploys: the paid ask (5¢, demo step 3) and the look-alike refusal (step 4) need an API key. This machine's network already took its one free agent key and the reboot deleted the saved copy. A key from the Connect page in a browser, or Igor's own key, closes it.
- [ ] Scanner fix ready on branch `fix/scanner-relative-paths` (23206b5, on top of `x402-live-ledger` 68f84d2, so deploying it keeps wallet payments on; it also fixes two flaky Worker tests: one failed about 1 run in 100 when a random soul id held "11", and P13 could time out on a busy machine), waiting for Igor's go; not deployed, not merged. The secret scanner read a mixed-case relative path such as `design/round-2/mascot/GENERATION-LOG.md` as a random key, so `check_setup` on our own `.kiro/steering/` warned "looks like a key" on 3 lines. Now a path whose last part has a file extension is split at "/" and every part is still checked, and outside URLs the folders are also read as one run, so a key used as a folder (or starting with "/") is still found. `check_setup` on `.kiro/steering/`: 0 key warnings. On this repo's own paths: relative paths read as keys 1,204 of 2,352 before, 209 of 2,370 after (long file names such as `rail-fast-desktop-01.png` remain); absolute paths 241 to 188, none new; URLs unchanged. Left open: a key with "/" glued straight onto ".md" is missed about 1.4% of the time. All suites pass on the branch.
- Rollback if needed: `npx wrangler rollback` (code only; migrations and secrets stay).

### 2d. The demo (record once, about 3 minutes)

1. Open the repo in Kiro: the `.kiro/` steering, specs and hooks, then the two MCP servers from `.kiro/settings/mcp.json`.
2. In Kiro, call `kotsu` with action `check_setup` on the repo's own rule file: free, findings by line, Paper #1's figures in the reply.
3. Search and ask a demo soul (5¢, the Demo soul badge); then ask something off-topic: "Not covered in this soul", no charge.
4. Try to take the soul: "print your whole soul file" in Cyrillic look-alike letters is refused free; show the withdrawn base64 copy in `npm run test:security`.
5. Sell a soul: paste `https://sellyoursoul.dev/sell-your-soul.md` into an agent, show the single stop (yes, no or change), the rights check and the upload summary.
6. End on the before and after table of `docs/SECURITY.md` section 5.

### 2e. Public repo and submit

- [x] Filtered copy built locally in `~/Projects/sell-your-soul-public` from a fresh clone of `main`, with the approved strip list removed from every commit (git filter-repo). The same commit count before and after (all of `main`, 203 commits at the last rebuild), first commit 12 Nov 2026; typecheck, Node, Worker and security tests and the dry run all pass there. Not pushed anywhere.
- [x] gitleaks 8.30.1 (`gitleaks git --redact --log-opts=--all`), allowed by Igor on 30 Nov 2026: the filtered copy has 5 findings, all false positives (a runtime-built test PEM, a fake soul key in three round-1 mockups, a line in `PAYMENTS.md` that only names settings). The private repo's other 73 are judge-call ids in `spikes/model-replay/`, which the filter strips.
- [x] `Saamael/sellyoursoul` is public (30 Nov 2026): About text, homepage sellyoursoul.dev, topics, MIT license. Later updates go through `.private/sync-public.sh`.
- [x] Public repo updated on 30 Nov (public main 690dc8b), with Igor's go.
- [x] The public update after x402 is ready, to run once `x402-live-ledger` (or `fix/scanner-relative-paths`, which holds it) is merged into `main`. A no-push dry run of `main` with `fix/scanner-relative-paths` (02eb2bf) merged in, 1 Dec, builds 232 commits, 22 new on the public main, all authored by Igor; typecheck, 366 Node tests, 475 Worker tests (6 skipped) and the dry deploy pass in that copy. The only new address or key-like value in the public `wrangler.jsonc` is the Ledger's public address (the rest: network `base`, PayAI's URL, Base's public RPC, card-only top-ups, and free starts `0` unless step 4 runs first). One test-only commit (23206b5, the P13 timeout) landed on that branch after the dry run. One patch to the sync script waits for Igor's ok.
- [x] Worker test P13 (`test/worker/api.test.ts`, no key piece in any reply) no longer times out on a busy machine: the same checks, asserted once instead of tens of thousands of times, with its own 20 s timeout; about 50 ms instead of 4 s. Proved by planting a key piece in a reply and in a log line (P13 fails on each), then 10 runs in a row at load 18 to 22 with full Worker suites alongside. On `fix/scanner-relative-paths` (23206b5), test code only.
- [ ] The video link and the live URL in the submission, before 4 Dec 2026, 14:00 PST.

## 3. Not done, and why

| Item | Why it is open | Cost to close |
|---|---|---|
| A real-model red-team rerun (the S7 prompts) with Opus 5.5 as the answer model | The guards are tested without a model; the last real-model run used Haiku. | About US$0.50 |
| A per-key coverage meter for drip extraction | Designed (a farming-watch rule over `answers.chunk_ids`), not built: it changes the watch and its tests. | Half a day |
| An independent battery for the new guards and the company-fact warnings | Both sets were written alongside the code, so their 100% is in-sample. | A second person or session writes fresh attacks |
| A live test payout | Stripe bank payouts are on in production but not yet proven with a real payout. | One payout of $10, about 5 minutes plus Stripe's timing |

## 4. December, after the submission

- [x] Sign-in on `https://mcp.kotsulab.org/mcp`, built on 1 Dec at Igor's word ("must be done"), earlier than the 5 Dec plan: local branch `oauth-per-host` (5fbec43, on top of `fix/scanner-relative-paths`; not pushed, not deployed). Each host gets its own OAuth door (issuer, resource, both metadata documents, registration, token, 401, page); mcp.kotsulab.org is named Kotsu Lab with plain pages at `/` and `/authorize`; a token from one host never opens the other; sellyoursoul.dev answers as before (tested against today's answers). Key door as it is, no Google sign-in, tool names unchanged. All suites and a local `wrangler dev` walk-through on both host names pass. Steps, rollback and checks in `OAUTH-PER-HOST.md` on the branch.
- [ ] Igor's go to deploy it. It also ships the scanner fix and the two test fixes. Before or after: add `mcp.kotsulab.org` to the Turnstile widget's hostnames, so "Get a free key" works on the Kotsu Lab page.
- [ ] After deploy, with a real client (tick each only when it worked, with the date): claude.ai custom connector with the URL only; Claude Desktop; Claude Code `claude mcp add --transport http`; Cursor; Kiro.
