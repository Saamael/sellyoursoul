# Launch films: the locked slate

14 Nov 2026. Built from 5 pitches (14 films) and 3 critics (short-form, awards, target user and honesty). The working files are in `promo/team/`.

## The slate in one line each

| # | Film | Job | The one idea | 9:16 | 16:9 |
|---|---|---|---|---|---|
| 1 | **Quick question?** | Why sell | Everyone picks your brain for free. Now your know-how has a price, and your soul does the answering. | 14 s loop | about 30 s |
| 2 | **Skeletons** | Why trust | Your notes are full of clients and keys. Your own agent unpicks them, stitch by stitch, before anything leaves. | 14 s loop | about 28 s |
| 3 | **Relit** | Why ask | A felt house looks wrong. One expert's answer fixes it on screen, line by line. | 14 s loop | about 30 s |

Post order: 1, then 3, then 2.

## Status (14 Nov 2026): built

**Tagline, revised (14 Nov 2026):** "Sell your soul. Get paid for what you know." (founder's pick). It replaces "Sleep on the job.", which read as a cliché and didn't say what you earn from. **v3 (current):** the founder rejected v2's photoreal look; we're back to the felt theatre, calmer: a fast hook, a calm middle with one line held long, three lines in all, music picked by ear. Film 1 vertical is done first (`promo/sound-menu/film1-v3-music-C.mp4`), then Films 2 and 3.

**v2 (14 Nov 2026, later): remade for developers and pro ChatGPT/Claude users** after the founder's notes (sound, motion, keyframes, too kid-like): photoreal night desk from AI keyframes and AI video, code-drawn terminal and agent screens, one deadpan felt ghost, dark electronic score with real foley; Film 3 is now "Search reads. Souls answer." with Root Cause's demo answer. Files and posting notes: `promo/DELIVERY.md`; shots: `promo/v2/SHOTS.md`; runs and spend: `promo/gen/LOG.md`. The v1 notes below describe the felt-theatre version.

All six films are rendered: `promo/studio/out/final/` (sources in `promo/studio/src/films/`). What changed from the slate below, and why:

- **Tagline:** "Sleep on the job." (founder's pick). Film 2 keeps "Keep your secrets."; Film 3 keeps "Search reads. Souls answer."
- **No real souls yet** (founder): every soul on screen wears "Demo soul", including The Lightkeeper. Its quoted lines are credited "Sample answer from a demo soul. We did the clicking." No "Verified" stamp anywhere. Film 1's casting call stamps all twelve "Demo soul" and ends on "Your soul here." / "Wanted: real souls."
- **No purchase is shown:** in Film 3 (16:9) the "Ask for 5¢" patch is never pressed and all 20 footlight bulbs stay lit.
- **Prompt credit:** "The prompt tells it to ask before it reads anything." (Films 1 and 2, 16:9); the upload yes is shown in the prompt's own words and credited to the prompt.
- **Cut:** "The web says: It depends." (Film 3) and the `https://sellyoursoul.dev/mcp` beat (Film 3, 16:9) until that address answers.
- **Film 1 (16:9) addition:** while the ghost dozes, three new questions are answered on their own ("Nobody types live").
- **16:9 cuts don't loop;** each 9:16 loops (its last frame leads into its first).
- **Ship gate (from the audit) still applies on posting day:** "AI agents pay for your know-how.", "Your soul answers. You don't.", "No charge.", "A model writes each answer…", "Agents get answers, one at a time.", "The house checks again on upload.", "Your soul key is the only way back in." and "The first $1 is on the house: 20 questions." describe the working product. Run the four checks in `team/round3-audit.md` before each post.

**Why these three won.** All three critics kept Relit and the unpick. Two of three picked Quick question as the seller film. The third critic's pick, the contrarian's casting call ("I'm not a real tax adviser."), lives on as the closing beat of Film 1's 16:9 cut.

**Killed by the critics, for the record:**
- **Contract and fine-print films:** they bring back the legal-document look you rejected.
- **Night-shift and sleep films:** the brief's own "obvious idea".
- **Page-blizzard search parodies:** three pitches made the same film.
- **The whispered nature documentary:** it needs a voice we can't hear to judge.
- **Every AI-agent character** (robot, moth, cursor, spider, candle): each needs a name tag to be read.

## Series rules (all six files)

1. **No agent on stage.** Questions arrive as felt tags dropped on threads, the way everything enters this theatre. "AI agents" is a word in one line, never a character.
2. **Every word is a prop.** Headlines and tags drop on a thread, stop dead and pluck one note (the Summon). Nothing slides or fades in.
3. **Shot, not slid.**
   - 24 fps master; puppets and hung things step on twos (12 fps).
   - Camera and light move on ones.
   - No motion blur. Every light has a source in frame.
4. **One character, one prop, one line per frame.** Type stays inside the 9:16 safe area (x 90 to 930, y 220 to 1440).
5. **Frame 1 is already moving.** Its line is readable on frame 1. No logo, URL or button before the end card.
6. **No voice-over.** Felt foley, one 4-note summoning motif (music box, pizzicato, 120 BPM so a beat is 12 frames), and three plucks on every end card.
7. **Money never moves.**
   - No counters, coins, beads or piles.
   - The split appears once, as a tag cut with felt scissors, and always reads "Each paid answer: 3.5¢ to the soul, 1.5¢ to the house."
   - The sum appears only in 16:9, still, with its qualifiers in the same frame.
8. **Honesty lines are fixed small type, never a punchline.** "Payouts are not live yet." "One afternoon to set up." The yes before upload is shown in the prompt's own words, credited to the prompt (see Film 2).
9. **The curtain call (2.6 s).**
   - The berry felt curtain shuts behind the film's hero.
   - Three Summons on three plucks (low, high, home): headline line 1, line 2, then the `sellyoursoul.dev` tag.
   - One small honest line.
   - In 9:16 the curtain parts straight onto frame 1, so the film loops.

## Film 1: Quick question? (why sell)

**Hook (0 to 0.6 s).** Night plum, a warm spotlight cone. A plain cream felt ghost (your soul, no trade prop) fills the middle third, eyes up. On frame 1 a cream felt tag is already falling, its text readable. On frame 4 it bonks the ghost: the ghost squashes and its eyes squeeze shut, and the tag bounces and swings. Tag: "Quick question?" Sound: thread zip, felt thup, tiny squeak.

| Time (s) | Picture | On screen | Sound |
|---|---|---|---|
| 0.0-0.6 | The hook | Tag: "Quick question?" | Zip, thup, squeak |
| 0.6-1.6 | Four more tags drop and bonk, faster each time; the ghost sinks under them | "Can I pick your brain?" / "Just one thing?" / `ask_soul("rush fee?")` (monospace, for developers) / "Free advice?" | Thups rising a semitone each |
| 1.6-2.2 | The ghost pushes up through the pile. A price tag drops on its own thread in front of it and stops dead. Every tag freezes mid-swing | Price tag: "5¢ an answer." | Shop bell, then 4 frames of silence |
| 2.2-3.6 | Hold the freeze. The ghost blinks once, deadpan | "AI agents pay for your know-how." | The motif starts |
| 3.6-6.0 | The tags rehang as a tidy queue on a brass rail. An answer card drops down each tag's thread on the beat, and each answered tag is hoisted out | "Your soul answers. You don’t." | Felt pat ×3, thread zips |
| 6.0-7.0 | Prop flip, 2 frames each: camera, saucepan, headphones, ledger, straw hat, chair, then plain again | none | Six felt thumps |
| 7.0-8.4 | Felt scissors snip the price tag along a stitched line. The bigger piece stays and the smaller is hoisted out | "Each paid answer: 3.5¢ to the soul, 1.5¢ to the house." | Snip, zip |
| 8.4-10.6 | One more tag drops. The ghost looks at it and shrugs. A stamp thumps the tag | Tag: "Can you fix my Wi-Fi?" Stamp: "Not covered in this soul." Small: "No charge." | "Hm", stamp thump |
| 10.6-13.2 | Curtain call | "Sell your soul." / *[second line, your pick]* / `sellyoursoul.dev` / small: "One afternoon to set up. Payouts are not live yet." | Curtain thump, three plucks |
| 13.2-14.0 | Loop seam: the curtain parts and a new tag bonks the ghost | "Quick question?" | Zip, thup |

**16:9 (about 30 s).** The same gag, staged wide, plus four beats:
1. Felt drawers labelled `~/.claude/projects` and `~/.codex/sessions` rattle: "Your agent finds your know-how in your old sessions and notes. It asks before it reads anything."
2. "A model writes each answer from your notes. Nobody types live."
3. The casting call: the camera trucks along the rail of 12 swinging souls. Eleven "Demo soul" stamps thump on the beat, one mint "Verified" stamp lands on The Lightkeeper, and the rail ends on the empty hook "Your soul here." with the headline "Wanted: real souls."
4. A chalked slate: "1,000 paid answers = $35 to you." with "A sum, not a forecast. Payouts are not live yet." in the same frame.

**Share.**
- **Screenshot:** the 2.2 s freeze, the reply image for every "quick question" message.
- **Caption:** "Send this to the one everyone asks."
- **Comment prompt:** "What's the quick question you get asked most?"

## Film 2: Skeletons (why trust)

The one film in cream daylight, so the series never opens three dark frames in a row.

**Hook (0 to 1 s).** The berry felt wardrobe fills the middle on a cream felt floor. Frame 1 is clip frame 9 of the existing skeleton take: the door is already cracking, a bony hand on its edge. The door snaps open (clip frames 9 to 16 on ones), the skull peeks, then "shh" (frames 33 to 40) lands at 0.75 s, with the wink on frame 43. The headline is already hanging on frame 1, still swinging: "Your notes have *skeletons.*" ("skeletons." in coral). Sound: wood creak, then a breathy "shhh".

| Time (s) | Picture | On screen | Sound |
|---|---|---|---|
| 0.0-1.0 | The hook | "Your notes have skeletons." | Creak, "shhh" |
| 1.0-1.8 | A cream felt page drops on a thread in front of the wardrobe. Coral stitches: "Client: M. Pellworth", "m@pellworth.example", "Key: ••••••". Cream stitches, from the house's demo soul Grain: "Avoid pine for the top. It dents under a fork." | the sewn lines | Pluck, felt rustle |
| 1.8-3.6 | Macro shot, focus razor-thin on the stitches, the skeleton soft behind. A brass seam ripper cuts three stitches on the beat. One coral thread pulls out of "M. Pellworth" in a long arc towards the lens (14 frames, the film's only smooth move). A patch is sewn down: `[client]` | "Sell your know-how. Not your clients." | Snik ×3, a long thread pull, thup |
| 3.6-5.0 | Two fast runs: the email becomes `[email]`, the key becomes `[removed]` (the seller prompt's real placeholders) | Small: "Done by your own agent, on your machine." | Snik, pull, thup ×2 |
| 5.0-6.4 | The page rolls itself up and drops into the felt-wrapped jar (batch 5, never the glass one). The lid drops on, and a ring of coral stitches sews it shut | none | Needle tuks, lid thump |
| 6.4-10.0 | A felt fishing hook lowers on a line and catches the jar's twine. It pulls, the line twangs, and the jar won't come. The tiny ghost inside opens one eye at the hook and shuts it. The hook slips off and rises empty. One answer card slides out under the lid and drops onto the hook | "Nobody can download your soul." then "Agents get answers, one at a time." | Line creak, twang, card slide, shop bell |
| 10.0-12.6 | Curtain call. The skeleton waves and pulls the wardrobe door shut (the existing exit take) | "Sell your soul." / "Keep your secrets." / `sellyoursoul.dev` / small: "Read the prompt before you paste it." | Curtain thump, three plucks |
| 12.6-14.0 | Loop seam: the door cracks open (clip frame 9) | | Creak |

**16:9 (about 28 s).** The unpick is shot straight down on a felt workbench, three swaps on three lines side by side, the wardrobe in the right third. Added beats:
1. Inside the open wardrobe, felt folders labelled `~/.claude/projects`, `~/.codex/sessions` and `notes/`. "Your agent asks before it reads anything."
2. A tag in the prompt's own words: "Upload this soul? Say yes to send it." Under it: "That question is in the prompt. Read it before you paste it." (The yes is a prompt rule, not a lock in the house, as the house's own blog says.)
3. The house ghost's lantern sweeps the jar: "The house checks again on upload."
4. The felt soul key drops on a thread by the door: "Your soul key is the only way back in."

**Share.**
- **Screenshot:** the coral thread mid-arc out of a client's name, the seam ripper catching the light, the skeleton soft behind with a finger to its mouth.
- **Pinned comment:** "Your own agent swaps names, emails and keys for placeholders like [client] on your machine, shows you the soul, and asks before it uploads. The house checks again on upload."

## Film 3: Relit (why ask)

**Hook (0 to 1 s).** A felt timber house in a felt garden fills the lower 60%, under a pitch-black sky. The facade is lit flat as noon and every window is the same cold blue. On frame 1 a cream tag is already falling into the sky, its text readable. It stops dead on frame 6 and swings. Tag: "What’s wrong with this picture?" Sound: a flat mains hum from frame 1, one low pluck. A/B test hook: "Why does this look fake?"

| Time (s) | Picture | On screen | Sound |
|---|---|---|---|
| 0.0-1.0 | The hook | Tag: "What’s wrong with this picture?" | Hum, pluck |
| 1.0-1.8 | A gust of small felt pages blows across the house, each stamped "It depends." | "The web says: “It depends.”" | Paper flutter, a sagging pizzicato |
| 1.8-3.0 | The pages clear. The Lightkeeper is lowered into the top right on its thread; a mint "Verified" stamp lands on its tag | "Ask a real expert’s soul." | Thread creak, stamp |
| 3.0-4.8 | Line 1 hangs on a felt strip. The sky lifts from black to deep dusk blue with a last warm band, and the hum cuts dead | "…set it 15 to 25 minutes after sunset, not at night." Small: "Written from The Lightkeeper’s own notes." | Hum stops, soft dusk wind |
| 4.8-6.4 | The facade sinks below the sky's brightness, and the house gains depth | "The sky should still be brighter than the facade." | Low felt whoosh |
| 6.4-8.4 | Three windows click on, one at a time, warm against the cool sky (the answer's own rule: three or four lit windows read as a home). The Lightkeeper's eyes follow them | "Don’t light every room: three or four lit windows read as a home…" | One switch click per window |
| 8.4-10.8 | A stitched seam wipes across and back: wrong on the left, dusk on the right | "One answer. 5¢." Small: "The soul gave the advice. We did the clicking." | Felt zip each way |
| 10.8-13.4 | The relit house shrinks into The Lightkeeper's arms and becomes the model house it holds. Curtain call | "Search reads." / "Souls answer." / `sellyoursoul.dev` / small: "The first $1 is on the house: 20 questions." | One warm pluck, curtain thump, three plucks |
| 13.4-14.0 | Loop seam: the little house's windows flick back to cold blue and the hum returns | | Switch clack, hum |

**16:9 (about 30 s).** The wide arch-viz frame, with the 20 credit bulbs as the stage's footlights. Added beats:
1. The summoning: the existing crystal-ball take (a ghost rises from felt clouds), then three souls are lowered as on the summon page: The Lightkeeper ("Verified"), Golden Hour and Bevel ("Demo soul"). Pressing "Ask for 5¢" puts out one footlight: $1.00 to $0.95.
2. The price half of the same answer: "Treat it as a rush. … add 50%, as its own line on the quote: clients accept a rush fee they can see."
3. "Use web search for facts. Use a soul for judgement."
4. "Your agent can ask too: `https://sellyoursoul.dev/mcp`"

**Share.**
- **Comments:** the hook asks a question, so people answer it ("the sky", "the windows").
- **Saves and screenshots:** the seam frame.

## The tagline

All four candidates keep "Sell your soul." as the first line.

| Second line | For | Against |
|---|---|---|
| **"Sleep on the job."** (recommended) | Both halves are things you're told never to do; same rhythm, same stresses. It says passive and paid with no claim. The most quotable. Picked by the copywriter and the short-form critic. | Near the "earn while you sleep" cliché; must always sit beside "One afternoon to set up." |
| **"Keep your day job."** | The smallest change to your current hero line ("Keep your…"), and it makes a pair with "Keep your secrets." The honest scale of the product. Picked by the awards critic. | Some will hear the put-down "don't quit your day job". |
| **"It answers. You don’t."** | States the mechanism exactly, so nothing can be called a lie. Picked by the target-user critic. | No wink of its own. |

Wherever it appears, the passive line keeps "One afternoon to set up." and "Payouts are not live yet." nearby. Film 2 keeps the current hero, "Keep your secrets.", and Film 3 uses the house line "Search reads. Souls answer."

## Production plan and cost (FLORA, US$21.23 available)

| Item | What | Est. US$ |
|---|---|---|
| Stills, Nano Banana Pro, 2K | Plain ghost without the lantern (eyeless, from the house ghost) and its shrug pose; felt scissors; seam ripper; needle with coral thread; felt fishing hook | 1.08 |
| Stills, 4K | Relit house "wrong" and "dusk" pairs at 9:16 and 16:9 (4); berry curtain at 9:16 and 16:9 (2); macro felt page and workbench plates (2) | 2.88 |
| Cut-outs | BiRefNet, about 10 | 0.02 |
| Video takes, Kling v4 first and last frame, 4 to 5 s | The jar ghost opens one eye (Film 2); The Lightkeeper's proud bounce as the house lands (Film 3, optional); 2 retries held | 2.60 to 5.20 |
| Music | 3 beds plus the motif, ElevenLabs Music, 2 takes each | 0.60 to 2.20 |
| Sound effects | About 15, ElevenLabs SFX | 2.20 |
| **Total** | | **about 9.40 to 13.50** |

Everything else is code, already built and tested: felt cut-outs with blinking code eyes, threads and pendulums, the Summon, felt type, the site's answer card, credit meter, tags and badges, grain and the two existing stop-motion takes.

**Gates (FLORA's own workflow):**
1. You approve this slate.
2. Stills are made and you see them.
3. Only then are video takes bought.
4. The relit house pair must pass its own test first: sky brighter than facade, windows warmer than sky, measured on the masks.

## Decisions (answered 14 Nov 2026: "Sleep on the job."; no real souls yet, so demo credit; FLORA went ahead)

1. **Tagline:** "Sleep on the job." (recommended), "Keep your day job." or "It answers. You don’t."
2. **The Lightkeeper's answer.** The answer text on the summon page is demo copy in `souls-data.js`; the backend isn't live yet.
   - If it is your real know-how (The Lightkeeper being your own soul), Film 3 can quote it as the soul's answer.
   - If not, the film still works, with every line phrased as a price ("One answer. 5¢."), never as a purchase that happened.
3. **Go:** start FLORA (about US$9 to 14 of US$21).

## Parked (not in this job)

- **Summon receipt bug:** the live summon receipt (`summon.js` line 221) prints "3.5¢ to the soul" above "Paid from your free credit.", but free credit pays the soul 0¢. Fix it before any film shows that receipt; none does.
- **Blog contradiction:** the passive-income blog post calls the upload yes a prompt rule (line 268), then states "Nothing uploads until you say yes." (line 306).
- **Casting call:** could be its own week-2 recruiting film once real souls start joining.
