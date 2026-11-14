# Round 1: motion director

**Done =** this file holds (1) a one-page visual language with one signature move, (2) three craft-led films with hooks, timecoded 9:16 shot lists, 16:9 staging, screenshot moments, end cards and self-scores, (3) a production plan split into code, FLORA stills and at most 12 AI takes. Everything is checked against the brief's honesty, voice and Kiro-distance rules. Open points are under Questions.

**The pitch.** Three films from one tiny theatre, each built on its own craft: **Thread** for buyers (*Soul search*), **Light** for sellers (*Night shift*) and **Stitch** for trust (*Unpicked*). They are shot, not slid. Puppets step at 12 fps, the rig moves at 24, every light has a source you can see, and every word is a felt object that arrives on a thread. All three end with the same move, **The Summon**: three felt tags drop on threads and pluck three notes, one for each syllable of "Sell your soul". Most shots are code built on art we already have. Six AI takes (twelve at most) cover the puppet performances that code can't do.

---

## 1. Visual language (one page)

**The rule:** shot, not slid. If a hand would move it, it steps on twos (12 fps). If the rig moves it, it steps on ones (24 fps). Light flickers on ones. Nothing is smooth, interpolated or motion-blurred.

| Topic | How the films look and move |
|---|---|
| **Frame rate** | Master and deliver at 24 fps, so a 12 fps pose lasts exactly 2 frames (30 fps would judder). Puppets, hung props, arriving type and AI takes run on twos. Physics runs at 120 Hz (the site's step) and is sampled every second frame. Camera, focus, flames and bulbs run on ones. Fast hits (a thread stop, a stamp, a slam) go on ones for 3 to 6 frames, then back to twos. There is no motion blur anywhere: a fast move gets one stretched "smear" pose instead. |
| **Boil** | Holds are never dead. In close-ups, each still cycles through 3 "boil twins" on twos. These are no-change Nano Banana Pro edits that re-render the felt fibres in place with no shift (logged edits behaved this way; one US$0.18 test confirms it for a no-change edit). All three share one alpha, so the fibres crawl but the outline doesn't. Wide shots get a code boil instead: 0.5 px of noise and ±0.4% exposure per pose. |
| **Replacement** | Pose kits come from inpainting one base render: the arm at rest, half-raised and raised, and the mouth open, closed and "o". Each pose must match the base body closely (IoU at least 0.99) and swaps on twos with one in-between. Eyes stay in code (EyeRig). A blink is 3 poses, so 6 frames. Breath, float and squish use the site's own numbers. |
| **Threads and rigs** | Everything in the air hangs on a visible cream thread that runs out of the top of frame. The one exception is the house ghost, the theatre's one real ghost, who needs no thread. Souls hang from the brass fly bar and swing with the site's pendulum, so the films and the site swing the same way. The rig is shown on purpose: a pulley squeaks, and a felt sandbag rises as a soul comes down. A taut thread vibrates by switching between two bowed positions on ones. |
| **Practical light** | Every light has a source in frame: the lantern, the 20-bulb credit meter, the theatre marquee, windows, the glow in the jar, a hung spot. Flicker uses the site's 2.2, 7.3 and 13.1 Hz sines, and it relights each cut-out inside its alpha. Bulbs go out like filaments: 3 frames down, then 8 frames to dark, shifting towards orange. A lighting change is a registered "change only the light" edit of the same plate, cross-faded on ones. That makes it a real lighting pass, not a grade. The renders are lit warm from the left with a lilac rim from the right, so we never mirror a render. |
| **Depth and scale** | Imagine a 60 cm set, 12 cm ghosts and a 50 mm lens at about f/5.6. Focus is on the eyes, and anything one ghost-width behind goes soft. Blur comes from each layer's depth, never from a tilt-shift band. Focus pulls take 8 to 14 frames with a small overshoot. Bokeh is round, with no fringes and no streaks. Scale cues: visible fibres, pins with coral heads holding the backdrop, wood grain on the stage, a cotton reel in the wings. Grain sits at 5 to 8% and refreshes on ones. |
| **Felt and stitch** | Everything drawn in code is felt: about 2 px of edge displacement, a felt texture, a 2 to 4 px side wall, a contact shadow and an inset running stitch (the site's 2.4/6/6 scaled ×1.5 at 1080). Each stitch is a slightly jittered capsule with a highlight. Sewing on works like this: a brass needle leads, one stitch appears every 2 frames, and each is pulled tight 2 frames later. |
| **Type** | Type is a prop. It arrives, lands, and never moves again (the site's own rule). Headlines (Jolly Lodger, cut from felt) are lowered one word at a time on threads, and leave the same way, hoisted out. Short words and placeholders are embroidered. Labels ("Demo soul", "Verified") are stamped on ones. Sums are chalked on a slate. The URL is stitched in monospace on a felt tag. Captions (Nunito 800) hang on a felt surtitle strip, like the surtitles in an opera house, inside the 9:16 safe area (about x 64 to 936, y 240 to 1420). Each caption holds for at least 0.4 s plus 0.3 s per word. |
| **Transitions** | Every film closes with the curtain: berry felt slides shut in 10 frames on ones, with a thump and a 2-frame bounce. Inside a film, the default is to hoist things out and drop things in on threads. Each film adds at most two more: the stitch wipe (Film 3), the felt tear along a perforated seam (Film 2, night to dawn), and a stop-motion rewind on ones (Film 2's flashback). |
| **Camera** | A motion-control rig on a tabletop. The camera is locked off by default. When it moves, it pushes in slowly, rises or falls along a thread, or trucks once along the rail, always with eased moves on ones: never handheld, never a drone swoop. Lenses are 35 to 85 mm. The camera sits at ghost eye level, with one top-down view looking down the threads from the fly loft. A character looks into the lens within the first second. |
| **Colour script** | **Film 1:** a cold web (night-deep, lilac #b6a9c9 web, cream-deep pages), then a warm spot (cream and amber on night, mint for Verified), then the berry curtain. **Film 2:** golden afternoon, then dusk 20 minutes after sunset (sky brighter than the house front, The Lightkeeper's own rule), then night-deep with an amber marquee and one coral coin, then lilac dawn, then berry. **Film 3:** cream daylight with coral thread as the only strong colour (names sewn in coral, placeholders in muted ink), then the amber jar, then the theatre door at night, then berry. |
| **Sound hits** | The music runs at 120 BPM, so a beat is exactly 12 frames and animation on twos shares the music's grid. Every thread stop is one pizzicato note plus a felt "thup". Stamps fall on eighths. Bulbs "tink" and tick down. Coins land muffled on felt. Snips, thread pulls and needle "tuk"s are close-miked. Pulleys squeak on the first frame of a truck. The lantern's hum follows its flicker. The instruments are pizzicato strings, celesta and music box, and a felt-hammer piano. There is no voice-over: answers stay as text, because a voice would suggest a person answering live. Each film has one near-silence (4 to 8 frames) just before its payoff. |
| **Kiro distance** | Pull hues between 250° and 312° towards plum (the site's own step). Check the closet's orchid inner door and Easing's ribbon on a phone. Use Kerning's files with the coral swatch. Never backlight a ghost into a flat shape, never cast a ghost's shadow on the curtain (a shadow puppet is the forbidden silhouette), never let defocus turn a ghost into a white blob, and never frame a ghost in a rounded square. |

### The signature move: The Summon

A felt object drops into frame on its thread, stops dead and plucks a note.

- **Frames 1 to 5**, on ones: it falls in from out of frame, speeding up. Frame 5 is a stretched smear (110 × 93%).
- **Frame 6:** the thread snaps taut, the object overshoots by 3% and squashes (104 × 94%), and one pizzicato note lands.
- **Frames 6 to 17:** the thread vibrates (two bowed positions on ones, decaying from 6 px), and a highlight runs up it.
- **From frame 8:** it settles on the site's pendulum, on twos.

Every headline in every hook arrives this way, so The Summon appears in the first second of all three films. Every film also ends with it three times on the beat: headline line one, line two, then the URL tag, played low, middle, home, one note for each syllable of "Sell your soul". The reasons it is the one: summoning is the product's own verb, the site already moves this way, it reads with the sound off and at thumbnail size, and code makes it perfect every time.

---

## 2. Three films

All six files: 24 fps; captions on the felt surtitle strip, burned in; no voice-over; times in seconds.

### Film 1: Soul search (Thread)

**Logline.** A felt spider is drowning in a web of pages when a soul drops through it on a thread with an actual answer. Web search reads websites. Soul search consults people.

**For** people who run agents, developers, the curious scroll. **Length** 26.5 s (16:9 about 28 s). **Art:** existing Lightkeeper, 12 souls, prop-soul-paper; new spider (3 poses), Lightkeeper kit, shared kit. **Takes:** V1, plus V2 if wanted.

**Hook (0.0 to 1.0)**
- **Picture:** an extreme close-up in the upper middle of frame. A felt spider hangs upside down on its thread, holding a tiny brass magnifier to a felt page, and one bead eye is hugely magnified in the lens. Behind it, out of focus, a web of cream thread is packed with tiny felt pages. Frame 1 is already the full picture: no black, no fade.
- **Motion:** on frame 4 the spider drops 18% of the frame on its thread (The Summon). The giant eye blinks at 0.7.
- **Text:** "Web search reads websites." Felt letters on threads land at 0.5, with "websites." in amber.
- **Sound:** a low cello pluck as it stops, a dry flutter of felt pages, tiny leg taps.

**1 to 3 s comprehension**
- **1.0:** a felt question card drops beside the spider: "Dusk render in 3 days. What do I charge?" The spider flips pages in a panic, and three of them flash "€200?", "€3,000?" and "It depends." It ends up tangled upside down.
- **2.2:** 4 frames of near-silence. Then The Lightkeeper crashes down through the web on its thread. Six strands snap as a falling six-note pizzicato run, pages rain down, and it lands in a spotlight, squashes and looks into the lens.
- **2.6:** line one is hoisted out and "Soul search consults people." comes down. The surtitle reads: "AI agents ask a real expert's know-how. 5¢ an answer."

| TC | Shot, framing | Motion | Type | Sound |
|---|---|---|---|---|
| 0.0–2.2 | **1.1 The web.** ECU of the spider in the upper middle; the web of pages out of focus behind | The Summon on frame 4; 3% push-in on ones; code eye blinks at 0.7 inside a lens shader; question card drops at 1.0; panic flip 1.2–2.0 (poses B and C on twos, pages fly out with physics) | "Web search reads websites." (0.5); card: "Dusk render in 3 days. What do I charge?"; three pages flash "€200?", "€3,000?", "It depends." | low pluck, page flutter, leg taps |
| 2.2–3.0 | **1.2 The crash.** Same set; camera drops 8% to follow the fall | Near-silence, then The Lightkeeper falls through the web (verlet strands snap), lands in the spot, squashes, "o" mouth, eyes to the lens, blinks | Line one hoisted out; "Soul search consults people." lands 2.6 | six-note falling pluck run, felt whump, spotlight clunk |
| 3.0–7.0 | **1.3 The answer.** MCU of The Lightkeeper in the bottom third; the answer card is lowered on two threads into the top half | Name tag drops at 3.0; "Verified" stamped at 3.4; card lands at 4.0; a coral stitch sews itself under "add 50%" (4.6–5.2); focus pulls from ghost to card | Tag: "The Lightkeeper. Architectural visualisation."; card: the site's real answer, first sentences, word for word; surtitles 2.6–6.0 "AI agents ask a real expert's know-how. 5¢ an answer." / 6.0–9.0 "A model answers from The Lightkeeper's own notes." | pluck, stamp thunk, needle tuk; music comes in at 120 BPM |
| 7.0–9.0 | **1.4 The meter.** CU of the 20-bulb credit meter across the lower middle | The 20th bulb goes out at 7.5; a felt split-flap turns from $1.00 to $0.95 at 7.8 | "$0.95" on the plinth | bulb tink, filament tick-down, coin landing muffled on felt |
| 9.0–12.5 | **1.5 Not covered.** MS of The Lightkeeper | A second card drops at 9.0; The Lightkeeper shakes its head kindly (V1); a tag drops at 11.0; cut to the meter at 11.6, where the 19th bulb flickers and stays lit | card: "How do I fix a leaking boiler?"; tag: "Not covered in this soul."; surtitle 10.0–12.5: "Not covered? It says so, and charges nothing." | pluck, two-note pizzicato "nuh-uh", bulb buzz |
| 12.5–17.0 | **1.6 The rail.** Camera rises up the thread to the brass fly bar, then trucks right along the 12 souls | The souls swing as the camera trucks (site physics); from 13.5 an amber "Demo soul" stamp thumps one tag per eighth note, 11 tags in 2.75 s; The Lightkeeper's mint "Verified" glints | "Meet the souls. They don't bite." (12.8); surtitle 13.5–17.0: "Demo souls are understudies, standing in for real experts." | pulley squeak, 11 stamps on eighths over a rising pizzicato line |
| 17.0–20.0 | **1.7 Facts.** MS of the spider, untangled, mending its web | It reads a page that says "Sunset: 16:12" and bobs, pleased | surtitle: "Use web search for facts. Ask a soul for judgement." | celesta only, leg taps |
| 20.0–23.0 | **1.8 For agents.** CU of the amber felt cursor on a long night-felt ribbon | It types `https://sellyoursoul.dev/mcp`, one stitched tile every two frames | the URL; surtitle: "Add one address to your agent." | muffled typewriter taps, a small bell |
| 23.0–26.0 | **1.9 End card** (shared, below) | Curtain, bow, three Summons | "Search reads. Souls answer." + `sellyoursoul.dev` + "First $1 on the house: 20 questions." | swish, thump, near-silence, three plucks |
| 26.0–26.5 | **1.10 Loop** | The curtain parts on the hook frame | | pluck |

**16:9 staging.** The full proscenium, split down the middle. The web fills stage left in cold light, and an empty spotlight waits stage right. The Lightkeeper crashes through the right edge of the web into that spot, so web against soul becomes one left-to-right picture instead of a sequence. The 20 credit bulbs become the stage's footlights along the bottom edge, so paying for an answer dims one footlight. The rail is one wide frame showing all 12 souls with no truck, and the stamp run sweeps across it from left to right like a wave. Surtitles hang above the proscenium, where opera houses put them. Headlines sit in whichever half of the stage is free. The 16:9 cut has room for two extra beats: "Or ask in the browser." and a 1.5 s look at the real answer card and meter, recreated from the site.

**Screenshot moment (2.4 s).** The Lightkeeper mid-crash: strands snapping, pages in the air, the spider tangled upside down with its giant magnified eye, the spot just switching on below.

**End card.** "Search reads. Souls answer." in cream and amber. The URL tag drops on the third beat, with "First $1 on the house: 20 questions." in Nunito below it, and the house ghost bows in front of the curtain.

**Scores.** Hook 8 · 3-s clarity 7 · Retention 8 · Shareability 7 · Craft 9 · Brand fit 9 · Honesty 8.

**Honesty.** The lead is the only verified soul, with its real answer from the site, quoted rather than rewritten (the question card paraphrases the real question). The meter behaves as the real one does (20 bulbs, $1.00 to $0.95). A not-covered question costs nothing. All 11 demo souls are stamped on screen, and the model-not-a-person line is on screen while the answer is. **Weak spot:** a spider leads the first second, and the brand ghost only arrives at 2.2 s. "Consults people" is the founder's line, and a literal-minded critic may push back on it; the surtitle states the exact mechanism.

---

### Film 2: Night shift (Light)

**Logline.** Your soul pops out of your chimney, climbs one thread to the theatre on the hill and clocks in for the night. One afternoon earlier, your agent built it. From dusk, agents can ask it things at 5¢ an answer while your windows go dark.

**For** freelancers and specialists, and anyone who rolls their eyes at "passive". **Length** 29.0 s (16:9 the same). **Art:** new house (3 light passes), window interior, theatre (3 passes), night-shift soul, time clock, moon and sun, slate, coin, scissors, cursor. **Takes:** V3, V4.

**Hook (0.0 to 1.0)**
- **Picture:** a close-up at dusk. A tiny felt timber house with two amber windows, its chimney centre frame, and a felt smoke puff already in the air on frame 1.
- **Motion:** from 0.1 to 0.5, pop: a small cream felt ghost in a mustard night-watch cap squeezes out of the chimney like a cork (three squash-and-stretch poses and one smear, masked by the chimney rim). It looks into the lens at 0.6, and at 0.8 it is yanked up a single thread and out of the top of frame.
- **Text:** "Sell your soul." is lowered on threads and lands at 0.5.
- **Sound:** a cork pop muffled by felt, a rising pizzicato glissando as it zips up, a creak.

**1 to 3 s comprehension**
- **1.0:** the camera pulls back and tilts up to show the whole hill: your house at the bottom, the theatre at the top with its marquee bulbs popping on one per eighth note, and the soul riding the thread up to it. The surtitle reads: "AI agents pay 5¢ to ask what you know."
- **2.2:** a time card drops on a thread into a brass time clock. Ka-chunk: it is stamped with a felt moon. "It works nights." completes the headline.

| TC | Shot, framing | Motion | Type | Sound |
|---|---|---|---|---|
| 0.0–1.0 | **2.1 Chimney pop.** CU of the house, chimney in the centre | Pop (3 poses and a smear), eyes to the lens, yanked up the thread | "Sell your soul." (0.5) | pop, glissando, creak |
| 1.0–2.0 | **2.2 The hill.** Camera pulls back and tilts up on ones to the full vertical diorama | Marquee bulbs pop on one per eighth; the soul rides up the thread and slips in at the stage door | surtitle 1.0–4.0: "AI agents pay 5¢ to ask what you know." | bulb tinks, thread zip |
| 2.0–4.0 | **2.3 Clock in.** CU of the brass time clock beside the stage door | Card drops (Summon) at 2.2, ka-chunk at 2.4, a felt moon is stamped; the soul salutes (a 2-frame pose swap) and goes in | "It works nights." (2.4) | pluck, ka-chunk, small bell |
| 4.0–5.5 | **2.4 Rewind.** WS of the diorama | Stop-motion rewind on ones: the soul zips back down into the chimney, the bulbs pop off in reverse, the sun is hoisted back up on its thread, and the light passes run from dusk back to afternoon | a felt card drops: "One afternoon earlier." | plucks played backwards, a clock ticking backwards |
| 5.5–11.0 | **2.5 The afternoon.** MCU through your window: a felt desk, felt notes, the amber cursor | Sunlight crosses the desk (light passes) over four beats: the cursor knocks on the notes (tag: "May I read?"); a seam ripper snips a name out and a patch lands; three "?" tags drop; a felt page `soul.md` rises and a coral "Yes" patch squishes | surtitles 5.5–8.5 "It asks first, and strips names and keys at home." / 8.5–11.0 "Nothing uploads until you say yes." | knock, snik, three plucks, patch "pff" |
| 11.0–13.5 | **2.6 Dusk.** WS of the diorama | The sun is lowered behind the hill on its thread; the moon is flown in (Summon); the light shifts to dusk; your window clicks off; the house ghost lifts his lantern (V4) and the marquee lights up | surtitle: "You stop for the night. Your soul doesn't." | lamp click, moon pluck, lantern whoosh |
| 13.5–19.0 | **2.7 One question.** MS through the theatre's open stage door, the soul in its spot; your dark house small at the bottom | A card with one sewn "?" rides up the thread from the bottom right; the soul reads it, flips through its felt notebook and sends an answer card down; a felt 5¢ coin rides up; felt scissors snip it along its stitched seam; the 3.5¢ piece rolls down the thread and drops down your chimney; the 1.5¢ piece drops into the house's box and the marquee brightens a shade | surtitles 13.5–16.5 "An agent asks. A model answers from your notes." / 16.5–19.0 "3.5¢ to the soul, 1.5¢ to the house." | zip, page flips, near-silence, snip, coin rolling on the thread, chimney clink, marquee hum |
| 19.0–22.0 | **2.8 The sums.** CU of a slate hung beside the time clock | Chalk writes on in stroke order, on twos | slate: "1,000 answers = $35 to you." then, smaller, "Sums, not forecasts." | soft chalk, one music-box note per line |
| 22.0–23.0 | **2.9 Dawn.** WS of the diorama | Felt tear: the night tears away along a stitched perforation onto a lilac dawn; the moon is hoisted out; your window lights up | | felt tear, a turn in the music box |
| 23.0–25.5 | **2.10 Light tending.** MS of the soul at the stage door, your house below | The soul stretches and yawns (V3); a new felt page rides up the thread from your house | surtitle: "Your agent can keep it up to date." | sleepy breath (no voice), thread zip, a distant kettle |
| 25.5–28.5 | **2.11 End card** (shared) | | "Sell your soul. It works nights." + `sellyoursoul.dev` + small "Payouts are not live yet." | three plucks |
| 28.5–29.0 | **2.12 Loop** | The curtain parts on dusk; the chimney puffs | | |

**16:9 staging.** The hill turns on its side. Your house sits on the left and the theatre on a hill on the right, and the thread between them sags like a washing line. That sag is why the coins roll home, so the physics does the explaining. The afternoon sun crosses the whole width, so the light change is a real time-lapse arc. From 4.0 to the end card the camera stays locked off, apart from two push-ins (the time clock and the slate). The afternoon plays out inside your window on the left third while the theatre waits, dark, on the right.

**Screenshot moment (about 17.5 s).** The night diorama: the moon on its thread, the marquee blazing, your house dark, and the 3.5¢ half of the coin halfway down the thread.

**End card.** "Sell your soul. It works nights." This is a tagline candidate for the copywriter: the film shows a night shift, not money. Under it, the URL and "Payouts are not live yet." until payouts are live.

**Scores.** Hook 8 · 3-s clarity 6 · Retention 7 · Shareability 6 · Craft 10 · Brand fit 9 · Honesty 7.

**Honesty.** The afternoon of setup is on screen, and so is the light tending. There is exactly one question and one coin, never a stream. The split uses the fixed words. The sum is chalked on a slate with "Sums, not forecasts." "Payouts are not live yet." stays until it isn't true, and "A model answers from your notes." is on screen. The felt coin is only a prop for one 5¢ payment: no on-screen word ever says "coins", and credit is only ever called credit. **Weak spot:** this is the film with the most beats, and the rewind can read as a riddle at first viewing. "It works nights" could also be heard as income while you sleep, which is why no total, balance or person ever appears.

---

### Film 3: Unpicked (Stitch)

**Logline.** Every closet has skeletons. Your agent asks first, unpicks the names, emails and keys from your notes stitch by stitch, and seals the know-how in a jar. The skeleton stays home.

**For** anyone wary of "sell your soul", and developers who know what is in their session histories. **Length** 29.5 s (16:9 about 31 s). **Art:** the existing skeleton clips (opening and exit), prop-soul-paper, jar body, lid and sealed jar, soul door and key; new macro page plate, seam ripper, needle, page roll states, calm-peek skeleton. **Takes:** V5, V6.

**Hook (0.0 to 1.0)**
- **Picture:** a medium shot in warm daylight. The dusky felt wardrobe stands on a cream felt floor. Frame 1 is clip frame 9: the right door already cracking open, with a bony hand on its edge.
- **Motion:** the door snaps open (clip frames 9 to 16 played on ones, 0.33 s), the skeleton peeks for 4 frames, then snaps into "shh" (frames 33 to 40 on ones) at 0.75.
- **Text:** "Every closet has skeletons." is lowered into the top third and lands at 0.4.
- **Sound:** a short creak, a breathy "shhh" at 0.75, a low pluck as the line lands.

**1 to 3 s comprehension**
- **1.0:** your notes drop on a thread in front of the wardrobe. They are sewn with lines such as "Client: M. Pellworth", "m@pellworth.example" and "Key: ••••••", next to know-how lines. The skull turns to read them.
- **2.0:** "Secrets stay home." comes down. From 1.5 the surtitle reads: "AI agents pay 5¢ an answer for your know-how."

| TC | Shot, framing | Motion | Type | Sound |
|---|---|---|---|---|
| 0.0–1.0 | **3.1 Shh.** MS of the wardrobe on a cream felt floor, daylight from the left | Opening-clip frames retimed as in the hook | "Every closet has skeletons." (0.4) | creak, "shhh", pluck |
| 1.0–3.5 | **3.2 The notes.** MS to MCU, 6% push-in on ones | The notes drop (Summon) at 1.0; the skull turns to read them (clip frames) | "Secrets stay home." (2.0); surtitle 1.5–4.5: "AI agents pay 5¢ an answer for your know-how." | pluck, felt rustle |
| 3.5–5.0 | **3.3 Permission.** MCU of the skeleton | It nods twice (V5) | surtitle 4.5–7.0: "Your agent asks before it reads anything." | two soft "tok"s |
| 5.0–10.0 | **3.4 The unpick.** ECU: the page stands upright and fills the portrait frame; razor focus on the stitches; the skeleton out of focus behind | The seam ripper cuts three stitches on the beat. One coral thread pulls out of "M. Pellworth" in a single long arc towards the lens (14 frames on ones, the film's only smooth move). A cream patch drops onto the gap and the needle sews it down: "a client". Then two quick runs on the beat: the email becomes "an email", the key becomes "a key" | page lines sewn in thread; surtitle 7.0–10.0: "On your machine, names, emails and keys become placeholders." | close-miked snik, thread pull, thup, needle tuk; music drops out under a soft music-box pad |
| 10.0–12.5 | **3.5 Questions.** MCU of the page | Three "?" tags drop in a row and turn to show short sewn questions; the answers sew on as new lines | surtitle: "It asks you 3 to 5 sharp questions." | three rising plucks, needle |
| 12.5–14.5 | **3.6 Yes.** CU of the finished page, `soul.md` sewn in monospace at the top, and a coral felt "Yes" patch | The patch squishes as if pressed from off frame (the site's squish), with a fingertip dent and nobody in shot | surtitle: "Nothing uploads until you say yes." | felt "pff", click |
| 14.5–18.5 | **3.7 The jar.** MS of the felt-wrapped jar on the cream floor | The page rolls itself up (3 states) and drops in; the lid drops on (Summon); the needle runs a ring of coral stitches round the lid; a glow pulses, and the jar now holds a tiny sleeping ghost that wakes, waves and curls up again (V6) | "Answers, not files." (17.0) | needle tuk on sixteenths, snip, warm chord, a small sleepy breath |
| 18.5–23.5 | **3.8 The house.** The jar is hoisted out of frame; cut to the theatre's soul door at night | The house ghost holds a magnifier up to the jar (pose K14); the jar goes in; the door swings shut on twos | surtitles 18.5–20.0 "The house checks again." / 20.0–23.5 "Nobody can download your soul. People buy answers, one at a time." | pulley squeak, door creak, muffled lock |
| 23.5–26.0 | **3.9 Shut.** MS of the wardrobe, back home | The skeleton waves and pulls the door shut (exit-clip frames 10 to 38) | "No skeletons leave your closet." | a small pizzicato trill, door thump |
| 26.0–29.0 | **3.10 End card** (shared) | | "Sell your soul. Keep your secrets." + `sellyoursoul.dev` + coral "Sell your soul" patch | three plucks |
| 29.0–29.5 | **3.11 Loop** | The curtain parts on the closed wardrobe; the door starts to crack | | creak |

**16:9 staging.** A tabletop. The unpick is shot straight down onto the page lying flat on a wooden workbench, the angle people know from sewing videos. The wardrobe stands on the right third, where it sits on the site. The three placeholder swaps happen on three lines side by side, so the before and after is one wide picture (the stitch wipe runs across it). The jar travels from right to left to the soul door on the left. The 16:9 cut has room for one extra beat: the felt soul key drops on a thread and hangs by the door, with "Your soul key is the only way back in."

**Screenshot moment (about 6.5 s).** One coral thread pulled out of a client's name in a long arc towards the lens, empty needle holes in the felt, the seam ripper catching the light, and the skeleton out of focus behind with a finger to its mouth.

**End card.** "Sell your soul. Keep your secrets." (the site's hero line) with the URL and the coral "Sell your soul" patch.

**Scores.** Hook 8 · 3-s clarity 7 · Retention 8 · Shareability 8 · Craft 10 · Brand fit 10 · Honesty 9.

**Honesty.** Every step comes from the brief: it asks first, strips secrets at home, asks 3 to 5 questions, uploads only after a yes, the house checks again, it sells answers not files, and the soul key is the only way back in. The client's name is invented, and its email uses the reserved `.example` domain. **Weak spot:** the hook reuses the site's own clip, so people who have seen the site have seen the gag. The 3-second clarity leans on the surtitle.

---

### Shared end card (3.0 s, all six files)

- **0.00 to 0.42:** the berry curtain slides shut from both sides, with a felt thump and a 2-frame bounce.
- **0.42 to 0.75:** near-silence. The house ghost floats in front of the curtain with the lantern lit, and bows (V7, or a code bow).
- **0.75, 1.25 and 1.75:** The Summon three times on the beat: headline line one (low note), line two (middle note), then the URL tag (home note).
- **1.75 to 3.00:** hold. The ghost blinks once at 2.3 and the lantern flickers. Nothing else moves.
- **9:16 layout:** headline at y 360 to 760; the ghost left of centre (x 140 to 560, y 820 to 1420); the URL tag hanging to its right (x 560 to 880, y 1050 to 1250). Everything stays clear of the right-edge icons and the bottom caption band.
- **16:9 layout:** headline across the left two-fifths, the ghost on the right, the URL tag under the headline, footlights glowing along the bottom.
- **Loop bridge (9:16 only):** the last 12 frames part the curtain onto the film's first frame.

---

## 3. Feasibility

### 3a. Code (Remotion, rendered frame by frame)

**One shared kit, built once and used by all six files.** Most of it ports the site's own code and data:
- **Clocks:** `stepped(frame, 2)` for puppets and `stepped(frame, 1)` for rig and light.
- **`<Puppet>`:** a cut-out with EyeRig (eye positions measured the same way as `tools/make-souls.mjs`), a 6-frame blink, breath and float, boil twins, pose-kit swaps, a contact shadow, and relighting by the practicals inside its alpha.
- **`<Thread>` and `<Pendulum>`:** the site's pendulum equation at 1/120 s, sampled on twos; the plucked-string vibration; verlet web strands that snap.
- **`<Practical>`:** lantern flicker, filament bulbs, a spot cone with an operator's overshoot, and window glows from light-pass masks. **`<LightPass>`** cross-fades registered plates.
- **Type:** `<FeltType>` (Jolly Lodger glyphs as felt: displacement, texture, side wall, shadow, inset stitch, lowered on threads), plus `<StitchOn>`, `<Stamp>`, `<Chalk>`, `<Surtitle>` and `<SplitFlap>`.
- **`<Lens>`:** blur per layer from its depth, focus pulls, round bokeh, and grain on ones.
- **Site UI rebuilt in felt from the `felt.css` tokens:** the answer card, the 20-bulb meter, tags with badges, patch buttons with their squish, and the MCP address strip. Soul names, trades and badges come from `souls-data.js`, so the films and the site cannot disagree.
- **Two camera rigs per film (9:16 and 16:9),** each with its own blocking, driven from one scene description.

**Shots that need no new art:**

| Shot | Built from |
|---|---|
| 1.4 The meter | code rebuild of the site's meter (K4 render optional) |
| 1.6 The rail | the 12 eyeless soul cut-outs with EyeRig, site physics, site tags and badges; the stamp can be code if K8 is skipped |
| 1.8 For agents | code felt tiles (K11 cursor optional) |
| 3.1 Shh, 3.9 Shut | the existing opening and exit clips (48 + 48 frames at 12 fps, same crop box), retimed |
| 3.6 Yes | the site's patch and squish |
| 3.8 The house | existing soul-door, door-leaf and soul-key cut-outs (K14 magnifier pose optional) |
| Every headline, surtitle, end-card layout and loop bridge | code |

**Code plus new stills:** 1.1, 1.2, 1.3, 1.5 (+V1), 1.7, all of Film 2 (+V3, V4), and 3.2, 3.3 (+V5), 3.4, 3.5 and 3.7 (+V6).

### 3b. New felt stills in FLORA (Nano Banana Pro, `house-ghost-b-felt.jpg` as the style reference)

**Settings.** Image-to-image at 2K for props and characters (US$0.18) and 4K for macro and set plates (US$0.36), 1:1 unless stated; 9:16 and 16:9 are both available. Each kept image gets a BiRefNet cut-out (US$0.002). Pose kits and mouths use **Nano Banana Pro Inpainting**, so nothing outside the mask moves. Every character with eyes also gets an eyeless twin from the log's eyeless prompt, so EyeRig can measure its eyes.

**Prompt bases.** PROP BASE and SOUL BASE exactly as written in `GENERATION-LOG.md`, plus two new pieces:
- **SET BASE:** "Same material and style as the reference image: soft felt and fleece with visible stitching, plus wood and brass, slightly imperfect handmade shapes, like a miniature set for a stop-motion film shot on a tabletop with a macro lens. Soft cinematic lighting: warm light from the left and a cool lilac rim light from the right. Deep plum-purple tones like the reference, never bright violet. No characters unless described. No text, letters or numbers anywhere."
- **LOCK** (the ending of every edit): "Keep everything else exactly the same: [the parts that must not change], the lighting, the framing and the background."

| ID | Use | Base + line (draft prompt) | Res / aspect | Priority |
|---|---|---|---|---|
| K1 | End-card curtain, 16:9 | SET BASE + "A small theatre curtain seen straight on, filling the whole frame: two heavy panels of berry-red felt meeting in the middle, hanging in a few chunky soft folds, with a line of cream running stitches along the hem just above a strip of wooden stage floor. Across the top runs a scalloped berry felt pelmet with a stitched cream edge. A warm glow from the footlights on the lower curtain." | 4K 16:9 | must |
| K2 | End-card curtain, 9:16 | Same as K1, framed in portrait | 4K 9:16 | must |
| K3 / K3b | Open stage (Film 1 set) | Edit of K1 / K2: "Open the curtain: tie each panel back at its side with a gold felt cord, so the middle shows an empty wooden stage and a plain deep plum felt backdrop with a stitched hem." + LOCK (pelmet, floor) | 4K 16:9 / 9:16 | must |
| K4 / K4b | Credit meter (bulbs on / off) | PROP BASE + "A long low wooden plinth with rounded ends, wrapped in a band of warm brown felt with cream running stitches, carrying one straight row of twenty small round bulbs in brass caps, evenly spaced, all glowing soft warm amber." / edit: "Turn all twenty bulbs off: pale and unlit, with no glow." + LOCK | 2K 21:9 | nice (code fallback) |
| K5 | URL and name tags | PROP BASE + "A blank tag of cream felt with rounded corners, a thick stitched edge in cream thread and a brass eyelet at the top, hanging from a cream thread. Completely blank." | 2K | must |
| K8 | Label stamp | PROP BASE + "A chunky toy rubber stamp: a round wooden knob on a short wooden block with a soft amber felt pad underneath." | 2K | nice |
| K9 | 5¢ coin | PROP BASE + "One chunky round coin of mustard-gold felt, softly stuffed, with a ring of cream running stitches inside its rim and one straight line of small cream stitches crossing it about a third of the way in from one edge, where it could be cut. Otherwise blank on both faces." | 2K | must |
| K10 | Scissors | PROP BASE + "A pair of chunky toy scissors: blades of soft grey felt with stitched edges, a brass rivet, and round coral felt handles." | 2K | must |
| K11 | The agent (cursor) | PROP BASE + "A small upright block of amber felt, softly stuffed, taller than it is wide, with stitched edges, standing like a text cursor. No face, no arms." Faceless on purpose: agents are tools, souls have faces. | 2K | must |
| K12 | Needle | PROP BASE + "A big toy sewing needle of brass with a coral thread through its eye, the thread trailing in a loose curl." | 2K | must |
| K13 (eyed + eyeless) | House ghost as lamplighter; end frame for V4 | Inpaint the lantern arm of `house-ghost-b-felt.jpg`: "Change only the arm that holds the lantern: it is raised high beside its head, holding the same little brass lantern up like a lamplighter; the flame looks the same." + LOCK (face, eyes, cheeks, body, stitching, other arm) | 2K | must |
| K14 (eyed + eyeless) | House ghost checking the jar | Inpaint the free arm: "Change only the free stubby arm: it holds up a small round brass magnifying glass, as if inspecting something." + LOCK | 2K | nice |
| S1a (+ eyeless) | Spider, reading | PROP BASE + "A cute handmade felt spider puppet hanging upside down from one cream thread: a round, softly stuffed body of dark chocolate-brown felt with one stitched cream stripe, two big glossy black bead eyes and faint pink cheeks like the reference ghost, and eight chunky bendy felt legs. Two front legs hold a tiny brass magnifying glass up to a small blank cream felt page. Cute and friendly, not scary." | 4K | must |
| S1b | Spider, flinging pages | Edit of S1a: "Change only the pose: the spider flings its page away and grabs at three more small blank felt pages flying around it, legs splayed, eyes wide." + LOCK (body, colours, felt, thread) | 2K | must |
| S1c | Spider, tangled | Edit of S1a: "Change only the pose: the spider is tangled upside down in loose loops of its own cream thread, legs crossed, holding the magnifier the wrong way round, looking dizzy." + LOCK | 2K | must |
| S1d (eyed + eyeless) | Lightkeeper offering the house; end frame for V2 | Inpaint the arms of `soul-lightkeeper.jpg`: "Change only the arms: the ghost lifts its little model house up in front of it with both arms, offering it towards the viewer; the house's windows glow warmly." + LOCK (face, scarf, body, the house's design) | 2K | nice |
| S1e | Lightkeeper "o" mouth | Inpaint the mouth of `soul-lightkeeper-noeyes.jpg`: "Change only the mouth: a small round open mouth of surprise, in the same dark felt with a pink inside." + LOCK | 2K | must |
| S2a / S2b / S2c | Your house: dusk, night, afternoon | PROP BASE + "A tiny cosy two-storey house of felt and wood on a small mound of dark felt grass: warm brown felt cladding with stitched plank lines, a dark plum felt roof, a little stitched-brick felt chimney with one soft felt smoke puff, a front door, and three windows glowing warm amber." / edit: "Change only the light: it is night; the windows are dark and the house is lit only by cool moonlight from the upper right." / edit: "Change only the light: warm, low afternoon sun from the left; the windows are unlit." + LOCK | 4K | must |
| S2d | Window interior | SET BASE + "Seen through a small felt window frame: a tiny study with a wooden desk, a felt desk lamp, a short stack of blank cream felt pages and a felt mug. Warm afternoon sun falls across the desk from the left." | 4K 4:5 | must |
| S2e / S2f / S2g | Theatre on the hill: dusk, bulbs off, night | PROP BASE + "A tiny theatre front of cream felt and wood on top of a small felt hill: stitched seams, a curved berry felt canopy edged with a row of small round bulbs in brass caps, a small brown felt stage door with a brass knob, and a little brass time clock beside the door." / edit: "Turn all the canopy bulbs off." / edit: "Change only the light: night; the canopy bulbs glow warm amber and light the front from above." + LOCK | 4K | must |
| S2h (eyed + eyeless) | Night-shift soul; start and end frame for V3 | SOUL BASE + "it wears a tiny mustard-yellow felt night-watchman's cap with a short peak, and its stubby arms rest at its sides." | 2K | must |
| S2i | Salute pose | Inpaint one arm of S2h: "Change only one stubby arm: raised to the cap's peak in a small salute." + LOCK | 2K | must |
| S2j | Time clock | PROP BASE + "A small toy time clock: a wood-and-brass wall box with a round face that has hands but no numbers, a slot on top for a card, and a short brass lever on its side." | 2K | must |
| S2k (2 runs) | Moon and sun | PROP BASE + "A round felt moon of pale cream-yellow felt with two softly stitched craters, hanging from a cream thread." / "A round felt sun of warm amber felt with a ring of short stitched rays, hanging from a cream thread." | 2K | must |
| S2l | Slate | PROP BASE + "A small blank school slate in a plain wooden frame, hanging from a brass nail by a loop of twine. The slate is a soft matt charcoal felt, completely blank." | 2K 4:5 | must |
| S3a / S3b | Macro page plates | SET BASE + "Extreme close-up of a large sheet of cream felt standing upright and filling the frame, its fibres crisp in the middle and falling out of focus towards the edges, a thick stitched edge just visible down one side, soft light from the left. Completely blank." / the same sheet lying flat on a wooden workbench, seen from straight above, with a cotton reel and pins at the edge | 4K 9:16 / 4K 16:9 | must |
| S3c | Seam ripper | PROP BASE + "A chunky toy seam ripper: a short round wooden handle and a forked brass tip, with a tiny coral felt ball on the shorter prong." | 4K | must |
| S3d (2 runs) | Page rolling | Edits of `prop-soul-paper.jpg`: "Roll the felt page up halfway, like a scroll starting to curl." / "Roll the felt page into a soft scroll, tied round the middle with a loop of twine." + LOCK | 2K | must |
| S3e | Skeleton, calm peek; start and end frame for V5 | Edit of `prop-skeleton-closet.jpg`: "Lower the skeleton's hand from its mouth so it rests on the edge of the door; it peeks out calmly with a small smile." + LOCK (wardrobe, doors, knobs, hinges, feet, skull, ribs) | 2K | must |
| Boil twins (8 runs) | Close-up holds | "Keep everything exactly the same." on The Lightkeeper, spider S1a, night-shift soul S2h and the house ghost, two each | 2K | must for close-ups |

**Total:** about 51 runs, about US$12 including cut-outs. The "nice" items can be dropped without losing a shot.

### 3c. AI video takes (start and end frames)

**Model and pipeline.** Kling v4 first-and-last-frame at 1080p. It takes 3 to 30 s; we use 4 or 5 s takes. The log's 4 s takes cost US$1.04, and today's 5 s estimate is US$1.30. Every take is made on the plain plum background at 1:1, then:
1. cut out (VEED for moving silhouettes, the static-alpha method for locked props),
2. resampled to 12 fps,
3. registered to a static plate and masked to the moving area,
4. relit in code with the scene's flicker curves,
5. composited into the code set.

This is the same pipeline that made the site's clips. The prompts follow the founder's wording.

| ID | Shot | Start frame | End frame | Length | Draft prompt | Code fallback |
|---|---|---|---|---|---|---|
| **V1** | 1.5 Not covered | `soul-lightkeeper.jpg` | same image | 4 s | "Stop-motion animation of a handmade felt puppet ghost. Locked-off camera: no camera movement, no zoom, no pan. The cute cream felt ghost with the amber felt scarf holds its little felt-and-wood model house still against its body. It slowly turns its whole body from side to side twice, kindly, as if saying no, then settles back exactly where it started and smiles. It floats in the same place above the same soft shadow. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text." | ±6° body skew, with code eyes looking left and right, on twos |
| V2 (optional) | 1.3 The answer | `soul-lightkeeper.jpg` | S1d | 4 s | "Stop-motion animation of a handmade felt puppet ghost. Locked-off camera: no camera movement, no zoom, no pan. The cute cream felt ghost with the amber scarf lifts its little model house up towards the camera with both stubby arms, proudly, and holds it there. The house's tiny windows glow a little warmer. It floats in the same place above the same soft shadow. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text." | pose swap with one in-between |
| **V3** | 2.10 Light tending | S2h | same image | 4 s | "Stop-motion animation of a handmade felt puppet ghost. Locked-off camera: no camera movement, no zoom, no pan. The cute cream felt ghost in the tiny mustard felt cap stretches up tall, gives one big slow sleepy yawn with its soft felt mouth, wobbles a little, then settles back to the same pose and blinks. The cap stays on its head. It floats in the same place above the same soft shadow. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text." | squash and stretch plus an inpainted yawn mouth |
| **V4** | 2.6 Dusk | `house-ghost-b-felt.jpg` | K13 | 4 s | "Stop-motion animation of a handmade felt puppet ghost. Locked-off camera: no camera movement, no zoom, no pan. The cute cream felt ghost slowly lifts its little brass lantern up high beside its head, like a lamplighter, and gives one small happy bounce. The lantern's warm flame keeps the same size and glow. It floats in the same place above the same soft shadow. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text." | pose swap (rest to K13) with one in-between |
| **V5** | 3.3 Permission | S3e | same image | 4 s | "Stop-motion animation of a handmade felt puppet prop. Locked-off camera: no camera movement, no zoom, no pan. The felt wardrobe and its doors stay still. The cute felt skeleton peeking out of the right door nods its round skull twice, slowly, as if saying yes, then keeps peeking with its hand resting on the door edge. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text." | a head tilt from opening-clip frames 17 to 30 plus a small pivot |
| **V6** | 3.7 The jar | `prop-jar-sealed.jpg` (batch 5, sleeping ghost) | same image | 5 s | "Stop-motion animation of a handmade felt toy jar. Locked-off camera: no camera movement, no zoom. The felt-wrapped jar, its cream felt lid with the coral top and the twine bow stay completely still. Inside the jar's window the tiny glowing felt ghost stirs, opens its eyes, gives one small sleepy wave with a stubby arm, then curls up and falls asleep again with its eyes closed. The felt texture, stitching, colours and warm glow stay the same in every frame. No new objects, no text." | the sleeping still with the glow breathing |
| **V7** | All three end cards | `house-ghost-b-felt.jpg` | same image | 5 s | "Stop-motion animation of a handmade felt puppet ghost. Locked-off camera: no camera movement, no zoom, no pan. The cute cream felt ghost holding its little brass lantern dips forward in one small, polite bow, like an actor at a curtain call, holds it a moment, rises back to the same pose and smiles. The lantern's warm flame keeps the same size and glow. It floats in the same place above the same soft shadow. The felt texture, stitching, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text." | a 12° forward pivot with squash, on twos |
| V8 (optional) | 2.1 Chimney pop | S2a without the ghost | S2a edited with the soul perched on the chimney | 4 s | "Stop-motion animation of a handmade felt toy house. Locked-off camera: no camera movement, no zoom, no pan. The house stays still. Out of its chimney a tiny cream felt ghost in a mustard cap squeezes up like a cork, squashes and stretches, pops free and blinks. The felt texture, stitching, colours and soft light stay the same in every frame. Plain background. No new objects, no text." | the planned code pop (mask, 3 poses, smear) |
| V9 (optional, high risk) | 1.1 Panic flip | S1a | S1b | 4 s | "Stop-motion animation of a handmade felt spider puppet hanging on its thread. Locked-off camera. The spider flings its little felt page away and grabs at more pages flying around it, legs scrambling. The felt texture, colours and soft studio light stay the same in every frame. Plain background. No new objects, no text." | the planned pose swaps |

**Count and cost.** Six takes are planned (V1, V3, V4, V5, V6, V7). With up to 3 optional takes and 3 retries, the maximum is 12, under the 10 to 15 cap. For reference, the site needed 1 retry in 4 takes. The six planned takes cost about US$6.80; the maximum is about US$13.50, plus about US$0.14 per VEED cut-out. V7 is shot once and used in all three films.

**What AI video would ruin, and how we avoid it**

| Risk | Where it bites | How we avoid it |
|---|---|---|
| Text | Any tag, card, page or sign | Takes are always text-free. Text lives only on props that code animates, never on a prop inside a take. |
| Hands and fingers | The skeleton | Reuse the two existing skeleton clips. V5 is a nod with the hand resting still. The ghosts have no fingers by design. |
| UI | Answer card, meter, patches | Never generated. Rebuilt from the site in code. |
| Continuity of held props | The Lightkeeper's house, the cap, the lantern flame | Props held tight to the body, short takes, the first frame used as the last frame where possible, and the still's prop masked back in if it drifts. |
| Morphing through occluders | Doors and jars (the exit take did this once) | Single simple actions, a contact-sheet review at 12 fps, bad frames dropped or held (a held frame still reads as stop-motion), retries budgeted. |
| Eyes | Painted beads in takes against code beads elsewhere | Takes use the eyed renders; code shots use the eyeless ones with EyeRig; we cut between them on movement. |
| Light | Baked studio light against our practicals | Each take is relit inside its alpha with the scene's lantern or spot curves. |
| Glass realism | The jar | Use the batch-5 felt-wrapped jar, never the realistic glass one. |
| Direction and audio | Kling once returned a clip end-first, and it adds an AAC audio track | Check the direction on the contact sheet; strip the audio. |
| Any failed take | Anywhere | Every take has a code fallback (table above), so no film depends on one. |

### Order of work and money

1. **The kit:** code kit, The Summon, felt type and the end card. Then one "look frame" per film, set side by side with the felt renders. It passes when nobody can tell which picture is a still render and which is a film frame.
2. **Stills:** about 51 runs and about US$12, plus cut-outs, eyeless twins and eye positions.
3. **Animatics:** at 12 fps from stills only, with temp sound on the 120 BPM grid. Timings get locked here.
4. **Takes:** riskiest first (V1, V5, V7), then V3, V4 and V6.
5. **Finishing:** sound to picture, final renders, then checks: safe zones on a real phone, a muted pass, a hue check for Kiro violet, and a voice-rule pass on every word on screen.

**FLORA total:** about US$20 to US$27.

---

## Considered and rejected

- **Shadow puppets on the curtain:** a ghost's shadow is exactly the flat silhouette the Kiro rules forbid.
- **A robot for "the agent":** a cliché, and not felt. The faceless amber cursor reads as a tool to developers and as a cute block to everyone else.
- **Coins pouring in overnight:** this reads as earnings. We use one coin and a sum on a slate instead.
- **The landing page's gravestones ("$66.71 paid to souls"):** on video, demo numbers would read as real income.
- **A voice reading the answers:** it implies a person answering live.
- **A coin-operated fortune-teller cabinet:** too close to a famous film prop.
- **Words written into the spider's web:** too close to a famous children's book.
- **60 fps and motion blur "for smoothness":** that is exactly the cheap-2.5D tell.
- **A claw machine trying to grab a soul jar ("answers, not files"):** funny, but it would be a second idea inside Film 3. Parked as a possible 6-second cutdown.

## Questions (each one changes the result)

1. **Payouts at release.** I read it as: some of the six files go live before payouts do, so Film 2's end card carries "Payouts are not live yet." Is that right? And may we name a date instead, such as "Payouts open 4 Dec"?
2. **Credit at launch.** I read it as: the bulb meter, since the live summon page shows it, rather than the summoning candle proposed in `BUYER-KEY.md`. Is that right? Film 1 shows whichever is live on launch day.
3. **The Lightkeeper in an ad.** It is the only real, verified soul, so it is the honest lead, but its owner should agree to its character and real answer leading an ad. Who confirms?
4. **Placeholders.** What exactly does the agent write in place of a name, an email or a key? I guessed plain nouns like "a client" or "[client]". Film 3 shows them in close-up.
5. **Film 3's page.** I read it as: we sew lines from a real or demo soul's actual notes (for example Grain's) rather than inventing expertise. Is that OK?
6. **Voice.** I read "optionally a generated voice" as optional, and I recommend none: answers stay text and the films are muted-first. Is that OK?

## Honesty block

**Verified (read or measured this session)**
- The site's motion numbers: pendulum T 1.6 to 2.4 s, ζ 0.12, clamp ±28°; float 4.4 s at 2.8%; lantern sines 2.2, 7.3 and 13.1 Hz; squish 105 × 86; stitch 2.4/6/6 (`DIRECTION.md`, `design-principles.md`).
- The previous AI takes: Kling v4 first-and-last-frame, 4 s at 1080p, US$1.043 each, output 1440×1440 at 24 fps with an AAC track. One exit take morphed through the door and was retried, and the ball take came back end-first (`ANIMATION-LOG.md`).
- Nano Banana Pro edits kept a 0 px shift and re-rendered only felt-fibre noise outside the change (mean difference 2.5 to 3.8 of 255 on the two logged edits). The Lightkeeper wave pose matches the standing body at IoU 0.997. Prices: US$0.18 at 2K, US$0.36 at 4K, US$0.002 per cut-out, US$0.135 per VEED cut-out (the generation and animation logs).
- FLORA today, from a read-only model listing (nothing generated): Kling v4 first-and-last-frame offers 3 to 30 s at 720p or 1080p, with the default 5 s estimated at US$1.30. Nano Banana Pro image-to-image offers 9:16 and 16:9 at 1K, 2K and 4K. A Nano Banana Pro Inpainting model exists.
- The credit meter has 20 bulbs, with one dark at $0.95 (measured on `site-soul-answers.jpg`).
- A not-covered reply starts "Not covered in this soul." (the built worker's full string is "Not covered in this soul. Ask me directly."), and not-covered replies cost nothing (the worker's tool text and the blog).
- `souls-data.js` lists 12 souls, and only The Lightkeeper is `verified`. The landing page's gravestone numbers are labelled demo numbers.
- The existing cut-outs and clips listed in this plan exist (directory listing; the skeleton clips are 48 + 48 frames and the crystal ball is 49 frames, all at 12 fps).

**Assumed (and how to check)**
- The platforms keep 24 fps: make a private test upload to each, screen-record playback and step through it frame by frame.
- No-change edits make usable boil twins: one US$0.18 test, diffed against the source.
- Inpainting leaves pixels outside the mask untouched: diff outside the mask.
- Kling's price scales with length, about US$0.26 a second: use quote=true before every run.
- The 9:16 safe area of about x 64 to 936, y 240 to 1420: check each platform's current template.
- The site's pendulum, EyeRig and flicker code port to Remotion unchanged: port it, render the rail, and compare against the swings measured by `tools/rail-film.mjs`.
- Kerning's cut-out PNG still shows the violet swatch, because the recolour was applied to the landing WebPs: open it and check.

**Couldn't verify:** the placeholder format, payout timing at release, whether the meter or the candle is live at launch, the Lightkeeper owner's consent, and whether "M. Pellworth" belongs to a real person (chosen to be unlikely; the email uses the reserved `.example` domain).

**Most likely wrong:** Film 2's 3-second clarity. "Sell your soul. It works nights." over a ghost popping out of a chimney may read as a cute riddle rather than a product until the 5¢ surtitle lands. If the critics push, cut the rewind and open on the coin.

**Check against Done:** (1) the visual language and The Summon are on one dense page; (2) three films with hook, 1 to 3 s beat, 9:16 shot list (26.5, 29.0 and 29.5 s), 16:9 staging, screenshot moment, end card and scores; (3) the feasibility plan covers code, about 51 FLORA stills with prompts, and 6 planned AI takes (12 at most) with start frames, end frames, prompts and fallbacks. Every word proposed for the screen avoids the banned words, uses the fixed words and has no exclamation mark. Six questions are open.
