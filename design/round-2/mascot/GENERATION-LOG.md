# Mascot generation log (round 2)

- Date: 2026-11-13 (generated 2026-11-12 21:48 UTC)
- Tool: FLORA MCP server
- Model: Nano Banana Pro (`t2i-gemini-3-pro`, routed to `t2i-nano-banana-pro-gateway`)
- Settings: 4K, aspect ratio 1:1, seed 424242 for all four
- Output: 4096x4096. The download URL ended in `.png`, but the file bytes are JPEG, so the files are saved as `.jpg`.
- FLORA project "Sell Your Soul - mascots": https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Quote before generating: US$0.36 at 4K, US$0.18 at 2K. 4K chosen (within the US$0.40 per image cap).
- Cost: US$0.36 per image, US$1.44 total. No retries.

## Base prompt

3D character design of a cute mascot ghost for a playful Halloween website. The ghost has a soft, rounded gumdrop-shaped body that tapers into a gentle wavy hem, two small stubby arms, big glossy black oval eyes, a small happy open smile and faint pink cheeks. It floats a little above the ground and holds a tiny brass lantern with a warm orange flame in one stubby arm. Full body, three-quarter view, centred, with a soft shadow on the ground below it. Plain deep midnight-purple background (#2E1F4F). Soft cinematic lighting: warm light from the lantern, a cool lilac rim light, gentle ambient occlusion. Premium, toy-like, friendly and a little mischievous. No text, no logo, no other characters, no props except the lantern.

Each full prompt is the base prompt, one space, then the material line.

## Variants

### a-vinyl: `house-ghost-a-vinyl.jpg`
- Run: run_m177byb8mv1ecwkzz4qg22693h8j32yj, seed 424242, US$0.36
- Material line: Material: glossy soft-vinyl designer art toy in warm cream white, smooth surfaces, crisp specular highlights, like a collectible figure photographed in a studio.

### b-felt: `house-ghost-b-felt.jpg`
- Run: run_m1766rt5fg01d1bjrnjc14821n8j2zee, seed 424242, US$0.36
- Material line: Material: soft felt and fleece plush toy in warm cream white, visible stitching and fibres, slightly imperfect handmade shapes, like a stop-motion puppet.

### c-clay: `house-ghost-c-clay.jpg`
- Run: run_m176jeafegxx2ehx62qeypjp658j3xqz, seed 424242, US$0.36
- Material line: Material: matte modelling clay in warm cream white with subtle fingerprints and tool marks, like a claymation character.

### d-glow: `house-ghost-d-glow.jpg`
- Run: run_m1766beyh1z8txhv50b1ntj6ah8j3vpj, seed 424242, US$0.36
- Material line: Material: smooth, slightly translucent pearl-white body that glows softly from within (subsurface scattering), like a character from a modern animated feature film.

## Checks (each image opened and viewed)

All four pass: one ghost, lantern with flame visible, no text or logo, purple background.
Notes: backgrounds are purple gradients rather than a flat #2E1F4F. b-felt is darker and more desaturated. d-glow is lighter and more saturated, with a visible ground ellipse. In a-vinyl, b-felt and c-clay the ghost is roughly cream; in d-glow it is pinkish pearl, as the prompt asked.

## Retries

None.

# Batch 2 (founder picked B, the felt plush)

- Date: 2026-11-13 (generated 2026-11-12 22:02 to 22:09 UTC)
- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Image model: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`, routed to `i2i-nano-banana-pro-gateway`), no seed set (random)
- Input and reference image for items 1 and 2: `house-ghost-b-felt.jpg` (FLORA canvas node of run_m1766rt5fg01d1bjrnjc14821n8j2zee)
- Output files are JPEG, saved as `.jpg`. Cut-outs are PNG with alpha.
- Quotes before generating: US$0.36 at 4K, US$0.18 at 2K, US$0.002 per cut-out.

## 1. Eyeless house ghost: `house-ghost-felt-noeyes.jpg`
- 4096x4096, 4K, 1:1, run_m175j6nt8sj1zj221axn9fktbn8j23j2, US$0.36
- Prompt: Remove only the two black bead eyes and fill those areas with the same cream felt texture, so the face has no eyes. Keep everything else exactly the same: the mouth, pink cheeks, body shape, stitching, lantern, lighting, pose, framing and background.
- Check: pass. No eyes, felt fill is seamless. Mouth, cheeks, stitching, lantern, pose, framing and background match the input.

## 2. Soul ghosts (2048x2048, 2K, 1:1, US$0.18 each)

SOUL BASE: Same character and style as the reference image: a cute plush ghost made of soft cream felt and fleece, with visible stitching, big glossy black bead eyes, a small happy open smile and faint pink cheeks, slightly imperfect handmade shapes, like a stop-motion puppet. Full body, three-quarter view, centred, floating a little above a soft shadow. Plain deep plum-purple background like the reference. Soft cinematic lighting with a cool lilac rim light. No text, no logo, no other characters. It does not hold a lantern; instead

Each full prompt is SOUL BASE, one space, then the variant line.

| File | Run | Variant line |
|---|---|---|
| `soul-lightkeeper.jpg` | run_m1703q3w9h52pv7fxgpxqwhqpx8j3a9h (retry; first try run_m17d2f2196syr3s3js00fvkv4n8j2czw not used) | it holds a small felt-and-wood architectural model of a modern house with warm glowing windows, and wears a tiny amber felt scarf. |
| `soul-bevel.jpg` | run_m17bf0qmfm9bhbyk368qghyknh8j2fhk | it holds a chunky cube with smooth bevelled edges made of matte grey felt, and wears a tiny grey felt beanie. |
| `soul-funnel-keeper.jpg` | run_m1715b6hr2hjx0gnwsw99zj4kh8j3syc | it holds a small coral felt funnel with three tiny felt dots dropping out of the bottom, and wears a tiny coral felt bandana around its neck. |
| `soul-quiet-ledger.jpg` | run_m178z1eq54syehpz18z4y3qg8s8j33jv | it holds a small green felt ledger book and a pencil, and wears a tiny green felt accountant's visor. |
| `soul-easing.jpg` | run_m1750ep4kvq7pgxagppehffvs58j2f52 | it twirls a long lilac felt ribbon that flows behind it in a smooth S-shaped curve, like a gymnast's ribbon. |

Checks: one ghost, correct prop and accessory, felt style matches, no text in all five. Deviations:
- soul-lightkeeper: the mouth is a thin closed smile, not the open smile. Both the first try and the retry did this, so it looks like a model habit with this prompt. The background is a warmer plum-magenta than the others. The retry has a clearer house with small felt trees on a wooden base.
- soul-easing: the ribbon forms a large loop around the ghost rather than a single S curve. It is lilac felt and reads as a gymnast's ribbon.
- soul-bevel: the cube edges are only slightly bevelled.

Retries: 1 (soul-lightkeeper, US$0.18). The first soul-lightkeeper image was discarded and never saved to the folder.

## 3. Cut-outs (`cutout\*.png`, transparent PNG)
- Model: Remove background (BiRefNet, `i2i-birefnet`), variation "Matting", US$0.002 each, no retries
- Input: the matching image above. The cut-out keeps the input resolution (4096 for house-ghost-*, 2048 for soul-*).
- Files: `house-ghost-b-felt.png`, `house-ghost-felt-noeyes.png`, `soul-lightkeeper.png`, `soul-bevel.png`, `soul-funnel-keeper.png`, `soul-quiet-ledger.png`, `soul-easing.png`
- Check: corner pixels have alpha 0, subject kept, fur edges clean on a green test background (viewed easing and funnel-keeper).

## Batch 2 cost
- Eyeless edit: US$0.36
- Five soul ghosts: US$0.90
- Soul-lightkeeper retry: US$0.18
- Seven cut-outs: US$0.014
- Batch total: US$1.454 (budget US$3.00). Batch 1 was US$1.44, so US$2.894 in total.

BATCH 2 DONE

# Batch 3 (seven new souls, eyeless versions of all twelve, cut-outs)

- Date: 2026-11-13 (generated 10:32 to 10:45 UTC)
- Brief: `C:\Users\turch\workspace\sell-your-soul\design\round-2\CAST-BATCH-3.md`
- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Models: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`) for souls and eyeless edits, 2K, 1:1, no seed (random). BiRefNet "Matting" (`i2i-birefnet`) for cut-outs.
- Quotes before generating matched the log: US$0.18 per 2K image, US$0.002 per cut-out.
- Files are JPEG saved as `.jpg`. Cut-outs are PNG with alpha. Every file was downloaded to a temporary folder and moved into place only after its check.

