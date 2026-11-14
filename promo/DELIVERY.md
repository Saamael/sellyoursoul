# Launch films: delivery (v2)

v2 is the remake for developers and pro ChatGPT/Claude users: a photoreal night desk (AI keyframes and AI video), real-feeling terminal and agent screens drawn in code, one deadpan felt ghost, and a dark electronic score with real foley. The v1 felt-puppet films are still in `promo/studio/out/final/` for reference.

Six files in `promo/studio/out/v2-final/` (not in git: `studio/.gitignore` ignores `out/`). Audio is mastered to -14 LUFS, true peak at or below -1.0 dBTP.

| File | Format | Length |
|---|---|---|
| `sell-your-soul-v2_01-quick-question_9x16.mp4` | 1080×1920, loops | 14 s |
| `sell-your-soul-v2_01-quick-question_16x9.mp4` | 1920×1080 | 30 s |
| `sell-your-soul-v2_02-skeletons_9x16.mp4` | 1080×1920, loops | 14 s |
| `sell-your-soul-v2_02-skeletons_16x9.mp4` | 1920×1080 | 30 s |
| `sell-your-soul-v2_03-search-reads_9x16.mp4` | 1080×1920, loops | 14 s |
| `sell-your-soul-v2_03-search-reads_16x9.mp4` | 1920×1080 | 30 s |

**Tagline (revised):** "Sell your soul. Get paid for what you know." Film 2 ends on "Keep your secrets."; Film 3 on "Search reads. Souls answer."

**Status:** v2 below was rejected (wrong style, too fast, sound). v3 is in progress in the felt style, 15 s each, three lines each, music picked by ear: `promo/sound-menu/film1-v3-music-C.mp4`, `film2-v3-music-B.mp4`, `film3-v3-music-C.mp4` (9:16). The 16:9 cuts come after these are approved.

**Post order:** 1, then 3, then 2.

## What each film says

1. **Quick question?** A 2:07 a.m. lock screen fills with "quick question?". Agents pay for your know-how; your soul answers while you sleep; 3.5¢ of each 5¢ answer goes to the soul; not covered means no charge.
2. **Skeletons.** An old agent session full of a client's name, email and a live key; your own agent swaps them for `[client]`, `[email]`, `[removed]` on your machine; the upload yes is a question in the prompt; nobody can download a soul.
3. **Search reads. Souls answer.** A 2 a.m. latency page; the coding agent searches and hedges, then asks Root Cause's soul for 5¢; the answer is the site's demo copy for Root Cause, credited as a sample from a demo soul.

## Before each post (from `team/round3-audit.md`)

These lines describe the working product: "AI agents pay for your know-how.", "Your soul answers. You don't.", "A model writes each answer from your notes. Nobody types live.", "Not covered? No charge.", "Agents get answers, one at a time.", "The house checks again on upload.", "Your soul key is the only way back in.", Film 3's `ask_soul` call, and "The first $1 is on the house: 20 questions." On posting day:

1. Run the seller prompt end to end: upload, key file, confirm.
2. Ask a soul on the summon page and get a model answer, not canned text.
3. Call `search_souls` and `ask_soul` at `https://sellyoursoul.dev/mcp` (Film 3 depends on this).
4. Mint a free key.

If a check fails, hold the films whose lines depend on it.

## Captions and pinned comments

- **Film 1.** Caption: "For everyone who gets “quick question?” at 2 a.m." Comment prompt: "What's the quick question you get asked most?"
- **Film 2.** Pinned comment: "Your own agent swaps names, emails and keys for placeholders like [client] on your machine, shows you the soul, and the prompt tells it to ask before it uploads. The house checks again on upload."
- **Film 3.** Pinned comment: "Root Cause is a demo soul; the answer is sample copy from the site. Real souls are joining now." Comment prompt: "What would you ask an expert at 2 a.m.?"
- **AI disclosure:** the desk shots, the felt ghost, the sleeping developer, the music and the sound effects were generated with AI tools (FLORA). Turn on each platform's AI-content label, or add "Made with AI tools." to the caption.
- **Names:** the films show the paths `~/.claude/projects` and `~/.codex/sessions` as plain text, no product logos.

## Not fixed here (product follow-ups)

- `summon.js` line 221 prints the soul's share (for example "3.5¢ to The Lightkeeper") on a receipt marked "Paid from your free credit.", but free credit pays the soul 0¢.
- The passive-income blog post calls the upload yes a prompt rule (line 268), then says "Nothing uploads until you say yes." (line 306). The landing page says the same (`index.html` line 167).
- `souls-data.js` hard-codes The Lightkeeper's rating (4.9), answer count (412) and its "Verified" flag.
