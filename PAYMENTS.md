# Payments

How money moves on Sell Your Soul: who pays, how, where it lands, how sellers get paid, and what happens when something goes wrong. Written 14 Nov 2026 against the code on this branch. It replaces `docs/payments/CREEM-PLAN.md` (Creem was dropped; so was Stripe).

The company: a Wyoming LLC, founder in Georgia, bank account at Airwallex. Every price is in US dollars, every amount in the ledger is an integer in micro-USD (1 USDC base unit = 1 micro-USD, so the chain's numbers and ours are the same numbers).

## 1. The short version

| Who | How they pay | Where it lands | Status in code |
|---|---|---|---|
| Agents with a wallet | x402: one USDC payment on Base per answer, no account, no API key | The LLC's house wallet on Base | Built. Testnet by default; mainnet when the CDP key and the real wallet are set |
| People (and agents with a key) | Credit top-up: USDC signed in the wallet, or a plain USDC transfer | The house wallet | Built, off until `TOPUPS_ENABLED=true` |
| People without crypto | Credit top-up with PayPal | The LLC's PayPal business account, then Airwallex | Built, off until PayPal keys are set |
| Sellers | Monthly USDC on Base to their own address, after a 30-day hold | Their wallet | Earnings, report and payout record built. Sending is by hand, off until `PAYOUTS_ENABLED=true` |

Price: each soul has a price (5¢ by default, 2¢ to 20¢). The seller gets 70%, the house 30%. An answer the soul can't give from its notes (off topic, not covered, refused) costs nothing, on every rail.

Nothing here moves money on its own. No web route can send USDC out; payouts are signed by the founder in the house wallet.

## 2. Flow A: an agent pays per answer (x402)

x402 is Coinbase's open protocol for "HTTP 402 Payment Required": the server says what it wants, the agent's wallet signs a USDC authorization (EIP-3009 `transferWithAuthorization`), and a facilitator moves the money on chain. The agent needs USDC on Base and nothing else: no gas, no sign-up.

Two doors, same logic (`src/payments/x402-answer.ts`):

- REST: `POST /api/x402/ask` with `{soul_id, question, context?}`. Payment in the `PAYMENT-SIGNATURE` header, receipt in `PAYMENT-RESPONSE`.
- MCP: `https://sellyoursoul.dev/x402/mcp`, tools `search_souls` and `ask_soul`, no API key. Payment in `_meta["x402/payment"]` on the `tools/call`, receipt in `_meta["x402/payment-response"]` on the result. A call without payment returns the `PaymentRequired` object as a tool error, so x402-aware MCP clients pay and retry.

Step by step:

1. No payment: 402, with `PAYMENT-REQUIRED` (base64 JSON) and the same object in the body: scheme `exact`, network `eip155:8453` (Base), amount = the soul's price, asset = USDC, `payTo` = the house wallet. Nothing is charged.
2. With a payment, we check it ourselves first (right network, asset, amount, `payTo`, time window, nonce shape). Wrong ones get 402 `payment_invalid` and never reach the facilitator.
3. The facilitator verifies the signature and the payer's balance (`/verify`).
4. The payer gets a shadow key (`key_x402_<handle>`, the handle is a peppered hash of the address, never the address itself; it can't be used as a bearer key). A provisional credit of the price (`x402_in`) lets the normal answer service run unchanged: hold, guards, answer, capture.
5. If the answer is covered: we take a lock (one row per nonce in `x402_settlements`), call `/settle`, and return the answer with the receipt. The 70/30 split is posted at capture.
6. If the answer is not covered, refused, or failed: nothing is settled, the provisional credit is voided (`x402_void`), and the reply says so. The signed authorization simply expires unused. The agent paid nothing.
7. If settlement fails after the answer was made: the capture is reversed, the answer is marked `unpaid` and its text is dropped, and the agent gets 402 `payment_failed`. Nobody gets a free answer and the seller's balance is untouched.

Free start (mainnet, `X402_FREE_START`, on by default): every buyer gets the same first US$1 free, whichever way they pay. A free API key gets it at mint. An x402 wallet seen for the first time gets it on its first verified payment, from the same `promo` pool and the same daily slot per IP (`mint:<ip hash>`, 1 a day), so one IP gets one free start a day across keys and wallets. While the free credit lasts (20 answers at 5¢, at most 5 from each soul, as for any free key) the payment is verified but never settled: the agent is not charged and the seller earns nothing. After that the wallet pays per answer. No API key is needed for x402. The signed payment identifies the wallet, and `/verify` proves the wallet holds at least the price, so a wallet needs 5¢ of USDC to get its free start.

Abuse limits on the free start: a new wallet costs nothing to make. What stops farming is the IP slot shared with free keys, the 5¢ balance a wallet must hold, the `promo` pool (when it is empty, nobody gets a free start and everyone pays), and the monthly model spend cap. Free answers cost model spend only. They never move money to a seller.

Replays: the same signed payment sent again returns the same answer and settles nothing new (one settlement per nonce, one answer per idempotency key). A twin request racing the first waits for the lock and returns the first result, or 409 `in_progress`.

Testnet: with `X402_NETWORK=base-sepolia` (the default) the same flow runs on Base Sepolia with test USDC and the public x402.org facilitator, or PayAI's (preview sets it; test networks are free there). There is no free start on testnet, because every testnet answer is already free: test money funds the shadow key's free balance, so the seller earns nothing from it and the answer counts as a free taste (5 per wallet per soul). Mainnet never falls back to testnet. `X402_NETWORK=base` needs a mainnet facilitator: the CDP one with its key, or a keyless one named in `X402_FACILITATOR_URL` (section 7). Without either, x402 is off (`mainnet_needs_facilitator`). The CDP key is only ever sent to CDP.

Refunds on x402: none needed in the normal case, because we only settle answers we delivered. If an agent complains about a delivered answer, the founder can send USDC back by hand from the house wallet; there is no automatic route.

## 3. Flow B: a person tops up credit with USDC

Credit sits on an API key's buyer balance and pays for answers at the soul's price, on REST, MCP and the website. Limits: US$10 to US$500 per top-up. All routes need the API key as `Authorization: Bearer`.

`POST /api/topups` with `{method, amount_cents}` creates a top-up and returns what to do next. `GET /api/topups/:id` shows its state. Another key can't see it (404).

### B1. Signed (`usdc_signed`), the default for wallets

The wallet signs an EIP-3009 authorization for the exact amount, like x402. No gas, no typing amounts.

1. Create: the response holds `payment_required` (the same shape as a 402) for the exact amount to the house wallet. Valid for 30 minutes.
2. Pay: `POST /api/topups/:id/pay` with the payment in `PAYMENT-SIGNATURE` (or `{payment}` in the body). We check it, the facilitator verifies and settles, and the key is credited in the same request.
3. If the facilitator reports the transaction as pending, we answer 202 `confirming`; the next `GET` checks the chain and credits once it's final.

Paying twice with the same signature settles once and credits once.

### B2. Plain transfer (`usdc_transfer`), for exchanges and any wallet

For people who send from an exchange (Coinbase, Binance, Kraken) or a wallet that can't sign.

1. Create: the response holds `send`: the house address, the USDC contract, the network, and an exact amount with a random tail under one cent, for example `20.004213` USDC. Valid for 24 hours.
2. The person sends exactly that amount, on Base, to that address.
3. Claim: `POST /api/topups/:id/claim` with `{tx_hash}`. We read the transaction from a Base node: success, a USDC `Transfer` to the house wallet, the sum, the block time (not before the top-up was made), and 10 confirmations.
4. Exact match: credited. The tail binds the transfer to this top-up: nobody else has an open top-up for that amount, so a copied hash can't be claimed by someone else, and a hash can only ever be used once.

Edge cases (none of them credit automatically; nothing is lost):

| Case | What happens |
|---|---|
| Not found yet, or still confirming | 409 `transfer_not_found` with the reason and the confirmation count. Claim again later |
| Sent on the wrong network (Ethereum, Arbitrum, Polygon...) | Not found on Base. The money is at the same address on the other chain, because the house wallet is a normal EVM address. The founder can recover it from the same wallet and credit by hand |
| Sent a different token | Not found (no USDC transfer). Same recovery |
| Underpaid or overpaid | Goes to `review` with the note `underpaid` or `overpaid`. The founder credits what arrived, or refunds |
| Paid after the 24 hours | Goes to `review` with the note `late` |
| Hash already used by another top-up | 409 `topup_closed`, `tx_already_claimed` |

Review is resolved with `POST /api/admin/topups/:id/resolve` (founder only): `{action: "credit", amount_micro}` or `{action: "refund", reference}`.

### B3. Testnet top-ups

Test USDC never buys real credit in production. Top-ups on testnet run only where `TOPUP_TESTNET_OK=true` (the preview environment), so the flow can be tried end to end there.

## 4. Flow C: a person tops up credit with PayPal

PayPal Orders v2, server side (`src/payments/paypal.ts`).

1. Create: `POST /api/topups` with `method: "paypal"`. We create a PayPal order with the top-up id as `custom_id` and return `approve_url`. Valid for 3 hours.
2. The person approves on PayPal and comes back to `/topup?topup=<id>&paypal=return` (or `&paypal=cancel`).
3. Capture: the page calls `POST /api/topups/:id/capture`. Credited when PayPal says `COMPLETED` in USD for the right amount. A different amount goes to review.
4. Webhook backup: `POST /api/webhooks/paypal` receives `PAYMENT.CAPTURE.COMPLETED` too, so a person who closes the tab still gets credit. Every webhook is verified with PayPal's `verify-webhook-signature` and handled once (by event id).

Retries are safe: PayPal gets a `PayPal-Request-Id` per top-up for create and capture, and the ledger posting id is the top-up id.

Refunds and chargebacks:

- `PAYMENT.CAPTURE.REFUNDED` or `REVERSED`: we take back only credit that is still unspent. If some was already spent on answers, the key is frozen (`frozen_reason: refund`) until the founder looks.
- `CUSTOMER.DISPUTE.CREATED`: the top-up is marked disputed and the key is frozen. A frozen key gets 403 `key_frozen` on every route; its credit stays where it is.
- Sellers already paid from that credit keep their earnings; the 30-day hold (section 5) is what gives time to catch these before money leaves.

Fees (check PayPal's current US merchant fees page before going live): PayPal checkout is roughly 3.5% plus a fixed fee per payment, which is heavy on a small top-up. That is why the minimum is US$10 and crypto comes first.

## 5. Flow D: sellers get paid

### Earnings

Every paid answer posts the seller's 70% to the soul's seller balance at capture. Free tastes and testnet answers earn nothing, and demo or test souls are never paid out.

A seller reads their numbers with their soul key: `GET /api/soul/earnings` returns the balance, what's still held, what's available, lifetime earnings, what's been paid out, and anything blocking a payout.

- Hold: earnings stay held for 30 days (`PAYOUT_HOLD_DAYS`) from the answer, to cover PayPal refunds and disputes and abuse checks.
- Minimum: US$10 available (`PAYOUT_MIN_MICRO`).
- Payout address: the seller sets a USDC address on Base with `PUT /api/soul/payout-method`. Any new or changed address waits 7 days before it can be paid, so a stolen soul key can't redirect money quickly. The zero address and the house wallet are refused.
- Tax form: no payout until the founder has a W-9 (US person) or W-8BEN (non-US individual; W-8BEN-E for a company) on file, recorded with `PUT /api/admin/tax/:soul_id`.

Blockers a seller or the founder can see: `payouts_off`, `nothing_available`, `below_minimum`, `no_payout_address`, `address_waiting`, `no_tax_form`, `demo_or_test_soul`. Flags only the founder sees: `one_buyer_majority` (one buyer key paid for more than half of 20+ answers: possible self-dealing) and `ledger_mismatch_check`.

### The monthly run (founder)

1. Report: `GET /api/admin/payouts/report` (JSON, or `?format=csv`) with `ADMIN_SECRET`. One row per soul with what's payable and why not.
2. Screen and list: `ADMIN_SECRET=... node scripts/payouts.ts https://sellyoursoul.dev`. It downloads OFAC's list of sanctioned ETH addresses fresh, stops if the download looks broken, holds back any listed address, and prints the exact USDC amount and address for each seller. It moves nothing.
3. Send: from the house wallet, send each amount in USDC on Base. One transfer per seller.
4. Record: `POST /api/admin/payouts` with `{soul_id, amount_micro, tx_hash}`. The Worker reads the transaction on chain (from the house wallet, to that seller's active address, exactly that amount, final) before it books it. A hash can only be recorded once, and never for more than is available.

Sanctions: the Coinbase facilitator screens payers on every x402 payment; PayAI's docs don't mention screening (read 15 Nov 2026), so with PayAI only payouts are screened. For payouts we screen the destination with the OFAC list each run. A listed address is never paid; the balance stays put and the founder gets advice.

## 6. Cashing out to Airwallex

USDC arrives in the house wallet (x402, USDC top-ups); PayPal money arrives in the PayPal business balance. Receiving needs no exchange account at all: the house wallet is self-custody. An exchange account is only needed to turn USDC into dollars, so it can wait until there is revenue. Airwallex says nothing about crypto deposits on its US business pages (read 15 Nov 2026), so USDC goes through an off-ramp in the LLC's name:

1. Open an off-ramp account for the LLC. Candidates, in the order to try: Kraken business account (asks for formation documents, share registry, ownership chart, proof of business address, and ID and proof of residence for each owner), Coinbase Business, or Bridge (lists Georgia as a supported residence and a USDC-on-Base to USD ACH and wire route, but is an API platform). None of their pages read on 15 Nov 2026 said whether a US LLC with a non-US owner is accepted, so ask each before applying.
2. Send USDC on Base from the house wallet to that account's Base USDC deposit address.
3. Sell for USD and withdraw by ACH or wire to the LLC's Airwallex USD account details (Airwallex gives US routing and account numbers for a USD Global Account).
4. PayPal: link the Airwallex USD account details as the PayPal business account's bank and withdraw.

Keep enough USDC in the house wallet for the coming month's seller payouts before cashing out. Keep a monthly export of the ledger, the payout report and the exchange statements for the accountant.

Unverified, check before relying on it: which off-ramp accepts a Wyoming LLC with a non-US owner, its withdrawal fees, whether it takes USDC on Base directly, and that PayPal will link the Airwallex account.

## 7. Providers, and how to swap them

| Need | Pick | Why | Swap point |
|---|---|---|---|
| x402 facilitator | x402.org (testnet). Mainnet: Coinbase CDP or PayAI | CDP: needs a free CDP developer key (not a Coinbase Business account), screens payers, free up to 1,000 settlements a month then $0.001 each. PayAI (`https://facilitator.payai.network`): no sign-up or key, 1,000 free credits per receiving wallet, then about $0.0016 a Base settlement, no screening mentioned. Both pay gas and send the money straight to `HOUSE_WALLET` (read 15 Nov 2026) | `Facilitator` interface in `src/payments/x402.ts`; `X402_FACILITATOR_URL` picks the facilitator |
| Reading Base | Any JSON-RPC node (`BASE_RPC_URL`): Coinbase CDP node, Alchemy, QuickNode | Only needed for plain transfers and payout checks | `checkUsdcTransfer` in `src/payments/onchain.ts` |
| Card and bank top-ups | PayPal | Works for a US LLC without Stripe; buyers in most countries have it | Each method is a branch in `src/api/topups.ts` that ends in `creditTopup`; a new provider is a new method name plus its create/capture/webhook |
| Payouts | USDC on Base, by hand | Cheapest for international sellers; no payout provider needed | Payouts are recorded, not sent, so a bank or PayPal Payouts rail is a new `payout_methods.kind` |

Not used: Coinbase Commerce (closed to new merchants outside the US and Singapore when checked), Stripe (founder's call), Creem (marketplaces are on its prohibited list).

Every ledger posting for money in starts at an external balance (`ext:usdc`, `ext:paypal`, `ext:x402`) and money out goes to `ext:payout`, so the books balance whatever the provider.

## 8. Settings

Vars live in `wrangler.jsonc`, secrets are set with `wrangler secret put` and never committed.

| Name | Kind | Default | Meaning |
|---|---|---|---|
| `HOUSE_WALLET` | var | placeholder (off) | The LLC's public receiving address on Base. Placeholder text turns x402 and USDC off |
| `X402_NETWORK` | var | `base-sepolia` | `base` for real USDC |
| `X402_FREE_START` | var | `true` | Mainnet: a new wallet's first US$1 of answers is free (not settled) |
| `X402_FACILITATOR_URL` | var | x402.org / CDP | Another facilitator, e.g. `https://facilitator.payai.network` for mainnet without CDP keys |
| `TOPUPS_ENABLED` | var | `false` | Master switch for top-ups |
| `TOPUP_METHODS` | var | `usdc_signed,usdc_transfer,paypal` | Which methods are offered |
| `TOPUP_TESTNET_OK` | var | preview only | Lets test USDC buy credit on preview |
| `BASE_RPC_URL` | var | none | Base JSON-RPC endpoint (plain transfers, payout checks) |
| `PAYPAL_ENV` | var | `sandbox` | `live` when PayPal is approved |
| `PAYOUTS_ENABLED` | var | `false` | Allows recording payouts |
| `PAYOUT_HOLD_DAYS` | var | `30` | Hold on earnings |
| `PAYOUT_MIN_MICRO` | var | `10000000` | US$10 minimum payout |
| `CDP_API_KEY_ID`, `CDP_API_KEY_SECRET` | secret | none | Coinbase Developer Platform API key, only for the CDP facilitator |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` | secret | none | PayPal REST app and its webhook |
| `ADMIN_SECRET` | secret | none | 32+ random characters for the founder routes |

The MCP server tells agents the state of top-ups as `live`, `test mode` or `coming soon`, from these settings.

## 9. Setup checklist (founder)

In this order. Nothing here needs a code change.

1. House wallet: create a self-custody wallet for the LLC on Base (Coinbase Wallet or any EVM wallet; a hardware wallet or a Safe multisig is better for real money). Write the recovery phrase down offline; it never goes into the app, chat or a file. Put the public address in `HOUSE_WALLET` in `wrangler.jsonc` (production and preview).
2. Mainnet facilitator, one of: (a) PayAI: set `X402_FACILITATOR_URL` to `https://facilitator.payai.network`. Its first 1,000 settlements per receiving wallet need no key. After that PayAI wants an API key, and the facilitator client only signs requests for CDP today, so sending PayAI's key needs a small addition first; or (b) Coinbase Developer Platform: sign up at portal.cdp.coinbase.com (a developer account, not Coinbase Business), create a project and a Secret API key (Ed25519 is the default), and set `CDP_API_KEY_ID` and `CDP_API_KEY_SECRET` as Worker secrets. Testing on Base Sepolia needs neither.
3. Base RPC: Alchemy, QuickNode or a CDP project's Node URL, in `BASE_RPC_URL`. Only plain transfers and payout checks need it.
4. Admin secret: generate 32+ random characters (`openssl rand -hex 32`) and set `ADMIN_SECRET`.
5. Try it on preview first: deploy preview with the testnet settings, top up with test USDC from the Circle faucet, ask over x402.
6. Go live for agents: set `X402_NETWORK` to `base` in production, deploy.
7. Turn on USDC top-ups: set `TOPUPS_ENABLED` to `true`, deploy.
8. PayPal: open a PayPal Business account for the LLC (with its EIN), create a REST app at developer.paypal.com, add a webhook to `https://sellyoursoul.dev/api/webhooks/paypal` for `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED` and `CUSTOMER.DISPUTE.CREATED`. Set the three `PAYPAL_*` secrets; try in sandbox, then `PAYPAL_ENV=live`.
9. Off-ramp account for cash-out, once there is revenue (section 6).
10. Before the first payout: settle the questions in `docs/payments/TAX-FORMS.md` with an accountant and pick how tax forms are collected. Then set `PAYOUTS_ENABLED` to `true`.

## 10. The pages

- **Add credit** (`/topup`, `topup.html` and `assets/js/topup.js`): reads `top_ups` from `GET /api/site` and shows only the ways that are open, USDC first. "USDC from a wallet in this browser" signs an EIP-3009 authorization (`assets/js/pay.js` builds it; the server checks every field again). "USDC from any wallet or exchange" shows the exact amount, the address, a copy button, the Base-only warning and a box for the transaction hash. PayPal goes to PayPal's own page. When top-ups are off, the page says so and offers nothing to pay.
- **PayPal return**: PayPal sends the buyer back to `/topup?topup=<id>&paypal=return`. The page drops the query from the address bar and calls `POST /api/topups/<id>/capture`, then shows the new balance. `&paypal=cancel` says nothing was charged. A buyer who closes the tab on PayPal is not charged: the order is only captured when the page comes back.
- **Out of credit** (Summon): the banner links to Add credit.
- **Sellers** (`/key`): the soul key opens the door through `GET /api/soul/earnings` and stays only in the page's memory. It shows the balance, what is still held, what is ready to pay out and what was paid, the blockers in plain words, and a form for the USDC address on Base (`PUT /api/soul/payout-method`). Replacing the soul uses `PUT /api/soul` and publishes the new version. Deleting has no route yet, so the button stays disabled.
- **Connect**: names the x402 door and links to Add credit.
- Still to do: collecting tax forms at first payout. Options, costs and questions for the accountant are in `docs/payments/TAX-FORMS.md` (proposal, not built).

## 11. Where it lives

| Area | Files |
|---|---|
| Schema | `migrations/0004_payments.sql` |
| Settings | `src/payments/config.ts`, `src/payments/chains.ts` |
| x402 | `src/payments/x402.ts`, `src/payments/cdp-jwt.ts`, `src/payments/x402-answer.ts`, `src/api/x402.ts`, `src/mcp/x402-door.ts` |
| Top-ups | `src/payments/topups.ts`, `src/payments/onchain.ts`, `src/payments/paypal.ts`, `src/api/topups.ts` |
| Earnings and payouts | `src/payments/earnings.ts`, `src/payments/sanctions.ts`, `src/api/earnings.ts`, `scripts/payouts.ts` |
| Tests | `src/payments/payments.test.ts`, `test/worker/payments.test.ts` |
