# Round 2 brief: the app pages, phase B

Phase A passed the lead's review and is committed (934bb9a): `system.html`, `summon.html` and `key.html` on `felt.css`, `felt.js` and `souls-data.js`. Phase B adds four pages and fixes the weak spots your own critique found. The rules, the folder, the demo-state URLs and the quality gate are the same as in `PAGES-BRIEF.md`.

## Read first

- Your own `SYSTEM.md` and `design/critiques/round-2/pages-a-self-critique.md`.
- The backend designs: what each page must show, and the error messages.
  - `docs/backend/01-architecture.md`: §3.2 keys, §3.4 money, §3.7 errors, §4 the UI map.
  - `docs/backend/02-agents-and-payments.md`: §3.3 the key door, §3.4 client setup, §4 what the UI needs.
  - `docs/backend/03-answer-engine-and-trust.md`: §3.2 the upload scan, §4 what the UI needs.
  - `docs/backend/MERGE-NOTES.md`: where those three disagree, this file wins.
- `.kiro/steering/security.md` (draft). It says where a key may appear.

## Changes since phase A

- The lead fixed one copy rule break in `key.html`: "There are no accounts here" became "The key file is the only way in." `voice.md` now says that even "No accounts" breaks the rule, and that a soul's own trade words are fine. So Root Cause keeps "incident response".
- A deleted soul's balance goes with it. This is decided, and the delete dialog already says so.
- "Not covered", "refused" and error answers cost nothing. This is decided.
- `felt.css` and `felt.js` are now shared with the landing. The landing designer starts importing them now and will not edit them. Your changes to them must be additive. After you change either file, re-shoot `index` with `node design/tools/shoot.mjs design/round-2/landing --pages index --out shots/pages/landing-check` and check that nothing on the landing moved.
- Ownership:
  - You own the new pages, `felt.*`, `souls-data.js` and `tools/pages-*`.
  - The landing designer owns `index.html`, `landing.css`, `landing.js`, `rail.js` and their tools.
  - FLORA helpers write only in `design/round-2/mascot/`.

## 1. drop.html: "Sell your soul", the drop

This is the hero shot of the demo video, and judge path step 3. The seller, or a judge, drops `soul.md`. The scan runs as a checklist. The soul becomes a tiny felt ghost, floats into a jar, and the jar seals. Then the soul key appears, once.

### Art

Use these from `design/round-2/mascot/cutout/`:

- `prop-jar-body.png`: a glass jar in a felt sleeve, with a window. Keep the sleeve; it fits the felt look.
- `prop-jar-lid.png`: render it upright at about 0.82× scale, so it fits the jar mouth.
- `prop-jar-sealed.png`: the house ghost asleep inside. It matches the body to the pixel, so cross-fade to it as the lid lands.
- `prop-soul-key.png` for the key.

The floating soul is the house ghost's eyeless render, small, with code eyes. A stop-motion clip of the sealing may replace the CSS motion later, using the same video-to-frames method as the skeleton (see `design/round-2/ANIM-1-SKELETON.md`). Build the motion so that a frame player can take its place.

### States (`drop.html?state=...`)

1. **idle**: the drop zone on the open jar, plus a file picker. For judges, add "Use the sample soul", which loads the sample in one click, and "Download the sample soul" (R-J3).
2. **dragging**
3. **reading**: the file name and size.
4. **scanning**: the checklist, one row per stage, each waiting, running, passed or failed, with a short detail line. Use C's stages:
   - format and size: "21,400 tokens of 80,000";
   - secrets: "No keys found";
   - personal details: "2 emails replaced with [email]";
   - hidden orders: none found;
   - quality: "8 of 10: real know-how";
   - tags and search: "Tagged: dusk lighting, client pricing. Indexed."
