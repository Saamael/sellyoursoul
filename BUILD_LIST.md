# Build list: from prototype to a real launch

Date: 2026-11-14. Status: draft for the founder's review. Nothing here is merged, deployed or paid for.

This list turns the launch review of the live site (14 Nov) into work in this repo. It sits on top of
`.kiro/specs/sell-your-soul/tasks.md` and reuses its task numbers where a task already exists. It
does not rebuild anything that is built.

Effort: **S** is under half a day, **M** is one to two days, **L** is three days or more.
**Founder** marks a step only the founder can do (logins, secrets, deploys, contracts, money).

## 1. The one thing to know first

Most of the backend the review asked for is already written and tested in `src/`, but the live site
does not use it.

- The answer service (`src/answer/service.ts`), FTS chunk search, model client and spend cap, the
  D1 ledger (`src/ledger/`), key minting with the free grant on the server (`src/keys/mint.ts`), the
  upload pipeline with the server-side secret and injection scan (`src/souls/upload.ts` calls
  `scan()` twice, before and after scrubbing), the REST routes and the MCP server (`src/mcp/`) are
  built (tasks 1.1 to 1.15, 1.18, 1.21, 2.5 ticked).
- No page calls the API. `summon.js` answers from `souls-data.js` and keeps credit in
  `localStorage`; `drop.js` scans in the browser; `key.js` shows demo numbers. Tasks 1.16, 1.17,
  1.20 and 1.22 (wiring the pages) and 1.19 (deploy to preview with secrets) are not done.
- Some review items are already fixed in the repo but not on the live site: the `#agents` section
  exists in `index.html`, every `<img>` has an `alt`, and blog posts carry `datePublished` and a
  visible date. A fresh deploy from `main` clears those.

So blocker 1 (canned answers, `/mcp` 503) and half of blocker 2 (free credit in the browser) are
"wire and deploy", not "build". The genuinely new work is payments, payouts, legal pages and seller
key recovery.

## 2. Build order at a glance

| Phase | What | Fixes | Effort | Can start |
|---|---|---|---|---|
| A | Quick wins: honest numbers and badges, Blog nav, footer | Blocker 4, nav | S each | Now |
| B | Wire the pages and deploy preview | Blockers 1, 2 (free credit), 5 (server scan live) | L | Now |
| C | Legal and support pages | Blocker 3, and the payment provider's review | M | When the Doc drafts land |
| D | Payments in: provider-agnostic top-ups, Creem first | Blocker 2 (money in) | L | After the founder's provider check |
| E | Payouts out: earnings hold, USDC on Base from the LLC | Blocker 2 (money out) | L | After D, before any payout |
| F | Seller key recovery | Blocker 5 | M | Before E goes live |
| G | x402 on Base mainnet for agents | Blocker 2 (agents) | M | After B |
| H | Go live on `sellyoursoul.dev` and run it | All | M | After A to F |

## 3. Phase A: quick wins (separate small PRs, no backend change)

| # | Change | Files | Effort |
|---|---|---|---|
| A1 | **Remove fake trust signals.** Home stats (37 souls, 1,906 answers, $66.71) read `GET /api/stats` once live and are hidden while a figure is 0; until the API is live the block is removed, not faked. Drop `rating` and `answers` from the demo souls and show "Demo soul" and "New" instead. Remove "412 answers given", "4.9 average rating" and "$14.42 earned" from the owner page sample and its screen-reader line. | `index.html` (stats block 468 to 476), `assets/js/souls-data.js`, `assets/js/landing.js`, `key.html` (stat tags 88 to 89), `assets/js/key.js` (line 166), `system.html` (sample only, label it as a sample) | S |
| A2 | **"Verified" means something or goes.** No verification process exists, so every live soul is Unverified or Demo. The Lightkeeper card on the home page and `souls-data.js` drop `badge: 'verified'` for `demo`. Keep the `.badge.verified` style for later; add one line on the blog's rating post saying what verification will mean when it exists. | `index.html` (line 228, 237), `souls-data.js`, `key.html` (line 134) | S |
| A3 | **Blog link and feed link on every page** (task 2.11 part 1). | the 8 pages listed in 2.11, `scripts/check-site.mjs` | S |
| A4 | **Footer with legal and support links.** Terms, Privacy, Refunds, Seller agreement, Contact. Ships with C (links to real pages only). | every page's footer, `scripts/build-site.mjs` (`PAGES`) | S |
| A5 | **Candle art as WebP** (task 1.20). Unblocks the candle component and the summon page. | `assets/img/prop-buyer-candle-*.webp` | S |