## 1. New soul ghosts (2048x2048, US$0.18 per try)

Prompt = SOUL BASE (batch 2, unchanged) + one space + the variant line. Reference image: `house-ghost-b-felt.jpg`.

| File | Run kept | Variant line |
|---|---|---|
| `soul-golden-hour.jpg` | run_m170fb6cg1e3m25hq97cjrek2s8j5jpg | it holds a small vintage felt camera with a round glass lens, and wears a tiny mustard-yellow felt beret. |
| `soul-mise-en-place.jpg` | run_m17byfppj3xdx99d9wa350g7qx8j4js4 | it holds a small copper saucepan with a wooden spoon in it, and wears a tiny white felt chef's hat. |
| `soul-low-end.jpg` | run_m170046y0qapykrh6qynrehx598j49t6 | it wears big chunky teal felt headphones over the top of its head, and holds a small black felt vinyl record. |
| `soul-kerning.jpg` | run_m17b6bjkfm7k4b708sc29teq0s8j5sym (retry) | it holds a fan of colourful felt colour swatches, and wears a tiny black felt bow tie. |
| `soul-root-cause.jpg` | run_m173xp1ws9dsgmbd6y5jknf0ah8j48hf (retry) | it holds a big brass magnifying glass low at its side, and a tiny red felt ladybug sits on its other arm. |
| `soul-green-thumb.jpg` | run_m178dwea7pvvqmxp4778mp6g998j5hek | it hugs a small terracotta pot with a leafy green felt plant, and wears a tiny straw sun hat. |
| `soul-grain.jpg` | run_m17b5qxsm99phcna0d044z740d8j4k3e | it holds a small wooden chair, and wears a tiny tan felt carpenter's apron. |

Retries (discarded first tries, never saved to the folder):
- kerning: run_m1710kz571ak4gk3hf7j6fc8jh8j5qt2 had two swatch fans.
- root-cause: run_m173d4chw7za4rt0g4fb2w98fh8j4gnh had two magnifying glasses.

Checks: one ghost, right prop and accessory, face (both eyes, open smile, cheeks) visible, felt style matches, no text, in all seven. Deviations:
- soul-kerning: the swatch fan has a violet/purple swatch, in both tries. It is part of the rainbow set, so I kept the cleaner second try (one fan, bow tie visible).
- soul-golden-hour, soul-green-thumb, soul-grain: the background is a warmer plum-magenta than the other souls, like soul-lightkeeper.
- soul-green-thumb: the hat is woven straw, not felt.

## 2. Eyeless versions (2048x2048, US$0.18 per try)

Input image: the matching eyed file. Prompt for all twelve: Remove only the two black bead eyes and fill those areas with the same cream felt texture, so the face has no eyes. Keep everything else exactly the same: the mouth, pink cheeks, body shape, stitching, prop, accessory, lighting, pose, framing and background.

| File | Run kept |
|---|---|
| `soul-lightkeeper-noeyes.jpg` | run_m170rb0h2jnkvkb239w6fz37f98j5ar7 |
| `soul-bevel-noeyes.jpg` | run_m17c6h8b2c7v8k5scp735gv0718j5krm |
| `soul-funnel-keeper-noeyes.jpg` | run_m178vy98q6y99hbvm17drx0ewn8j52em |
| `soul-quiet-ledger-noeyes.jpg` | run_m172kqzb1rjphpvfj41kypj0md8j4jee (retry) |
| `soul-easing-noeyes.jpg` | run_m1732er64eb7dzw4pfa416ddsh8j4qkz |
| `soul-golden-hour-noeyes.jpg` | run_m17dawhcdc7kwf6hr723v121bh8j4z4m |
| `soul-mise-en-place-noeyes.jpg` | run_m17axaygmfz5vz5nay90gq1a198j5ejj (retry) |
| `soul-low-end-noeyes.jpg` | run_m1711cajyz9yxaj5p4rav18xj18j5pva |
| `soul-kerning-noeyes.jpg` | run_m176w29zbmsec188k5cp9hcb2h8j4mt8 |
| `soul-root-cause-noeyes.jpg` | run_m1729jqnyvm2nm2201fr3q82vx8j5z71 |
| `soul-green-thumb-noeyes.jpg` | run_m1789r09e48n8x6ty37vc8j13n8j5sys (retry) |
| `soul-grain-noeyes.jpg` | run_m1798008kw5kka9b4he1nahydh8j58pq |

