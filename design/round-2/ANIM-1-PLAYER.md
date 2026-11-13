# Animation 1, part 2: play the peeking skeleton on the landing page

The clip is made (`design/round-2/mascot/ANIMATION-LOG.md`). It has 48 RGBA frames at 12 fps, cropped to one shared 799×1044 box, in `design/round-2/mascot/anim/skeleton-closet/frames/`. The frames are git-ignored. Make them again from `alpha.webm` with the ffmpeg path given in `ANIM-1-SKELETON.md` if they are missing. To see the motion, look at `sheet.jpg` and `preview.webp` in that folder.

What happens in the clip:

| Frames | What happens |
|---|---|
| 1 to 7 | closed |
| 8 to 16 | the skeleton's hand pushes the right door open |
| 17 to 32 | it peeks out |
| 33 to 48 | it holds the "shh" pose (one blink frame at 43) |

## What the founder asked for

The skeleton in "No skeletons leave your closet" plays when you scroll to it and when you hover over it. It stays a stop-motion puppet, never smooth video.

## Behaviour

1. **Scroll.** As the trust section comes into view, scroll progress picks a target frame from 1 to 36: the door opens, the skeleton peeks and ends on "shh". Scrolling back up runs it backwards, so the door closes.
2. **Stop-motion steps.** The frame shown steps toward the target one frame at a time, at 12 fps. It never skips frames and never tweens, even on a fast scroll.
3. **Hover, focus or tap** (when open): a peekaboo. Step back to about frame 14, then forward to the end, at 12 fps. Wait 1.5 s before it can play again.
4. **Idle at rest:** show the blink frame (43) for 2 frames every 4 to 7 s, with the same timing as the ghosts' blinks.
5. **Reduced motion and no JS:** show a still `<img>` of a "shh" frame from the clip, not the old still, so the two match. This replaces `prop-skeleton-closet.webp` on the page.
6. Remove the CSS creak wherever the clip runs.
7. VEED removed the ground shadow, so draw a soft, still shadow under the feet.
8. Pull violet toward plum in every frame with the same recolour as `make-props.mjs`, keeping the inner door orchid, so the clip matches the cast.

## Budget

- At most 450 KB of motion frames in total. Load them only when the section is within 1.5 screens.
- At most 24 MB of decoded frames at any time. Keep a sliding window of `createImageBitmap` frames around the current one. Never decode on the draw path.
- Draw only when the frame changes, inside the one shared loop (`Felt.loop`). At most 2 ms per frame.
- Ways to fit:
  - Crop each frame to the area that changes, over one still base layer. The wardrobe moves at most 2 px.
  - Use smaller frames while it moves, and a sharp frame at rest.
  - Drop some of the closed frames (1 to 7).

## Files

| What | Path |
|---|---|
| Web frames | `assets/img/anim/skeleton-closet/` (you own it) |
| Frame tool | `tools/make-anim.mjs` |
| Player | `landing.js`, or `assets/js/anim.js` if it stays small |

Do not edit `felt.css`, `felt.js` or `souls-data.js`. If the player needs a new shared helper, keep it in your file and list it for later.

## Gate

- **Films** of:
  - scroll-in (closed to "shh");
  - scroll-out (back to closed);
  - hover peekaboo;
  - phone tap;
  - reduced motion.
- **Measured:** the total frame bytes, the peak decoded memory, the loop cost and the frame order (no skipped frames).
- Every rail gate still passes. No console errors.

## Report (short)

- the bytes and memory;
- the films;
- what you cut, and why.