"Your soul" pointing to `key.html` is intended (it is the owner page, task 2.6). No change, beyond
wiring that page in B.

## 4. Phase B: wire the pages and deploy preview

This is the existing Milestone 1, unchanged except where noted.

| # | Task | Notes | Effort |
|---|---|---|---|
| B1 | 1.22 Candle component | as specified | M |
| B2 | 1.17 Summon page on the API | answers from `POST /api/ask`, soul cards from `GET /api/souls`, "Not covered: no charge", free and paid credit from `GET /api/balance`, free key through Turnstile. Deletes the `localStorage` credit (`summon.js` line 24 to 25). | M |
| B3 | 1.16 Drop page on the API | `POST /api/souls` NDJSON checklist; the server scan is the authority, the browser scan stays as a fast pre-check only | M |
| B4 | Connect page snippets | snippets are filled from `data-tpl` by `connect.js`; check they render on the deployed build, add the ChatGPT and Cursor steps the review found missing; x402 copy stays "test USDC" until G | S |
| B5 | **Founder:** secrets and preview deploy (1.19) | `ANTHROPIC_API_KEY`, `KEY_PEPPER`, `IP_SALT`, `TURNSTILE_SECRET_KEY`, `ADMIN_SECRET`; `npm run deploy:preview`; apply migrations 0001 to 0003 to `sys-preview` | S |
| B6 | Smoke test (`scripts/smoke.mjs`) and fixes | upload, publish, ask over REST and MCP, not-covered costs nothing | S |
| B7 | 2.4 Calibrate the not-covered floor on remote D1 | so an off-topic question is free, which the live site gets wrong today | M |
| B8 | 2.9 demo souls through the real pipeline, labelled "Demo soul" | replaces `souls-data.js` as the source of soul cards | S |

Status, 14 Nov: B2, B3 and B4 are done in code (summon, drop and connect call the API; `GET /api/site` gives the pages the MCP address and the public Turnstile site key; the page key checksum now matches `src/keys/codec.ts`). The connect page says plainly that the Claude and ChatGPT connector steps wait for the key door (3.2), and the x402 copy says "coming: USDC on Base through Coinbase x402". Still open: B1, B5 to B8, the key page (`key.js` still shows demo numbers), and the key door. B5 now also needs `TURNSTILE_SITE_KEY`.

## 5. Phase C: legal and support pages

Drafts are being written separately as a Claude Doc. This phase turns them into pages.

| # | Change | Files | Effort |
|---|---|---|---|
| C1 | Pages: `terms.html`, `privacy.html`, `refunds.html`, `sellers.html` (seller agreement: the seller warrants they own the knowledge and are not breaching an NDA or employer IP; takedown on notice; 70% share; payout terms from E), `contact.html` (support email) | `design/round-2/landing/`, `scripts/build-site.mjs`, `sitemap.xml`, `llms.txt` | M |
| C2 | Seller prompt adds a rights step: no client-confidential or employer-owned material, with a link to `sellers.html` | `prompts/sell-your-soul.md` | S |
| C3 | Upload asks the seller to accept the seller agreement version; store `agreement_version` and time on the soul | `src/souls/upload.ts`, migration (see 6.3) | S |
| C4 | **Founder:** a support mailbox on `sellyoursoul.dev` (the provider review needs it on the site) | | S |

## 6. Phase D: payments in (top-ups)

Status, 14 Nov: replaced by `PAYMENTS.md`. The founder chose USDC first (x402-signed or plain
transfer) and PayPal second; Creem and Stripe are out. Built and tested, off until the settings in
PAYMENTS.md section 9 are set. The pages (D7, D8) are still to do. The rest of this section is history.