Retries (discarded first tries): quiet-ledger run_m17af1v8jf6n6htnxramw2sxbx8j4fp1, mise-en-place run_m1729rn8evfjg4by9qhb8p9dw18j4s01, green-thumb run_m175kdwqd18fjmx5057hmg15k18j467c. All three had solid stitched felt patches where the eyes were.

Drift check: each eyeless image was compared with its eyed image by difference image and numbers, ignoring the eye box. Mean difference is 2.3 to 3.1 (of 255) and 0.09 to 0.15% of pixels differ by more than 40. The difference images show only the two eye areas plus 1 to 2 pixel fur-edge jitter. No prop, accessory, arm, hem or background moved in any of the twelve, so the website can swap them without drift.

Leftover marks where the eyes were:
- soul-quiet-ledger-noeyes, soul-green-thumb-noeyes: faint dashed stitched outlines of the two eye sockets remain after the retry. There are no eyes. The outlines are visible at full size and may show through the code-drawn eyes.
- soul-golden-hour-noeyes: same dashed outlines. Not retried because another US$0.18 would have gone over the US$4.50 cap.
- The other nine are clean felt.

## 3. Cut-outs (`cutout\*.png`)

BiRefNet "Matting", US$0.002 each, 2048x2048, no retries. Checks: corner pixels have alpha 0, about 25 to 32% of the area is opaque, edges clean on a green test background (viewed: root-cause, green-thumb, low-end).

New eyed (7): `soul-golden-hour` run_m1726gnz21ej6pp8dq6db91e958j4r5c, `soul-mise-en-place` run_m173feswez03y18qneac9tdcgn8j4fk8, `soul-low-end` run_m17adcxen311dx1gk38jkh4v4s8j48vw, `soul-kerning` run_m17c2xs7p8tk7rb6102t3kz0958j5hr3, `soul-root-cause` run_m177c6hnfhcxfz1pv0cket9vt98j58ms, `soul-green-thumb` run_m1758b54ww4k9mheve553jbphd8j4a8x, `soul-grain` run_m173sd9vaqdyykph4h95dt460d8j420h.

Eyeless (12, named `soul-<name>-noeyes.png`): lightkeeper run_m17fe72a43fjacv3x50b9dqxtx8j5qxx, bevel run_m174wcd5npvyt994nexc0y624n8j58zp, funnel-keeper run_m178s14qpf49y2memg6p9b6hsn8j46br, quiet-ledger run_m178fws7b4gc75d9vsv43t3v1h8j503j, easing run_m17cj72jy1bqa3sa3hr2xbpqy18j5f6k, golden-hour run_m17ebdqyhs7fbkf0ww1wmnc0dn8j4vjg, low-end run_m17a9qkg1ssb4rsp5xq5rcjg618j5jbr, grain run_m17dq4cz4vbvvg63d161qstkex8j4ads, kerning run_m176fqhp365ktjtjzn6bxp7hs98j5x4t, root-cause run_m179d2hw4ce31knyfb33wm2dm98j4x99, mise-en-place run_m17avj0gacbx7kp63dp6j1q2td8j4rjs, green-thumb run_m171yqryb5zqx82wf7c5jpaqa18j5yc5.

## Batch 3 cost
- Seven new souls: US$1.26, plus two retries US$0.36
- Twelve eyeless edits: US$2.16, plus three retries US$0.54
- Nineteen cut-outs: US$0.038
- Batch total: US$4.358 (budget US$4.50). With batches 1 and 2 (US$1.44 and US$1.454), the total is US$7.252.

BATCH 3 DONE

# Batch 4 (felt props)

