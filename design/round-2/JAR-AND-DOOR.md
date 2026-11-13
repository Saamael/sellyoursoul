# The jar and the door: two moments to remember

Status: brainstorm, recommendation and first build. Pages: `landing/drop.html` (the jar) and `landing/key.html` (the door).

## What we have to work with

- **Jar art (FLORA):** `prop-jar-body` (open jar in a felt sleeve, string bow), `prop-jar-lid` (felt cover with a coral disc), `prop-jar-sealed` (cover tied on, the house ghost asleep inside). Body and sealed share one crop, so they cross-fade to the pixel.
- **Door art (FLORA):** `prop-soul-door` (closed, brass keyhole), `prop-soul-door-open` (frame and warm room), `prop-soul-door-leaf` (the leaf alone), `prop-soul-key` (felt key with a blank tag).
- **Ghosts:** the house ghost (eyeless and eyed), and 12 cast souls with eyeless renders. A soul uploaded today has **no ghost of its own**: its portrait does not exist until the house makes one. So on the drop, "the soul's own ghost" can only be the house ghost wearing the soul's name.
- **Clips:** `assets/js/anim.js` plays 12 fps WebP frames from a Kling take through `data-anim`. It plays on view and on poke, not on a page event, so it cannot yet be started by "the scan passed" or "the key fits" (see "Changes I'd ask for in anim.js").
- **Clip cost so far** (`mascot/ANIMATION-LOG.md`): a Nano Banana Pro keyframe about US$0.18, a Kling v4 4 s 1080p take US$1.043, VEED background removal US$0.135. One clip with one retry is about US$2.40; without a retry about US$1.36.

## The jar (drop.html)

The real flow: drop `soul.md` → 6 scan stages (about 4 s) → seal → the soul key, shown once. The seal must start only after the last stage passes, and a failure must stop it cleanly.

### J1. The paper folds into a ghost

| Beat | Time | What happens |
|---|---|---|
| 1 | scan, 4 s | The paper `soul.md` lies at the jar's foot. As each stage passes, it gives one small hop, as if stamped. |
| 2 | 0.0–0.8 s | The paper folds in half, then in half again, into a little felt ghost shape. |
| 3 | 0.8–2.0 s | The folded ghost floats up over the mouth and drops in. |
| 4 | 2.0–2.9 s | The lid falls and lands; the sealed jar fades in. |

