# The Felt Theatre: component inventory

The shared system lives in `design/round-2/landing/assets/css/felt.css` and `assets/js/felt.js`. Every component is shown in every state on `landing/system.html`, on night and on cream. Pages load `felt.css`, then their own page sheet. The page sheet sets layout only and never restyles a component.

Surfaces: a component reads its colours from the block it sits on. Put `.night` or `.cream` on the section. To force a surface on a nested panel, add `.on-night` or `.on-cream` (the answer card always carries `on-cream`).

Reduced motion: every component has a still state under `prefers-reduced-motion`. Nothing swings, floats, lowers or leans, and the content is complete.

## Frame

| Name | Class | Use it for | States and notes |
|---|---|---|---|
| Inner-page header | `.topbar`, `.topbar-inner`, `.brand`, `.brand-lantern`, `.topnav` | Every page except the landing. A berry pelmet with a scalloped stitched hem. | Current page: `aria-current="page"` on its link (amber, wavy underline). Nav: Summon, Sell, Your soul, For agents. |
| Skip link | `.skip` | First stop on every page. | Shows on focus. |
| Footer | `.footbar`, `.foot-row`, `.brand-small` | Every inner page. | "Built with Kiro" in plain text, plus the prototype line. No logo. |
| Wavy divider | `.wave` (inline SVG with a dashed stitch path) | Between night and cream blocks. | Fill matches the next block. |
| Blocks | `.night`, `.cream`, `.cream-deep-block`, `.wrap`, `.measure`, `.sec` | Section colour, width and the 68ch reading measure. | |
| Type | `.title`, `.title-md`, `.title-sm`, `.kicker`, `.lede`, `.muted`, `.label-sm` | Jolly Lodger for `.title*` (32 px and up), Nunito for the rest. | `<em>` in a title is coral (coral-ink on cream). |

## Actions

| Name | Class | Use it for | States |
|---|---|---|---|
| Felt patch button | `.patch` (coral by default; `.patch-coral` is a marker only), `.patch-cream`, `.patch-ink`, `.patch-danger` | Coral for the one main action per view. Cream and ink for secondary. Danger for delete, only inside a confirm dialog. | Hover, `.is-pressed` / `:active` (squish), `:focus-visible` (amber ring), `[disabled]` / `.is-disabled`, `.is-done` (after copy). Sizes: default, `.patch-sm`, `.patch-xs`. Rows: `.patch-row`. |
| Text link | `.link`, `.link-button` | Inline actions like "Summon someone else". | Focus ring, hover underline. |

## Labels

| Name | Class | Use it for | States |
|---|---|---|---|
| Sticker badge | `.badge` + `.verified` (mint), `.unverified` (cream outline), `.demo` (amber, says "Demo soul"); `.badge-lg` | Soul status, wherever a soul's name appears. | Static. `BADGE` in `souls-data.js` maps status to label. |
| Coming-soon sticker | `.badge.soon` | Fields that are not live yet. | Static. |
| Chip | `.chips`, `.chip` | "Drawn from" section names, suggested questions. | Hover, focus, pressed when it is a button. |
| Hanging tag | `.hangtag`, `.hangtag-name`, `.hangtag-sub`, `.thread-line` | Soul search results and browse. Swings on its thread via `Felt.swing`. | Hover settles, focus ring on the tag, still under reduced motion. |
| Question slip | `.asked` | "You asked" above an answer. | Static. |

## Inputs

| Name | Class | Use it for | States |
|---|---|---|---|
| Field | `.field`, `.field-label`, `.felt-input`, `.field-note`, `.field-error` | Email, paste-your-key, notes. | Empty, typing, `:focus-within` (amber ring on the panel), `.is-error` (berry on cream, coral on night, with `.field-error` text), `.is-disabled`. |
| Masked key field | `.felt-input` + `.mask-toggle` | Pasting a soul key or API key. | Cleared as soon as it is read. Never echoed. |
| Ask box | `.askbox`, `.askbox-label`, `.askbox-row`, `.askbox-hint`, `.askbox-count` | Asking a soul. Enter asks, Shift+Enter adds a line. | Empty, typing (count shows), focus, error, disabled (while answering, or out of credit). |

## Money

