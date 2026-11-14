# Round 3 audit: the locked slate

An audit of `promo/CONCEPTS.md` (read in full) against `promo/BRIEF.md`, `.kiro/steering/voice.md` and `.kiro/steering/product.md`, before production starts. By the target-user critic and honesty officer, 14 Nov 2026.

**Done =** every on-screen line that breaks a rule in those three files, quoted, with the rule and an exact fix, plus every overclaim in the 16:9 beats. If nothing broke, the result would be "clean" and the 3 lines I'd still watch.

**Verdict: not clean.**
- 3 line breaches, all in Film 3: two about where the answer came from, and one price line.
- 5 overclaims in the 16:9 beats.
- 1 off-screen caption.
- 1 ship gate that covers all three films.
- Films 1 and 2 have no 9:16 breach.

**The new fact, checked [verified].** `design/round-2/landing/assets/js/souls-data.js` line 1 reads “demo data for the prototype pages”. The Lightkeeper's answer is a canned string (line 51), and its `badge: 'verified'`, `rating: 4.9` and `answers: 412` are hard-coded (lines 38 and 39). No model wrote that answer from anyone's notes, so the BRIEF's “A real example from the site” (line 54) overstates it.

**Word-level voice is clean [verified by search].** No banned or never-say word appears in any on-screen line; “user” and “coins” appear only in prose. There is no exclamation mark, no em dash and no American spelling.

## 1. Lines that break a rule

| # | Film, time | Line | Rule it breaks | Exact fix |
|---|---|---|---|---|
| 1 | Film 3, 3.0–4.8 (small) | “Written from The Lightkeeper’s own notes.” | The answer on screen is canned prototype copy, not a model's answer drawn from the soul's notes. The BRIEF's mechanism (“A model writes each answer from the few sections of that expert's notes that fit the question.”) is claimed for text that wasn't made that way. voice.md, Honesty: “Prototype limits are stated plainly.” The three answer lines at 3.0–8.4 have the same problem, because the staging attributes them to The Lightkeeper. | **Best:** once the backend is live, ask the live Lightkeeper this exact question and quote its answer verbatim. Re-key the three relight beats to that answer and keep this line. **If the founder confirms the canned copy is his own know-how:** “From the expert behind The Lightkeeper.” **If it isn't:** hold Film 3, because no wording fixes a false attribution. |
| 2 | Film 3, 8.4–10.8 (small) | “The soul gave the advice. We did the clicking.” | The same problem: no soul gave this advice; prototype copy did. | Live answer captured: keep. The founder's own copy: “The expert gave the advice. We did the clicking.” Neither: hold Film 3. |
| 3 | Film 3, 8.4–10.8 | “One answer. 5¢.” | voice.md, fixed words: “Prices are written as ‘5¢ an answer’.” (BRIEF: “Prices read ‘5¢ an answer’.”) | “5¢ an answer.” It is still a price, not a purchase, which is what the rewrite was for. |

## 2. Overclaims in the 16:9 beats

| # | Film, beat | Line | Why it overclaims | Exact fix |
|---|---|---|---|---|
| 4 | Film 1, beat 1 | “It asks before it reads anything.” | The BRIEF lists this as a fact, so it isn't a rule breach. It is the same kind of prompt rule as the upload yes, though: the prompt says “Ask me before every step that reads, writes or sends anything.” The slate's own series rule 8 credits the yes to the prompt, and the house's blog calls the yes “a rule in the prompt, not a lock in the house”. | “The prompt tells it to ask before it reads anything.” |
| 5 | Film 2, beat 1 | “Your agent asks before it reads anything.” | The same. It comes one beat before the film credits the upload yes to the prompt, so the two lines hold the agent to different standards. | “The prompt tells your agent to ask before it reads anything.” |
| 6 | Film 3, beat 1 | Pressing “Ask for 5¢” puts out one footlight: “$1.00 to $0.95” | It shows a purchase happening. The slate's decision 2 says Film 3 must never show one unless the answer is real, and on today's site the press returns canned copy. | With a live backend: film the real press and the real answer. Until then: lower the three souls with the “Ask for 5¢” patch unpressed and all 20 footlights lit. |
| 7 | Film 3, beat 2 | “Treat it as a rush. … add 50%, as its own line on the quote: clients accept a rush fee they can see.” | Canned copy presented as the Verified soul's answer, as in #1. | The same three branches as #1. |
| 8 | Film 3, beat 4 | “Your agent can ask too: `https://sellyoursoul.dev/mcp`” | The backend isn't live, so an agent that adds this address today gets no answer. | Keep it only if `search_souls` and `ask_soul` answer from that address on posting day. Otherwise cut the beat. |

