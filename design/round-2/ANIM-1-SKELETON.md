# Animation 1: the peeking skeleton, as a stop-motion frame sequence

Context: the founder wants the skeleton in the closet to move. It is the main prop of the landing page's trust section, "No skeletons leave your closet". It should play when the section scrolls into view, and react when you hover over it. The founder suggested making it with a video model and turning the video into a sequence of WebP frames. A designer then plays the frames on scroll and hover. Your job is the art: the video and clean frames with alpha.

**The motion:** the wardrobe stands closed. Its right door creaks open, and the cute felt skeleton leans out from the dark inside. Then it raises one bony finger to its mouth: "shh". It ends on the pose in `prop-skeleton-closet.jpg`.

**The look:** frames are taken at 12 fps ("on twos"), like a real stop-motion puppet film. This suits The Felt Theatre and halves the frame count.

## Read first

- `design/round-2/mascot/GENERATION-LOG.md`: the FLORA project, the models and conventions, and batch 4, which made the skeleton closet (its run, prompt and output).
- `design/round-2/mascot/prop-skeleton-closet.jpg` and `cutout/prop-skeleton-closet.png`.
- `.kiro/steering/design-principles.md`: the Look, Art and Motion sections.

## Where you write

| Path | What goes there |
|---|---|
| `design/round-2/mascot/anim/skeleton-closet/` | the keyframe, the chosen alpha video, the sheet and the preview (committed) |
| `design/round-2/mascot/anim/skeleton-closet/frames/` | master PNG frames (git-ignored) |
| `design/round-2/mascot/anim/raw/` | every downloaded take (git-ignored) |
| `design/round-2/mascot/ANIMATION-LOG.md` | your log |

Another helper is writing `GENERATION-LOG.md` and other files in the mascot folder right now. Do not touch them.

## Budget

At most US$4.00 in total, retries included. Quote every generation first (quote=true). If one video quotes above US$1.50, stop and report.

FLORA's rate limit is shared with the other helper. Poll each run no faster than every 30 s.

## Steps

1. **Keyframe "closed".** Make it with Nano Banana Pro image-to-image at 2K, with `prop-skeleton-closet.jpg` as the input. The prompt:

   "Close the wardrobe's open right door completely, so the skeleton is hidden inside and cannot be seen. Keep everything else exactly the same: the wardrobe's shape, size and position, its colours, felt texture, stitching, brass knobs and hinges, the wooden feet, the lighting, the framing and the background."

   Save it as `anim/skeleton-closet/keyframe-closed.jpg`. Check it with an overlay against the open image: outside the door and the doorway, the wardrobe must not move. Report the offset in pixels. Retry once if it fails.

2. **Two video takes.** Use first-and-last-frame video for both, 4 s long. The first frame is `keyframe-closed.jpg`; the last is `prop-skeleton-closet.jpg`.
   - WAN 3.0 Prime (`f2v-wan-3-0-prime-gateway`): aspect 1:1, 1080p (720p if 1080p quotes high), audio off, prompt expansion off.
   - Kling v4 (`f2v-kling-v4-gateway`): 1080p.

   The prompt for both:

   "Stop-motion animation of a handmade felt puppet prop. Locked-off camera: no camera movement, no zoom, no pan. The felt wardrobe stays still. Its right door creaks open on its hinges, a cute felt skeleton leans out from the dark inside and looks around, then raises one bony finger to its mouth: shh. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text."

   Save each take in `anim/raw/`.

   If both takes fail the checks in step 3, there is one more option: MiniMax H3 Max (`f2v-minimax-h3-max-gateway`) with a middle frame, `middle_frame_position` 0.45. Make the middle frame with one more edit: the door half open, with only the skull's eyes peeking out. Stay within the budget.

3. **Pick the best take.** Check:
   - The camera is locked. The wardrobe's body does not drift, scale or wobble. Measure its bounding box on the first, middle and last frames.
   - It stays felt. Nothing turns into plastic, CGI or a photo. Nothing morphs or melts, there are no extra fingers, and the skeleton stays the same cute character.
   - The door swings on its hinges, and the last frame matches the "shh" pose.
   - There is no flicker, text, watermark or logo.

   Explain your choice in the log in 3 to 5 lines.

4. **Background removal on the chosen take.** Run VEED Background Removal (`v2v-veed-bg-removal`) with subject type "Other" and output codec vp9, which keeps the alpha. Save the result as `anim/skeleton-closet/alpha.webm`.

   Extract RGBA frames at 12 fps with the local ffmpeg, which is already installed:

   `C:\Users\turch\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1-full_build\bin\ffmpeg.exe`

   (ffprobe is in the same folder.) Put `-c:v libvpx-vp9` before `-i` so the alpha survives decoding, use the filter `fps=12`, and write `frames/frame-001.png` onwards.

   Check the alpha on 4 frames, over cream (#fbf1e1) and over night (#2a1b3d):
   - the dark inside of the wardrobe stays solid;
   - the edges are clean, with no holes;
   - nothing flickers from frame to frame.

   If VEED fails, matte each extracted frame with BiRefNet Matting instead (about US$0.002 a frame), and say so.

5. **Crop.** Crop all frames to one shared box: the union of their alpha bounds plus a 2% margin, so the frames stack exactly.

6. **Make two files for the founder:**
   - `anim/skeleton-closet/preview.webp`: an animated WebP at 12 fps on a cream background, about 480 px wide. It plays forward once, holds for 1 s, and loops.
   - `anim/skeleton-closet/sheet.jpg`: every frame, small and numbered, on cream.

7. **Log.** In `mascot/ANIMATION-LOG.md`, write each prompt, the input images, the model, the settings, the run ID, the cost, the retries, the checks and your choice. End it with the line "ANIMATION 1 DONE".

## Rules

Images and video only. No git, no installs. Never write tokens, keys or credentials anywhere.

## Report (short)

- the files;
- the cost of each item and the total;
- the chosen take, and why;
- the frame count and size;
- the alpha check result;
- anything that failed twice.
