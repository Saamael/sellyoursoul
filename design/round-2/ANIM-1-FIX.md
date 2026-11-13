# The skeleton clip: fixes from the founder's notes

The founder watched the clip live and reported four things:

1. "Some wobbling of the door."
2. It "says shh too often".
3. "I see some freezes", maybe because of their PC. Make it robust anyway.
4. What it should do instead: "open the door, show shh, then close the door".

## What the lead found in `anim.js` and `make-anim.mjs`

- **Freezes, from the scroll scrub.** The clip follows the scroll position, so it stops mid-door whenever the scroll stops. That reads as a freeze.
- **Freezes, from stalls.** A frame waits until it is decoded, so it is never skipped. But decoding is fed only on step ticks, one bitmap at a time, in a small window. When a frame isn't ready, the clip holds.
- **Wobble.** Each frame draws only its changed box over the "shh" base, so outside the box you see a different frame's wardrobe. Kling's ±2 px drift and light drift then jump at the box edges. The moving frames are half size and the end frames full size, so the sharpness pulses.
- **"Shh" too often.** The clip rests on "shh" forever, blinks on it every 4 to 7 s, and replays the peekaboo on every mouse pass after 1.5 s.

## New behaviour: the founder's story

1. **One performance:** closed, the door opens, the skeleton peeks, "shh" (hold about 1.2 s, one blink allowed), it goes back in, the door closes, rest closed.
2. **What starts it:**
   - The closet comes at least 60% on screen. This plays once per visit, and re-arms only after the closet has fully left the screen.
   - Hover, tap, focus or Enter, but only at rest (closed), and only 2 s after the last performance ended.
   - A performance never restarts halfway.
3. **Timing:**
   - Playback is time-based at 12 fps and never follows the scroll position.
   - A performance starts only once its first 12 frames are decoded. After that, keep at least 8 frames decoded ahead of the play head.
   - If a frame is still late, hold the current one (never skip) and count the stall.
4. **Closing:**
   - Until the exit clip arrives, play the opening backwards from the end of the "shh" to closed, at 12 fps.
   - The exit clip is coming: the FLORA helper is making a real exit (the finger lowers, a tiny wave, it ducks in and pulls the door shut). See `ANIM-2-CLIPS.md`.
   - Give the manifest separate "enter", "hold" and "exit" frame lists, so the exit clip can replace the reverse without any player change.
5. **Rest:** the closed wardrobe. No blinks, no creak.
6. **Reduced motion and no JS:** the "shh" still, because it tells the joke.
7. **A shared player.** Make `anim.js` play any number of clips from their manifests. Ball b gets a clip next (the ghost rises out of the clouds). Its rules: it rises when the agents section is at least 60% on screen; on hover it dips into the clouds and rises again; it rests on its last frame; under reduced motion it shows the still ball.

## Fix the wobble at the source (`make-anim.mjs`)

1. **Register every frame to the base.** Find its x/y shift (±4 px) on the wardrobe's static parts, and shift it back.
2. **Build one static plate:** the wardrobe without its moving parts.
3. **Build one fixed, soft mask for the moving region:** the union of real motion over all frames after registration, dilated about 8 px and feathered about 6 px. Every frame is the plate outside the mask plus the frame inside it. No rectangular boxes.
4. **Keep every frame at one scale (full size).** If the files are too big, lower the WebP quality evenly or drop exact repeats. Never mix scales.

## Budget

- The whole skeleton (opening and closing) is at most 650 KB.
- Decoded frames take at most 32 MB.
- The loop takes at most 2 ms per frame.

## Gate (the lead will re-check this himself)

- **Instrumented film**, on desktop and phone, at normal speed and with Chrome's CPU throttled 4×, after scrolling through the rail first:
  - every performance runs closed, then "shh", then closed, with 0 skipped frames;
  - report the stall count and the longest hold beyond the plan;
  - the registration error on the static plate is 1 px or less, measured.
- **Hover test:** 5 hovers in 10 s start at most 2 performances.
- **Wobble proof:** a before-and-after strip of 6 frames, at 2× zoom on the door edge.
- **The rest:**
  - reduced motion shows the still "shh";
  - the rail gates still pass;
  - there are no console errors.

## Report (short)

- the stall counts and the films;
- the bytes and the memory;
- what you changed in the frame tool.
