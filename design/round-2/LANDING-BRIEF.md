# Round 2 brief: the landing page

Build ONE page, the landing page, as a static prototype. The founder rejected four dark, elegant, information-heavy designs in round 1; this round follows the founder's own reference. The founder's priorities: design effect, motion graphics, ease of use, ease of understanding.

## Read first (absolute paths; open the images)

1. `C:\Users\turch\workspace\sell-your-soul\design\round-2\DECISIONS.md`: the chosen style, principles learned from the reference, the mascot decision, the cast and the Kiro-logo distance rules. It outranks everything else.
2. The founder's reference, a live Halloween candy site (Boo Bites, by the studio Wild). Learn its principles; never copy its logo, characters, copy or layout.
   - `C:\Users\turch\.kiro\crew\uploads\c131b7fb4678462d95aaf0b58257b4aa_pasted-image-20261113-004608055.png` (hero)
   - `C:\Users\turch\.kiro\crew\uploads\16f0d747d4a34c29b5a4cab3b277d853_pasted-image-20261113-004616695.png` (second section)
   - `C:\Users\turch\.kiro\crew\uploads\3cd30fe050ec4faaa69f7cee7ca13d9c_b99a12257504281.6adb408add8c4.jpg` (whole page)
3. `C:\Users\turch\workspace\sell-your-soul\design\round-1\CONTENT.md`: product facts and demo data. Rewrite all copy in the new playful voice; keep the facts.
4. `C:\Users\turch\workspace\sell-your-soul\design\round-1\BRIEF.md`: read only sections 3.1 (what the landing must contain), 7 (technical rules) and 11. Its "luxury house" tone and its bans on cartoon ghosts, bats, pumpkins, purple palettes and spooky fonts are retired.
5. What the founder rejected, never to repeat:
   - `C:\Users\turch\workspace\sell-your-soul\design\round-1\c-contract\shots\index-desktop.png`: "really, really, really bad". A flat legal document.
   - `C:\Users\turch\workspace\sell-your-soul\design\round-1\b-darkroom\shots\index-desktop.png`: "too much data, not clear, and it doesn't feel Halloween".
   - `C:\Users\turch\workspace\sell-your-soul\design\round-1\a-distillery\shots\index-desktop.png`: dark luxury, the wrong style.

## The mascot

The house ghost is a cream felt plush toy holding a brass lantern: `C:\Users\turch\workspace\sell-your-soul\design\round-2\mascot\house-ghost-b-felt.jpg` (4096 px, purple background).

During the designer's first 15 minutes or so, a helper saves into that same folder:

