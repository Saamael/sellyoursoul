# Animation log (round 2)

# Animation 1: the peeking skeleton

- Date: 2026-11-13 (generated 13:15 to 13:25 UTC)
- Brief: `C:\Users\turch\workspace\sell-your-soul\design\round-2\ANIM-1-SKELETON.md`
- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc (canvas nodes labelled "anim1 ...": n12 first frame, n65 last frame, n91 WAN, n35 Kling, n106 VEED)
- Local tools: ffmpeg 8.1 and ffprobe (WinGet Gyan.FFmpeg build), Python with Pillow and NumPy for checks, cropping, preview and sheet.
- Every generation was quoted first (quote=true). All quotes matched the charged cost.

## Files

| Path | What |
|---|---|
| `anim/skeleton-closet/keyframe-closed.jpg` | first frame, wardrobe closed (2048x2048 JPEG) |
| `anim/skeleton-closet/alpha.webm` | chosen take with alpha: VP9, 1440x1440, 24 fps, 4.0 s, alpha_mode 1, no audio |
| `anim/skeleton-closet/frames/frame-001.png` to `frame-048.png` | master RGBA frames, 12 fps, 799x1044 (git-ignored) |
| `anim/skeleton-closet/preview.webp` | animated WebP on cream #fbf1e1, 480x627, 12 fps, plays once, holds the last frame 1 s, loops |
| `anim/skeleton-closet/sheet.jpg` | all 48 frames, numbered, on cream (1530x1636) |
| `anim/raw/take-wan30prime-720p.mp4` | WAN take (git-ignored) |
| `anim/raw/take-klingv4-1080p.mp4` | Kling take (git-ignored) |
| `anim/raw/veed-alpha-klingv4-with-audio.webm` | VEED output as downloaded, with Kling's audio track (git-ignored) |

## 1. Keyframe "closed"