- Date: 2026-11-13 (generated 12:10 to 12:30 UTC)
- Brief: `C:\Users\turch\workspace\sell-your-soul\design\round-2\PROPS-BATCH-4.md`
- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Models: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`), 2K, 1:1, no seed (random). BiRefNet "Matting" (`i2i-birefnet`) for cut-outs.
- Style reference for the four new props: `house-ghost-b-felt.jpg`. Quotes before generating matched the log: US$0.18 per 2K image, US$0.002 per cut-out.
- Files are JPEG saved as `.jpg`. Cut-outs are PNG with alpha. Each file was downloaded to a temporary folder and moved into place only after its check.
- Contact sheet: `props-batch4-sheet.jpg` (the six images, labelled with file names).

## PROP BASE

Same material and style as the reference image: soft cream felt and fleece with visible stitching, slightly imperfect handmade shapes, like a stop-motion puppet set. Three-quarter view, centred, floating a little above a soft shadow. Plain deep plum-purple background like the reference. Soft cinematic lighting with a cool lilac rim light. A single handmade stop-motion theatre prop, centred, with clear space around it. No characters unless described. No text, letters or numbers anywhere.

Each full prompt is PROP BASE, one space, then the line from the brief.

## Props (2048x2048, US$0.18 per try)

| File | Run kept | Line |
|---|---|---|
| `prop-crystal-ball.jpg` | run_m178g5kr4et6g24d6kntpe5er98j5fd5 | A crystal ball: a clear glass orb with soft swirling cream and warm amber mist inside and two tiny golden sparkles, on a short carved wooden stand wrapped in a stitched dusky plum felt cloth with one small gold tassel. The mist is soft and shapeless; it must not form a letter, a number or a face. |
| `prop-skeleton-closet.jpg` | run_m17dfz8d91wbycan3q7ac7y9d58j4afq | A small handmade wardrobe made of dusky plum felt on wooden feet, with brass knobs and visible stitching. One door is open a little, and a cute, friendly felt skeleton peeks out from inside: cream felt bones, a round skull with big glossy black bead eyes and a small smile, holding one bony finger to its mouth in a "shh" gesture. Only its head, one hand and a little of its ribcage show; it stays inside the wardrobe. Cute, not scary. |
| `prop-soul-jar-open.jpg` | run_m17bne2ekkckhdfx0nswew4spx8j4zr5 (retry) | A glass mason jar, empty, with a faint warm glow inside. Its round cream felt lid, tied with twine, rests tilted on the rim, so the jar is open. |
| `prop-soul-key.jpg` | run_m17802319mb9swmwce6qyew4ex8j4z0p | A big chunky key made of mustard-gold felt, with cream running stitches along its edges and a round bow, tied with a twine loop to a small blank cream felt tag. The tag has no writing. |

Discarded first try: jar run_m170d53555sm7tkt4bffcrjk6s8j512a. The glass jar had become a felt sleeve with a window and a felt-lined inside, so it was no longer a glass jar. Never saved to the folder.

## Edits

Both edits use the closest prop image as the input.

| File | Run kept | Input |
|---|---|---|
| `prop-soul-jar-sealed.jpg` | run_m17f83dgh2qst1r0md7500e52n8j42b8 | `prop-soul-jar-open.jpg` |
| `prop-skeleton-closet-noeyes.jpg` | run_m171r5mhb2s9ttsg972czsbahd8j476q | `prop-skeleton-closet.jpg` |

Sealed jar prompt: Close the jar: the cream felt lid now sits flat and shut, stitched closed with one big cross-stitch in coral thread. Inside, a small glowing cream felt wisp is curled up asleep. Keep everything else exactly the same: the jar, the twine, the lighting, the framing and the background.

Skeleton eyeless prompt (the batch 3 eyeless prompt, unchanged): Remove only the two black bead eyes and fill those areas with the same cream felt texture, so the face has no eyes. Keep everything else exactly the same: the mouth, pink cheeks, body shape, stitching, prop, accessory, lighting, pose, framing and background.

Discarded tries: sealed jar run_m17efb0kwbpn1pkygyrsssmwgs8j4pqf (retry), skeleton eyeless run_m17008e7xhx7t0r4ae3pdrdcm18j587t (retry).

## Cut-outs (`cutout\*.png`, 2048x2048, US$0.002 each, no retries)

| File | Run |
|---|---|
| `prop-crystal-ball.png` | run_m174ngagbjch2gyhg0rn1wns598j5b2y |
| `prop-skeleton-closet.png` | run_m17bre3v8w6y0qy2x96y350j118j5tt8 |
| `prop-soul-key.png` | run_m179r34n8neh3ykxhrtw2grj1n8j5bnm |
| `prop-soul-jar-open.png` | run_m17ac2xtn4dxg4v76qvt2s6hyh8j5p14 |
| `prop-soul-jar-sealed.png` | run_m175e2jtrfphhgbk6w4swwctkh8j57f0 |
| `prop-skeleton-closet-noeyes.png` | run_m178szs30e749r40drhdx6vzfd8j4hye |

Checks: corner pixels have alpha 0, each subject is whole, edges are clean on a green test background (viewed: ball, closet, key, open jar).
- Glass is kept, not eaten away. In the ball and both jars the glass stays see-through, so the page background shows through it and only the rims, highlights, mist and lid are solid. Only 7 to 9% of the jar images is opaque for that reason.
- The ball's glass rim is a thin, faint edge. On a light page background it will look fainter than on the plum render.

## Checks and deviations

- Crystal ball: one prop, no text, mist is soft and shapeless. It has three tiny golden sparkles (one bigger) and three tassels, not two sparkles and one tassel. A bright cream blob sits in the upper left of the mist; it does not read as a digit or letter. The glass rim has a pale lilac tint from the rim light, nothing near #9046FF.
- Skeleton closet: cute and friendly, peeks from inside, both eyes, nose and stitched smile fully visible, finger-to-mouth reads (the finger rises to just under the mouth). The inside face of the open door is a dusky orchid (#8A5DA3), not a bright violet.
- Open jar: a real glass jar with a faint warm glow, empty, felt lid tilted on the rim with twine.
- Key: one key, blank tag, no writing. The background is a warmer plum-magenta with a paper-like texture, a little different from the other props.
- Sealed jar vs open jar: the jar body, twine bow position and framing match; only the lid moved down and shut. The coral stitch is one big X cross-stitch as asked, so it can be read as a letter X at a glance.
- FAILED TWICE, sealed jar: the brief asks for a small glowing cream felt wisp curled up asleep. Both tries drew a sleeping cream felt kitten instead. The second try also stitched a many-stroke criss-cross that looks like a "#" symbol, so I kept the first try (one clean X). The sleeping shape inside works as a "soul asleep", but it is a kitten, not a wisp.
- FAILED TWICE, skeleton eyeless: both tries added pink cheeks and removed the nose hole, which the original skeleton does not have. The first try keeps the head pose and has two shallow sunken dimples where the eyes were; the retry turned the head down and lost the sockets. I kept the first try. The head, arms, hand, ribs, doors and background are in the same place. The cheeks and missing nose are the visible changes, so a blinking-eye version needs the code eyes drawn over the dimples.

## Batch 4 cost
- Four props: US$0.72, plus the jar retry US$0.18
- Sealed jar edit US$0.18, plus retry US$0.18
- Skeleton eyeless edit US$0.18, plus retry US$0.18
- Six cut-outs: US$0.012
- Batch total: US$1.632 (budget US$2.50). With batches 1 to 3 (US$7.252), the total is US$8.884.

BATCH 4 DONE

# Batch 5 (soul door, jar in parts)

- Date: 2026-11-13 (generated 12:31 to 12:50 UTC)
- Brief: `C:\Users\turch\workspace\sell-your-soul\design\round-2\PROPS-BATCH-5.md`
- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Models: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`), 2K, 1:1, no seed (random). The sealed jar used two input images, so FLORA routed it to the multi-image version of the same model (`is2i-gemini-3-pro`, same price). BiRefNet "Matting" for cut-outs.
- Quotes matched the log: US$0.18 per 2K image, US$0.002 per cut-out.
- Files are JPEG saved as `.jpg`. Cut-outs are PNG with alpha. Files were downloaded to a temporary folder first. Exception: I moved `prop-soul-door-open.jpg` and `prop-soul-door-leaf.jpg` into the folder before running their overlay check, to get the door to the designer sooner. They passed the check.
- Contact sheet: `props-batch5-sheet.jpg`.

## PROP BASE used

