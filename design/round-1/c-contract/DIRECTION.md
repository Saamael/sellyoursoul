# The Contract

## 1. Name and one-sentence idea

**The Contract.** Selling a soul is the oldest contract there is, so this house
drafts it beautifully, in plain English, on paper that looks like money — and
every answer a soul gives is one more executed clause.

The whole site is one legal instrument: the landing page is the deed itself
(running head, clauses, marginalia, a seal), the drop page is the notarisation,
the summon page is a clause being executed. Nothing is a "card"; everything is
drafted, ruled, stamped.

## 2. Mood words

Drafted. Weighted. Engraved. Wry. Patient. Exact. Binding.

## 3. References

Principles are learned, never copied.

1. **Euro banknotes, first series — Robert Kalina, Oesterreichische
   Nationalbank, 1996 (issued 2002).** Every ornament on a serious banknote is
   also a security feature; beauty and function are the same line. Our
   guilloche is not decoration behind the content, it is the brand's claim:
   *intricate because it is honest*.
2. **The geometric lathe (rose engine) — early 19th century, national mints.**
   Guilloché exists because no hand can forge a mathematically generated
   curve. We generate our patterns the same way: parametric curves and moiré
   interference in a shader, drawn live, never an image asset.
3. **American Bank Note Company stock certificates — New York, 19th c.**
   Engravers built tone from the spacing, size and depth of incised lines —
   never from grey fills. Our soul is a flame rendered as engraved line work:
   brightness comes from line density, not from glow.
4. **The Kelmscott Chaucer — William Morris, Kelmscott Press, 1896.**
   The title page as architecture: centred, bordered, black with a single
   second colour used for shoulder titles. Our hero is a title page, and
   oxblood appears exactly the way Morris used red.
5. **Typography for Lawyers — Matthew Butterick, 2010 (2nd ed. 2017).**
   Legal documents deserve real typography: true small caps, section marks
   tied to their numbers, footnotes over jargon. Our UI speaks in clauses,
   §-references and marginalia — and stays readable, which is the joke and
   the point.
6. **"Signed, sealed and delivered" — contract under seal, English common
   law.** A seal made a promise solemn: the physical act of pressing wax (or
   embossing paper) *was* the consent. Our upload flow ends in a press, not a
   spinner: the stamp landing is the moment the bargain is struck.
7. **Locus sigilli and the embossed notarial seal — 19th-c. notarial
   practice.** When wax gave way to the crimped paper emboss, authority moved
   from material to impression. We emboss (ink + pressure), never melt — this
   keeps us clear of the Distillery's wax.
8. **Harry Clarke's illustrations for Goethe's Faust — George G. Harrap,
   1925.** Fine, dense, controlled line work can carry genuine menace without
   a single devil. Our engraved flame borrows that discipline: darkness by
   accumulation of lines.
9. **Banknote numbering heads — letterpress serial numbering, 20th c.**
   Serials are printed by numbering machines whose wheels clack forward under
   pressure. Our ledger counters are odometer wheels that settle with weight,
   not digits that fade like a SaaS dashboard.

## 4. Typography

Three families, all SIL OFL, self-hosted woff2 (see `assets/fonts/LICENSES.md`).

- **Spectral SC (400/500/600)** — the voice of the instrument. Titles,
  running heads, clause headings, door labels, stamps: always small caps,
  letterspaced (+0.08 to +0.18 em). A private-press title page voice.
- **Spectral (400/500/700 + italic 400)** — the hand that drafts. Body text,
  answers, fine print. The italic is reserved for asides and stage directions
  ("*the press descends*").
- **Courier Prime (400/700)** — the machine of record. Serial numbers, the
  soul key, the prompt excerpt, ledger numerals, token counts, prices in
  receipts. Everything that claims to be a fact is set in Courier Prime.

Type scale (rem, 1rem = 16px):

| Role | Mobile (390) | Desktop (1440) |
|---|---|---|
| Hero title (Spectral SC 600) | 2.35 / 1.08 | 4.4 / 1.05 |
| Clause heading (Spectral SC 500) | 1.5 / 1.15 | 2.0 / 1.1 |
| Sub-heading (Spectral SC 500) | 1.12 | 1.3 |
| Body (Spectral 400) | 1.0 / 1.55 | 1.06 / 1.6 |
| Fine print (Spectral 400) | 0.82 / 1.5 | 0.85 / 1.5 |
| Marginalia / captions (Spectral italic) | 0.82 | 0.85 |
| Ledger numerals (Courier Prime 700) | 1.4 | 1.9 |
| Labels / stamps (Spectral SC 500, +0.18em) | 0.72 | 0.78 |

