# Backend design, round 1: brief for the three backend designers

Goal: design the backend of Sell Your Soul well enough to write the backend part of `.kiro/specs/sell-your-soul/design.md` and put it in front of the founder. Think, research and write. Do not build.

Three designers work in parallel. Each owns one area (below) and writes one document in `docs/backend/`. The lead merges them into design.md afterwards.

## Ground truth (read in this order)

1. `.private/founder-messages.md`, message 1: the founder's original brief, in the founder's own words. The founder says: "I already told at the beginning how I want it to work." Treat message 1 as the source of intent. Message 3 adds Claude Haiku 5.5 with adaptive thinking.
2. `.kiro/specs/sell-your-soul/requirements.md`: draft 1. Q1 and Q9 are resolved; Q2 to Q8 are still open.
3. `.kiro/steering/product.md`, plus `.kiro/steering/voice.md` for the wording of every error that a person or an agent reads.
4. `design/round-2/PAGES-BRIEF.md`: the screens and states the backend must serve (the summon states, the "Your soul" key page, receipts, the scan checklist).
5. `design/round-1/CONTENT.md`: the demo souls and data.

`.private/` is local-only and git-ignored. Never quote it into a file that will be committed beyond a short phrase.

## Rules for all three

- **Decided stays decided.** Anything decided in founder message 1 or in the requirements stays decided. If you think a decided point is wrong or risky, write it under "Risks to the brief", with evidence and an alternative. Do not change it yourself.
- **Ask only the founder's questions.** These are decisions that belong to the founder: money, accounts and services, policy, naming, and what judges see. Answer every technical question yourself.
  - Read Q2 to Q8 first. Do not repeat them, though you may sharpen one.
  - At most 4 questions each.
  - Each question has one line, 2 or 3 options, your recommended default, and what you will assume if there is no answer.
- **Verify current facts.** It is November 2026 and these SDKs move fast. For every fact that drives a decision (API names, limits, prices), cite the official docs or source code URL. If you cannot verify a fact, mark it "unverified".
- **Do not build.** No app code in the repo, no installs, no git, no accounts, no secrets. Reading public docs, npm packages and GitHub source is fine.
- **Money.** Integer micro-units: 1 USD = 1,000,000 units, so 5¢ = 50,000. The 70/30 split always sums to the price. No balance ever goes negative.
- **Never echo keys.** A soul key or API key never appears in logs, errors, URLs that reach the server, or any response except the one that creates it.
- **Plain English.** Short sentences, tables where they help, Mermaid diagrams allowed. Aim for under 3,000 words, with decisions first.

## Document template

1. Summary (at most 5 lines).
2. Decisions: a table of decision, choice, why, and the alternatives you rejected.
3. Design detail: schemas, contracts, sequences.
4. What the UI needs: map your design to the states in PAGES-BRIEF.md.
5. Correctness properties: invariants stated precisely enough to become fast-check property tests.
6. What I need from the other two areas.
7. Risks and spikes: what to prove first, in what order, and roughly how long it takes.
8. Questions for the founder.
9. Sources.

## The three areas

### A. Architecture, data and money: `docs/backend/01-architecture.md`

- **Workers.** One Worker or several (site, API, MCP), routes, static assets, local dev, preview and production environments, and secrets. Say what the front end needs. Open question Q8 is about the front-end framework; the current front end is the hand-built static Felt Theatre pages.
- **D1 data model.** Souls, soul keys (hashed), API keys (hashed), credit accounts, the append-only ledger, answers, ratings, scans, and rate limits. Include migrations.
- **Money.**
  - The split rule, with its rounding (who gets the odd unit), and a proof that it sums to the price.
  - How a balance can never go negative, and how two concurrent asks cannot double-spend: D1 conditional updates, batches or a Durable Object per key.
  - Idempotency.
  - Charging only for delivered answers. The UI assumes "not covered" and "refused" cost nothing.
- **Keys.**
  - The soul key format and entropy, the `.soulkey` file format, hashing (with or without a pepper), and lookup.
  - The "claim link" from the founder's brief: define it without putting a key where a server can log it.
