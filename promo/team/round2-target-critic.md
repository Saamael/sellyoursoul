# Round 2: target critic

Two reviewers in one file. The first is the person who has to act: a skeptical senior developer and indie maker who lives in Claude Code and Cursor and freelances in 3D and arch-viz. The second is the brand's honesty and voice officer. 14 Nov 2026.

**Done =** the CRITIC-BRIEF structure (scorecard, 5 mistakes, a slate of 3, 7 verdicts, tagline), plus "Rule breaches" and "Questions". I checked every product claim against `promo/BRIEF.md`, `.kiro/steering/voice.md`, `.kiro/steering/product.md`, `prompts/sell-your-soul.md` and the two UI screenshots. Where a pitch's claim depended on the spec, the landing page, the blog or `summon.js`, I spot-checked those too. Tags: [verified] means I read it or saw it this session. [assumed] says what would confirm it.

## 1. Scorecard

The test for each film: when it ends, do I know what this is, who pays whom and what to do next? Do I believe it? Would I send it to a colleague without wincing? The scores are judgement, not data.

| # | Pitch: film | Score | One brutal sentence | Verdict |
|---|---|---|---|---|
| 1 | Copywriter: The Catch | 4 | A ghost reads me terms by lantern light for 20 seconds, which is the tutorial in a costume, and the best honest punchline in the room (“The catch: payouts are not live yet.”) is trapped in the Contract look the founder called “really, really, really bad”. | **Kill.** Keep the catch line. |
| 2 | Copywriter: Shift Report | 4 | A ghost writing answers with a quill all night is the “person answering live” picture inside the brief's named cliché, and the morning note “Not covered: 1 (cat, jar).” shows the owner a question topic the real key page never shows. | **Kill.** |
| 3 | Strategist: Quick question | 6 | The best 1-second hook in the room is spent on a robot that needs a WALL-E disclaimer and on a counter that sprints to 1,000 like an earnings screenshot, and the vertical never tells me the product is a prompt I paste. | Mutate. The hook and the reply-share survive; the robots and the counter die. |
| 4 | Strategist: Haunted drawers | 7 | `~/.claude/projects` on a felt drawer made me sit up, then “Nothing uploads until you say yes.” sent me to the house's own blog, which calls the yes “a rule in the prompt, not a lock in the house”, and nine stations in 24 s is a tour. | Merge into the trust film. |
| 5 | Strategist: It depends | 6 | Clear and useful, but “The web says: “It depends.”” is a strawman my colleagues will dunk on, and a buyer film that ends on “Your soul here.” changes the subject in its last 4 seconds. | Merge into the buyer film. |
| 6 | Creative director: Read the Fine Print | 3 | The Contract again, with a clerk, and “The catch: one afternoon of setup.” is a misdirect: setup isn't the catch (payouts and demand are), so I go looking for the real one. | **Kill.** |
| 7 | Creative director: Search Reads. Souls Answer. | 4 | The third page-blizzard film, starring a moth, which to a developer is the original bug; that is why it needs an “AI agent” name tag to be read at all. | **Kill.** |
| 8 | Creative director: Do Not Disturb | 4 | The night shift in a nicer coat: “AI agents keep knocking.” claims a queue nobody has seen, a bead per answer is a payout counter, and my jar hands out The Lightkeeper's answers as if they were mine. | **Kill.** |
| 9 | Motion director: Soul search | 7 | The most honest buyer film here (the model line on screen, 11 “Demo soul” stamps, the MCP address in the vertical), but ten shots in 26 s turn one proof into a guided tour. | Merge into the buyer film. |
| 10 | Motion director: Night shift | 4 | The best-crafted film in the room, with the one frame I'd screenshot to mock it: 3.5¢ rolling down my chimney while payouts are off and every answer today is a free taste. | **Kill.** |
| 11 | Motion director: Unpicked | 8 | The one I'd forward to my security-minded colleague, and the coral thread pulled out of a client's name is the shot of the campaign, but its placeholders (“a client”) aren't the prompt's real `[client]`, `[email]` and `[removed]`, and it calls the yes a lock. | **Keep**, fixed. |
| 12 | Contrarian: Casting call | 6 | “I’m not a real tax adviser.” is the bravest hook here, but it tells every buyer the shelf is 11 understudies while the site prints “Ask for 5¢” under them, and nobody has said whether I'd be paying 5¢ for a fake tax answer. | Mutate into one 16:9 beat. |
| 13 | Contrarian: Relit | 8 | The only film where the answer proves itself on screen; as an arch-viz freelancer this is my exact Tuesday, I'd send it to three people, and its vertical only forgot the MCP address. | **Keep**, as the buyer film. |
| 14 | Contrarian: Souls in the wild | 4 | Eight chapters in 33 s, a whispered narrator the studio can't hear and every viewer will hear as one famous voice, and a birth story for The Lightkeeper (“Formed by its human’s own agent, in one afternoon.”) that the spec contradicts [assumed: R-J1, see Questions]. | **Kill.** |

Kill 7, merge or mutate 5, keep 2.

