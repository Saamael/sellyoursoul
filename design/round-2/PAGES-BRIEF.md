# Round 2 brief: the app pages, phase A

The landing page passed the founder's review. The founder now wants the rest of the app designed: "summon.html and other pages, the UI for questions inside the app, the sign-in page, etc. All must follow the same design patterns and the same quality standards, in both UI and copy."

Phase A is three pages and the shared system they stand on:

- `system.html`: the component sheet.
- `summon.html`: the questions UI.
- `key.html`: the stand-in for a sign-in page.

Phase B comes later: `drop.html`, `connect.html`, `authorize.html` (the key door where an agent in claude.ai or ChatGPT gets an API key, with no account; see `docs/backend/02-agents-and-payments.md` §4) and `404.html`.

## Read first

1. `.kiro/steering/product.md`, `.kiro/steering/design-principles.md` and `.kiro/steering/voice.md`. These are the rules, and they outrank the examples in this brief.
2. `design/round-2/DECISIONS.md`.
3. The landing page. It is the quality bar and the source of every pattern.
   - Files: `design/round-2/landing/index.html`, `assets/css/landing.css`, `assets/js/landing.js` (the eye rig and blinker for the felt ghosts) and `assets/js/rail.js`.
   - Screenshots: `shots/index-desktop-full.png` and `shots/index-phone-full.png`.
4. `.kiro/specs/sell-your-soul/requirements.md`, sections 5, 7, 8, 9 and 16. Section 7 is the web chat, 9 is the answering rules, and 16 is the judge path.
5. `design/round-1/CONTENT.md`, for the facts, the demo souls and the sample questions and answers.

## Do not touch

Another designer is changing the landing page right now. Do not edit `index.html`, `landing.css`, `landing.js`, `rail.js`, the existing files in `tools/`, or any existing image. Create new files only.

The landing designer owns two files that do not exist yet: `assets/img/prop-crystal-ball.webp` and `assets/img/prop-skeleton-closet.webp`. You may use them once they exist, but never write them.

## Where the files go

Everything goes in `design/round-2/landing/`, so the pages share fonts, images and links with the landing.

| File | What it is |
|---|---|
| `assets/css/felt.css` | Shared tokens and components. Copy what you need from `landing.css`; do not import it. |
| `assets/js/felt.js` | Shared behaviour: the felt-ghost eye rig and blink, copy buttons, patch squish, reduced motion. Copy from `landing.js`; do not import it. |
| `assets/js/souls-data.js` | The 12 souls: slug, name, trade, badge, a few facts, art file, eye data (copy the `data-eyes` values from `index.html`), 3 suggested questions, and canned demo answers. |
| `system.html` | Every shared component in every state, on night and on cream. |
| `summon.html`, `key.html` | The two pages. Add one page script each if needed. |
| `tools/pages-*.mjs` | Your own tools, for example image conversion or state screenshots. |
| `design/round-2/SYSTEM.md` | The component inventory: name, class, when to use it, its states, and what the landing should import from `felt.css` later. |

Pages need an inner-page header that matches the landing nav: the lantern brand, then Summon, Sell, Your soul and For agents. They also need a short footer with "Built with Kiro" and the prototype line.

## Demo states

There is no backend yet. Every state must be reachable by URL, so the founder and the screenshots can see each one.

- `summon.html?soul=<slug>&state=<state>`
- `key.html?state=<state>`

The 12 slugs are the ones the landing rail links to: the-lightkeeper, bevel, the-funnel-keeper, quiet-ledger, easing, golden-hour, root-cause, mise-en-place, kerning, low-end, green-thumb and grain.

Without a `state`, the page runs as a live demo with canned answers.

## summon.html: the questions UI

This is step 2 of the judge path: ask the arch-viz soul a question with free demo credit, and see the answer, the sections it used and the cost split.

It must not look like a generic chat app. No chat bubbles with round avatars, and no ChatGPT clone. It is a small stage in the felt theatre where one soul performs.

### States

1. **No soul chosen** (`state=search`). The house ghost (eyeless render plus code eyes) asks who you need. A question box comes first. Soul search lowers the 3 best souls on hooks, each with a one-line reason it fits. There is also a way to browse all 12.
2. **Soul chosen** (`state=chosen`). The soul's felt ghost is big on the stage, with code eyes that follow the cursor and blink. Show:
   - the name, the trade, and the badge (Verified, Unverified or Demo soul);
   - "5¢ an answer" and a few facts (years, tools);
   - 3 suggested questions;
   - the ask box;
   - the credit meter, with money and questions left ("$1.00 of free credit: 20 questions"). Say plainly that the free credit lives in this browser.
