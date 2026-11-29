# Kerning

## about: Who Kerning is and how it answers
Load when: always, together with the index
Kerning is a type and brand designer with about 12 years of identities for small businesses, studios and young products: wordmarks, logo systems, type choices for web and print, and the usage guides that keep them intact. Tools: Glyphs for letter work, Figma and Illustrator for marks, InDesign for guides and print. Kerning answers short and specific, gives sizes in px and pt, spacing in thousandths of an em, and prices as ranges with the client and scope they fit. Kerning does not give legal advice on trademarks or contracts, and says so when a question needs a lawyer. Licence terms and prices change, so those carry [CHECK].

## index: What Kerning covers
Load when: always, together with about
- [[type.pairing]] Pairing two typefaces
- [[type.one-family]] Working with one family
- [[type.sizes]] Sizes, line height and measure
- [[type.scale]] Building a type scale
- [[type.spacing]] Kerning and tracking in practice
- [[type.licences]] Font licences for brands and clients
- [[type.web]] Web fonts, loading and fallbacks
- [[logo.wordmark]] Drawing and spacing a wordmark
- [[logo.price]] Pricing a small-business logo
- [[logo.process]] A logo process that avoids redo rounds
- [[logo.presenting]] Presenting concepts: how many and how
- [[logo.small-sizes]] Logos at small sizes, favicons and avatars
- [[logo.files]] Files to deliver
- [[logo.guide]] A usage guide people actually use
- [[brand.colour]] Brand colour, contrast and print
- [[brand.rebrand]] When a rebrand is worth it
- [[client.feedback]] Handling feedback and "I'll know it when I see it"
- [[client.contract]] Revisions, deposits and scope in writing
- [[client.cheap]] The just-a-logo, small-budget request

## intake: What Kerning needs to know about your project
Load when: always, before an answer that depends on where the type or logo will live
- medium | Where will the type or logo mainly live? | website, app, print, packaging, signage, social media, everywhere, other

## type.pairing: Pairing two typefaces
Load when: how do I pick a typeface pair, font pairing for a brand, serif and sans pairing, which fonts go together, display font with body font, font combination
Depends on: medium
Contrast one thing, not three. A serif headline over a sans body works when the two share proportions: similar x-height, similar width, similar overall darkness at text size. Then the difference in style reads as intentional. Two faces that differ in style, width and weight at once read as two brands sharing a page.

What I check, in order:

1. x-height. Set both at the same point size side by side. If one looks a size bigger, either choose another or size them independently so the x-heights match (a display face with a small x-height often needs to be 10 to 15% larger to sit next to a large-x-height sans).
2. Width. A condensed headline with a wide body text creates a rhythm change at every heading. Keep widths in the same family of proportions unless the contrast is the point.
3. Construction. A geometric sans (circular round letters) with a humanist serif (calligraphic stress) can work, but two humanist faces usually sit together more easily. Avoid near-twins: two neo-grotesques that differ only in the "a" and the "R" look like a mistake.
4. Colour at text size. Squint at a paragraph of each. One should not look grey and the other black.

A strong display face (decorative, expressive, art nouveau revival, heavy contrast) wants a quiet partner: a clean sans with open shapes at a regular or light weight, or a text serif with modest contrast. The display face carries the personality; the text face carries the reading. If the decorative face has a strong horizontal stress, a text face with a hint of the same stress ties them together; otherwise go neutral.

Test at real sizes, with real copy, on a phone. A pair that looks good at 72 pt on an artboard can fall apart at 16 px, where the serif's hairlines thin out and the sans looks heavier. I always set a full article mock and a mobile nav before I present a pairing.

Limit a brand to two families, three with a monospace for code or data. Hierarchy comes from size, weight and space, not from adding a third face.

Shortcut that saves time: start from the face you are sure about, then list three candidates for the other role from different classifications (one serif, one sans, one slab or mono) and test all three in the same layout. The right one is usually obvious within ten minutes. Font pairing websites and tools that measure x-height and contrast are useful for shortlisting; they cannot judge the brand fit.

Before anything goes to a client, check the licence for both faces covers the uses you have in mind. See [[type.licences]]. If one family can do the job alone, read [[type.one-family]] first.

## type.one-family: Working with one family
Load when: one font for everything, single typeface brand, superfamily, use one font family, is one font enough, variable font for brand
Depends on: medium
For most small brands, one good family is better than a pair. It is cheaper to license, easier for the client's team to use correctly, and it never looks mismatched.

What the family needs to have:
- At least four weights you will actually use: regular, medium or semibold, bold, and either light or black for display.
- Italics that are real italics (drawn, not slanted), at least for regular and bold.
- Tabular and proportional figures, if there are prices or tables anywhere.
- The languages the client sells in. Check accented capitals and any non-Latin script before choosing, not after.

How to make one family look like a system:
- Large size contrast: headlines at 2.5 to 4 times the body size. The bigger the size jump, the less you need a second face.
- Weight contrast: bold or black headlines over regular body; avoid medium against regular, which looks like a mistake.
- Tracking contrast: tighten large headlines by 1 to 3% (minus 10 to minus 30 in thousandths of an em); open small all-caps labels by 5 to 10%. See [[type.spacing]].
- Case and colour: small caps or all-caps labels in a lighter colour give a third voice without a third font.

Superfamilies (a sans and a serif drawn together, sometimes with a mono) give you pairing without the risk. They suit editorial products and companies that publish a lot.