Measure: body column max 38rem. Marginalia column 11rem, desktop only.

## 5. Palette

| Name | Hex | Role |
|---|---|---|
| Ink | `#0B1017` | page ground, "the paper at midnight" |
| Ink-raise | `#121A26` | raised instruments (deed panels, composer) |
| Bone | `#EAE1CB` | primary text, engraved lines |
| Bone-dim | `#ADA691` | secondary text, fine print |
| Slate | `#8E97A6` | tertiary labels, disabled |
| Oxblood | `#9E2B3B` | intaglio ornaments, rules, borders, the flame's core |
| Oxblood-bright | `#C24A5A` | oxblood when it must carry meaning at text size (large/bold only) |
| Foil | `#C6A45C` | used once per page: the seal / the soul key string |
| Rule | `#2A3546` | hairlines, engraved rules |

Contrast ratios (computed):

- Bone on Ink 14.7:1 — body text ✓ (AA 4.5)
- Bone on Ink-raise 13.4:1 — body text ✓
- Bone-dim on Ink 7.9:1 ✓ · Bone-dim on Ink-raise 7.2:1 ✓
- Slate on Ink 6.5:1 ✓
- Oxblood-bright on Ink 4.0:1 — large/bold text only (AA 3:1) ✓
- Foil on Ink 8.1:1 ✓ (but never body text — one highlight per page)
- Oxblood `#7C2433` on Bone 7.5:1 ✓ (used inside bone-paper instruments)

Oxblood `#9E2B3B` on Ink is 2.6:1 and is therefore never text: borders,
guilloche, ornaments, the flame core.

## 6. Texture and light

- **Guilloche field**: parametric moiré in the WebGL shader — interfering
  ring-gratings and rotated line-gratings that drift with the cursor. Faint
  oxblood/bone on ink, masked by an engraved vignette. On the ledger plate
  and the key certificate the guilloche is drawn as SVG hypotrochoids
  (computed in JS at load), so it is crisp at rest.
- **Engraved line texture**: the soul-flame and all "ink" art are rendered
  from line work (hatch density = tone), echoing intaglio plates. A whisper
  of paper grain (SVG turbulence, 3% opacity) sits on bone-paper instruments
  only.
- **Light**: one imaginary candle above and slightly left. Stamps and seals
  cast a single hard, small shadow when they land; instruments raise with a
  1px bone top-edge, never a soft blur-shadow. No glow, no gradients-as-light,
  no glassmorphism.

## 7. Motion language

The house presses; it does not bounce.

- **Impression** (elements arriving): `cubic-bezier(0.2, 0.9, 0.25, 1)`,
  240–480 ms, from `translateY(10px)` + `opacity 0`. Like type being pressed
  into paper: fast, settled, done.
- **The Press** (stamps, the seal): `cubic-bezier(0.85, 0, 0.15, 1)`,
  380 ms, accelerating into a dead stop with a 90 ms squash (scale 1.03→1).
  No overshoot, no spring. Weight comes from acceleration into stillness.
- **Numbering wheels** (ledger): `cubic-bezier(0.7, 0, 0.2, 1)`, 420 ms per
  step, digit column rolls down and stops flat.
- **Ink drying** (materialised answers): opacity 0→1 with a 1.5px
  letterpress blur settling to sharp, 320 ms per line, 60 ms stagger. First
  words readable ≤ 700 ms after the answer arrives.
- **The flame**: continuous, slow (noise period ~4 s), leans ≤ 8° toward the
  cursor; the moiré field drifts with cursor at 6% parallax. The only things
  that move forever are the flame and the moiré — everything else moves once,
  with weight, then is still.
- Never moves: guilloche borders on instruments, rules, fine print, the
  running head. A deed does not jiggle.
- Reduced motion: flame becomes a static engraved still (same composition),
  counters set instantly, press animations become single-frame cuts, answers
  appear whole.

## 8. The four signature moments

1. **The soul — an engraved flame over living guilloche.** A WebGL2 shader
   draws a flame not as glow but as intaglio line work: two hatch directions,
   density = brightness, oxblood core, bone lines on ink. Behind it, moiré
   guilloche rings interfere and shift as the cursor moves, like tilting a
   banknote. On scroll the flame rises and leans. Meaning: the soul is
   *printed into* this house — intricate, uncopiable, alive.
