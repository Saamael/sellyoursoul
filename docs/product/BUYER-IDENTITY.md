# Buyer identity: do askers need accounts?

Status: draft for founder review. Date: 2026-11-13. Public docs read today. No code, no sign-ups, no commits.

Read first: `.kiro/steering/product.md`, `voice.md`, `security.md`, `docs/backend/01-architecture.md` (keys, demo credit), `02-agents-and-payments.md` (key door, x402), `docs/payments/CREEM-PLAN.md` (ledger postings, which carry over to Stripe; Creem is dropped, card top-ups move to Stripe Checkout in test mode).

A note on words. `voice.md` bans "account", "sign in" and "log in" in our copy. This document is analysis, so it uses them to compare options. Every line marked **Copy** obeys the ban.

## 1. Verdict

| Question | Answer |
|---|---|
| Do buyers need accounts? | No. Keep the API key as the only identity. Add 4 things around it so paid credit survives real life. |
| The 4 things | (1) a key file the buyer downloads before paying, (2) email recovery that uses the email Stripe already collects, kept only as a hash, (3) "Replace this key" with per-key daily limits, (4) a Stripe receipt number as the proof for refunds. |
| Stretch, if time allows | One credit pot with a separate key per agent. |
| After 4 Dec | Passkeys at the key door. x402 keeps running beside the credit rail. |
| Cost to build before 4 Dec | About 3 working days on top of the Stripe top-up work. |
| Needs a founder decision before it ships | 2 rules in `security.md` need a small amendment (section 7, Q1 and Q2). |

## 2. The problems to solve

| # | Problem | What goes wrong today | Who it hurts |
|---|---|---|---|
| P1 | Losing the key | The key is in `localStorage` and nowhere else. Clearing the browser, a new laptop or a new phone loses the credit. Free credit is only $1. A $20 top-up is real money. | People |
| P2 | One pot, 2 devices or 2 agents | The key can be pasted anywhere, but nothing says so. Pasting one key into 3 agents means a leak in one is a leak in all, and one agent can spend the lot. | People, agents |
| P3 | Receipt and refund | Stripe emails a receipt (**unverified** in test mode, see section 4). We keep no email, so we cannot find a top-up for a buyer who writes in. | People |
| P4 | A leaked key | The key sits in agent config files, shell history and screenshots. Today there is no way to stop a leaked key and keep the credit. | People, agents |
| P5 | Agents that top up on their own | An agent with a saved card could drain a card. An agent with no way to pay just stops. | Agents, people |
| P6 | The judge path | A judge must finish with no email, no card and no sign-up. | Judges |

Constraints that do not bend (from `product.md` and `security.md`): no accounts and no sign-in in the product, keys only in the `Authorization` header or a POST body, store only key hashes, never log a key, personal data is never stored as found, money is integer micro-units.

## 3. Facts checked today

