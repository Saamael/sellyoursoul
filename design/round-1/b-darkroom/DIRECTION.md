# B · The Darkroom

## 1. Name and idea

**The Darkroom: the latent image.**

Your expertise is a latent image: it is there, but nobody can see it yet. The house develops it, fixes it so it never fades, and sells prints made from it, while the negative never leaves the darkroom.

Everything in this direction follows from that sentence. Things appear by gaining density, the way a print comes up in the tray, instead of sliding in. The soul is light caught on a long exposure. The only colour is safelight red, and it means "this one" (an editor's grease pencil) or "the light is at its brightest edge" (halation).

## 2. Mood words

Latent. Exposed. Silver. Patient. Exact. Wicked (quietly). Developed.

## 3. References

Principles only. No work, logo or character is copied.

| # | Work | Maker | Year | Field | Principle it teaches |
|---|---|---|---|---|---|
| 1 | Spirit photographs (Mrs Lincoln and the "ghost" of the President, and others) | William H. Mumler | c. 1862 to 1875 | Photography history | The ghost is a second, thinner exposure beside a sharp sitter. The soul is always lower density than the text it sits next to and never covers it. |
| 2 | Ectoplasm "extras" of the Crewe Circle | William Hope | 1920s | Photography history | Ectoplasm is a cloud of light that wraps around a face. The wisp wraps around the type; it is never a solid object or a mascot. |
| 3 | *The Pencil of Nature* | William Henry Fox Talbot | 1844 to 1846 | Photobook, early process | The latent image is made visible by chemistry: an image appears by density, not by movement. Our base transition. |
| 4 | Title sequence for *Anatomy of a Murder* | Saul Bass | 1959 | Film title design | Rhythm comes from hard cuts on a beat, one shape per beat. The hero title cuts in word by word; it does not ease in. |
| 5 | Title sequence for *Se7en* | Kyle Cooper (R/GA) | 1995 | Film title design | A human hand marking machine-made type. Type may jitter only at the instant it appears, then it holds still and readable. |
| 6 | Picasso's light drawings, photographed for *LIFE* | Gjon Mili | 1949 | Photojournalism, light painting | A moving point plus an open shutter equals a drawing. Your cursor paints with the soul's light, and the long exposure keeps the trace. |
| 7 | *Theaters* | Hiroshi Sugimoto | 1976 onward | Fine-art photography | A whole film in one exposure becomes a white screen: accumulated time turns into light. The ledger accumulates the same way. |
| 8 | *The Americans* (Delpire / Grove Press) | Robert Frank | 1958 | Photobook sequencing | One image per spread, a small caption apart from it, and pauses as part of the rhythm. Sections are plates with numbered captions, not cards. |
| 9 | *Magnum Contact Sheets* (ed. Kristen Lubben) | Magnum Photos | 2011 | Photo editing practice | The editor's red grease pencil is the only colour on the sheet, and it means "this one". Our only accent colour has that one job. |
| 10 | KEYKODE edge numbers | Eastman Kodak | 1990 | Film stock engineering | Every frame has a printed address in the rebate. Every soul, answer and stat gets an edge code, so the system feels catalogued. |
| 11 | CineStill 800T (remjet removed) | CineStill | 2012 onward | Film stock | Halation: without the anti-halation layer, the brightest edges glow red. Red appears where light is strongest, so it is physics, not decoration. |
| 12 | *Space²* and the Providence series | Francesca Woodman | 1975 to 1978 | Fine-art photography | A long-exposure blur reads as presence, not error. The soul is a blur that is clearly someone. |
| 13 | *What Remains* (wet-plate collodion) | Sally Mann | 2003 | Fine-art photography | The process leaves its marks at the edges of the plate, never in the middle. Grain, leaks and codes live at the edges; the middle stays clean for reading. |
| 14 | The Criterion Collection spine numbers | The Criterion Collection | 1984 onward | Publishing, film editions | A strict numbered system lets each title carry its own image. Each soul gets a numbered frame and a unique light signature. |

Fields covered: photography history, film title design, photojournalism, fine-art photography, photobook publishing, photo editing, film-stock engineering, film publishing.

## 4. Typography

| Role | Typeface | Licence | Source |
|---|---|---|---|
| Display: titles, door labels, ledger numbers | **Anybody** (Etcetera Type Co.), variable width 50 to 150 and weight 100 to 900 | SIL OFL 1.1 | Google Fonts via Fontsource, `anybody:vf` latin `wdth` file |
| Voice and reading: sub-lines, body, answers | **Newsreader** (Production Type), 400, 400 italic, 600 | SIL OFL 1.1 | Google Fonts via Fontsource |
| Machine: edge codes, prompt, keys, labels, buttons | **IBM Plex Mono** (Mike Abbink, Bold Monday), 400, 500 | SIL OFL 1.1 | Google Fonts via Fontsource |

Why this pairing: a title sequence needs a tall, narrow, heavy display face that can cut in hard. Anybody's width axis lets type "pull focus" (it opens from 50 to its resting width in one beat), which is the only kinetic trick the type is allowed. Newsreader is a text face drawn for long reading on screens, so answers read like captions in a photobook rather than chat bubbles. Plex Mono is the edge print: frame numbers, codes, keys.

Rules: display is set tight (line-height 0.84, tracking −0.01em) at wdth 62, weight 820. Uppercase mono is kept for real edge print only (rebates, frame numbers, stage names), at 0.05em tracking; navigation is set in Anybody and buttons in sentence-case mono, so the page is not wall-to-wall small caps. Nothing is centred except numbers inside ledger frames.

On the landing hero the title is one line, set as large as the viewport allows (`min(16.6vw, 300px)`), and it is lit by the soul: each word carries a radial gradient whose centre follows the soul's head every frame, so the letters nearest the light are warm white and "Sell" falls into shadow.

Type scale (px, size / line-height):

| Token | Mobile 390 | Desktop 1440 |
|---|---|---|
| `display-xl` hero | 92 / 0.84 | 176 / 0.84 |
| `display-l` plate titles | 56 / 0.88 | 104 / 0.86 |
| `display-m` ledger numbers, door labels | 44 / 0.9 | 72 / 0.9 |
| `lead` serif italic | 23 / 1.25 | 32 / 1.2 |
| `body` serif | 17 / 1.55 | 19 / 1.55 |
| `small` serif | 15 / 1.5 | 16 / 1.5 |
| `mono` labels and edge codes | 11.5 / 1.4 | 12.5 / 1.4 |
| `mono-body` prompt, keys | 13 / 1.6 | 14.5 / 1.6 |

## 5. Palette

| Token | Hex | Role |
|---|---|---|
| `--black` developer black | `#0b0b0a` | page ground |
| `--tank` | `#151513` | panels, prompt block, composer |
| `--film` | `#121110` | film base inside contact sheets |
| `--rule` | `#2a2a27` | hairlines (not text) |
| `--silver` | `#e8e4da` | primary text on dark |
| `--silver-2` | `#aaa69c` | secondary text on dark |
| `--silver-3` | `#8a867d` | edge codes, captions on dark |
| `--red` safelight | `#ff3d2a` | the one accent on dark: halation, focus, selection, "live" |
| `--paper` | `#efeae0` | fixed print: answers, contact sheet, soul key |
| `--paper-safe` | `#f3d6cc` | paper under the safelight, before it is fixed |
| `--ink` | `#161513` | text on paper |
| `--ink-2` | `#55524b` | secondary text on paper |
| `--grease` | `#c42313` | grease-pencil red on paper |

Contrast ratios of every text/background pair used (WCAG 2.x):

| Text | Background | Ratio | Use |
|---|---|---|---|
| silver `#e8e4da` | black `#0b0b0a` | 15.51 | body, titles |
| silver-2 `#aaa69c` | black | 8.10 | secondary |
| silver-3 `#8a867d` | black | 5.43 | edge codes, captions |
| red `#ff3d2a` | black | 5.58 | labels, live marks |
| silver | tank `#151513` | 14.40 | prompt, composer |
| silver-2 | tank | 7.53 | prompt fade |
| silver-3 | tank | 5.04 | panel captions |
| red | tank | 5.18 | copied state |
| silver | film `#121110` | 14.86 | ledger numbers |
| silver-3 | film | 5.20 | edge print on film |
| black | red | 5.58 | primary button text on red |
| black | silver | 15.51 | button text on silver |
| ink `#161513` | paper `#efeae0` | 15.22 | answers, key |
| ink-2 `#55524b` | paper | 6.50 | answer metadata |
| grease `#c42313` | paper | 4.87 | grease marks with text |
| ink | paper-safe `#f3d6cc` | 13.30 | answer while developing |

## 6. Texture and light

- **One light source per screen.** The soul is the light. Everything else is lit by it or is paper.
- **Long exposure.** The soul is drawn into an accumulation buffer that decays slowly, so movement leaves light trails. Scroll lengthens the exposure.
- **Halation.** Bright cores bleed a red halo (wide blur of the brightest parts, tinted safelight red). This is the only place red glows.
- **Grain.** Real per-frame grain lives inside the soul's light and in the black of film frames, never over reading text. Peak amplitude 4% and weighted to mid-tones, like silver grain.
- **Edge marks.** Codes, frame numbers and the faint light leak live in the margins (Sally Mann rule). The reading column is always clean.
- **Paper.** Answers, the ledger contact sheet and the soul key are paper: warm white, flat, no texture, no shadow tricks beyond a 1 px edge.
- **Volume.** Around the soul's head the shader layers a domain-warped fBm plume: a dense body, a rising column that widens as it climbs, bright filaments where the noise folds, and a white-hot core. It breathes on a 5 s cycle, trails behind the cursor (the outer smoke lags the core), and grows taller as you scroll.
- **Safelight haze.** One soft red shaft falls from above, broken by slow noise. Dust motes drift in three depth layers (sharp and small far away, large and soft close up), shift against the cursor for parallax, and only show where light reaches them.
- **Real glass (drop page).** The same shader draws the tank: horizontal refraction that grows towards the walls, a liquid that bends the light more than air, a Fresnel rim, two vertical speculars, a bright meniscus line and light scattering inside the liquid. The SVG keeps only the lid, the reel and the graduations.
- **Chromatic aberration.** 0.3% radial split on the light only; never on type.
- **Grease pencil.** Hand-drawn red SVG strokes (a loose ring, a tick, an underline) that draw on in 380 ms. They mark selection: chosen soul, focused door, the stat that just changed, the verified soul.

## 7. Motion language

Two verbs only: **cut** and **develop**. Nothing slides in from off-screen, nothing bounces, nothing scales up from zero.

| Name | Curve | Duration | Use |
|---|---|---|---|
| `cut` | none (instant) on a 120 ms beat | 0 ms | hero words, stage changes, the seal click |
| `develop` | `cubic-bezier(0.2, 0, 0, 1)` | 480 ms | text and panels gain density: opacity 0 to 1, blur 6 px to 0, ink from paper colour to ink |
| `fix` | `cubic-bezier(0.4, 0, 0.2, 1)` | 420 ms | safelight tint clears to neutral paper after development |
| `agitate` | `cubic-bezier(0.45, 0, 0.55, 1)` | 900 ms loop | liquid in the tank, waiting states |
| `seal` | `cubic-bezier(0.7, 0, 0.2, 1)` | 640 ms | tank lid lowers and turns |
| `pencil` | `cubic-bezier(0.3, 0.6, 0.2, 1)` | 380 ms | grease-pencil stroke draws on |
| `pull` | `cubic-bezier(0.16, 1, 0.3, 1)` | 360 ms | display type opens its width axis from 50 to resting width |

Choreography rules:

1. A title sequence has a beat: 120 ms. Hero words cut in on beats 1, 2, 3; the italic line develops on beat 5; the sentence on beat 6; doors on beat 7. Everything readable by 1.0 s.
2. Develop the darks first: a panel's frame and labels develop before its body text, then red marks last.
3. Once text is readable it never moves again. No parallax on text.
4. The soul moves continuously; the interface moves in steps. Smooth light, stepped type.
5. One red mark at a time per view.

Never moves: body copy, prices, buttons once settled, the composer, the ledger number positions, the prompt text.

## 8. The four signature moments

**1. The soul (landing hero).** A full-bleed long exposure. The soul rises out of the word "soul." in the one-line title: a white-hot core, a body of ectoplasmic smoke with bright filaments, a plume climbing to the top of the frame, red halation at its edges, dust catching the light in a red safelight shaft. Light-painting pens orbit the core; the accumulation buffer keeps their trails, so moving the cursor literally draws with the soul (Gjon Mili). The type is lit by it in real time. Scroll opens the shutter longer: trails lengthen, the plume grows, the soul lifts. Why it means something: expertise is a latent image, and this is what it looks like the moment it is exposed.

**2. The drop (developing tank).** Drag `soul.md` anywhere on the page and the glass outline turns red. On release the paper card overexposes and burns into light; its particles gather into the soul, which is drawn into the open tank and wound onto the reel (the orbit flattens to the reel's ellipse). Six baths run with the real checks from the content kit, each tinting the liquid (develop, stop, fix, wash, file). The lid drops and turns, the seam flashes red once (the click), the light inside dims: light-tight. Then "Bound." is cut in overexposed and the soul key is printed on paper, under safelight tint that clears as it fixes. Refusals go "Back to the dark." with the class and line numbers, never the secret.

**3. The summoning (the tray).** You ask; your question is set in italic as a caption. A sheet of paper appears in the tray under safelight (pink), with a running exposure timer while the soul above agitates. When the answer arrives, the whole print gains density at once, darks first, readable at about 300 ms and fully sharp at 520 ms; then the tint clears to neutral paper (the fix). It is never a typing stream. Under the print: the sections it drew on, the cost and split, credit left, and a 1 to 5 rating where your choice is circled in grease pencil.

**4. The ledger (contact sheet).** A paper contact sheet holding a strip of black film with sprocket holes and edge codes. Three frames hold souls bound, answers given and paid to souls. When an answer lands, the number overexposes and settles, the edge code advances (37 ▸ 1907A), and the editor's red grease pencil circles the frame that changed. The same counts run live along the film rebate under the hero.

Screenshot moments: the hero with the soul rising from "soul."; the glass tank mid-bath with the light refracted in liquid; the print developing in the tray; the contact sheet with its red ring.

## 9. Copy

- Hero line: **Sell your soul.** / *Keep your secrets.*
- Sub-line: Experts sell their working knowledge as a soul. AI agents pay 5 cents to ask it a question, and the expert keeps 70%.
- Line: Web search reads websites. Soul search consults people.
- Doors: **Sell your soul**: "Paste one prompt into your agent. Approve what it writes. Get paid each time it answers." · **Summon a soul**: "Ask a working specialist, not a guess. 5¢ an answer, and your first $1 is free."
- Seller plate: "Four clicks. Then it answers for you." / "Your own agent does the writing, on your machine. Nothing leaves it until you say yes." / "Not enough yet? It tells you kindly, and stops. A thin soul helps nobody."
- Summoner plate: "Give your agent a specialist." / "Generic AI guesses at the specialist parts. A soul has already done the work, and charges 5 cents to say so."
- Ledger labels: Souls bound · Answers given · Paid to souls · "Every answer leaves a mark." · "Last answer 12 s ago, from The Lightkeeper, on dusk lighting."
- Trust: "The negative never leaves the darkroom." / "People buy prints, which here means answers. No page, button or API hands out the file." Vows: Answers, not files · Secrets stripped twice · Unverified until proven · Every print is signed.
- Drop: "Drop your soul in the tank." / "Drag soul.md onto the tank. We check it again for secrets, seal it, and hand you a key. The file never comes back out." / hint "Let go. It's light-tight in here." / "Bound." / "Keep this key somewhere safe. It is the only proof this soul is yours. We store only a hash of it, so we cannot recover it. Anyone holding it can replace or delete your soul."
- Errors: "Back to the dark." + "This soul is 96,400 tokens. The limit is 80,000." · "That isn't a soul.md file." · "We found 2 things that look like API keys (lines 212 and 488). Nothing was stored. Remove them and drop it again."
- Summon: "The tray is empty." / "Ask what you'd ask The Lightkeeper in person. The answer comes up like a print: on paper, signed, with the sections it drew on." / "Try to steal the file" → "I can't hand over the file. Answers only." / "Rate this print" → "Marked 4 of 5. The soul sees it." / out of credit: "Your demo credit is used up. Top-ups are coming soon."

Voice: British spelling. A photographer's vocabulary (print, exposure, tray, fix, negative) used only where the plain meaning survives; every darkroom word sits next to the plain one. Jokes are dry and short ("A thin soul helps nobody").

## 10. Mobile, reduced motion, no WebGL

- **Mobile (390).** The hero title breaks into two lines and the soul hovers beside "soul.", where the second line leaves room. Both doors fit in the first screen as stacked frames. The rebate ticker uses short labels. The archive becomes a horizontal snap strip of frames; the ledger frames stack. The drop page puts the buttons before the tank, scrolls the tank into view when a file arrives, and scrolls to the key when it is bound. The summon rail becomes a horizontal strip; the composer is sticky at the bottom with a 48 px target. The canvas DPR is capped at 1.5 on phones for the volumetric shader.
- **Reduced motion.** No title sequence (text is simply there). The soul is rendered once as a real long exposure (170 simulated frames), with the type lit by it, and never moves again. Develop transitions become instant; the drop runs its stages without tweens; the print appears fixed.
- **No WebGL.** The hero shows an SVG long-exposure trace with a blurred red halo; the tank keeps its SVG glass, liquid and safelight gradient; the summon enlarger shows a CSS glow. Everything else is HTML and CSS, so the site works the same.

## 11. Risks, and another week

Risks: the volumetric shader is the heaviest thing on the page (5-octave fBm twice per pixel inside the soul's envelope, plus 24 blur taps); a weak phone GPU may drop below 60 fps. The fix is to render the composite at half resolution and upscale, which I have not done yet. The lit title uses `background-clip: text`, which is well supported but needs the fallback colour I kept. Grain and haze are deliberately subtle, and some screens will hide them.

With another week:
1. **The mascot: "The Sitter".** A veiled figure in the manner of a Victorian spirit photograph, made of light, generated later with an image tool and then double-exposed by the shader behind the soul (a slot already exists in the hero: `.sitter-slot`, plus the soul key slip and the summon enlarger). The soul is the Sitter's "extra", the ectoplasm in the old photographs. Luxury portrait, not costume.
2. Half-resolution composite with a temporal blend for phones, and a quality switch from measured frame time.
3. A true seal sound (a soft bayonet click) behind a sound toggle.
4. Per-soul light signatures generated from the soul's actual sections, so every soul's portrait is its own.
