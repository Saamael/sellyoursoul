# Cast batch 3: seven new souls, and eyeless versions of all twelve

Context: the landing page's "Meet the souls" rail is becoming a scroll-driven rail of hanging puppets that swing and blink. It needs more souls (so new ones slide in as you scroll) and an eyeless version of every soul (the page draws the eyes in code so they can blink and look around).

Use the same FLORA project, models and conventions as `C:\Users\turch\workspace\sell-your-soul\design\round-2\mascot\GENERATION-LOG.md`:

- Nano Banana Pro image-to-image for new souls and edits.
- BiRefNet, "Matting" variation, for cut-outs.
- Files are JPEG and saved as `.jpg`; cut-outs are PNG with alpha.

Budget: at most US$0.40 per image and US$4.50 in total, retries included. Get the quotes first. If prices differ from the log, stop and report before spending.

## 1. Seven new soul ghosts

2K, 1:1, with `house-ghost-b-felt.jpg` as the style and character reference. Prompt = SOUL BASE (copy it unchanged from GENERATION-LOG.md, batch 2) + one space + the variant line. Save as `soul-<name>.jpg` in the mascot folder.

| name | variant line |
|---|---|
| golden-hour | it holds a small vintage felt camera with a round glass lens, and wears a tiny mustard-yellow felt beret. |
| mise-en-place | it holds a small copper saucepan with a wooden spoon in it, and wears a tiny white felt chef's hat. |
| low-end | it wears big chunky teal felt headphones over the top of its head, and holds a small black felt vinyl record. |
| kerning | it holds a fan of colourful felt colour swatches, and wears a tiny black felt bow tie. |
| root-cause | it holds a big brass magnifying glass low at its side, and a tiny red felt ladybug sits on its other arm. |
| green-thumb | it hugs a small terracotta pot with a leafy green felt plant, and wears a tiny straw sun hat. |
| grain | it holds a small wooden chair, and wears a tiny tan felt carpenter's apron. |

Check each: exactly one ghost; the right prop and accessory; the face (both eyes, the open smile, the cheeks) is fully visible and not covered by a prop; the felt style matches the reference; no violet; no text or letters anywhere. Retry once if it fails.

## 2. Eyeless versions of all twelve souls

The five existing souls (lightkeeper, bevel, funnel-keeper, quiet-ledger, easing) and the seven new ones. Edit each `soul-<name>.jpg` at 2K, using it as the input image, with:

"Remove only the two black bead eyes and fill those areas with the same cream felt texture, so the face has no eyes. Keep everything else exactly the same: the mouth, pink cheeks, body shape, stitching, prop, accessory, lighting, pose, framing and background."

Save as `soul-<name>-noeyes.jpg`.

Check each against its eyed image: no eyes are left, and outside the two eye areas the images match in position and content. The website swaps one for the other, so any drift shows. Compare them with a difference image or an overlay. If anything visibly moved or changed, retry once. If it still drifts, keep the better one and list it.

## 3. Cut-outs

BiRefNet Matting cut-outs of:

- the 7 new eyed images: `cutout\soul-<name>.png`
- all 12 eyeless images: `cutout\soul-<name>-noeyes.png`

Same alpha checks as batch 2 (transparent corners, subject kept, clean edges).

## 4. Safe writes

A designer reads the mascot folder while you work. Download each file to a temporary name and rename it only after it passes its checks.

## 5. Log

Append a "Batch 3" section to GENERATION-LOG.md: each prompt, input or reference image, run ID, resolution, cost, retries and deviations. End it with a last line "BATCH 3 DONE".

## Rules

Images only. Change no other files. No git, no installs. Never write tokens, keys or credentials anywhere.

## Final report (short)

File list, cost per item and total, deviations, and any eyeless edit that drifted.