Same material and style as the reference image: soft cream felt and fleece with visible stitching, slightly imperfect handmade shapes, like a stop-motion puppet set. Centred, floating a little above a soft shadow. Plain deep plum-purple background like the reference. Soft cinematic lighting with a cool lilac rim light. A single handmade stop-motion theatre prop, centred, with clear space around it. No characters unless described. No text, letters or numbers anywhere.

This is PROP BASE from batch 4 without "Three-quarter view,", because both lines ask for a straight-on front view. Reference image: `house-ghost-b-felt.jpg`.

## Door

| File | Run kept | How |
|---|---|---|
| `prop-soul-door.jpg` | run_m176725cgfgc26qfhk5c7z1xen8j5v2p | PROP BASE + line: A small arched front door made of dusky plum felt with visible stitching, set in a thick cream felt door frame, closed. In the middle of the door is a big round brass keyhole plate with a clear dark keyhole, and beside it a small brass knob. A thin line of warm golden light leaks out around the edges of the door. Straight-on front view, not angled, so the door is flat to the camera. |
| `prop-soul-door-open.jpg` | run_m17cnpnka3js7kr62cdgg4pz1h8j522a | Edit of `prop-soul-door.jpg`: Remove the door itself, so the frame stands open. Inside the doorway is a warm, softly glowing, empty space in amber light. Keep the frame, its size and position, the lighting, the framing and the background exactly the same. |
| `prop-soul-door-leaf.jpg` | run_m17c8pdxkv4r368fk99jshnbqx8j4531 | Edit of `prop-soul-door.jpg`: Show only the door itself, with its keyhole plate and knob, on its own: remove the frame and the light around it. Keep the door's size, position, felt, stitching and lighting exactly the same, on the same plain background. |

Overlay check (leaf over open frame, 2048 px): the leaf's alpha box is x 664 to 1362, y 504 to 1520 (698 x 1016). The amber opening in the open frame is x 656 to 1362, y 488 to 1510 (706 x 1022). Differences: left edge 8 px, right edge 0 px, top edge 16 px, bottom edge 10 px, width 8 px, height 6 px. The arch shape and the hinge side line up. The closed door and the open frame have the same outer box (x 544 to 1532, y 384 to 1652, 0 to 2 px apart).

Door deviation: the door is slightly angled, not dead flat. The hinge side of the frame is visible on the left, and the keyhole plate is a true circle. The light leak shows as a thin amber line on the right and top edge.

## Jar

| File | Run kept | How |
|---|---|---|
| `prop-jar-body.jpg` | run_m179jkbqnejznxvy9b360462ex8j4dnv (retry) | PROP BASE + line: An empty glass mason jar standing upright, straight-on front view, with no lid, a faint warm glow inside, and a short twine loop tied around its neck. |
| `prop-jar-lid.jpg` | run_m17ezh130awd47vaaa6ft57v518j4qjj (retry) | Edit of `prop-jar-body.jpg`: Show only a round cream felt jar lid with a frilled edge, by itself, floating a little above where the jar was. On top of the lid is a small round coral felt patch with a stitched edge. Remove the jar. Keep the lighting, framing and background exactly the same. |
| `prop-jar-sealed.jpg` | run_m171q7bxtbg651c971pth0ants8j5cam | Edit of `prop-jar-body.jpg`, plus reference `house-ghost-b-felt.jpg`: Close the jar with a round cream felt lid with a frilled edge, tied on with the twine, and a small round coral felt patch with a stitched edge on top. Inside the jar floats a tiny cream felt ghost, the same character as the reference ghost but small, asleep with its eyes closed, pink cheeks, glowing softly. It is a ghost, not an animal. Keep the jar, its size and position, the lighting, the framing and the background exactly the same. |

Discarded tries: jar body run_m17cmp7kh312p4qbvc56mcdk7s8j4p99 (a closed felt jar with no visible glass), lid run_m179czaqhyfv424293j1sgdg398j426x (more tilted, whip-stitched patch). Neither was saved to the folder.

Checks:
- Sealed jar vs jar body: the jar matches to the pixel. At rows 1000 to 1100 both span x 632 to 1416, and both bottoms are at y 1642. The sealed jar is taller only where the lid sits (top y 358 against the glass rim at y 420).
- The ghost is clearly the house ghost: cream felt, stitched seam on its head, two small arms, wavy hem, closed eyes, pink cheeks, small round mouth, glowing softly. Not a cat or other animal.
- The coral patch is a plain round patch with a stitched edge, no cross, letter or number, on the lid and on the sealed jar.
- FAILED TWICE, jar body: the jar is not a clean glass jar. Both tries made a felt sleeve around a glass jar. The kept one has a clear glass neck and rim, and a large window in the felt that shows the warm glow, but the body is mostly felt. The first try had no glass at all. The felt material sentence in PROP BASE probably causes this, and I did not change PROP BASE. The sealed jar keeps the same felt sleeve.
- FAILED TWICE, lid width: the lid is rendered tilted about 25 degrees and is too big. Its frill spans 998 px (x 542 to 1540). The jar mouth is 612 px wide (x 718 to 1330), and the lid on the sealed jar is 814 px wide with the frill. So the lid needs about 0.82x scale in code to match the sealed jar, and it has to be set upright, because it is not drawn flat on. The first try was 1050 px wide and more tilted.

## Cut-outs (`cutout\*.png`, 2048x2048, US$0.002 each, no retries on the kept ones)

| File | Run |
|---|---|
| `prop-soul-door.png` | run_m1725d3qr63rax9et5nq692fhs8j5kh9 |
| `prop-soul-door-open.png` | run_m17ar19gg4spn8z2rf801a10g98j5gp2 |
| `prop-soul-door-leaf.png` | run_m1716547dg9st38n7f95yfgy0h8j46er |
| `prop-jar-body.png` | run_m170td772ktgjr8555vx9cqemn8j5ehc |
| `prop-jar-lid.png` | run_m179bpfzhdrbxrbs72h9svrpgx8j5rrx |
| `prop-jar-sealed.png` | run_m17c8va76ee12f6x7k07jkx4vx8j4694 |

A cut-out of the discarded first lid (run_m17by0c5px498ym65jbt6e1q6d8j4ger) was made and not kept.

Checks: corner pixels have alpha 0, each subject is whole, edges are clean on a green test background (viewed: door, both jars).
- The matting does not thin the glass, because there is almost no clear glass left. The glass neck of the jar is kept as a faint lilac ring. The window in the felt sleeve is kept as a solid amber glow, so on a light page it shows as an amber panel, not see-through glass.

