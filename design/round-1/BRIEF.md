# Design brief, round 1: diverge

Four designers. Four territories. One product.

Each designer builds the strongest possible version of ONE art direction, as a written direction and as a working prototype of three pages. The art director (lead) then critiques all four side by side against the rubric in section 9, and the founder picks. The winner becomes the design system; the others donate their best ideas.

Read this whole file, then `CONTENT.md` in this folder, before you design anything.

## 1. The product

Sell Your Soul (working name) is a marketplace of human expertise for AI agents.

- Web search reads websites. Soul search consults people.
- Experts "sell their soul": their own AI agent distils their real working knowledge into a `soul.md` file, strips secrets on their machine, and uploads it only after they say yes.
- Buyers' agents (Claude, ChatGPT, Kiro, Cursor and others) consult a soul over MCP or on the website and pay a few cents per answer. The expert earns 70% of every answer.
- The file itself is never downloadable. People buy answers, not documents.
- Tagline candidate: "Sell your soul. Keep your secrets."

Tone: a luxury house that happens to deal in souls, not a costume shop. Halloween with taste: dark, cinematic, literary, a little wicked, and completely serious about quality.

## 2. Who must understand it in 10 seconds

- Sellers ("souls"): people with real expertise who already use AI agents (arch-viz artists, 3D modellers, growth marketers, tax-savvy freelancers). Young, technical, design-literate. They should think: "I paste one prompt into my agent, approve what it writes, and get paid when it answers for me."
- Summoners: people and their agents who need specialist judgement that generic AI is weak at. They should think: "My agent can ask a real specialist for 5 cents."
- Hackathon judges: open the site with no account, understand it in 10 seconds, try both doors within minutes. Design is 20% of the score and the UI must compete with entries built only for looks.

The founder cares most about four things: the design effect, the motion graphics, ease of use, and ease of understanding. Beauty that confuses is a failure.

## 3. Pages to prototype (in priority order)

### 3.1 Landing: `index.html` (highest priority)

Must contain:

- **The soul**: an animated wisp or ember-like spirit, built with WebGL shaders or a particle system, that responds to the cursor and to scroll. It is the brand.
- A hero line, plus one plain sentence that says what the product does.
- **Two doors** of equal weight: "Sell your soul" (to the seller section and `drop.html`) and "Summon a soul" (to `summon.html`).
- **Seller section**: the "four clicks" story (copy the prompt, paste it into your agent, press Enter, approve). Show the prompt excerpt from `CONTENT.md` in a block with a working Copy button (mouse, keyboard and touch, with a clear copied state). Fallback line: drop your soul.md on the drop page.
- **Summoner section**: how agents use it (the MCP URL, "your first $1 is free: 20 questions", the four tool names) and "or ask in the browser".
- **The ledger**: live counts (souls bound, answers given, paid to souls) set like an old ledger or an engraved plate, not a SaaS stats bar. The numbers tick as demo events arrive.
- A glimpse of the souls on offer (data in `CONTENT.md`). Not three feature cards.
- **Trust**: answers, not files; secrets stripped on your machine before upload and checked again on ours; every soul starts unverified; demo souls are marked.
- A footer.

### 3.2 Drop: `drop.html`

- A **glass vessel**. You may reinterpret the vessel in your territory, but it must read as a vessel that receives the soul and seals.
- The user drags `soul.md` onto it. There is also a file-picker button (keyboard operable) and a "Use the sample soul" button for judges.
- The sequence: the file dissolves into the wisp, the wisp floats into the vessel, the scan stages show honestly (from `CONTENT.md`), the vessel seals, and the soul key appears with a download button and a plain warning (it is the only proof of ownership and is shown once).
- This is the hero shot of the demo video. Make it unforgettable and still clear.
- Error states: too long (over 80K tokens), not a markdown file, secrets found (name the class and line, never echo the secret).

### 3.3 Summon: `summon.html`

- Pick a soul from a list, or "let soul search choose".
- Ask a question. The answer **materialises** like a quiet séance, not like a chatbot stream. It must stay readable and fast: the first words are readable within about 700 ms of the (simulated) response arriving.
- Under the answer: the soul sections it drew on, the cost (5 cents), the split (3.5 cents to the soul, 1.5 cents to the house), the demo credit left, and a way to rate it.
- Every answer is labelled as coming from that soul.
- Composer: a real input. Enter sends, Shift+Enter adds a line. Works with keyboard and screen readers.

## 4. Signature moments (all four, in your territory's language)