5. **sealing**: the soul ghost rises out of the paper, floats into the jar, and the lid comes down. This is the signature moment.
6. **key** (shown once):
   - the felt key drops in on a thread;
   - a "Download your key" patch for the `.soulkey` file;
   - the claim link in the form `/key#<soul key>`, with Copy;
   - the warning, in plain words: this is the only proof the soul is yours; we store only a hash; we can't reset it; anyone holding it can replace or delete the soul; it is shown once.

   For the sample soul, add: "This is a test soul. It stays private."
7. **Failures.** Each one says what happened, says "Nothing was saved", and says what to do. Never repeat a secret.
   - too large;
   - not a soul file (bad format);
   - secrets found: the class and the line numbers only;
   - names found: line numbers only;
   - thin soul: a kind "not enough here yet";
   - hidden orders found;
   - rate limited;
   - network error.

Demo keys are generated in the browser at runtime. Never write a key or a sample key into a file.

## 2. connect.html: "Let your agent do the summoning"

Judge path step 4: copy the MCP URL and a key into an agent.

- **Tabs:** Claude (claude.ai and Desktop), Claude Code, ChatGPT, Kiro and Cursor, with the setup steps from 02 §3.4. ChatGPT gets a plain note: adding a custom server may need a Business plan.
- **Your key:**
  - Show the key that is already in this browser, masked by default, with "Show" and "Copy".
  - If the browser has none, offer "Get a free key" ($1, 20 questions). Show a stand-in where Turnstile will go.
- **Code blocks:**
  - They name the key by environment variable (for example `SELL_YOUR_SOUL_API_KEY`) and never put it in a URL.
  - The Kiro tab says that Kiro expands only approved environment variables.
- **"Agents with wallets":** a light panel. It says agents can pay 5¢ an answer in test USDC on Base Sepolia (x402), with test money only, and points to the Kiro demo.

## 3. authorize.html: the key door for agents

claude.ai, Claude Desktop and ChatGPT can't send a key, so their sign-in step opens this page. There are no accounts, so never call it sign-in. It reuses the door. Use the states from 02 §4:

- **idle-browser-key**: "Use this key ($0.85 left)".
- **idle-no-key**: paste a key, or get a free one.
- **minting**
- **key-shown-once**
- **wrong-key**
- **approved**: "Your agent can ask now. You can close this tab."
- **denied**
- **expired-request**
- **rate-limited**

Every state names the agent that asks, and where it sends you back to. When that address is on the same computer, add a plain warning.

The headline idea is "Let your agent *through the door*." The buttons are "Let it in", "Turn it away" and "Get a free key".

## 4. 404.html

The house ghost (eyeless render, code eyes looking around) and a pun headline, for example "This page has *crossed over*." Give one way back: "Summon a soul", "Sell your soul" and the home page.

## 5. Fixes from your phase A critique

1. **key.html stats:** replace the three dashboard tiles with stitched felt tags hanging on threads from the door frame, using the shared hanging tag.
2. **Door leaf:** fake its thickness with an edge strip, or swing it less with shading. It must not read as a thin plank.
3. **summon.html search:** soul search lowers the 3 souls themselves, felt ghosts with code eyes, on hooks like the rail. Don't lower text tags.
4. **Key check:**
   - match the format in 01 §3.2: `ssk_`, then 38 Crockford base32 characters (no I, L, O or U);
   - before checking, ignore case and strip spaces and hyphens;
   - use the same check everywhere.
5. **If a weak part needs FLORA art** (for example a felt stage floor), say so in your report, with a one-line prompt. The lead orders it. Never draw a main prop yourself.

## Quality gate

The same as phase A, for all four pages and every state:

- desktop and phone;
- reduced motion;
- keyboard;
- live regions;
- no errors.

Add a film of the drop from idle to the key (`--frames 16`), which feeds the demo video. Write a self-critique and a copy check in `design/critiques/round-2/pages-b-self-critique.md`.

## Report (short)

- the files;
- the best 4 shots;
- your assumptions and questions;
- any FLORA art you need.