Decision so far: not Stripe. Creem (merchant of record) is the likely pick for buyer top-ups, so it
also handles VAT and sales tax. `docs/payments/CREEM-PLAN.md` already has the full design; this
phase builds it behind a provider interface so a "no" from Creem means a new adapter, not a rewrite.

**Risk to clear first (Founder).** Creem's prohibited list includes "products that operate
marketplaces", and "consulting" and "generative AI" are restricted (CREEM-PLAN section 3.5). Get
Creem's answer in writing before building beyond the spike in D1. Describe the product plainly:
prepaid credit spent only on answers from experts' working knowledge, not withdrawable.

### 6.1 Work

| # | Change | Files | Effort |
|---|---|---|---|
| D1 | Spike: Creem test store, 3 products ($5, $10, $20), checkout and webhook on `wrangler dev`; confirm `request_id` and `metadata` in `checkout.completed`, the refund and dispute payloads, the retrieve-checkout call | `docs/payments/S8-creem.md` | S |
| D2 | Provider interface: `createCheckout(pack, ref)`, `verifyWebhook(raw, headers)`, `parseEvent()`, `fetchCheckout(id)`. Creem adapter first. HMAC-SHA256 check with `crypto.subtle.verify` on the raw body, 64 KB cap | `src/payments/provider.ts`, `src/payments/creem.ts`, tests | M |
| D3 | Config: replace `STRIPE_*` with `PAYMENT_PROVIDER`, `CREEM_ENV`, `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_PRODUCT_5/10/20`; refuse a live key on the test host at start-up | `src/config.ts`, `src/env.ts`, `.dev.vars.example`, `wrangler.jsonc` | S |
| D4 | Migration (next free number, see 6.3): `topups`, `payment_events` (primary key on event type and object id, so a resend with a new event id does nothing), `api_keys.frozen_at` and `frozen_reason` | `migrations/`, `test/worker/migrations.test.ts` | S |
| D5 | Ledger postings: top-up paid, refund (claws back unspent credit only), dispute opened, lost, won; credit comes from the pack table, never from the webhook amount | `src/ledger/` (new posting kinds), `src/payments/apply.ts`, property tests 1 to 7 of CREEM-PLAN 5.7 | M |
| D6 | Routes: `POST /api/topups`, `GET /api/topups/:id`, `POST /webhooks/creem`; reconcile cron for top-ups still open after 30 minutes | `src/api/topups.ts`, `src/index.ts`, `src/cron/` | M |
| D7 | Pages: "Add credit" packs on summon, `/topup/done` waiting page; MCP tool `get_topup_link` (agent shows the link to its person) | `summon.html/js`, `topup-done.html`, `src/mcp/tools.ts` | M |
| D8 | Test-mode banner until Creem's live review passes | summon, done page | S |

Tasks 4.1 to 4.4 and 4.8 in `tasks.md` are replaced by D1 to D8.

### 6.2 Server-side credit ledger

Already built: every balance lives in D1 (`src/ledger/`), free credit is granted at mint
(`free:<key>`), asks hold and capture in one batch. What D adds is the external side (money in from
the provider) and frozen keys. No credit ever lives in the browser after B2.

### 6.3 Migration numbering

`0001` to `0004` exist. Payments and payouts took `0004_payments.sql` (one migration, 14 Nov), so
ratings routing (`tasks.md` 2.10) and seller recovery and agreement fields take the next free numbers.

## 7. Phase E: payouts to sellers

Status, 14 Nov: earnings, the 30-day hold, the 7-day address wait, tax-form gate, founder report,
`scripts/payouts.ts` (sanctions screen) and onchain-checked payout records are built (PAYMENTS.md
flow D). The owner page (E3) is still to do. Minimum payout is US$10.

Plan: the LLC pays sellers directly, most likely USDC on Base, monthly. Creem cannot pay third
parties. Built so that a bank or PayPal rail can be added later.

