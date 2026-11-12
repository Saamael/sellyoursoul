# The Felt Theatre

A tiny handmade stop-motion stage at night. The felt ghost with the lantern is the star; paper-and-felt props hang from threads under a plum pelmet, and every button is a stitched felt patch.

## First screen (the gate)

Five things: the ghost, the headline "Sell your soul. Keep your secrets.", one sentence ("AI agents pay 5¢ an answer to consult a real expert's know-how, and the expert keeps 70%."), and two patches, "Sell your soul" and "Summon a soul". Plus a minimal nav on the pelmet, and set dressing that carries no words: a felt moon, a bat, two stars, one cloud and a jack-o'-lantern.

## Palette

| Role | Hex |
|---|---|
| Night (main dark block) | `#2a1b3d` |
| Night deep (hills, shadows) | `#1c1129` |
| Pelmet berry | `#5a2447` |
| Cream (main light block, ghost) | `#fbf1e1` |
| Coral (primary patch) | `#ef6a4c` |
| Coral ink (accent words on cream) | `#b8391d` |
| Amber (accent words on night, stars, lantern) | `#f6b544` |
| Mint (verified, copied) | `#8fd6c0` |
| Gravestone lilac | `#b6a9c9` |

There is no bright violet anywhere. Our purple is a dusky plum (`#2a1b3d`), far from Kiro's `#9046FF`.

Contrast (WCAG 2.1 ratios, measured):

| Text on background | Ratio | Use |
|---|---|---|
| cream `#fbf1e1` on night `#2a1b3d` | 14.19 | headlines, body on night |
| amber `#f6b544` on night | 8.78 | accent words, links |
| lilac text `#d8c8ea` on night | 10.11 | muted body on night |
| prompt text `#f3e6d0` on night | 12.88 | prompt block |
| mint `#8fd6c0` on night | 9.49 | copied status |
| night on cream | 14.19 | headlines, body on cream |
| muted ink `#5b4a6e` on cream | 7.08 | step and trust body |
| coral ink `#b8391d` on cream | 5.16 | accent words (large display type) |
| green `#1d6b55` on cream | 5.71 | copied status on cream |
| night on coral `#ef6a4c` | 5.17 | coral patch label |
| `#1d4f42` on `#bfe8db` | 7.02 | "Verified" badge |
| `#4a3a63` on `#e6dcf2` | 7.65 | "Demo soul" badge |
| night on gravestone `#b6a9c9` | 7.19 | ledger numbers |
| `#3b2a50` on gravestone | 5.82 | ledger labels |
| cream on berry `#5a2447` | 10.56 | nav on the pelmet |

All pairs pass AA for body text (4.5:1).

## Type

- Display: **Jolly Lodger** (Font Diner, OFL). A hand-cut, wobbly, slightly gothic face with Halloween character that stays readable. Used only at 26 px and up: headlines, patch labels, step titles, soul names, ledger numbers.
- Body: **Nunito** 400/700/800 (OFL). Rounded and friendly, like the felt; it is easy to read at 16 to 23 px.
- Sentence case everywhere, normal letter-spacing. No dripping fonts.
- Scale: hero 64 to 96 px on phone, 110 to 168 px on desktop; section titles 56 to 118 px; body 18 px; lede 19 to 23 px.

## Texture

- Felt: an SVG `feTurbulence` filter displaces prop edges by about 2 px and adds grain, so props look cut from felt instead of drawn as vectors.
- Stitches: dashed strokes inset on every prop, patch, card and seam.
- A faint grain overlay on every block (an inline SVG noise tile, overlay blend, 22%).
- Section dividers are wavy felt edges with a stitched seam just inside.

## Motion rules

- **Ghost float:** a 4.4 s sine, amplitude 2.8% of ghost width. The floor shadow shrinks and fades as the ghost rises.
- **Tilt:** up to 12° rotateY and 7° rotateX toward the cursor, plus a slow 1.2° sway. A smoothed follow (about 150 ms to settle), so it never snaps.
- **Eyes:** drawn in canvas over the eyeless render. Positions were measured on `cutout/house-ghost-b-felt.png` with a blob finder (`tools/make-images.mjs`) and checked by overlay. Each eye is a glossy black bead with a warm rim, a sunken shadow, a window highlight that slides a little against the gaze, and a small lantern glint. The beads shift up to a quarter of their radius sideways and a fifth of it up or down.
- **Blink:** random, every 3 to 6 s; 70 ms close, 40 ms hold, 80 ms open; 18% chance of a double blink. A closed eye is a dark curve. In `?demo=1` the first blink fires at 1.5 s and holds for 650 ms, so a screenshot can catch it.
- **Keyboard:** the ghost looks at whatever has keyboard focus. **Touch:** it looks at the last tap.
- **Lantern:** layered sines (2.2, 7.3, 13.1 Hz) plus a little noise, eased, drive the glow opacity on the ghost and the pumpkin. It flickers softly and never strobes.
- **Props:** each hanging prop is a damped spring: a gentle idle sway, and scroll speed kicks it. Clamped to ±14°.
- **Patches:** hover lifts 3 px. Press squashes the patch to 105% × 86% and drops it 5 px in 80 ms, then springs back with `cubic-bezier(.3, 1.6, .5, 1)`. Keyboard presses squish too.
- **Ledger:** a number pops (scale 1.14, −3°) only when it changes.
- Nothing else moves. Text never moves.
- **Reduced motion:** the ghost is still, with eyes open and looking slightly down at the buttons. No blink, no flicker, no sway, no pops. The ledger still updates its numbers.
- All animation pauses when it is off-screen (IntersectionObserver) and when the tab is hidden (rAF).

## Copy voice

Short and pun-led, one joke per headline, and the line under each headline says plainly what happens. "Four clicks to the other side." "Meet the souls. They don't bite." "Let your agent do the summoning." "Business is dead good." "No skeletons leave your closet." "Ready to haunt the internet?"

## Images

`tools/make-images.mjs` turns the FLORA cut-outs (`mascot/cutout/*.png`) into WebP with alpha. The hero is 1100 px wide (122 KB). The souls share one crop box, so all the ghost bodies are the same size: 720 px, 31 to 59 KB each. No halo showed on plum, so no erode was needed.
