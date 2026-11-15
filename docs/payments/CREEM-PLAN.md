> Superseded on 14 Nov 2026 by `PAYMENTS.md` at the repo root: the founder chose Coinbase x402 and USDC for crypto and PayPal second. Kept for the research only.

# Payments plan: Creem for top-ups, and what pays sellers

Status: draft for founder review. Date: 2026-11-13. Research read on 2026-11-13 from public pages only. No sign-ups, no code.

Read first: `.kiro/steering/product.md`, `security.md`, `voice.md`, `docs/backend/01-architecture.md` (ledger), `02-agents-and-payments.md` (MCP, key door, x402), `MERGE-NOTES.md`.

## 1. Verdict

| Question | Answer |
|---|---|
| Can Creem take top-ups from buyers? | Yes, technically. Hosted checkout, API-created, fixed packs, webhooks, a full test mode. |
| Can Creem pay sellers? | No. Its splits only pay other Creem merchants, and its terms say splits are not for running a marketplace (section 3.5). |
| Is our business allowed on Creem? | Unclear, and risky. "Products that operate marketplaces" is on the prohibited list, and consulting-style services and generative AI are on the restricted list. Ask Creem in writing before relying on it (section 3.5). |
| Fees | 3.9% + $0.40 a top-up. A $5 pack loses 11.9%, a $20 pack 5.9%. |
| Payout pick for sellers | Stripe Connect Express after the hackathon. Before 4 Dec: no live payouts, ledger only. |
| Ships by 4 Dec | Test-mode top-ups end to end, with refund and dispute handling in the ledger. |

## 2. Sources (all read 2026-11-13)

| Topic | URL |
|---|---|
| Doc index | https://docs.creem.io/llms.txt |
| Pricing | https://www.creem.io/pricing |
| Merchant terms | https://www.creem.io/terms |
| Account reviews, prohibited and restricted products | https://docs.creem.io/merchant-of-record/account-reviews/account-reviews.md |
| Supported countries and payout methods | https://docs.creem.io/merchant-of-record/supported-countries.md |
| Payouts, fees, schedule | https://docs.creem.io/merchant-of-record/finance/payouts.md |
| Test mode | https://docs.creem.io/getting-started/test-mode.md |
| One-time payments | https://docs.creem.io/features/one-time-payment.md |
| Create checkout (API) | https://docs.creem.io/api-reference/endpoint/create-checkout.md |
| Webhooks | https://docs.creem.io/code/webhooks.md |
| Revenue splits | https://docs.creem.io/features/split-payments.md |
| Customer credits | https://docs.creem.io/features/customer-credits/introduction.md |
| PayPal Payouts fees | https://developer.paypal.com/payouts/fees |
| x402 (our own notes) | `docs/backend/02-agents-and-payments.md` section 3.7 |

Things I could not confirm from the public pages are marked **unverified**. Stripe Connect and Wise details come from general knowledge, not from pages read today, so they are also **unverified** and need a check before the founder decides.

## 3. What Creem is and does

### 3.1 The company and the model

- Creem is a merchant of record (MoR). It is the legal seller to the buyer, issues the invoice in its own name, collects and remits VAT, GST and sales tax, and handles refunds and chargebacks. Source: doc index, terms sections 9 and 17.
- The "merchant" is whoever sells through it. For us that is the house (the founder). Creem pays the merchant, nobody else.
- API bases: `https://api.creem.io` and `https://test-api.creem.io`. Auth is an `x-api-key` header. Prices are integer cents.
- Fees: 3.9% + $0.40 per successful transaction, no monthly fee. The fee is worked out on the total order value, tax included (their example: $24.00 total, $1.33 fee). Splits add 2%. Source: pricing, payouts pages.
- Payouts to the merchant: twice a month (1st and 15th), after a request, minimum balance $50, funds can be held 7 to 12 days for risk checks. Bank transfer costs $7 or 1%, whichever is higher. USDC on Polygon costs 2%. Source: payouts page.
- Countries: merchants in 87 countries can be paid; 32 countries are blocked for buyers and merchants (Russia, Iran, Cuba and others). Source: supported countries page. The founder's country must be on the list (question F2).
- Test mode: a toggle in the dashboard, a separate API host, separate keys, separate webhook URL, and test cards (`4111 1111 1111 1111` succeeds). Payout accounts exist only in live mode. Source: test mode page. These test card numbers are public in the docs and are not secrets.
- Going live needs an account review (1 to 2 working days): a live product on our own custom domain (`sellyoursoul.dev` qualifies; `*.workers.dev` does not), visible privacy policy, terms and pricing, a support email on the site, and no false claims. Source: account reviews page.