| # | Change | Files | Effort |
|---|---|---|---|
| E1 | Earnings go to `pend:<soul>` at capture and mature after a hold (default 30 days, for chargebacks); daily cron matures lots | `src/ledger/`, `src/answer/capture-extras.ts`, `src/cron/daily.ts` | M |
| E2 | Migration `0006`: `earning_lots`, `payout_methods` (kind `usdc_base`, encrypted address, `active_from`), `payouts` | `migrations/` | S |
| E3 | Owner page: pending, available, paid; set a USDC address (7-day wait after any change, shown on the page); request a payout above the minimum (default $25) | `src/api/soul-owner.ts`, `key.html/js` | M |
| E4 | Payout script the founder runs weekly or monthly: lists due payouts, screens each address against sanctions lists, writes the batch for the LLC wallet to sign, records the transaction hash; no web route moves money | `scripts/payouts.mjs` | M |
| E5 | Fraud checks before a payout: self-dealing flag, ratings from one key, refunds and disputes on the funding, a manual look at the first payout to a new address | `scripts/payouts.mjs`, `src/payments/risk.ts` | S |
| E6 | `PAYOUTS_ENABLED` stays `false` until the founder turns it on | `wrangler.jsonc` | S |

**Founder, before any real payout:** an accountant's answer on tax forms for sellers (W-9 or W-8BEN),
1099 or DAC7 reporting, and the AML duty of paying in USDC without identity checks. The ledger and
script can be built before that answer; the switch stays off.

## 8. Phase F: seller key recovery

Today a lost soul key means a lost soul, and once payouts exist it also means lost earnings.
`requirements.md` Q-Z8 left this out of scope. Recommend bringing it in before E goes live.

| # | Change | Files | Effort |
|---|---|---|---|
| F1 | A recovery code shown once at publish beside the soul key, stored as a peppered hash; using it issues a new soul key and voids the old one | `src/souls/publish.ts`, `src/api/soul-owner.ts`, migration `0007` | M |
| F2 | Optional recovery email as a peppered hash, reusing the buyer recovery design (R-Z4 to R-Z6) once the email sender exists (task 5.1) | `src/souls/recover.ts` | M |
| F3 | A recovered key resets the payout address wait (7 days), so a thief with a stolen key cannot redirect money quickly | `src/api/soul-owner.ts` | S |

## 9. Phase G: x402 on Base mainnet

Status, 14 Nov: built (REST `/api/x402/ask` and MCP `/x402/mcp`). Switches to mainnet with
`X402_NETWORK=base` once the CDP key and the real `HOUSE_WALLET` are set (PAYMENTS.md section 9).

Tasks 3.1 and 3.4, then: `HOUSE_WALLET` set to the LLC's public address, the facilitator switched
from Base Sepolia to Base mainnet, the same 3.5¢ and 1.5¢ split posted to the ledger, and the
connect page copy changed from "test USDC". Effort M, after B.

## 10. Phase H: go live and run it

| # | Change | Effort |
|---|---|---|
| H1 | **Founder:** apply migrations to `sys-prod`, set production secrets, `npm run deploy` | S |
| H2 | Cloudflare Web Analytics (no cookies) and a weekly numbers note: souls, paid answers, free tastes, top-ups, spend | S |
| H3 | Alerts: spend cap at 80%, webhook failures, error rate (task 3.6 spend admin) | S |
| H4 | D1 Time Travel restore drill once on preview | S |
| H5 | Remove "Prototype: demo data" from the footer only when A1, B, C and D are live | S |

## 11. Smaller items from the review

| Item | Where it is handled |
|---|---|
| No `#agents` section | Already in `index.html`; fixed by redeploying |
| Blog missing from home nav | A3 |
| Posts undated | Already dated in the repo; fixed by redeploying |
| Missing alt text | Every `<img>` has `alt` in the repo; recheck after deploy |
| "Your soul" goes to `key.html` | Intended; wired in 2.6 |

## 12. What only the founder can do

1. Ask Creem in writing whether this marketplace fits their rules (blocks D past the spike).
2. Set secrets and deploy preview (B5), later production (H1).
3. Create a support mailbox on the domain (C4).
4. Accountant check on seller tax forms, reporting and USDC payouts (blocks turning on E).
5. Provide the LLC's public USDC address on Base (E4, G).
