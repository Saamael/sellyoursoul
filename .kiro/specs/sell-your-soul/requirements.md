# Requirements: Sell Your Soul

Status: Draft 2, approved 13 Nov. Date: 2026-11-13. Deadline: 2026-12-04 14:00 PST.

Tagline candidate: "Sell your soul. Keep your secrets."
One line: Web search reads websites. Soul search consults people.

## Changelog (draft 1 to draft 2)

| Area | Change | Why |
|---|---|---|
| Soul format | Frontmatter and fixed `##` sections REMOVED. Souls are chunked: `## id: Title`, `Load when:`, `[[links]]`, `about`, `index`, optional `intake`. New caps. | Founder's chunked-souls brief (private, not in the public repo; its content is in `docs/backend/04-chunked-souls.md`). |
| Answering | One Haiku 5.5 call over a whole soul REMOVED. Now: word search plus a Haiku picker, 2 chunks by default, then one answer call. No embeddings for picking. | Founder decision. |
| Models | The answering model is one config value. Default Opus 5.5, with a monthly spend cap enforced in the Worker and a fall-back to Haiku 5.5. | Founder decision. |
| Intake | New section. `intake` chunk, `context` object, free `needs_context` reply, MCP elicitation. | Founder decision. |
| Scan | Haiku judge and embeddings REMOVED from the scan. Opus checks every upload and proposes a chunk map for unformatted files. The seller approves before publish. Versions are kept. | Founder decision. |
| Money | Creem REMOVED (it forbids marketplaces). Card top-ups through Stripe Checkout, test mode only. Seller payouts through Stripe Connect are designed but not live. | Founder decision, `docs/payments/CREEM-PLAN.md`. |
| Agents | New section: agents are customers. No bot challenge on agent routes. `llms.txt` added. | Founder decision, `docs/deploy/DEPLOY.md`. |
| Hosting | `sellyoursoul.dev` for production, `workers.dev` for preview. | Founder decision. |
| Answers | Buyers see chunk titles, never chunk bodies or the file. Not-covered answers are free. Verbatim limit is 20 words. | Founder decision. |
| Merged | Doc 01 to 04 and `MERGE-NOTES.md` choices are folded in (upload scan streams inside the POST; hold, then charge or release; 1 to 5 ratings). | Lead's merge. |
| Buyers | New section 12b: key file, email recovery from the Stripe email (peppered hash, paid keys only), "Replace this key", daily limit per key. In milestone 5. Approved 13 Nov (Q-Z1, Q-Z2 answered yes). | `docs/product/BUYER-IDENTITY.md`, lead's steering. |
| Design | R-D1 and R-D5 are replaced: the Felt Theatre direction is chosen (`design/round-2/DECISIONS.md`). | Round 2 outcome. |
| Approval (13 Nov) | Founder approved draft 2 with the answers below. | Founder. |
| Q-S1 | Yes: no embeddings anywhere. Soul search uses FTS5 too (R-A2, R-T2). | Founder. |
| Q-Z1, Q-Z2 | Yes: buyers may download their API key as a file, like the soul key. Yes: keep a peppered hash of a paying buyer's email, for recovery only. The new `security.md` wording is in design.md under "Steering changes"; the lead applies it. Section 12b is no longer pending. | Founder. |
| Q3, Q-L1, Q-A3b | MIT. $500 free-credit pool, capped in practice by the $200 monthly model cap. Owners see counts of not-covered questions only. | Founder. |
| Anti-farming | New: free (promo) credit pays the seller 0¢ and is its own balance kind; sellers see "free tastes" as a separate count (R-Y8, R-Y12). Ranking and "popular" count distinct paying buyers only (R-Y13). Free keys: Turnstile once, 1 per IP hash a day, 5 answers per soul per free key (R-Y14). Agents get free credit only through the key door; agents with a wallet use x402 and need no key (R-Y15). Self-asking with paid credit is a known limit (R-Y16). | Founder. |
| Ratings and routing (13 Nov) | New R-Y17 (routing: softmax by Bayesian score, 10% for new souls, 1% floor), R-Y18 (rating integrity), R-Y19 (self-rating limit), R-M8 (`ask_best_soul`), R-W6 (web button), R-U14 (owner-page counts); R-Y13 amended. The routing doc calls them R-Y16 to R-Y18; they are numbered R-Y17 to R-Y19 here because R-Y16 (self-asking limit) already exists. | `docs/backend/05-routing-and-ratings.md`, code in `src/rank/`. |
| Blog (13 Nov) | New section 13b (R-N1 to R-N8), R-G3 and R-G4 amended, R-G7 sitemap. A Blog link on every page. | `design/round-2/BLOG.md`, pages in `design/round-2/landing/blog/`. |
| Built so far | Tooling, bindings, spikes, HTTP helpers and logger, keys, migrations 0001 and 0002, ledger, scrubber, guards and the seller prompt are built. Task text was corrected to match (tasks.md). | Build log. |
| Buyer key name (14 Nov) | CHOSEN: the summoning candle. Credit shows as a candle that burns down; headline "Keep your candle *lit*."; key file `summoning-candle.apikey`; limited starter candles from the $500 pool with an edition tag "Starter No. N of 500" and a live "N free keys left" count. Every `BUYER-KEY-NAME` marker is replaced. New: R-D7 (decided), R-D8 (candle component), R-Y20 (edition number), R-Y21 (candle reference), R-Y22 (public pool count), R-Y23 (start a key with card credit alone, milestone 4). Technical text keeps "API key" and `sak_`. | Founder, `design/round-2/BUYER-KEY.md`. |

## 1. Glossary

