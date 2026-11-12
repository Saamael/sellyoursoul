# Requirements: Sell Your Soul

Status: DRAFT 1, awaiting review. Date: 2026-11-12. Deadline: 2026-12-04 14:00 PST.

Tagline candidate: "Sell your soul. Keep your secrets."
One line: Web search reads websites. Soul search consults people.

## 1. Glossary

- Soul: a `soul.md` file that holds one person's distilled working expertise.
- Seller: a person who uploads a soul.
- Summoner: a person or agent who asks a soul a question.
- Soul key: a secret file that proves ownership of a soul. It is the only identity a seller has.
- API key: a secret string that a summoner uses to spend credits.
- Credit: prepaid balance. $1 = 20 answers at the default price.
- Answer: one paid reply from a soul.
- Scan: server-side checks that run before a soul is listed.
- Demo soul: a synthetic soul made for judges, always labelled as such.
- Ledger: the record of every credit move and every split.

## 2. Hackathon constraints (hard)

R-H1. All code SHALL be new, written in Kiro inside the submission period. Any pre-existing code or package SHALL be disclosed in the README.
R-H2. The repo SHALL be public, carry an open-source licence file (MIT proposed, see Q3), and commit `/.kiro` at the root. `/.kiro` SHALL NOT appear in any ignore file.
R-H3. A judge SHALL be able to open the app in a browser and complete the judge path with no account and no files of their own.
R-H4. A demo video under 3 minutes and a write-up of how Kiro was used SHALL ship by 4 Dec.
R-H5. The project SHALL show visible use of specs, steering files, hooks, MCP servers and property-based tests.

## 3. Seller prompt

R-P1. The repo SHALL contain `prompts/sell-your-soul.md`, a single prompt the seller pastes into their own AI agent.
R-P2. The landing page SHALL show that prompt with a Copy button. Copy SHALL work by keyboard and touch.
R-P3. The prompt SHALL make the agent do these steps, in order:
  1. Find material: Claude Code (`~/.claude/projects`), Codex (`~/.codex/sessions`), Kiro, Cursor, Hermes histories, notes folders, or a chat export zip the user points to.
  2. Tell the user which sources it found and ask before reading any.
  3. For server-held chats (ChatGPT app, Claude app), ask the user to drop a data export in a folder, and also use the app's memory.
  4. Extract expertise only: judgment, techniques, rules of thumb, mistakes and fixes, prices and time estimates, tool choices with reasons, taste. Skip anything personal.
  5. Strip secrets locally, before anything leaves the machine: people and client names, emails, phones, addresses, internal company details, API keys, tokens, passwords, connection strings. Use neutral placeholders.
  6. Judge if a soul is worth selling. If the material is thin, say so kindly and stop. No padding.
  7. Ask 3 to 5 sharp interview questions where answers add the most value.
  8. Write `soul.md` in the fixed format (see 4).
  9. Show the result and ask for approval. This is the consent step. No upload without a yes.
  10. Upload with one HTTPS POST. Save the returned soul-key file next to `soul.md`. Tell the user where it is.
R-P4. Fallback: if the agent cannot make network calls or the user declines, the prompt SHALL say: "Open <site>/drop and drag your soul.md onto the page."
R-P5. The prompt SHALL NOT ask the user to sign in, create an account, or use a third-party login.
R-P6. The prompt SHALL be tested by hand against at least two agents (Claude Code and one other) before 19 Nov for v1 and again at the end.

## 4. Soul format