| Name | Class | Use it for | States |
|---|---|---|---|
| Receipt | `.ticket`, `.ticket-main`, `.ticket-stub`, `.ticket-line`, `.ticket-price` | Under every answer: "5¢: 3.5¢ to The Lightkeeper, 1.5¢ to the house" and the credit left. | `.ticket-free` reads "No charge" (not covered, refused, error). |
| Credit meter | `.meter`, `.lights` (20 footlights), `.meter-text`, `.meter-note` | Free credit left, in money and questions. | Full, partial (lights go out one per answer), empty. Says the credit lives in this browser. |

## Answers

| Name | Class | Use it for | States |
|---|---|---|---|
| Answer card | `.fly`, `.fly-bar`, `.fly-line`, `.answer`, `.answer-head`, `.answer-from`, `.answer-text`, `.answer-section`, `.answer-foot`, `.answer-later` | One soul's answer, lowered from the fly loft on two threads (`Felt.lower`). | `.is-lowering` (long threads show, foot hidden), streaming (`.word` / `.word.in`), settled. Rating block: `.rate`, `.rate-note`. |
| Felt ghost | `.felt-ghost`, `.fg-body`, `.fg-eyes`, `.fg-glow`, `.fg-shadow`, `.has-eyes` | Any soul or the house ghost. Eyeless render plus code eyes (`Felt.ghost`, `EyeRig`, `Blinker`). | Idle (breathes, blinks), gaze (follows cursor or a target), lean, shake (a polite no). Still under reduced motion, eyes still drawn. |

## Drop and upload

| Name | Class | Use it for | States |
|---|---|---|---|
| Drop zone | `.dropzone`, `.dz-icon`, `.dz-title`, `.dz-sub`, `.dz-status` | Dropping `soul.md` (drop.html) or replacing it (key.html). Always paired with a file picker. | `data-state` = idle, `dragging`, `checking`, `done`, `error`. Results go to the live region. |
| Key door | `.keydrop`, `.kd-closed`, `.kd-frame`, `.kd-room`, `.kd-hang`, `.kd-leaf`, `.kd-glow`, `.kd-sill` | Dropping a `.soulkey` file on key.html. FLORA renders only: closed door, open frame, leaf. | Idle and dragging (closed render, a small jiggle on drag), checking (rattle), wrong key, `.is-open` (frame and glow), `.is-swung` (leaf on its left hinge, -78deg). Reduced motion shows the open frame with no swing. |
| Scan checklist | `.scan`, `.scan-mark`, `.scan-detail`, `.scan-time` | The upload scan on drop.html: normalise, parse and size, secrets, injection rules, judge, embed. | `data-step` = `waiting`, `running`, `passed`, `failed`. A failed step names the class and the line, never the secret. |

## Agents

| Name | Class | Use it for | States |
|---|---|---|---|
| Tabs | `.tabs`, `.tab`, `.tabpanel` (`Felt.tabs`) | The agent picker on connect.html. | Selected (`aria-selected`), focus, arrow keys move between tabs. |
| Code block | `.codeblock`, `.code-head`, `.code-name`, `.copy-status` (`Felt.copyText`) | MCP config and prompts to copy. | Idle, copied (button `.is-done`, live region says "Copied"), copy failed. Never holds a real key in the markup. |

## Feedback

| Name | Class | Use it for | States |
|---|---|---|---|
| Confirm dialog | `.felt-dialog`, `.dialog-actions` (native `<dialog>`) | Hard-to-undo actions: delete a soul. | Opens with focus on the safe choice. Escape closes it. |
| Toast | `.toast-wrap`, `.toast`, `.toast-ok` (`Felt.toast`) | Short confirmations: copied, saved. | Lowered on a thread, `.is-in`, `.is-static` for the sheet. Also announced. |
| Inline banner | `.banner`, `.banner-mark`, `.banner-body`, `.banner-title` | Prototype limits ("Payouts are not live yet"), out of credit. | Info (amber stitch), error (berry or coral). |
| Empty and error states | `.empty`, `.empty-hook` | No results, deleted soul, network failure. | Says what happened, what was kept safe and what to do next. |
| Live region | `Felt.announce` | Every async result: answering, answered, scan steps, key checks, copy. | Polite. |

## JS helpers (`window.Felt`)

`EyeRig`, `Blinker`, `ghost`, `swing` (damped pendulum), `lower` (damped spring for the answer card), `loop` (the one `requestAnimationFrame` loop), `announce`, `toast`, `copyText`, `tabs`, `params`, `el`, `still()` (true under reduced motion).

Added in phase B:

- `keys`: the one key check, used on every page. `keys.normalise(s)` drops spaces and hyphens and ignores case. `keys.kind(s)` returns `'soul'`, `'api'` or `null`, after the format from 01 §3.2 (`ssk_` or `sak_`, 32 random and 6 checksum characters in Crockford base32, no I, L, O or U, 42 in all) and the checksum (top 30 bits of CRC-32 over prefix and body). `keys.isSoulKey`, `keys.isApiKey`. `keys.mint('soul' | 'api')` makes a demo key in the browser. Keys are never written into a file.
- `browserKey`: the free API key kept in this browser (`localStorage` `sys-demo-api-key-v1`, credit in `sys-demo-credit-v1`, in micro-dollars). `get()`, `set(k)`, `credit()`, `ensure()` (mints one on the first live ask).
- `usd(micro)`: formats integer micro-dollars as `$0.85`.
- `EyeRig.prototype.setSize(cssW, cssH)`: sizes the eye canvas from known CSS pixels, with no layout read. Use it for rotated or transformed art, whose bounding box is the wrong size (the rail's art). `resize()` is unchanged and still reads the bounding box. It replaces the `RailRig` subclass in `rail.js`.

## Phase B components

| Component | Classes | Use | States |
|---|---|---|---|
| Key shown once | `.codeblock.once`, `.once-key`, `.once-mask` | A new soul key (claim link) or API key. | Masked until Show (`aria-pressed`), copied. The key exists only in the DOM after Show, and never in markup. |
| Copy line | `.copy-line`, `.copy-line.is-wide`, with a `code` and a `[data-copy]` patch | A one-line URL or key with Copy beside it: the MCP address on the landing and connect.html. From landing.css `.mcp`. | A night strip on cream, a deeper strip on night. `.is-wide` fills the row. Copied (live region). |
| Small badge | `.badge.badge-sm` with `.verified`, `.unverified` or `.demo` | Beside "5¢ an answer" in a tag about 190 px wide. 11.5 px, no dot. | Fits one line in a 190 px tag with 10 px padding (checked: widest row 166 of 170 px). On a cream tag that hangs on night, `.hangtag` or `.on-cream` on the tag makes Unverified ink. |
| Stand-in | `.felt-standin`, `.is-ok`, `.is-busy` | Where a third-party widget (Turnstile) will go. | Waiting, checking (spool turns), passed. Not `.standin`: the landing uses that name for missing soul art. |
| Pick one | `fieldset.choices`, `label.choice` | Which key an agent should use (authorize.html). | Checked (amber dot), focus ring on the radio. |
| Stat garland | `.garland`, `.garland-thread`, `.stat-tag`, `.stat-tag.mint` | Owner numbers hung across the door frame (key.html). | Swings via `Felt.swing`; still under reduced motion. |
| Thick door | `.keydrop.has-slab`, `.kd-slab` | The door on key.html and authorize.html. | 5 darkened leaf copies in `translateZ` give the leaf an edge; it swings to -66deg with shading. |
| Jar | `#jar`, `.jar-body`, `.jar-lid`, `.jar-sealed`, `.jar-soul` (drop.css) | The drop on drop.html. | Open, dragging, scanning, sealing (soul rises in, lid lands, sealed render fades in), sealed. `data-frames` and `data-count` on `#jar` swap the CSS motion for a stop-motion frame player. |

## What the landing should import later

`felt.css` was copied from `landing.css` and extended, so the landing can switch to it without a visual change if it:

1. Loads `felt.css` before `landing.css` and deletes the duplicated blocks from `landing.css`: tokens, base, type, `.patch*`, `.badge*`, `.wave`, `.panel*`, `.hangtag*`, `.codeblock`, `.tabs`, and the felt-ghost figure.
2. Keeps in `landing.css` only the landing's own layout: hero, rail, the How it works track, and section spacing.
3. Replaces its eye rig, blinker and copy buttons in `landing.js` with `Felt.EyeRig`, `Felt.Blinker`, `Felt.copyText` and `Felt.loop`, so both pages run one rAF loop the same way. `rail.js` can call `Felt.swing` for the hanging tags.
4. Reads soul data (names, badges, eye positions) from `souls-data.js` instead of the `data-eyes` attributes, so the rail and summon.html cannot drift apart.
5. Adopts the `.on-cream` / `.on-night` overrides, which fix nested panels that sit on the other surface.