## 2. The 5 biggest mistakes

1. **A prompt rule sold as a lock.** “Nothing uploads until you say yes.” is on screen in strategist Film 2 (11.6 s) and motion director Films 2 and 3. It is also in the 16:9 cuts of creative director Film 1 and copywriter Film A. The house's own blog says “The yes before every upload is a rule in the prompt, not a lock in the house.” [verified: `design/round-2/landing/blog/passive-income-from-your-know-how.html`, line 268]. The first developer who reads both will post them side by side, and the honest film becomes the dishonest one. **Fix:** state as fact only what the house enforces in code: the server's second scan (“We check again on ours.”), and that nobody can download a soul. Credit the rest to the prompt, in its own words. Show step 9's question, “Upload this soul? Say yes to send it.”, and add “That line is in the prompt. Read it before you paste it.”

2. **Money that moves.** Five pitches show it:
   - a counter sprinting to 1,000 (strategist Film 1);
   - a bead per answer (creative director Film 3);
   - a felt 5¢ coin snipped in two, its 3.5¢ half rolling down your chimney (motion director Film 2);
   - “AI agents keep knocking.” over a wall of queuing moths (creative director Film 3);
   - “Answered: 4.” on a new soul's first night (copywriter Film B).

   Each is an earnings or traffic claim in motion, and a small “A sum, not a forecast.” loses to the animation above it. The truth is starker than any pitch admits. Free credit pays the soul 0¢ [verified: product.md]. voice.md says top-ups are “coming soon” [verified wording; current status assumed]. So today every answer may be a free taste, and the honest picture of money arriving is nothing. **Fix:** money appears at most once per film, still and chalked: “1,000 paid answers = $35 to you.” In the same frame: “A sum, not a forecast. Payouts are not live yet.” Nothing travels towards “you”.

3. **Proof that leans on one soul nobody explains.** Every buyer film rests its proof on The Lightkeeper and a mint “Verified” stamp. The spec says the first real soul is the founder's own arch-viz soul, loaded by a script [verified: requirements R-J1]. It also says verification is “out of scope beyond showing the field” [verified: R-U8]. If that soul is The Lightkeeper [assumed; the founder confirms], the only Verified badge on the shelf is self-awarded, and the first Hacker News thread will say so before the house does. **Fix:** let the answer carry the proof, as Relit does. Say whose soul it is in the caption once the founder agrees. Never show “4.9 from 412 answers”, and never tell The Lightkeeper's origin story.

4. **The obvious ideas, pitched again and again.** The round brought:
   - three night-shift films (Shift Report, Do Not Disturb, Night shift);
   - two contract films (The Catch, Read the Fine Print);
   - three films that drown in search pages until a soul answers (It depends, Search Reads, Soul search);
   - five costumes for the agent (robot, moth, cursor, spider, candle).

   The brief named the night shift as the obvious idea. The founder called the Contract look “really, really, really bad” [verified: DECISIONS.md]. A robot is the first thing everyone reaches for. These films are average by construction. **Fix:** one film per job, each with a device no other pitch has: the free-advice flip (sell), the unpick (trust), and the answer applied on screen (ask).

5. **The vertical never says what to do.** The facts that would make me act sit mostly in the 16:9 cuts: it is one prompt pasted into the agent I already have open, nothing to install, and one MCP address for my own agents. The verticals of strategist Film 1, motion director Film 2 and creative director Films 1 and 3 never mention the prompt. Three of the four buyer verticals hold `https://sellyoursoul.dev/mcp` back for 16:9. Reach is vertical. **Fix:** every 9:16 names its verb in the last 5 seconds, and the end-card patch repeats it: “Copy the prompt”, “Read the prompt” or “Summon a soul”.

## 3. My slate of 3 films

