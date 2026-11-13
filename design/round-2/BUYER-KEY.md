# The buyer's key: a fun name, a felt prop, a moment

Status: brainstorm and pick for the lead to review. Date: 2026-11-13. Written by the FLORA art helper. No code, no page edits, no commits.

Brief: `design/round-2/BUYER-KEY-BRIEF.md`. Read for this: `design-principles.md`, `voice.md`, `design/round-2/DECISIONS.md`, `design/round-2/landing/summon.html`, `docs/product/BUYER-IDENTITY.md`, `mascot/GENERATION-LOG.md` and `mascot/ANIMATION-LOG.md`.

## What the buyer's key has to do

- It is the buyer's only identity: one random API key (`sak_…`), no account and no sign-in.
- It holds prepaid credit at 5¢ an answer. The free key starts with $1 (20 questions).
- It lives in the browser, can be downloaded as a file, is pasted into an agent, or is handed to claude.ai through the key door.
- When the credit runs low, the person tops it up by card.

So the prop must show **how much is left**, read well at 40 px in the top bar, and be the same object when an agent carries it.

Words: copy says "API key" for the thing itself (a fixed word in `voice.md`). The fun name is the picture people hold in their head. Every page that shows the fun name says "API key" once nearby, so nobody has to guess.

Keep it far from the two seller props:

| | Soul key and door | The buyer's key must be |
|---|---|---|
| Shape | a flat key with a tag, an arched door | tall and round, no hole, no hinge |
| Colours | mustard gold, dusky plum, cream | not mustard, not plum: mint, cream wax, coral, amber light |
| Verb | opens a door | something you carry and spend |

## The 5 directions

Scores are 1 (poor) to 5 (best) for: **Clear** in 10 seconds, **Theatre** fit, **Credit** at a glance, **Agent** fit, **Stop-motion** ease. Max 25.

### 1. The summoning candle (name: "your candle")

- **Prop:** a chunky felt candle in a mint felt chamberstick with a ring handle, cream wax, one coral felt drip, an amber felt flame. Stage footlights and séance candles are both on theme.
- **Credit:** the height of the candle and the size of the flame. Full is tall with a big flame. Half is half height with a medium flame. Empty is a short stub with a wick and a thin curl of smoke.
- **Low credit:** the flame shrinks and leans, the candle is a stub. One line says how many answers are left.
- **Top-up moment:** the stub's flame is passed to a fresh candle, which lights and rises to full height. "Add $5" does it. The felt ghost holds the candle while it happens.
- **Agent carries it:** the key file is named `summoning-candle.apikey`. The connect page shows the same ghost holding the same candle, and the MCP entry is called `sell-your-soul` with `SELL_YOUR_SOUL_API_KEY`. The candle's height on the page is the key's balance, in the browser and in the key door.
- **Copy (voice.md):**
  - Headline: "Keep your candle *lit*."
  - Button: "Add $5" (also "Add $10", "Add $20"; no puns on money buttons)
  - Low-credit line: "3 answers left on this API key. Add credit to keep asking."
  - Top-up line: "Credit added. Your candle is full again."
- **Scores:** Clear 4, Theatre 4, Credit 5, Agent 3, Stop-motion 5. **Total 21.**

### 2. The soul-light lantern

- **Prop:** a small felt lantern holding a glowing wisp; the wisp fills the glass as credit grows.
- **Credit:** how full of light the lantern is.
- **Low credit and top-up:** the light dims, then a new wisp floats in.
- **Agent carries it:** the lantern in the agent ghost's hand.
- **Copy:** Headline "Keep the light *on*." Button "Add $5". Low: "3 answers left on this API key." Top-up: "Credit added. The lantern is bright again."
- **Problem:** the house ghost already carries the brass lantern, and the favicon is the lantern. A second lantern blurs both. Dropped.
- **Scores:** Clear 4, Theatre 4, Credit 4, Agent 3, Stop-motion 4. **Total 19.**

### 3. The planchette

- **Prop:** a heart-shaped felt pointer with a round window, like the Ouija pointer.
- **Credit:** hard to show. A row of felt stars on its edge could light up, but that reads as a decoration.
- **Low credit and top-up:** stars dim, new stars are stitched on.
- **Agent carries it:** "the pointer" in the config.
- **Copy:** Headline "Point it at *a soul*." Button "Add $5". Low: "3 answers left on this API key." Top-up: "Credit added. The pointer is ready."
- **Problem:** nobody outside the séance world knows what it is, and it shows no level. Dropped.
- **Scores:** Clear 2, Theatre 4, Credit 1, Agent 3, Stop-motion 3. **Total 13.**

