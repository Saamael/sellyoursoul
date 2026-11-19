# Round 2: decisions

Founder's choices, 2026-11-13. These outrank `design/round-1/BRIEF.md` where they differ.

## Round 1 outcome

- C, The Contract: "really, really, really bad". Flat, static, document-like.
- B, Darkroom: "too much data, not clear, and it doesn't feel Halloween".
- D, Accession: generic dark page.
- A, Distillery: stopped when the direction changed.
- Lesson: the written brief ("luxury house, no cheap Halloween") did not match the founder's taste. References come before exploration from now on.

## The direction

- **Style:** playful cartoon Halloween, like the founder's reference: Boo Bites, a Halloween candy site (Behance gallery 257504281, studio "Wild").
- **Mascot:** soft 3D toy ghosts. Rounded and softly lit, like an animated film. They float, blink and follow the cursor.
- **Cast:** one ghost per soul, each holding a prop that says its trade.
- **Art tool:** FLORA MCP (`https://agents.flora.ai/mcp`) for the mascots and art.

## Principles from the reference

Learn these; never copy its logo, characters, copy or layout.

1. One big character per section. The character is the hero.
2. Bold colour blocks: midnight purple and warm cream, alternating, with big wavy blob dividers.
3. One hand-drawn display headline per section, with personality.
4. Sticker UI: tilted, outlined pills and buttons in a warm coral.
5. A pun or a joke in every headline.
6. Very few elements per screen. Big scale. Lots of air.
7. Mixed media: characters plus one or two rendered props.

## What we keep from our own brief

