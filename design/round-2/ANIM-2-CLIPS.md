# Animation 2: the skeleton's exit, and the ghost rising in the crystal ball

The founder's notes after seeing the first clip live:

1. **The skeleton.** There is some wobble on the door, it says "shh" too often, and it freezes at times. The founder wants a short story: the door opens, it shows "shh", then the door closes. A designer is fixing the player now. You make a real exit move, so that closing isn't just the opening played backwards.
2. **The crystal ball.** The founder picked ball b and wants its tiny ghost to rise out of the clouds.

Use the same pipeline, conventions and folder rules as Animation 1 (`design/round-2/ANIM-1-SKELETON.md`, `mascot/ANIMATION-LOG.md`). Kling v4 won last time, so use it first.

**Budget:** at most US$4.00 for both clips, retries included. Quote first, and poll each run no faster than every 30 s.

**FLORA inputs:** every input must be an image that is already on FLORA, such as a batch output, a keyframe or a frame you extract inside FLORA. Kiro Crew's safety policy blocks uploading local files from the shell, so don't try.

## Clip 2a: the skeleton's exit, in `anim/skeleton-closet-exit/`

1. Use Kling v4 first-and-last-frame video, 4 s, 1080p.
   - First frame: `prop-skeleton-closet.jpg`, the pose the opening clip ends on.
   - Last frame: Animation 1's `keyframe-closed.jpg`.
2. The prompt:

   "Stop-motion animation of a handmade felt puppet prop. Locked-off camera: no camera movement, no zoom, no pan. The felt wardrobe stays still. The cute felt skeleton peeks out of the right door with one bony finger at its mouth. It lowers its hand, gives a tiny wave, ducks back into the dark inside, and pulls the door shut behind it. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text."

3. Run the same checks as Animation 1:
   - the camera stays locked, within 2 px;
   - everything stays felt, with no morphing;
   - the door moves on its hinges;
   - the last frame matches `keyframe-closed.jpg`;
   - no flicker and no text.

   Retry once if a check fails.
4. Run VEED background removal (vp9) and save the result as `alpha.webm`. Extract the frames at 12 fps into `frames/`, which is git-ignored. Use the same crop box as Animation 1 (799×1044), so the opening and exit frames stack exactly. If the exit needs a bigger box, re-crop both clips to one shared box and say so.
5. Make `preview.webp` (the opening and the exit joined, on cream) and `sheet.jpg`.

## Clip 2b: the ghost rises in the crystal ball, in `anim/crystal-ball/`

1. **Keyframe "hidden".** Make it with Nano Banana Pro image-to-image at 2K, with `prop-crystal-ball-felt-b.jpg` as the input. The prompt:

   "Remove the tiny ghost. The soft felt clouds fill the space where it was, so no ghost can be seen. Keep everything else exactly the same: the globe and its frosted dome, the clouds, their colours and felt texture, the cushion, the gold cord and tassel, the lighting, the framing and the background."

   Check it with an overlay: outside the inside of the dome, the drift must be 0 to 2 px.
2. **Video.** Kling v4 first-and-last-frame video, 4 s, 1080p.
   - First frame: the "hidden" keyframe.
   - Last frame: `prop-crystal-ball-felt-b.jpg`.

   The prompt:

   "Stop-motion animation of a handmade felt toy snow globe. Locked-off camera: no camera movement, no zoom. The globe, its cushion and its tassel stay still. Inside the globe, the soft felt clouds part, and a tiny cute felt ghost rises slowly up out of them, looks around, blinks once, and settles, peeking out over the clouds. The felt texture, stitching, colours and soft light stay the same in every frame. No new objects, no text."
3. **Checks.** The same as 2a, plus: there is exactly one ghost, and it is the same character as in ball b. Nothing outside the dome moves.
4. **Alpha.** The globe's outline never moves, so use one static alpha for every frame: the alpha of `cutout/prop-crystal-ball-felt-b.png`.
   - Scale it to the video size and align it. The offset should be 2 px or less.
   - A static alpha keeps the frosted dome exactly as see-through as the still, and it cannot flicker.
   - If the outline drifts by more than 2 px, use VEED instead, and say so.
   - Either way, encode the final RGBA frames to `alpha.webm` with ffmpeg (libvpx-vp9, yuva420p), so the committed source has alpha.
5. **Output.** Extract frames at 12 fps into `frames/` (git-ignored), crop them to one shared box, and make `preview.webp` and `sheet.jpg`.

## Log, rules and report

- Append an "Animation 2" section to `ANIMATION-LOG.md`, ending with the line "ANIMATION 2 DONE".
- Images and video only. No git, no installs. Never write tokens, keys or credentials anywhere.
- Write only in `design/round-2/mascot/anim/` and `ANIMATION-LOG.md`.

Report, short:
- the files;
- the cost of each item and the total;
- the checks;
- the frame counts and the crop boxes;
- the alpha method;
- anything that failed twice.