### 3.2 Checkout

- `POST /v1/checkouts` returns a hosted `checkout_url`. One-time products have a fixed price in the dashboard.
- Fixed packs: create 3 one-time products ($5, $10, $20) and pick by product id. This is the plan.
- Custom amount: `custom_price` overrides the price for one checkout, in cents, one-time products only, **minimum 100 (one dollar)**. We do not use it: arbitrary amounts invite card testing, and a $1 top-up would lose 44% to fees.
- `request_id`: our own reference, returned in the redirect and in the `checkout.completed` webhook.
- `metadata`: free key-value pairs. We attach the public key handle (`key_…`) and our top-up id (`top_…`). Never the key itself. Whether `metadata` is echoed in `checkout.completed` is **unverified** (the doc sample shows `request_id`, and subscription metadata). Design therefore keys everything on `request_id` and treats metadata as a cross-check.
- `success_url`: Creem redirects the buyer there with `checkout_id`, `order_id`, `customer_id`, `product_id`, `request_id` and a `signature` as query parameters. The docs say production apps should rely on webhooks. We do the same: the redirect page only shows status.
- Buyer email: Creem's checkout asks for it, sends the receipt, and puts `customer.email`, name and country in the webhook. We have no accounts, so we ignore the whole `customer` object and store none of it. Receipts and tax invoices are Creem's job. A buyer who needs one uses the link in Creem's email.

### 3.3 Webhooks

- Events relevant to us: `checkout.completed`, `refund.created` (sent once the refund has `succeeded`), `dispute.created`. Subscription and credit events exist and we ignore them.
- Signature: header `creem-signature`, HMAC-SHA256 of the raw request body with the webhook secret, hex encoded. No timestamp is documented, so a captured request can be replayed forever. Our dedupe table (section 5) is the defence.
- Retries: 5 attempts in total (immediately, then after 30 seconds, 5 minutes, 30 minutes, 6 hours). Nothing is retried after 24 hours. Creem waits 15 seconds for an answer. An automatic retry keeps the event `id`; a manual resend from the dashboard gets a **new** `id`. So the event id is not a safe idempotency key. We key on the object (checkout id, order id, refund id, dispute id).
- No fixed source IPs. Do not allowlist. If Cloudflare Bot Fight Mode is on for the zone, it can challenge the webhook; it needs a skip rule or has to be off for that path.
- How the Worker verifies (Web Crypto, in prose):
  1. Read the body once as raw text (`request.text()`), before any JSON parsing. Cap it at 64 KB.
  2. Import the secret from `CREEM_WEBHOOK_SECRET` as an HMAC-SHA-256 key with `crypto.subtle.importKey`.
  3. Decode the `creem-signature` header from hex to bytes. If it is not 64 hex characters, return 400.
  4. Check with `crypto.subtle.verify("HMAC", key, sigBytes, bodyBytes)`. This compares in constant time. Do not compare strings with `===`.
  5. Only now parse the JSON, validate it against a schema, and read the event.
  6. Insert the event row and apply its ledger posting in one D1 batch. Answer 200 quickly. Never log the body or the header.
  7. Unknown event types get 200 and a counter, nothing else.
- A failed signature gets 401 and a log line with a count only. It never repeats the header or any part of it.

### 3.4 Refunds and chargebacks (Creem side)

- Refunds are started by the merchant (dashboard), or by Creem alone when law, a card scheme or fraud suspicion requires it (terms 11.3). `refund.created` carries `refund_amount` (tax included), the transaction (with `amount` before tax, `amount_paid`, `refunded_amount`) and the `order` id. Partial refunds exist (status "partially refunded").
- Chargebacks: the merchant carries the full cost, including fees and penalties, and Creem can take it from future payouts (terms 11.6, 11.7). `dispute.created` carries the amount and the transaction. I found no documented event for a dispute that is won or lost: **unverified**. Plan for manual resolution (section 5.2).
- Fees are not returned on a refund.

### 3.5 Can Creem pay sellers? No. And is our business allowed?

Payout of third parties:

