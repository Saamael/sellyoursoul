# Direction A: The Still Room

## 1. Name and idea

**The Still Room.** In a great house the still room was where cordials, waters and medicines were distilled; in a Dutch painting a "still life" is a few vessels on a table edge in window light. Both meanings apply.

**One-sentence idea:** a soul is an essence: years of work distilled into a few drops, bottled and sealed by the house, and sold by the measured dose, never by the bottle.

Every element of the site obeys one physical rule: **vapour rises, liquid falls, and anything new condenses out of haze into clarity.**

## 2. Mood words

Still. Amber. Exact. Distilled. Wry. Window-lit. Sealed.

## 3. References

Principles only; no work, logo or character is copied.

| # | Work | Maker | Year | Field | Principle it teaches |
|---|---|---|---|---|---|
| 1 | *Splendor Solis* (British Library, Harley MS 3469) | attributed to Salomon Trismosin | 1582 | illuminated manuscript | One flask, placed centre stage, can hold a whole transformation; each plate is one stage of it. Our vessel is the stage and the scan steps are its plates. |
| 2 | *Mutus Liber* | attributed to "Altus" (Isaac Baulot), La Rochelle | 1677 | emblem book | A process told almost without words, in a strict sequence of images. The drop sequence must read even with its captions hidden. |
| 3 | *Liber de arte distillandi de simplicibus* | Hieronymus Brunschwig, Strasbourg | 1500 | technical woodcut | Show the path the vapour takes, plainly. The diagram is the explanation, so our vapour path is the product explanation. |
| 4 | *Still Life with a Gilt Cup* (Rijksmuseum) | Willem Claesz. Heda | 1635 | painting | A tonal palette of greys and browns where only glass highlights and one warm accent carry colour. Our dark is pewter-umber, never pure black, and only amber and wax are saturated. |
| 5 | *Natura morta* bottle paintings | Giorgio Morandi | 1950s | painting | Restraint: a few plain vessels on a table edge. The table edge becomes a fixed horizon that runs through every page. |
| 6 | *Éditions de Parfums* | Frédéric Malle | 2000 | perfumery and retail | The perfumer's name goes on the bottle like an author on a book. Each soul's label names the soul first and the house second. |
| 7 | Le Labo labels | Le Labo (Fabrice Penot, Eddie Roschi) | 2006 | packaging | Labels are typed at the moment of compounding, with date and place. Batch number, date and soul ID are typed onto our label at the moment of sealing. |
| 8 | Fragrance Wheel | Michael Edwards | 1983 | taxonomy | Top, heart and base notes describe how a scent unfolds over time. A soul's sub-domains become its top, heart and base notes. |
| 9 | *Perfume: The Story of a Murderer* | Patrick Süskind | 1985 | literature | The unsettling idea that a person's essence can be distilled and bottled. It sets the faint wickedness of the copy, kept polite. |
| 10 | *Seascapes* | Hiroshi Sugimoto | 1980 onwards | photography | Haze and one horizon; clarity earned by patience. Answers settle out of haze; one horizon line per page. |
| 11 | English dispensing labels and shop rounds (Wellcome Collection holdings) | anonymous chemists | 19th century | pharmacy ephemera | A strict reading order: name, dose, directions, warning. Answer cards and the soul-key panel follow that order. |
| 12 | Chanel No. 5 flacon | Ernest Beaux and the house of Chanel | 1921 | industrial design | A laboratory bottle made precious by subtraction. Our flacon is plain chamfered glass with no ornament. |

## 4. Typography

| Face | Role | Licence and source |
|---|---|---|
| **Fraunces** (variable: opsz, wght, SOFT, WONK) | Display and body. At opsz 144 with SOFT 100 the terminals round off like a poured syrup, which gives the headlines viscosity without any "spooky" letterform. At text sizes (opsz 9–14) it is a sturdy, readable book face. Italic is used only for soul names, the way a perfumer's name is set on a flacon. | SIL OFL 1.1, Undercase Type. Fontsource mirror of Google Fonts. |
| **Courier Prime** (400, 700) | The label typewriter: batch numbers, prices, scan readings, the prompt, the MCP URL, the soul key, keyboard hints. Everything typed by the house at the moment of bottling. | SIL OFL 1.1, Quote-Unquote Apps. Fontsource mirror of Google Fonts. |

Rules: no third face. Display never goes below 28 px. Mono caps are tracked +0.12em; mono lowercase is never tracked. Numerals in the register use Fraunces lining tabular figures.

Type scale (fluid with `clamp()` between 390 px and 1440 px):

| Token | Mobile (390) | Desktop (1440) | Settings |
|---|---|---|---|
| `--t-hero` | 46 / 0.98 | 112 / 0.92 | Fraunces opsz 144, wght 330, SOFT 100 |
| `--t-h2` | 34 / 1.04 | 64 / 1.0 | opsz 144, wght 360, SOFT 100 |
| `--t-h3` | 22 / 1.2 | 28 / 1.18 | opsz 36, wght 450, SOFT 50 |
| `--t-body` | 17 / 1.6 | 19 / 1.58 | opsz 14, wght 380 |
| `--t-small` | 14.5 / 1.5 | 15.5 / 1.5 | opsz 9, wght 420 |
| `--t-mono` | 12.5 / 1.45 | 13.5 / 1.5 | Courier Prime 400; caps tracked 0.12em |
| `--t-figure` | 44 / 1 | 76 / 1 | Fraunces opsz 144, wght 300, tabular lining |