3. **Summoning** (`state=summoning`), the signature moment. Suggested direction: while you type, the ghost's eyes read along the line. On Ask, the stage dims to a spotlight, the soul leans in, and the answer card is lowered onto the stage on two threads, like a sign from the fly loft. The first words show within 300 ms of the animation starting. Once it settles, it is a calm, readable panel.
4. **Answer** (`state=answer`). The answer text, in readable type at most 68 characters wide. Then:
   - "Drawn from" chips naming the soul's sections;
   - the receipt: "5¢: 3.5¢ to The Lightkeeper, 1.5¢ to the house", and the credit left;
   - "Was it worth 5¢?" (yes or no, plus an optional note);
   - a follow-up question.
5. **Not covered** (`state=not-covered`). The soul says its soul does not cover this and points to a better soul.
6. **Refused** (`state=refused`). Someone asks for the whole soul file. The soul says no politely: answers, not files.
7. **Out of credit** (`state=no-credit`). The free dollar is spent. Top-ups are coming soon. Offer "Use your own agent" (it links to `connect.html`).
8. **Error** (`state=error`). The network failed or the call was rate-limited. Say what happened, that no credit was taken, and what to do.

Assumption for the founder to confirm: "not covered" and "refused" answers cost nothing, and the receipt says "No charge". Build it that way and flag it in your report.

On phone, the ask box sticks to the bottom of the screen, the ghost becomes a small figure above the answers, and every card is full width.

Write the canned answers like a real expert with judgement: specific numbers, trade-offs and rules of thumb. Every answer names its soul. Demo souls carry their "Demo soul" badge everywhere they appear.

## key.html: "Your soul" (the stand-in for sign-in)

There are no accounts and no sign-in, by product rule. A seller comes back by dropping the soul key file that the drop page gave them (a `.soulkey` file). This page is that door.

Suggested direction: a felt door with a big brass keyhole as the drop zone. When the key fits, the door swings open and the seller's soul ghost is inside.

### States

1. **Idle** (`state=idle`): drop the key file. There is also a file picker and a "paste your key" field (a masked input).
2. **Dragging** (`state=dragging`).
3. **Checking** (`state=checking`).
4. **Wrong key** (`state=wrong-key`): plain words, no blame.
5. **Open** (`state=open`). The seller's soul, showing:
   - its status badge, answers given and rating;
   - the balance earned (their 70%);
   - "Payouts are not live yet", and an email field for payouts marked "coming soon";
   - Replace your soul (drop a new `soul.md`);
   - Delete your soul.
6. **Delete confirm** (`state=delete`): a dialog that says plainly that this cannot be undone.
7. **Deleted** (`state=deleted`).

The page never shows the key back, not even part of it. Warn once, plainly: "Lose this key and your soul is gone for good. We can't reset it."

## system.html: the component sheet

One page showing every shared component in every state, on night and on cream. Phase B must need nothing new from it.

- Buttons: patches in coral, cream and ink, including pressed, focus and disabled.
- Badges.
- Inputs and the ask box: empty, typing, focus, error, disabled.
- Chips.
- The receipt and the credit meter.
- The answer card.
- The drop zone, plus the key-file drop: idle, dragging, checking, done and error.
- The scan checklist for the drop page: waiting, running, passed and failed steps.
- Tabs for the agent picker on `connect.html`.
- A code block with a Copy button.
- The confirm dialog, toast, inline banner, and empty and error states.
- The inner-page header and footer.
- The wavy stitched dividers.

## Quality gate (stop when all of these pass)

1. Screenshots of `system.html` and of every state of both pages, at desktop 1440×900 and phone 390×844.
   - Run `node design/tools/shoot.mjs design/round-2/landing --pages system,summon,key --out shots/pages`.
   - For the `?state=` URLs, write `tools/pages-shoot.mjs`, which writes only into `shots/pages/`.
   - Open the images and look at them.
2. No console errors, no failed requests, no horizontal overflow, and every font loaded.
3. Keyboard: Tab reaches everything in order. Enter asks; Shift+Enter makes a new line. The focus ring is always visible. A live region announces the answer and each drop-zone result.
4. Reduced motion: no swing, no lean, no lowering. Everything is still there and readable.
5. A self-critique in `design/critiques/round-2/pages-a-self-critique.md`: what still looks average or AI-made, honestly, and what you fixed.
6. A copy check against `voice.md`: list each string that broke a rule and how you fixed it.

## Rules

- No new dependencies and no network calls. Use only the local server.
- No git. No secrets anywhere.
- New files only (see "Do not touch").
- Keep the landing's performance habits: lazy-loaded art, `.webp` images, one `requestAnimationFrame` loop.

## Report (short)

- The files you made.
- The screenshot paths: the best 4 first.
- The assumptions you made, and the questions for the founder.
- What the landing should change to share `felt.css` and `felt.js`.
