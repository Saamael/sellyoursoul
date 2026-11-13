---
inclusion: always
name: design-principles
description: The Felt Theatre art direction, the shared UI patterns and the quality bar every page must meet.
---

# Design principles: The Felt Theatre

Every page is part of one small handmade stop-motion theatre at night. Things are made of felt, thread, brass and wood, stitched by hand. The founder chose this style in design round 2 (`design/round-2/DECISIONS.md`). The landing page (`design/round-2/landing/index.html`) is the reference build: new pages copy its patterns, they do not invent new ones.

## Look

- **Colour blocks.** Sections alternate night plum and warm cream, joined by big wavy dividers with a stitched seam.
- **Palette** (tokens in `landing.css`):

  | Token | Hex | Use |
  |---|---|---|
  | night | #2a1b3d | night blocks, ink on cream |
  | night-deep | #1c1129 | shadows, deepest panels |
  | night-soft | #3e2b58 | panels on night |
  | cream | #fbf1e1 | cream blocks, text on night |
  | cream-deep | #f0dfc2 | panels on cream |
  | coral | #ef6a4c | primary buttons |
  | coral-ink | #b8391d | the second half of a headline on cream; other coral text on cream (large text only) |
  | amber | #f6b544 | the second half of a headline on night; focus ring, stars, small highlights |
  | mint | #8fd6c0 | the "Verified" badge, success |
  | berry | #5a2447 | errors on cream |
  | lilac-text | #d8c8ea | muted text on night |
  | muted-ink | #5b4a6e | muted text on cream |

- **Type.** Jolly Lodger for headlines (32 px and up) and for short labels on felt pieces, such as buttons, tag names and stat numbers (21 px and up). Never for a full sentence. Nunito 400, 700 and 800 for everything else; body 18 px, line height 1.5. A monospace face for code, URLs and keys. Reading width at most 68 characters.
- **Few things, big scale.** One big character or prop per section. At most 5 elements above the fold. Lots of air.

## Art

- Characters and every section's main prop are FLORA felt renders: Nano Banana Pro with the house ghost as the style reference, cut out with BiRefNet. The log is `design/round-2/mascot/GENERATION-LOG.md`.
- Main props are felt toy renders, never hand-drawn SVG. Small background props (stars, moon, clouds) may stay SVG.
- Aim between the two crystal balls the founder turned down. The SVG ball had a good design but looked AI-made: noisy grain, jagged edges, and a swirl that read as a "6". The glass render was "too realistic" and did not fit. Props are simple, chunky, stitched felt toys, with no realistic glass, smoke, metal sheen or photo-like reflections.
- Ghost eyes are drawn in code on the eyeless renders, so they blink and follow the cursor.

## Shared components

Reuse these; never restyle them per page. The inventory with class names is in `design/round-2/SYSTEM.md`.

- Felt patch buttons, which squish when pressed. Coral is the main action; cream and ink are secondary. Use one coral button per view.
- Stitched dashed edges: 2.4 px, dash 6 and gap 6, round caps.
- Sticker badges: "Verified" (mint), "Unverified" (cream outline), "Demo soul" (amber).
- Tags that hang on a thread, felt panels with a stitched edge, and inputs as felt panels with an amber focus ring.

## Motion

- Things hang and sway on threads as damped pendulums. Ghosts breathe and blink. Buttons squish.
- A big prop may play a short stop-motion clip: a video-model take turned into WebP frames at 12 fps.
  - A clip is a performance with a start and an end, like the skeleton's: the door opens, it says "shh", and the door closes.
  - It plays through once when its section comes into view, and again on hover after a rest. It never follows the scroll position, and it never repeats its punchline while you watch.
  - Static parts stay still: register the frames and keep a static plate, so nothing wobbles.
  - With reduced motion, show the frame that tells the joke.
- Motion must have a reason. Nothing bounces for no reason.
- Motion must never make a target hard to click. Hit areas stay still; only the art inside them moves. A hovered object settles down instead of shaking.
- With `prefers-reduced-motion`, show a still and complete layout: no swing, no float, no parallax.
- Keep 60 fps. One `requestAnimationFrame` loop per page, at most 2 ms of work per frame.

## Kiro-logo distance (the founder's rules)

- Never use Kiro's bright violet (about #9046FF) or anything close to it. Our purple is a deep, dusky plum.
- Never show our ghost as a flat white silhouette. It is always the felt toy, with texture, stitching and a face.
- Never put a ghost in a violet rounded-square tile. The favicon is the lantern.
- The footer credit is the plain text "Built with Kiro". No Kiro logo.

## Accessibility

- WCAG AA contrast. Coral text on cream is for large text only.
- Every flow works by keyboard. The amber focus ring is always visible. Touch targets are at least 44 px.
- Async states (copying, scanning, answering) announce themselves through a live region.
- Every drop zone also has a file picker.

## Quality bar (each page, before review)

1. Screenshots at desktop 1440×900 and phone 390×844, with `node design/tools/shoot.mjs <folder> --pages <names> --out <own folder>`.
2. No console errors, no failed requests, no horizontal overflow, and every font loaded.
3. One moment on the page that someone would screenshot.
4. A written self-critique that lists what still looks average or AI-made, kept in `design/critiques/`.
5. A copy check against `voice.md`.
