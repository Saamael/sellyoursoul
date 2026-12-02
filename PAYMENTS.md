# Payments

How money moves on Sell Your Soul: who pays, how, where it lands, how sellers get paid, and what happens when something goes wrong. Written 14 Nov 2026 against the code on this branch; the card rail was rewritten on 18 Nov 2026, when Stripe came back in and PayPal went out. It replaces `docs/payments/CREEM-PLAN.md` (Creem was dropped).

The company: a Wyoming LLC, founder in Georgia, bank account at Airwallex. Every price is in US dollars, every amount in the ledger is an integer in micro-USD (1 USDC base unit = 1 micro-USD, so the chain's numbers and ours are the same numbers).

## 1. The short version

| Who | How they pay | Where it lands | Status in code |
|---|---|---|---|
| Agents with a wallet | x402: one USDC payment on Base per answer, no account, no API key | The LLC's house wallet on Base | Built. **Live on Base mainnet since 1 Dec 2026**, through the PayAI facilitator. The code defaults to testnet until a real house wallet is set |
| People (and agents with a key) | Credit top-up: USDC signed in the wallet, or a plain USDC transfer | The house wallet | Built. Switched off in production (`TOPUP_METHODS` is `stripe` only) |
| People without crypto | Credit top-up with a card, on Stripe's own Checkout page | The LLC's Stripe balance, then its bank account | Built and tested against a fake Stripe. **Switched on in production** |
| Sellers | Monthly USDC on Base to their own address, after a 30-day hold | Their wallet | Earnings, report and payout record built. Sending is by hand, off until `PAYOUTS_ENABLED=true` |
| Sellers in the US | Monthly to their bank account through Stripe Connect, after the same hold | Their bank | Built, and run against Stripe test mode on 19 Nov 2026 (a seller onboarded on Stripe's form, a dry run, a refused transfer, a sent transfer, a second run that sent nothing). Off until `stripe_connect` is in `PAYOUT_METHODS` |

Price: each soul has a price (5¢ by default, 2¢ to 20¢). The seller gets 70%, the house 30%. An answer the soul can't give from its notes (off topic, not covered, refused) costs nothing, on every rail.

Nothing here moves money on its own. No web route can send USDC out; payouts are signed by the founder in the house wallet.

## 2. Flow A: an agent pays per answer (x402)

x402 is Coinbase's open protocol for "HTTP 402 Payment Required": the server says what it wants, the agent's wallet signs a USDC authorization (EIP-3009 `transferWithAuthorization`), and a facilitator moves the money on chain. The agent needs USDC on Base and nothing else: no gas, no sign-up.

Two doors, same logic (`src/payments/x402-answer.ts`):

- REST: `POST /api/x402/ask` with `{soul_id, question, context?}`. Payment in the `PAYMENT-SIGNATURE` header, receipt in `PAYMENT-RESPONSE`.
- MCP: `https://sellyoursoul.dev/x402/mcp`, one tool, `kotsu`, with the actions `search`, `ask` and `check_setup`, no API key. Payment in `_meta["x402/payment"]` on the `tools/call`, receipt in `_meta["x402/payment-response"]` on the result. A call without payment returns the `PaymentRequired` object as a tool error, so x402-aware MCP clients pay and retry.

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
| Underpaid or overpaid | 409 `transfer_not_found`, `amount_mismatch`; nothing is written and the hash stays free. Only the exact amount says whose transfer it is: if a mismatch could be claimed, a stranger watching the house wallet could put another buyer's transfer on their own top-up and block that buyer's claim. The buyer writes to support with the hash; the founder checks it onchain, then credits by hand or refunds |
| Paid after the 24 hours | The exact amount, landing within 24 hours after the top-up closed (`LATE_GRACE_MS`) while no newer top-up was given the same amount, goes to `review` with the note `late`. Later, or when the amount was handed out again (an expired top-up's tail is free to reuse), 409 `transfer_not_found`, `too_late`, and nothing is written |
| Hash already used by another top-up | 409 `topup_closed`, `tx_already_claimed` |

Review is resolved with `POST /api/admin/topups/:id/resolve` (founder only): `{action: "credit", amount_micro}` or `{action: "refund", reference}`.

### B3. Testnet top-ups

Test USDC never buys real credit in production. Top-ups on testnet run only where `TOPUP_TESTNET_OK=true` (the preview environment), so the flow can be tried end to end there.

## 4. Flow C: a person tops up credit with a card (Stripe)

Stripe Checkout, the hosted page, over plain `fetch` with no SDK (`src/payments/stripe.ts`). Calls are pinned to API version `2026-10-28.endive`, the one the docs showed on 18 Nov 2026. The buyer types the card on Stripe's page. No card number, expiry or CVC ever reaches this server or its pages, and no Stripe script loads on the site.

What a card buys: one of three fixed packs, `CARD_PACKS_CENTS` in `src/payments/config.ts`. US$10 is 200 answers, US$20 is 400, US$50 is 1,000, at the default 5¢ price. Any other amount is refused before Stripe is called (`invalid_input`, with `packs_cents`). Cards only (Apple Pay and Google Pay are cards to Stripe), so there is no payment that confirms days later.

1. Create: `POST /api/topups` with `method: "stripe"` and `amount_cents` of a pack. We open one Checkout Session: `mode=payment`, `allowed_payment_method_types[0]=card`, one line with the pack's price in USD, and the top-up id as `client_reference_id`, in the session's metadata and in the payment's metadata. The reply has `checkout_url`. The session and the top-up both last 1 hour.
2. The page sends the browser to `checkout_url`, and only if it is on `https://checkout.stripe.com` (`assets/js/pay.js`, `stripeUrl`).
3. Webhook: Stripe sends `checkout.session.completed` to `POST /api/webhooks/stripe`. We credit the key when the session is the one this top-up opened, in the same mode as our key, `payment_status` is `paid`, the currency is USD and `amount_total` is the pack's price. The credit is the top-up's own amount, set from the pack table when it was created, never a number from the webhook. Another amount or currency goes to review and credits nothing.
4. Return: Stripe sends the buyer back to `/topup?topup=<id>&card=return` (or `&card=cancel`). The page calls `POST /api/topups/:id/confirm`, which reads the session from Stripe (not from the browser) and runs the same credit step. So the buyer sees the credit at once even when the webhook is late, and a buyer who closes the tab is still credited by the webhook.

Credited exactly once: the ledger posting id is `topup:<top-up id>`, so the webhook, a resend of it, a second event for the same session and the return can arrive in any order and any number of times; one of them credits and the rest change nothing. Stripe gets `Idempotency-Key: create-<top-up id>` on create.

The webhook signature (Stripe's manual check, `verifySignature`): the `Stripe-Signature` header holds `t=<seconds>` and one or more `v1=<hex>`. We compute HMAC-SHA256 of `<t>.<raw body>` with the endpoint's signing secret, compare in constant time, and accept if any `v1` matches and `t` is within 5 minutes. `v0` and the unsigned `secret`, `destination` and `payload` entries are ignored. The JSON is parsed only after the signature checks out. An unverified webhook gets 401 and changes nothing. An event in the other mode than our key (test or live) is acknowledged and ignored. Each event id is handled once (`payment_events`); a refund and a closed dispute are also handled once per refund or dispute id, because Stripe can describe the same thing in two events. If our own write fails we answer 500, so Stripe sends the event again (for up to 3 days in live mode).

Refunds and disputes:

| Event | What we do |
|---|---|
| `refund.created` or `refund.updated` with status `succeeded` | Take back only credit that is still unspent, up to the refund. If some was already spent, the key is frozen (`frozen_reason: refund`) until the founder looks |
| `refund.failed` | Logged (`topup.refund_failed`). Nothing moves by itself: the founder decides |
| `charge.dispute.created` (a chargeback or an inquiry) | The top-up is marked `disputed` and the key is frozen (`frozen_reason: dispute`). A frozen key gets 403 `key_frozen` on every route; its credit stays where it is |
| `charge.dispute.closed`, status `won` or `warning_closed` | The top-up is `paid` again and the freeze is lifted, unless the key is frozen for another reason or has another open dispute |
| `charge.dispute.closed`, status `lost` | The unspent credit is taken back, as for a refund. The key stays frozen |
| `checkout.session.expired` | An unpaid top-up is closed |

- Top-ups are sold as final (the Refunds page). A refund only happens when the founder makes one in Stripe, or when a bank forces one through a dispute.
- Sellers already paid from that credit keep their earnings; the 30-day hold (section 5) is what gives time to catch these before money leaves.
- A key frozen by a lost dispute has no route that lifts it yet: `unfreeze_key` in the founder's watch actions only lifts a freeze made there. Until that exists it is a one-row change by hand.

Test and live: the key's own prefix says which (`sk_test_` or `rk_test_` is test, `sk_live_` or `rk_live_` is live); there is no separate mode setting to get wrong. A test key works only where `TOPUP_TESTNET_OK=true` (preview and local), so test money never buys real credit in production. Without `STRIPE_WEBHOOK_SECRET` the method is off, because refunds and disputes would go unseen.

Fees (check Stripe's pricing page before going live; not read on 18 Nov 2026): a US card is roughly 2.9% plus 30¢, which is heavy on a small payment. That is why the smallest pack is US$10. Stripe keeps its fee when a payment is refunded, and a dispute costs a fee that is not returned even when it is won.

Seen on Stripe's page in the 18 Nov 2026 test, worth knowing before going live:

- Stripe offers the buyer their local currency next to US dollars (Adaptive Pricing, an account setting). A buyer who pays in local currency still gives us a session in USD for the pack's price (`presentment_details` holds the local amount), so the credit is the same. What that conversion costs, and who pays it, was not checked.
- The page is headed with the Stripe account's business name, not "Sell Your Soul". The name and logo are set in the Stripe account's branding.
- Webhook payloads come in the account's default API version (`2025-05-28.basil` on 18 Nov 2026), not the version our own calls are pinned to. The handler reads only fields that are the same in both. Give the production endpoint a fixed `api_version` when it is registered.
- Stripe sends both `refund.created` and `refund.updated` for one card refund; it is counted once.

Not built: a card top-up started by an agent over MCP, saved cards, receipts of our own (Stripe emails its receipt if that is switched on in the account), and anything for Stripe Connect. Sellers are still paid in USDC (section 5).

The PayPal adapter (`src/payments/paypal.ts`, with its routes and tests) is still in the repo. It is not offered and not planned (founder's decision, 17 Nov 2026).

## 5. Flow D: sellers get paid

### Earnings

Every paid answer posts the seller's 70% to the soul's seller balance at capture. Free tastes and testnet answers earn nothing, and demo or test souls are never paid out.

A seller reads their numbers with their soul key: `GET /api/soul/earnings` returns the balance, what's still held, what's available, lifetime earnings, what's been paid out, and anything blocking a payout.

- Hold: earnings stay held for 30 days (`PAYOUT_HOLD_DAYS`) from the answer, to cover card refunds and disputes and abuse checks.
- Minimum: US$10 available (`PAYOUT_MIN_MICRO`).
- Payout address: the seller sets a USDC address on Base with `PUT /api/soul/payout-method`. Any new or changed address waits 7 days before it can be paid, so a stolen soul key can't redirect money quickly. The zero address and the house wallet are refused.
- Tax form: no payout until the founder has a W-9 (US person) or W-8BEN (non-US individual; W-8BEN-E for a company) on file, recorded with `PUT /api/admin/tax/:soul_id`.

Blockers a seller or the founder can see: `payouts_off`, `nothing_available`, `below_minimum`, `no_payout_address`, `address_waiting`, `no_tax_form`, `demo_or_test_soul`. Flags only the founder sees: `one_buyer_majority` (one buyer key paid for more than half of 20+ answers: possible self-dealing) and `ledger_mismatch_check`.

### Bank payouts through Stripe Connect (US sellers)

A second way to be paid, beside USDC. The founder's choices (18 Nov 2026): US sellers first, the seller pays Stripe's fee, and the founder approves a monthly run. A soul has one payout method at a time.

Switched on in production on 19 Nov 2026: `PAYOUTS_ENABLED=true` and `PAYOUT_METHODS=usdc_base,stripe_connect`. From that day the Terms, Sellers, Privacy and Refunds pages say payouts are open for sellers in the United States and not yet elsewhere; they state the fee (US$2.25 plus 0.25%) and the minimum (US$10), so change those pages when the settings change. USDC payouts are still not operable: the house wallet is a placeholder and no tax-form flow is built. A soul made by an agent over MCP has no key file, so it cannot open its page and cannot be paid yet. The live `STRIPE_SECRET_KEY` must be allowed to create connected accounts, account links and transfers; a key restricted to Checkout only makes the seller's button answer "We couldn't reach Stripe".

How it works (`src/api/payouts-stripe.ts`, `StripeConnect` in `src/payments/stripe.ts`):

1. The seller presses the Stripe button on their soul page. `POST /api/soul/payout-method/stripe` (soul key) creates one Stripe connected account for the soul: Express dashboard, country US, only the ability to receive transfers. It returns a one-time link to Stripe's hosted onboarding form, which the page opens in a new tab, and only on `https://connect.stripe.com`.
2. Stripe's form asks who the seller is and where their bank is. None of that passes through our server. We keep the account id, the country, whether it was made with a live key, and whether Stripe says it can be paid (`stripe_accounts`). The seller never sees the account id.
3. "Ready" means Stripe reports `capabilities.transfers = active` and `payouts_enabled = true`. We ask Stripe when the seller looks at their earnings (at most once a minute while not ready) and again in the run, right before money moves. No webhook is used for this.
4. Choosing bank payouts starts the same 7-day wait as a new USDC address. Saving a USDC address switches the soul back, with the wait again.
5. No separate tax form is asked for (`no_tax_form` does not apply): Stripe holds a US seller's identity and tax number. For Stripe to file 1099s, the tax-form feature must be switched on in the account's Connect settings. That was not checked.

The monthly run: `POST /api/admin/payouts/stripe-run` with `ADMIN_SECRET`.

- `{}` or `{"dry_run": true}` lists what would go out and moves nothing. `{"dry_run": false}` sends. `soul_id` limits it to one soul. One call pays at most 20 souls; run it again for the rest.
- A soul is paid when the usual rule says it is payable (hold, minimum, 7-day wait, no hold from the watch) and Stripe says the account is ready.
- For each soul: one Stripe Transfer from our balance to the seller's, then one ledger posting `payout:stripe:<soul>:<period>`: `seller:<soul>` −(transfer + fee), `ext:payout` +transfer, `house` +fee. Stripe then pays the seller's bank on its own schedule.
- One bank payout per soul per month (a unique index holds this), because Stripe bills each paid account once a month.
- Safe to run again. A soul paid this month is skipped. A transfer that was made but not booked (the run died in between) is found by its `transfer_group` (`payout_<soul>_<period>`) and booked, not sent again; Stripe also gets `Idempotency-Key: transfer-<group>-<attempt>`. Stripe replays its first answer for a key it has seen, a refusal included (seen in test mode on 19 Nov 2026: a transfer refused for a short balance stayed "refused" after the balance was topped up). So a plain refusal (a 4xx) is recorded in `payment_events` and the next run uses the next attempt number; a timeout or a 5xx keeps the same key, because the transfer may exist.
- A transfer fails when our available Stripe balance is too small (`balance_insufficient`). The run stops there, books nothing for that soul, and says so. Stripe's automatic payouts to our own bank can empty the balance, so set the platform's payout schedule with the run in mind.

The fee: `PAYOUT_STRIPE_FEE_FIXED_MICRO` (default US$2.25) plus `PAYOUT_STRIPE_FEE_BPS` (default 0.25%) of the payout, taken from the seller and booked to `house`, which is what pays Stripe's bill. A US$10 payout arrives as US$7.72. The transfer is whole cents; the part of a cent that does not fit stays in the seller's balance. A payout the fee would eat is not made. The defaults are Stripe's Connect prices as reported on 18 Nov 2026 (US$2 per paid account per month, 0.25% + US$0.25 per payout); they were read through a summary, so check them on Stripe's Connect pricing page.

Limits and what is not built:

- Only card money is in Stripe. Earnings from wallet (x402) payments sit in the house wallet as USDC, so a bank payout of them needs the Stripe balance topped up first.
- A refund or dispute after a payout is our loss unless the transfer is reversed. Reversing is not built; the 30-day hold is the protection.
- A failed bank payout on the seller's side (a closed account) is shown to them in Stripe's Express dashboard. We do not hear of it: there is no webhook for sellers' accounts.
- Sellers outside the US cannot choose this. Connect reaches the UK, EEA, Canada and Switzerland from a US platform, but their W-8BEN form would still be ours to collect.
- A test key never pays a real seller balance: with a test key the method is off unless `TOPUP_TESTNET_OK=true`.
- Connect was switched on in the Stripe account on 19 Nov 2026 (dashboard, by the founder): the platform sells to buyers itself and sends payouts, split between sellers, with Stripe-hosted onboarding and the Express dashboard. That was done in the dashboard's flow; whether live mode needs a further review by Stripe was not checked.
- Locally: the preview entry `site-bank` adds `.dev.vars.bank` (git-ignored) with `PAYOUTS_ENABLED=true`, `PAYOUT_METHODS=usdc_base,stripe_connect` and a small fee. Stripe's test payment method `pm_card_bypassPending` puts test money straight into the available balance, which a transfer needs.

### The monthly run (founder)

1. Report: `GET /api/admin/payouts/report` (JSON, or `?format=csv`) with `ADMIN_SECRET`. One row per soul with what's payable and why not.
2. Screen and list: `ADMIN_SECRET=... node scripts/payouts.ts https://sellyoursoul.dev`. It downloads OFAC's list of sanctioned ETH addresses fresh, stops if the download looks broken, holds back any listed address, and prints the exact USDC amount and address for each seller. It moves nothing.
3. Send: from the house wallet, send each amount in USDC on Base. One transfer per seller.
4. Record: `POST /api/admin/payouts` with `{soul_id, amount_micro, tx_hash}`. The Worker reads the transaction on chain (from the house wallet, to that seller's active address, exactly that amount, final) before it books it. A hash can only be recorded once, and never for more than is available.

Sanctions: the Coinbase facilitator screens payers on every x402 payment; PayAI's docs don't mention screening (read 15 Nov 2026), so with PayAI only payouts are screened. For payouts we screen the destination with the OFAC list each run. A listed address is never paid; the balance stays put and the founder gets advice.

## 6. Cashing out to Airwallex

USDC arrives in the house wallet (x402, USDC top-ups); card money arrives in the LLC's Stripe balance, and Stripe pays it out to the bank account linked in the Stripe account. Receiving needs no exchange account at all: the house wallet is self-custody. An exchange account is only needed to turn USDC into dollars, so it can wait until there is revenue. Airwallex says nothing about crypto deposits on its US business pages (read 15 Nov 2026), so USDC goes through an off-ramp in the LLC's name:

1. Open an off-ramp account for the LLC. Candidates, in the order to try: Kraken business account (asks for formation documents, share registry, ownership chart, proof of business address, and ID and proof of residence for each owner), Coinbase Business, or Bridge (lists Georgia as a supported residence and a USDC-on-Base to USD ACH and wire route, but is an API platform). None of their pages read on 15 Nov 2026 said whether a US LLC with a non-US owner is accepted, so ask each before applying.
2. Send USDC on Base from the house wallet to that account's Base USDC deposit address.
3. Sell for USD and withdraw by ACH or wire to the LLC's Airwallex USD account details (Airwallex gives US routing and account numbers for a USD Global Account).
4. Cards: Stripe pays out by itself to the bank account linked in the Stripe account. Use the Airwallex USD account details there.

Keep enough USDC in the house wallet for the coming month's seller payouts before cashing out. Keep a monthly export of the ledger, the payout report and the exchange statements for the accountant.

Unverified, check before relying on it: which off-ramp accepts a Wyoming LLC with a non-US owner, its withdrawal fees, whether it takes USDC on Base directly, and that the Stripe account pays out to the Airwallex account.

## 7. Providers, and how to swap them

| Need | Pick | Why | Swap point |
|---|---|---|---|
| x402 facilitator | x402.org (testnet). Mainnet: Coinbase CDP or PayAI | CDP: needs a free CDP developer key (not a Coinbase Business account), screens payers, free up to 1,000 settlements a month then $0.001 each. PayAI (`https://facilitator.payai.network`): no sign-up or key, 1,000 free credits per receiving wallet, then about $0.0016 a Base settlement, no screening mentioned. Both pay gas and send the money straight to `HOUSE_WALLET` (read 15 Nov 2026) | `Facilitator` interface in `src/payments/x402.ts`; `X402_FACILITATOR_URL` picks the facilitator |
| Reading Base | Any JSON-RPC node (`BASE_RPC_URL`): Coinbase CDP node, Alchemy, QuickNode | Only needed for plain transfers and payout checks | `checkUsdcTransfer` in `src/payments/onchain.ts` |
| Card top-ups | Stripe Checkout (hosted page) | The founder's existing Stripe account; the card never touches our server | Each method is a branch in `src/api/topups.ts` that ends in `creditTopup`; a new provider is a new method name plus its create, return and webhook |
| Payouts | USDC on Base, by hand | Cheapest for international sellers; no payout provider needed | Payouts are recorded, not sent, so a bank rail is a new `payout_methods.kind` |

Not used: Coinbase Commerce (closed to new merchants outside the US and Singapore when checked), PayPal (founder's call, 17 Nov 2026), Creem (marketplaces are on its prohibited list).

Every ledger posting for money in starts at an external balance (`ext:usdc`, `ext:stripe`, `ext:x402`) and money out goes to `ext:payout`, so the books balance whatever the provider.

## 8. Settings

Vars live in `wrangler.jsonc`, secrets are set with `wrangler secret put` and never committed.

| Name | Kind | Default | Meaning |
|---|---|---|---|
| `HOUSE_WALLET` | var | placeholder (off) | The LLC's public receiving address on Base. Placeholder text turns x402 and USDC off |
| `X402_NETWORK` | var | `base-sepolia` | `base` for real USDC |
| `X402_FREE_START` | var | `true` | Mainnet: a new wallet's first US$1 of answers is free (not settled) |
| `X402_FACILITATOR_URL` | var | x402.org / CDP | Another facilitator, e.g. `https://facilitator.payai.network` for mainnet without CDP keys |
| `TOPUPS_ENABLED` | var | `false` | Master switch for top-ups |
| `TOPUP_METHODS` | var | `usdc_signed,usdc_transfer` | Which methods are offered. Add `stripe` for cards |
| `TOPUP_TESTNET_OK` | var | preview only | Lets test USDC, and a Stripe test key, buy credit on preview |
| `BASE_RPC_URL` | var | none | Base JSON-RPC endpoint (plain transfers, payout checks) |
| `PAYOUTS_ENABLED` | var | `false` | Allows recording payouts |
| `PAYOUT_HOLD_DAYS` | var | `30` | Hold on earnings |
| `PAYOUT_MIN_MICRO` | var | `10000000` | US$10 minimum payout |
| `PAYOUT_METHODS` | var | `usdc_base` | Add `stripe_connect` to let US sellers choose a bank payout. Needs `STRIPE_SECRET_KEY` |
| `PAYOUT_STRIPE_FEE_FIXED_MICRO`, `PAYOUT_STRIPE_FEE_BPS` | var | `2250000`, `25` | What a bank payout costs the seller: US$2.25 plus 0.25% |
| `CDP_API_KEY_ID`, `CDP_API_KEY_SECRET` | secret | none | Coinbase Developer Platform API key, only for the CDP facilitator |
| `STRIPE_SECRET_KEY` | secret | none | Stripe secret or restricted key. Its prefix says test or live |
| `STRIPE_WEBHOOK_SECRET` | secret | none | The signing secret (`whsec_`) of the webhook endpoint. Without it cards are off |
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
8. Cards (Stripe), all from a terminal with the Stripe CLI; the only Stripe page is the one `stripe login` opens for approval.
   - Locally: the preview entry `site-cards` (`.claude/launch.json`) runs the Worker on port 8793 with `.dev.vars`, then `.dev.vars.cards` (test key, `TOPUPS_ENABLED=true`, `TOPUP_METHODS=stripe`, `TOPUP_TESTNET_OK=true`, `SITE_URL=http://127.0.0.1:8793`), then `.dev.vars.cards.hook` (the signing secret). Both files are git-ignored. Forward events with `stripe listen --events checkout.session.completed,checkout.session.expired,refund.created,refund.updated,refund.failed,charge.dispute.created,charge.dispute.closed --forward-to http://127.0.0.1:8793/api/webhooks/stripe`; `stripe listen` needs `--events` and prints the signing secret. The listener and the key must be in the same account and mode: a listener signed in to one sandbox never sees payments made with another account's test key (set `STRIPE_API_KEY` to the same test key for the CLI to be sure). Pay with Stripe's test card 4242 4242 4242 4242; card 4000 0000 0000 0259 pays and opens a dispute at once, and updating that dispute's evidence to `losing_evidence` or `winning_evidence` closes it. Run this way against real Stripe test mode on 18 Nov 2026: payment, return, signed webhook, resent webhook, partial refund, and a dispute opened and lost.
   - Production: apply migration `0012_stripe.sql` to the remote database first. Register the endpoint `https://sellyoursoul.dev/api/webhooks/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `refund.created`, `refund.updated`, `refund.failed`, `charge.dispute.created` and `charge.dispute.closed` (snapshot events). Set the live key and the endpoint's signing secret with `npx wrangler secret put STRIPE_SECRET_KEY` and `npx wrangler secret put STRIPE_WEBHOOK_SECRET`, typed by the founder. Add `stripe` to `TOPUP_METHODS`, set `TOPUPS_ENABLED` to `true`, deploy.
   - To switch cards off: take `stripe` out of `TOPUP_METHODS` and deploy. The migration can stay.
9. Off-ramp account for cash-out, once there is revenue (section 6).
10. Before the first payout: settle the questions in `docs/payments/TAX-FORMS.md` with an accountant and pick how tax forms are collected. Then set `PAYOUTS_ENABLED` to `true`.

## 10. The pages

- **Add credit** (`/topup`, `topup.html` and `assets/js/topup.js`): reads `top_ups` from `GET /api/site` and shows only the ways that are open, USDC first. "USDC from a wallet in this browser" signs an EIP-3009 authorization (`assets/js/pay.js` builds it; the server checks every field again). "USDC from any wallet or exchange" shows the exact amount, the address, a copy button, the Base-only warning and a box for the transaction hash. "Card" offers the three packs only (the "Other" amount is off while it is chosen) and goes to Stripe's own page. When top-ups are off, the page says so and offers nothing to pay.
- **Back from Stripe**: Stripe sends the buyer back to `/topup?topup=<id>&card=return`. The page drops the query from the address bar and calls `POST /api/topups/<id>/confirm`, then shows the new balance. `&card=cancel` says nothing was charged. A buyer who pays and closes the tab is still credited, by the webhook.
- **Out of credit** (Summon): the banner links to Add credit.
- **Sellers** (`/key`): the soul key opens the door through `GET /api/soul/earnings` and stays only in the page's memory. When bank payouts are open, a second choice under the USDC address says what Stripe's fee is and opens Stripe's form in a new tab, so the open door is kept. It shows the balance, what is still held, what is ready to pay out and what was paid, the blockers in plain words, and a form for the USDC address on Base (`PUT /api/soul/payout-method`). Replacing the soul uses `PUT /api/soul` and publishes the new version. Deleting has no route yet, so the button stays disabled.
- **Connect**: names the x402 door and links to Add credit.
- Still to do: collecting tax forms at first payout. Options, costs and questions for the accountant are in `docs/payments/TAX-FORMS.md` (proposal, not built).

## 11. Where it lives

| Area | Files |
|---|---|
| Schema | `migrations/0004_payments.sql`, `migrations/0012_stripe.sql` (lets a top-up row say `stripe`), `migrations/0013_connect_payouts.sql` (bank payouts) |
| Settings | `src/payments/config.ts`, `src/payments/chains.ts` |
| x402 | `src/payments/x402.ts`, `src/payments/cdp-jwt.ts`, `src/payments/x402-answer.ts`, `src/api/x402.ts`, `src/mcp/x402-door.ts` |
| Top-ups | `src/payments/topups.ts`, `src/payments/onchain.ts`, `src/payments/stripe.ts`, `src/api/topups.ts` (and the unused `src/payments/paypal.ts`) |
| Earnings and payouts | `src/payments/earnings.ts`, `src/payments/sanctions.ts`, `src/api/earnings.ts`, `src/api/payouts-stripe.ts`, `scripts/payouts.ts` |
| Tests | `src/payments/payments.test.ts`, `test/worker/payments.test.ts` |