2. **The drop — notarisation.** The vessel is a cut-glass inkwell set into
   the deed (SVG, drawn, refractive highlights as engraved lines). A dropped
   `soul.md` dissolves into engraved wisps that spiral down into the inkwell;
   the scan stages are *engrossed* line by line in Courier Prime like a
   clerk writing the record; then a seal-press descends and stamps the deed
   (ink + emboss, dead-stop press), and the soul key appears as an engraved
   certificate strip — serial number, guilloche border, the key set once in
   foil. Meaning: the upload is a ceremony of record, and the key is a deed.
3. **The summoning — a clause executed.** The question is set as a petition;
   the answer *is engrossed* line by line (ink-drying impression, fast), as
   if the house's clerk writes it in place. Marginal citations of the soul
   sections used appear in the margin with leaders, like a law report. The
   cost split is a stamped receipt. Meaning: an answer is not a chat bubble;
   it is the contract performing.
4. **The ledger — the engraved plate.** A banknote-style plate: guilloche
   border (SVG hypotrochoid), the three counters as numbering wheels in
   Courier Prime tabular figures, a "last answer" line set like a register
   entry. Ticks arrive as demo events: the wheels clack and the paid column
   rises by exactly $0.035. Meaning: money here is printed, recorded, and
   exact — the 70/30 split always sums.

Screenshot moments: landing — the engraved flame hero; drop — the seal
landing mid-press; summon — the answer with marginal citations.

## 9. Copy

Spelling: British. Voice: a clerk of impeccable drafting who finds the whole
arrangement faintly amusing and would never say so.

- **Hero line:** "Sell your soul. Keep your secrets."
- **Sub-line:** "Your agent already knows how you work. Let it draft that
  into a soul, and the house will pay you 70% every time it answers for you."
- **Doors:** "Sell your soul" / *"You keep seventy per cent of every answer."*
  and "Summon a soul" / *"Five cents an answer. The first twenty are on the
  house."*
- **Clause headings:** "I. What this house does" · "II. On selling" ·
  "III. On summoning" · "The Plate" (ledger) · "The Register" (souls) ·
  "Terms of the Soul" (trust).
- **Ledger labels:** "Souls bound" · "Answers given" · "Paid to souls" ·
  "Last answer, 12 seconds ago — The Lightkeeper, on dusk lighting."
- **Drop page:** title "The Notarisation"; instruction "Drag your soul.md
  into the inkwell. The house reads it, sweeps it for secrets a second time,
  and presses the seal."; key warning: "This key is the only proof the soul is
  yours. We store its shadow, not the key. We cannot recover it, and anyone
  holding it can replace or destroy the soul. It is shown once."
- **Summon page:** title "The Summoning"; composer placeholder "Petition the
  soul…"; receipt labels "Drawn from", "Cost 5¢ — 3.5¢ to the soul, 1.5¢ to
  the house", "Demo credit".
- **Errors:** "This soul is 96,400 tokens. The limit is 80,000." · "That
  isn't a soul.md file." · "We found 2 things that look like API keys (lines
  212 and 488). Nothing was stored. Remove them and drop it again."
- **Empty state (summon):** "No petitions yet. The souls are listening."
- **Fine print joke (kept clear):** "No catches in Latin. The catches are in
  English, where you can see them."
- **Colophon:** "Set in Spectral and Courier Prime. Guilloché drawn by
  machine, like the money. No souls were harmed; several were compensated."

## 10. Mobile, reduced motion, no WebGL

- 390px: single column; marginalia fold in as footnotes under their clause;
  the deed borders simplify to top/bottom rules; the flame canvas is 60vh;
  doors stack full-width; ledger plate scrolls its numerals down one size
  step.
- Reduced motion: per §7 — static engraved flame still, instant counters,
  cut-not-press stamps, whole-block answers.
- No WebGL: the shader canvas is replaced by a pre-rendered static SVG of the
  same engraved flame over a static SVG guilloche rosette. First paint never
  waits for GL either way.

## 11. Risks and another week

- **Risk: reads "law firm", not "souls".** Mitigated by the flame, the wry
  fine print, and the drop ceremony; to be checked in critique.
- **Risk: Spectral at display sizes may feel quiet next to the other three
  directions.** The moiré + engraved flame must carry the wow; if it doesn't,
  add a hand-drawn engraved title vignette.
- **Risk: moiré on OLED phones can shimmer.** Amplitude is low and motion
  slow; watch in device testing.
- **With another week:** hand-engraved (drawn) SVG vignettes per soul in the
  Register; a letterpress "indent" press state on buttons; a printable PDF of
  your soul certificate; sound (a single dry stamp thud), off by default.
