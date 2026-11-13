# The rail plays once, and the ghost in the ball looks at you

Two founder notes from 13 Nov, both on the landing. You built the rail and the clips, so both are yours. The lead commits after an independent check, as before. The base is `f69fe90`.

## 1. The rail plays once

The founder: the scroll-driven rail is nice the first time, because it shows every soul and ends on "Your soul here". After that it is overdone. Clicking a link, going home, or scrolling fast should never swipe through it.

What to build:

1. **First pass.** The first time a visitor scrolls down through the rail at an ordinary pace, it works as now: it pans, the souls swing, and it ends on "Your soul here" with the end hold.
2. **After that, an ordinary section.** The rail stops taking over the scroll. Its section becomes about one screen tall, and the rail stays parked where the pass ended, with "Your soul here" in view. A visitor can still move along it by dragging, a sideways swipe, a trackpad's sideways scroll, or the keyboard (a tag that gets focus comes into view). The souls sway gently with that movement.
3. **Nothing jumps.** The section shrinks only while it is out of view, and the scroll position is corrected in the same frame, so what is on screen stays put.
4. **Jumps never swipe through it.** In-page links, the brand (home) link, the skip link, the Home, End, Page Up and Page Down keys, back and forward, and a reload with a `#hash` all go straight to their target, with no pan on the way and no swing. A jump that lands below the rail counts as a pass, so the rail parks.
5. **Fast scrolling never whips it.** When a visitor scrolls faster than a reading pace (choose the threshold and report it), the rail does not chase the scroll. It moves at a calm speed at most, and no soul swings past 10 degrees. If the scroll slows down inside the rail, the rail eases to where it belongs.
6. **Once per tab.** Later page loads in the same tab start with the rail as an ordinary section, parked at its start. A flag in `sessionStorage` is fine; it holds nothing personal.
7. **Reduced motion:** never pinned. A still strip that scrolls sideways, with no swing.
8. **Phones:** the same rules. After the pass, a sideways swipe on the rail moves it, and an up or down swipe scrolls the page.

## 2. The ghost in the ball looks at you

The founder: when the ball stops, it stays still too long. Let the ghost rise the first time as it does now. After that, its eyes follow the mouse, like the ghosts at the top of the page.

What to build:

1. **View:** the rise plays as now and ends on frame 49.
2. **Then the eyes come alive.** Draw them in code with `Felt.EyeRig` (and `setSize`). They follow the pointer anywhere on the page and blink now and then, like the hero and rail ghosts. The hand-over from the painted eyes to the code eyes must not show: same place, size, colour and softness under the dome's haze. Prove it with a before-and-after strip.
3. **An eyeless rest image.** Make one from the ball's still, `assets/img/prop-crystal-ball.webp`. Remove only the ghost's 2 painted eyes; keep its mouth, blush and felt. The eyes are about 12 px wide, so fill them locally from the face's own felt with a feathered mask. No FLORA call is needed. Show it at 1:1 and at 3×. If the fill shows, stop and report.
4. **Build the rest from the clean still.** Outside the mask, the plate should come from the still, not from clip frame 49. The lead's 1:1 check found a faint dark 1 px fringe along the top-right rim of the dome on cream in the current plate; the still has none.
5. **Hover no longer replays the dip and rise.** The eyes following the pointer are the hover reaction. Click, tap, Enter and Space still play the dip and rise, so touch and keyboard visitors get it too. If "Wake the ghost" no longer fits, rename it (`voice.md`: a verb, 1 to 3 words, naming the result). The code eyes hide during the dip and come back at frame 49.
6. **connect.html** gets the same rest.
7. **Touch screens:** do what the rail ghosts do on touch. Never jitter.
8. **Reduced motion and no JS:** the still, with its painted eyes, and no eye movement.
9. **Cost:** the shared loop, at most 2 ms a frame. The eyes redraw only when they move.

## Rules

- `felt.css`, `felt.js` and `souls-data.js` belong to the pages designer, who is idle. If you need a change there, keep it additive and list it.
- Another agent is building a deploy copy of the site from this folder. Do not rename or move public files.
- Do not commit.

## Gate

The lead reruns an independent check, so report honestly.

**Rail**
- The first pass at reading pace passes every current rail gate except the fling gate, which this replaces.
- Fast scroll (report the speed you tested): no pan faster than your cap, and no soul past 10 degrees.
- After the pass, scrolling the page from top to bottom and back moves the rail 0 px. The section is at most 1.2 screens tall.
- An element below the rail keeps its position on screen within 1 px when the section shrinks.
- Every in-page link and the brand link, from the top and from the bottom: 0 pan frames, and no soul past 2 degrees.
- Drag, sideways swipe, sideways wheel and keyboard each move along the parked rail. The hit boxes stay still.
- A reload with `#agents` lands on its target, with the rail parked.

**Ball**
- The clip gates as before: story order, 0 skipped frames, 0 stalls, and no hold more than 40 ms beyond plan.
- Outside the mask, the ball equals the still, pixel for pixel.
- The eye hand-over differs by at most 3 levels.
- With the pointer at each corner of the window, the eyes turn toward it. A blink comes within 6 s. Nothing moves under reduced motion.

**Both:** desktop 1440×900 and phone 390×844, at 1× and 4× CPU, with 0 console errors, failed requests or overflow. Film sheets for the rail pass, a jump, a fast scroll, and the ball's rise into live eyes.
