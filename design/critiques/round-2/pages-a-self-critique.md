# Pages, phase A: self-critique

Pages: `system.html`, `summon.html`, `key.html` in `design/round-2/landing/`.
Screenshots: `design/round-2/landing/shots/pages/` (`states/` for every state, `reduced/` for reduced motion, `pages-report.json` for the checks).

## The moment someone would screenshot

- **summon.html:** the house lights go down, the soul leans into a spotlight, and the answer card comes down from the fly loft on two threads while the words arrive. The first words show 142 ms after the drop (the check allows 300 ms).
- **key.html:** the FLORA door's leaf swings open on its left hinge and the seller's own ghost is standing in the warm doorway, eyes following the cursor.

## What still looks average or AI-made

1. **The stats on key.html are dashboard tiles.** "412 answers given, 4.9, $14.42" sit in three equal rounded boxes. That is the most generic thing on any page. A felt version would be the numbers stitched on tags hanging from the door frame, or a brass plaque on the door.
2. **The stage floor and the footlights are CSS.** They are small and sit under the ghost, so they do not break the "no SVG main prop" rule, but next to the FLORA ghost they look flat and vector-made. A FLORA render of a small felt stage with a wooden lip would fix it.
3. **The swung door leaf is thin.** At -78deg it reads as a dark plank. It is correct in 3D, but a render of the leaf seen nearly edge-on would look better than a squashed flat image.
4. **The search state is plain.** Three hanging tags and the house ghost work, but the tags are text on felt with no prop. They look like a well-styled list.
5. **The answer card is still a rounded panel.** The batten and threads make it theatre; without them it would be a normal card. That is deliberate (the brief wants a calm, readable panel once it settles), but it is the part closest to a generic chat app.
6. **system.html is long and even.** Every section has the same rhythm. It is a reference sheet, so this is acceptable, but nobody will enjoy scrolling it.

## What I fixed during the round

- **The door was an SVG/CSS keyplate.** The lead rejected it (main props are FLORA renders). It became three FLORA renders on one shared crop: closed, open frame, and the leaf. The leaf is nudged with one transform to sit in the opening.
- **The leaf vanished mid-swing.** Past 90deg its back face was hidden, so the door seemed to disappear. It now stops at -78deg and darkens as it turns.
- **The doorway ghost collapsed to 0 px.** A broad `.keydrop img` rule sized it like the door. The selector now targets only the door layers.
- **Answer-card chips used night colours** on a cream card. The card now carries `.on-cream`, and the surface overrides come last in `felt.css`.
- **The question slip was crossed by the batten** in the frozen summoning state, and the batten passed over the slip text in the live drop. The slip now sits above the card's layer, and the frozen state holds the card just above its resting place.
- **The answer card grew in jumps.** Unrevealed words are now `display:none`, so the card grows line by line as words arrive.
- **A closed-door hard cut on open.** The closed render now cross-fades out.
- **The meter was off the stage.** The credit footlights moved onto the stage lip, where the ghost performs.

## Checks (last run)

From `node design/round-2/landing/tools/pages-shoot.mjs --reduced --checks --system-parts` and `node design/tools/shoot.mjs design/round-2/landing --pages system,summon,key --out shots/pages --frames 6`:

- No console errors, no failed requests and no horizontal overflow on desktop or phone, in normal or reduced motion. All 4 fonts load.
- Tab order is in reading order on both pages. Every stop shows the amber ring (on the ask box, the ring is on its felt panel).
- Enter asks and Shift+Enter adds a line. The live region announces each answer, each search, each key result and each file-picker result.
- Credit goes $1.00 → $0.95 (19 questions) in integer micro-units. A soul-file request is refused at no charge.
- The key is never shown back: the paste field is empty after reading.
- Reduced motion: no swing, lean or lowering. The open door shows the open frame and the ghost, all content present.

## Copy check against `voice.md`

| String (where) | Rule it broke | Fix |
|---|---|---|
| "the soul file, its search index and its listing" (key.html delete dialog, deleted state, live region; system.html dialog) | Fixed words: never "listing" | "the soul file and its place in soul search" |
| "Keep the file somewhere safe, like a password manager." (key.html warning, system.html banner) | Fixed words: "password" is reserved; soul key is never called a password | "like an encrypted folder or a USB stick." |
| `aria-label="Dialog sample"` (system.html) | "sample" is reserved for demo-soul wording | "Dialog example" |
| "the first time a user gets the result" (Funnel Keeper answer) | Never write "user" | "the first time a customer gets the result" |
| "in a separate account" (Quiet Ledger answer) | Never write "account" | "in a separate savings pot" |
Kept on purpose: "Debugging and incident response" as Root Cause's trade, because the landing rail uses the same words and I may not edit the landing. "Incident response" is a trade name, not our word for an answer. The founder can decide whether both should change.

Also kept: "query" and "N+1" in a Root Cause answer about database queries, "licence" in a Kerning answer about font licences, and "sample rate" in a Low End answer. These are the experts' trade words, not our product words.

Checked with no hits: em dashes, emoji, "Submit", "Click here", "Learn more", "Get started", hype words, "sign in" and "log in". There are no exclamation marks in page copy. Buttons start with a verb: "Ask for 5¢", "Open the door", "Keep my soul", "Delete for good", "Close the door", "Use your own agent", "Ask again".
