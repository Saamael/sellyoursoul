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