- Revenue splits pay other Creem **merchants** (by store id or invited email). Each recipient must complete Creem onboarding and review, which for a store needs its own custom-domain website. A seller with only a soul key cannot do that. Up to 10 recipients per split, and a 2% fee on top of 3.9% + $0.40.
- Terms 10.9: the split feature "is not intended to create or operate a marketplace", and Creem may reject a split setup that does not fit. Our product is exactly a marketplace of third-party earners. Splits are out.
- The affiliate programme pays referrers, not sellers of content. Out.
- Customer credits (Creem's own wallet feature) are a balance Creem tracks for a buyer inside one merchant's product. They cannot pay anyone. We keep our own ledger and do not use them.

Is a marketplace allowed at all? From the account-review page:

| Item | Where it sits | Why it matters to us |
|---|---|---|
| "Products that operate marketplaces or facilitate third-party merchant-funded customer payouts, including cashback, rebates, referral payouts, rewards" | Prohibited | The sentence is about merchant-funded payouts to customers, but it opens with "operate marketplaces". We are a marketplace where experts earn 70%. Read strictly, we are on the list. |
| "Services of any kind … consulting" | Restricted (extra due diligence, wants a processing track record) | Answers from an expert's knowledge look like consulting. A new store has no track record. |
| "Generative AI products" | Restricted | Every answer is written by a model from the seller's soul text. |
| "Gift cards and stored value … allowed if only spendable inside your own product" | Prohibited, with an exception | Our credit can be spent only on answers, cannot be withdrawn or transferred. That fits the exception. Keep it that way. |
| "Metaphysical, fortune-telling, and spiritual outcome services" | Prohibited | The name and the ghost theme could be misread by a reviewer. The site must say plainly what is sold: answers from experts' working knowledge. |
| Terms 6.4.6, 18.4.2, 18.8 | Selling a prohibited product is grounds for suspension, payout holds up to 90 days, and indemnity | The downside of being wrong is frozen money, not just a rejected form. |

Reading: test mode works for the demo, and Creem's review is only needed to go live. Before going live, send Creem support a plain description and ask for a written answer. Do not tell buyers top-ups are live until the review passes. Full list of questions is in section 9.

If Creem says no, the fallback for buyers is Stripe Checkout (a normal Stripe account, not a MoR: we then owe sales tax and VAT on digital services ourselves, **unverified** how much applies to us). The ledger design below does not change; only the webhook adapter does.

## 4. Agents paying: Creem against x402

| | Creem checkout | x402 (already designed, `02-agents-and-payments.md`) |
|---|---|---|
| Needs a person | Yes. A hosted card page, 3-D Secure, an email. An agent cannot finish it alone. | No. The agent signs a USDC transfer inside the MCP call. |
| Cost at 5¢ | Not usable per answer ($0.40 fixed fee). Only for packs. | Gas paid by the facilitator, no percentage fee. |
| Who pays | Card holder, in dollars, with tax added | Wallet holder, in USDC |
| Real money by 4 Dec | Test mode only | Test USDC on Base Sepolia only |
| Refunds, chargebacks | Yes, handled by Creem | None. A transfer is final. |

So an agent cannot top up by itself through Creem. It does the next best thing: it asks our API for a checkout link and shows the link to its person (section 6.2). Agents with a wallet skip top-ups and pay per answer over x402. Creem's own hosted MCP (`mcp.creem.io`) is for merchants running a store, not for buyers, so it does not help here.

## 5. Design

### 5.1 Money rules used throughout

- Ledger unit: integer micro-USD. 1 cent = 10,000. Creem amounts are cents, converted by multiplying by 10,000 at the edge and nowhere else.
- Credit is granted from our **pack table** (product id → cents), never from an amount in a webhook. The webhook amount is only checked against it. A mismatch quarantines the event and grants nothing.
- Credit equals the price **before tax**. Tax is on top, collected by Creem. (The product's tax setting must be "exclusive", **unverified** in the dashboard.)
- Only USD packs. A webhook in another currency is quarantined.
- Fee estimate: `ceil(amount_paid_cents × 39 / 1000) + 40` cents, on the total paid including tax. The webhook samples show no fee field, so this is an estimate, booked on the fee line, and reconciled against the Creem payout statement each month.

### 5.2 Ledger postings

New system accounts: `ext:creem` (external; money in is negative), `ext:creem_fee` (external), `ext:refund_loss` (external), `dispute_hold` (kind escrow), `payout_queue` (kind escrow), `ext:payout` and `ext:payout_fee` (external). New per-soul account `pend:<soul>` (kind seller, holds earnings that are still inside the hold period). All entries below sum to 0 and are sealed like every other posting. External accounts may go negative; nothing else may.

Posting ids are deterministic so a repeat hits the primary key and does nothing.

| Event | Posting id | Entries | Notes |
|---|---|---|---|
| Top-up paid | `topup:<order_id>` | `ext:creem` −(paid − fee), `ext:creem_fee` −fee, `buyer` +pack_micro | One batch also sets `topups.status='paid'`. Cash received is net of the fee estimate; the buyer gets the full pack. The fee is the house's cost. |
| Refund | `refund:<refund_id>` | `buyer` −x, `ext:refund_loss` −(R − x), `ext:creem` +R | R = `floor(pack_micro × refund_amount / amount_paid)`, capped so total refunded never exceeds the pack. x = `min(R, buyer balance)`. Unspent credit is clawed back; the balance never goes below 0. If x < R the key is frozen and the shortfall is the house's loss. |
| Chargeback opened | `dispute:<dispute_id>` | `buyer` −y, `dispute_hold` +y | y = `min(balance, pack_micro)`. The key is frozen for asks. |
| Chargeback lost | `dispute_lost:<dispute_id>` | `dispute_hold` −y, `ext:refund_loss` −(D − y), `ext:creem` +D | D = full pack amount. Run by hand (no event documented). Creem's own dispute fee is on top and is booked on the fee line. |
| Chargeback won | `dispute_won:<dispute_id>` | `dispute_hold` −y, `buyer` +y | Run by hand. Key unfrozen. |
| Seller earnings, per answer | `capture:<answer>` (changed) | `escrow` −p, `pend:<soul>` +s, `house` +h | Today the seller share goes straight to the seller account. This sends it to pending first. |
| Earnings mature | `mature:<answer>` | `pend:<soul>` −s, `seller:<soul>` +s | A daily cron moves lots older than the hold period (section 5.4). |
| Payout requested | `payreq:<payout_id>` | `seller:<soul>` −P, `payout_queue` +P | Fails by CHECK if the seller balance is too small. |
| Payout paid | `payout:<payout_id>` | `payout_queue` −P, `ext:payout` +(P − fee), `ext:payout_fee` +fee | The fee comes out of the seller's amount. |
| Payout failed or cancelled | `payfail:<payout_id>` | `payout_queue` −P, `seller:<soul>` +P | Nothing leaves. |

What a refund cannot undo: answers already delivered. The seller keeps what was earned, and the house absorbs the difference. The exposure per key is capped by the top-up size and by the earnings hold, and a frozen key stops further spending.

### 5.3 Web top-up flow

1. On the summon page, "Add credit" shows 3 packs: $5 (100 answers), $10 (200), $20 (400). The page says tax is added at checkout and the card page belongs to Creem.
2. The page sends `POST /api/topups` with `Authorization: Bearer <API key>` and `{pack}`. The key is never in a URL.
3. The Worker checks the key and its limits (3 open top-ups per key per day, per-IP rate limit), inserts a `topups` row with status `open`, and calls Creem `POST /v1/checkouts` with the product id for the pack, `request_id` = `top_…`, `metadata` = `{key_handle, topup_id}`, and `success_url` = `https://sellyoursoul.dev/topup/done`. No key or handle sits in the URL.
4. The API returns `{topup_id, checkout_url}`. The page opens the Creem page.
5. The buyer pays. Creem redirects to `/topup/done?…`. That page reads the key from `localStorage`, polls `GET /api/topups/<topup_id>` with the header, and shows "Credit added" when the webhook has landed, or "Waiting for the bank" for up to 60 seconds, then "Check back in a few minutes. Nothing was lost." The redirect's query string and `signature` are never trusted for credit.
6. The webhook, not the page, adds the credit.

If the browser's key is missing on return, the page says the key file is the only way back in and offers the key paste field. Credit is already on the key, so nothing is lost.

### 5.4 Agent top-up flow

- New MCP tool `get_topup_link` (input: `pack`). It runs the same service call as step 3 above and returns `{checkout_url, pack, answers, note}`. The description tells the agent to show the link to its person and not to open it. The tool is not read-only (it creates a row) but is idempotent per key, pack and hour.
- `get_balance` keeps saying "Top-ups are coming soon" until live mode is approved, then points at `get_topup_link`.
- A person can pay for any key, since the link carries only the top-up id. Paying for someone else's key is harmless.
- Agents with wallets use x402 instead and never need a pack.

### 5.5 Seller earnings and payouts

A seller has only a soul key. The payout design keeps it that way.

- Earnings view: `POST /api/soul/open` already shows scores and counts. It adds three numbers: pending, available, paid. Never any text from answers.
- Hold: an answer's seller share matures after **30 days** (default). Card disputes can arrive well after a sale, so a short hold would let a seller withdraw money that a chargeback then takes back from the house. The founder can shorten it later with data.
- Minimum payout: **$25** (default). Fees at that size: PayPal 2% (cap varies by currency), Stripe and Wise have fixed parts (**unverified**). Below $25 the balance just grows.
- Requesting a payout needs: a payout destination on file, balance above the minimum, no open dispute on the key's top-ups that funded these answers (v1: no open dispute anywhere, since we do not track funding by lot), a soul that is listed and not flagged, and the soul key in the header.
- Destination: for the pick (Stripe Connect Express) the seller opens a Stripe-hosted onboarding link from the "Your soul" page. Stripe does identity and bank details. We store only the connected id, encrypted. For the manual bridge (section 7) the seller gives a PayPal email or a USDC address on Base through a `PUT /api/soul/payout-method` call, stored encrypted with a Worker secret, never logged, never returned in full (last 4 characters only).
- Soul key theft: whoever holds the key could redirect payouts. A changed destination waits 7 days before it can receive money, and the "Your soul" page shows "Payout destination changed" for those days. The seller's other protection is that the key was only ever shown to them.
- Fraud checks before any payout: the seller's own key never asked its own soul (self-dealing check: asker key ≠ a key first seen from the same hashed IP as the soul upload, v1 only flags, does not block), ratings not all from one key, refund and dispute rate on the soul's funding, and a manual look at the first payout to any new destination.
- Payouts are batched weekly and run by a script, not a web route. The founder runs `wrangler d1 execute` and the payout script. No admin page, since there are no accounts.
- Tax: the house is the one paying experts and likely has reporting duties (for example US information returns and EU DAC7 platform rules, thresholds and forms **unverified**). Needs an accountant before real money moves. This plan does not give tax advice.

### 5.6 Tables, routes, secrets

D1 (new migration `0003_payments.sql`; all statements use `prepare().bind()`):

| Table | Purpose and key columns |
|---|---|
| `topups` | `id` (top_…), `api_key_id`, `pack` (5, 10, 20), `amount_micro`, `status` (open, paid, refunded, partial_refund, disputed, lost, expired, quarantined), `creem_checkout_id`, `creem_order_id` UNIQUE, `refunded_micro`, `created_at`, `paid_at`. No email, no name, no customer id. |
| `creem_events` | `object_kind`, `object_id`, `event_type`, `first_seen_at`, `outcome`; PRIMARY KEY (`event_type`, `object_id`). A repeat or a manual resend with a new event id hits this key and does nothing. No payload stored. |
| `earning_lots` | `answer_id` PRIMARY KEY, `soul_id`, `amount_micro`, `mature_at`, `matured_at`. |
| `payout_methods` | `soul_id`, `kind` (stripe, paypal, usdc), `ciphertext`, `last4`, `active_from`, `created_at`. |
| `payouts` | `id`, `soul_id`, `amount_micro`, `fee_micro`, `status` (requested, sent, paid, failed, cancelled), `created_at`, `settled_at`. |
| `api_keys` (alter) | add `frozen_at`, `frozen_reason` (refund_shortfall, dispute). Asks on a frozen key return `key_frozen`. |

Routes on the one Worker:

| Route | Auth | Purpose |
|---|---|---|
| `POST /api/topups` | API key (header) | Create a top-up and a Creem checkout. |
| `GET /api/topups/:id` | API key (header) | Status for the done page. |
| `POST /webhooks/creem` | HMAC signature | The only door for Creem events. |
| `POST /api/soul/payout-method` | soul key | Set or change the destination. |
| `POST /api/soul/payouts` | soul key | Request a payout. |
| `POST /api/soul/open` | soul key | Adds earnings numbers. |
| MCP `get_topup_link` | API key | Agent top-up. |
| Cron daily | none | Mature earning lots; expire open top-ups after 24 hours; reconcile paid-but-unseen top-ups (below). |

Reconciliation cron: for each top-up still `open` after 30 minutes, ask Creem for the checkout by id and apply the same posting if it was paid. This covers the 24-hour retry limit and any missed webhook. The exact retrieve endpoint is **unverified** (the checkout is created through `POST /v1/checkouts`; I did not read the retrieve call).

Secrets (set with `wrangler secret put`, mirrored in `.dev.vars`; names only, never values):

| Name | Kind | Use |
|---|---|---|
| `CREEM_API_KEY` | secret | Creating checkouts. Test and live keys differ. |
| `CREEM_WEBHOOK_SECRET` | secret | Verifying `creem-signature`. Test and live differ. |
| `PAYOUT_ENC_KEY` | secret | Encrypting payout destinations (AES-GCM through Web Crypto). |
| `CREEM_ENV` | var | `test` or `live`. Picks the API host. A live key with the test host is refused at start-up. |
| `CREEM_PRODUCT_5`, `CREEM_PRODUCT_10`, `CREEM_PRODUCT_20` | vars | Product ids (not secrets). |
| `TOPUP_SUCCESS_URL` | var | Redirect target. |
| `PAYOUT_HOLD_DAYS`, `PAYOUT_MIN_MICRO` | vars | 30 and 25,000,000 by default. |

Logging follows `security.md`: ids, counts, classes and amounts only. No body, no signature header, no email, no key handle next to a payout destination.

### 5.7 Properties to add (fast-check, same list as the ledger)

1. Every top-up, refund, dispute and payout posting sums to 0, and no non-external balance ever goes below 0.
2. Replaying any webhook, including with a new event id, changes nothing after the first apply.
3. Credit granted equals the pack table price, whatever amount the webhook claims. A mismatch grants 0.
4. Total refunded for a top-up never exceeds its pack, and clawed-back credit never exceeds the buyer balance at that time.
5. A webhook with a bad or missing signature, or a body over the cap, changes nothing and returns 401 or 413.
6. No response, log line or error contains a key, an API secret, a webhook signature, or an 8-character piece of one (the key-echo property, extended to Creem values).
7. A frozen key cannot hold a new ask. A payout request above the available balance fails and leaves everything unchanged.

### 5.8 Copy (voice check)

Short lines for the pages, in `voice.md` style. Prices have no jokes.

| Where | Line |
|---|---|
| Pack buttons | "Add $5", "Add $10", "Add $20" |
| Under the packs | "$5 buys 100 answers at 5¢. Tax is added at checkout. Creem takes the payment." |
| Done page, waiting | "Waiting for the bank. Nothing was charged twice." |
| Done page, paid | "Credit added. You can ask again." |
| Key frozen | "This key is paused while a payment is checked. Nothing was charged. Ask for help from the address in the footer." |
| Before live | "Top-ups are coming soon." |
| Seller page | "Payouts are not live yet." Later: "30 days after an answer, its 3.5¢ is yours to withdraw. Minimum $25." |

Pages never use the words sign in, log in, account or user, and never say "No accounts".

## 6. Honest limits of the Creem route

- At 5¢ an answer the fixed $0.40 is large. A $5 pack grosses the house $1.50 over 100 answers, loses $0.595 to Creem, and about $0.11 to $0.60 to the model. What is left is roughly $0.30 to $0.80. Packs smaller than $5 do not work. A fee table:

| Pack | Creem fee (on pre-tax price) | Share of pack | House gross on the pack (30%) | Left after fee |
|---|---|---|---|---|
| $5 | $0.595 | 11.9% | $1.50 | $0.905 |
| $10 | $0.790 | 7.9% | $3.00 | $2.210 |
| $20 | $1.180 | 5.9% | $6.00 | $4.820 |

- Creem pays the founder only on the 1st and 15th, with a $50 minimum, a 7 to 12 day hold, and a $7 or 1% bank fee. Cash for seller payouts therefore arrives late and net of those fees. Keep a float.
- Creem can freeze payouts for up to 90 days if it suspects a prohibited product (terms 10.5.4).

## 7. Seller payout options

| Option | Fit with no accounts | KYC and tax | Fees | Verdict |
|---|---|---|---|---|
| Creem splits | No | Each recipient onboards as a Creem merchant | 2% extra | Out: not allowed for marketplaces |
| **Stripe Connect Express** | Good: Stripe-hosted onboarding link, we keep one connected id | Stripe does seller identity checks and can issue tax forms where supported (**unverified**). We need a Stripe platform account and its review. | Per-payout and per-account fees (**unverified**) | **Pick** for live sellers |
| PayPal Payouts | Fair: recipient is an email address | PayPal checks the recipient; we need Payouts approval | 2% of each payout, up to a currency cap, paid by the sender; free for the recipient (https://developer.paypal.com/payouts/fees) | Good manual bridge |
| Wise (batch, transfer to bank) | Fair: needs bank details and name per seller | Wise checks us and the transfer | Low, mid-market rate (**unverified**) | Good for non-PayPal countries |
| USDC on Base (our x402 wallet) | Good: only an address | We carry the AML and sanctions duty. No identity check on the seller. | Gas only | Fits the agent theme. Do after counsel agrees. |
| Manual monthly | Works | Founder collects name, country, bank, and tax form by email | Founder's time | Only for the first handful of invited sellers |

Why Stripe Connect Express is the pick: the seller never gives us identity data, identity checks are done by the party licensed to do them, and a soul key plus one hosted link is enough. Cost: Stripe is a second provider next to Creem, and we fund the Stripe balance from Creem payouts by bank transfer, which adds days. If Creem declines us (section 3.5), Stripe can also take buyer top-ups, and the two collapse into one provider.

## 8. Timeline

### Ships by 4 Dec (test mode only, about 4 working days)

Order of work:

1. Founder creates a Creem test store, 3 test products, a test API key and a test webhook endpoint pointing at the workers.dev URL, and sets the secrets (section 5.6). 15 minutes.
2. Spike C1 (half a day): `POST /api/topups` and the webhook with the verification above on `wrangler dev`, using the Creem CLI's local webhook forwarding. Confirm: `metadata` and `request_id` in `checkout.completed`, the refund and dispute payloads, the retrieve-checkout call.
3. Migration `0003_payments.sql`, the postings in 5.2 for top-up, refund and dispute, the `key_frozen` check, and the properties in 5.7 (1 to 2 days).
4. Web top-up on the summon page and the done page, plus `get_topup_link` in MCP (1 day).
5. Seller side: change `capture` to pending lots, the daily maturing cron, the three earnings numbers on "Your soul". Payout request and payout posting exist and are tested, but the buttons stay off and the pages say "Payouts are not live yet." (1 day).
6. Judge path: a clearly marked test-mode banner ("Test mode: no real money. Use the test card shown here.") on the top-up page, with the public Creem test card number. It must not look like a live shop.

### After 4 Dec

- Ask Creem in writing, then submit the review (needs privacy policy, terms, pricing, support email on `sellyoursoul.dev`). Go live with $5 / $10 / $20 only if Creem agrees.
- Accountant check on sales tax, platform reporting and who the seller of record is for answers.
- Stripe Connect Express platform application and the payout script. Until then, invited sellers get manual monthly PayPal or Wise payouts.
- Dispute outcome events if Creem adds them, or a weekly manual check.
- USDC payouts and x402 on mainnet, once counsel agrees.

## 9. Questions only the founder can answer

| # | Question | Recommended default |
|---|---|---|
| F1 | May we email Creem support before 4 Dec to ask in writing if a marketplace of expert answers with prepaid credit fits their rules? | Yes. Send the plain description this week. The demo runs in test mode whatever they say. |
| F2 | Which country and which legal name will receive Creem's payouts (must be one of the 87 countries, and it decides the bank fee)? | The founder's own name as an individual, if the country is on the list. |
| F3 | Do we keep packs at $5, $10, $20 with no custom amount? | Yes. $5 is the smallest pack that makes sense at $0.40 fixed. |
| F4 | Earnings hold and payout minimum? | 30 days and $25. |
| F5 | Who pays the payout fee? | The seller, out of the payout. |
| F6 | Refund policy for buyers? | Unspent credit is refundable within 14 days by email; spent credit is not. The founder issues it in the Creem dashboard and the webhook claws back the credit. |
| F7 | Which payout provider after the hackathon? | Stripe Connect Express, with manual PayPal for the first invited sellers. |
| F8 | May the house carry refund and chargeback losses on credit that was already spent? | Yes, within a small cap, and a frozen key stops it growing. |
| F9 | Is a PayPal or Stripe platform application worth starting before 4 Dec? | No. Test mode only; applications wait until Creem answers. |
| F10 | Name risk: should the Creem review copy describe the product as "answers from experts' working knowledge", not lead with the soul theme? | Yes, in the review text and the legal pages only. The site keeps its voice. |