**The series.** One theatre and one device per job. One piece of know-how runs through all three films: the rush-fee rule is asked in Film 1, protected in Film 2 and answered in Film 3. Shared across all three:
- every question arrives as a felt tag that drops on a thread and plucks a note (the motion director's Summon);
- one 4-note music-box motif;
- the motion director's curtain end card, with the house ghost's bow;
- no voice-over;
- every frame that shows money also says “Payouts are not live yet.”;
- every post's caption says the felt renders and puppet takes were made with AI tools and animated in code. This is the strategist's option A: a brand built on honest labels can't be caught hiding one.

### Film 1: “Quick question?” (why sell)

**Logline.** Everyone wants a quick question answered for free. Your soul steps out of you, puts a price on it (5¢ an answer) and takes every question while you get on with your day.

**Hook (0 to 1 s)**
- **Picture:** point of view at a felt desk in warm cream daylight (the one daylight film in the series). Frame 1 is mid-fall: a cream felt tag on a thread drops into the lens and stops dead a hand's width away (The Summon: smear, snap, 3% overshoot, squash). At 0.5 s a second tag drops in at left; at 0.8 s a third, mint, drops in at right.
- **Text, on the tags** (Jolly Lodger at about 110 px; the third in monospace): “Quick question?” / “Can I pick your brain?” / `ask_soul: "Rush fee?"`. The third is a log line, not a fake function call; `ask_soul` is the real MCP tool [verified: design.md, section 8.2].
- **Sound:** a thread zip, then a felt thup and one pizzicato pluck on each stop, each a semitone higher. Two typewriter ticks come just before the mint tag lands.

**Why a stranger gets it by 3 s.** Everybody has been asked “Quick question?” for free. At 1.8 s a cream felt ghost rises from the bottom of frame (out of “you”) and lifts its own tag, “Ask my soul. 5¢ an answer.”, and every tag freezes mid-swing. The overlay names the market: “AI agents pay 5¢ an answer to ask your soul.” By 3 s the viewer has three facts: people and agents want what you know, it now has a price, and your soul does the answering. The monospace tag tells developers that the askers include their own agents, with no robot and no name tag.

**Beat outline (9:16, 20.5 s, looped)**

| Time (s) | Picture | On screen | Sound |
|---|---|---|---|
| 0.0–1.0 | Hook: three tags drop into the lens | The three tags | Zip, thups, rising plucks |
| 1.0–1.8 | Two more tags crowd in; threads cross and tangle | “Just one thing?” / “Free advice?” | Plucks pile into a cluster |
| 1.8–3.4 | The soul rises from the bottom edge and lifts its tag (take T1). Every tag freezes; the threads stop dead | Tag: “Ask my soul. 5¢ an answer.” Overlay, 2.2 to 4.4: “AI agents pay 5¢ an answer to ask your soul.” | One shop bell, a beat of silence, then the motif starts |
| 3.4–5.8 | The soul opens a felt notebook. An answer card drops down each tag's thread on the beat, and each answered tag is hoisted out | “A model writes each answer from your notes.” | Page flip, felt pat, thread zip, three times |
| 5.8–8.0 | Pull back: your felt chair is empty and still turning, and your coat is gone from its hook. The soul answers on in the background | “You keep 70% of each paid answer.” | A door clicks shut off frame; the motif carries on |
| 8.0–11.5 | A felt slate drops in beside the soul; chalk writes in stroke order | Slate: “1,000 paid answers = $35 to you.” Small, same frame: “A sum, not a forecast. Payouts are not live yet.” | Chalk, one music-box note |
| 11.5–14.5 | The soul reads the slate, looks at us and shrugs (inpainted pose swap) | “The catch: nobody can promise how often you’ll be asked.” | Near silence, one low pluck |
| 14.5–17.0 | A felt prompt card drops into a felt terminal window; the amber cursor blinks twice | “Paste one prompt into your agent.” Small: “One afternoon to set up.” | Paste “pff”, two cursor ticks |
| 17.0–20.0 | Shared end card | See below | Curtain, three plucks |
| 20.0–20.5 | Loop seam: a tag drops into the gap of the closed curtain; cut to frame 1 | “Quick question?” | Zip, pluck |

**16:9 (about 32 s).** The desk sits stage left and the tangle spans the width. It adds four beats:
- after the answers: “Each paid answer: 3.5¢ to the soul, 1.5¢ to the house.”;
- a tag reading “Meaning of life?” gets “Not covered in this soul.” and “No charge.”;
- a line on upkeep: “Your agent can keep it up to date.”;
- the contrarian's casting call as one closing beat. The camera trucks along the souls rail (the site's physics, swinging as it moves): 11 tags stamped “Demo soul”, The Lightkeeper stamped “Verified”, ending on the empty hook “Your soul here.” and the headline “Wanted: real souls.”

**End card.** “Sell your soul.” (cream) / “It answers. You don’t.” (amber) / coral patch “Copy the prompt” / `sellyoursoul.dev` / small: “One afternoon to set up. Payouts are not live yet.”

**Video takes: 1.** T1, 4 s: the plain soul raises its tag (start: arms down; end: tag up; the text is added in code). Code fallback: an inpainted arm-up pose with one in-between on twos. The shrug is an inpainted pose swap, not a take. New stills, about 9:
- the plain soul: eyed, eyeless, arm-up and shrug poses;
- the desk-and-empty-chair plate, at 9:16 and 16:9;
- the slate;
- the felt terminal window with a blank prompt card;
- a sheet of blank tags, shared by all three films.

**Why I'd act.** It ends on the one verb I can do while it loops: paste a prompt into the agent I have open. It admits the catch before I find it. And the frozen tangle at 2.5 s is the reply I'd send to the next person who messages me “quick question?”.

### Film 2: “Unpicked” (why trust)

**Logline.** Every closet has skeletons. Before your know-how leaves home, your agent unpicks every name, email and key, stitch by stitch. Then the house checks again, and buyers only ever get answers.

**Hook (0 to 1 s)**
- **Picture:** the existing skeleton clip from frame 9. The wardrobe's right door snaps open (frames 9 to 16 on ones), the skeleton peeks for 4 frames, then snaps into “shh” at 0.75 s. The dusky felt wardrobe stands on night plum.
- **Text:** “Every closet has skeletons.”, lowered on threads, landing at 0.4 s.
- **Sound:** a short creak, a breathy “shhh” at 0.75 s, and a low pluck as the line lands.