## Batch 5 cost
- Eight images at US$0.18 (door, door open, door leaf, jar body, jar body retry, lid, lid retry, sealed jar): US$1.44
- Seven cut-outs (one discarded): US$0.014
- Batch total: US$1.454 (budget US$2.00). With batches 1 to 4 (US$8.884), the total is US$10.338.

BATCH 5 DONE

# Batch 6 (felt toy crystal ball, three ways)

- Date: 2026-11-13 (generated 12:59 to 13:10 UTC)
- Brief: `C:\Users\turch\workspace\sell-your-soul\design\round-2\PROPS-BATCH-6.md`
- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Models: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`), 2K, 1:1, no seed (random), style reference `house-ghost-b-felt.jpg`. BiRefNet "Matting" for cut-outs.
- Quotes matched the log: US$0.18 per 2K image, US$0.002 per cut-out.
- Files are JPEG saved as `.jpg`. Cut-outs are PNG with alpha. Files were downloaded to a temporary folder and moved into place after the checks.
- Contact sheet: `props-batch6-sheet.jpg` (batch 4 ball, then a, b, c).

## Prompts

Each prompt is PROP BASE (batch 4, unchanged) + one space + the line from the brief.

PROP BASE: Same material and style as the reference image: soft cream felt and fleece with visible stitching, slightly imperfect handmade shapes, like a stop-motion puppet set. Three-quarter view, centred, floating a little above a soft shadow. Plain deep plum-purple background like the reference. Soft cinematic lighting with a cool lilac rim light. A single handmade stop-motion theatre prop, centred, with clear space around it. No characters unless described. No text, letters or numbers anywhere.

| File | Run kept | Line |
|---|---|---|
| `prop-crystal-ball-felt-a.jpg` | run_m178n63v148xem1yte8thm42zn8j5p6e (retry) | A plush toy crystal ball made entirely of felt: a round, softly stuffed sphere of pale cream and warm amber felt with visible seams, a big curved white felt highlight sewn onto its upper left, and a few small gold star stitches. It sits on a short carved wooden stand wrapped in a stitched dusky plum felt cloth with one gold tassel. Simple, chunky and handmade, like a stop-motion puppet prop. No glass, no smoke, no realistic reflections. |
| `prop-crystal-ball-felt-b.jpg` | run_m17c18fyns2xrj9bd8tat6th1n8j5hs4 | A toy crystal ball like a chunky handmade snow globe: a thick, softly frosted dome with simple rounded felt shapes inside. Soft cream and amber felt clouds fill it, and a tiny cream felt ghost, the same character as the reference ghost, peeks out of the clouds with big glossy bead eyes. The stand is carved wood wrapped in stitched dusky plum felt with one gold tassel. Stylised and toy-like, not realistic: no smoke and no fine reflections. |
| `prop-crystal-ball-felt-c.jpg` | run_m17b2vh6r40wm676ar7egnqkvd8j5872 | A crystal ball made like a felt craft ornament: a puffy, stuffed felt circle in deep night plum, with an appliqué crescent moon and little stars in gold felt, a swirl embroidered in cream thread, and a white felt shine patch sewn on its upper left. It sits on a small dusky plum felt cushion with one gold tassel. |

Discarded first try for a: run_m17409a14mkzart9ynjq7rxr518j513t (never saved to the folder).

## Cut-outs (`cutout\*.png`, 2048x2048, US$0.002 each, no retries)

| File | Run |
|---|---|
| `prop-crystal-ball-felt-a.png` | run_m172s7vf5pa8yg8v0t2652wp8n8j5696 |
| `prop-crystal-ball-felt-b.png` | run_m174v1scw98n4eh19sqsyqpwx18j5fxx |
| `prop-crystal-ball-felt-c.png` | run_m17fhrx7b3wxnncma3enytsehd8j49ty |

Checks: corner pixels have alpha 0, the subject is whole, edges are clean on a green test background (viewed: b and c).
- In b the frosted dome is semi-transparent in the cut-out (the top of the dome shows the page background through it). That is the intended look, and the felt clouds, ghost and stand are solid.

## Checks and deviations

- All three read as felt toys at a glance: stuffed felt, fibres, seams, stitched edges. None has real glass, smoke or photographic reflections. Compared with the batch 4 ball, the difference is clear on the sheet.
- No bright violet. The plum felt is dusky. In c the sphere is a deep indigo-plum (the darkest of the three) and the cushion is dusky plum.
- a: FAILED TWICE on the "no text, letters or numbers" check. The white felt highlight on the upper left is one long curved bar plus one round dot, and it reads as an exclamation mark or the letter "i". Both tries did this. I kept the second, which also has a better wood stand and one tassel (the first had two). The amber felt crescent on the right side is a plus. Without the highlight it is the best match for the cast.
- b: one tiny ghost, face fully visible (two bead eyes, small round mouth, pink cheeks). The ghost is a cream bean shape with a stitched head seam and one small arm, so it reads as a simplified house ghost. The dome has a faint lilac tint from the rim light, not a violet. One tassel, as asked.
- c: no text. The swirl is a double spiral joined by a loose S line, so it does not read as a digit. The cushion has four tassels, one on each corner, where the brief asks for one. The two white shine patches (one large, one small) sit on the upper left.

## Batch 6 cost
- Four images at US$0.18 (a, a retry, b, c): US$0.72
- Three cut-outs: US$0.006
- Batch total: US$0.726 (budget US$1.20). With batches 1 to 5 (US$10.338), the total is US$11.064.


## Variant d (added after the founder's second note)

The founder's second note: the batch 4 glass ball does not fit the design principles, and the old SVG ball "was better but not perfect" (good design, but noisy grain, jagged edges and a swirl that read as a "6"). Variant d keeps that design in felt. Budget for the whole batch is now US$1.60.

| File | Run | Line |
|---|---|---|
| `prop-crystal-ball-felt-d.jpg` | run_m173jawb8ctgft4c581btvwepn8j5qjv | A plush toy crystal ball, in the same handmade felt style as the reference ghost. A round, softly stuffed ball of dusky lavender-plum felt, lighter at the upper left and deeper plum at the lower right. A ring of cream running stitches sits just inside its edge, and a soft white felt highlight patch is sewn on its upper left. A small cream felt cloud wisp is sewn across its middle (not a spiral), with three tiny gold felt dots around it. It sits on a two-tier stand of warm brown felt: a short tapered block on a wide rounded base, each tier edged with a line of cream running stitches. Simple, chunky and clean, like a stop-motion puppet prop. No glass, no smoke, no realistic reflections, no noise. |

- Prompt = PROP BASE (batch 4) + the line above. Input: `house-ghost-b-felt.jpg` as the style reference. 2K, 1:1, US$0.18, no retry.
- Cut-out: `cutout\prop-crystal-ball-felt-d.png`, run_m17e941f5d7bva9ycthgbg5dps8j4mmb, 2048x2048, US$0.002. Corners have alpha 0, 25% of the area is opaque, the ball and stand are whole.
- Old SVG screenshot as a second reference: NOT USED. FLORA reserved an upload slot for it (asset_jd78kpyw91peevmkg7ywn2n6h98j4ck8). The only way to send the file bytes from this machine was a form upload from the shell, which the Kiro Crew safety policy blocked as a data-exfiltration shape. I did not look for another route. The slot stays empty with status failed. Variant d was made from the text alone. If the screenshot is wanted as a reference, the founder can open the asset's upload page and send it from a browser.
- Contact sheet remade: `props-batch6-sheet.jpg` now shows six labelled images: old SVG (the screenshot, local copy), batch 4: too realistic, a, b, c and d.

Checks for d:
- Reads as a felt toy at a glance: stuffed felt ball, visible fibres, stitched ring and edges. No glass, smoke, reflections or grain noise. The edges are clean.
- Matches the old SVG's design: round ball with a stitched ring inside the edge, a highlight patch on the upper left, a cloud wisp across the middle, gold dots, and a two-tier brown stand with a tapered block on a wide rounded base. Lighter lavender-plum at the upper left, deeper plum at the lower right.
- No text, letters or numbers. The wisp is a tadpole-shaped cloud with a small curl at its head, not a spiral, so it does not read as the old "6". The highlight is one soft oval patch, not a bar and dot.
- No bright violet. The ball is dusky lavender-plum, with a thin lilac rim from the rim light.
- Deviations: there are four gold dots, where the line asks for three. The background is a warmer plum-magenta than the batch 4 props.

## Batch 6 cost (updated)
- Variants a, b, c: US$0.72 (a had one retry) and three cut-outs US$0.006
- Variant d: US$0.18 and its cut-out US$0.002
- Batch total: US$0.908 (budget US$1.60). With batches 1 to 5 (US$10.338), the total is US$11.246.

BATCH 6 DONE

# Batch 7: the buyer's summoning candle (BUYER-KEY-BRIEF.md)

- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Models: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`), 2K, 1:1, no seed. The hero used two references, so it routed to the two-image shape of the same model. BiRefNet "Matting" (`i2i-birefnet`) for cut-outs. Quotes matched earlier batches: US$0.18 per image, US$0.002 per cut-out.
- Style reference: `house-ghost-b-felt.jpg` (canvas node 02948d54-103c-4b60-bf35-67ddcc879713). No local file was uploaded.
- Pick and reasoning: `design/round-2/BUYER-KEY.md`.
- Prompts: PROP BASE (batch 4) + the lines below. Half and empty are edits of the full candle, so the holder keeps its size and place.

