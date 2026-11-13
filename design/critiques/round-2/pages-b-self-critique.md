# Pages, phase B: self-critique

Pages: `drop.html`, `connect.html`, `authorize.html` and `404.html` in `design/round-2/landing/`, plus the five phase A fixes on `key.html` and `summon.html`.
Screenshots: `design/round-2/landing/shots/pages/` (`states/`, `reduced/`, `pages-report.json`). The drop film is in `drop-film/` (16 frames, 700 ms apart). The curated picks are in `best/b*`.

## The gate

- 240 state shots (every state of every page, desktop 1440×900 and phone 390×844, with and without reduced motion): all `ok`, 4 fonts loaded, no console errors, no failed requests, no horizontal overflow.
- 41 behaviour checks pass, with 0 failures. They cover tab order and the focus ring, live-region announcements, the key check, the claim link, the test soul from drop to key, secrets reported by class and line only, no request carrying a key, connect masking and tabs, minting a free key, authorize naming the agent, the wrong key, Turn it away, and the 404 links.
- Landing re-shot after the felt changes (`shots/pages/landing-check/`): it renders as before. One real collision was found and fixed. The landing already uses `.standin` for missing soul art, so my Turnstile stand-in is now `.felt-standin`.

## The moment someone would screenshot

- **drop.html:** the house ghost rises off the paper into the open jar, closes its eyes, and the lid drops. The sealed render fades in under it, and the felt key swings in on a thread.
- **connect.html:** the founder's felt snow globe, with the ghost in the clouds, beside the address and the key.

## What still looks average or AI-made

1. **The paper `soul.md` beside the jar is an SVG scroll.** It is small, so it does not break the main-prop rule, but it is flat next to the felt jar. FLORA prompt: "a single folded sheet of cream felt paper with 4 stitched lines of text and a dog-eared corner, same style as the house ghost, plain background."
2. **The stage floor and the footlights on summon.html are still CSS** (phase A item 2). FLORA prompt: "a small round felt theatre stage with a wooden lip and 5 brass footlights, seen from slightly above, same style as the house ghost, plain background."
3. **The seal lasts about 1.5 s,** so the 700 ms film catches it in only 2 frames (09 and 10). The motion is smooth live. For the video, capture it at 30 fps or swap in a stop-motion clip through the `data-frames` hook.
4. **The test soul is short.** It is 7.6 KB, about 2,100 tokens, just over the 2,000 minimum. So the scan reads "2,105 tokens of 80,000" where the brief's example reads 21,400. It is honest, but a fuller test soul would make the scan look less marginal.
5. **connect.html's cream half is a docs page.** Tabs and code blocks are correct and readable, but nothing there is felt except the stitching.
6. **The Turnstile stand-in is a dashed box.** It is labelled as a stand-in on purpose. It goes when the real widget arrives.
7. **The answer card is still a rounded panel** (phase A item 5). This is unchanged and deliberate.

## Phase A fixes

1. **key.html stats** are now a garland of felt tags strung across the door frame. They swing on `Felt.swing` and stay still under reduced motion.
2. **The door leaf** has 5 darkened copies stacked in depth behind it (`.kd-slab`), so it shows an edge. It swings less (-66deg) and is shaded.
3. **Soul search** lowers the 3 souls' own felt ghosts with code eyes on hooks. The match percentage is in the label for screen readers only.
4. **One key check** (`Felt.keys`): the 01 §3.2 format, with a checksum. It strips spaces and hyphens and ignores case before checking. Every page uses it.
5. **FLORA art needed:** items 1 and 2 above.

## Fixed during the round

- The sealed render dimmed during the cross-fade. The body now stays under it.
- Going back to idle left the lid and soul mid-pose. The state now resets.
- Secret copy said "lines" for one line. It now handles singular and plural.
- The frozen sealing state hid the lid. The lid now holds above the mouth.
- connect.html's ball size is set to the remade snow globe (640×800).

## Copy check (voice.md)

- Headlines: "Bottle up *your soul*.", "Your soul is *in the jar*.", "Let your agent do *the summoning*.", "Let your agent *through the door*?", "This page has *crossed over*." Each has one joke, is short, and ends with a full stop or a question mark. "Reading *your soul*." and "Here is *your key*." are plain status headlines, which is acceptable mid-flow.
- Buttons: "Download your key", "Use the test soul", "Get a free key", "Let it in", "Turn it away", "Summon a soul", "Sell your soul", "Show", "Copy". Each starts with a verb, and none says Submit, Learn more or Get started.
- Failures and warnings have no jokes. Each says what happened, "Nothing was saved" (or "Nothing was charged"), and what to do next. None repeats a secret, and none blames the reader.
- A scripted scan of the four pages and their scripts found no "sign in", "log in", "account", "user", "profile", "token" (for a key), "coins", "platform", "trusted", "sample", em dash, emoji or "!" in visible copy. "Tokens" appears only as the size unit in "2,105 tokens of 80,000", as the brief asks.
- One open point: the brief says "Use the sample soul". voice.md bans "sample", so the button says "Use the test soul", matching "This is a test soul. It stays private."