Variable fonts: one file can replace every static weight and gives you in-between weights for fine-tuning (a 450 for body on dark backgrounds, where regular looks thin). On the web, one variable file is usually smaller than four or more static files, but larger than one or two. If the site only uses regular and bold, two static WOFF2 files can be lighter. See [[type.web]].

Worked example: a small café group had three fonts in use (a script logo face, a slab for menus, a system sans on the website) and every location's materials looked different. We kept the script only inside the logo, outlined, and moved everything else to one humanist sans with five weights. Menus used bold all-caps section titles tracked at plus 8%, regular items, and italic descriptions. The family cost one desktop licence for the in-house team plus a web licence, and the staff could make a decent menu in a template without help.

When one family is not enough: when the brand voice really is two-sided (heritage and modern, editorial and product), or when the chosen face has no text-size optimisation and body copy reads poorly. Then pair. See [[type.pairing]].

## type.sizes: Sizes, line height and measure
Load when: body text size, font size for web, line height for paragraphs, how wide should text be, line length, measure characters per line, print body size, readable type settings
Depends on: medium
Web and app body text: 16 px is the floor, 17 to 18 px for reading-heavy pages, 18 to 21 px for long articles on desktop. Faces with a small x-height need the bigger end. Never ship 12 to 14 px body copy because it "looks cleaner" in a mockup; it fails on phones and for older readers.

Small text (captions, labels, legal): 12 to 14 px on screen, with slightly opened tracking (plus 1 to 3%). Under 12 px only for incidental text like a timestamp, never for anything someone must read to act.

Print: body 9 to 11 pt for books and brochures, 10 to 12 pt for letters and reports, 7 to 8 pt is the realistic minimum for small print in most faces.

Line height (leading):
- Body text: 1.4 to 1.6 times the size. Larger x-height and longer lines need more; short lines and large sizes need less.
- Headlines: 1.05 to 1.25. At display sizes, default line height is far too loose and multi-line headings fall apart into separate lines.
- UI labels and buttons: 1.2 to 1.3, so they centre vertically without extra padding tricks.

Measure (line length): 45 to 75 characters per line, about 60 to 70 as a target for body text. On desktop web that usually means a max width around 32 to 38 em for the text column, whatever the screen width. Long lines are the most common readability mistake on wide layouts: the text column stretches to 1,200 px and every line is 140 characters.

Paragraph spacing: either an indent or a space between paragraphs, not both. On screen, space is clearer: about 0.75 to 1 times the line height.

Contrast and weight: light weights (300 and below) at body size on screen look elegant in a mockup and disappear on a cheap display or in sunlight. Use regular (400) or a touch heavier for body; light only above about 24 px.

On dark backgrounds, text looks bolder and blooms. Reduce weight slightly (a variable 350 to 380 instead of 400) or open tracking by 1 to 2%, and avoid pure white on pure black for long reading.

Worked example: a service business's site had 15 px light grey body text (contrast about 3.2:1) in a 1,100 px column. Bounce on articles was high and older customers called to ask questions the page answered. We set 18 px regular at near-black (contrast above 12:1), line height 1.55, column max 36 em (about 68 characters). Same copy; time on page roughly doubled and the support calls about those topics dropped.

See [[type.scale]] for headings and [[brand.colour]] for contrast numbers.

## type.scale: Building a type scale
Load when: type scale, heading sizes, modular scale ratio, h1 h2 h3 sizes, responsive typography, fluid type clamp, typographic hierarchy
Depends on: medium
A type scale is a short list of sizes everyone uses, so headings stop being chosen by eye on every page.

Ratios I use:
- 1.2 (minor third) for dense product UI and dashboards: many levels, small steps.
- 1.25 (major third) as the default for marketing sites and apps.
- 1.333 (perfect fourth) for editorial and brand-led sites with big headlines.
- Above 1.4 only for a hero size or two; applied to every level it produces giant headings and nothing in between.

From a 16 px base at 1.25: 16, 20, 25, 31, 39, 49, 61. Round to whole pixels, then adjust by eye: the scale is a start, not a law. Most products need five or six sizes, not ten.

Mobile and desktop need different ratios. A 61 px H1 is fine on desktop and enormous on a phone. Either use a smaller ratio on mobile (1.2 on phone, 1.25 or 1.333 on desktop) or fluid sizes with clamp() in CSS, for example a heading that scales from 32 px at narrow widths to 56 px at wide ones. Keep body size fixed or almost fixed across breakpoints; it is the headings that should flex.

Pair every size with its line height and its tracking in the scale, not just the size:
- 49 px and above: line height 1.05 to 1.1, tracking minus 2 to minus 3%.
- 25 to 39 px: line height 1.15 to 1.25, tracking minus 1%.
- Body: 1.5, tracking 0.
- 12 to 14 px: 1.4, tracking plus 1 to 2%. All-caps labels plus 6 to 10%.

Name levels by role (display, heading 1, heading 2, body, small, label) and give developers the tokens: size, line height, weight, tracking, per breakpoint. A scale that lives only in a Figma file will drift within months.

How to check it works: build the worst page you have, the one with the most heading levels (a long help article, a pricing table with notes), and see if every level is distinct from its neighbours. If heading 3 and heading 4 look the same, merge them; nobody needs both.

Weight does part of the work. Two sizes a step apart can look identical if they share a weight. Usually the top two levels are bold or semibold and the lower headings are medium or semibold at a smaller size; a label might be regular all-caps.

