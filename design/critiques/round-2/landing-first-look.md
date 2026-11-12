# Round 2 landing ("The Felt Theatre", Opus 5.5): first look

Date: 2026-11-13. Reviewer: lead / art director. Impact gate first (stop and stare, 3-second clarity, Halloween at first glance, at most five things above the fold).

Run: 30 min 16 s, 58.2 Kiro credits, three screenshot loops. Art: felt ghost cast from FLORA (Nano Banana Pro), US$2.89 in FLORA credits so far.

## Technical

- No page errors, console errors, failed requests or horizontal overflow at 1440 and 390.
- HTML+CSS+JS 59 KB (budget 150 KB). Hero image 122 KB (WebP). Fonts 65 KB: Jolly Lodger (display) and Nunito (body), both SIL OFL.
- All images together 314 KB after load; below-the-fold images start loading 600 ms after the load event.
- Copy buttons and "Show the whole prompt" work. A section-by-section scroll review (`tools/review.mjs`) shows no errors at either size.

## Gate: pass

The first design where the founder's taste and the brief agree. The first screen holds the ghost, "Sell your soul. Keep your secrets.", one plain sentence and two buttons. It reads as Halloween at once and is clear in about 3 seconds.

## What works

- The felt ghost is the star. Code-drawn eyes on an eyeless render follow the cursor and blink; the ghost floats, tilts toward the cursor, and the lantern flickers.
- The theatre: a scalloped curtain pelmet, props on threads, stitched wavy seams between plum and cream blocks, felt-patch buttons.
- Puns that stay clear: "Four clicks to the other side." "Meet the souls. They don't bite." "Let your agent do the summoning." "Business is dead good." "No skeletons leave your closet." "Ready to haunt the internet?"
- The five soul ghosts hang like puppets from a rod with tilted name tags; on phone they become a swipe rail.
- The ledger as three gravestones that tick.

## Weak

1. **Style clash (biggest gap):** the moon, pumpkin, bat, stars, crystal ball, gravestones and key are flat SVG drawings beside a photoreal felt ghost. Fix: felt renders of the props from FLORA, same model and lighting as the ghosts.
2. **Phone hero:** the hanging star overlaps "soul." and the moon sits behind "secrets.".
3. **Honesty (fixed by the lead):** "Each one is a real person's know-how, bottled." sat above four demo souls. Now: "Ask any of them for 5¢. The ones tagged “demo soul” are understudies, standing in for real experts."
4. **Near-violet:** the lavender crystal ball and lilac gravestones are the only violet-ish colours on the page. Keep re-rendered props warm or plum.
5. **Dead links:** "Summon a soul", the soul cards and the drop link point to pages not built yet.
6. **Small type:** the prompt text is 14 px on phone.
7. **"Verified" on The Lightkeeper** is only true once the founder's real soul is uploaded.

## Scores (1 to 10)

| Item | Score |
|---|---|
| 3-second clarity | 8 |
| Halloween at first glance | 9 |
| Mascot and motion | 8 |
| Ease of use | 8 |
| Mobile | 7 |
| Copy | 8 |
| Performance | 8 |

## Next

1. Felt props from FLORA (pending the founder's yes), then swap them in.
2. Phone hero fixes and phone prompt size.
3. Drop page in the same world (the hero shot of the demo video), then the summon page.