R-F1. `soul.md` SHALL have YAML frontmatter: `domain`, `sub_domains[]`, `years`, `languages[]`, `tools[]`, `bio` (short, in the seller's words).
R-F2. After the frontmatter, the file SHALL have named sections of knowledge. The exact section set is fixed in design.md.
R-F3. Size budget: target 20K to 30K tokens. The server SHALL reject any soul over 80K tokens. Uploads over the limit return a clear error.
R-F4. The format SHALL be machine-checkable by a schema, and the schema SHALL be shared by the scanner and the tests.

## 5. Upload, scan and trust

R-U1. `POST /api/souls` SHALL be anonymous, rate-limited, and size-limited. It SHALL return `soul_id`, the secret soul key, and a claim link.
R-U2. `/drop` SHALL accept the same upload by drag-and-drop AND by a file picker, and SHALL return the key file as a download.
R-U3. Before listing, the server SHALL run a scan:
  - personal data and secrets (second pass after the local one);
  - prompt injection;
  - quality and originality score (a Haiku judge);
  - domain tagging;
  - embeddings for search.
R-U4. A soul that fails the secrets scan SHALL NOT be listed. The response SHALL say what class of problem was found, never echo the secret.
R-U5. New souls SHALL start as `unverified`. The UI SHALL show status honestly (unverified, verified, demo). Verification rules are out of scope beyond showing the field.
R-U6. A seller SHALL be able to view, replace, or delete their soul by dropping the key file on the site. Delete SHALL remove the R2 object and the vectors.
R-U7. An email SHALL be asked for only before a first payout, for recovery. Payouts are disabled, so the hackathon build only shows the field as "coming soon".
R-U8. Soul text SHALL be treated as untrusted data everywhere (scan, storage, answering, display).

## 6. Buyer flow A: remote MCP server

R-M1. A remote MCP server SHALL be installable in Claude, ChatGPT, Kiro and Cursor from a URL plus an API key.
R-M2. Tools:
  - `search_souls(question, limit)`: ranked by embedding similarity between the question and each soul's domains and summary. Returns name, domain, price per answer, rating, verified status.
  - `ask_soul(soul_id, question, context)`: returns the answer, the sections drawn on, and the cost.
  - `get_balance()`.
  - `rate_answer(answer_id, rating, note)`.
R-M3. Tool descriptions SHALL tell a buyer's agent when a specialist is worth paying for (domain judgment, pricing, craft decisions) and when it is not (facts a web search answers).
R-M4. `ask_soul` SHALL tell the agent to pass only the context the soul needs.
R-M5. The server SHALL be built on the Cloudflare Agents SDK.

## 7. Buyer flow B: web chat

R-W1. The site SHALL have a chat where the user picks a soul or lets soul search pick one, asks, and sees the answer, the sections used, and the cost split.
R-W2. The chat SHALL use the same backend and ledger as the MCP server.
R-W3. A judge SHALL get free demo credit with no sign-up (an anonymous demo key stored in the browser).
R-W4. The answer SHALL appear as designed in the "summoning" moment, and SHALL stay readable and fast (first words visible within the model's first-token time plus 300 ms of animation).

## 8. Payments and ledger

R-Y1. Main rail: credits with an API key. A new key gets $1 free = 20 questions at 5 cents.
R-Y2. Top-ups SHALL be shown as "coming soon" and SHALL NOT take money.
R-Y3. Second rail: x402 USDC on base-sepolia via the Cloudflare Agents SDK (`withX402`, `paidTool`). It SHALL work end to end from Kiro in the demo.
R-Y4. Default price 5 cents per answer. Prices of 2 to 20 cents are stored in the schema but not editable in the UI.
R-Y5. Every answer SHALL split 70% seller, 30% platform. Splits SHALL sum exactly to the price (integer micro-units, no floats).
R-Y6. No balance SHALL go negative. Concurrent asks SHALL NOT double-spend.
R-Y7. Sellers see their balance only. Payouts are disabled.
R-Y8. Every ledger row SHALL be append-only.

## 9. Answer engine

R-A1. Model: `claude-haiku-5-5` through the Anthropic API, with adaptive thinking (effort parameter). Prices: $0.10 input / $0.50 output per million tokens for prompts up to 100K tokens; 5x above. Model id and prices SHALL be config values. (Q1 resolved 2026-11-12.)
R-A2. Each soul SHALL sit in a cached system prompt. Each request SHALL stay under 100K tokens (above that, rates are 5x).
R-A3. Target cost per answer: about half a cent. The real cost of every call (input, output, cache read, cache write) SHALL be logged.
R-A4. The answering frame SHALL:
  - answer only from the soul plus general knowledge;
  - say when the soul does not cover the question;
  - quote at most a short line of the soul;
  - never dump or paraphrase the file wholesale;
  - refuse extraction attempts, politely;
  - label every answer as coming from that soul.
R-A5. The frame SHALL treat the soul as untrusted. The answer SHALL NOT carry instructions aimed at the buyer's agent. Output SHALL be checked for such text.
R-A6. The soul file and the soul key SHALL NEVER be downloadable or returned by any API.

## 10. Security and privacy

R-S1. A soul key SHALL appear only in the upload response and the key-file download. It SHALL be stored hashed. It SHALL NOT appear in logs, errors, or any other response.
R-S2. API keys SHALL be stored hashed.
R-S3. A secret scrubber SHALL run locally in the prompt and again on the server. It SHALL catch key-shaped strings (cloud keys, tokens, JWTs, private keys, connection strings, high-entropy strings).
R-S4. Anonymous endpoints SHALL be rate-limited per IP and per key.
R-S5. Secrets SHALL live in Cloudflare secrets, never in the repo.
R-S6. `security.md` steering SHALL list these rules for Kiro itself.

## 11. Stack

R-T1. Cloudflare end to end: Workers (site and API), Durable Objects where per-soul or per-session state helps, Agents SDK (MCP and x402), D1 (souls, keys, credits, ledger), R2 (soul files), Vectorize plus Workers AI (embeddings).
R-T2. The front-end framework is chosen in design.md and justified by art needs (motion, WebGL, performance).

## 12. Design (summary; detail in design.md)

R-D1. design.md SHALL hold: at least 15 references from outside web design with one lesson each; three genuinely different art directions; a critique against the anti-average checklist; a recommendation. I SHALL stop for your pick.
R-D2. The chosen direction SHALL become a system: tokens, type scale, spacing, components, motion rules, sound policy (off by default), dark and light behaviour, mobile first.
R-D3. Four signature moments SHALL be designed and prototyped first:
  - the soul (WebGL wisp reacting to cursor and scroll);
  - the drop (file dissolves into the wisp, vessel seals, key appears);
  - the summoning (answer materialises);
  - the ledger (live counts, engraved-plate look).
R-D4. The landing page SHALL have two doors: "Sell your soul" and "Summon a soul". The product SHALL be understood in 10 seconds.
R-D5. Anti-average checklist (any fail means redo):
  - no centred hero with gradient blob and three cards;
  - no default Tailwind or shadcn look, no Inter-only type, no purple-to-blue gradient;
  - no cheap Halloween (drips, cartoon pumpkins, bats, cobwebs, orange and purple, spooky fonts);
  - no emoji icons, no stock illustrations, no generic glassmorphism;
  - motion has meaning; nothing bounces for no reason;
  - each page has one screenshot-worthy moment.
R-D6. After each UI milestone: screenshots at desktop and phone width via a browser MCP, scored against references, with a written list of what still looks average. Critiques SHALL be committed in the repo (`/docs/critiques/`).
R-D7. All copy SHALL follow `voice.md` (wry, literary, clear about what the product does).

## 13. Performance and accessibility

R-Q1. Fast first paint on a mid-range phone. Target: LCP under 2.5 s on throttled 4G, initial JS budget set in design.md.
R-Q2. The WebGL soul SHALL degrade to a static or CSS version when WebGL is missing or weak, and SHALL respect `prefers-reduced-motion`.
R-Q3. Text contrast SHALL meet WCAG AA on dark backgrounds. All flows SHALL work by keyboard. The drop zone SHALL also work with a file picker.
R-Q4. Sound SHALL be off by default.
(Full WCAG conformance needs manual checks with assistive tech; I will test what I can and say what I did not.)

## 14. Kiro setup

R-K1. Steering files in `/.kiro/steering/`: `product.md`, `design-principles.md`, `voice.md`, `security.md`.
R-K2. Hooks in `/.kiro/hooks/`:
  - on change to scrubber, upload or ledger code: run the property tests;
  - on UI change: regenerate screenshots and run the anti-average checklist;
  - on spec change: check tasks for drift.
R-K3. MCP servers in `/.kiro/settings/mcp.json`: a browser MCP for screenshots and critique; our own soul MCP server, used from Kiro in the demo.
R-K4. Specs live in `/.kiro/specs/sell-your-soul/`.

## 15. Tests

R-X1. Property-based tests (fast-check proposed) SHALL cover at least:
  - the ledger never goes negative, and every split sums to the price;
  - the scrubber never lets a key-shaped string through;
  - the size budget is enforced;
  - a soul key never appears in any response.
R-X2. Unit and integration tests SHALL cover upload, scan, ask, rate and x402 happy paths.
R-X3. Tests SHALL be green before 2 Dec.

## 16. Demo content and judge path

R-J1. Seed 4 to 5 demo souls. The founder's arch-viz soul is the first real one. Synthetic souls SHALL carry a visible "demo soul" mark in UI, API, and MCP results.
R-J2. The judge path SHALL work with no account:
  1. Land and understand it in 10 seconds.
  2. "Summon a soul": ask the arch-viz soul, see the answer, sections used, cost split.
  3. "Sell your soul": drop a provided sample `soul.md`, watch the scan and the vessel, get a key.
  4. Copy the MCP URL and a demo key into an agent and ask a question there.
R-J3. A sample `soul.md` SHALL be downloadable from the site for step 3.
R-J4. Judge uploads SHALL be flagged as test souls and SHALL NOT pollute the public list until they pass the scan (see Q6).

## 17. Out of scope before 4 Dec

Real-money top-ups and payouts. Seller price-setting UI. Large-scale verification. Copy protection beyond "answers, not files". Other languages than English.

## 18. Milestones

- 19 Nov: requirements; design research, three directions, your pick; soul animation prototype; seller prompt v1.
- 26 Nov: upload and scan; answer engine; MCP with credits and x402; landing and drop pages.
- 2 Dec: web chat; demo souls; judge path end to end; polish; tests green.
- 3 to 4 Dec: video, write-up, README, submission.

## 19. Open questions (your call)

Q1. RESOLVED: `claude-haiku-5-5` with adaptive thinking (see R-A1).
Q2. Accounts. Do you have a Cloudflare account (Workers Paid, $5/month, recommended: the free plan caps CPU at 10 ms per request, too little for scanning large souls), an Anthropic API key, and a base-sepolia wallet? Which can I assume?
Q3. Licence. MIT, or Apache-2.0?
Q4. Name. Keep "Sell Your Soul" as the working name and propose alternatives in design.md?
Q5. Domain. Do you own a domain, or do we ship on `*.workers.dev`? The seller prompt needs a stable URL.
Q6. Judge uploads. Should judge uploads go public after a passing scan, or stay private to the uploader? I suggest private-by-default with a "list it" toggle, so strangers cannot flood the demo.
Q7. Founder soul. Will you supply a real arch-viz `soul.md` by 26 Nov, or should I seed a synthetic placeholder until then?
Q8. Front end. I lean to Astro or plain Vite with hand-written WebGL (no heavy 3D library) to keep first paint fast. Any strong preference, such as React or Three.js?
Q9. RESOLVED: repo root is `C:\Users\turch\workspace\sell-your-soul` (local git; GitHub repo not created yet).