- 10-second clarity: what it is and what to click.
- Readable body text: sentence case, normal spacing. (The reference's long all-caps, justified paragraphs are hard to read; we do not copy that.)
- Accessibility: contrast, keyboard, a file picker on the drop page.
- Performance: fast first paint; heavy art loads later; reduced motion respected.
- Product rules: answers, not files; secrets stripped; honest status; demo souls marked.

## Retired

The round-1 bans on cartoon ghosts, bats, pumpkins, purple-and-orange palettes and spooky display fonts are lifted by the founder's choice. Craft still matters: no clip-art, no dripping-blood fonts.

## The cast (first draft, to generate in FLORA)

| Soul | Ghost | Prop |
|---|---|---|
| The house | host ghost | a lantern |
| The Lightkeeper (arch-viz) | soul ghost | a tiny glowing house model |
| Bevel (hard-surface 3D) | soul ghost | a bevelled cube |
| The Funnel Keeper (growth) | soul ghost | a funnel |
| Quiet Ledger (tax) | soul ghost | a ledger and a pencil |
| Easing (motion) | soul ghost | a ribbon in an easing curve |

## Next steps

1. Connect FLORA.
2. Generate the house ghost in 3 or 4 variants of one style; the founder picks one.
3. Generate the five soul ghosts in the picked style.
4. Build the landing page in the new style with the approved art, then the drop and summon pages.

## Mascot decision (2026-11-13)

- The founder picked **B, felt plush**: a cream felt plush ghost with visible stitching, glossy black bead eyes, a small smile, pink cheeks and a brass lantern. File: `design/round-2/mascot/house-ghost-b-felt.jpg` (Nano Banana Pro via FLORA, 4096 px, seed 424242). The other three concepts (vinyl, clay, inner glow) are kept for the record.
- The founder noted it may be close to the Kiro logo and accepted it. Kiro's logo is a flat white ghost with two black eyes on a bright violet rounded square.
- Kiro-logo distance rules:
  - Never use Kiro's bright violet (about #9046FF) as a main colour. Our purple is a deep, dusky plum.
  - Never show our ghost as a flat white silhouette. It is always the felt toy (texture, stitching, face).
  - Never put our ghost in a violet rounded-square tile. Our favicon is the lantern, or the felt face on cream.
  - A plain-text "Built with Kiro" credit in the footer is fine. No Kiro logo.
- Motion approach: an eyeless render of the ghost, with the eyes drawn in code on top, so the eyes follow the cursor and blink. The ghost floats and tilts toward the cursor; the lantern glow flickers.
- Working idea for the site: **The Felt Theatre**. A tiny handmade stop-motion stage at night: props such as a paper moon, felt clouds and stars hang on visible threads and sway; wavy section dividers carry a stitched seam; buttons are felt patches or stickers that squish when pressed.

## Cast, felt version

| Soul | Prop | Accessory |
|---|---|---|
| The house | brass lantern | none |
| The Lightkeeper (arch-viz) | model house with glowing windows | amber felt scarf |
| Bevel (hard-surface 3D) | grey felt cube with bevelled edges | grey felt beanie |
| The Funnel Keeper (growth) | coral felt funnel dropping felt dots | coral felt bandana |
| Quiet Ledger (tax) | green felt ledger and a pencil | green felt visor |
| Easing (motion) | lilac felt ribbon in an S-curve | none |

## The hanging souls rail (2026-11-13)

- The founder loves the hanging souls and wants them alive: moving on their own, hanging from the rod, sliding along it as the page scrolls so more souls appear, and swinging more the faster you scroll.
- Decision: 2.5D. The flat felt renders swing as damped pendulums around the top of their threads, with breathing, code-drawn blinking eyes and a scroll-driven pinned rail. No 3D models for this; the swing is a rotation in the screen plane.
- 3D (for example Meshy image-to-3D) stays an optional test for the hero ghost only. Meshy's auto-rigging is made for humanoid (two-legged) bodies, so a ghost would be animated in code, not with a rig.
- Seven new demo souls join the rail: Golden Hour (product photography), Mise en Place (restaurant kitchens and menu costing), Low End (music production and mixing), Kerning (type and brand identity), Root Cause (debugging and incident response), Green Thumb (houseplants and small gardens), Grain (woodworking and furniture).
- An empty hook at the end of the rail: "Your soul here", linking to the sell section.
- Briefs: `design/round-2/RAIL-BRIEF.md` (motion) and `design/round-2/CAST-BATCH-3.md` (art).

## Props are felt toys; the crystal ball (2026-11-13)

- The founder turned down the hand-drawn SVG crystal ball: "a bit too AI-like with some artifacts". Its design was good.
- The founder also turned down the realistic glass render (FLORA batch 4): "too realistic", not fitting the design principles.
- The founder picked **ball b**, a felt toy snow globe with soft felt clouds and a tiny felt ghost peeking out (`mascot/prop-crystal-ball-felt-b.jpg`, batch 6). A soul appearing in the ball fits "Let your agent do the summoning". It is used on the landing page and on connect.html.
- The key in the trust section became a felt skeleton peeking from a wardrobe, "shh" (batch 4).

## Stop-motion clips (2026-11-13)

- The founder wants big props to move when you scroll to them or hover over them, made with a video model and played as WebP frames.
- First clip: the peeking skeleton. Two first-and-last-frame takes (Kling v4, WAN 3.0 Prime); Kling picked. Background removed with VEED (VP9 alpha). 48 frames at 12 fps, like real stop-motion. US$2.03. Log: `mascot/ANIMATION-LOG.md`.
- Each trigger plays one performance: the door opens, the skeleton says "shh", and the door closes. It never follows the scroll. Reduced motion shows the "shh" still.
- Ball b gets a clip too: the ghost rises out of the clouds.

## Name and domain (2026-11-13)

- The founder chose `sellyoursoul.dev` ($1.00 the first year, then $12.20). The study (`docs/naming/NAMING.md`) recommended `sellyoursoul.boo`, with `.dev` as the fallback.
- Pages show `https://sellyoursoul.dev/mcp`. The Worker gets the domain as a custom domain when the backend is built.
- Risks: Soul.Markets already sells agent "souls"; `SOUL.md` is an agent persona file in OpenClaw and other tools.

## Logo: the soul jar (2026-11-19)

- The founder picked **C2, the soul jar**: a felt ghost pushing the brass lid off a glass jar with its head, smiling and waving. It replaces the lantern in every page header (`#logo-jar`, `.brand-mark`, 40 px).
- The favicon is the small cut: thick lines, no stitching, cheeks or hand, on a cream tile. This updates the Kiro rule above: our favicon is the jar on cream.
- Concepts and the two jar versions: `design/logo/concepts.html`, `design/logo/jar.html`.