1. **The soul**: the brand. Reacts to cursor and scroll. Degrades gracefully.
2. **The drop**: dissolve, vessel, seal, key.
3. **The summoning**: the answer materialises; readable and fast.
4. **The ledger**: engraved or ledger-like live counts.

Also: every page has one moment someone would screenshot.

## 5. Copy voice

Wry, literary, confident. Dark humour with restraint. Every line is still clear about what the product does. Write all copy yourself and review it as hard as the visuals.

- Pick British or American spelling and keep it.
- Plain verbs. Never: "unlock", "supercharge", "seamless", "revolutionise", "AI-powered", "elevate", "harness".
- A joke never costs clarity. If a line is clever but unclear, cut it.

## 6. Anti-average checklist (fail any item and redo it)

- No centred hero with a gradient blob and three feature cards below.
- No default Tailwind or shadcn look, no Inter-only typography, no purple-to-blue gradients.
- No cheap Halloween: dripping-blood fonts, cartoon pumpkins, bats, cobwebs, orange-and-purple palettes, "spooky" display fonts.
- No emojis as icons. No stock illustrations. No generic glassmorphism.
- Motion has meaning and rhythm; nothing bounces for no reason.
- Every page has one moment someone would screenshot.

The rule above all rules: **never average**. If a choice is what most AI-built sites would do, it is wrong by default. Defaults are not decisions.

Also avoid the "AI luxury template": black, gold, a thin serif and everything centred. Dark and elegant is the starting line, not the idea.

## 7. Technical rules for prototypes

- Static HTML, CSS and JavaScript. No build step. No frameworks, no CSS frameworks, no CDNs, no remote requests at runtime.
- WebGL: write your own shaders (WebGL2 preferred, WebGL1 allowed). One small vendored helper library is allowed only if it truly helps (open licence, at most 30 KB gzipped, licence file included). No three.js.
- Fonts: real typefaces under the SIL Open Font License, or another licence that allows self-hosting and redistribution in a public open-source repo. Download the woff2 files into `assets/fonts/` and list name, source URL and licence in `assets/fonts/LICENSES.md`.
  - Distinctive OFL sources: Velvetyne, Collletttivo, The League of Moveable Type, Google Fonts.
  - Google Fonts files are easy to fetch from Fontsource: `https://cdn.jsdelivr.net/fontsource/fonts/<id>@latest/latin-<weight>-normal.woff2` (for example `cormorant-garamond`, weight `400`). Check the family's licence before you use it.
  - No "spooky" display fonts. No Inter-only typography.
- No images you did not make. Make textures in code (shaders, SVG, canvas). No stock photos, no downloaded artwork.
- Everything must work from a static server rooted at your folder (relative paths only).
- `prefers-reduced-motion`: replace motion with still or near-still versions that keep the meaning.
- No WebGL: show an elegant static or CSS fallback.
- Pause rendering when the tab is hidden or the canvas is off-screen. Cap the canvas device pixel ratio at 2.
- Mobile first: 390x844 must feel designed, not shrunk. Desktop is 1440x900.
- Accessibility: WCAG AA text contrast (4.5:1 body text, 3:1 large text); everything keyboard reachable; visible focus styles; semantic HTML; the drop zone also works with a file picker; live regions for status changes on the drop and summon pages.
- Performance budget per page: HTML+CSS+JS at most 150 KB uncompressed (fonts excluded); fonts at most 300 KB in total; aim for 60 fps on a mid-range phone; first paint never waits for WebGL.
- Sound: off by default. Optional.
- **Demo mode** `?demo=1`: auto-play the page's signature sequence deterministically, starting within about 1 s of load, so the screenshot tool can film it.
  - Landing: the soul reacts as if a cursor sweeps across it; the ledger ticks.
  - Drop: the sample file is dropped automatically and the full sequence runs to the key.
  - Summon: the sample question is asked and the answer materialises.
- No backend. Use the data in `CONTENT.md` and simulate latency (800 to 1200 ms).

## 8. Deliverables (in your own folder only)

```
design/round-1/<slot>/
  DIRECTION.md        the written art direction (template below)
  SELF-CRITIQUE.md    your scored critique, written after looking at your screenshots
  index.html  drop.html  summon.html
  assets/             css, js, shaders, fonts (+ fonts/LICENSES.md)
  shots/              made by the screenshot tool (do not hand-edit)
```

`DIRECTION.md` template:

