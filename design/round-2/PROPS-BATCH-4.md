# Props batch 4: felt props for the landing and the app pages

Context: the founder found the hand-drawn SVG crystal ball on the landing page "too AI-like, with some artifacts". The founder also wants the key in the trust section ("No skeletons leave your closet") replaced by a skeleton in a closet. From now on, every section's main prop is a felt render like the cast. The drop page and the "Your soul" page need props too.

Use the same FLORA project, models and conventions as `C:\Users\turch\workspace\sell-your-soul\design\round-2\mascot\GENERATION-LOG.md`:

- Nano Banana Pro image-to-image, 2K, 1:1, with `house-ghost-b-felt.jpg` as the style reference, so the felt, the stitching and the light match the cast.
- BiRefNet, "Matting" variation, for cut-outs.
- JPEG files saved as `.jpg`; cut-outs are PNG with alpha.

Budget: at most US$0.40 per image and US$2.50 in total, retries included. Get the quotes first. If prices differ from the log, stop and report before spending.

## The prompt

Write a PROP BASE: take the material, lighting, background and framing sentences of SOUL BASE (batch 2 in the log), and leave out the ghost. Add: "A single handmade stop-motion theatre prop, centred, with clear space around it. No characters unless described. No text, letters or numbers anywhere."

Each prompt is PROP BASE, one space, then the line below. Save each file as `<name>.jpg` in the mascot folder.

| name | line |
|---|---|
| prop-crystal-ball | A crystal ball: a clear glass orb with soft swirling cream and warm amber mist inside and two tiny golden sparkles, on a short carved wooden stand wrapped in a stitched dusky plum felt cloth with one small gold tassel. The mist is soft and shapeless; it must not form a letter, a number or a face. |
| prop-skeleton-closet | A small handmade wardrobe made of dusky plum felt on wooden feet, with brass knobs and visible stitching. One door is open a little, and a cute, friendly felt skeleton peeks out from inside: cream felt bones, a round skull with big glossy black bead eyes and a small smile, holding one bony finger to its mouth in a "shh" gesture. Only its head, one hand and a little of its ribcage show; it stays inside the wardrobe. Cute, not scary. |
| prop-soul-jar-open | A glass mason jar, empty, with a faint warm glow inside. Its round cream felt lid, tied with twine, rests tilted on the rim, so the jar is open. |
| prop-soul-key | A big chunky key made of mustard-gold felt, with cream running stitches along its edges and a round bow, tied with a twine loop to a small blank cream felt tag. The tag has no writing. |

Then one edit of the open jar, using `prop-soul-jar-open.jpg` as the input image:

| name | edit prompt |
|---|---|
| prop-soul-jar-sealed | "Close the jar: the cream felt lid now sits flat and shut, stitched closed with one big cross-stitch in coral thread. Inside, a small glowing cream felt wisp is curled up asleep. Keep everything else exactly the same: the jar, the twine, the lighting, the framing and the background." |

## Checks (retry once if one fails)

- One prop only, the right one, with no extra objects or characters.
- No text, letters, numbers or logos. The crystal ball's mist does not read as a digit.
- No bright violet (about #9046FF). Purples are dusky plum.
- The felt style matches the cast: fibres, stitching, soft studio light.
- The skeleton is cute and friendly, it peeks from inside the wardrobe, its face is fully visible, and the finger-to-mouth gesture reads.
- The sealed jar matches the open jar in position and framing. Compare them with an overlay.

## Cut-outs

BiRefNet Matting cut-outs of all five images: `cutout\<name>.png`. Use the same alpha checks as batch 3: transparent corners, the subject kept whole, clean edges, and the glass of the ball and the jars not eaten away. If the matting removes the glass, say so; do not hide it.

## Optional

If the skeleton passed on the first try and the total is still under US$2.00, also make `prop-skeleton-closet-noeyes.jpg` with the batch 3 eyeless edit, plus its cut-out, so its eyes can blink in code. Skip it otherwise.

## Safe writes

Designers read the mascot folder while you work. Download each file to a temporary name, and rename it only after it passes its checks.

## Log and sheet

- Append a "Batch 4" section to GENERATION-LOG.md: each prompt, input or reference image, run ID, resolution, cost, retries and deviations. End it with a last line "BATCH 4 DONE".
- Make a contact sheet, `props-batch4-sheet.jpg`, in the mascot folder.

## Rules

Images only. Change no other files. No git, no installs. Never write tokens, keys or credentials anywhere.

## Final report (short)

The file list, the cost of each item and the total, the deviations, and any check that failed twice.
