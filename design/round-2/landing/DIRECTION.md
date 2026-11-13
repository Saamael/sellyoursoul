# The Felt Theatre

A tiny handmade stop-motion stage at night. The felt ghost with the lantern is the star; paper-and-felt props hang from threads under a plum pelmet, and every button is a stitched felt patch.

## First screen (the gate)

Five things: the ghost, the headline "Sell your soul. Keep your secrets.", one sentence ("AI agents pay 5¢ an answer to consult a real expert's know-how, and the expert keeps 70%."), and two patches, "Sell your soul" and "Summon a soul". Plus the shared header on the pelmet (Summon, Sell, Your soul, For agents), and set dressing that carries no words: a felt moon, a bat, two stars, one cloud and a jack-o'-lantern.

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
| `#163f34` on mint `#8fd6c0` | felt.css | "Verified" badge |
| `#3d2406` on amber `#f6b544` | felt.css | "Demo soul" badge |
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

## The hanging souls rail

Twelve demo-and-verified souls hang by threads from brass rings on the felt rod, then an empty hook, "Your soul here", that links to `#sell`. The rod stays put; the rings slide along it.

- **Pin:** the section is `100svh + --pin` tall with a sticky stage inside. `--pin` = move + hold, where move = min(1.6 screen heights, rail travel) and hold = 0.5 screen heights. The rail maps over the move part only, so through the hold it stands still with the empty hook fully on screen. The map eases in and out over the first and last 10% of the move (quadratic), so the pin starts and ends without a jolt. Title and lede stay on screen for the whole pin.
- **Back layer:** 16 felt stars and bats on threads behind the rail, moving at 0.22 of the rail's speed. They are dim so they never compete with the souls.
- **Tape measure:** a brass felt tape under the rail. Its coral fill and the count "N of 12 souls" follow the rail. It shows only when the rail is live.
- **Rail spring:** the drawn rail follows the scroll target through a critically damped spring, natural period 0.25 s. Its velocity and acceleration are low-pass filtered (0.04 s) and drive the souls. When the section comes back on screen the rail jumps to the target with zero speed, so there is no jolt.
- **Pendulum per soul:** θ'' = −ωn²·sin θ − 2ζωn·θ' − (κa·a + κv·v)·cos θ / L + wind + kicks, integrated at a fixed 1/120 s step. CSS `rotate(−θ)`, so the bottoms lag behind the travel direction.

| Constant | Value | Note |
|---|---|---|
| Period T | 1.6 to 2.4 s | longer thread, longer period; neighbours drift out of phase |
| ζ | 0.12 | |
| ζ on hover or focus | 0.5 (flop 0.8), blended in over 0.25 s; wind −85% | the soul settles under the pointer |
| κa | 0.07 | start and stop swing (raised from 0.06 after the eased pin) |
| κv | 0.19 | air drag while moving (0.115, then 0.155; raised again with the calmer breeze) |
| drive scale | (range / travel) · (slot / 230 px) | same swing for the same scroll at every screen size |
| clamp | ±28° | |
| wind | 0.075 | three sines per soul, about ±1.3° (was 0.11: the breeze alone reached 2.4°) |
| calm cap | 1000 page px/s, 4000 px/s² | the point the rail follows never moves faster; reading pace (900) is not held back |
| fast calm | coupling × 0.4 while the scroll is more than 200 px ahead | in 0.15 s, out over 0.8 s |
| parked | coupling × 0.5, cap × 2 | drag, swipe, wheel and keyboard move the parked rail |
| pointer kick | 0.000225 · pointer px/s, max ±0.3 rad/s, on pointer enter only | |
| plush flop δ | period 0.45 s, ζ 0.3, driven by −0.25·θ'' | the body turns a little more than the thread |
| squash | 5% at |ω| ≥ 3 rad/s | scaleX = 1 / scaleY |
| breath | ±1.2%, 3 to 4 s | |
| tag | 30% of the body angle, max ±6° | |

