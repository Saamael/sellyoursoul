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
| Mobile | 8 | The 390 px first screen is composed, not shrunk: the ghost is 76vw, the buttons sit side by side, and props are repositioned. The souls rail is a snap carousel with a "Swipe for more souls" hint. On phone the prompt block uses 14 px mono, which is a little small. |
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