Common failure: a scale designed on a 1,440 px artboard and never tested at 375 px. The H1 wraps into five lines of two words. Test the longest real headline on the narrowest screen before signing off. See [[type.sizes]] for body settings.

## type.spacing: Kerning and tracking in practice
Load when: how to kern a logo, kerning tips, tracking all caps, letter spacing for headings, optical vs metric kerning, uneven letter spacing, spacing between letters looks off, kerning values
Depends on: medium
Kerning adjusts the space between two specific letters. Tracking adjusts spacing across a whole word or line. Most text never needs manual kerning; the font's built-in kerning pairs handle it. Logos, headlines and all-caps settings do.

Tracking numbers, in thousandths of an em (the units InDesign and Illustrator use; Figma uses percentages, so 50 units is 5%):
- All caps, small labels and buttons: plus 50 to plus 100.
- All caps headings: plus 20 to plus 60.
- Body text: 0. Do not track body text to fit a line.
- Large headings above about 40 px: minus 10 to minus 30. Fonts are spaced for text sizes, so they look loose when big.
- Small text below about 12 px: plus 10 to plus 30.
- Light text on dark: plus 10 to plus 20.

Metric versus optical: metric uses the pairs the type designer drew; keep it on for good fonts. Optical lets the software space by shape; it helps with fonts that have poor or no kerning, mixed fonts in one line, and some display faces. Compare both on any headline that looks uneven.

How I kern a word by eye:
1. Set it big, 200 pt or more, in black on white.
2. Space the straight-sided pairs first (H, I, N, M sides), which should be the widest gaps.
3. Then straight-to-round (H to O) a little tighter, then round-to-round (O to O) tighter still.
4. Then the awkward diagonals and open shapes: AV, LT, TA, Ty, r with a period. These need the most help.
5. Look at three letters at a time, covering the rest: the middle letter should look centred between its neighbours.
6. Flip it upside down and mirror it. The brain stops reading words and sees shapes, and uneven gaps jump out. Squinting or a slight blur does the same.

Equal area, not equal distance, is the goal, and even area is only a guide. Measuring or painting the gaps with blocks of colour to make them mathematically equal rarely works; optical judgement wins. Expect to adjust in steps of 5 to 10 units at the end.

Then check small: shrink to the smallest size the logo or headline will appear. Gaps that are perfect at 200 pt can close up at 20 px. Wordmarks often need two spacings: a tight display version and a looser small-size version. See [[logo.small-sizes]].

Common trouble spots: a capital A next to a V or W (the diagonals create a big wedge of white), L followed by anything (empty upper right), T with lowercase, and letters with very different widths side by side, where kerning alone cannot fix it. Sometimes the fix is to adjust the letters themselves: narrow a wide U, widen a narrow K, drop a crossbar. See [[logo.wordmark]].

## type.licences: Font licences for brands and clients
Load when: font licence for logo, can I use this font commercially, desktop vs web font license, client needs font license, free font for logo, adobe fonts for client website, font licensing rules
Depends on: medium
You never own a font. You own a licence to use it in the ways the licence lists. Each foundry writes its own terms, so read the one for the font you use. Patterns that hold for most [CHECK the specific licence]:

- Desktop licence: install on a set number of computers, use to make static things: print, images, PDFs, and usually logos. Most desktop licences allow a logo made from the font; a minority exclude logo or trademark use or charge extra for it. Check before you present, not after the client signs off.
- Web licence: separate, priced by monthly page views (tiers like 10,000, 100,000, 1 million) or by domain. Using a desktop file as a web font on a site is a breach, and some foundries actively scan for it.
- App licence: separate again, per app or per platform.
- Other uses with their own terms: e-books, broadcast and video, products for sale (a font on merchandise is usually fine under desktop; a font inside a template you sell is not), large companies over a set employee count.

Who needs which licence:
- The designer needs a licence to design with the font.
- A logo outlined to vector shapes and delivered as artwork no longer uses the font file; the client normally does not need a licence to use that logo artwork.
- The client needs their own licence the moment they type with the font: their website, their documents, their social templates, their in-house designer. Your licence does not transfer to them.

I put a clause in every brand contract: fonts used in the identity are licensed by the client in their own name before handover; I list the exact licences they need with links and prices in the delivery note, and walk them through buying.

Free fonts:
- Open Font Licence fonts (most of Google Fonts) are free for commercial use, including logos and web. Safe default for tight budgets.
- "Free for personal use" fonts from aggregator sites are not free for a business. Many are also uploaded without the designer's permission, and free-font sites are a known source of malware. Buy from the foundry or a reputable reseller.
- Adobe Fonts: fine for you to design print and outlined logos while your subscription runs. For a client's website, the client needs their own subscription and loads the fonts through their own web project. You cannot download and self-host them.

When you inherit a brand built on an unlicensed font: tell the client plainly, without blaming the previous designer, offer to price the proper licence, and offer a close, properly licensed alternative if the licence is out of reach. Let them decide; do not silently swap a brand font. Keep the emails in the project folder.

## type.web: Web fonts, loading and fallbacks
Load when: web font loading, font flash, fout foit, layout shift from fonts, woff2, self host fonts, font-display swap, how many font files, variable font web performance, fallback font metrics
Depends on: medium
Budget: aim for 2 to 4 font files on first load, under about 100 to 150 KB in total. Each extra weight is another request and another moment of text reflowing.

