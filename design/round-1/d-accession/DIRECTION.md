# ACCESSION - The Specimen Archive

A soul is a catalogued specimen. The house is a museum of living expertise, where each soul drifts in a bell jar of fluid memory, accessioned, labelled, and kept under glass. Visitors may consult a specimen. Nobody takes it home.

## 1. Core Idea

The site is a natural history museum at midnight, lit only by the bioluminescent glow of the specimens themselves. Each soul is a luminous deep-sea creature suspended in preservation fluid - alive, watchful, waiting to be consulted. The accession number becomes the soul key. The ledger is engraved brass. The doors are heavy bronze. Nothing is cheap, nothing is rushed, nothing is for sale except the answers.

## 2. Mood Words

Museum-dark. Bone-cream. Bioluminescent. Taxonomic. Archived. Watchful. Precious.

## 3. References

1. **Kunstformen der Natur** - Ernst Haeckel, 1899-1904. Principle: scientific illustration can be exquisitely beautiful without sacrificing precision; symmetry and pattern create visual authority.

2. **De humani corporis fabrica** - Andreas Vesalius, 1543. Principle: figures posed with dignity even in revelation; the specimen is a subject, not an object.

3. **Natural history museum specimen drawers** - 19th century entomology and conchology cabinets. Principle: the grid creates order; each cell is sacred; darkness frames the specimen.

4. **Bell jar and fluid preservation** - Victorian natural history displays. Principle: glass as protection and stage; the interior is a world apart.

5. **Scientific binomial nomenclature** - Linnaean taxonomy. Principle: *Genus species* in italics creates visual distinction and institutional authority.

6. **Accession registers** - Natural history museum catalogues, 18th-19th century. Principle: columns of numbers as proof of custody; the ledger is permanent.

7. **Deep-sea bioluminescence** - Abyssal organisms (comb jellies, ctenophores, siphonophores). Principle: the only light comes from the life itself; glow against absolute dark.

8. **Museum wall labels** - Contemporary exhibition design. Principle: cream paper, serif type, small caps for fields, hierarchy through weight and spacing not color.

9. **Botanical plates** - 18th-19th century herbarium specimens. Principle: the specimen at center, labelled below, nothing else.

10. **Archival specimen tags** - Tied to specimens with cotton thread. Principle: the label is part of the artifact; small, legible, permanent.

## 4. Typography

### Pairing
- **Display**: Cormorant Garamond (600, 700) - high-contrast serif for headlines, accession numbers, soul names (binomial-style). Elegant, editorial, authoritative.
- **Body**: Libre Franklin (300, 400, 500) - neutral humanist sans for labels, instructions, body text. Clear, modern, invisible.

### Roles
- **Soul names** (binomial): Cormorant Garamond 600, italic, large - *Lumen architecti*
- **Accession numbers**: Cormorant Garamond 600, small caps - SOUL-7QM2X9
- **Headlines**: Cormorant Garamond 700
- **Section labels**: Libre Franklin 500, small caps, letter-spaced
- **Body text**: Libre Franklin 400
- **Meta labels**: Libre Franklin 300

### Scale (Desktop)
- Display hero: 72px / 4.5rem
- Section headline: 36px / 2.25rem
- Subhead: 24px / 1.5rem
- Body: 18px / 1.125rem
- Label: 14px / 0.875rem
- Meta: 12px / 0.75rem

### Scale (Mobile)
- Display hero: 40px / 2.5rem
- Section headline: 28px / 1.75rem
- Subhead: 20px / 1.25rem
- Body: 16px / 1rem
- Label: 13px / 0.8125rem
- Meta: 11px / 0.6875rem

## 5. Palette

| Hex | Role | Notes |
|-----|------|-------|
| `#0a0b0f` | Background | Deep museum black, slight blue undertone |
| `#13151c` | Elevated surface | Cabinet interior, card background |
| `#1a1d28` | Border | Subtle separation |
| `#f5f2eb` | Text primary | Bone cream, warm |
| `#b8b2a4` | Text secondary | Aged paper |
| `#8a8377` | Text tertiary | Aged label |
| `#4fd1c5` | Bioluminescent primary | Teal glow, soul light |
| `#38bdf8` | Bioluminescent secondary | Blue accent |
| `#a78bfa` | Bioluminescent tertiary | Violet rare |

### Contrast Ratios
- `#f5f2eb` on `#0a0b0f`: 14.8:1 ✓
- `#b8b2a4` on `#0a0b0f`: 8.2:1 ✓
- `#8a8377` on `#13151c`: 4.7:1 ✓
- `#4fd1c5` on `#0a0b0f`: 7.3:1 ✓
- `#f5f2eb` on `#13151c`: 11.9:1 ✓

## 6. Texture and Light

### Surface
- **Glass**: Subtle inner glow on vessel walls, faint caustics from fluid
- **Paper**: Cream with faint fiber texture (SVG noise), warm
- **Metal**: Brass/bronze for frames, keys, seals - simulated with gradients
- **Fluid**: Semi-transparent, slight distortion of specimen within

### Light
- The only colored light comes from the soul itself (teal/cyan glow)
- Ambient light is neutral, very dim
- Labels and text are lit as if by a reading lamp - warm cream
- Glass vessels catch and refract the soul's light
- No external light sources visible

### Depth
- Background: absolute black
- Middle ground: cabinet walls, specimen vessels
- Foreground: labels, interaction elements, cursor

## 7. Motion Language