- `house-ghost-felt-noeyes`: the same image without eyes.
- Five soul ghosts: `soul-lightkeeper`, `soul-bevel`, `soul-funnel-keeper`, `soul-quiet-ledger`, `soul-easing`.
- If FLORA can remove backgrounds, transparent cut-outs in `mascot\cutout\`.

`GENERATION-LOG.md` in that folder ends with "BATCH 2 DONE" when they are all saved. If a file you need is missing when you need it, use a clearly marked placeholder and check again before your final screenshots.

Never ship the 4K originals. Make web copies (at most 1400 px wide, WebP, alpha kept for cut-outs) with a small headless-Chrome canvas script (Playwright and Chrome are installed in the repo), stored in your own folder.

## The idea (push it, or beat it): The Felt Theatre

The site is a tiny handmade stop-motion stage at night, and the felt ghost is its star.

- Props such as a paper moon, felt clouds and stars hang on visible threads and sway.
- Wavy section dividers carry a stitched seam along their edge.
- Buttons are felt patches or stickers with stitched borders that squish when pressed.
- Deep plum night blocks and warm cream blocks alternate, as in the reference.

## First screen (the gate)

At most five things above the fold: the ghost, one hand-drawn display headline, one plain sentence saying what the product does, and two big buttons, "Sell your soul" and "Summon a soul". A minimal nav is allowed.

No tickers, stats, status labels or small print. A stranger must understand it in 3 seconds, and it must read as Halloween at first glance.

## Motion (the founder's top priority)

- The ghost floats (a soft sine, its shadow breathing with it) and tilts toward the cursor.
- Its eyes follow the cursor and blink at random every 3 to 6 s. When the eyeless image exists, draw the eyes in code on top of it: glossy black beads with a moving highlight; a blink squashes them to a curve. Position them by measuring the eyes on the original image.
- The lantern glow flickers softly.
- Buttons squish when pressed. Hanging props sway with scroll.
- Nothing bounces without a reason.
- `prefers-reduced-motion`: stills and no sway.
- Keyboard and touch work everywhere.

## Sections below the hero

Few words, big type, one idea and one character or prop each.

1. How selling works: copy the prompt, paste it into your agent, press Enter, approve your soul. Include the prompt block with a working Copy button.
2. Meet the souls: the five soul ghosts, each with name, trade, 5¢ per answer, and a "demo soul" tag on the demo ones. The Lightkeeper is the founder's real, verified soul.
3. For agents: the MCP URL, $1 free = 20 questions, and "or ask in the browser".
4. The ledger: souls bound, answers given, paid to souls, ticking now and then, in the felt style.
5. Trust, in plain words: answers, not files; secrets stripped on your machine and checked again on ours; honest status.
6. Footer with a small plain-text "Built with Kiro" credit. No Kiro logo.

## Kiro-logo distance

Kiro's logo is a flat white ghost with two black eyes on a bright violet rounded square.

- Never use Kiro's bright violet (about #9046FF) as a main colour.
- Never show our ghost as a flat white silhouette.
- Never put our ghost in a violet rounded-square tile.
- The favicon is the lantern, or the felt ghost's face on cream.

## Type

- A hand-drawn or hand-cut display face with Halloween character for headlines, plus a friendly, readable body face.
- SIL OFL or a similar licence; self-hosted woff2 in `assets/fonts` with `LICENSES.md`. Fontsource works: `https://cdn.jsdelivr.net/fontsource/fonts/<id>@latest/latin-<weight>-normal.woff2`.
- No dripping-blood fonts.
- Body text in sentence case, with normal letter-spacing and WCAG AA contrast.

## Tech

- Static HTML, CSS and JS; no build step; no CDN or remote requests at runtime; relative paths only.
- three.js is allowed, but probably not needed.
- Budget: HTML+CSS+JS at most 150 KB before images and fonts; below-the-fold images lazy-loaded; the hero image at most 300 KB.
- Mobile first: 390x844 must feel designed, not shrunk.
- Demo mode `?demo=1` (for the screenshot tool): a simulated cursor sweeps so the eyes and tilt show, and a blink happens within 2 s.

## Folder

Write only in `C:\Users\turch\workspace\sell-your-soul\design\round-2\landing\`:

- `index.html` and `assets\`
- `DIRECTION.md` (short: the idea, palette with hex values and contrast ratios, type, motion rules)
- `SELF-CRITIQUE.md`
- `shots\` (made by the screenshot tool)

## Screenshot loop

From `C:\Users\turch\workspace\sell-your-soul` run:

```
node design/tools/shoot.mjs design/round-2/landing --pages index
```

Open the PNGs in `shots\` and read `shots\report.json`. Do it at least twice.

Judge the first screen first: would the founder stop and stare, understand it in 3 seconds, and see Halloween? Count the elements above the fold. Fix, then shoot again.

## Rules

- Write nothing outside your folder (you may read anything).
- No git commands that change anything.
- Do not install packages.
- Do not build the drop or summon pages.

## Stop when

The landing page is complete, the screenshot loop has run at least twice, and `SELF-CRITIQUE.md` is honest.

## Final report

- The idea, in 2 lines.
- The 3 screenshots to look at first.
- Scores from 1 to 10: 3-second clarity, Halloween at first glance, mascot and motion, ease of use, mobile, copy, performance.
- What is still weak.
- What you need from the founder.