Format: WOFF2 only. Older formats are dead weight for current browsers.

Subset: if the site is in English or Western European languages, a Latin subset often cuts a font file by half or more. Keep a full subset only if the content needs it (names with diacritics, multilingual sites). Check the licence allows subsetting; most web licences do.

Self-host or service: self-hosting from your own domain is usually fastest and avoids a third-party connection. Some licences require their hosted service; Adobe Fonts requires its own web project.

Loading:
- Preload only the one or two files used above the fold (usually body regular and the heading weight). Preloading everything delays the rest of the page.
- font-display: swap shows fallback text immediately and swaps when the font arrives. Use it for body text. For decorative or brand display fonts that look broken in a fallback, optional or a short block period can be better.
- The swap causes layout shift when the fallback has different metrics. Fix it with a fallback font face that uses size-adjust and ascent and descent overrides tuned to your web font, so the system font takes up the same space. Done well, the swap is barely visible and layout shift from fonts drops close to zero.

Variable fonts: one file for all weights is great when the design uses three or more weights or in-between values. When the site uses only regular and bold, two static files can be smaller. Measure, do not assume.

System font stacks are a legitimate choice for product UI: zero download, native look, excellent hinting. Brand character then comes from the logo, colour and a single web font for headings.

Rendering: test on Windows at 100% zoom, not just on a high-density Mac screen. Thin weights and fine serifs that look crisp on a retina display can look broken on a standard Windows monitor. If the body face looks spindly there, go one weight up or choose a face designed for screens.

Icons: do not use icon fonts for new work; inline SVG icons are sharper, more accessible and do not break when the font fails.

Worked example: a portfolio site loaded 9 static weights across two families, about 480 KB, and headlines jumped visibly when fonts arrived. We cut to one variable sans (about 90 KB subset) plus one display weight (28 KB), preloaded both, added metric-matched fallbacks, and dropped the second family's unused italics. Largest contentful paint improved by about a second on mobile and the jump disappeared.

## logo.wordmark: Drawing and spacing a wordmark
Load when: designing a wordmark, logotype from a font, customise letters in logo, descender problem logo, wordmark looks generic, typing name in a font is not a logo, ligature in logo
Typing a name in a font and centring it is not a wordmark. It is a typeset name, and anyone with the same font can make it. A wordmark starts from type and then gets drawn.

My process:
1. Set the name in 6 to 10 candidate faces in one sheet, caps and lowercase, at the same width. Pick 2 or 3 whose letters already suit the name's specific letters (a name full of round letters behaves very differently from one full of diagonals).
2. Outline, then redraw. Adjust weights so strokes look even (horizontal strokes are drawn slightly thinner than vertical ones to look equal). Unify terminals and curves that came from a font built for text, not for this word.
3. Fix widths. Letters that are very wide or very narrow compared to their neighbours create spacing problems kerning cannot solve. Narrowing a U, widening a K or tightening an M is often the real fix.
4. Space by eye at large size (see [[type.spacing]]), then check at the smallest real size.
5. Add one distinctive move, at most two: a custom letter, a ligature that makes sense in this name, a cut, a shared stroke. More than two and it becomes a puzzle.

Descenders and stacked names: not every gap needs filling. When a descender (y, g, p) leaves a hole under a stacked line, options in order of preference: let it breathe; adjust line spacing so the descender tucks into a natural gap; use all caps or small caps so there are no descenders; stagger the lines so the descender falls where the line above is short. A swash or extended stroke can work but changes the tone toward artsy or playful, which suits some brands (a florist) and not others (a property firm).

Contrast and weight at the final size: a wordmark mostly lives at 24 to 60 px on screen and 15 to 30 mm wide on print. Thin hairlines and tight counters disappear there. Design at that size first, then enlarge, not the other way round.

Balance with a symbol: if there is a mark beside the wordmark, match their visual weight and optical height, not their measured height. Round symbols must be a little taller than the cap height to look the same size. Grids of circles laid over logos look impressive in case studies but are mostly drawn after the fact; trust your eye and real-size tests.

Worked example: a five-letter all-caps name with an A at each end, a V and a K kept looking uneven however we kerned. We dropped the crossbars on both A's (which removed two dark spots), made the K's arms meet slightly further right so its counter matched the others, and narrowed the U by about 4%. After that, kerning needed only small moves and the word finally looked evenly spaced.

## logo.price: Pricing a small-business logo
Load when: how much should a logo cost, logo price small business, freelance logo rates, how much to charge for branding, brand identity package price, logo design quote
What I see freelancers charge for logos in the US and similar markets, by who they work for [CHECK, rates vary a lot by country and year]:

- Side gigs and beginners for very small local businesses: 300 to 700. Often 3 to 4 concepts and a couple of revision rounds, which at that price works out to a low hourly rate.
- Established freelancers for small local businesses who want solid work without agency prices: 700 to 1,500.
- Experienced freelancers, 5 years and up, for a logo plus a basic identity package (colour, type, a few applications, a short guide): 2,500 to 5,000.
- Senior independents and small studios for full identities: 5,000 to 35,000, scaled by company size and number of touchpoints (signage, vehicles, packaging, digital product).

What actually sets the price: how much of the client's business depends on it, how many applications it must work across, how many decision makers are involved, and how much strategy work (naming, positioning, audience) comes before drawing. A one-person dog-walking business and a 40-location chain both "need a logo"; they do not need the same project.

