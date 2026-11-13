# Self-critique: The Felt Theatre landing

Written after three runs of `design/tools/shoot.mjs` and a scrolled review of every section at 1440x900 and 390x844 (`tools/review.mjs`). `shots/report.json` shows no console errors, no failed requests, no horizontal overflow, and all fonts loaded.

## First screen (the gate)

- Count: ghost, headline (two lines, one `h1`), one sentence, two patches. Five. Plus a pelmet nav with three links, and wordless set dressing: moon, bat, two stars, a cloud and a pumpkin.
- 3 seconds: the headline and the two buttons carry it. The sentence says who pays (agents), how much (5¢) and who earns (the expert, 70%). A stranger gets "marketplace for expert answers" fast. "AI agents pay" is a less obvious hook for sellers than "get paid when your agent answers for you". That is the one thing I would A/B test.
- Halloween at first glance: yes. A ghost, a lantern, a full moon, a bat, a jack-o'-lantern, plum night and a spooky hand-cut face. It reads as Halloween without blood or cobwebs.
- Would the founder stop and stare? The ghost is big, warm and alive: it floats, tilts, follows the cursor and blinks. On desktop it holds about 40% of the frame. I think yes, at least for the first second.

## Scores (1 to 10)

| Item | Score | Why |
|---|---|---|
| 3-second clarity | 8 | Five elements, huge type, plain sentence. The seller benefit is implied, not stated. |
| Halloween at first glance | 9 | Unmistakable, and in the reference's spirit (plum and cream blocks, wavy seams, sticker buttons, puns) without copying it. |
| Mascot and motion | 8 | Code-drawn eyes sit exactly on the measured bead positions and look like glass. Blink, gaze, tilt, float, breathing shadow and lantern flicker all work. The tilt is a 2D image in CSS 3D, so it reads as a card turning, not a body turning, if you look for it. |
| Ease of use | 7 | Big patches, a working Copy (clipboard plus fallback, a live status, a clear copied state), keyboard squish, visible focus, a skip link, and the ghost watches the focused element. But "Summon a soul", the soul cards and "Drop it on the drop page" point at `summon.html` and `drop.html`, which are out of scope and do not exist yet. |
| Mobile | 8 | The 390 px first screen is composed, not shrunk: the ghost is 76vw, the buttons sit side by side, and props are repositioned. The souls rail pins and travels with the scroll on phone too (pin 1355 px). The prompt block is 16 px on phone (it was 14 px), and the star and moon now hang clear of the headline. |
| Copy | 7 | Each headline has one pun and a plain line under it. "Business is dead good" and "No skeletons leave your closet" land. "Four clicks to the other side" is fine. The footer line is generic. |
| Performance | 8 | HTML+CSS+JS is 59 KB. Hero image 122 KB WebP. Fonts 65 KB, preloaded. Other images are lazy, then fetched 600 ms after load. All loops pause off-screen. With every image loaded the page is 314 KB of images. |

## What still looks weak or average

1. **Mixed media mismatch.** The ghosts are photoreal felt renders; the moon, pumpkin, gravestones, key and crystal ball are SVG with a felt displacement filter. Next to the ghost they read as good vector art, not as felt. This is the biggest gap from "stop-motion stage". FLORA renders of 4 or 5 props in the same felt material would fix it.
2. **Ledger gravestones are flat.** The idea is good (numbers carved on felt tombstones that pop when they tick), but the tombstones are plain lilac shapes. They need the render treatment too, or at least stitched shading.
3. **Crystal ball colour.** It is a lavender (`#8f78c4`). That is not Kiro's `#9046FF` and it is a prop, not the ghost, but it is the one place a violet appears. Amber or teal would be safer.
4. **Souls row on desktop** is good but long-threaded and a little busy: five tilted cards at three different heights. On phone, Bevel's card peeks in with clipped text, which is intended as a swipe cue but looks cut off.
5. **Footer** is functional and forgettable. It has no character or prop.
6. **Tilt** is believable at small angles only; the image is flat. A real 3D or a layered parallax (body, arm, lantern as separate cut-outs) would make it feel more like a puppet.
7. **Demo blink** in `?demo=1` holds for 650 ms so the screenshot tool can catch it; in normal use a blink is 190 ms.

## Top 3 fixes next