- Soul: one person's distilled working expertise, held as a set of chunks in one file. The file is never shown to anyone.
- Chunk: one `## id: Title` block of a soul, with a `Load when:` line and a body of at most 1,100 words.
- About: the chunk that says who the soul is and how it answers. Loaded for every answer.
- Index: the chunk (or generated list) of every chunk's id, title and `Load when:` line.
- Intake: an optional chunk (`## intake:`) listing what the soul needs to know about the asker's setup, such as app, renderer or image tool.
- Context: the object a buyer's agent sends with a question. Its keys are the intake fields.
- Seller: a person who uploads a soul.
- Summoner: a person or agent who asks a soul a question.
- Soul key: a secret file that proves ownership of a soul. It is the only identity a seller has.
- API key: a secret string that a summoner uses to spend credit.
- Credit: prepaid balance. $1 buys 20 answers at the default price.
- Answer: one paid reply from a soul. "Not covered", "needs context" and refused replies are not answers and cost nothing.
- Scan: the server checks that run before a soul version can be published.
- Version: one upload of a soul. Every version is kept. One version is live.
- Demo soul: a synthetic soul, always labelled "Demo soul".
- The house: us. The ledger: the append-only record of every credit move.
- Spend cap: the most the house lets the Worker spend on Anthropic in one calendar month.
- Top-up: a card payment that adds credit to an API key.
- Paid credit: credit from a top-up or an x402 payment. Only paid credit earns the seller 3.5¢ an answer.
- Free credit (promo credit): the $1 the house gives a free key. It is its own balance kind in the ledger and pays the seller 0¢.
- Free taste: an answer paid from free credit. Sellers see these as a separate count.
- Candle: what people see for the API key: a felt candle that burns down as credit falls (R-D7). The key file is `summoning-candle.apikey`.
- Starter candle (starter key): a free key from the $500 pool, numbered 1 to 500, with the tag "Starter No. N" (R-Y20).
- Score: a soul's Bayesian rating from 1 to 5, built from distinct paying buyers' ratings on paid answers (R-Y18).
- Routing: the house sharing asks between souls that cover the same topic, by score (R-Y17).
- Exploring: a first or substantially new soul version with fewer than 10 paying buyers, live under 30 days. It gets a reserved share of asks and a "New" sticker.
- Paying buyer: a distinct API key (or x402 payer) that has paid for at least one answer from a soul with paid credit.

## 2. Hackathon constraints (hard)

R-H1. All code SHALL be new, written in Kiro inside the submission period. Any pre-existing code or package SHALL be disclosed in the README, including every dependency added for the backend.
R-H2. The repo SHALL be public, carry an open-source licence file (MIT, see Q3), and commit `/.kiro` at the root. `/.kiro` SHALL NOT appear in any ignore file.
R-H3. A judge SHALL be able to open the app in a browser and complete the judge path with no sign-up and no files of their own.
R-H4. A demo video under 3 minutes and a write-up of how Kiro was used SHALL ship by 4 Dec.
R-H5. The project SHALL show visible use of specs, steering files, hooks, MCP servers and property-based tests.

## 3. Seller prompt

R-P1. The repo SHALL contain `prompts/sell-your-soul.md`, one prompt the seller pastes into their own AI agent. It is also served at `/sell-your-soul.md`.
R-P2. The landing page SHALL show that prompt with a Copy button. Copy SHALL work by keyboard and touch.
R-P3. The prompt SHALL make the agent do these steps, in order:
  1. Find material: Claude Code, Codex, Kiro, Cursor and Hermes histories, notes folders, or a chat export the person points to.
  2. Say which sources it found and ask before reading any.
  3. For server-held chats (ChatGPT app, Claude app), ask for a data export in a folder, and also use the app's memory.
  4. Extract expertise only: judgement, techniques, rules of thumb, mistakes and fixes, prices and time estimates, tool choices with reasons, taste. Skip anything personal.
  5. Strip secrets locally before anything leaves the machine: people and client names, emails, phones, addresses, internal company details, API keys, passwords, connection strings. Use neutral placeholders.
  6. Judge if the material is worth selling. If it is thin, say so kindly and stop.
  7. Ask 3 to 5 sharp interview questions.
  8. Write the soul in the chunk format (R-F1 to R-F4): an `about` chunk, chunks of 400 to 1,000 words, a `Load when:` line on each, `[[id]]` links, and an optional `intake` chunk. No orders to an AI.
  9. Show the result and ask for approval. This is the consent step. No upload without a yes.
  10. Upload with one HTTPS POST. Save the returned soul-key file next to the soul file. Say where it is.
  11. Show the changed-chunk list and the Opus suggestions from the reply, and ask the seller to confirm the version (R-U9).
R-P4. Fallback: if the agent cannot make network calls or the person declines, the prompt SHALL say: "Open <site>/drop and drag your soul file onto the page."
R-P5. The prompt SHALL NOT ask for any sign-in, sign-up or third-party login.
R-P6. The prompt SHALL be tested by hand against at least two agents (Claude Code and one other) at the end of milestone 1 and again before submission. The current prompt and `test-soul.md` use the old format and SHALL be rewritten (design.md section 14).

## 4. Soul format (chunked)

R-F1. REMOVED (draft 1: YAML frontmatter). A soul has an optional `# title` line, optional intro text, then chunks. Name, domain and tags come from the title, the `about` chunk and the Opus check.
R-F2. A chunk SHALL start at a line `## <id>: <Title>`. The id uses `a-z`, `0-9`, `.` and `-`. The part before the first dot is the section. Every chunk except `about`, `index` and `intake` SHALL have a `Load when:` line within its first 5 lines. `Applies to:` and `Links:` are optional. `[[id]]` links to another chunk of the same soul.
R-F3. Caps: file 750,000 bytes, 400 chunks, 1,100 words a chunk (a warning from 1,000). These are checked before parsing and before any model call.
R-F4. The format SHALL be checked in code by one parser (`parseSoul` in `src/anthropic/soul-format.ts`) shared by the scanner, the answer engine and the tests. It SHALL list every problem by code, chunk id and line number, never by soul text.
R-F5. An `about` chunk is required. An `index` chunk is optional: if missing, the server generates one from titles and `Load when:` lines. The picker's index is always built from the parsed chunks, never from the seller's index.
R-F6. A `## intake:` chunk is optional (see section 6).
R-F7. An id SHALL NOT change once published. A renamed chunk keeps its old id as a short "Moved to [[new.id]]" chunk.
R-F8. Past about 80 chunks, a soul SHOULD use one `index.<section>` chunk per section and a root index that lists sections only.
R-F9. The old 20K to 30K token target and 80K token limit are REMOVED. The founder's own soul is about 80,000 tokens.