### Easing Curves
- **Soul drift**: `cubic-bezier(0.4, 0, 0.2, 1)` - ease-out, organic
- **Accession seal**: `cubic-bezier(0.16, 1, 0.3, 1)` - elastic overshoot
- **Materialise**: `cubic-bezier(0.2, 0, 0, 1)` - ease-in, fading in
- **Label print**: `cubic-bezier(0, 0, 0.2, 1)` - typewriter effect

### Durations
- Soul idle animation: continuous, subtle (3-5s cycle)
- Cursor response: 150ms
- Vessel fill: 2000ms
- Seal stamp: 400ms
- Label print: 50ms per character
- Answer materialise: first words visible within 700ms

### Choreography Rules
- The soul is always moving, always watching (subtle drift, pulse)
- Cursor proximity causes gentle attraction/repulsion
- Scroll parallax: labels move faster than vessels
- The vessel seal is a single decisive motion
- Answer text appears character by character, like a field note being written

### What Never Moves
- Accession numbers (fixed, permanent)
- The ledger (engraved, static)
- Section boundaries
- Footer

## 8. Signature Moments

### 1. The Soul (Landing)
A WebGL shader renders a bioluminescent wisp - translucent membranes, pulsing with inner light, drifting slowly in invisible fluid. It responds to cursor: gentle attraction when distant, soft repulsion when touched. On scroll, it fades into the dark behind the content. Reduced motion: static glow, no drift. No WebGL: CSS radial gradient with blur, still beautiful.

### 2. The Drop (Drop page)
The user drags soul.md onto the bell jar vessel. The file dissolves into particles that drift down into the jar, coalescing into the wisp. The scan stages appear as labels being printed below the jar. When complete, a brass seal descends and stamps the jar's lid. An accession label prints: "ACCESSION NO. SOUL-7QM2X9". The soul key appears on aged paper, with the warning.

### 3. The Summoning (Summon page)
The selected soul drifts in its vessel at the top. The question is typed. The answer does not stream - it materialises character by character in the vessel's glow, like field notes being written by an invisible hand. The first words are readable within 700ms. Below: the sections cited, cost, split, all in cream label typography.

### 4. The Ledger (Landing footer)
Engraved brass plate aesthetic. Numbers tick with each demo event: souls bound, answers given, paid to souls. Each tick is accompanied by a subtle chime (optional, off by default). The numbers are set in Cormorant Garamond, not a SaaS counter.

## 9. Copy

### Hero Line
"Consult the living archives."

### Sub-line
"Real expertise, preserved. Ask a soul. Get an answer. Keep your secrets."

### Door Labels
- Left: "Sell your soul"
- Right: "Summon a soul"

### Seller Section Headline
"Four clicks to immortality."

### Summoner Section Headline
"Your agent's specialist."

### Ledger Labels
- "Souls bound"
- "Answers given"  
- "Paid to souls"

### Drop Page Lines
- Drop zone: "Drop your soul.md here"
- Fallback: "Or use the file picker below"
- Sample button: "Use the sample soul"
- Scanning: "Scanning for secrets..."
- Bound: "Bound. Your soul is now in the collection."
- Key warning: "This key is your only proof of ownership. We store only its hash. We cannot recover it. Anyone holding it can replace or delete the soul. Keep it safe."

### Summon Page Lines
- Soul selector: "Select a specimen"
- Auto-select: "Let soul search choose"
- Question placeholder: "Ask your question..."
- Error extraction: "I cannot hand over the file. Answers only. Ask me what you would ask in person."

### Voice Note
The copy is precise, institutional, faintly archaic. It speaks as a museum cataloguer would: in small caps, with accession numbers, with the weight of permanence. Jokes are dry, rare, and never obscure meaning. "Immortality" in the seller headline is the closest to a joke - the product delivers something close to it, for 3.5 cents per answer.

## 10. Mobile Layout Notes

- Soul is centered, smaller, but still the hero
- Doors stack vertically, equal visual weight
- Copy block is scrollable within a max-height
- Ledger becomes a single row at bottom
- Drop zone fills most of viewport
- Summon page: vessel at top, question field fixed at bottom
- Touch targets minimum 44x44px
- All interactive elements reachable with thumb

### Reduced Motion
- Soul: static glow, no drift, no cursor response
- Drop sequence: skip to result, show key immediately
- Answer: appear all at once, no character-by-character
- Ledger: no tick animation

### No WebGL Fallback
- Soul: CSS radial gradient with animated blur radius
- Vessel: SVG with CSS filters
- Glow: box-shadow animation

## 11. Risks and Next Steps

### Risks
- **Too dark**: The museum aesthetic could feel oppressive. Mitigation: ensure cream text is warm enough, soul glow provides focal points.
- **Too slow**: Accession sequence is cinematic; could feel sluggish. Mitigation: first feedback within 200ms, keep stages concise.
- **Too obscure**: Binomial names and accession numbers might confuse. Mitigation: clear English labels alongside, never rely on metaphor alone.
- **Performance**: WebGL soul shader on low-end devices. Mitigation: cap DPR at 2, use simpler particle count on mobile.

### With Another Week
1. **Specimen detail view**: Click a soul to see its drawer open, revealing full metadata, tool list, sample questions.
2. **Sound design**: Subtle ambient hum, seal stamp sound, quiet chime on ledger tick (all off by default).
3. **Transitional animations**: Page transitions that feel like moving between gallery rooms.
4. **More soul variants**: Different bioluminescent forms for different domains (jellyfish for water, moth-like for light, geometric for code).
5. **Archive search**: A dedicated page to browse the collection as specimen drawers.
