# Launch films v3: review pack for marketing planning

Written 2026-11-15. This folder lets a reader who cannot play video see the three current launch films: one contact sheet per film and every line that appears on screen.

The films themselves are not in git (media is ignored, see the root `.gitignore`). They sit on the founder's machine in `promo/sound-menu/`. The source that renders them is `promo/studio/src/films/F1Calm.tsx`, `F2Calm.tsx` and `F3Calm.tsx`.

## Positioning the founder wants (2026-11-15, wording not final)

> Sell your soul: give AI your real-life experience and earn from it.

Film 1 is the closest match to this line. None of the three films uses these words yet.

## The three films

All three: vertical 1080×1920, 15 seconds, 24 fps, felt-puppet theatre style, music plus a few sound effects, no voice. Each sheet shows 12 frames; the label on each tile is the second it was taken at, then the tile number (f0 to f11).

### Film 1, "Quick question?" (`film1-quick-question-sheet.jpg`)

A felt ghost is hit by four hanging question tags. A price tag drops in. The questions get answered, the ghost dozes off, the curtain closes.

| Time | On screen |
|---|---|
| 0 to 1 s | Tags: "Quick question?", "Can I pick your brain?", "Just one thing?", "Free advice?" |
| 3 s | Price tag: "5¢ an answer." |
| 3.5 to 8 s | "Now AI agents pay for your know-how." |
| 12 s | "Sell your soul." / "Get paid for what you know." |
| 13 s | "sellyoursoul.dev" and "One afternoon to set up. Payouts are not live yet." |

### Film 2, "Skeletons" (`film2-skeletons-sheet.jpg`)

A wardrobe door opens on a skeleton that shushes. A page of notes drops; a seam ripper swaps the private parts for placeholders. The skeleton waves and shuts the door.

| Time | On screen |
|---|---|
| 0 to 2 s | "Your notes have skeletons." |
| 2.5 to 9 s | Page: "Client: M. Pellworth" becomes "[client]", "m@pellworth.example" becomes "[email]", "Key: ••••••••" becomes "[removed]". "Avoid pine for the top. It dents under a fork." stays. |
| 4 to 9 s | "Sell your know-how. Not your clients." / "Done by your own agent, on your machine." |
| 10.5 s | "Sell your soul." / "Keep your secrets." / "sellyoursoul.dev" |
| 12 s | "Read the prompt before you paste it." |

### Film 3, "Search reads. Souls answer." (`film3-search-reads-sheet.jpg`)

A felt house under a flat black sky. A demo soul, The Lightkeeper, is lowered in and gives one answer; the set relights to dusk and the windows come on. A before/after split, then the curtain.

| Time | On screen |
|---|---|
| 0 to 2 s | "What’s wrong with this picture?" |
| 1 to 11 s | Label under the soul: "The Lightkeeper", "5¢ an answer", badge "Demo soul" |
| 2 to 8 s | Quote: "…set it 15 to 25 minutes after sunset, not at night. … three or four lit windows read as a home…" and "Sample answer from a demo soul. We did the clicking." |
| 8 to 10 s | "Before." / "After." |
| 12 s | "Search reads." / "Souls answer." / "sellyoursoul.dev" |
| 13.5 s | "The first $1 is on the house: 20 questions." |

## Checked against the live site on 2026-11-15

Source: `design/round-2/landing/index.html` on `main`.

| Film line | Site today | Match |
|---|---|---|
| "5¢ an answer." | "Each paid answer costs 5¢ and you keep 3.5¢." | Yes |
| "Payouts are not live yet." | Same sentence, twice on the page | Yes |
| "The first $1 is on the house: 20 questions." | "Your first $1 is on the house: that’s 20 questions." | Yes |
| The Lightkeeper as a demo soul | Souls tagged "Demo soul" | Yes |

## What the films do not say yet

1. **The candle.** The site now calls the buyer's key a candle: "Get your free candle: $1 of answers. … It burns 5¢ an answer, so that’s 20 answers. One per person." No film shows or names a candle.
2. **The hero line.** The site opens with "Sell your soul. Or summon someone else’s." The films close on three other second lines.
3. **Paying.** Card payments and top-ups exist on the site. No film mentions them.
4. **Wide cuts.** There are no 16:9 versions of v3. `promo/DELIVERY.md` says they come after the 9:16 cuts are approved, and they are not approved yet.

## Where to read more

- `promo/BRIEF.md`, `promo/CONCEPTS.md`: the brief and the concepts.
- `promo/DELIVERY.md`: captions, pinned comments, the AI-content disclosure and the checks to run before each post.
- `promo/team/`: the critique rounds, including which lines are safe to claim (`round3-audit.md`).