1. Name of the direction and its one-sentence idea.
2. Mood words (5 to 7).
3. References: at least 8, from at least 5 fields outside web design. For each: work, maker, year, and one line on the principle it teaches. Learn principles only; never copy a specific work, logo or character.
4. Typography: the pairing and each face's role, real typeface names, licences and sources; a type scale for mobile and desktop.
5. Palette: hex values with roles, and the contrast ratio of every text/background pair you use.
6. Texture and light.
7. Motion language: easing curves (cubic-bezier values), durations, choreography rules, and what never moves.
8. The four signature moments in this direction: how each works and why it means something.
9. Copy: hero line, sub-line, door labels, ledger labels, drop-page lines, summon-page lines, error and empty-state lines, and a short voice note.
10. Mobile layout notes; reduced-motion and no-WebGL behaviour.
11. Risks, and what you would do with another week.

## 9. Rubric the lead will use

Each item scores 1 to 10. The anti-average checklist is pass/fail on top.

1. 10-second clarity: a stranger can say what it is and what to do next.
2. Distinctiveness: unmistakably not average; recognisable with the logo removed.
3. The soul: beautiful, alive, on-brand, smooth.
4. Signature moments: drop, summoning, ledger.
5. Motion: meaning, rhythm, choreography, restraint.
6. Typography and layout craft.
7. Ease of use: doors, copy button, drop affordance, composer, keyboard.
8. Mobile.
9. Copy voice.
10. Accessibility and performance.

## 10. Process and final report

1. Research first (you have web search). Write `DIRECTION.md` sections 1 to 7 before UI code.
2. Build the landing page first, then drop, then summon. A polished landing and drop beat three rough pages.
3. Screenshot loop, at least twice: run the tool, open the PNGs in `shots/`, read `shots/report.json` (console errors, horizontal overflow, page weight, fonts, WebGL), then fix whatever looks average or broken.
4. Write `SELF-CRITIQUE.md`: rubric scores, an honest list of what still looks average, and the top 3 fixes you would make next.
5. Do not read or change other designers' folders. Do not run git commands that change anything. Do not install packages or change files outside your folder (the tool is already installed).
6. Final message: direction name and idea (2 lines); file list; your rubric scores; the 3 screenshots to look at first; what is still weak; anything you could not do and why.

### Screenshot tool

Run it from the repo root, `C:\Users\turch\workspace\sell-your-soul`:

```
node design/tools/shoot.mjs design/round-1/<slot>
```

Options: `--pages index,drop` (a subset), `--frames 10 --interval 450` (film strip), `--settle 2500` (wait before stills, ms), `--video` (webm recordings of `?demo=1`).

Output in `<slot>/shots/`:

- `<page>-desktop.png`, `<page>-phone.png`: first viewport after settling.
- `index-desktop-full.png`, `index-phone-full.png`: the whole landing page.
- `index-desktop-reduced.png`, `index-phone-reduced.png`: landing with reduced motion.
- `film-<page>.png`: contact sheet of the `?demo=1` sequence, frames in reading order.
- `report.json`: console errors, page errors, horizontal overflow, fonts loaded or failed, bytes by type, WebGL renderer.

The headless browser renders WebGL in software, so it is slower than a real GPU; judge smoothness from your code, not from the capture speed. If your file tool cannot display images, rely on `report.json` and the DOM, and say so in your report.

## 11. Founder feedback, 2026-11-13 (outranks sections 6 and 7 where they differ)

The founder saw Designer C's landing page (split layout, small-caps serif headline in a left column, a flat striped-teardrop flame over faint rings, two boxed door cards with stamp tags) and called it "really, really, really bad". Designers A and B were steered with this section while still running.

1. First-screen visual impact is the gate. A design-literate person must stop and stare in the first second: cinematic light, depth, atmosphere, real motion. A first screen that could be a static poster or a document fails, however clear it is.
2. The soul must look alive and luminous: volumetric, glowing, breathing, reacting. Not a flat icon, not a dot cloud, not line art.
3. Avoid flat vector icons as the hero, document layouts, small caps and wide letter-spacing everywhere, boxed cards, muddy palettes, textures too faint to see.
4. The hero is full-bleed and immersive; text lives inside the scene.
5. The founder wants to explore a character or mascot (for example an elegant ghost: luxury, not costume shop), made with an image-generation MCP (FLORA or Magnific). Designers do not draw cartoon ghosts.

Rule changes:

- three.js is allowed (vendored `three.module.min.js` plus addons such as EffectComposer and UnrealBloomPass, MIT licence file included).
- Post-processing is allowed: bloom, grain, depth of field, light chromatic aberration, with discipline.
- Budget: first paint at most 150 KB of HTML+CSS+JS and never waits for WebGL. WebGL code and assets may load after first paint, up to 1 MB uncompressed.
- Generated imagery from an image-generation MCP is allowed once the founder connects one.