1. Generate felt renders of the moon, pumpkin, gravestone, key and crystal ball in FLORA, cut them out, and swap them in for the SVGs.
2. Make the hero sentence speak to both doors more directly, for example "Your agent sells your know-how. Other people's agents pay 5¢ an answer." Test it against the current line.
3. Split the house ghost into layers (body, lantern arm, lantern) so the lantern can swing on its own with the float. It is a small effect that would add a lot of life.

## Round 2: the hanging souls rail

Checked with `tools/rail-film.mjs` (film, video, reduced motion, keyboard, closed eyes), two more runs of `shoot.mjs` and `review.mjs`. No console errors in any pass. `shots/report.json`: no failed requests, no horizontal overflow.

What works:

- The rail reads as weight on threads. A steady 900 px/s scroll trails the souls about 5°, a hard fling peaks at 22 to 24°, and they swing back past centre before settling. Neighbours drift out of phase because thread length sets the period.
- All twelve real souls are on the rail, 0 stand-ins, then the empty hook.
- Closed eyes show plain felt and a stitched curve, no ring (`shots/rail-blink.png`, quiet-ledger, golden-hour, green-thumb, kerning).
- Keyboard: 13 tab stops on desktop and phone, every focused soul on screen.
- Loop cost: 0.14 ms per frame on average on desktop. The worst single frame was 1.0 ms in one run and 2.1 ms in another (out of about 1,840 frames each).
- One flaw in the test tool: in one of three runs, the desktop measuring pass recorded no samples (all angles null) while every other pass worked. A re-run was clean. The cause is probably the loop not running yet when recording starts, and I did not fix it.

What is still weak:

1. **Settling is slower than the brief's 3 to 4 s.** 2.5 s after the fling phase ends (about 3.4 s after it starts), the largest swing on the rail is still 9° on desktop and 8° on phone. With a 2.4 s period and ζ 0.12, 4 s is under two swings. Raising ζ toward 0.2 would settle in time but leaves only one or two visible swings. I kept the livelier motion; it is one constant to change.
2. **Patched felt is close, not perfect.** Quiet Ledger's face sits in the cap's shadow, and its painted-out eye areas are a shade darker than the cheek around them. While the eyes are open the beads cover it. In a blink at 2x it shows as a soft smudge, not a ring.
3. **Kerning's fan** now has coral next to red and orange, so the warm end of the fan is crowded. A teal or mint swatch would separate better, but the lead asked for coral.
4. **Lilac is still present in props**: Easing's ribbon and the bodies' rim light are lavender. They come from the renders and are far from Kiro's `#9046FF`, but they are the nearest thing to violet on the page.
5. **Two images per soul.** Each visitor with motion on loads both the eyed and eyeless WebP (about 50 KB per soul). 634 KB for all 24 files is under the 700 KB budget, but only just.
6. **The pin is long on desktop**: 1440 px, the full 1.6 screens. Twelve souls at 1440 px wide need it, and the title stays visible, but a visitor who wants to skip the section scrolls through it.

## Round 3: the founder's feedback

Checked with `tools/rail-film.mjs` (now with end-hold and hover checks), `shoot.mjs` and `review.mjs`. No console errors, no failed requests, no horizontal overflow.

What works:

- Souls are easy to click. The link box stands still, and a soul under the pointer settles from 22° to under 1° in 2 s.
- The hold leaves the empty hook in full view with the rail still, on desktop and phone. The tape reads "12 of 12 souls" there.
- The steady trail stays at 4.8° / 5.2° after the eased pin, inside the 4 to 8° band.
- The felt crystal ball and the closet match the ghosts. The SVG ball and the key are gone, so item 1 of "What still looks weak" in round 1 is fixed for these two props.

What is still weak:

1. **The plum halo is quiet.** On cream it reads as a soft grey-plum shadow more than a glow. The glass rim now shows, but a felt backdrop would be more theatrical.
2. **The skeleton never blinks.** The eyeless render has closed-eye dimples and pink cheeks, so a swap would flicker. It is the one face on the page that is not alive.
3. **The back layer touches the tape.** At the end of the pin a dim bat sits behind "12 of 12 souls" on desktop, and a star does on phone. It is readable, but it looks accidental.
4. **The film tool is flaky on desktop.** One run captured only 2 frames of the contact sheet (screenshots stalled), the next captured 34. The measuring pass is unaffected.
5. **Image weight grew.** The two props add 154 KB. All images in `assets/img` are now 1.09 MB, including a key prop that is not mine.

## Round 4: one system with the app pages

Before and after shots match at desktop and phone, except where the change was asked for: amber "Demo soul" badges, the shared header and footer, and a bigger closet on desktop. All rail gates pass.

