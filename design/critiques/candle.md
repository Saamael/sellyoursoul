# The summoning candle: self-critique (task 1.22)

Date: 2026-11-14. Component: `design/round-2/landing/assets/js/candle.js` and `assets/css/candle.css`. State matrix: `design/round-2/landing/system.html`, sections "The summoning candle" and "Candle: top bar, free keys, a live run".

This check was run by a second builder on the component as found in the working tree. One defect was fixed (item 1 under "Fixed in this pass").

## The gate

Checked with Playwright on `system.html` at 1440x900 and 390x844 (2x), plus one pass with reduced motion.

- States seen at both sizes: full, half, stub with 3 answers, stub with no credit, a starter tag just claimed, low credit with top-ups on, the top bar (3 levels), the starter count (412, 37 and 1), pool empty (3 variants) and the live run.
- No console errors, no failed requests and no sideways scroll at either size.
- The level comes from the data. The live run went full, half (11 answers), stub (3 answers), empty and back to full. Each step set `data-level` from the fake reply, never from the amount.
- The live region read: "11 answers left on this API key.", "3 answers left on this API key.", "This API key has no credit left. Nothing was charged." and "Credit added. Your candle is full again."
- The three renders load at 560x642, so the swap does not move the layout.
- The edition tag hangs from the bottom of the handle ring on full, half and stub. Checked by eye on each. The anchor is recorded in `design/round-2/mascot/ANIMATION-LOG.md`.
- Top-bar button: 104x44 px, so the 44 px target holds. It takes focus from the keyboard, shows the 3 px amber ring, and Enter fires `candle:open`. Its label reads "Your candle, your API key: $0.85 left, 17 answers. Open your candle."
- Reduced motion: the flame has no transform and stays still.
- No key-shaped text anywhere in the two sections.

Contrast (WCAG ratio, text on its ground):

| Text | Ratio |
|---|---|
| Amber amount and low-credit line on night panel | 6.87 |
| Lilac labels ("Free credit") on night panel | 7.90 |
| Berry low-credit line on cream | 10.56 |
| Muted labels on cream | 7.08 |
| Tag text, ink on cream | 14.19 |
| Top-bar amount, cream on dark pill | 15.43 |
| "Add $5", ink on coral | 5.17 |

All pass 4.5 to 1.

## Copy against `voice.md`

- Headline "Keep your candle *lit*." is 4 words with one pun. The line under it says "API key" once, as the rule asks.
- Money lines carry no jokes: "3 answers left on this API key.", "This API key has no credit left. Nothing was charged."
- Buttons start with a verb or name the amount: "Add $5", "Add $10", "Add $20", "Use a wallet".
- None of the banned words appear, and there is no emoji or exclamation mark.
- Numbers are digits, and the starter count uses a thousands comma (`en-GB`).

## Fixed in this pass

1. **The pool-empty state promised a wallet that is not live.** Before milestone 4 it said "Your agent can pay from its own wallet." and showed a coral "Use a wallet" button. The x402 rail is task 3.4, and `/x402/mcp` answers 503 today. `BUYER-KEY.md` says a path that is not live gets plain words and no button. The component now takes `wallets: true` beside `topups: true`. With neither, the body reads "The free keys are gone. Nothing was charged. Top-ups and agent wallets are coming soon." and no button shows. `system.html` shows the 3 variants.

## What still looks average

1. **The stub with no credit looks the same as the stub with 3 answers.** Only the text and a small drop in saturation tell them apart. A thin curl of smoke on the empty render would say "out" at a glance. `BUYER-KEY.md` describes one, and the render does not have it. It needs a FLORA edit, so it is not done here.
2. **The flame flicker is a scaled copy of the render clipped to the flame box.** It reads well at meter size. At the top-bar size there is no flicker at all, which is right for a 31 px picture and a little flat.
3. **The tag covers the ring's shadow on the phone.** At 156 px the tag is as wide as the holder. It does not cover the candle, and it stays readable.
4. **"$0.00 left on this API key: 0 answers."** is correct and stiff. The line under it says the useful thing.

## Open points for other tasks

- The top-up moment (the stub's flame passed to a fresh candle) is task 4.3. Today a refill is a cross-fade to full and a kicked flame.
- The key download dialog line "Starter No. 88 of 500. Your candle starts with $1." is task 5.3. The component has no dialog.
- Pages turn `wallets` on once task 3.4 is live, and `topups` on with task 4.3.