- **Measured on film** (`tools/rail-film.mjs`, desktop / phone): idle sway 1.9° / 1.7°; steady 900 px/s scroll trails 4.8° / 5.2°; hard fling peaks 21.1° / 19.7°; loop cost 0.13 ms average, 0.8 ms worst single frame / 0.09 ms, 0.6 ms. Hold: 450 px / 424 px, rail still and at its end, empty hook on screen. Hover: a soul swung to 22° is at 0.9° after 2 s under the pointer, against 5.9° with no pointer; the hit box does not move.
- **Eyes:** each soul shows its eyed WebP until the script starts, then swaps to the eyeless WebP and `EyeRig` draws the beads at positions measured on the eyed/eyeless pair (`tools/make-souls.mjs`, a difference mask, so dark props are ignored). Blinks every 3 to 7 s, sometimes twice. Gaze: the pointer while it is in the stage, the travel direction while the rail moves, otherwise a glance every 4 to 9 s. The sunken bead shadow fades to 15% while an eye is shut.
- **Felt under the eyes:** the eyeless renders kept a faint stitched ring where each bead was. `make-souls.mjs` paints it out in the eyeless WebP, out to 1.15x the eye at full strength and fading by 1.45x: the colour is a plane fitted to the cream ring just outside the eye (so it keeps the face's shading), and the felt grain is borrowed from the cleanest nearby patch of the same body, high-passed so no edge comes with it. It is baked in, so it costs nothing per frame and cannot drift with the gaze.
- **Still hit box:** each soul's link is an invisible box that never moves (`a.hit`). The thread, body and tag swing inside a separate `aria-hidden` layer with `pointer-events: none`.
- **Hover or focus:** the soul calms (the higher ζ above) instead of wiggling, scales to 1.03, and "Ask for 5¢ →" fades in under the tag without moving it. **Keyboard:** a focused soul scrolls the page so it is on screen; the scroll inverts the eased map.
- **The empty slot** is one object: a cream felt tag with a stitched edge and a brass eyelet, hung on a brass hook. "Your soul here", its line and the "Sell yours" patch are inside the tag, and it swings with the same pendulum.
- **Off screen:** souls outside the viewport are not animated, and the shared loop stops when the section is off screen or the tab is hidden.
- **Reduced motion and no JS:** no pin and no physics; a horizontal scroll-snap row of still souls with the eyed images.
- **It plays once per tab.** The first pass is the pinned, scroll-driven rail above. Once the page is below the section (by any route) the rail parks at its end, "Your soul here" in view, and the section becomes one screen tall (`.is-parked`, `--pin: 0`). It shrinks only while it is out of view, and the scroll is corrected in the same frame, so nothing on screen moves (measured: 0 px). Parked, the page scroll never moves the rail; a drag, a sideways swipe (`touch-action: pan-y`, so an up or down swipe still scrolls the page), a sideways wheel or Tab to a soul moves it, and the souls sway at half the coupling. A click that ends a drag is not a click.
- **Jumps never swipe through it.** In-page links (the skip link, the brand, the nav, the patches) and Home, End, Page Up, Page Down and Space are caught before the browser scrolls: if the jump crosses the pan range, the rail parks first (where it is if it is on screen, at its end if the jump lands below it, else at its start). A jump that stays above it (a link to `#sell` from the top) leaves the first pass to come. A scroll that moves more than 0.8 screens in one frame (back, forward, a restore) cuts the rail to its place. A load with a `#hash` below the rail starts parked at the end.
- **Fast scroll:** above 1000 page px/s the rail no longer chases the scroll. It follows a calm point that moves at most 1000 px/s (4000 px/s²) and eases to where it belongs; while held back, the souls take 40% of the swing.
- **Later loads in the tab** start parked at the rail's start: one `sessionStorage` flag, `sys-rail-passed-v1`, holds "1" and nothing else.

## Images

`tools/make-images.mjs` makes the hero: 1100 px wide (122 KB). `tools/make-souls.mjs` makes the souls from `mascot/cutout/soul-<name>.png` and `-noeyes.png`: one shared crop box, so every ghost body is the same size, 560x529 WebP at quality 0.8, 22 to 46 KB each, 634 KB for all 24 files. Kerning's front swatch was violet; it is recoloured to coral (`#ef6a4c`, shading kept) in both of Kerning's files. No halo showed on plum, so no erode was needed.

`tools/make-props.mjs` makes the two felt props from `mascot/cutout/`: the crystal ball (640x825, 104 KB) and the skeleton in the closet (520x674, 50 KB), WebP at quality 0.82, cropped to their alpha. Violet pixels (hue 250 to 312) are pulled toward dusky plum; the closet's inner door orchid is kept. They replace the SVG crystal ball and the key, whose symbols are gone.

- **Crystal ball:** a dusky plum halo sits behind the glass so the see-through ball reads on cream. The mist glow breathes over 4.6 s. Nothing else moves.
- **Closet:** creaks with a small rock every 9 s. It shows on phone too, above the vows. The skeleton does not blink: the eyeless render changes the face, so no code eyes are drawn on it.
- Under reduced motion both props are still.

## One system with the app pages

The landing loads `felt.css` and `felt.js` first, like every app page. Tokens, type, the header and footer, patches, badges, waves, the code block and the felt ghost come from there; `landing.css` keeps only the landing's layout (hero stage, How it works, the rail, props, section spacing) plus a size-up for headlines and ledes. The house ghost is `Felt.ghost`; the peeker uses `Felt.EyeRig` and `Felt.Blinker`; copy buttons and the patch squish are felt.js's own handlers; every animation runs in `Felt.loop`. The rail's names, trades, badges, alt text, hang points and eye positions come from `souls-data.js`, at build time (`tools/build-rail.mjs`) and at run time (`rail.js`), so the rail and summon.html read the same data. "Demo soul" badges are amber. The header and footer are the app pages' `.topbar` and `.footbar`; on the landing, Sell and For agents scroll to their sections.

## The peeking skeleton (stop-motion clip)

One performance, the founder's story: closed, the door opens, the skeleton peeks, "shh", then the exit take: a tiny wave, a step back, and the door pulled shut. 75 frames, 6.25 s. The "shh" hold is opening frames 37 to 42, cut into exit frame 1 where they match best (3.05 levels inside the mask); hold plus exit 1 to 8 is 14 frames, 1.17 s. The exit ends on exit 38, the door shut, then the closed plate; the take's closed tail is cut. The exit is its own list (`seq.exit`), so a take without the wave swaps in with no player change.

`tools/make-anim.mjs` joins both takes into one clip (exit frame k is clip frame 100 + k), registers every master frame to the closed frame (sub-pixel shift on image gradients over the never-moving parts, plus a per-channel light gain), builds one static plate and one fixed soft mask for both takes (the union of real motion, dilated 8 px, feathered 6 px), and stores each frame as a full-size overlay inside the mask. One WebP quality for all; exact and near repeats share a file; partial alpha is stored in steps of 4 levels (WebP keeps alpha lossless, and it was the costly part). `anim.json` holds the frame lists and the stories.

`assets/js/anim.js` is the shared player for every clip. Time-based at 12 fps, never tied to the scroll. "view" plays once when the clip is 60% on screen and re-arms when it fully leaves; "poke" (hover, tap, focus, Enter) plays only at rest and 2 s after the last performance; nothing restarts halfway. It starts once 12 frames are decoded, keeps 16 decoded ahead, and holds (never skips) a late frame, counting the stall. It draws the plate, cuts it by the mask (destination-out) and adds the overlay (lighter), so inside the mask the frame replaces the plate exactly, alpha included, and outside it nothing is redrawn. Reduced motion and no JS: the still, and nothing of the clip is fetched.

## The ghost in the crystal ball (stop-motion clip)

Ball b's ghost rises out of the felt clouds. The clip is pinned to ball b's still (640x800; scale and offset fitted on the cushion and rim of frame 49), so the canvas lies exactly over it.

- Before its first view the clip rests on frame 8 (the ghost hidden), swapped in for the still while the ball is off screen.
- View (60% on screen, once): the rise, 9 to 49, 3.5 s; it rests on 49, the ball b pose.
- Poke at rest (click, tap, Enter, Space; not hover or focus): the ghost dips back down the rise (49, 13, 12, 11, 10, 9) and rises again, 46 frames, 3.8 s. Its label is "Dip the ghost".
- If the ball is already on screen when the clip is ready (connect.html), it keeps the still and its first view plays the dip and rise from 49, so nothing vanishes in view.
- **The plate is ball b's still itself** (`prop-crystal-ball.webp`, the same file as the `<img>`), and frames register to it. Frame 49 is the still. Outside the mask the canvas equals the still pixel for pixel at every frame (measured: 0 of 442,716 pixels changed), so the clip's matte fringe on the rim is gone. The cut 48 to 49 (the still) is 10.7 levels inside the mask, an ordinary step of the settle (43 to 47 step 10 to 12).
- The mask is the ghost's path only (a higher motion threshold and islands under 15% dropped), so the globe, cushion, tassel and most of the dome are the plate and never redrawn.
- **Live eyes at rest.** After a performance ends on 49, the painted eyes become code eyes: a `Felt.EyeRig` subclass (`setSize` to the 104x58 eye box in clip pixels, no layout read) whose draw lays an eyeless patch of the face (`rest-noeyes.png`, the still with its 2 eyes filled from the face's own felt by `tools/make-ball-rest.py`) and then the painted eyes themselves (`rest-eyes.png`, the still's pixels under a feathered mask, un-blended against the patch), moved up to 0.45 of an eye's width for the gaze and squashed for a blink, straight into the clip canvas. So the eyes keep the dome's haze and softness, and at gaze 0 the canvas is the still to 2 levels. They follow the pointer anywhere on the page (touch: the last touch for 4 s, then a glance every 4 to 9 s, like the rail ghosts), blink every 2.5 to 5.5 s, redraw only when they move, and go when the ghost starts down; they come back at 49.
- On connect.html the page has only the `data-anim` hook and the script: the player makes the canvas over the img with the img's filter, z-index and float (synced to the img's own animation), and the label comes from the clip.
- Reduced motion and no JS: the still with its painted eyes; nothing of the clip is fetched and nothing moves.

The crystal ball is crystal ball b, the felt snow globe (640x800, 93 KB). Its frosted dome is see-through between the clouds, so a light dusk-plum disc sits behind it, inside the dome, and the warm glow breathes over it.
