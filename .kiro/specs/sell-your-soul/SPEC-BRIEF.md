# Spec brief: requirements draft 2, design, tasks

Status: for the spec writer, 13 Nov. The lead reviews and commits, then the founder reviews.

The hackathon wants the Kiro spec flow visible: requirements, then design, then tasks, in `.kiro/specs/sell-your-soul/`. The founder now wants the whole product built, and he will test it himself through MCP and the web UI. Write the spec the build follows. Write no product code.

## Read first

- `.kiro/steering/*.md`; `.kiro/specs/sell-your-soul/requirements.md` (draft 1).
- `docs/backend/01-architecture.md`, `02-agents-and-payments.md`, `03-answer-engine-and-trust.md`, `04-chunked-souls.md`, `MERGE-NOTES.md`, the founder's private chunked-souls notes (not in the public repo); `docs/backend/spikes/S1-anthropic.md` and `S2-model-compare.md`.
- `docs/deploy/DEPLOY.md`; `docs/payments/CREEM-PLAN.md`; `prompts/sell-your-soul.md`; `design/round-2/DECISIONS.md` and `SYSTEM.md`.
- The code: `src/index.ts` (Worker stub), `src/anthropic/` (parser, search, picker, chunk answer, cost, client; 63 tests), `wrangler.jsonc`, `package.json`.

## Founder decisions (they override older docs)

- **Chunked souls.** Author format: `## id: Title`, `Load when:`, `[[links]]`, `about` and `index`. The whole backend works on chunks. No RAG and no embeddings for picking: weighted word search plus a Haiku picker, 2 chunks by default, at most 2 linked chunks. Several model calls per answer are fine. Caps from doc 04 (750 KB, 400 chunks, 1,100 words per chunk). Opus checks every upload and proposes a chunk map for unformatted files; it never rewrites seller text; the seller approves before publish. Versions are kept.
- **Intake.** An optional `## intake:` chunk lists what the soul needs to know (app, renderer, image tool and mode). `search_souls` and soul cards return it; `ask_soul` takes a `context` object; a Haiku gate returns a free `needs_context` reply with 1 to 3 questions when a needed field is missing; MCP elicitation where clients support it. Another helper is building this in `src/anthropic/` now: specify the contract, leave the internals to its code.
- **Answers.** Not covered: "Not covered in this soul. Ask me directly.", free. Verbatim limit 20 words. Buyers see chunk titles, never chunk bodies or the file.
- **Models.** The answering model is one config value. Default Opus 5.5 during the hackathon, with a monthly Anthropic spend cap (default $200) enforced in the Worker, falling back to Haiku 5.5 when reached. Picker and gate: Haiku 5.5. Workers Paid is on; the Anthropic key is in `.dev.vars` and later a Wrangler secret.
- **Money.** Creem is dropped: it forbids marketplaces. Card top-ups and seller payouts through Stripe (Checkout, then Connect Express), test mode only before 4 Dec. Agents pay per answer with x402 USDC on base-sepolia (doc 02). Ledger in integer micro-USD, double-entry: 3.5¢ to the seller, 1.5¢ to the house per 5¢ answer. Payouts are not live before 4 Dec. Check Stripe's current docs for the test-mode Checkout and webhook parts, with URLs.
- **Agents are customers.** No bot challenge on `/mcp`, `/x402/mcp`, `/api` or `/sell-your-soul.md`. Turnstile only on the browser free-credit button. `robots.txt` allows all; add `/llms.txt`.
- **Hosting.** `sellyoursoul.dev` for production, `workers.dev` for preview. No accounts anywhere; soul keys and API keys as designed.
- **Demo content.** The founder's own arch-viz soul exists (outside the repo, private). Demo souls stay labelled "Demo soul".
- **Still open** (keep the default, and list it): buyer question text kept 30 days; MIT licence; 2 test wallets.

## Write

1. **`requirements.md`, draft 2.** Keep draft 1's numbering style (R-x SHALL). Update every section for the decisions above. Add sections for chunked souls, intake and `needs_context`, the model setting and spend cap, and Stripe test-mode top-ups. Mark removed requirements as removed, with the reason. Put a short changelog at the top.
2. **`design.md`.** One design for the whole system:
   - Worker routes, D1 schema (with chunk tables, and FTS5 if used), R2 layout;
   - the answer pipeline step by step, with costs;
   - MCP tools with their exact input and output schemas, the key door, x402, Stripe test mode, ledger postings and crons;
   - security and logging, and the pages each flow uses.

   Add one numbered list of correctness properties for property-based tests, merged from docs 01 to 04. Reference the existing `src/anthropic` modules by file.
3. **`tasks.md`.** An ordered checklist in Kiro task format: `- [ ]` numbered tasks, with sub-bullets naming requirements by id, grouped into 4 or 5 milestones.
   - Each milestone ends with a "Founder test" task: what he does in the web UI and through MCP (Claude Code or Kiro), and what he should see.
   - Milestone 1 must reach: deploy the Worker with D1 and R2; upload a soul through the drop page and the seller prompt; ask it through MCP and the web chat, with free demo credit. Stripe and x402 come later.
   - Mark which tasks can run in parallel, and which files each task owns, so the lead can hand tasks to several builders without conflicts.

## Rules

Follow `voice.md` and `security.md`. No key-shaped strings anywhere. British spelling, plain words. Edit nothing outside `.kiro/specs/`. Do not commit.

## Report

The files and their sizes; the milestone list with task counts; every place you changed an earlier decision from the docs; and the founder questions left.