- Model: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`, routed to `i2i-nano-banana-pro-gateway`), 2K, 1:1, no seed
- Input: `prop-skeleton-closet.jpg` (output of run_m17dfz8d91wbycan3q7ac7y9d58j4afq)
- Run: run_m17f8s3vshh8rh70s0s8xse8nh8j5wrq, US$0.18, no retry
- Prompt: Close the wardrobe's open right door completely, so the skeleton is hidden inside and cannot be seen. Keep everything else exactly the same: the wardrobe's shape, size and position, its colours, felt texture, stitching, brass knobs and hinges, the wooden feet, the lighting, the framing and the background.
- Overlay check against the open image, with the door and doorway (x 995 to 1440, y 470 to 1480) masked out:
  - Best alignment shift is 0 px in x and 0 px in y (searched ±8 px).
  - Wardrobe box: open x 453 to 1540, y 280 to 1649; closed x 452 to 1542, y 280 to 1649. So 1 to 2 px apart at the sides, 0 px top and bottom.
  - Mean difference outside the door is 3.8 of 255, and 0.97% of pixels differ by more than 40. The difference image shows only felt-fibre noise re-rendered in place; no edge, hinge, knob, foot or stitch line moved.
- Result: pass. Both doors are closed and shut flush in the middle; the right door has its knob and two hinges on the right side.

## 2. Video takes

Both: first-and-last-frame video, 4 s. First frame `keyframe-closed.jpg` (canvas n12), last frame `prop-skeleton-closet.jpg` (canvas n65), wired in that order.

Prompt for both: Stop-motion animation of a handmade felt puppet prop. Locked-off camera: no camera movement, no zoom, no pan. The felt wardrobe stays still. Its right door creaks open on its hinges, a cute felt skeleton leans out from the dark inside and looks around, then raises one bony finger to its mouth: shh. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text.

| Take | Model | Settings | Run | Cost | Output |
|---|---|---|---|---|---|
| WAN | WAN 3.0 Prime (`f2v-wan-3-0-prime-gateway`) | 1:1, 720p, audio off, prompt expansion off | run_m17b65c9944j5q2x3vb36mpnp98j4qwf | US$0.672 | 960x960, 30 fps, 120 frames |
| Kling | Kling v4 (`f2v-kling-v4-gateway`) | 1080p | run_m1797mk2zy9qwa1a59c4axr55h8j5ycr | US$1.043 | 1440x1440, 24 fps, 97 frames, with an AAC audio track (Kling has no audio setting) |

WAN quoted US$1.344 at 1080p and US$0.672 at 720p. I took 720p: 1080p was close to the US$1.50 stop and would have left too little for the MiniMax fallback if both takes failed. No retries. The MiniMax fallback was not needed.

## 3. Checks and choice

Wardrobe box measured on every 4th frame at 12 fps (pixels brighter than the background by 30, rows and columns with at least 5% coverage):
- WAN: x 217 to 718, y 135 to 735 to 737 on all frames. Drift 0 px sideways, at most 2 px at the bottom.
- Kling: x 326 to 1077, y 203 to 1102 to 1104 on all frames. Drift 0 px sideways, at most 2 px at the bottom.

Flicker, mean frame-to-frame change in a still area (left side and left door, 0 to 255): WAN 0.51 (max 1.32), Kling 0.23 (max 0.78).

Both takes: locked camera, felt throughout, no plastic or CGI look, no melting, no text, watermark or logo, the door swings on its right-hand hinges, and the last frame matches the "shh" pose. Neither failed a check.

Choice: Kling v4.
- The skeleton pushes the door open with its own hand (frames 8 to 12), so the door has a cause instead of swinging by itself.
- It reaches the "shh" pose earlier (from frame 33 of 48) and holds it, which gives the hover state a longer settled end.
- It is 1440 px, not 960, so the frames stay sharp at 2x on the page, and it flickers about half as much as WAN.
- WAN opens the door very fast (closed at frame 10, fully open by 17), and its skeleton waves a flat hand at the doorway before the shh.

One note on Kling: at frame 43 of 48 the skeleton blinks for one frame (felt lids cover both eyes, then the eyes come back). It reads as a puppet blink, not a glitch, so I kept it. A designer can drop frame 43 if a still end is wanted.

## 4. Background removal

- Model: VEED Background Removal (`v2v-veed-bg-removal`, routed to `v2v-veed-bg-removal-gateway`), subject type "Other" (`subject_is_person` false), output codec vp9
- Input: the Kling take (canvas n35 to n106)
- Run: run_m17c01w9cez5bbv152pabjr3wd8j4rbc, US$0.135, no retry
- The VEED file carried Kling's audio as Opus. I remuxed the video stream only (`-map 0:v -c:v copy -an`), with no re-encode, so `alpha.webm` is the VEED pixels with no audio. `alpha_mode` 1 is kept.
- Frames: `ffmpeg -c:v libvpx-vp9 -i alpha.webm -vf fps=12 -pix_fmt rgba frames/frame-%03d.png`, 48 frames.
- BiRefNet fallback: not needed.

Alpha check (frames 1, 16, 30 and 48 over cream #fbf1e1 and night #2a1b3d, plus zoomed edge and feet crops of frames 24 and 48):
- The dark inside of the wardrobe stays solid: 0.00% of the doorway area has alpha below 200 in every one of the 48 frames.
- Edges are clean with no holes. Felt fibres stay soft; the lilac rim light on the top-right edge is kept as part of the render. The feet are whole. About 0.5% of the image is part-transparent, all on the outline.
- No flicker: the opaque area is 31.7% in every frame, and the mean alpha change between frames is at most 0.08 of 255.
- The ground shadow was removed with the background, so the page has to draw its own shadow.
- VP9 left 11,513 stray pixels with alpha 1 in the empty area. I set alpha 0 to 2 to fully transparent before cropping, so the shared box is not stretched to the frame edge. Nothing visible changed.

## 5. Crop

- Union of all 48 alpha bounds (alpha above 2): x 319 to 1088, y 193 to 1197 in the 1440 frame.
- Margin 2% of that box: 15 px sideways, 20 px top and bottom.
- Shared crop box: x 304 to 1103, y 173 to 1217. Every frame is 799x1044, so the frames stack exactly.

## 6. Preview and sheet

- `preview.webp`: 48 frames on cream, 480x627, 83 ms per frame (12 fps), last frame 1083 ms (1 s hold), loop 0 (forever), quality 82.
- `sheet.jpg`: 8 columns x 6 rows, 180 px wide tiles on cream, numbered 001 to 048.

## Cost

- Keyframe: US$0.18
- WAN 3.0 Prime 720p: US$0.672
- Kling v4 1080p: US$1.043
- VEED background removal: US$0.135
- Total: US$2.030 (budget US$4.00). No retries.

## Failed twice

Nothing.

ANIMATION 1 DONE

# Animation 2: the skeleton's exit, and the ghost rising in the crystal ball

- Date: 2026-11-13 (generated 14:22 to 14:45 UTC)
- Brief: `C:\Users\turch\workspace\sell-your-soul\design\round-2\ANIM-2-CLIPS.md`
- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc (canvas nodes labelled "anim2a ..." n107, n109, n108, n114 and "anim2b ..." n113, n111, n112)
- Every FLORA input was an existing FLORA output URL (batch 4, batch 6 and Animation 1 runs). Nothing was uploaded from this machine.
- Every generation was quoted first. All quotes matched the charged cost.

## Files

| Path | What |
|---|---|
| `anim/skeleton-closet-exit/alpha.webm` | exit take with alpha: VP9, 1440x1440, 24 fps, 4.0 s, alpha_mode 1, no audio |
| `anim/skeleton-closet-exit/frames/frame-001.png` to `frame-048.png` | RGBA, 12 fps, 799x1044, same box as Animation 1 (git-ignored) |
| `anim/skeleton-closet-exit/preview.webp` | opening (48 frames) then exit (48 frames) on cream, 480x627, 12 fps, 0.5 s hold on the last opening frame, 1 s hold at the end, loops |
| `anim/skeleton-closet-exit/sheet.jpg` | the 48 exit frames, numbered, on cream |
| `anim/crystal-ball/keyframe-hidden.jpg` | first frame, no ghost (2048x2048 JPEG) |
| `anim/crystal-ball/alpha.webm` | RGBA frames encoded with ffmpeg: libvpx-vp9, yuva420p, CRF 24, 1440x1440, 12 fps, 49 frames, alpha_mode 1 |
| `anim/crystal-ball/frames/frame-001.png` to `frame-049.png` | RGBA, 12 fps, 783x990 (git-ignored) |
| `anim/crystal-ball/preview.webp` | on cream, 480x607, 12 fps, plays once, holds the last frame 1 s, loops |
| `anim/crystal-ball/sheet.jpg` | the 49 frames, numbered, on cream |
| `anim/raw/take-exit-klingv4-1080p.mp4` | first exit take, discarded (git-ignored) |
| `anim/raw/take-exit-klingv4-1080p-retry.mp4` | exit take kept (git-ignored) |
| `anim/raw/veed-alpha-exit-with-audio.webm` | VEED output as downloaded (git-ignored) |
| `anim/raw/take-ball-klingv4-1080p.mp4` | ball take (git-ignored) |

## Clip 2a: the skeleton's exit

- Model: Kling v4 (`f2v-kling-v4-gateway`), first-and-last-frame, 4 s, 1080p. Output 1440x1440, 24 fps, 97 frames, with an AAC track.
- First frame: `prop-skeleton-closet.jpg` (run_m17dfz8d91wbycan3q7ac7y9d58j4afq, canvas n107). Last frame: `anim/skeleton-closet/keyframe-closed.jpg` (run_m17f8s3vshh8rh70s0s8xse8nh8j5wrq, canvas n109).
- Prompt: Stop-motion animation of a handmade felt puppet prop. Locked-off camera: no camera movement, no zoom, no pan. The felt wardrobe stays still. The cute felt skeleton peeks out of the right door with one bony finger at its mouth. It lowers its hand, gives a tiny wave, ducks back into the dark inside, and pulls the door shut behind it. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text.

| Try | Run | Cost | Result |
|---|---|---|---|
| 1 | run_m17974p78s86sxr67qx98jzqxh8j4hfd | US$1.043 | discarded: at 12 fps, frames 35 to 37 cross-fade the skull through the closing door instead of ducking it back, so it morphs |
| 2 (retry) | run_m176gp5bcg9yv929tn5rjccjrs8j4kye | US$1.043 | kept |

Checks on the kept take:
- Camera locked: wardrobe box x 326 to 1078, y 203 to 1104 on every 4th frame, 0 px drift.
- Flicker in the still left side and left door: mean 0.17, max 0.56 of 255 (Animation 1 opening: 0.23 and 0.78).
- Felt throughout, no plastic or CGI look, no melting, no extra fingers, no text, watermark or logo.
- Story: finger down (frames 1 to 9), small wave (10 to 26), the skeleton steps back into the dark (27 to 32), its hand grabs the door edge and pulls it shut (33 to 37), closed and still from frame 38 to 48. The door swings on its right-hand hinges.
- Last frame vs `keyframe-closed.jpg` (scaled to 1440): best alignment shift 0 px in x and y, mean difference 3.96 of 255 (felt-fibre noise).

Background removal:
- VEED Background Removal (`v2v-veed-bg-removal-gateway`), subject "Other", vp9, input the kept take (canvas n108 to n114). Run run_m17acyqf22b7vzvwtek6n7k7rx8j5ffr, US$0.135.
- Video stream remuxed without the Opus audio (`-map 0:v -c:v copy -an`), no re-encode.
- 48 frames at 12 fps. Alpha 0 to 2 set to 0 (VP9 stray pixels), as in Animation 1.
- Alpha check: the opaque area is 31.7% in every frame, the doorway has 0.00% of pixels below alpha 200, and the mean alpha change between frames is at most 0.01. Edges match Animation 1.

Crop: the exit union is x 320 to 1088, y 196 to 1193. That fits inside Animation 1's box (x 304 to 1103, y 173 to 1217), so both clips use that box: 799x1044. The opening frames were not re-cropped.

## Clip 2b: the ghost rises in the crystal ball

### Keyframe "hidden"
- Nano Banana Pro image-to-image (`i2i-gemini-3-pro`), 2K, 1:1, no seed. Input `prop-crystal-ball-felt-b.jpg` (run_m17c18fyns2xrj9bd8tat6th1n8j5hs4).
- Run run_m17cmap94frgvhrsfqb9x7zv418j5jkc, US$0.18, no retry.
- Prompt: Remove the tiny ghost. The soft felt clouds fill the space where it was, so no ghost can be seen. Keep everything else exactly the same: the globe and its frosted dome, the clouds, their colours and felt texture, the cushion, the gold cord and tassel, the lighting, the framing and the background.
- Overlay check with the inside of the dome masked out: best shift 0 px in x and y, mean difference 2.53 of 255, 0.27% of pixels differ by more than 40. Outer box x 492 to 1552 vs 493 to 1552, y 342 to 1599 for both (0 to 1 px). Pass.

### Video
- Kling v4 first-and-last-frame, 4 s, 1080p. First frame the hidden keyframe (canvas n113), last frame ball b (canvas n111). Run run_m171e633r8fm6j361yba6yrbd98j5z9y, US$1.043, no retry. Output 1440x1440, 24 fps, 97 frames.
- Prompt: Stop-motion animation of a handmade felt toy snow globe. Locked-off camera: no camera movement, no zoom. The globe, its cushion and its tassel stay still. Inside the globe, the soft felt clouds part, and a tiny cute felt ghost rises slowly up out of them, looks around, blinks once, and settles, peeking out over the clouds. The felt texture, stitching, colours and soft light stay the same in every frame. No new objects, no text.
- Kling returned the clip end-first: it starts on ball b and ends on the hidden keyframe. I reversed it at extraction (`fps=12,reverse`), so the ghost rises out of the clouds and the last frame is ball b. The story still reads forward in the reversed order (rise, look around, settle).

Checks (on the reversed frames):
- Exactly one ghost, the same character as in ball b: cream bean shape, stitched head seam, bead eyes, pink cheeks. At the top of its rise its two arms show at full length.
- Nothing outside the dome moves: mean change from the first frame is at most 1.07 on the cushion, 1.46 on the tassel, 0.61 everywhere outside the dome (of 255). Globe box x 350 to 1089 on every 4th frame. The bottom edge reads 1147 to 1153, but only because the tassel threshold flickers; the cushion and tassel stay still.
- Felt throughout, no morphing, no text, watermark or logo.
- Deviation: the ghost blinks twice (frames 23 to 24 and 34 to 35), not once.
- The last frame matches ball b: best alignment shift 0 px, mean difference 2.23.

### Alpha: static alpha method
- The alpha of `cutout/prop-crystal-ball-felt-b.png` (BiRefNet, run_m174v1scw98n4eh19sqsyqpwx18j5fxx), scaled 2048 to 1440 with Lanczos. Offset to the video: 0 px in x and y. Cut-out box x 348 to 1090, y 242 to 1182; video box x 347 to 1092. The outline drifts by less than 2 px, so VEED was not used.
- One fix was needed: the still's alpha is see-through haze where the ghost is not, so a ghost rising through haze came out ghostly. Inside the dome only, and only where the frames change (a blurred mask of the ghost's path), the alpha is rebuilt per frame: warm felt and dark bead eyes are opaque, and frosted haze keeps the still's haze alpha. Outside that area the alpha is the static cut-out, unchanged in every frame (0.000 change between frames). The last frame's alpha differs from the cut-out by 0.73 of 255 on average.
- Checked on frames 1, 14, 30 and 49 over cream #fbf1e1 and night #2a1b3d: the ghost and its eyes are solid, the dome stays as see-through as the still, there are no holes in the clouds, and the outline is clean.
- Encoded the 49 full-size RGBA frames to `alpha.webm` (libvpx-vp9, yuva420p, CRF 24). Decoded alpha matches the master frames to 0.10 of 255 on average.

### Crop
- Union of all alpha bounds (alpha above 2): x 343 to 1096, y 237 to 1189. Margin 2%: 15 px sideways, 19 px top and bottom.
- Shared box: x 328 to 1111, y 218 to 1208. 49 frames at 783x990.

## Cost

- Exit take, first try (discarded): US$1.043
- Exit take, retry (kept): US$1.043
- VEED on the exit: US$0.135
- Hidden keyframe: US$0.18
- Ball take: US$1.043
- Total: US$3.444 (budget US$4.00). One retry (the exit).

## Failed twice

Nothing.

ANIMATION 2 DONE

# Candle: web assets and the edition-tag anchor (task 1.20)

Date: 2026-11-14. No new FLORA spend. No clip: the candle is three stills, and the only motion is the code flicker in `assets/js/candle.js`.

## Files

Made by `design/round-2/landing/tools/pages-images.mjs` from the cut-outs in `mascot/cutout/`, written to `landing/assets/img/`:

| File | Size | Weight |
|---|---|---|
| `prop-buyer-candle-full.webp` | 560x642 | 36 KB |
| `prop-buyer-candle-half.webp` | 560x642 | 33 KB |
| `prop-buyer-candle-empty.webp` | 560x642 | 24 KB |
| `prop-buyer-candle-full-sm.webp` | 96x110 | 4 KB |
| `prop-buyer-candle-half-sm.webp` | 96x110 | 4 KB |
| `prop-buyer-candle-empty-sm.webp` | 96x110 | 3 KB |
| `prop-buyer-candle-ghost-hero.webp` | 720x718 | 52 KB |

`scripts/check-site.mjs` has no size rule today. The largest candle file is 52 KB.

## One shared box

- The full candle is the tallest shape, so half and empty take its crop box. In the 2048 px frame the box is x 533 to 1705, y 313 to 1657 (1172x1344, alpha above 24, 25 px margin).
- The three small renders share the box of the small full candle: x 17 to 237, y 1 to 253 in the 256 px frame.
- The hero has its own box: x 277 to 1637, y 329 to 1685.
- So a swap between full, half and empty never shifts the layout, and one anchor serves all three.

## Edition-tag anchor

The thread hangs from the bottom of the handle ring.

| Render | Anchor in the 560x642 web frame | In the 2048 px frame |
|---|---|---|
| full | 84.1% across, 85.5% down | 1519, 1462 px (74.2% across, 71.4% down) |
| half | 84.1% across, 85.5% down | the same |
| empty | 84.1% across, 85.5% down | the same |

- `BUYER-KEY.md` gives about 75% across and 67% down, which is the middle of the ring. The thread starts at the bottom of the ring instead, 4 points lower, so it does not cross the ring's hole.
- Checked by eye on each render at 1440x900 and 390x844 in `system.html`: the thread meets the ring on all three, and the tag does not cover the holder.
- The value lives in `.candle-tag` in `assets/css/candle.css`.

## Flame boxes

Share of the web frame, from the `FLAME` table in `candle.js`. The empty render has a wick and no flame.

| Render | Box (x0, y0, x1, y1) | Pivot |
|---|---|---|
| full | 33, 1.5, 49.5, 22.5 | 41.4, 21.8 |
| half | 33, 18.5, 47.5, 36.5 | 40.8, 35.8 |

CANDLE ASSETS DONE

# Superseded at the merge of main and build/m1-summon-candle (2026-11-15)

The section below describes the 640x730 renders that `landing/tools/make-candle.py` made on main. No page used them.
The merge kept the 560x642 renders above, because `assets/js/candle.js` (the FLAME table) and `assets/css/candle.css`
(the tag anchor) are measured against them. Running `make-candle.py` again would overwrite them and break both.

## Candle web assets (task 1.20, 2026-11-14)

Made by `landing/tools/make-candle.py` from the committed cut-outs in `cutout/`. No new FLORA spend.
Full, half and empty share one crop box (union of their alpha bounds plus 1.5%), so a cross-fade never
shifts the layout. The -sm versions keep their shared 256 px frame. Saturated violet pulled to plum with
the `plum.js` rule. WebP quality 82.

Edition-tag anchor: 75% across and 67% down in the 2048 px frame (the ring handle), given below as a
fraction of each web image (x, y). It is the same on the three states because they share the box.

| File | Size | kB | Tag anchor (x, y) |
|---|---|---|---|
| `prop-buyer-candle-full.webp` | 640x730 | 40 | 0.8497, 0.7851 |
| `prop-buyer-candle-full-sm.webp` | 256x256 | 10 | - |
| `prop-buyer-candle-half.webp` | 640x730 | 37 | 0.8497, 0.7851 |
| `prop-buyer-candle-half-sm.webp` | 256x256 | 9 | - |
| `prop-buyer-candle-empty.webp` | 640x730 | 28 | 0.8497, 0.7851 |
| `prop-buyer-candle-empty-sm.webp` | 256x256 | 7 | - |
| `prop-buyer-candle-ghost-hero.webp` | 720x718 | 49 | - |