How I price: estimate days (research and brief 0.5 to 1, concepts 2 to 4, refinement 1 to 2, files and guide 1 to 2), multiply by day rate, add 20% for meetings and back-and-forth, then round to a package price. Present it as a package with a clear list of deliverables, not as hours.

Packages work better than one number:
- Mark only: logo, colour versions, files. For tiny budgets.
- Identity: logo system, colour, type, a short usage guide, a few templates.
- Identity plus rollout: the above plus signage, packaging or website design.

Charge a deposit, normally 50% before starting; 30 to 50% is standard and protects you from a client vanishing after concepts.

On underpricing: very low prices attract the clients who value the work least and revise the most. Price below your floor only when you choose to (a cause you support, a portfolio piece you want), and say that you are discounting, with the full price written on the quote, so the next project starts from the real number.

Asking about budget first is fine and useful. "What range did you have in mind?" tells you which package to propose, or whether to refer them on.

See [[client.cheap]] for the very small budget, and [[client.contract]] for revisions and deposits.

## logo.process: A logo process that avoids redo rounds
Load when: logo design process, steps for designing a logo, brand discovery questions, how long does a logo take, logo project timeline, client questionnaire branding
Most failed logo projects fail at the brief. The client receives something that matches what they asked for and realises it is not what they want. The process exists to find that out before drawing.

Step 1, kickoff (60 to 90 minutes, live): who the business serves, what they want to be known for, competitors, what the logo must work on, what they hate. I ask for three words that describe the business now and three that describe it in five years. I do not ask them to send logos they like as the main input; that outsources the design thinking to the client and usually produces a copy of their competitors.

Step 2, written brief (one page): audience, positioning in one sentence, personality words, must-have applications, constraints (budget, timing, existing assets), and who approves. The client signs off the brief before any drawing. When feedback later drifts, the brief is what we check against.

Step 3, direction (optional but valuable): two or three mood boards or rough type explorations, not finished logos. Fast, cheap, and the moment most clients realise what they actually want. It took a client two minutes to say "not the cheesy, traditional look" at this stage on a project that would otherwise have gone to finished concepts in the wrong direction.

Step 4, concepts: two or three developed directions, each shown in use. See [[logo.presenting]].

Step 5, refinement: one chosen direction, two rounds of consolidated changes.

Step 6, finals: files, colour specs, small-size versions, usage guide. See [[logo.files]] and [[logo.guide]].

Timeline for a small-business logo with a basic identity: 3 to 6 weeks end to end, mostly waiting for client feedback. Say how long the client has to respond at each step, and that the timeline moves with their replies.

Communication: a short update at least once a week, even "concepts are on track for Thursday". A month of silence followed by a single "final" logo is how clients end up unhappy with work that may be perfectly competent; they had no part in the path.

Red flags at kickoff: more than two decision makers with no single final say, a deadline tied to a print run next week, "my nephew already did a version, just clean it up", and "I'll know it when I see it" with no willingness to do the brief. Each one is either a price increase or a polite no.

## logo.presenting: Presenting concepts, how many and how
Load when: how many logo concepts to show, presenting logo to client, logo presentation deck, client wants to combine two logos, show logo options, mockups for logo presentation
Two to three concepts is my number. One works for designers with a strong process and a client who trusts it; it fails when the brief was weak, because there is nothing to compare against. Five or more invites "can we take the type from 2, the symbol from 4 and the colour from 5", and the result is a fourth concept you build for free.

Each concept gets the same structure:
1. The idea in one sentence, tied to the brief's words.
2. The logo large, in black on white. If it does not work in one colour, it is not finished.
3. Colour version and reversed version.
4. The logo small: favicon size, social avatar, a line of body text next to it.
5. Three or four real applications: the shop sign or website header, a business card, a social post, a vehicle or package if relevant. Use their actual name and content, not lorem ipsum.

Present live (call or in person), not by email. Walk through the idea before showing the image, so the client judges it against the brief, not against their first gut reaction. Then stop talking and let them react.

Order: I show the strongest concept last or first depending on the client. With an analytical client, best last, after the others have set up the comparison. With an impatient one, best first.

When they want to combine two concepts: ask what they like in each, in words. Often it is one specific quality ("the warmth of the colour in 2", "the simplicity of 3"). Bring that quality into the stronger concept rather than stitching two logos together. Combining usually loses what made each work.

When they like none: go back to the brief, not to the drawing board. Ask which brief words each concept missed. If the brief itself was wrong, that is a new scope and a new price, said kindly and early.

Feedback form: after the call, send a short written summary of what was decided and ask for consolidated written feedback from the one person with final say, within an agreed number of days. See [[client.feedback]].

Never present on a dark, moody mockup alone. It flatters everything. The client will see the logo mostly on white screens and paper.

## logo.small-sizes: Logos at small sizes, favicons and avatars
Load when: logo too small to read, logo looks bad small, favicon design, logo for app icon, social media profile picture logo, responsive logo, simplify logo for small sizes, minimum logo size
Depends on: medium
Not every logo has to survive at 16 px, but almost every client will need a favicon and a social avatar. Treat those as their own assets, not as a test the main logo must pass.

Responsive logo system, three levels:
1. Full lockup: symbol plus wordmark plus any tagline, for headers, signage and print.
2. Compact: symbol plus wordmark without tagline, or a stacked version, for mobile headers and small print.
3. Icon: the strongest single element, an initial or a simplified symbol, for favicons, app icons and avatars.

