# Self-critique · B · The Darkroom

Written after four full screenshot passes (`shots/`) and a scripted interaction pass (errors, refusals, phone drop, soul search routing, extraction attempt, rating, copy, focus). `report.json`: no console errors, no page errors, no failed requests, no horizontal overflow at 1440 or 390, all fonts load. Page weight before fonts: index 87 KB, drop 77 KB, summon 72 KB (HTML+CSS+JS, budget 150 KB). Fonts 155 KB in total.

## Scores (1 to 10)

| # | Item | Score | Why |
|---|---|---|---|
| 1 | 10-second clarity | 8 | The title, one plain sentence and two labelled doors are all in the first screen on both sizes. The tagline line ("Web search reads websites…") is small on desktop. |
| 2 | Distinctiveness | 8 | Silver, black and one safelight red; type lit by the soul; film rebates, contact sheet and grease pencil. Recognisable without the logo. The lower plates are more conventional than the hero. |
| 3 | The soul | 8 | Volumetric ectoplasm with a white core, filaments, halation, breathing, cursor trail and scroll response, rising out of the word "soul.". Its smoke still reads a little grey and muddy in places; it could be brighter at the filament edges. |
| 4 | Signature moments | 7.5 | Drop 8 (glass, liquid baths, seal click, key printed under safelight). Ledger 7.5 (contact sheet and grease ring work; the tick is small). Summon 7 (the print develops well, but the page around it is ordinary). |
| 5 | Motion | 7 | Clear grammar (cut and develop), title on a 120 ms beat, nothing bounces. The lid seal and bath changes are a little mechanical; the drop's dissolve is quick enough that it can be missed. |
| 6 | Typography and layout | 7.5 | The hero is strong. The plates below fall back to a familiar section stack, and the four-clicks row is a boxed grid. |
| 7 | Ease of use | 8 | Real buttons, file picker, sample soul, refusal demos, Enter/Shift+Enter composer, copy states with live regions, visible focus. Drag-and-drop works anywhere on the page. |
| 8 | Mobile | 7 | Hero and doors fit the first screen and the soul sits beside "soul.". The summon rail strip and drop page are usable but long; the key slip is pushed down by the tank. |
| 9 | Copy voice | 8 | Dry, British, plain verbs, and darkroom words always next to plain ones. "Back to the dark." and "A thin soul helps nobody." earn their place; a few plate labels are filler. |
| 10 | Accessibility and performance | 7 | AA contrast on every pair (table in DIRECTION), semantic HTML, live regions, reduced-motion still frame, no-WebGL fallbacks. The volumetric shader is heavy per pixel and is not yet rendered at half resolution, so a mid-range phone may drop frames. |

Anti-average checklist: pass. No centred hero with gradient blob, no three feature cards, no Inter, no purple-blue, no Halloween props, no emoji icons, no stock art, no glassmorphism.

## What still looks average

- Below the hero, the page is a stack of plates with a heading, a lead and content. Well set, but a familiar shape. The four-clicks row is four boxes.
- The summon page is a standard two-pane chat layout with a souls rail. The print inside it is the only distinctive moment.
- The drop page's idle state shows an empty glass outline; it only becomes beautiful once a file is dropped.
- Uppercase mono labels are still on most panels, even after toning them down.
- On a stopped frame the plume can read as grey smoke rather than light.

## What changed after the founder's note

- Rebuilt the hero as a full-bleed scene: one huge line, "Sell your soul.", with the soul rising out of the word "soul." and the text living inside the light, not in a column beside it.
- Made the soul volumetric in my own shader: domain-warped fBm body and plume, filaments, white-hot core, breathing, cursor lag, scroll growth, light chromatic aberration, safelight haze, and dust motes in three depth layers with cursor parallax.
- Lit the title with the soul: each word's fill is a radial light that follows the soul every frame, so "soul." glows and "Sell" falls into shadow.
- Turned the doors strip into a translucent part of the scene instead of boxed cards; set navigation in Anybody and buttons in sentence case to cut the small-caps feel.
- Drop vessel: real glass in the shader (refraction strongest at the walls, liquid that bends more than air, Fresnel rim, speculars, meniscus, light scattering in the liquid colour of each bath).
- Added a mascot slot ("The Sitter", a spirit-photograph figure, to be generated later) and described where it lives.
- I did not use three.js. My own WebGL2 code is about 30 KB and already does refraction, bloom-like halation and grain, so the extra library would have added weight without adding anything.

## Top 3 fixes next

1. **Performance:** render the composite at half resolution with a temporal blend, and add a quality step-down driven by measured frame time, so the hero holds 60 fps on a mid-range phone.
2. **Below the hero:** turn the four clicks into a film strip that advances frame by frame as you scroll, and give the souls archive larger portraits with the Sitter double exposure. The rest of the page should carry the hero's atmosphere.
3. **Summon page:** make the tray the whole stage. Give it a larger enlarger with the soul overhead, prints that stack like a contact sheet as you ask more, and a soul rail styled as a film strip instead of a list of cards.
