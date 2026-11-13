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
