# The buyer's key: a fun name, a felt prop, a moment

Status: for the FLORA art helper, 13 Nov. The founder is away for 3 hours and asked for this to be finished, using FLORA. The lead reviews.

## What it is

Buyers (people in the web chat, and their agents over MCP) pay 5¢ an answer from prepaid credit. Their identity is one random key (technically an API key, `sak_…`): no account, no sign-in.

- A person gets one on Summon after a one-time Turnstile check, with $1 of free credit (20 questions).
- It lives in their browser, and they can download it as a file.
- They paste it into their agent, or the agent gets it through the key door.
- When the credit runs low, they top it up with a card (Stripe), and keep asking on the site or in their agent.

The seller side already has its own felt key and door: the soul key opens the soul's door on key.html. The founder wants the buyer's key to be something else, with a fun name, its own felt prop, and its own moment and UI. Earlier he floated "your summoning ball", and "charging" it to add money.

Read first: `.kiro/steering/design-principles.md` and `voice.md`; `design/round-2/DECISIONS.md`; `design/round-2/landing/summon.html`, `connect.html` and `authorize.html`; `design/round-2/mascot/GENERATION-LOG.md` (house style, models, prompts); `docs/product/BUYER-IDENTITY.md`.

## 1. Brainstorm

Write `design/round-2/BUYER-KEY.md`. Give 5 directions. Each needs:
- the name for people;
- the felt prop;
- what "credit" looks like on the prop (how full it is);
- the low-credit moment and the top-up moment;
- how an agent carries it (the same object, named in the MCP config);
- the copy: a headline, a button, a low-credit line and a top-up line, all following `voice.md`. There are no puns on prices or money buttons, and no "account" or "sign in".

Ideas to weigh:
- a summoning candle that burns down;
- a felt lantern with a soul-light;
- a planchette (the Ouija pointer) that buyers carry;
- a ticket stub or theatre token for the Felt Theatre;
- a little felt bell that rings souls up;
- a pocket crystal ball, a small cousin of ball b.

Keep it far from the soul key and door: different shape and colour, so nobody mixes them up. Score each direction:
- clear in 10 seconds;
- fits the theatre;
- shows credit at a glance;
- fits agents;
- easy to animate in stop-motion.

Then pick one.

## 2. Make the art (FLORA)

For the pick, follow the house rules in `GENERATION-LOG.md`: Nano Banana Pro, with the house ghost as the style reference, then cut out with BiRefNet. Make:
- the prop at full, half and empty (3 states, same framing and pose, so code can cross-fade them);
- a small version for the top bar and for tags;
- one hero shot of a felt ghost holding it.

If a short clip fits the top-up moment (for example the candle relighting, or the lantern filling), make one Kling first/last-frame take, like Animation 1. Then do the VEED alpha and the 12 fps frames, with the same steps and checks as `ANIMATION-LOG.md`.

Spend cap: US$4.00. Log every call in `GENERATION-LOG.md` and `ANIMATION-LOG.md`. Make a contact sheet. Put the files in `design/round-2/mascot/` (props and `cutout/`), and the clip in `design/round-2/mascot/anim/<name>/`, with the frames git-ignored as before.

## Rules

- Do not edit pages, `felt.*`, `anim.js` or `souls-data.js`. Other designers own them.
- Never upload local files to FLORA: the Kiro Crew exfiltration policy blocks it. Use text prompts and assets already in FLORA.
- Do not commit.

## Report

The pick and why, the copy, the files, the spend, any flaws, and what the pages designer should build with it.