## 3. Ship gate: lines that are true only if the backend is live on posting day

The coordinator says the backend isn't live, and the prototype data agrees [assumed for posting day]. The lines below describe the working product. If they post while it is still a prototype, they break voice.md's “Prototype limits are stated plainly.”
- **Film 1:** “AI agents pay for your know-how.” / “Your soul answers. You don’t.” / “Not covered in this soul.” with “No charge.” / 16:9: “A model writes each answer from your notes. Nobody types live.”
- **Film 2:** “Agents get answers, one at a time.” / 16:9: “The house checks again on upload.” / “Your soul key is the only way back in.”
- **Film 3:** “Ask a real expert’s soul.” / “The first $1 is on the house: 20 questions.” / 16:9 #6 and #8 above.

Checks before each post:
1. Run the seller prompt end to end: upload, key file, confirm.
2. Ask The Lightkeeper on the summon page and get a model answer, not the canned text.
3. Call `search_souls` and `ask_soul` at `https://sellyoursoul.dev/mcp`.
4. Mint a free key.

If a check fails, hold every film that depends on it. Lines about the seller's own machine (“Done by your own agent, on your machine.”) and “Nobody can download your soul.” are true either way.

## 4. Off-screen copy

- **Film 2's pinned comment:** “…shows you the soul, and asks before it uploads.” It drops the prompt credit that the film itself gives. Fix: “…shows you the soul, and the prompt tells it to ask before it uploads.”

## 5. Lines to watch (not breaches)

1. **`ask_soul("rush fee?")` (Film 1, 0.6–1.6).** The real tool takes `soul_id` and `question` (design.md, the `ask_soul` input), so developers will read this as a wrong call. Use a log line instead: `ask_soul: "Rush fee?"`.
2. **The mint “Verified” stamp (Film 1 16:9, Film 3).** The BRIEF says The Lightkeeper is real and verified. On the site, though, the badge is a hard-coded flag, and the spec says verification is “out of scope beyond showing the field” (R-U8). If it is the founder's own soul, say so in the caption before someone asks who verified it.
3. **“The web says: “It depends.”” (Film 3, 1.0–1.8).** It breaks no rule, but anyone can disprove it with one search, and it is a 0.8 s leftover of the page-blizzard parody the slate killed. Cut it, and the hook goes straight to The Lightkeeper.

If “Sleep on the job.” wins the tagline, no cutdown, thumbnail or site hero may show it without “One afternoon to set up.”

## 6. Source issues the films must not copy (site fixes, parked)

- `souls-data.js` line 39: `rating: 4.9, answers: 412` are hard-coded on the one soul labelled Verified. The BRIEF says “Ratings come only from paying buyers.”, so the site shows a rating nobody gave. No film uses it; keep it that way.
- BRIEF line 54 calls the canned answer “A real example from the site”. It is prototype copy (`souls-data.js` line 51).
- Already parked in CONCEPTS: the receipt at `summon.js` line 221, and the blog contradiction at lines 268 and 306.

## Honesty block

- **Verified:**
  - I read CONCEPTS.md in full, and `souls-data.js` lines 1 to 60: the demo header, the canned answer, and the hard-coded badge, rating and count.
  - The Grain line at `souls-data.js` line 481 (“Avoid pine for the top; it dents under a fork.”) is real demo data; the film's two-sentence version is a faithful split.
  - The three rule files were read in full earlier this session.
  - I searched CONCEPTS.md for banned, never-say and American-spelled words, “!” and em dashes.
- **Assumed:**
  - The backend isn't live. That is the coordinator's word, and the prototype data is consistent with it. Check: the four posting-day checks in section 3.
  - The founder's private soul is The Lightkeeper (spec R-J1). Check: ask him.
- **Couldn't verify:** whether the founder wrote the canned answer from his own know-how. That is decision 2 in CONCEPTS, and it decides between the branches in #1 and #2.
- **Most likely wrong:** #3. “One answer. 5¢.” is a strict reading of the fixed price form. If the founder treats “5¢ an answer” as a pattern rather than a fixed string, the line can stay. The two lines about where the answer came from (#1, #2) are the ones that matter.
- **Check against Done:** I checked every on-screen line in CONCEPTS.md: 3 breaches, 5 overclaims in the 16:9 beats, 1 ship gate and 1 off-screen caption, each with an exact fix. I edited no file except this one.