Reduced motion: the sealed jar. Art: a FLORA paper prop plus a Kling clip of the folding (about US$1.40). The fold is the joke, and CSS cannot fold felt convincingly. Risk: video models morph paper badly (the skeleton's first take morphed).

### J2. Bottled and labelled (recommended)

| Beat | Time | What happens |
|---|---|---|
| 1 | scan, 4 s | The paper hops once per passed stage. On a failure it crumples aside, and the jar dims. |
| 2 | 0.0–2.3 s | The ghost rises off the paper, looks up, arcs over the mouth and sinks in. Its eyes close as it settles. |
| 3 | 1.9–2.8 s | The lid drops, squashes, lands. |
| 4 | 2.8–3.4 s | Two small twists as the cover is tied down; the jar squishes once. |
| 5 | 3.4–4.6 s | A felt name tag swings in from the bow, and its stitches run round its edge, left to right, with the soul's name. |
| 6 | 4.6 s | The felt key drops in on its thread. Then the key copy. |

Reduced motion: the sealed jar with the name tag already sewn on. That one frame tells the story: this soul is bottled, and it is yours. Art: none new; it all runs on the renders we have. A clip could later replace beats 2 to 4 through the jar's frame hook. The name tag is the new idea: it makes every jar this seller's jar, which the house ghost alone could not.

### J3. The soul's own ghost moves in

| Beat | Time | What happens |
|---|---|---|
| 1 | scan | The house ghost waits by the jar with its lantern, reading over the paper. |
| 2 | 0–1.5 s | A new ghost in the seller's colours pops out of the paper and waves. |
| 3 | 1.5–3 s | The house ghost holds the lid; the new ghost hops in; the house ghost closes it. |

Reduced motion: two ghosts by a sealed jar. Art: a per-soul ghost render at upload time (FLORA per seller, about US$0.18 each plus the cut-out) and a 2-character clip (about US$1.40, high risk of the two ghosts merging). It is charming, but it needs a server-side render on every upload, which the backend does not plan.

**Recommendation: J2.** It fits the real flow beat for beat, it costs nothing new, and the name tag gives each seller a souvenir moment. A clip can still replace its middle beats later.

## The door (key.html)

The real flow: drop the `.soulkey` file on the door, paste the key, or open the claim link (`key.html#…`, read once and cleared). The check takes about 0.9 s. Good key → the door opens. Wrong key → a plain error, nothing changed.

### D1. The key flies in and turns (recommended)

| Beat | Time | What happens |
|---|---|---|
| 1 | 0.0–0.6 s | The felt key leaves its thread and flies to the keyhole, shrinking, and pushes in. This starts the moment the key arrives (file, paste or claim link). |
| 2 | 0.6–0.9 s | It jiggles in the lock while the key is checked. |
| 3a good | 0.9–1.3 s | It turns a quarter turn. Clunk: the door squishes, and the keyhole flares. |
| 4a | 1.3–2.6 s | The leaf swings open, warm light spills onto the floor, and the soul's own ghost (on this page we know whose soul it is) hops up and leans to say hello. The stat tags drop in on the garland. |
| 3b wrong | 0.9–1.4 s | It tries to turn, rattles twice, and won't go. |
| 4b | 1.4–2.0 s | It springs back to its thread. The error copy says what happened. |

Reduced motion: no flight. The open door with the ghost in the light, or the closed door and the error. Art: none new for the build. A FLORA render of the soul's ghost waving would make beat 4a land harder (one render per cast soul, about US$0.18 each).

### D2. The bolt slides

Like D1, but after the turn a brass bolt slides back on the inside of the leaf with a visible clunk, before the swing. Art: a FLORA leaf render with a bolt, and a separate bolt piece (about US$0.40). It adds a beat of mechanics that a judge may not notice at this size.

### D3. Peek first

The door opens a crack, one ghost eye peeks out (code eyes on the dark gap), checks the key, and then the door flies open. Wrong key: the eye narrows and the door shuts. Art: a crack-open leaf pose (FLORA, about US$0.18). It is funny, but the check result arrives in 0.9 s, so the peek would delay the answer on purpose. That is motion without a reason for the person waiting.

**Recommendation: D1.** The key is the hero, it explains itself (this key opens this door), and the wrong-key beat is honest: the key really doesn't turn. It works the same for the file, the paste and the claim link.

## Built now (code, with the art we have)

**drop.html (J2):**
- The paper hops once per passed stage.
- After the lid lands it gives two small twists, then the jar squishes.
- `.jar-tag`: a felt name tag hangs from the jar's bow. Its stitched edge and the soul's name run on left to right. The soul name is in Jolly Lodger (a short label on a felt piece, 21 px and up). It shows in the key state, and reduced motion shows it sewn.
- The key now drops in on the left of the jar, so the name tag has the right side.

**key.html (D1):**
- The key flies from its thread into the keyhole, jiggles while the key is checked, turns a quarter turn on a good key, then the door clunks and swings. A wrong key rattles and springs back.
- `.kd-spill`: warm light spills on the floor in front of the open door.
- The soul's ghost leans in to say hello as the door opens.
- `key.html?demo=1` plays the whole opening with a key minted at runtime, for the film.

## Still needed (the lead runs the FLORA helper)

1. **Waving ghost, The Lightkeeper (for D1 beat 4a).** Nano Banana Pro image-to-image from `cutout/soul-lightkeeper-noeyes.png`, then BiRefNet:
   "The same felt toy ghost, same pose and lighting, but one arm raised in a small friendly wave, no eyes painted, same scarf and same felt texture and stitching, plain background."
   Then a matching eyed version from the same output. Repeat per cast soul later.
2. **Optional clip for J2 beats 2 to 4 (about US$1.40, one take).** Keyframes: first `prop-jar-body.png` with the house ghost floating above the mouth; last `prop-jar-sealed.png`. Kling v4 first-and-last-frame, 4 s, 1080p:
   "Locked camera. A small felt toy ghost floats down into an open glass jar in a felt sleeve and curls up asleep; a felt cover drops onto the jar mouth and is tied down with the string. Stop-motion felt puppet look, no morphing, the jar does not move or change shape."
   Played through the jar's existing frame hook (`data-frames`, `data-count` on `#jar`), not anim.js, because it must start when the scan passes.
3. **The paper prop** (from the phase B critique): "a single folded sheet of cream felt paper with 4 stitched lines of text and a dog-eared corner, same style as the house ghost, plain background."

## Changes I'd ask for in anim.js (the landing designer's file)

None are needed for this build. If a jar or door clip is ever played through anim.js, it would need:

1. A way to start a story from page code, for example `el.dispatchEvent(new CustomEvent('anim:play', { detail: 'seal' }))`, with a promise or an `anim:end` event, since "view" and "poke" don't match "the scan passed".
2. An option to turn off "view" and "poke" for such a clip (`data-anim-trigger="manual"`), so a hover cannot replay the seal.