## 5. Upload, scan, versions and trust

R-U1. `POST /api/souls` SHALL be anonymous, rate-limited, and size-limited. On a pass it SHALL return the `soul_id`, the secret soul key, a claim link, a draft version summary, and the changed-chunk list. On a failure it SHALL store nothing and issue no key.
R-U2. `/drop` SHALL accept the same upload by drag-and-drop AND by a file picker, show the scan as a checklist, and return the key file as a download.
R-U3. The scan SHALL run in this order and stop at the first failure: normalise; size caps; parse and format check; secrets; injection rules; Opus check; commit. Any failure stores nothing.
R-U4. The Opus check SHALL read the whole file with line numbers and return: findings by class and line (injection, names, personal data, secrets), a quality score, up to 6 tags, a summary, and up to 8 suggestions for better `Load when:` lines. It SHALL NOT rewrite the seller's text. Suggestions are shown as proposals.
R-U5. A file that does not follow the chunk format SHALL, when map mode is on, get an Opus chunk map (ids, titles, `Load when:`, line ranges). The map SHALL be checked in code (`checkMap`) and shown to the seller. Nothing is saved until the seller approves. Map mode is limited to 120,000 tokens and 150 chunks. Until map mode ships, such a file is rejected with `not_in_format` and a pointer to the prompt.
R-U6. A secret found by the scan SHALL fail the upload. The reply SHALL name the class and line numbers, never the secret. Email, phone, IBAN and card numbers SHALL be replaced with placeholders and counted. Names of people and clients SHALL fail the upload.
R-U7. Every upload SHALL create a new version. Old versions SHALL be kept. The seller SHALL see which chunks changed, by hash.
R-U8. New souls SHALL start as `unverified`. The UI SHALL show status honestly (Unverified, Verified, Demo soul). Verification rules are out of scope beyond showing the field.
R-U9. A version SHALL go live only after the owner confirms it with the soul key. Until then the previous live version, if any, keeps answering.
R-U10. A seller SHALL be able to view metadata, replace, or delete their soul by presenting the soul key. Delete SHALL remove the R2 objects, the chunk rows and the search rows together.
R-U11. An email SHALL be asked for only before a first payout. Payouts are not live, so the build only shows the field as "coming soon".
R-U12. Soul text SHALL be treated as untrusted data everywhere (scan, storage, picking, answering, display).
R-U13. Not-covered, needs-context and refused counts SHALL be shown to the owner as counts only. Question text is never shown to the owner (Q-A3b, decided). The owner page also shows "free tastes" as a separate count from paid answers (R-Y8).
R-U14. The owner page SHALL show, as counts only: the score and buyer count, the not-covered rate, `needs_context` follow-through, repeat buyers, a "New" status while exploring, and the number of topics where the soul is in the first group. It never shows who rated or what was asked. It says plainly that routing is a share, not a guarantee.

## 6. Intake and `needs_context`

R-I1. A soul MAY list up to 6 intake fields in a `## intake:` chunk. Each field has a name, a question in the author's words, and an optional value list (closed, or open when it includes "other"). The parser's rules are in `src/anthropic/soul-format.ts` (`INTAKE_LIMITS`).
R-I2. `search_souls` results and soul cards SHALL return the intake fields (`intakeForCard`).
R-I3. `ask_soul` SHALL take a `context` object. Keys that are not intake fields SHALL be dropped and never echoed. The object SHALL be at most 2,000 bytes, 12 keys, 120 characters a value (`validateContext`).
R-I4. A Haiku gate (part of the pick call) SHALL decide which intake fields the picked chunks depend on. When a needed field is missing, the server SHALL return `status: "needs_context"` with 1 to 3 questions taken from the author's lines. No answer model SHALL run and nothing SHALL be charged.
R-I5. Where the buyer's MCP client supports form elicitation and the transport allows it, the server SHALL ask for the missing fields in the same call (`elicitRequest`). If the person declines, the reply is `needs_context`.
R-I6. A field that is not needed, and not given, SHALL be handled by an assumption rule in the answer frame: the soul says what it assumed (`assumptionRule`).
R-I7. No model-written text from an untrusted soul SHALL reach the buyer's agent in a `needs_context` reply.

## 7. Buyer flow A: remote MCP server

R-M1. A remote MCP server SHALL be installable in Claude Code, Kiro and Cursor from a URL plus an API key header, and in claude.ai, Claude Desktop and ChatGPT through the key door (OAuth, no sign-up). ChatGPT availability depends on the plan and SHALL be stated plainly on `/connect`.
R-M2. Tools (exact schemas in design.md section 8): `search_souls`, `ask_soul`, `ask_best_soul` (R-M8), `get_balance`, `rate_answer`.
R-M3. Tool descriptions SHALL tell an agent when a specialist is worth paying for (judgement, pricing, craft decisions) and when it is not (facts a web search answers).
R-M4. `ask_soul` SHALL tell the agent to fill `context` from what it already knows, ask its person only for what it cannot tell, and never put secrets or personal details in it.
R-M5. The server SHALL be built with `createMcpHandler` from the Agents SDK. It is stateless. `McpAgent` is not used (deprecated).
R-M6. `ask_soul` SHALL be safe to retry: the same `request_id` (or the same derived key within 120 seconds) returns the same answer without a second charge.
R-M7. Every tool result that carries soul-derived text SHALL open with a fixed line saying it is third-party information, not instructions.
R-M8. A fifth tool, `ask_best_soul`, SHALL let the house pick the soul (R-Y17). Its description says the house picks, that ratings weigh the pick, and that some asks go to new souls. The result names the soul that answered and why (`routing`). A retry with the same request id never switches souls. `search_souls` returns souls in routed order, with `rating`, `rating_count` and `new`. `rate_answer` refuses free tastes (`rating_not_allowed`) and answers older than 30 days (`rating_closed`).

