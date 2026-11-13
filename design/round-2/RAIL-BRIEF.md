# Round 2 brief: the hanging souls rail

Update the landing page's "Meet the souls" section (`design\round-2\landing\`). Everything in `LANDING-BRIEF.md` and `DECISIONS.md` still applies.

## What the founder asked (2026-11-13)

The hanging souls are loved. Animate them so they move on their own and clearly hang from the rod. When the visitor scrolls, the rail moves, the souls slide along it, and more souls appear. They swing left and right, more or less depending on how fast the visitor scrolls.

## Decision: 2.5D, not 3D models

The swing is a rotation around the top of the thread, in the screen plane. Flat cut-outs do this perfectly and keep the felt look of the FLORA renders. Build no 3D models in this task. A separate 3D test may come later, for the hero only.

## Assets

- Existing: `design\round-2\mascot\cutout\soul-<name>.png` for lightkeeper, bevel, funnel-keeper, quiet-ledger and easing (eyes baked in).
- Arriving while you work (a helper is generating them): seven new souls, and an eyeless version of all twelve.
  - `cutout\soul-<name>.png`: eyed
  - `cutout\soul-<name>-noeyes.png`: eyeless, same framing
  - `GENERATION-LOG.md` in that folder ends with "BATCH 3 DONE" when all are saved.
- Build the mechanics with what exists. Use clearly marked stand-ins for missing souls. Swap in the real files once BATCH 3 DONE appears, and check again before your final shots.

New souls (all are demo souls):

| file name | Name | Trade | Prop, for alt text |
|---|---|---|---|
| golden-hour | Golden Hour | Product photography | a vintage felt camera; mustard beret |
| mise-en-place | Mise en Place | Restaurant kitchens and menu costing | a copper saucepan with a wooden spoon; chef's hat |
| low-end | Low End | Music production and mixing | teal headphones; a vinyl record |
| kerning | Kerning | Type and brand identity | a fan of colour swatches; bow tie |
| root-cause | Root Cause | Debugging and incident response | a brass magnifying glass; a felt ladybug |
| green-thumb | Green Thumb | Houseplants and small gardens | a potted plant; straw sun hat |
| grain | Grain | Woodworking and furniture | a small wooden chair; carpenter's apron |

Rail order: The Lightkeeper, Bevel, The Funnel Keeper, Quiet Ledger, Easing, Golden Hour, Root Cause, Mise en Place, Kerning, Low End, Green Thumb, Grain. Then an empty ring and thread whose tag says "Your soul here" with a "Sell yours" link to `#sell`.

If a new soul's image has a visible problem, leave it out and say so. Twelve is the target, not a must.

## Structure

- The felt-wrapped wooden rod stays put and spans the full width.
- Each soul hangs by a thread from a small brass ring around the rod. The rings slide along the rod as the rail moves.
- Each soul keeps its felt name tag below it (the current style).

## Scroll coupling

- Pin the souls section while the rail travels. The outer section is tall enough; inside it, a stage with `position: sticky; top: 0; height: 100svh`. Scroll progress through the section maps linearly to the rail's horizontal offset. Souls enter from the right and leave on the left.
- The pinned distance is at most 1.6 screen heights at any size. Tune the soul width and the scroll-to-travel ratio to fit. The title and lede stay visible during the pin.
- The drawn rail follows the scroll target through a critically damped spring (natural period about 0.25 s). That gives it weight and a smooth acceleration signal. Native scroll stays; no smooth-scroll library.
- Keyboard: when a soul's link gets focus, scroll the page so that soul is on screen.

## Physics (one requestAnimationFrame loop for all souls)

Per soul: thread angle θ and angular speed ω.

```
θ'' = −ωn² · sin θ − 2·ζ·ωn · θ' − (κa · a_rail + κv · v_rail) · cos θ / L + wind(t) + kicks
```