### 4. The theatre ticket strip

- **Prop:** a strip of cream felt tickets with scalloped ends and punched stars, one ticket per answer (20 for the free credit). No text or numbers on the felt.
- **Credit:** the number of tickets left on the strip.
- **Low credit:** the strip is down to one or two tickets.
- **Top-up moment:** a new strip unrolls and is stitched on.
- **Agent carries it:** "the tickets" in the config; the ghost hands one to the soul.
- **Copy:** Headline "Your *ticket* to a soul." Button "Add $5". Low: "3 answers left on this API key." Top-up: "Credit added. 100 more tickets on the strip."
- **Problem:** a strip of 20 or 100 pieces is tiny at 40 px, and it looks close to the tag on the soul key. Credit is countable but not readable at a glance.
- **Scores:** Clear 5, Theatre 5, Credit 3, Agent 4, Stop-motion 4. **Total 21.**

### 5. The summoning bell

- **Prop:** a small felt hand bell with a wooden handle. A felt ghost rings it to call a soul up.
- **Credit:** none. A bell is on or off.
- **Low credit and top-up:** the bell goes quiet, then rings.
- **Agent carries it:** "the bell".
- **Copy:** Headline "Ring for *a soul*." Button "Add $5". Low: "3 answers left on this API key." Top-up: "Credit added. The bell is ready."
- **Problem:** it shows no level, so the page needs a separate meter.
- **Scores:** Clear 3, Theatre 3, Credit 1, Agent 3, Stop-motion 5. **Total 15.**

Also considered and not written up: a pocket crystal ball. It is a cousin of ball b, which the landing page and the connect page already use for "your agent summons", so it would repeat that prop.

## Scores at a glance

| Direction | Clear | Theatre | Credit | Agent | Stop-motion | Total |
|---|---|---|---|---|---|---|
| 1. Summoning candle | 4 | 4 | 5 | 3 | 5 | **21** |
| 4. Ticket strip | 5 | 5 | 3 | 4 | 4 | **21** |
| 2. Soul-light lantern | 4 | 4 | 4 | 3 | 4 | 19 |
| 5. Summoning bell | 3 | 3 | 1 | 3 | 5 | 15 |
| 3. Planchette | 2 | 4 | 1 | 3 | 3 | 13 |

## The pick: the summoning candle

The candle ties with the ticket strip on points. I pick the candle because credit at a glance is the one job this object has, and the candle is the only prop where one picture is the whole meter: a taller candle is more credit, and the empty stub already says "top up". It also:

- sits at the other end of the shape and colour range from the soul key and door (round and tall, mint and cream, no gold, no plum);
- reads at 40 px (a candle and a flame is a few big shapes), where 20 tickets would not;
- has a top-up moment with a story, passing the flame, that stop-motion does well;
- lets a felt ghost hold it, so it joins the cast like the other props.

Weak spot: "agent fit" is only a 3. A candle in an MCP config is a name, not a picture. The fix is to give agents the same candle on the connect page and the key door, and to name the file `summoning-candle.apikey`. If the lead prefers the ticket strip, the hero shot would be a ghost handing over one ticket; ask for it and I can make it.

## What the pages designer should build

All of this uses the art listed in the art section below.

1. **Summon page, credit meter:** the candle replaces the row of lights as the meter. Cross-fade the three renders by balance: more than 60% credit uses full, 20% to 60% half, under 20% empty. Left to right with the existing "$ left" text. Keep the text, so the meter does not depend on the picture. The flame is the only thing that moves (a code flicker, no loop video).
2. **Top bar and tags:** the small candle next to the credit amount. Clicking it opens the top-up.
3. **Top-up moment:** play the clip once when the credit returns (see the clip section). Reduced motion shows the full candle still.
4. **Key download:** the file is `summoning-candle.apikey`. The first-time download dialog shows the hero shot.
5. **Connect page and key door (`authorize.html`):** the hero shot, the same ghost holding the same candle, next to "Your agent spends this candle, 5¢ an answer."
6. **Never** put the candle in a violet tile or on a flat white silhouette; keep it on night plum or cream, as the other props.

Copy for all pages, following `voice.md` (no puns on prices or money buttons, no "account" or "sign in"):