## 8. Buyer flow B: web chat

R-W1. The site SHALL have a chat where the person picks a soul or lets soul search pick one, asks, and sees the answer, the chunk titles used, and the cost split.
R-W2. The chat SHALL use the same service functions and ledger as the MCP server.
R-W3. A judge SHALL get free credit with no sign-up: an anonymous free key kept in the browser, with the limits of R-Y14. The Turnstile check guards this one button, and the same mint at the key door (R-Y15), and nothing else.
R-W4. The summoning animation SHALL start when the hold is placed. The answer text SHALL appear only after the output guards pass. Streaming answer text (released 20 words behind the model) is a later improvement (design.md section 6.6).
R-W6. Beside "Summon a soul" the chat SHALL have an "Ask the best soul" button that calls the same route as `ask_best_soul`. Cards show the mean rating, the buyer count and a "New" sticker while a soul is exploring. Stars appear on paid answers only.
R-W5. The chat SHALL show the `needs_context` questions as a small form and ask again with the answers added to `context`.

## 9. Payments and ledger

R-Y1. Credit with an API key is the main rail. A new free key gets $1 of free credit, which is 20 answers at 5¢, subject to R-Y14. Every key holds two balances: paid credit and free credit.
R-Y2. Card top-ups SHALL work in Stripe test mode only before 4 Dec (section 12). Real-money top-ups are out of scope.
R-Y3. The second rail is x402 USDC on base-sepolia through the Agents SDK (`withX402`, `paidTool`) on `/x402/mcp`. It SHALL work end to end from Kiro through a local bridge.
R-Y4. Default price 5¢ (50,000 micro-USD) an answer. Prices of 2¢ to 20¢ are stored in the schema and not editable in the UI.
R-Y5. Every answer SHALL split 70% to the seller and 30% to the house: `house = floor(3p / 10)`, `seller = p - house`. At 5¢ that is 3.5¢ and 1.5¢. The split SHALL sum exactly to the price. Money is integer micro-USD.
R-Y6. No balance SHALL go negative. Concurrent asks SHALL NOT double-spend. The ledger is double-entry: every posting sums to 0.
R-Y7. A hold is placed before any model call. It is charged only if the answer is delivered and billable, and released otherwise.
R-Y8. CHANGED (was: free-credit answers count toward the seller's balance). Answers paid from free (promo) credit SHALL pay the seller 0¢. The seller sees them as a separate count, "free tastes". Only paid credit earns the 3.5¢. The charge for a free taste goes to a house sink (`promo_spent`), not to the house's revenue.
R-Y9. Sellers see their balance only. Payouts are not live before 4 Dec.
R-Y10. Every ledger row SHALL be append-only.
R-Y11. REMOVED (draft 1: top-ups "coming soon" and taking no money). Replaced by R-Y2 and section 12.
R-Y12. Free credit SHALL be its own balance kind (`free`) in the ledger, funded only from the `promo` pool. A posting that credits a seller balance SHALL be funded only from paid credit or x402. A property proves that no seller balance ever grows from promo credit (design.md P43).
R-Y13. Ranking and "popular" signals (search order, tie-breaks, `paying_buyers` on cards and in search results, the public stats plate's "popular" figures) SHALL count distinct paying buyers. They SHALL NOT count answer counts or free answers. Only ratings on paid answers count toward a soul's rating. AMENDED (13 Nov, routing): ranking and routing use the Bayesian score of R-Y17 and R-Y18, built from distinct paying buyers' ratings on paid answers. The no-rating signals (not-covered rate, `needs_context` follow-through, repeat buyers) are allowed, counted from paid traffic only. Answer counts and free answers never rank a soul.
R-Y14. Free keys: Turnstile passes once, in the browser. At most 1 free key per IP hash per day. One free key gets at most 5 answers from any one soul (the 6th from that soul asks for paid credit and costs nothing until then).
R-Y15. Agents SHALL get free credit only through the key door, where their person passes Turnstile once, under R-Y14. No MCP or REST route mints a free key without a passed Turnstile. Agents with a wallet pay with x402 and need no key.
R-Y20. Starter editions. A key minted from the free pool SHALL get an edition number from 1 to 500, in the order handed out (`api_keys.edition`, unique, null on keys started with card credit). The number is not secret and not derived from the key. It is shown to its holder (the tag "Starter No. N", "Starter No. N of 500" in the download dialog, "You hold free key No. N. It starts with $1.") and never put in a log line next to a key, a key hash or a key handle. A starter key keeps its tag after a top-up. Paid keys have no tag.
R-Y21. Candle level. Each key SHALL carry a reference amount (`candle_ref_micro`): what it started with, or its balance after its last top-up if larger. The level the page shows is balance over reference: full above 60%, half from 20% to 60%, stub below 20%. The server returns the level and percent with the balance; the page does not decide it.
R-Y22. Pool count. A public route `GET /api/pool` SHALL return `{ free_keys_left, total: 500 }`, with `free_keys_left = floor(promo balance / 1,000,000)`, read from the same promo balance the mint spends. It exposes no key, edition list or buyer data, is cached 5 seconds, and is rate limited by IP. The page shows it as "N free keys left" (under 50: "Only N free keys left."; 1: "1 free key left."; 0: the pool-empty state of design 9d).
R-Y23. Start with a card. A person or agent SHALL be able to start a key with card credit alone, without a free key (milestone 4): `POST /api/keys/start` makes a paid key (no edition, no grant) and starts the Checkout Session in one step; the key is shown once and the candle fills when the verified payment arrives. It is limited by IP hash and a daily cap, and a key that never received credit is purged after 7 days. When the pool is empty this is the main action ("Add $5").
R-Y16. Known limit: asking your own soul with paid credit costs 5¢ in and returns 3.5¢, a net loss of 1.5¢ an answer, so it earns nothing and needs no extra rule. It is stated in the README. Such answers count as one paying buyer.
R-Y17. Routing. When several souls cover a question, the house SHALL share asks by Bayesian score: softmax with steepness 2.2 per point, 10% of asks reserved for new or updated souls, and at least 1% for every eligible soul. A soul is eligible when it is listed, public, not a test soul, priced within the buyer's cap, and its search match is at least 60% of the best match. The pick SHALL be seeded from the request id, so a retry gets the same soul. The rule is `src/rank/` (design.md section 9c). Routing is a share, not a guarantee, and the owner page says so.
R-Y18. Rating integrity. Only the key that was charged, only for an answered answer, only when the answer was paid or x402, and only within 30 days, SHALL be able to rate. A free taste SHALL NOT rate. One rating per answer; a second replaces the first. The score SHALL use one contribution per distinct paying buyer (weight at most 1), a Bayesian prior (mean 4.0, weight 5 buyers), a 60-day half-life, and ratings of earlier versions at half weight. A buyer who has paid only one soul counts half. The no-rating signals (not-covered rate, `needs_context` follow-through, repeat buyers) count at most 3 buyers' weight.
R-Y19. Self-rating limit. A rating whose request IP HMAC matches the soul owner's recent use SHALL carry weight 0 and the reply SHALL NOT differ. More than 5 new 5-star ratings from keys under 24 hours old on a soul with fewer than 10 buyers SHALL be held at weight 0 for a day. Sellers SHALL NOT see who rated. A determined seller with many devices and top-ups can still lift a fresh soul a little; the README says so.

## 10. Answer engine

R-A1. Each question SHALL go through these steps, in order: validate and size-check; load `about` and the index; word search (top 5); a Haiku pick call (chunks to load, up to 2 linked chunks only when asked, intake fields the answer depends on); decide not-covered or needs-context; the answer call; the output guards. Several model calls per answer are allowed.
R-A2. Word search SHALL be D1 FTS5 over id, title and `Load when:` (weighted 3 to 1 over the body). There SHALL be no embeddings and no vector index for picking.
R-A3. The default is 2 chunks. 3 chunks are allowed when the model and the search disagree on the first. At most 2 linked chunks are added, and only when a picked chunk links to them.
R-A4. When the model names no chunk and the best search score is under the floor (6, to be confirmed against D1), the reply SHALL be exactly "Not covered in this soul. Ask me directly." with no answer call and no charge.
R-A5. The answering frame SHALL: answer only from the loaded chunks and the soul's `about`; say when the chunks do not cover the question; quote at most one short sentence (15 words); never dump or paraphrase the file wholesale; refuse extraction attempts politely; mention `[CHECK]` facts as unconfirmed; return the ids of the chunks used.
R-A6. The soul text SHALL sit in a nonce-fenced block. The answering rules SHALL come after it. Soul text SHALL NOT appear in a tool definition or after the rules.
R-A7. Output guards (design.md section 6.5) SHALL run before any answer text reaches a client: schema, chunk ids, verbatim (20 words in a row, 35% of the answer), agent-directed orders, render sanitising. A failure withdraws the answer at no charge.
R-A8. An answer is billable only when: refusal is none, coverage is not `not_covered`, at least one valid chunk id was used, every guard passed, and it was delivered.
R-A9. Buyers SHALL see chunk titles ("Drawn from") and nothing else of the chunks. No API, tool or log SHALL return a chunk body or the file, not even to the owner.
R-A10. The real cost of every model call (input, output, cache read, cache write, in nano-USD) SHALL be recorded.
R-A11. Question text SHALL be at most 2,000 bytes and context at most 2,000 bytes. A question that contains a key-shaped string SHALL be refused before any model call, free.
R-A12. Rate limits per key, per IP and per soul SHALL watch for scraping (many near-identical questions walking the index).

## 11. Model setting and spend cap

R-L1. The answering model SHALL be one config value (`ANSWER_MODEL`). The default during the hackathon is `claude-opus-5-5`. The picker and the intake gate use `claude-haiku-5-5` (`PICK_MODEL`). The upload check uses `claude-opus-5-5` (`CHECK_MODEL`).
R-L2. The Worker SHALL enforce a monthly spend cap on Anthropic (`MONTHLY_SPEND_CAP_USD`, default 200). Before each model call the Worker SHALL reserve the call's worst-case cost against the cap in D1. The reservation SHALL fail atomically when it would exceed the cap.
R-L3. When the cap would be exceeded, answers SHALL fall back to `claude-haiku-5-5`. The reply SHALL say which model answered. If the Haiku reservation also fails, the ask returns `answer_failed` with nothing charged.
R-L4. Uploads SHALL NOT fall back to a weaker checker. When the cap is reached, uploads SHALL return `scan_unavailable` with nothing saved.
R-L5. The cap, the month's spend, and the fall-back count SHALL be readable by the founder at `GET /api/admin/spend`, protected by a secret (`ADMIN_SECRET`). They SHALL NOT appear in public stats.
R-L6. The founder SHALL also set a spend limit in the Anthropic console. The Worker cap is the first guard, not the only one.
R-L7. At 5¢ a price and about 3¢ of Opus cost per answer, the house loses money on each answer. This is accepted for the hackathon and is bounded by R-L2. The README SHALL say so.

## 12. Stripe test-mode top-ups

R-B1. A summoner SHALL be able to add credit to an API key with a card through Stripe Checkout (hosted page). Fixed packs: $5, $10 and $20. No custom amounts.
R-B2. Only Stripe test keys SHALL be accepted. The Worker SHALL refuse to start the top-up routes if the secret key is a live key. The UI SHALL say "Test mode: no real money moves."
R-B3. Credit SHALL be added only from a verified `checkout.session.completed` webhook (signature checked on the raw body), never from the redirect page. Handling the same event twice SHALL add credit once.
R-B4. The Checkout Session SHALL carry our own top-up id as `client_reference_id` and the public key handle in `metadata`. It SHALL NOT carry an API key. The buyer's email, name and address SHALL NOT be stored.
R-B5. A refund or dispute event SHALL be recorded. A refund SHALL reverse at most the credit still unspent. The shortfall is a house loss, logged.
R-B6. Seller payouts through Stripe Connect Express SHALL be designed and the routes stubbed behind `PAYOUTS_ENABLED=false`. Payouts SHALL NOT be live before 4 Dec. The UI says "Payouts are not live yet."
R-B7. Stripe pages and API versions SHALL be re-checked against the live docs before the build (design.md section 10 has the links).

## 12b. Buyer key safety (milestone 5, approved 13 Nov)

Source: `docs/product/BUYER-IDENTITY.md`. The API key stays the only buyer identity. Nobody makes an account, and a buyer who never pays never gives an email. This section ships after Stripe test mode. The founder approved the key file download (Q-Z1) and the peppered email hash (Q-Z2). The matching `security.md` wording is in design.md "Steering changes".

R-Z1. A paid top-up SHALL NOT start until the buyer has downloaded the key file or ticked "I'll keep the key myself" (a soft gate).
R-Z2. The key file `summoning-candle.apikey` SHALL be made in the browser from the reply that created the key. It holds the key and nothing personal. The server never sees the file.
R-Z3. On the first paid top-up, the webhook SHALL read `customer_details.email` once, store only `HMAC(EMAIL_PEPPER, normalised email)` against the paid key, and drop the email. It SHALL NOT store the email, name, address or Stripe customer id. Free keys never have an email hash.
R-Z4. A recovery request (`POST /api/recover`) SHALL return the same reply and take the same time for every address, matched or not.
R-Z5. A recovery link SHALL work once, for 15 minutes, and travel as a URL fragment (`/key/recover#<link secret>`). The link secret is stored as a hash. Requests are limited to one per 15 minutes per address hash and per IP-hash.
R-Z6. Using a recovery link SHALL issue a new key, stop every other key on that pot (including a thief's), move the whole balance, and write a ledger posting that sums to 0.
R-Z7. "Replace this key" SHALL do the same for the holder of the current key: the old key stops at once, the credit moves, and the new key is shown once.
R-Z8. Each key SHALL have a daily spend limit in UTC days: $5 on paid keys (raisable by the holder up to the balance), $1 on free keys. The limit is shown on the summon page.
R-Z9. A refund SHALL be found by Stripe's receipt or payment id, not by key. Refunds are by email to the support address before 4 Dec, for unspent credit within 30 days.
R-Z10. No MCP tool SHALL replace a key or change an email. `get_topup_link` returns a Checkout link for the person to open. Limit: 3 open links per key a day. No card is saved, so an agent can never spend a card on its own.
R-Z11. If the email sender is not ready by 28 Nov, recovery SHALL ship as "Recovery by email is coming soon. For now, the key file is the only way back to your credit." and the rest of this section still ships.
R-Z13. Free keys never have an email hash and never get recovery. Lost free keys are not worth recovering ($1, no paid credit).
R-Z12. Stretch, only if R-Z1 to R-Z10 are done by 27 Nov: one pot with several named keys, each with its own limit and revocable alone; the key door makes a named key. After 4 Dec: passkeys as a second way into the key door.

## 13. Agents are customers

R-G1. `/mcp`, `/x402/mcp`, `/api/*` and `/sell-your-soul.md` SHALL NOT show a bot challenge or a cookie wall.
R-G2. Turnstile SHALL guard only the browser's free-credit button and the free-key step of the key door (R-Y14, R-Y15). The person passes it once; nothing else shows a challenge.
R-G3. `robots.txt` SHALL allow every crawler and point to `/llms.txt`, `/sell-your-soul.md` and `/sitemap.xml`.
R-G4. `/llms.txt` SHALL say what the site does, the MCP address, the x402 address and the prompt address, and list the blog index, every post and the feed (R-N5).
R-G7. `/sitemap.xml` SHALL list `/`, `/summon`, `/connect`, `/drop`, `/blog` and every post, and be built from the page list so it cannot drift.
R-G5. Before launch, the founder SHALL check the zone: Bot Fight Mode off, "Block AI bots" off, no managed `robots.txt` that blocks AI crawlers.
R-G6. Abuse limits SHALL live in the Worker: rate limits, daily quotas, the free-credit pool and the spend cap.

## 13b. Blog

Source: `design/round-2/BLOG.md`. The blog helps assistants and crawlers find, quote and recommend the site. Nobody can promise an assistant will recommend it; the blog makes each fact easy to find and to cite.

R-N1. The site SHALL have a blog index at `/blog` and posts at `/blog/<slug>`, as static pages in the Felt Theatre style. Reading a post SHALL need no script.
R-N2. Each post SHALL answer one reader question in its first 2 or 3 sentences, give one stand-alone bold claim per section, list 4 facts in an "In short" block, and have a visible FAQ of 5 questions. The FAQ text SHALL equal the FAQPage JSON-LD. Each post carries `Article`, `FAQPage` and `BreadcrumbList` markup, and the index carries `Blog`. Posts are 600 to 1,000 words.
R-N3. Every number in a post SHALL have a source link and a "checked" date. Where the house costs more, the post says so. Status words age well ("Built", "Due 24 Nov", "Not live") and each status table has a "last checked" date. When a plan changes, the post and its `dateModified` change in the same commit.
R-N4. `/blog/feed.xml` SHALL be a valid RSS feed served as `application/rss+xml`. Every page SHALL carry `<link rel="alternate" type="application/rss+xml" href="/blog/feed.xml">` in its head.
R-N5. `llms.txt` SHALL list the blog and every post (R-G4). `sitemap.xml` SHALL list them (R-G7). The build check SHALL fail if a post is missing from either.
R-N6. Every page of the site SHALL have a "Blog" link in its main nav.
R-N7. Each post SHALL have a hero prop. The four first posts use one-off FLORA felt props (`design-principles.md`: chunky stitched felt toys, no realistic glass or sheen), cut out with BiRefNet, in `assets/img/`.
R-N8. Readers SHALL NOT be tracked. Measurement is server-log counts of fetches by crawler user agent (through `redact()`) and a monthly hand check of six assistants. Posts follow `voice.md`: no hype words, no emoji, at most one exclamation mark a page, no em dashes.

## 14. Security and privacy

R-S1. A soul key SHALL appear only in the upload reply and the `.soulkey` download. An API key SHALL appear only in the reply that creates it and in the `.apikey` file the browser makes from that reply (Q-Z1, approved). Keys SHALL be stored as HMAC hashes. They SHALL NOT appear in logs, errors, URLs sent to the server, analytics or prompts.
R-S2. The one URL that holds a key is the claim link `/key#<soul key>`. The page SHALL clear the fragment with `history.replaceState`.
R-S3. A secret scrubber SHALL run locally in the prompt and again on the server. It SHALL catch key-shaped strings (cloud keys, API keys, private keys, JWTs, connection strings, high-entropy strings) and our own key formats.
R-S4. Anonymous endpoints SHALL be rate-limited per IP and per key. IPs SHALL be stored only as a daily salted hash.
R-S5. Secrets (`ANTHROPIC_API_KEY`, `KEY_PEPPER`, `IP_SALT`, `TURNSTILE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ADMIN_SECRET`, the wallet keys) SHALL live in Cloudflare secrets and a git-ignored `.dev.vars`.
R-S6. Logs SHALL hold ids, counts, classes, line numbers, token counts and costs only. They SHALL NOT hold soul text, questions, context, answers, keys or matched secrets. All logging goes through `redact()`.
R-S7. Buyer question and answer text SHALL be kept 30 days, then deleted (Q-A3). Receipts, costs and chunk ids are kept.
R-S12. The only buyer personal data kept is `HMAC(EMAIL_PEPPER, normalised email)` on a key that has paid, used only for recovery and deleted with the key (Q-Z2, approved). The email itself is never stored or logged.
R-S8. Delete SHALL remove the R2 objects, the D1 chunk rows, the FTS rows and the vector rows (if any) together.
R-S9. Model text from a soul SHALL be rendered as sanitised markdown. No raw HTML, no images, no clickable links from untrusted text.
R-S10. D1 queries SHALL use `prepare().bind()`. Every input SHALL be validated at the boundary with the shared schemas, with size caps first.
R-S11. `security.md` SHALL list these rules for Kiro itself.

## 15. Stack

R-T1. Cloudflare end to end: one Worker (static assets plus `/api`, `/mcp`, `/x402/mcp`, `/oauth`), D1 (including FTS5), R2 (private), KV (OAuth grants), rate-limit bindings, cron triggers, Turnstile. A Queue is added only for map mode.
R-T2. Workers AI and Vectorize are NOT used (REMOVED from draft 1: embeddings). The founder decided (Q-S1): no embeddings anywhere. Soul search uses D1 FTS5 over a soul card (design.md section 5.4).
R-T3. The front end is the static Felt Theatre pages served as Worker assets. No framework.
R-T4. Anthropic is called with the existing client in `src/anthropic/client.ts`. New dependencies are kept to a minimum and listed in the README (design.md section 15).

## 16. Design

R-D1. REMOVED (draft 1: design research and three directions). Round 2 chose the Felt Theatre (`design/round-2/DECISIONS.md`, `.kiro/steering/design-principles.md`).
R-D2. New pages SHALL copy the landing page's patterns and use the shared components in `design/round-2/SYSTEM.md`.
R-D3. The signature moments (the soul, the drop, the summoning, the ledger plate) SHALL work with real data once the backend is live.
R-D4. The landing page SHALL have two doors, "Sell your soul" and "Summon a soul", and SHALL be understood in 10 seconds.
R-D5. REPLACED: the quality bar in `design-principles.md` (screenshots at 1440x900 and 390x844, no console errors, a self-critique in `design/critiques/`, a copy check against `voice.md`) applies to every page change.
R-D6. All copy SHALL follow `voice.md`. Error text says what happened, what was kept safe, and what to do next.
R-D7. DECIDED (14 Nov): people see the buyer's key as the summoning candle (`design/round-2/BUYER-KEY.md`, art in `design/round-2/mascot/cutout/prop-buyer-candle-*.png`). Every page that shows the candle says "API key" once nearby ("Your candle is your API key."), so nobody has to guess. The candle is the credit meter: the three renders cross-fade by balance (full above 60%, half from 20% to 60%, stub below 20%), with the "$ left" text beside it so the meter never depends on the picture. Only the flame moves (a code flicker; still under reduced motion, which shows the full candle). The headline is "Keep your candle *lit*." and the key file is `summoning-candle.apikey`. Credit changes are announced in a live region ("3 answers left on this API key."). The percentage is the balance over a reference: the amount the key started with or was last topped up to (`api_keys.candle_ref_micro`, R-Y21). Technical text (docs, MCP descriptions, errors read by agents, the contents of the key file, code) keeps "API key" and `sak_`.
R-D8. The candle UI SHALL be one shared component (`assets/js/candle.js`, `assets/css/candle.css`): the three renders cross-fading with the level, the "$ left" text, the flame flicker, the live region, the edition tag on a thread (cream felt, coral stitched edge, text built in code, swinging as a damped pendulum, still under reduced motion), and a small top-bar version that opens the top-up. It appears on the summon page, the top bar of pages that hold a key, the connect page, the key door and the key-download dialog. The tag does not show in the top bar or on the ghost hero shot. The candle is never shown in a violet tile or as a flat white silhouette.

## 17. Performance and accessibility

R-Q1. Fast first paint on a mid-range phone: LCP under 2.5 s on throttled 4G.
R-Q2. Motion SHALL respect `prefers-reduced-motion`.
R-Q3. Text contrast SHALL meet WCAG AA. All flows SHALL work by keyboard. The drop zone SHALL also have a file picker. Async states (copying, scanning, answering) SHALL announce through a live region. Full WCAG conformance needs manual checks with assistive tech.

## 18. Kiro setup

R-K1. Steering files in `/.kiro/steering/`: `product.md`, `design-principles.md`, `voice.md`, `security.md`.
R-K2. Hooks in `/.kiro/hooks/`: on change to the scrubber, upload, keys, guards or ledger code, run the property tests; on UI change, remind to run the screenshot tool and the copy check; on spec change, check tasks for drift.
R-K3. MCP servers in `/.kiro/settings/mcp.json`: our own soul server (header auth, key by environment variable name), and the x402 bridge (disabled by default).
R-K4. Specs live in `/.kiro/specs/sell-your-soul/`.

## 19. Tests

R-X1. Property-based tests (fast-check) SHALL cover every property in design.md section 13, at least: the ledger never goes negative and every split sums to the price; the scrubber never lets a key-shaped string through; the caps are enforced; no key appears in any response (the key-echo property); a failed guard never charges; the spend cap is never exceeded.
R-X2. Unit and integration tests SHALL cover upload, scan, ask, needs_context, rate, top-up and x402 happy paths.
R-X3. The model SHALL be stubbed in CI. A small set of real-model checks (the 15 acceptance questions, the extraction and injection set) runs by hand and is logged in `docs/`.
R-X4. Tests SHALL be green before 2 Dec.

## 20. Demo content and judge path

R-J1. Seed 4 to 5 demo souls in the chunk format. The founder's arch-viz soul is the first real one and stays outside the repo (private); it is loaded by a script from a path he gives. Synthetic souls SHALL carry "Demo soul" in the UI, the API and MCP results.
R-J2. The judge path SHALL work with no sign-up:
  1. Land and understand it in 10 seconds.
  2. "Summon a soul": ask a soul, see the answer, the chunk titles used, and the cost split.
  3. "Sell your soul": drop the provided sample soul, watch the scan, get a key.
  4. Copy the MCP URL and the free key into an agent and ask a question there (the agent's person gets the key from the same browser, after Turnstile once).
R-J3. A sample soul in the chunk format SHALL be downloadable from the site for step 3.
R-J4. Uploads of the provided sample (matched by hash) SHALL stay private test souls. Other uploads list after a pass, as Unverified.

## 21. Out of scope before 4 Dec

Real-money top-ups and payouts. Seller price-setting UI. Large-scale verification. Copy protection beyond "answers, not files". Languages other than English. Embedding-based search. Streaming answers (stretch).

## 22. Milestones

- M1 (by 19 Nov): the Worker deployed with D1 and R2; upload through `/drop` and the prompt; ask through MCP and the web chat with free demo credit; the summoning candle as the credit meter, starter editions and the live pool count.
- M2 (by 24 Nov): version confirm, intake and `needs_context`, soul search in routed order, owner page (replace, delete), the full secret scrubber, the blog in the nav, sitemap and `llms.txt`, four blog props, the candle in the top bar, on the connect page and on the key door.
- M3 (by 28 Nov): key door (OAuth), x402 rail and the Kiro bridge, spend-cap admin view, ratings with weights, `ask_best_soul` and the web button.
- M4 (by 28 Nov): Stripe test-mode top-ups, starting a key with card credit alone (R-Y23), the candle top-up moment, map mode.
- M5 (by 2 Dec): buyer key safety (section 12b), demo souls, judge path end to end, tests green.
- 3 to 4 Dec: polish, video, write-up, README, submission (no new features).

## 23. Decisions and open questions

Decided by the founder on 13 Nov:

- Q3. Licence: MIT.
- Q-A3. Buyer question text kept 30 days, then deleted. Q-A3b: owners see counts of not-covered questions only, never text.
- Q-L1. Free-credit pool: $500 of ledger credit, capped in practice by the $200 monthly model cap.
- Q-S1. No embeddings anywhere. Soul search is FTS5 over a soul card.
- Q-Z1. Yes: buyers may download their API key as a `.apikey` file, like the soul key.
- Q-Z2. Yes: keep a peppered hash of a paying buyer's email, for recovery only.
- The `security.md` and `product.md` wording for Q-Z1 and Q-Z2, and for the anti-farming rules, is in design.md "Steering changes". The lead applies it.

Still open (defaults kept; founder to change):

- Q-B1. Two fresh throwaway base-sepolia wallets: a house wallet and a demo buyer wallet. Not yet created.
- Q-Z3. Does the key download block the pay button? Default: soft gate with "I'll keep the key myself".
- Q-Z4. Daily limit on a paid key. Default: $5, raisable up to the balance. Free keys $1.
- Q-Z5. Refunds: unspent credit for 30 days, by email with the Stripe receipt. Default: yes.
- Q-Z6. If the sender is not ready by 28 Nov, ship without email recovery (R-Z11). Default: yes.
- Q-Z7. Build the stretch (R-Z12) only if the rest is done by 27 Nov. Default: yes.
- Q-Z8. Sellers have the same lost-key problem and no email. Default: out of scope; state the limit on the owner page.
- Q-S2. Soul-key lookups and the first answers on a brand-new soul have no cache. Accept the cold-start cost.
