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
