# Backend round 1: merge notes (lead)

Inputs: `01-architecture.md` (A), `02-agents-and-payments.md` (B), `03-answer-engine-and-trust.md` (C), and the draft `.kiro/steering/security.md`. These notes settle where the three disagree. The backend part of `.kiro/specs/sell-your-soul/design.md` is merged from them once the founder has answered the questions below.

## 1. Conflicts and how they are settled

| Topic | A | B | C | Settled |
|---|---|---|---|---|
| Upload scan | `202` with the key, then poll `/scan` | | Runs inside the POST, streams NDJSON stages; key only on a pass | **C.** A key is issued only after the scan passes, so "any failure stores nothing" stays true. A's poll route is dropped. `201` on a pass, `422` on a fail. |
| Embeddings | bge-base-en-v1.5, 768 dims | | bge-m3, 1024 dims | **C** (owner). |
| Cache lifetime | 5-minute write in the cost table | | 1 hour | **C** (owner). Cost per answer: about $0.0008 warm, $0.006 cold, $0.018 worst case. |
| Upload byte cap | 1 MB | | 512 KiB | **C:** 512 KiB, checked before parsing. |
| What is charged | `status = answered` | outcome `answered` | Billable rule: no refusal, covered, at least 1 real section, every guard passed, delivered | **C's rule defines "answered".** A captures exactly when it holds. Outcomes: `answered`, `not_covered`, `refused`, `withdrawn`, `failed`. |
| MCP idempotency key | JSON-RPC id + MCP session id | `request_id`, else a hash of key, soul, question and context, for 120 s | | **B.** The server is stateless, and JSON-RPC ids repeat across connections, so A's default would replay the wrong answer. `idem_key` = `request_id`, else the derived hash in a 2-minute window. The web chat sends a fresh UUID per ask. |
| Input caps | | Question 2,000 chars, context 4,000 chars | Context 6,000 bytes; P3 token budget | **Bytes, not characters:** question 2,000, context 6,000. Earlier turns are trimmed oldest first, so the whole dynamic part stays at 12,000 bytes or less. The prompt stays under 99K tokens (C's P3). |
| Error shape | `{error: {code, message, charged: false}}` | `code` + `charged_micro_usd: 0`; `engine_unavailable` | `charged: false` | `{error: {code, message, charged_micro: 0}}` everywhere. A's code list; B's `engine_unavailable` becomes `answer_failed`. |
| Search reason field | `reason` | `fits_because` | `reason`, picked by code ("Knows …") | **`reason`.** |
| Better-soul field | `suggest_soul` | `better_soul` | `suggestion {soul_id, name, reason}` | **`suggestion`.** |
| x402 answer states | | `awaiting_settlement`, `unpaid` | | Added to A's `answers.status`. |
| Property numbers | P1 to P12 | 1 to 9 | P1 to P6 | One numbered list in design.md, grouped: money, keys, upload, answers, delete. `security.md` now points there. |
| `Authorization` redaction | Relies on Workers log redaction | Adds the x402 headers | | Kept. The Cloudflare source is a 2021 blog post about dashboard logs, so A's spike S2 also checks today's Workers Logs. Our own logger never logs headers at all. |
| Pages | | New key-door page for OAuth clients | | `authorize.html` joins phase B of the pages (PAGES-BRIEF). |

Lead fixes already made: A's sample soul key and the round-1 sample key in `design/round-1/CONTENT.md` were replaced with a description, because `security.md` forbids key-shaped literals in the repo. `security.md` now allows the claim-link fragment explicitly and says how streaming meets the output guards.

## 2. Open questions answered from the founder's brief

The founder said the first brief already says how it should work. These questions were answered from it and are not asked again.

| Question | Answer | From the founder's brief |
|---|---|---|
| Q-A2: do answers on free credit count toward a soul's earnings? | Yes, labelled "from free credit" | The expert earns from every answer |
| Q-B2: does the key door share the browser's $1? | One $1 per key. The door reuses the browser's key and mints a key only when there is none | A new key gets $1 free; judges copy a demo key into their agent |
| Q-B3: where do judges see x402? | The Kiro demo in the video, plus a small "Agents with wallets" panel on connect.html | Show it working in the demo from Kiro |
| Q-B4: keep a ChatGPT tab? | Yes, with a plain note about plans | ChatGPT is in the client list |
| Q-C1: do "not covered" and "refused" cost anything? | No | People buy answers; the soul says when it does not cover something |
| Q-C2: contact data the seller's agent missed | Replace with a placeholder and continue. Keys and names are rejected | Replace with neutral placeholders |
| Q-C3: a thin soul | Reject it with a kind reason | If the material is thin, say so kindly and stop. Do not pad |
| Q-A4: delete with an earned balance | The balance goes with the soul, and the dialog says so | Payouts are disabled; the soul key is the only identity |
| Q4: name | Keep "Sell Your Soul" as the working name. At the founder's request, a naming and domain study is under way (`docs/naming/NAMING.md`) | Keep the "sell your soul" idea at the centre |
| Q6: judge uploads | Uploads of the provided sample soul (matched by hash) stay private test souls. Other uploads list after a pass, as Unverified | Anyone can upload at first; souls start unverified (R-J4) |
| Q8: front end | Plain static HTML, CSS and JS, the Felt Theatre pages, served as Worker static assets | Choose by what the art needs; round 2 built it this way |

## 3. Questions only the founder can answer

| # | Question | Recommended default |
|---|---|---|
| 1 | Accounts: Cloudflare Workers Paid ($5 a month, required because search runs on Vectorize), an Anthropic API key, and 2 fresh test wallets (no real money) | Answered on 13 Nov: Workers Paid is on and the Anthropic key is in `.dev.vars`. Still open: the 2 test wallets |
| 2 | Free-credit cap: how much real Anthropic spend free answers may use | A $500 credit pool, about $42 of spend at most, plus a monthly spend limit in the Claude Console |
| 3 | Buyers' question text | Kept 30 days, then deleted; sellers see counts and ratings only |
| 4 | Licence | MIT |
| 5 | Domain | Answered on 13 Nov: `sellyoursoul.dev`. Spikes still deploy to `*.workers.dev` first |
| 6 | The founder's own arch-viz soul | Ready by 26 Nov. Until then The Lightkeeper is a stand-in, and if it is still one at launch it wears "Demo soul" |

## 4. Notes for requirements draft 2

- R-M1 "a URL plus an API key" works as written in Claude Code, Kiro and Cursor. claude.ai, Claude Desktop and ChatGPT cannot send a header, so agents there connect through the key door: a page that takes or mints an API key, with no account.
- ChatGPT lists custom MCP servers for Business and Enterprise/Edu plans; Plus and Pro are unverified.
- R-Y3: Kiro pays with x402 through a small local bridge holding a test wallet key in an environment variable.
- R-W4: "first words within the first answer token plus 300 ms", because adaptive thinking runs before the first answer token.
- R-P3: the seller prompt aims at 60K tokens or less by its own count, since Haiku 5.5 counts about 30% more.
- Q2: Workers Paid is required, not just recommended.

## 5. Spikes, merged order (about 5 days)

1. Dual auth in every client: a hello `/mcp` with the key door on workers.dev (B1, 1 day).
2. D1 batch rollback, seals and foreign keys (A-S1, 2 h).
3. Haiku 5.5 with two 1-hour cache breakpoints, structured output while streaming, effort `medium` (C-S1, half a day).
4. x402 end to end on base-sepolia through the Kiro bridge (B3, 1 day).
5. Hold, capture and release with a dropped client (A-S3, 2 h).
6. Scrubber catalogue plus its property test; red-team the answer frame (C-S2, C-S3, 1 day).