| Where | Copy |
|---|---|
| Headline | "Keep your candle *lit*." |
| Line under it | "Your candle is your API key. Its height is your credit, 5¢ an answer." |
| Low-credit line | "3 answers left on this API key. Add credit to keep asking." |
| Empty line | "This API key has no credit left. Nothing was charged. Add credit to ask again." |
| Buttons | "Add $5", "Add $10", "Add $20", "Download your key" |
| Top-up line | "Credit added. Your candle is full again." |
| Agent line | "Your agent spends this candle, 5¢ an answer." |

## Free starter keys: a limited pool (founder note, 14 Nov)

The founder likes limited free keys at the start. The house sets aside US$500 of free credit. Each starter key takes $1 (20 answers), so the pool holds 500 keys. The page shows how many are left. This makes the first key an event with a deadline, and it fits the candle: you light one of 500.

### What the page shows

- **The count:** one big number on a felt patch, in Jolly Lodger, next to the Summon button. It is the real count, read from the server: pool left divided by $1, rounded down. Never a made-up number. The sentence under it is plain text, so the number does not depend on the picture.
- **The prop:** the candle gets a **felt edition tag** hung from the ring handle of the chamberstick, on a thread, like the tags on the souls. The tag carries a stitched edge and a label in Jolly Lodger: "Starter No. 88". The number is the order the key was handed out in (1 to 500). It is not secret and not derived from the key.
- **Paid keys have no tag.** The tag is the visible difference between a free starter key and one started with a card. A starter key keeps its tag after a top-up, so it shows where it began. Nothing is taken away when a key is topped up.
- **Where the tag shows:** the summon page, the key download dialog and the key door. Not in the top bar (too small to read at 40 px: candle only) and not on the hero shot, where the ghost's hand covers the ring.

### Art: no new FLORA spend

The existing renders already carry the idea, because the ring handle is free and sits at the same place in all three states (full, half and empty share one holder). The tag is built in code from the shared "tag on a thread" component, so the number is real text and can change per key. Felt art with letters or numbers is something we never ask FLORA for.

For the pages designer:
- Anchor the thread at the middle of the handle ring: about 75% across and 67% down in the 2048 px frame, the same for `prop-buyer-candle-full`, `-half` and `-empty`. Check it by eye on each, since the frames are edits of one image.
- Swing it as a damped pendulum like the other tags. With reduced motion, it hangs still.
- Tag colour: cream felt with a coral stitched edge, so it does not read as the soul key's mustard tag.
- If the lead later wants a rendered tag, one FLORA edit of the full candle (about US$0.18, plus US$0.002 for its cut-out, blank felt tag only, no characters) is enough. Number it in code on top.

### Copy (voice.md: digits, no puns on prices, no "account" or "sign in")

| Where | Copy |
|---|---|
| Count, many left | "412 free keys left." |
| Line under the count | "Each one starts with $1, so 20 answers." |
| Count, few left (under 50) | "Only 37 free keys left." |
| Count, one left | "1 free key left." |
| Pool empty, headline | "All 500 free keys are *taken*." (coral ink on cream, amber on night) |
| Pool empty, body | "The free keys are gone. Nothing was charged. Start a key with $5, or let your agent pay from its own wallet." |
| Pool empty, buttons | "Add $5" (coral, the one main action), "Use a wallet" (secondary) |
| Edition tag | "Starter No. 88" |
| Key download dialog | "Starter No. 88 of 500. Your candle starts with $1." |
| Just claimed | "You hold free key No. 88. It starts with $1." |

Notes on the copy:
- "Free key" is plain and honest. It does not use "trial" or "sample". An answer paid from this credit is still a "free taste" on the seller side, per `voice.md`.
- If top-ups or the agent wallet are not live when this ships, the empty-pool body must say so in plain words ("Top-ups are coming soon.") and drop the missing button. Do not show a button that does nothing.

### Questions for the lead

1. Can someone start a key with card credit alone, with no free key? The empty-pool copy assumes yes. If not, the empty state can only say "Top-ups are coming soon" and point to the agent wallet.
2. The edition number needs one stored counter value per starter key (issued order, 1 to 500). It must never appear in a log together with a key, per the security rule on logging. Is that acceptable, or should the tag read only "Starter key" with no number?
3. Free credit is its own balance kind (security rule), so no seller is paid from it and no ranking counts it. The pool counter must be read from that same promo balance.