**Why a stranger gets it by 3 s.** A skeleton shushing from a wardrobe means secrets before a word is read. At 1.0 s your notes drop in front of it on a thread. They are a felt page with a client's name sewn in coral, a monospace tab reading `~/.claude/projects` and plain know-how lines. “Secrets stay home.” (the site's own line) lands at 2.0 s over the surtitle “AI agents pay 5¢ an answer for your know-how.” By 3 s: your know-how sells, and your secrets don't.

**Beat outline (9:16, 21.5 s, looped)**

| Time (s) | Picture | On screen | Sound |
|---|---|---|---|
| 0.0–1.0 | Hook | “Every closet has skeletons.” | Creak, “shhh”, pluck |
| 1.0–3.0 | Your notes drop. Sewn lines: “Client: M. Pellworth” (coral), “m@pellworth.example”, “Key: ••••••”, “Rush job: +50%, on its own line.” | “Secrets stay home.” Surtitle, 1.5 to 4.5: “AI agents pay 5¢ an answer for your know-how.” | Pluck, felt rustle |
| 3.0–8.0 | The unpick, in extreme close-up: the page fills the frame, the skeleton soft behind. A brass seam ripper cuts three stitches. One coral thread pulls out of the client's name in a long arc towards the lens. A cream patch drops into the gap and is sewn down: `[client]`. Two quick runs follow on the beat: the email becomes `[email]` and the key line becomes `[removed]`. The rush-job line stays | Tag: “At home.” Surtitle: “Your agent strips names, clients and keys on your machine.” | Snik, thread pull, thup, needle tuk; the music drops to a music-box pad |
| 8.0–11.0 | The page turns to camera. A felt speech tag drops beside it, and a coral “Yes” patch squishes as if pressed from off frame | Tag, in the prompt's own words: “Upload this soul? Say yes to send it.” Surtitle: “That line is in the prompt. Read it before you paste it.” | Felt “pff” |
| 11.0–14.0 | The page rolls up and drops into the felt-wrapped jar; the lid drops on, and a needle runs coral stitches round it. The house ghost holds a brass magnifier up to the jar | Tag: “At the house.” Surtitle: “We check again on ours.” | Lid thump, needle on sixteenths, lantern hum |
| 14.0–16.5 | A felt fishing hook lowers on a thread, catches the jar's twine and pulls. The twine holds, the hook slips off, and an answer card drops onto it instead. Inside, the tiny ghost opens one eye at the twang, waves and goes back to sleep (take V6) | “Nobody can download your soul. Not even you.” Small: “Buyers get answers, one at a time.” | Line creak, twang, soft card drop |
| 16.5–18.0 | Back at the wardrobe: the skeleton waves and pulls the door shut (the existing exit clip) | “No skeletons leave your closet.” | Pizzicato trill, door thump |
| 18.0–21.0 | Shared end card | See below | |
| 21.0–21.5 | Loop seam: the curtain parts on the closed wardrobe, and the door starts to crack | | Creak |

The fishing hook replaces the copywriter's “ghost tugs the lid and fails” gag on purpose. The house loads chunks of every soul to answer, so a picture of the house failing to open the jar would overclaim. A buyer fishing for the file is exactly what the rule stops.