| File | Run kept | Line |
|---|---|---|
| `prop-buyer-candle-full.jpg` | run_m178nfy35tgsbfvcagpbt0kyn18j4rbm | A summoning candle: a chunky, softly stuffed felt candle in warm cream wax felt with one coral felt drip down its side and a short dark wick, burning with a soft amber felt flame. It stands in a mint-green felt chamberstick holder with a wide round dish base and a small ring handle on one side. The candle is tall, about twice as tall as the holder. Simple, chunky and handmade, like a stop-motion puppet prop. No smoke, no glass, no realistic reflections, no noise. |
| `prop-buyer-candle-half.jpg` | run_m171ec9r9nw0ebdgf1njxty3t98j46sk | Edit of full: "Make the candle half as tall, with a smaller amber felt flame and one more short coral felt drip. Keep the mint felt holder, its size and position, the lighting, the framing and the background exactly the same." |
| `prop-buyer-candle-empty.jpg` | run_m17c9zf1e51pfmx9rpp9agjm5s8j4s4e | Edit of the second empty try (below): "Remove the grey felt smoke curl completely, so nothing is above the wick. Keep the short cream felt wax stub, its dark wick, the mint felt holder, its size and position, the lighting, the framing and the background exactly the same." |
| `prop-buyer-candle-ghost-hero.jpg` | run_m1704p04xgz24tj5seytafby9d8j5v88 | Two references (house ghost, then the full candle): the SOUL BASE ghost, "It does not hold a lantern; instead it holds, in its stubby arms, the felt summoning candle from the second reference image, exactly as it looks there ... The warm flame light falls on the ghost's face, and its face stays fully visible." |

Cut-outs (Matting): full run_m177a9n3ea2mqdnhgqap74b6398j45j2, half run_m17bq7gv0k4v7rp0snznhxxyjd8j5rzr, empty run_m1792danemvvj24531s79tdk4x8j4byw, hero run_m178cbzkf9yvmc88qf6cf6tem98j5k0p. All four have alpha 0 in the four corners and clean edges on a green preview. The ground shadow is removed.

Small versions (made locally with Pillow, no FLORA call): `cutout/prop-buyer-candle-{full,half,empty}-sm.png`, 256x256, one shared crop box (450,315,1790,1655 of the 2048 frame), so the three states cross-fade without shifting.

## Retries and checks
- Empty, try 1 (run_m17936vxagdhm4wte6mvw63prd8j4t9f, "short burnt-down stub ... one thin curl of grey felt smoke"): felt, single prop, holder matches. Rejected because the stub is only a little lower than half, so the two states look alike.
- Empty, try 2 (run_m17br8pf93q4s4585cw5y5s8ah8j4787, "very short ... barely rising above the top rim of the collar"): the stub is right, but the smoke curl reads as a "?". Rejected, the same trap as ball a in batch 6.
- Empty, try 3 (run_m17c9zf1e51pfmx9rpp9agjm5s8j4s4e): the same image with the smoke removed. Kept.
- Holder drift against full, over the bowl and collar area: half 0.26% of pixels differ by more than 40 levels, empty 0.82%. Both are small shifts in felt texture, with the same size and position.
- Every kept image: a felt toy with fibres and stitching, one prop (plus one ghost in the hero), no text or numbers, no bright violet, no glass. The hero has one ghost, a fully visible face, and a candle that matches the full candle.
- Deviation: the empty state has no smoke. The brief did not ask for smoke, and a smoke curl read as "?". The unpublished smoke tries stay on the canvas only.
- Deviation: the half candle is about 60% of the full candle's height, not 50%. The extra coral drip shows the level.