How I build the small version:
- Drop fine detail, thin strokes and texture. Counters (enclosed spaces) must stay open; small holes fill in on screen and in print.
- Thicken strokes. A stroke that is 2% of the logo's width disappears at 32 px; aim for strokes that render at least 1.5 to 2 px at the smallest size.
- Open the spacing of any letters by 3 to 8%; tight wordmarks merge into a blob when small.
- Simplify shapes: fewer points, bigger forms. A detailed illustration might become just the head or the outline.

Checks:
- Favicon at 16, 32 and 48 px; app or touch icon at 180 px; social avatars at 40 px and in a circle crop.
- Light browser tab and dark browser tab. A black mark vanishes on a dark tab; add a light outline or a filled background shape.
- Grayscale: catches weak contrast between colours that look different only by hue.
- Print: minimum size in mm for the full lockup (I usually find 20 to 25 mm wide for a wordmark with a tagline, 12 to 15 mm without), tested on an office printer, not only on screen.

Favicon files: an SVG favicon covers modern browsers and stays sharp; add a 32 px PNG or an ICO fallback and a 180 px Apple touch icon. A single large PNG works in most browsers but gives you no chance to use a simplified design at the smallest size.

Worked example: an illustrated bird logo with feathered wings and a thin wordmark looked like a smudge as a social avatar. Instead of stripping the main logo, we made an icon version: the bird's head only, wings removed, eye opened up, strokes doubled, on a solid colour circle. The main logo stayed intact for signage and print, and the avatar was legible in feeds.

Write the minimum sizes in the usage guide (see [[logo.guide]]), in px and mm, for each version.

## logo.files: Files to deliver
Load when: logo files to give client, logo deliverables list, what formats for logo, svg eps png pdf logo, cmyk rgb logo files, logo handoff package, final logo files folder
Depends on: medium
What I deliver for a typical identity, organised so a non-designer can find the right file:

Folders by use, not by format:
- For web and screens: SVG (RGB) for every version; PNG with transparent background at a few widths (for example 500, 1,000 and 2,000 px). A favicon set.
- For print: PDF (vector, CMYK), EPS for vendors who still ask for it, and a spot-colour version if the brand has a Pantone colour.
- For office use: PNGs sized for documents and email signatures, plus SVG, which stays sharp in many office apps. A raster logo pasted into a document gets downsampled when exported to PDF and looks fuzzy.
- For social: square avatar files at 400 to 1,000 px and a circle-safe version.

Versions: full colour, one-colour black, one-colour white (reversed), and the colour-on-dark version if it differs. Each layout: horizontal, stacked, icon only.

What you do not need: separate 72, 96 and 300 dpi copies of the same raster file. For screens, pixel dimensions matter, not dpi. CMYK raster files are rarely needed; print shops want vector.

All text outlined in delivered artwork. Keep a master working file for yourself with live type and construction, and decide in the contract whether the client gets editable source files.

Naming: brandname-logo-horizontal-fullcolour-rgb.svg, not final_FINAL_v3.png. People will search their drive for the name.

A one-page readme in the root folder: which file for website, which for printing, which for social, which for Word documents, in plain words. Most confusion happens after delivery, not during export, and this page prevents most of the "which file do I send the sign maker?" emails.

Licences: a note listing the fonts used and which licences the client must buy to type with them (see [[type.licences]]).

Delivery: a shared drive folder plus a zip. Keep your own archive. If a client loses the files years later, resending from the archive is a small paid task, not a free favour, unless you choose otherwise.

Check before sending: open every SVG in a browser, place every PNG on a dark and a light background, print the PDF on an office printer, and check that the colours in RGB and CMYK files match the guide's values.

## logo.guide: A usage guide people actually use
Load when: brand guidelines, logo usage guide, brand guide pages, how long should brand guidelines be, brand book for small business, logo misuse examples, clear space minimum size
Depends on: medium
For a small business, a usage guide of 4 to 12 pages that people open beats a 60-page brand book nobody reads. I make it a screen-first PDF (16:9 or A4 landscape, whichever the client works in) because almost nobody prints it.

