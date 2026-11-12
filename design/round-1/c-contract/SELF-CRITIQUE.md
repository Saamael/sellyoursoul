# Self-critique — The Contract

Written after four screenshot-tool loops (stills, full pages, reduced motion, demo films,
desktop and phone), with `report.json` clean: no console or page errors, no failed
requests, no horizontal overflow on any page or viewport.

## Rubric scores (1–10)

1. **10-second clarity — 8.** The kicker names the category, the tagline pair lands the
   joke and the offer, the lead sentence says exactly what happens, and the two doors are
   equal and labelled with their clause. The "Deed / Notarisation / Summoning" nav names
   cost a half-second of decoding; the plain copy underneath pays it back.
2. **Distinctiveness — 9.** An engraved-line flame over living moiré guilloché, inside a
   hairline deed frame with corner ticks, set in small caps and a typewriter mono. Nothing
   here is a gradient blob, a glass card, or black-and-gold luxury template. Recognisable
   with the logo removed.
3. **The soul — 8.** It is genuinely engraved: brightness is line density, the core is
   oxblood cross-hatch, the hatch fans with the form, and the moiré rings shift with the
   cursor like tilting a banknote. The tip flicker could be more fluid; the silhouette
   edge still reads slightly "leaf" at some phases of the noise.
4. **Signature moments — 8.** The drop is the best thing here: dissolve → engrossed record
   → press → deed. The ledger's numbering wheels feel printed, not rendered. The
   summoning's ink-drying materialise is right but modest — it is typography doing its
   job, not a set piece.
5. **Motion — 8.** One vocabulary everywhere: presses, impressions, drying ink, numbering
   wheels. Dead-stop press easing, no springs, no idle bouncing. Weakness: the die's
   descent is 380 ms, so in stills and films the seal reads as "appearing" rather than
   being struck; the choreography is better live than in captures.
6. **Typography and layout craft — 8.** Spectral SC letterspaced carries the private-press
   voice; Courier Prime marks every claim of fact; marginalia, clause numbers, footnote
   daggers and a colophon hold the conceit together. The prompt block's fade-overlap with
   its own buttons is a small craft leak.
7. **Ease of use — 9.** Copy button with a clear copied state (mouse, keyboard, touch);
   drop works by drag, picker and one-click sample; radio list has roving tabindex and
   arrow keys; composer sends on Enter, newline on Shift+Enter; errors are specific and
   recoverable.
8. **Mobile — 8.** The flame leads on phone, nav wraps to two rows, doors stack, counters
   stack, citations fold under the answer. Nothing is shrunk; the deed frame survives.
9. **Copy voice — 9.** "No catches in Latin. The catches are in English, where you can see
   them." / "No souls were harmed; several were compensated." The clerk voice stays wry
   and every joke is attached to a fact. British spelling held throughout.
10. **Accessibility and performance — 8.** Verified contrast ratios (14.7:1 body, 4.0:1
    large oxblood, oxblood #9E2B3B never used as text), visible oxblood focus rings,
    aria-live on drop stages and summon answers, role=alert on errors, canvas has an
    img role and label, reduced-motion stills, no-WebGL SVG fallback, DPR capped at 2,
    rendering paused off-screen/hidden. Heaviest page is 62 KB of code; fonts 209 KB.

## What still looks average

- The seal die exists only during its 380 ms fall. In captures the seal reads as
  "appearing on the well". A resting die hovering above the well, then a two-beat
  hover-then-strike press, would make the ceremony legible in stills too.
- The answer on the summon page is a clean reading column but gives up the conceit:
  no clause numbers, no initial § mark. It could be any well-set blog answer.
- The plate and certificate guilloché tiles evenly; a real engraved plate has a border
  cartouche, corner rosettes and denomination numerals. Mine has pattern but no frame.
- The hero flame's silhouette wobble is modest; at some noise phases it reads as a leaf
  or a shard more than a flame.

## Top 3 fixes I would make next

1. Rest the die above the well; press in two beats (descend to hover, strike, lift) and
   keep a faint brass glint on the die so the press reads in a single still.
2. Clause-number the answer paragraphs (§1, §2 … in the margin, echoed by the citations)
   so an executed answer looks like an executed clause.
3. Engrave a proper border on the Plate and the Deed of Soul: corner rosettes, a top
   cartouche reading "The House", denomination-style corner numerals (5¢).

## What I could not do, and why

- Hand-drawn per-soul vignettes in the Register (a tiny engraving per handle). Time went
  to the shader and the drop choreography; the stamps carry the register instead.
- Sound. The rules require off-by-default; a dry stamp thud is a one-line addition later,
  so I left it out rather than ship a toggle nobody asked for.
- Real upload/scan. There is no backend by design; the drop page compensates by actually
  reading dropped files, counting real tokens, and running a real local secrets sweep
  (naming class and line, never echoing the secret) before the simulated stages.