## Clip
No clip was made. The brief asked for one only "if it fits". It does not fit here: a Kling and VEED take needs a first and a last frame, the job would write into `mascot/anim/`, which another helper owns, and the three still states already cross-fade in code. A relight clip (stub, then full candle) is the one to make if the lead wants it; it would cost about US$1 to US$2 of the cap.

## Batch 7 cost
- Images: full, half, empty (three tries), hero = 6 x US$0.18 = US$1.08
- Cut-outs: 4 x US$0.002 = US$0.008
- Batch total: US$1.088 (cap US$4.00). With batches 1 to 6 (US$11.246), the total is US$12.334.

BATCH 7 DONE

# Batch 8: waving Lightkeeper and the felt paper (JAR-AND-DOOR.md, "Still needed", items 1 and 3)

- FLORA project: https://app.flora.ai/projects/ns735tc4g2rj4ca56gtde889b18j35xc
- Models: Nano Banana Pro image-to-image (`i2i-gemini-3-pro`), 2K, 1:1, no seed. BiRefNet "Matting" (`i2i-birefnet`) for cut-outs. Quotes before generating: US$0.18 per image, US$0.002 per cut-out. Budget cap US$1.50. No local file was uploaded.
- Item 2 (the Kling jar clip) was skipped, as asked.

## 1. Waving Lightkeeper, eyeless (`soul-lightkeeper-wave-noeyes`)
- Input: the eyeless Lightkeeper image `soul-lightkeeper-noeyes.jpg` (run_m170rb0h2jnkvkb239w6fz37f98j5ar7). Its cut-out is the same picture on a plum background, and an edit keeps the lighting and framing, so the JPEG was used as the reference.
- Try 1 (run_m178jwh9hwe0fjy979cz1pb1z18j500n), prompt: "The same felt toy ghost: same colours, felt texture, stitching, amber felt scarf, felt-and-wood house model with glowing windows, lighting, framing and plum background. Change only the pose: the ghost's arm on the right side of the picture is raised up beside its head in a small friendly wave, with the soft rounded felt hand open, and the other arm still holds the house model against its body. The face stays exactly as it is: no eyes at all, plain felt where the eyes would be, the same thin closed smile and pink cheek stitches. The ghost stays the same size and in the same place, floating above the same soft shadow. No text, no other characters." The pose was right, but the model drew two closed-eye arcs and a wider smile. Rejected: the eyes are drawn in code.
- Try 2, kept (run_m171myaawm4711f0f4r88x3a918j4myc), an edit of try 1: "Remove only the two dark curved closed-eye lines above the cheeks and fill those areas with the same cream felt texture, so the face has no eyes and no brows. Keep everything else exactly the same: the smile, pink cheek stitches, body shape, raised waving arm, stitching, scarf, house model, lighting, pose, framing and background."
- Cut-out (run_m17e06gtf16n8vw6bxp5r58ddh8j4e3n): corners alpha 0, 25.5% opaque, clean edges on a green preview.
- Checks: one ghost, no eyes or brows, thin closed smile and pink cheek stitches kept, amber scarf and house model kept, no text, no bright violet. The body mask against `cutout/soul-lightkeeper-noeyes.png` (below the shoulders, left of the raised arm) has an IoU of 0.997, so it can swap with the standing Lightkeeper without a jump.
- Web file: the siblings' crop was recovered by fitting the cut-out against `landing/assets/img/soul-lightkeeper-noeyes.webp` (mean alpha error 0.18 of 255). The crop box is (228,116) to (1892,1688) of the 2048 frame, resized to 560x529. The wave uses the same box, so the ghost's feet and body sit on the same pixels.
- Deviations: the raised arm reaches x=477 of 560 in the web file (the siblings stop at 467), and the fur looks a little sharper than the standing version.

## 2. Felt paper (`prop-soul-paper`)
- Reference: `house-ghost-b-felt.jpg` (canvas node 02948d54-103c-4b60-bf35-67ddcc879713). Run kept: run_m1759ww0926ahse7zjzdknz3tx8j4x3w, no retry.
- Prompt: PROP BASE (batch 4) + "A paper sheet: a chunky, softly stuffed page of cream felt, portrait-shaped and slightly curled, standing upright and leaning a little, with a thick stitched edge in cream thread and one top corner folded down like a dog-ear. Across it run five stitched horizontal lines of coral thread, each a different length, as plain straight stitches standing in for lines of text. They are only plain lines, with no letters, no numbers and no symbols."
- Cut-out (run_m1766bqjv68yhqkyz0ndy5zccd8j5ycz): corners alpha 0, 30.1% opaque, clean edges on a green preview. The ground shadow is removed.
- Checks: a felt toy with a blanket-stitched edge, one prop, no characters, no letters or numbers in the stitched lines, no bright violet, no glass.
- Web file: tight crop of the alpha box plus an 11 px margin, long side 600, like `prop-soul-key.webp` (520x600).
- Deviation: the top-right fold sits on the page's right edge and the lower body has a faint grey smudge. Both are small.

## Files
- JPEG: `mascot/soul-lightkeeper-wave-noeyes.jpg`, `mascot/prop-soul-paper.jpg`
- Cut-out PNG: `mascot/cutout/soul-lightkeeper-wave-noeyes.png`, `mascot/cutout/prop-soul-paper.png`
- WebP for the pages: `landing/assets/img/soul-lightkeeper-wave-noeyes.webp` (560x529, 26,436 bytes), `landing/assets/img/prop-soul-paper.webp` (477x600, 36,216 bytes)

## Batch 8 cost
- Images: wave try 1, wave try 2, paper = 3 x US$0.18 = US$0.54
- Cut-outs: 3 x US$0.002 = US$0.006
- Batch total: US$0.546 (cap US$1.50). With batches 1 to 7 (US$12.334), the total is US$12.88.

BATCH 8 DONE
