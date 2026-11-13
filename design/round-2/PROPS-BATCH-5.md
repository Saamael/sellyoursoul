# Props batch 5: the soul door and the soul jar in parts

Context: two app pages need felt props that move.

- `key.html` ("Your soul"): the seller drops their soul key into a big brass keyhole, the door swings open, and their soul ghost waits inside. The door must swing in code (a CSS 3D turn on its hinge), so it is needed in 3 pieces.
- `drop.html`: the uploaded soul becomes a tiny felt ghost, floats into a glass jar, and the lid comes down and seals it. The lid must move in code, so the jar is needed in parts. In batch 4 the sealed jar drew a kitten twice, because "wisp" read as an animal. This batch names the ghost.

Use the same FLORA project, models, conventions, safe writes and log rules as batch 4 (`PROPS-BATCH-4.md`, and PROP BASE in `mascot/GENERATION-LOG.md`).

Budget: at most US$0.40 per image and US$2.00 in total, retries included. Get the quotes first. If prices differ from the log, stop and report before spending.

## Door (for key.html)

| name | how | line |
|---|---|---|
| prop-soul-door | PROP BASE + line, reference `house-ghost-b-felt.jpg` | A small arched front door made of dusky plum felt with visible stitching, set in a thick cream felt door frame, closed. In the middle of the door is a big round brass keyhole plate with a clear dark keyhole, and beside it a small brass knob. A thin line of warm golden light leaks out around the edges of the door. Straight-on front view, not angled, so the door is flat to the camera. |
| prop-soul-door-open | edit of `prop-soul-door.jpg` | "Remove the door itself, so the frame stands open. Inside the doorway is a warm, softly glowing, empty space in amber light. Keep the frame, its size and position, the lighting, the framing and the background exactly the same." |
| prop-soul-door-leaf | edit of `prop-soul-door.jpg` | "Show only the door itself, with its keyhole plate and knob, on its own: remove the frame and the light around it. Keep the door's size, position, felt, stitching and lighting exactly the same, on the same plain background." |

Check: the leaf and the opening in the open frame line up when overlaid (same size, same arch, same place). Compare them with an overlay and say how far off they are in pixels.

## Jar (for drop.html)

| name | how | line |
|---|---|---|
| prop-jar-body | PROP BASE + line | An empty glass mason jar standing upright, straight-on front view, with no lid, a faint warm glow inside, and a short twine loop tied around its neck. |
| prop-jar-lid | edit of `prop-jar-body.jpg` | "Show only a round cream felt jar lid with a frilled edge, by itself, floating a little above where the jar was. On top of the lid is a small round coral felt patch with a stitched edge. Remove the jar. Keep the lighting, framing and background exactly the same." |
| prop-jar-sealed | edit of `prop-jar-body.jpg`, reference `house-ghost-b-felt.jpg` | "Close the jar with a round cream felt lid with a frilled edge, tied on with the twine, and a small round coral felt patch with a stitched edge on top. Inside the jar floats a tiny cream felt ghost, the same character as the reference ghost but small, asleep with its eyes closed, pink cheeks, glowing softly. It is a ghost, not an animal. Keep the jar, its size and position, the lighting, the framing and the background exactly the same." |

Check: the lid's width matches the jar mouth. The sealed jar matches the body in position and framing (overlay). The ghost is clearly the house ghost character, not a cat or another animal. The coral patch is a plain round patch, with no cross, letter or number on it.

## Cut-outs

BiRefNet Matting cut-outs of all six: `cutout\<name>.png`. Same alpha checks as batch 4. Say plainly if the matting thins the glass.

## Log and sheet

Append a "Batch 5" section to GENERATION-LOG.md, ending with the line "BATCH 5 DONE". Make the contact sheet `props-batch5-sheet.jpg`.

## Rules and report

Images only. Change no other files. No git, no installs. Never write tokens, keys or credentials anywhere.

Report, short: the file list, the cost of each item and the total, deviations, the two overlay checks in pixels, and any check that failed twice.