**16:9 (about 32 s).** The unpick is shot straight down on a workbench (the motion director's staging). It adds four beats:
- Inside the wardrobe, felt folders sit on shelves, labelled `~/.claude/projects`, `~/.codex/sessions`, `~/.kiro/sessions`, `Cursor` and `notes/`. One drawer is padlocked. Its tag, headed “The prompt says:”, reads “Never open credential files or stores: .ssh, .aws, .env, browser data, password managers.” [verified: prompt rule 2].
- Three “?” tags drop in: “It asks you 3 to 5 sharp questions.”
- The felt soul key drops on a thread: “Your soul key is the only way back in. It can’t be reset.”
- “Your key page shows counts, never anyone’s question.” [verified: prompt, “The end”; requirements R-U13].

**End card.** “Sell your soul.” / “Keep your secrets.” (amber; the site's hero line) / coral patch “Read the prompt” / `sellyoursoul.dev` / small: “Payouts are not live yet.”

**Video takes: 0 required, 1 optional.** Both skeleton clips already exist (open-and-shh, and wave-and-close). The optional take is V6, 5 s: the jar ghost opens one eye, waves and sleeps. Its code fallback is the glow breathing on the sealed still. New stills, about 10:
- the macro page plates, at 9:16 and 16:9;
- the seam ripper and the needle;
- two page-roll edits;
- the house ghost with a magnifier, eyed and eyeless;
- the felt fishing hook;
- the 16:9 shelves plate.

**Why I'd act.** It shows me the real placeholders I'll see in my own file. It separates what my agent does from what the house enforces. And it tells me to read the prompt before I trust it, which no scam film has ever said.

### Film 3: “Relit” (why ask)

**Logline.** A felt house at dusk looks fake. We ask a real expert's soul why, for 5¢, and the shot fixes itself one line of the answer at a time.

**Hook (0 to 1 s)**
- **Picture:** a locked-off frame of a felt timber house on a felt mound, built to match The Lightkeeper's model house. It is “night”: the sky is pitch black, the facade is lit flat as noon, and every window is the same cold blue. Something is wrong, and you can't say what.
- **Text:** “Why does this look fake?”, lowered on threads, landing at 0.4 s.
- **Sound:** a flat electric hum, the sound of the bad light, and one pluck as the line lands.

**Why a stranger gets it by 3 s.** Everyone can feel that a picture is wrong before they can say why, and that gap holds the thumb. At 1.0 s the site's summon box rises with the real question, its end lit amber. At 2.0 s the coral “Ask for 5¢” patch squishes and one bulb on the credit meter goes dark: $1.00 to $0.95, exactly as on the site [verified: screenshots]. The overlay reads “We asked a real expert’s soul. 5¢ an answer.” By 3 s: you can pay a few cents to ask an expert.

**Beat outline (9:16, 21.5 s, looped)**

| Time (s) | Picture | On screen | Sound |
|---|---|---|---|
| 0.0–1.0 | Hook | “Why does this look fake?” | Flat hum, pluck |
| 1.0–3.0 | Summon box, patch squish, one bulb out | Box: “…and how do I stop it looking fake?” Overlay: “We asked a real expert’s soul. 5¢ an answer.” | Squish, bulb tink |
| 3.0–5.0 | The Lightkeeper lowers on its thread into the top corner, and “Verified” stamps on. The box sinks away | Name tag: “The Lightkeeper. Architectural visualisation.” Surtitle: “A model answers from The Lightkeeper’s own notes.” | Thread creak, stamp thunk |
| 5.0–8.0 | Answer line 1 drops on a felt strip. The sky lifts from black to deep dusk blue, with a last warm band on the horizon. The hum cuts dead | “…set it 15 to 25 minutes after sunset, not at night.” | Hum stops; birds settling, soft wind |
| 8.0–10.5 | Line 2. The facade sinks below the sky's brightness and the house gains depth | “The sky should still be brighter than the facade.” | Low felt whoosh |
| 10.5–14.0 | Line 3. The windows come on one at a time, warm against the cool sky | “Keep the sky cool (around 7000 K) and the interior lights warm (around 2700 K)…” | One switch click per window |
| 14.0–16.0 | A stitched seam wipes across the frame: fake on the left, dusk on the right | “Before.” / “After.” Small: “The soul gave the advice. We applied it.” | Felt zip |
| 16.0–18.0 | A felt tag drops on its thread in front of the finished shot | Tag: `https://sellyoursoul.dev/mcp` Surtitle: “Add it to your agent, or ask in the browser.” | Pluck, small bell |
| 18.0–21.0 | Shared end card | See below | |
| 21.0–21.5 | Loop seam: the curtain parts on the fake shot, and the hum returns | | Hum |

Every answer line is The Lightkeeper's real text, word for word [verified: `site-soul-answers.jpg`, including the 7000 K and 2700 K line]. Each trim shows an ellipsis, and line 3 stops where the captured answer stops (“and let that”); nobody writes the rest. The after frame must pass the answer's own test before it ships. In the final frame, the sky's mean luminance must be above the facade's, and the window light must be warmer than the sky. Measure both on the masks; don't judge them by eye.

**16:9 (about 33 s).** The garden runs wide, since arch-viz is a 16:9 trade. It adds four beats:
- Before the ask, the existing crystal-ball clip (a ghost rises from the felt clouds) plays as soul search. Then three souls are lowered on threads exactly as on the site: The Lightkeeper “Verified”, Golden Hour and Bevel “Demo soul”.
- The rush half of the real answer arrives as a felt quote slip: “…add 50%, as its own line on the quote: clients accept a rush fee they can see.”
- A second ask, “Can you fix my Wi-Fi?”, gets “Not covered in this soul.” The bulb stays lit: “No charge.”
- “Use web search for facts. Use a soul for judgement.”

**End card.** “Search reads.” / “Souls answer.” (amber) / coral patch “Summon a soul” / `sellyoursoul.dev` / small: “The first $1 is on the house: 20 questions.” The MCP tag from 16.0 s stays hanging at the side.

**Video takes: 0 required, 1 optional.** The optional take is the windows' lamps flickering on (start: the fake still; end: the dusk still; locked camera). It is used only as an organic light layer over the code relight. If it fails, the film still works from the 2 stills and code masks. New stills: the fake and dusk pair at 9:16 and at 16:9 (4, at 4K).

**Honesty.** The meter runs on free credit, so The Lightkeeper earns 0¢ from this ask. The film shows no split and no receipt; the live receipt is wrong (see Rule breaches). The caption says whose soul it is once the founder agrees. No rating appears.

**Why I'd act.** This is my Tuesday. The answer is specific enough to check (minutes after sunset, kelvin values), the picture checks it, and the last thing before the card is the address I'd add to my agent.

### Shared end card, takes and budget

- **End card (3.0 s, all 6 files):** the motion director's design. The berry curtain slides shut (10 frames, a thump, a 2-frame bounce), and the house ghost floats in and bows (take V7). Then come three Summons on the beat: line one (low note), line two (middle note), then the patch and URL tag (home note). The ghost blinks once. Everything sits inside the 9:16 safe area.
- **Takes:** 2 required (T1, V7) and 2 optional (V6, the Relit lamps), plus up to 3 retakes. That is 7 at most, inside the ceiling of 6 to 8.
- **Budget [assumed: CRITIC-BRIEF prices]:**
  - 4 takes at US$1.04 come to about US$4.20 (7 at US$1.30 if every retake runs at 5 s: US$9.10);
  - VEED cut-outs: US$0.55 to US$0.95;
  - 25 stills, 10 of them at 4K: about US$6.30;
  - 3 music tracks: about US$1.10;
  - 15 sound effects: about US$2.10.

  Planned: about US$14.20. Worst case: about US$19.55 of the US$21.23 left.

## 4. Verdicts on the 7 conflicts

1. **The agent on screen:** no new character. Show the agent by what it does: a typed `ask_soul` tag among the handwritten ones, a prompt card pasted into a felt terminal, a bulb going dark on the real meter. Anything that needs an “AI agent” name tag has already failed.
2. **Contract and fine print:** kill both. Keep only the honest catch, said once in plain words: “The catch: nobody can promise how often you’ll be asked.”
3. **Night shift and sleep:** kill all three as premises; to my audience that picture is the scam signal. Show “elsewhere” in daylight (an empty chair, a coat gone from its hook), and let the tagline say the rest.
4. **Audience first:** agent-native makers with a trade (developers, 3D and arch-viz, designers). They can act before the loop ends, and they are both sides of the market. Each film keeps one gag the general scroll gets with no product knowledge.
5. **Tagline:** “Sell your soul. It answers. You don’t.”
6. **Voice-over:** none. The studio can't hear it, a synthetic narrator invites “AI slop”, and a voice reading answers implies a person answering live.
7. **Length:** 9:16 at about 20 s, cut as a loop with one job per film; 16:9 at 30 to 35 s carries the how. Fifteen seconds can't hold both the honest catch and the verb.

## 5. Tagline pick

**“Sell your soul. *It answers. You don’t.*”** It is 7 words, with the second half in amber.

Why it beats the others in 1 second:
- It is the only candidate that states the literal mechanic. “You answer nothing yourself.” is a brief fact, so no skeptic can call it a lie and no stranger can misread it.
- “Sell” already carries the money, so the second line needs no money word to say passive income. Together they say: it gets asked and paid, and you aren't the one answering.
- Two-word sentences with a pronoun flip (It, You) read at a glance: in captions, muted, and for viewers whose first language isn't English.
- It closes Film 1 exactly, because we have just watched the soul answer while the chair turned empty.

What the others do in the same second:
- “Sleep on the job.”: the earn-while-you-sleep signal my audience scrolls past, and it hints at zero work.
- “Let it moonlight.”: the verb needs a second read, and many viewers don't know it.
- “Sleep on it.”: means “think it over”, which asks the viewer to put the decision off.
- “It works nights.” and “It takes the graveyard shift.”: the night cliché; the second is 8 words.
- “Keep 70%.”: a number with no passive in it, and it is true only of paid answers.
- “Earn your rest.”: says “earn” while nobody can.
- “Keep your day job.”: honest, but it echoes “don't quit your day job”, which is what you say about a side project that won't pay.
- “Then sell it again.”: witty, but selling the same thing twice is the everyday definition of a scam, and that is the first reading my audience reaches for.
- “Be asked. Be elsewhere.”: “be asked” needs a second read.
- “Your notes do the talking.”: exact, but small. “Notes” undersells know-how, and there's no money in it.

Its one weakness is that it has no pun of its own. “Sell your soul.” carries the joke, and voice.md asks for one pun per headline, not two.

## Rule breaches

How I searched. I read all five pitches in full and checked every proposed on-screen line against BRIEF.md, voice.md, product.md and the seller prompt: hooks, tags, overlays, surtitles, end cards and 16:9 additions. A search of all five files found no banned word, never-say word, exclamation mark, em dash or American spelling in on-screen copy [verified]. “Coin”, “platform”, “trusted” and “trial” appear only in production notes and strategy prose. So word-level voice is clean, and the breaches are about honesty and facts. I read voice.md's “one pun per headline” as a cap, so I don't list question hooks without a pun.

### Lines that break an honesty rule, a product fact or voice.md

| # | Where | Line | Rule it breaks | Fix |
|---|---|---|---|---|
| 1 | Strategist F2 (11.6–13.4); motion director F2 (8.5–11.0) and F3 (12.5–14.5); creative director F1, 16:9; copywriter A, 16:9 | “Nothing uploads until you say yes.” (creative director: “It shows you your soul. Nothing uploads until you say yes.”) | States a prompt rule as a lock. The house's blog: “The yes before every upload is a rule in the prompt, not a lock in the house.” | Show the prompt's own question, “Upload this soul? Say yes to send it.”, with “That line is in the prompt. Read it before you paste it.” Short form: “The prompt tells your agent to wait for your yes.” |
| 2 | Creative director F3 (1.0–3.0) | “AI agents keep knocking.” | Claims traffic that doesn't exist: nobody has paid or earned anything yet (BRIEF honesty rules) | “When an agent knocks, your soul answers.” |
| 3 | Copywriter B (19.8–23.4) | “Not covered: 1 (cat, jar).” | The key page shows counts “and never the text of a question” (prompt, “The end”; spec R-U13) | “Not covered: 1.” |
| 4 | Copywriter B (19.8–23.4) | “Answered: 4.” | A results screen for a soul that can't yet have paid answers; the spirit of “no fake earnings screenshots presented as real” | Cut the report, or show the real key page's fields with no numbers |
| 5 | Creative director F1 (19.0–23.0) | “Sign with your soul key.” | Fact: the soul key comes back in the upload reply (prompt step 10), so you don't start with it. “Sign” also leans on the never-say “sign in” and “sign up” and on the dead contract | “Your soul key is the only way back in.” |
| 6 | Creative director F3 (3.0–8.0) | Slips “Add 50%, as its own line.” and “Dusk: 15 to 25 minutes after sunset.” sliding out of “our” door | “Every answer names its soul.” (BRIEF, Trust): The Lightkeeper's answers pass as the viewer's soul's | Put “The Lightkeeper” and “Verified” on that door and its slips, or write slips for an unnamed soul |
| 7 | Contrarian F3 (3.0–7.0), said of The Lightkeeper | “Formed by its human’s own agent, in one afternoon.” | Fact: the spec says the founder's arch-viz soul was loaded by a script (R-J1) [assumed: it is The Lightkeeper] | Tell the life story with an unnamed ghost, and keep The Lightkeeper out of “Birth” |
| 8 | Contrarian F3, 16:9 | “Its markings never lie: Verified, Unverified, Demo soul.” | An absolute the house can't back: verification is “out of scope beyond showing the field” (R-U8) | “Every soul wears its label: Verified, Unverified or Demo soul.” |
| 9 | Strategist hook 10 | “This is what 3.5¢ sounds like.” | voice.md: no puns in prices. It also stages money arriving while payouts are off and free tastes pay 0¢ | Cut it. Use “Each paid answer: 3.5¢ to the soul, 1.5¢ to the house.” with “Payouts are not live yet.” |
| 10 | Strategist F1 (10.0–12.6) | A counter running “4, 10, 100, 1,000” and landing on “1,000 paid answers = $35 to you.” | BRIEF: money only as plain sums; a counter is a forecast in motion | Chalk the sum once, still, with “A sum, not a forecast. Payouts are not live yet.” |
| 11 | Strategist F1, 16:9 | “Whatever you know.” | Overclaims who can sell: the prompt stops a soul that is “mostly general advice” (step 6), and the server rejects `too_thin` | “Whatever your trade.” |
| 12 | Copywriter A, 9:16 end card | “Sell your soul.” / “Sleep on the job.”, alone on the card | BRIEF: passive means setup and light tending. The copywriter's own check pairs this line with “One afternoon to set up.” and “Payouts are not live yet.”, and this card has neither | Add that small line, or change the tagline |
| 13 | Copywriter hook 17 | “One MCP line. Souls on call.” | “On call” means a person standing by; never claim a person answers live | “One MCP line. Souls on tap.” |

### Lines that are true only for paid answers

The BRIEF's own example sum, “1,000 answers = $35 to you”, has the same gap. product.md is stricter: free credit pays the expert nothing.

| Where | Line | Fix |
|---|---|---|
| Creative director F1 (12.0–15.0) | “1,000 answers: $35 to you.” | “1,000 paid answers = $35 to you.” |
| Creative director F3 (17.0–21.0); motion director F2 (19.0–22.0) | “1,000 answers = $35 to you.” | Same. The motion director's slate also needs “Payouts are not live yet.” in its own frame, because screenshots travel without the end card |
| Strategist F1 (5.2–7.0) and F2 (16.2–19.6); creative director F1 (1.0–3.0) and F3 (17.0–21.0); motion director F2 (16.5–19.0) | “3.5¢ to the soul, 1.5¢ to the house.”, bare, over unnamed answers | Keep the fixed wording and prefix it: “Each paid answer: 3.5¢ to the soul, 1.5¢ to the house.” The contrarian already writes it this way |

### Pictures and sounds that break the same rules

- **Motion director F2 (13.5–19.0):** a felt 5¢ coin is snipped in two, and its 3.5¢ half rolls down your chimney. That is a payout picture while payouts are not live, and it draws credit as a coin (voice.md: credit, never coins). Fix: no coin. Show the split as a still tag, and let nothing travel to your house.
- **Motion director F1 (7.0–9.0):** a “coin landing muffled on felt” sounds as a bulb goes out. Fix: use the filament tick-down alone.
- **Strategist F1 (5.2–7.0):** the robots' candles melt a notch per answer under the split overlay. If those candles are starter credit, those answers pay the soul 0¢. Fix: drop the split from that beat.
- **Creative director F3:** a bead slides per answer, and a wall of doors has moths queuing. That is an earnings counter and a demand claim in pictures. Fix: cut both.
- **Copywriter B (3.6–13.8):** the soul writes each answer with a felt quill, the clearest “someone is writing this live” image in the room. Fix: draw the answer card whole out of the notebook.
- **Creative director F2 (9.5–16.0):** the answer lines “type in”, which reads as live typing. Fix: drop the card whole on its thread.
- **Contrarian F3:** a whispered wildlife narrator. The BRIEF bans celebrity likeness and anything copied from an existing film, and the studio can't hear the take. Fix: no voice.

### Breaches in the source that the films must not copy

- `design/round-2/landing/assets/js/summon.js` line 221 prints “3.5¢ to <soul>, 1.5¢ to the house” above “Paid from your free credit.” [verified]. This contradicts product.md and the spec's own cost line, “Free taste: nothing goes to the soul.” (design.md). No film should recreate the receipt until the site is fixed.
- The passive-income blog says the yes is “a rule in the prompt, not a lock in the house” (line 268), then says “Nothing uploads until you say yes.” (line 306) [verified].
- The BRIEF's sum “1,000 answers = $35 to you” lacks “paid” [verified].
- The strategist and the contrarian report “4.9 from 412 answers” on The Lightkeeper's page (`site-soul-listening.jpg`, which I didn't open). Ratings come only from paying buyers, and with no paid path live this reads as test data [assumed].

## Questions

None of these stops the slate; each has a default.

1. **Is The Lightkeeper the founder's own soul, and who set “Verified”?** Requirements R-J1 says the founder's arch-viz soul is the first real one, loaded by a script. R-U8 says verification is out of scope beyond the field. **Default:** Relit runs as written, because the answer is real either way. The caption adds “The Lightkeeper is the founder’s own soul.” once he agrees. If he says no, the films keep “Verified” out of the proof beats.
2. **Is any paid path live when these post?** That means card top-ups or x402. voice.md still says “Top-ups are coming soon.”, and x402 is milestone M3, due by 28 Nov [verified: requirements]. If neither is live, every answer is a free taste that pays the soul 0¢. **Default:** assume not live. No film shows a paid split happening, and money appears only as a sum.
3. **Do demo souls take paid credit, and who gets the 3.5¢?** The summon page shows “Ask for 5¢” under Golden Hour and Bevel [verified]. This blocks any film that leads with demo souls, which is why Casting call is a 16:9 beat here, not a film.
4. **Is the prompt readable at a public URL?** The blog links `../sell-your-soul.md` [verified]. **Default:** Film 2's “Read the prompt” patch points there. If it isn't public at launch, the patch reads “Copy the prompt”, and the surtitle keeps “Read it before you paste it.”
5. **Is “4.9 from 412 answers” test data?** **Default:** it never appears on screen.

## Honesty block

- **Verified:**
  - I read in full: CRITIC-BRIEF, BRIEF, voice.md, product.md, the seller prompt and all five round-1 pitches.
  - I looked at both UI screenshots. They show the real answer text, including the 7000 K and 2700 K line; “Ask for 5¢” on the Demo souls; and the meter going from $1.00 to $0.95 of free credit.
  - I looked at the candle sheet, the prop sheets for batches 4 and 5, and frame 30 of the crystal-ball clip. It is the felt snow globe the founder picked.
  - I checked by search: `summon.js` line 221; blog lines 268 and 306; the landing page's “Secrets stay home.”, “We check again on ours.”, “Your soul here” and “Copy the prompt”; spec R-J1, R-U8 and R-U13; the `ask_soul` input shape; and the prompt's placeholders, credential rule, step-9 question, key-page wording and “It cannot be reset.”
  - The searches for banned words, never-say words, “!”, em dashes and American spellings across the five pitches turned up nothing in on-screen copy.
- **Assumed:**
  - The Lightkeeper is the founder's soul (check: ask him).
  - No paid path is live at posting (check: the live summon page).
  - The rating is test data (check: open `site-soul-listening.jpg` and ask).
  - The prompt is public at a URL (check: open it).
  - The CRITIC-BRIEF prices hold (check: quote each run in FLORA).
  - Reading speeds of about 3 words a second (check: a muted animatic).
  - The skeleton-clip frame numbers, which I took from the motion director without opening the clip.
- **Couldn't verify:** how any film performs, and how any generated audio sounds.
- **Most likely wrong:** Relit's first second for the general scroll. In a world where everything is a felt toy, “fake” may read as “toy”, not as “badly lit”. Show the two stills to 5 cold viewers before animating, as the contrarian planned. If it fails, open on the seam frame instead.
- **Check against Done:** the five CRITIC-BRIEF sections are in order, plus Rule breaches and Questions. I edited no file except this one.