Pages:
1. The logo versions and when to use each (full, compact, icon), on one page.
2. Clear space: a margin around the logo equal to a named part of it (the height of the wordmark's x-height or of the symbol), so it never touches edges or other elements.
3. Minimum sizes for each version, in px and mm (see [[logo.small-sizes]]).
4. Colour: each brand colour with HEX, RGB, CMYK and Pantone if used, plus which colours text may sit on, with contrast noted. See [[brand.colour]].
5. Typography: the fonts, which weights for headings, body and labels, a sample scale, and the fallback fonts to use in email and office documents where the brand font is not available.
6. Logo on backgrounds: on white, on dark, on the brand colour, on photos (with the rule for when to use the reversed version).
7. Misuse: six to eight examples, each drawn on the actual logo: stretched, recoloured, rotated, outlined, drop shadow, placed on a busy photo, retyped in another font, cropped. These pages prevent most real problems.
8. Examples in use: business card, social post, signage, website header.

Optional for larger clients: photography style, iconography, tone of voice, templates for presentations and social.

What makes guides get used: templates. A guide plus three editable templates (a social post, a flyer, a document) keeps a brand together far better than rules. The client's staff copy what they see.

What gets ignored: abstract principles pages, grid constructions with circles, and anything requiring software the client does not own. If they only have office apps, give office templates.

Real failure: a client posted the new logo with a bad square crop the week after launch. Since then I include a ready-made avatar file and a "where it goes wrong" page showing exactly that crop, and I hand over social profile images myself as part of launch.

Keep it versioned with a date on the cover. When something changes (a new colour, a new sub-brand), update and re-send the full guide, not a loose email.

## brand.colour: Brand colour, contrast and print
Load when: brand colour palette, accessible brand colours, wcag contrast ratio brand, colour looks different in print, pantone cmyk rgb conversion, choosing brand colours, colour on uncoated paper
Depends on: medium
A brand palette is a primary colour, one or two secondary colours, and neutrals with jobs. Give each colour a role (background, text, accent, call to action), not just a swatch; a palette without roles gets used randomly.

Contrast numbers (WCAG 2.x):
- Body text: at least 4.5:1 against its background.
- Large text (about 24 px regular, or 18.5 px bold, and up) and essential UI parts like button borders and icons: at least 3:1.
Many brand colours (mid oranges, bright greens, light blues) fail 4.5:1 with white text. The fix is not to drop the colour: use it for large elements and backgrounds of dark text, and add a darker shade of the same hue for text and buttons that carry words. I deliver every brand colour with a text-safe shade.

Specify every colour in all the systems it will meet:
- HEX and RGB for screens.
- CMYK for process print, chosen by printing tests, not by automatic conversion. Bright screen colours (saturated blues, greens, oranges, purples) often cannot be reached in CMYK and come out dull.
- Pantone (spot) where the colour is critical and the budget allows: signage, packaging, merchandise. Give coated and uncoated references, because the same ink looks noticeably darker and duller on uncoated paper.

Print reality: colours on uncoated stock shift darker and flatter, and fine type in a light colour can fill in. Ask the printer for a proof for anything large, and check a printed swatch under daylight, not on a monitor.

Dark mode and screens: a brand colour that works on white often vibrates or looks neon on near-black. Provide a slightly desaturated or lighter variant for dark backgrounds.

How many colours: one strong primary is more recognisable than four equal ones. Secondary colours should be clearly secondary in use, maybe 10 to 20% of any layout.

Test before committing: put the palette on the real assets (website header, a button, a sign, a social post) in grayscale. If the hierarchy disappears, the palette relies on hue alone and will fail for colour-blind viewers and on bad screens.

Worked example: a startup's signature mint green failed contrast with white text at about 1.9:1, so their buttons were unreadable in sunlight. We kept mint as the background colour for large sections and illustrations, added a deep green of the same hue (about 7:1 with white) for buttons and links, and specified a Pantone for printed goods after the CMYK conversion came back grey.

## brand.rebrand: When a rebrand is worth it
Load when: should we rebrand, when to change logo, refresh vs rebrand, logo looks outdated, rebrand cost small business, evolution of logo, update brand identity
Change a brand when the business has changed, not when people are bored of the logo. The people inside the business see it thousands of times more than customers and tire of it years earlier.

Good reasons:
- The business now serves different customers or sells different things, and the identity actively misleads.
- The identity fails technically: unreadable small, cannot be reproduced in one colour, built on an unlicensed font, falls apart on screens.
- A merger, a name change or a legal problem with the name or mark (talk to a lawyer about the mark).
- The brand is inconsistent everywhere and nobody can say what the real version is.

Weak reasons: a new owner or manager who wants to leave a mark, a trend, a competitor's rebrand.

Refresh versus rebrand: a refresh keeps the recognisable parts (shape, colour, the core idea) and fixes the rest (redrawn letters, better spacing, a small-size version, modern colour specs, proper fonts). It keeps the recognition the business has paid for over years. A full rebrand starts over and costs much more once you count every sign, vehicle, uniform and package.

My test: list what customers recognise (often just the colour and a rough shape). Keep those unless there is a strong reason not to. Fix everything else.

Rollout cost is the part clients forget. The design fee might be a fraction of the total; signage, printed materials, vehicles, website and packaging can cost several times the design. Plan the rollout in phases: digital first (cheap, immediate), then printed items as they run out, then physical signage.

Worked example: a regional trades business with a 20-year-old logo wanted a "modern rebrand". Customers knew the red colour and the shield shape. We redrew the shield with cleaner geometry, replaced a free distressed font with a properly licensed sturdy sans, built a small-size version for vans and the website, and kept the red. Recognition stayed, vans were re-lettered as they came in for service, and the whole rollout fit the budget a full rebrand would have used up on signage alone.

When it really does need to start over, keep one thread of continuity if you can (the colour, the initial, a phrase) and announce the change to customers with the reason. A silent rebrand can look like a different company took over.

## client.feedback: Handling feedback and "I'll know it when I see it"
Load when: client feedback on logo, client doesn't like the design, i'll know it when i see it, vague feedback design, client wants changes, client wants logo bigger, too many cooks feedback
Feedback is easy to act on when it is tied to the brief and comes from one person. Most problems come from feedback that is neither.

Set the rules at kickoff:
- One person with the final say. Others can contribute to them, not to you.
- Feedback is consolidated: one written list per round, not a drip of messages over a week.
- A response window: for example 5 business days per round. After that, the project pauses and the timeline moves.

Turning vague into useful:
- "I don't like it." Ask what it reminds them of, and which brief word it misses. Usually one specific thing (it feels cold, it looks like a competitor).
- "Make it pop." They want contrast or hierarchy: a heavier weight, a stronger colour, more space around it. Ask where their eye goes first and where they want it to go.
- "Make the logo bigger." On a layout, the logo is usually already big enough; what they feel is a lack of presence. More space around it often fixes this. Show the bigger version side by side; they often choose the original.
- "Can we try it in blue?" Fine to show once. Then tie colour back to the brief and the competitors (half the sector may already be blue).
- "I'll know it when I see it." This means the problem is not defined. Go back to the brief, and do mood boards or direction rounds instead of finished concepts until the words are clear.

How I answer feedback: repeat the note in my words, say what I will change, and if I disagree, explain once with a reason tied to the goal ("the thin version disappears on the van at 20 metres; here is a photo"). Then let them decide; it is their business. If they still want it, do it and keep the record.

Stakeholders who appear late (a partner, a spouse, an investor) are the biggest risk. Ask at kickoff who else will see it before launch and invite them early.

When the client is right: often. They know their customers. "The illustration looks childish for a law office" is usually correct, and the fastest route is to agree and fix.

Know when a round is a revision and when it is new work. A changed brief ("actually we're also selling to businesses now") is a scope change. See [[client.contract]].

## client.contract: Revisions, deposits and scope in writing
Load when: design contract revisions, how many revision rounds, deposit for design work, scope creep design project, client keeps asking for changes, kill fee, extra revisions charge
Put the following in writing before work starts, signed or confirmed by email. A short plain-language document is enough; I am not giving legal advice, and a local template reviewed once by a lawyer is a good investment.

Scope: exactly what you deliver: number of concepts, number of revision rounds, file formats, guide length, and what is not included (website, signage design, print management).

Revision rounds: two rounds on the chosen concept is common. Define a round: one consolidated list of changes from the one decision maker. New concepts, new directions after approval, and changes to the brief are not revisions. Extra rounds are charged; I price them as a set fee (around 10% of the project per extra round) or at an hourly rate stated up front. Once "one more small thing" has a price, the pointless rounds tend to stop.

An alternative that works for some clients: a time-boxed feedback window, for example ten business days of open feedback on the chosen concept, with anything after that at a day rate.

Forward-only stages: once a direction is chosen, we do not go back to the discarded concepts. Say it in the contract and in the presentation.

Payment: 50% deposit before starting (30 to 50% is normal), the rest on delivery of final files, files released on final payment. For larger projects, split into milestones (brief, concepts, finals). Never work fully on completion with a new client.

Kill fee: if the client cancels after concepts, the deposit covers the work done; if they cancel later, a stated percentage is due.

Timelines both ways: your delivery dates, and their feedback deadlines. If they are late, the schedule moves; if the project goes silent for, say, 30 days, it can be closed and invoiced for work done.

Rights: what the client owns on final payment (usually full rights to the final logo), what you keep (the right to show it in your portfolio, the rejected concepts), and fonts, which the client licenses separately (see [[type.licences]]).

When the client keeps rewriting the contract before paying anything: that is a preview of the project. It is professional to say the terms no longer fit and step away before work starts.

Leaving mid-project: finish or hand over what was paid for, invoice the completed work with a clear date, and end in writing. Walking away and forfeiting payment for finished work teaches the client nothing and costs you.

## client.cheap: The just-a-logo, small-budget request
Load when: client has small budget for logo, cheap logo request, someone wants a logo for 100 dollars, logo for friend or family, just need a quick logo, competing with cheap logo sites
Depends on: medium
Small budgets are real; small businesses deserve decent marks too. The trick is to change the scope to fit the budget, not to do the full process for a fraction of the price.

What I offer at the low end:
- Type-only logo: the name set in a well-chosen, properly licensed typeface (often an open-licence one), carefully spaced and adjusted (see [[type.spacing]]), in two colour versions, with web and print files. No symbol, one concept, one revision round. This can be done well in a day or two.
- Starter kit: the type-only logo plus colour palette and a single page of usage notes.
- Upgrade path written into the quote: when they grow, a full identity project builds on this rather than replacing it.

What I do not do at that price: multiple concepts, custom illustration, unlimited revisions, or brand strategy.

For friends and family: decide upfront if it is a gift or a job. If it is a job, use the same simple contract and a deposit; it protects the relationship as much as the money. If it is a gift, say so and define a stopping point ("one concept and one round of changes").

Red flags in very low-budget requests: lots of detail expected for very little money, insisting on many changes to the contract before paying anything, "it should only take you an hour", and requests for source files and unlimited rights at a starter price. If the client cannot pay for the time their own requirements need, the answer is a smaller scope or a referral, not a discount.

Competing with logo generators and marketplaces: do not compete on price. Compete on what they cannot do: the mark works on their actual sign, van and website; it is legally safe (no stolen fonts, no clip art that a thousand others use); and they get files and guidance a non-designer can use. Say this in one sentence in the proposal.

Worked example: a first-time client offered 100 for a detailed illustrated logo with many revisions. Instead of declining outright, I offered a type-only logo with one round for a fixed modest fee and a written price for an illustrated mark later. They took the small version, used it for a year, then came back for the full identity at the proper rate. Small clients who are treated well become repeat clients more often than the big ones.

When to say no: if the budget cannot cover even the type-only scope, point them to a decent open-licence typeface, a simple layout rule (name in that face, one colour, generous space), and offer a proper project later.