| Fact | What I found | Source | Confidence |
|---|---|---|---|
| Stripe Checkout and email | Payments without a saved customer are grouped as "guest customers" by card, email or phone. Stripe saves no payment method for them, so we cannot charge them again. This fits "agents never top up alone". The Checkout page collects an email for payment mode; I believe it is always asked unless we pass one. The `customer_details.email` field is on the Checkout Session. | [Stripe: guest customers](https://docs.stripe.com/payments/checkout/guest-customers), [Stripe API: Checkout Session](https://docs.stripe.com/api/checkout/sessions) | Guest behaviour confirmed. "Email always asked" is **unverified**: confirm in the first test-mode checkout. |
| Stripe receipts | Not read. Whether test mode sends receipt emails is **unverified**. | none | Check in the spike. |
| WebAuthn and passkeys | Passkey creation works in Safari 16+, Chrome 108+, Edge 108+ and Firefox 122+. WebAuthn Level 3 became a W3C Recommendation in August 2026 and Level 4 has a first working draft. The PRF extension can derive a secret from a passkey. | [Can I use: WebAuthn](https://caniuse.com/webauthn), [Corbado: WebAuthn Level 4](https://www.corbado.com/blog/webauthn-level-4), [Corbado: passkeys and PRF](https://www.corbado.com/blog/passkeys-prf-webauthn), [MojoAuth support matrix](https://mojoauth.com/blog/passkey-support-matrix-browser-os-feature-support) | Browser versions come from a secondary source. PRF support by device is patchy (**unverified**). |
| MCP auth | The MCP authorization spec (2025-11-25) has servers act as OAuth resource servers, point clients at an authorization server through protected resource metadata, and use PKCE. Client ID Metadata Documents are the recommended way for clients to register. One blog says the 2026-07-28 revision deprecates dynamic client registration; I did not read that revision. | [MCP spec: authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [OpenAI plugin auth](https://developers.openai.com/plugins/build/auth), [Picassoia](https://blog.picassoia.com/mcp-oauth-2-1-flow-explained-cimd-vs-dcr-with-examples) | Spec confirmed. DCR deprecation **unverified**; our key door must support CIMD first. |
| What MCP auth means for identity | OAuth in MCP only asks "which credential is this?". It does not force an email or a password. Our key door (a page where the person pastes a key) is already allowed. | `02-agents-and-payments.md` section 3.3 | Our own design. |
| Cloudflare Email Sending | A Cloudflare email skill exists in this workspace. I did not read its docs. Whether we can send from `sellyoursoul.dev` by 4 Dec is **unverified**. | local skill list only | Spike E1. |

Content was rephrased for compliance with licensing restrictions.

## 4. Options

Scores: 5 is best for us. "Fits" means how well it keeps the rule "no accounts, no sign-in". Build time counts working days before 4 Dec, on top of the Stripe top-up work.

| # | Option | Security | Friction: people | Friction: agents | Build | Fits | Solves |
|---|---|---|---|---|---|---|---|
| A | **Key file download**, like the soul key. The key page makes a `.apikey` text file in the browser from the reply that created the key. | 4. Same trust model as the soul key. Files can be copied or synced to clouds. | 3. One download and one file to keep. | 5. Agents read the key from an env var. | 0.5 | 5 | P1 partly, P2 |
| B | **Email recovery only**. Stripe collects the email. We keep `HMAC(EMAIL_PEPPER, normalised email)` against the key. Recovery: type the email, we send a one-time link to that address if the hash matches, the link issues a new key and moves the credit. | 3. A mailbox takeover means a credit takeover. Peppered hash cannot be read back, but low-entropy guesses need the pepper. | 4. Only used if the key is lost. | 5. Never in the agent's path. | 1.5 | 4. No password, no login, never required, only exists after a paid top-up. | P1, P3, P4 |
| C | **Passkeys (WebAuthn)**. The person taps a fingerprint; the passkey proves who owns a credit pot. Synced passkeys follow them across devices. | 5. Phishing resistant, nothing to leak. | 4 once set up, 2 to explain. | 1. An agent cannot use a passkey. It still needs a key. | 3 to 4. Library, challenge table, credential table, UX for lost devices. New dependency to disclose. | 3. Reads as a login, which our voice bans. | P1, P2 for people, not agents |
| D | **Recovery code shown once**. A second secret next to the key, printed or saved. | 3. Same exposure as the key. | 2. A second thing to keep. People who lose one lose the other. | 5. | 0.5 | 4 | P1 weakly. If the file is lost, the code usually is too. |
| E | **One pot, one key per agent**. The credit sits on a pot. The person makes a named key for each agent (Claude Code, claude.ai, Kiro), each with its own daily limit, each revocable alone. | 5. A leak costs one key's limit, and stopping it is one click. | 3. A "Make a key" button. | 5. Fits the "one key per agent" habit. | 1.5 to 2. `api_keys.account_id` stops being UNIQUE; add `label`, `daily_cap_micro`. | 5 | P2, P4 |
| F | **x402 only**. No credit, no key. Agents with wallets pay 5¢ per answer in USDC. | 5. Nothing stored. | 1. People have no wallet. | 4 for agents with wallets, 1 for the rest. | 0 (already designed) | 5 | P1, P2, P4, P5 all vanish, but only for wallet agents. Test USDC only by 4 Dec. No refunds. |
| G | **Full accounts** (email and password, or a social login). | 3. We hold passwords or identity. A bigger target. | 2. A sign-up wall before the first answer. | 2. Needs OAuth for every agent. | 5 or more. Sessions, resets, deletion, privacy notice. | 1. Breaks the product rule and the judge path unless optional. | Everything, at the cost of everything we promised |
| H | **Do nothing** (key in `localStorage`). The baseline. | 4. | 1. Silent loss. | 5. | 0 | 5 | none |

What the table says:

- A alone is cheap but loses to a lost file. B alone fails for a person who skipped the paid step. Together they cover P1.
- C is the cleanest answer for people, but agents cannot use it. It is a second path next to the key, not a replacement. After 4 Dec.
- D adds a second thing to lose. It does nothing that A and B do not do better.
- E is the best answer to P2 and P4, and it is cheap if the database allows it now. It is the stretch item.
- F is already in the plan and stays as the agent-wallet rail. It cannot be the only door because people and most agents pay with credit.
- G is the only option that makes every problem go away, and the only one that breaks the product. Reject it.

## 5. The pick

Keep the API key as the identity. Wrap it in A + B + a small slice of E:

1. **Download your key before you pay.** A `.apikey` file made in the browser from the reply that created the key. The first real top-up asks for it first.
2. **Email recovery after a paid top-up.** Stripe already asks for an email. We keep only a peppered hash. Recovery issues a new key and moves the credit. It exists only for keys that paid.
3. **Replace this key.** One button. The old key stops, the credit moves, the new key is shown once.
4. **Per-key daily limit.** A leaked key can spend at most its daily limit, whatever the pot holds.
5. **Stripe receipt number as the refund proof.** No key needed to ask for a refund.
6. **Stretch: a key per agent on one pot.** Ships only if the rest is done by 27 Nov.

Why this and not the others:

- It keeps the rule: nobody ever makes an account. A buyer who never pays never gives an email.
- The one thing buyers lose is $5 to $20 of credit, so the protection should be proportionate. A file and an email cover the realistic cases (new laptop, cleared browser) in 2 clicks.
- Agents never see email or passkeys. They only use a key, which is what every client already supports (header or key door).
- Stripe collects the email whether we use it or not. Hashing it to find a key costs us one column.
- The judge path stays untouched: free $1 key, no email, no card.

Residual risks, stated plainly:

- Someone who steals a key can replace it before its owner does and lock the owner out. The email path always wins: recovery from the paid email revokes every key on that pot, including the thief's. Free keys ($1) have no email, so they are not worth stealing.
- A mailbox takeover is a credit takeover. Credit is capped at $20 a pack and recovery waits 15 minutes between requests.
- The key file is plain text. The page says so.

## 6. Flows and exact copy

Rules for all copy: `voice.md` fixed words ("API key", "credit", "answer", "the house", "Demo soul"). Prices as "5¢ an answer". No "account", "sign in", "log in", "user", "token", "password" or "login". One coral button per view. No jokes in prices, errors or security lines.

### 6.1 Web buyer

**Step 1. The free key (judge path, nothing new).**

| Where | Copy |
|---|---|
| Credit meter | "$1 of free credit. It lives in this browser." |
| Link under it | "Download your key" |
| Help line | "The file lets you use this credit in another browser or agent." |

No gate. A judge can ignore it.

**Step 2. First paid top-up (the one new gate).**

Headline: "Pocket the key *before you pay*."

| Element | Copy |
|---|---|
| Body | "Your API key holds your credit. We keep only a scrambled copy, so we can't show it to you again. Download it now." |
| Button 1 (coral) | "Download your key" |
| After download | Check box and text: "I saved my key" is checked for them. The pay buttons light up. |
| Pay buttons | "Add $5", "Add $10", "Add $20" |
| Under the packs | "$5 buys 100 answers at 5¢. Tax is added at checkout. Stripe takes the card." |
| Email line | "Use an email you can open later. We keep a scrambled copy of it, only to find your credit if you lose the key." |
| Test mode banner | "Test mode: no real money. Use the test card shown here." |

A person who closes the dialog without downloading can still pay by ticking "I'll keep the key myself". The gate is a nudge, not a wall. (Q3.)

**Step 3. Stripe.** Nothing of ours is on the page. We prefill nothing.

**Step 4. Back on `/topup/done`.**

| State | Copy |
|---|---|
| Waiting | "Waiting for the bank. Nothing was charged twice." |
| Paid | "Credit added. You can ask again." |
| Under it, paid | "Lost the key one day? Use the email you paid with. Details are in the footer." |
| Slow | "Check back in a few minutes. Nothing was lost." |

**Step 5. The key is lost.** Page `/key/recover`.

Headline: "Lost the key? *We'll cut a new one.*"

| Element | Copy |
|---|---|
| Body | "Enter the email you paid with. If it matches a top-up, we send a link. The link gives you a new key and moves your credit to it." |
| Field label | "Email you paid with" |
| Button | "Send the link" |
| After sending (always, whether it matched or not) | "If that email paid for credit, a link is on its way. It works once, for 15 minutes." |
| Free key, nothing to find | Same line as above. We never say which. |
| Link page headline | "A new key, *same credit.*" |
| Link page body | "Your old keys have stopped. Download the new key now. It is shown once." |
| Link page button | "Download your key" |
| Link used or old | "That link has been used or has run out. Nothing was changed. Ask for a new one." |
| Too many tries | "Too many tries from this network. Nothing was changed. Wait an hour and try again." |

**Step 6. A leaked key.** On the summon page, under the credit meter: "Replace this key".

| Element | Copy |
|---|---|
| Dialog headline | "Replace *this key*?" |
| Body | "This makes a new key and stops the old one at once. Your credit moves with it. Agents using the old key need the new one." |
| Buttons | "Replace the key" (coral), "Keep it" |
| Result | "Old key stopped. Your new key is below. It appears once." with "Download your key" |

### 6.2 An agent in Claude Code

1. The person has the key file (`.apikey`). They copy the value to an environment variable, `SELL_YOUR_SOUL_API_KEY`, the same name used in `02-agents-and-payments.md`.
2. Setup, unchanged: `claude mcp add --transport http sell-your-soul https://<host>/mcp --header "Authorization: Bearer $SELL_YOUR_SOUL_API_KEY"`
3. The connect page tells the person: "Give each agent its own key if you can. One agent's leak then stops one key." (stretch item E)
4. The agent runs out of credit. The tool returns:

| Field | Copy |
|---|---|
| Error message | "This key has no credit left. Nothing was charged. Call get_topup_link and give the link to your person. Agents with a wallet can pay per answer through x402." |
| `get_topup_link` description | "Get a card-payment link for this key. Show it to your person and do not open it yourself. The card page is theirs to complete. Tax is added at checkout." |
| `get_topup_link` result note | "Share this link with your person. It adds credit to this key after they pay. Nothing is charged until they do." |
| Limits | 3 open links per key a day. No saved card, so an agent can never spend a card on its own (Stripe saves no payment method for guest payments, section 3). |

5. A leaked key is stopped by the person from the web page ("Replace this key") or by email recovery. An MCP tool cannot replace a key, so a prompt-injected agent cannot lock its owner out.

### 6.3 claude.ai (and ChatGPT) through the key door

The key door is page `authorize.html` (from `02-agents-and-payments.md` section 3.3). It already works with no email.

| State | Copy |
|---|---|
| Headline | "Let your agent *through the door*." |
| Who is asking | "Claude wants to ask souls for you." plus the redirect host, as MCP requires |
| Browser key present | "Use this key ($0.85 left)" |
| No key | "Paste your API key" and "Get a free key" |
| Line under the choices | "Your agent spends your credit 5¢ an answer. You can replace the key any time from the summon page." |
| Buttons | "Let it in" (coral), "Turn it away" |
| Wrong key | "We couldn't find that API key. Nothing was charged. Check it and paste it again." |
| Done | "Your agent can ask now. You can close this tab." |

In v1 the door hands claude.ai the person's own key (the OAuth token stores only `api_key_id`, never the key). With the stretch item, the door instead makes a new key named "Claude (claude.ai)" on the same pot. Turning it away or replacing it then costs the person nothing else.

**Later (after 4 Dec):** the door gains "Use a passkey" for people who set one up. OAuth in MCP asks only for a credential, so a passkey is one more way to produce an `api_key_id`. Nothing else changes.

## 7. What changes in the requirements and design

I did not read `requirements.md` or `design.md` today, so requirement numbers are to be assigned. Each change below is one new acceptance criterion or one design edit.

**Steering (needs the founder).**

- `security.md`, "Soul keys and API keys": today "An API key appears only in the reply that creates it." The key file download breaks this (the file is made from that reply, but it is a second place). Proposed wording: "An API key appears only in the reply that creates it and in the `.apikey` file the browser makes from that reply." This is the rule that blocks option A until the founder agrees (Q1).
- `security.md`, "Privacy and logging": "Personal data found on the server is replaced with placeholders or rejected. It is never stored as found." A peppered hash of an email is not stored as found, but it is personal data under most privacy laws. Founder decision (Q2). Until then, option B cannot ship.
- `product.md`: add one line under "Rules that never bend": "Credit belongs to whoever holds the API key. Email recovery exists only for keys that paid."

**Requirements (new criteria).**

1. A paid top-up is never started before the person has downloaded the key or chosen to keep it themselves.
2. The key file contains the key and nothing else personal. The server never sees the file.
3. A top-up stores at most `HMAC(EMAIL_PEPPER, normalised email)`. It never stores the email, name, address or customer id.
4. A recovery request returns the same reply and the same time for every address, matched or not (no way to ask "does this email have credit?").
5. A recovery link works once, for 15 minutes, and travels as a URL fragment, not a path or query.
6. Using a recovery link issues a new key, stops every other key on the pot, moves the whole balance, and writes a ledger posting that sums to 0.
7. "Replace this key" does the same for the holder of the current key, except it does not stop other keys on a pot.
8. Each key has a daily spend limit. It defaults to $5 on paid keys and is shown on the page.
9. A refund is found by Stripe's receipt or payment id, not by key.
10. No tool over MCP can replace a key or change an email.

**Design edits.**

| Where | Change |
|---|---|
| `01-architecture.md` D9, D11 | Keys stay `sak_` + checksum. The `.apikey` file shape is added beside the `.soulkey` shape. |
| `01-architecture.md` D12 | A second fragment URL, `/key/recover#<link secret>`, for recovery links. The link secret is a one-time secret, not a key, and is stored as a hash. |
| `api_keys` | Add `daily_cap_micro`, `label`, `replaced_by`. Stretch: drop `UNIQUE` on `account_id` so a pot can hold several keys. |
| New table `recovery` | `email_hmac`, `account_id`, `created_at`. One row per paid pot. Deleted with the key. |
| New table `recovery_links` | `link_hash`, `account_id`, `expires_at`, `used_at`. |
| `topups` (from `CREEM-PLAN.md` section 5.6) | Replace Creem fields with `stripe_session_id`, `stripe_payment_intent_id`. Keep "no email, no name, no customer id" and add `email_hmac` only on first paid top-up. |
| Routes | `POST /api/keys/replace`, `POST /api/recover` (always 202), `POST /api/recover/use`, `GET /api/keys/limits`. All keys in the header or POST body. |
| Webhook | `checkout.session.completed` reads `customer_details.email` once, computes the hash and drops the value. The logger never prints it. |
| MCP | `get_topup_link` (already planned). No replace tool. |
| Secrets | `EMAIL_PEPPER` (a Worker secret, different from `KEY_PEPPER`). |
| Email | One outgoing message type. Content: "Your link to a new key". Plain text. No tracking. |

**New properties (add to the numbered list in `design.md`).**

1. After recovery or replace, the old key fails and the new key holds exactly the old balance. The sum of all balances is unchanged.
2. The recovery reply and its timing are identical for matched and unmatched addresses.
3. A recovery link works at most once and never after 15 minutes.
4. No response, log line or error holds an email, an email hash, a link secret or an 8-character piece of one (the key-echo property, extended).
5. A key never spends more than its daily limit in a UTC day, whatever the pot holds.
6. A rotation posting sums to 0 and no balance goes negative.
7. An MCP tool call cannot change a key or an email.

## 8. What ships by 4 Dec

Deadline: 2026-12-04 14:00 PST. About 3 weeks from today. The Stripe top-up work comes first (`CREEM-PLAN.md` section 8, adapted to Stripe).

| Order | Item | Days | Depends on |
|---|---|---|---|
| 1 | Founder answers Q1 and Q2 | 0 | none |
| 2 | Key file download, gate on first paid top-up, copy | 0.5 | Q1 |
| 3 | "Replace this key" and the posting that moves credit | 0.5 | ledger |
| 4 | Daily limit per key and its page line | 0.5 | `api_keys` migration |
| 5 | Email hash on first paid top-up, `recovery` tables, `/api/recover` and `/api/recover/use`, recovery pages | 1.5 | Q2, Stripe webhook, email sender (E1) |
| 6 | Properties 1 to 7 | 0.5 | all above |
| 7 | Stretch: one pot, many keys, key door makes a named key | 1.5 | 3 and 4 done by 27 Nov |
| | Total without stretch | **3** | |

Spike E1 (half a day, before step 5): send one real message from `sellyoursoul.dev` with Cloudflare email sending, and confirm that Stripe test-mode Checkout asks for an email and puts `customer_details.email` in the webhook. If the sender is not ready by 28 Nov, ship steps 2 to 4 and put "Email recovery is coming soon." on `/key/recover`. Copy for that case: "Recovery by email is coming soon. For now, the key file is the only way back to your credit." (True, and prototype limits are stated plainly, as `voice.md` asks.)

Not shipped before 4 Dec: passkeys, x402 on mainnet, any saved card, an agent that tops up alone.

## 9. Founder questions

| # | Question | Recommended default |
|---|---|---|
| Q1 | May `security.md` allow the `.apikey` download, with the wording in section 7? | Yes. It is the same pattern as the soul key. The file is made in the browser from the reply that created the key. |
| Q2 | May we keep a peppered hash of the buyer's email, only on keys that paid, only to find them after they lose a key? | Yes. Delete it when the key is deleted. The privacy page says so. Without this, a lost key means lost credit, so a $20 buyer loses $20. |
| Q3 | Should the key download block the pay button? | Soft gate: "Download your key" first, with "I'll keep the key myself" as an escape. |
| Q4 | Daily limit on a paid key. | $5 a day. The holder can raise it up to the balance from the summon page. Free keys keep $1. |
| Q5 | Refund policy. | Unspent credit refunded for 30 days, by writing to the support address with the Stripe receipt. Not self-serve before 4 Dec. |
| Q6 | If the email sender is not ready by 28 Nov, ship without recovery? | Yes. Say "coming soon" plainly and keep the key file and Replace. |
| Q7 | Stretch: a key per agent on one pot. | Build it only if steps 2 to 6 are done by 27 Nov. It is the best answer to a leak. |
| Q8 | Passkeys. | After 4 Dec, as a second way into the key door. Do not call it a login in copy. |
| Q9 | Sellers have the same problem: the soul key file is their only way in, and they give us no email. | Out of scope for this paper. Keep as is, and state the limit on the seller page. Open a separate paper if sellers start earning real money. |

## 10. Summary

- **Pick:** keep the API key as the only identity, and add a key file download, email recovery from the Stripe email (hash only), "Replace this key" and a daily limit.
- **Why:** it solves lost keys, leaks and refunds without a sign-up, and the judge path and every agent client stay exactly as they are.
- **What a buyer does:** downloads the key before the first top-up, pays with an email they can open later, and replaces the key if it leaks.
- **Cost:** about 3 working days before 4 Dec (4.5 with one key per agent), plus a half-day spike for email sending and Stripe's email field.
- **Top question:** Q2, may we keep a peppered hash of the paying buyer's email. Without it, a lost key means lost credit.