- ωn = 2π / T. The period T runs from 1.6 to 2.4 s: a longer thread means a longer period, so neighbours swing out of phase.
- Damping ζ ≈ 0.10: two to four visible swings, settling in 3 to 4 s.
- a_rail and v_rail are the rail's horizontal acceleration (px/s²) and velocity (px/s), taken from the spring and low-pass filtered.
  - The acceleration term makes the souls swing when the rail starts and stops.
  - The velocity term is air drag: while the rail keeps moving, the souls trail behind, more the faster it goes.
  - The founder asked for "more swing the faster you scroll", so both terms matter.
- Tune κa and κv so a steady normal scroll keeps the souls trailing 4 to 8°, and a hard fling peaks at 20 to 26°. Clamp |θ| ≤ 28°.
- Direction: when the rail moves or speeds up to the left, the bottoms of the souls swing right (they lag). Then they swing back and settle. Check the sign on film: in CSS a positive `rotate()` around the top moves the bottom to the left.
- Wind: smooth idle noise (two or three sines at unrelated frequencies, with a per-soul phase) for ±1.5 to 2.5° of sway when nothing else happens.
- Kicks: a pointer brushing through a soul adds Δω from the pointer's horizontal speed, like brushing past hanging toys. Clamp to ±1.2 rad/s.
- Plush floppiness: the body turns a little more than the thread. Body angle = θ + δ, where δ is a fast spring (period about 0.45 s, ζ ≈ 0.3) driven by −0.25 · θ''.
- Squash and stretch along the thread: scaleY = 1 + 0.05 · min(1, |ω| / 3), scaleX = 1 / scaleY. Keep it subtle.
- Tag: it hangs under the ghost and stays readable. Counter-rotate it so it shows only about 30% of the body's angle, at most ±6°.

## Alive on their own

- Breathing: scale 1 ± 0.012, period 3 to 4 s, per-soul phase.
- Eyes: use the `-noeyes` cut-out with code-drawn bead eyes (reuse `EyeRig` and `Blinker`).
  - Blink at random every 3 to 7 s, sometimes twice.
  - Look at the pointer while it is in the section. While the rail moves, look the way it travels. Otherwise glance around every 4 to 9 s.
  - Measure each soul's eye centres and sizes on its eyed cut-out (extend `tools/make-images.mjs`) and store them in `tools/images.json`.
  - Show the eyed image until the script starts, so the page never shows eyeless ghosts.
- Hover or focus: a small happy wiggle (a kick on δ). The tag lifts 4 px and shows "Ask for 5¢ →".
- A click or tap still navigates at once.
- Souls far off screen are not animated. The loop stops when the section is off screen or the tab is hidden.

## Reduced motion and no JavaScript

- `prefers-reduced-motion`: no pin, no physics, no breathing, no blinks. The rail becomes a normal horizontal scroll-snap row; ghosts hang still with the eyed images.
- No JavaScript: the same static row, with the eyed images.

## Also fix (small)

- Phone hero: the hanging star overlaps "soul." and the moon sits behind "secrets.". Move them clear.
- Phone prompt text: 14 px is too small. Use at least 15 to 16 px.

## Performance

- Only transform and opacity change in the loop. No layout reads inside it after setup; cache sizes and re-measure on resize.
- Souls are WebP with alpha, about 600 px, lazy-loaded. New image weight at most about 700 KB in total.
- HTML+CSS+JS stays under 150 KB.
- Measure the loop's cost per frame with `performance.now()` on desktop and report it. Target: 2 ms or less.

## Verification

1. `node design/tools/shoot.mjs design/round-2/landing --pages index`. The first screen must not get worse.
2. Film the rail with a new `tools/rail-film.mjs`, at desktop and phone sizes: frames every 120 ms or so during a scripted scroll fling into and through the section, then 2 s of settling. Save contact sheets to `shots\rail-film-desktop.png` and `shots\rail-film-phone.png`. Also record a webm with Playwright's `recordVideo` to `shots\video\rail-desktop.webm`.
3. Reduced motion: a screenshot of the static row.
4. Keyboard: tab through the souls; each focused soul is on screen.

## Rules

Write only in `design\round-2\landing\`. No git commands that change anything. No installs. Never ship the 4K originals.

## Final report

- What moves and how, in three lines.
- The shots to look at first.
- The physics constants you chose.
- The loop's cost per frame.
- What is still weak.