- **Free demo credit with no accounts.** An anonymous key in the browser, and limits against abuse (per IP, Cloudflare rate limiting, Turnstile if needed).
- **R2.** A private bucket, never served. Delete means R2, Vectorize and D1 together.
- **Limits.** Size and rate limits (a soul is at most 80K tokens).
- **Costs.** Cost per answer and per month for the hackathon: Workers Paid, D1, R2, Vectorize, Workers AI and Anthropic.
- **Logging.** The real cost of every model call, with redaction.
- **Tests.** Test strategy: fast-check and the Workers test pool.

### B. Agents and payments: `docs/backend/02-agents-and-payments.md`

- **The server.** The remote MCP server on the Cloudflare Agents SDK: the current API, the transport, and per-session state.
- **Auth in every client.** Today, how do Claude (claude.ai connectors, Claude Desktop, Claude Code), ChatGPT, Kiro and Cursor add a remote MCP server, and which auth does each support (OAuth with dynamic client registration, a bearer header, none)?
  - The brief wants "a URL plus an API key" and no accounts. Judge path step 4 is "copy the MCP URL and a demo key into their agent".
  - Find one approach that works in all four. One example is an OAuth step whose page asks for, or mints, an API key, with no account. Recommend one approach and show each client's setup steps.
- **Tool contracts** for `search_souls`, `ask_soul`, `get_balance` and `rate_answer`:
  - input and output schemas;
  - tool descriptions that tell an agent when a specialist is worth 5¢ and when a web search is enough (R-M3);
  - "pass only the context the soul needs" (R-M4);
  - error shapes (no credit, not found, refused);
  - tool annotations.
- **x402 on base-sepolia** with the Agents SDK (`withX402`, `paidTool`):
  - Verify the current API and the facilitator.
  - Work out how the demo pays from Kiro. Kiro is the buyer's agent: what wallet or client does it need?
  - Show how an x402 payment lands in the ledger and the 70/30 split.
  - Find the testnet USDC source.
- **The Kiro demo.** The `.kiro/settings/mcp.json` entry for using our server from Kiro.

### C. Answer engine, soul format and trust: `docs/backend/03-answer-engine-and-trust.md`

- **The soul.md format.** The frontmatter (R-F1), the fixed set of sections (R-F2), a JSON Schema shared by the scanner and the tests (R-F4), and how tokens are counted for the size budget.
- **The upload scan.** The order of the steps, sync or async (Queues or Workflows), and how each step maps to the UI's scan checklist. The steps:
  - the secret scrubber: a rule catalogue plus entropy checks;
  - personal-data checks;
  - prompt-injection detection;
  - the Haiku quality and originality judge;
  - domain tagging;
  - embeddings: the Workers AI model, its dimensions, and the Vectorize index.
  Then say what is stored (the scrubbed text only), and what a failure response says: the class of problem only, never the secret.
- **The answer engine.**
  - Verify Claude Haiku 5.5: the model id `claude-haiku-5-5`, the adaptive thinking settings, prices, and prompt caching (write and read cost, minimum cacheable length, lifetime).
  - The prompt layout: the frame, then the soul in a cached block.
  - Streaming for the web chat; what MCP returns.
  - A draft of the answering frame (R-A4), including how it refuses extraction.
  - "Not covered" detection, and the sections used, as structured output.
  - Output guards: no instructions aimed at the buyer's agent, and no long verbatim runs of the soul.
  - The cost-per-answer arithmetic (target about half a cent), and logging the real cost.
- **Soul search ranking.** What gets embedded, filters, and how demo souls are flagged.
- **Security steering.** Write `.kiro/steering/security.md` (R-K1, R-S6) as a draft for review. Put `inclusion: always` frontmatter like `product.md`, and the line "Status: draft for founder review" at the top of the body.
- **Property tests.** Precise statements and generators for the four required properties:
  1. the ledger never goes negative, and every split sums to the price;
  2. the scrubber never lets a key-shaped string through;
  3. the size budget is enforced;
  4. a soul key never appears in any response.

## Stop condition and report

Stop when your document follows the template and every decision has a reason and a source. Report in at most 15 lines:

- your top 5 decisions;
- your questions for the founder, each with your recommended default;
- your riskiest assumption.