Still weak:

1. **Rail tags are taller.** The shared badge is bigger than the old rail badge, so "5¢ an answer" and "Demo soul" no longer fit on one line in most tags. Tag heights now vary a little more across the rail.
2. **The phone header has two rows**, as on the app pages. The hero starts 36 px lower; the first screen still fits above the fold at 390x844, with less air under the buttons.
3. **Hero prop threads are zero length**, as they have been since round 1 (a shared `.thread` rule). The props hang right under the pelmet, which looks intended, but the thread markup does nothing.

## Round 5: the peeking skeleton and the snow globe

- Moving frames are half size, so at 2x they are a little softer than the sharp rest frames; the switch shows only as the clip settles. No seam is visible at the box edges in the films.
- The closed frame's box is almost the whole wardrobe (42 KB), because the light on the wardrobe drifts across the clip.
- The page now loads about 140 KB more images on desktop when the clip plays (still plus frames, minus the old prop).
- The snow globe's dome is frosted lilac from the render. It is far from Kiro's violet, and the plum disc behind it pulls it toward dusk, but it is still the palest purple on the page.

## Round 6: the skeleton's story

- The closing is the opening reversed, so the skeleton walks backwards into the dark, hand first. It reads as rewinding until the real exit clip arrives.
- The jump from the end of the hold (frame 48) to the start of the reverse (frame 36) is a small hand shift.
- The skeleton is 647 KB in all (plate, still and 32 overlays), just under the 650 KB budget, at WebP quality 0.66. The real exit clip will need its own room: dropping more near-repeats or a lower quality.
- With the CPU throttled 4x, 2 or 3 loop frames out of about 1,600 took 2.1 to 3.1 ms, all in the decode feed. At normal speed the worst frame is 0.7 ms.

## Round 7: the exit take and the rising ghost

- The exit take is lit a little differently from the opening take. The joint into the exit is clean (3.05 levels), but the cut from exit 38 to the closed plate is 9.6 levels: the shut door brightens by a shade as it lands. The door's own swing hides most of it.
- Exit 35 to 36 is the take's own fast swing: the door goes from wide open to nearly shut in one frame (81.8 levels unregistered). It reads as a slam, which suits the "shh", but it is the biggest step in the clip.
- The ball's plate is the clip's frame 49, not ball b's still, so after the swap the rim carries the video matte's slightly ragged dark fringe at the top right. It shows on cream at 2x if you look for it.
- The dip's first step, 49 to 13, moves the ghost down and changes its mouth and arms at once. It reads as one stop-motion step, but the arm vanishes in that frame.
- Budget: the skeleton holds Q 0.66 only because partial alpha is stored in steps of 4 levels; the ball is at Q 0.6 with three frames held on twos. Both sit at their limits: the skeleton's clip plus its still is 997,271 bytes of 1,000,000, and the ball is 699,361 bytes of 700,000.
- The landing ledger's number formatter (`toLocaleString('en-GB')` on every tick) cost 56 ms frames at 4x CPU and held the ball's frames. It now uses one `Intl.NumberFormat`, and the pop is a Web Animation instead of a forced reflow.

## Round 8: the rail plays once, and the ghost in the ball looks at you

- The first pass is a little calmer than before. To keep links and the breeze under 2° the wind is 0.075 (was 0.11), and the rail follows a capped point; κv went up to 0.19 to compensate. The 900 px/s steady trail is 3.7° / 4.1° (was 4.8° / 5.2°), and the stop at the end of the travel now swings up to 13 to 15°, more than before.
- Parking corrects the scroll by the removed height (1,890 px on desktop) while the section is out of view. A touch fling still running at that moment may lose its momentum on some phones; the tests drive the scroll in page script, not with a real finger.
- Page Up and Page Down from inside the rail park it where it is, but the souls keep the swing they already had: up to 2.2° in the tests.
- The code eyes are the painted eyes moved and squashed, so a blink is a squash with a soft dark line, not a felt lid. At 2x it reads as a blink, but it is the least handmade thing on the ball.
- The fill under the eyes is a smooth membrane plus grain borrowed from the forehead. At 3x the filled area is a shade smoother than the felt around it; at 1x it does not show.
- The eyes move at most about 2 CSS px on desktop, so their gaze is subtle at the ball's size.
- With the CPU throttled 4x, a handful of loop frames per run take 2 to 7 ms (the first eye draws and the clip's decode feed); at normal speed the worst frame is 1.5 ms.