## 5. Palette

The page is a dark still room, not a black void. Paper labels are the only light surfaces. Amber is the soul; wax red is the seal and the only "stop" colour.

| Token | Hex | Role |
|---|---|---|
| `--room` | `#0d0b09` | page background (umber-black) |
| `--room-2` | `#17130f` | raised dark surfaces, cards on dark |
| `--rule` | `#2b241d` | hairlines, the table edge on dark |
| `--vapour` | `#a89c8a` | secondary text on dark |
| `--paper` | `#ebe2cf` | labels, primary text on dark |
| `--paper-2` | `#d9ccb2` | label shade, pressed buttons |
| `--ink` | `#1b1611` | text on paper |
| `--ink-2` | `#5a4d3e` | secondary text on paper |
| `--amber` | `#d9963f` | the soul, accents, focus ring on dark, links on dark |
| `--amber-hi` | `#f0c27a` | glass highlight, liquid surface |
| `--wax` | `#8e2219` | seals, errors, focus ring on paper |
| `--north` | `#9fb1b5` (shader only) | cool window light, never text |

Contrast of every text/background pair used (WCAG 2.x):

| Text on background | Ratio | Use |
|---|---|---|
| `--paper` on `--room` | 15.26 | body and display on dark |
| `--paper` on `--room-2` | 14.35 | text in dark cards |
| `--vapour` on `--room` | 7.29 | secondary text |
| `--vapour` on `--room-2` | 6.85 | secondary text in dark cards |
| `--amber` on `--room` | 7.84 | links, mono labels |
| `--amber` on `--room-2` | 7.38 | links in dark cards |
| `--amber-hi` on `--room` | 11.88 | register figures |
| `--ink` on `--paper` | 13.95 | text on labels |
| `--ink-2` on `--paper` | 6.36 | secondary text on labels |
| `--ink` on `--paper-2` | 11.31 | pressed label buttons |
| `--ink-2` on `--paper-2` | 5.16 | secondary on pressed buttons |
| `--wax` on `--paper` | 6.82 | errors and stamps on labels |
| `--paper` on `--wax` | 6.82 | text on the wax seal button |
| `--ink` on `--amber` | 7.17 | text on amber buttons |

## 6. Texture and light

- **One window, upper left.** Every page has a single cool light source from the upper left, as in a Dutch breakfast piece. Glass gets one long specular streak on its left shoulder and a thin rim light on the right. Shadows fall down and to the right.
- **The table edge.** A horizontal hairline with a faint reflection below it runs across each hero. Vessels stand on it. It never moves.
- **Glass, not glassmorphism.** Glass is drawn as objects (SVG paths with gradients, specular strokes and refraction offsets), never as frosted UI panels.
- **Paper labels are flat.** No parchment, no stains, no torn edges. A label is a clean cream rectangle with a hairline inner rule, like a letterpress label. Their only texture is a 2 % grain made in an SVG `feTurbulence` filter.
- **Vapour** is the only soft thing on the page, rendered in a fragment shader: domain-warped noise lit from the window side, amber in the core and smoke-grey at the edges.
- **Condensation**: on the drop page, beads gather on the glass during the secrets sweep; each is a tiny SVG circle with a highlight and a shadow.
- **Wax**: an oxblood seal with a pressed sigil generated from the soul key, so the seal impression and the key are the same object.

## 7. Motion language

The physical rule: **vapour rises, liquid falls, new things condense.** Nothing slides in from the side, and nothing bounces.

| Name | Curve | Duration | Used for |
|---|---|---|---|
| `condense` | `cubic-bezier(0.22, 0.61, 0.36, 1)` | 520–800 ms | anything arriving: blur 8 px → 0, opacity 0 → 1, 6 px above → resting place |
| `evaporate` | `cubic-bezier(0.55, 0, 1, 0.45)` | 320–420 ms | anything leaving: drifts up 8 px, blurs, fades |
| `pour` | `cubic-bezier(0.65, 0, 0.35, 1)` | 900–1600 ms | liquid levels, the register's measure, progress |
| `seat` | `cubic-bezier(0.5, 0, 0.75, 0)` then `cubic-bezier(0.2, 0.8, 0.2, 1)` | 380 ms fall, 160 ms settle of 1.5 px | the stopper seating; heavy, no rebound |
| `press` | `cubic-bezier(0.7, 0, 0.3, 1)` | 420 ms down, 220 ms hold, 360 ms lift | the wax seal |
| `touch` | `cubic-bezier(0.3, 0, 0.2, 1)` | 160 ms | hover, focus, pressed states |
| ambient | sine | 7–13 s cycles | vapour drift, liquid sway |

Choreography rules:

1. Gravity sets the order: within a group, items condense top to bottom, 60–90 ms apart.
2. One protagonist per moment. While the vessel fills, the rest of the page holds still.
3. Motion explains state. Every animation marks something the user should know (received, checked, sealed, answered, paid).
4. Speed for reading: text is legible within 300 ms of arriving; the blur only lives in the first 40 % of `condense`.
5. Ambient motion is slow (over 7 s per cycle) and lives only in vapour and liquid.

What never moves: body text after it has settled, prices and money, the navigation, the table edge, button positions, and the soul key once shown.
