# Generation log: launch films

All generation runs through FLORA (founder's instruction: no Magnific credits).

- Workspace: the founder's FLORA workspace. Project: "Sell Your Soul - launch films" (`prj_ns7ard680g1jd6x3jn11rkb3zn8j48pf`).
- Balance at start (14 Nov 2026): US$21.23.

## Reference uploads (free)

| Asset | Local file | FLORA URL |
|---|---|---|
| house ghost, felt (style reference) | `design/round-2/mascot/house-ghost-b-felt.jpg` | https://media.flora.ai/mcp-uploads/2026/11/13/user_3CCSCRheMeUSLQIsY9JIHNr4LYR/e0656cf5-7b08-4920-b443-b4f007b03b94.jpg |
| cast sheet | `design/round-2/mascot/cast-sheet.jpg` | https://media.flora.ai/mcp-uploads/2026/11/13/user_3CCSCRheMeUSLQIsY9JIHNr4LYR/e88cda23-2c1a-4953-9fa8-6efe4091314a.jpg |
| props batch 5 (door, jar) | `design/round-2/mascot/props-batch5-sheet.jpg` | https://media.flora.ai/mcp-uploads/2026/11/13/user_3CCSCRheMeUSLQIsY9JIHNr4LYR/d4ce32e3-810f-440f-81aa-9b61cbe60aba.jpg |

## Runs

| # | What | Model | Cost (USD) | Result |
|---|---|---|---|---|
| A1 | plain ghost, eyeless (edit of house-ghost-felt-noeyes: lantern removed) | i2i-gemini-3-pro 4K 1:1 | 0.36 | run_m178ha9w0j6yz8c4k324b5nwr58j49xz |
| A2 | Relit house, dusk, 9:16 (refs: house ghost style + Lightkeeper house model) | is2i-gemini-3-pro 4K 9:16 | 0.36 | run_m177pk58c0rgjjgdy4m09nh4d58j4g8z |
| A3 | Relit house, dusk, 16:9 | is2i-gemini-3-pro 4K 16:9 | 0.36 | run_m175nhxv6646mba3vqvrreqxdh8j5mw8 |
| A4 | berry curtain, 9:16 | is2i-gemini-3-pro 4K 9:16 | 0.36 | run_m17a5r6x502nyp893nxx1zb9b98j5nkm |
| A5 | berry curtain, 16:9 | is2i-gemini-3-pro 4K 16:9 | 0.36 | run_m17d3p79h95b42nmp3m4gjb5bs8j48s3 |
| A6 | prop sheet: seam ripper, needle, scissors, fishing hook | is2i-gemini-3-pro 4K 1:1 | 0.36 | run_m1790sr5hf3an6x8cjqgjpcpb98j402y |
| A7 | blank felt page (edit of prop-soul-paper) | i2i-gemini-3-pro 2K 1:1 | 0.18 | run_m171460wt44dcbqyqwnaphm9158j5vq8 |
| M1-M12 | music beds, 2 takes x (15 s, 30 s) x 3 films | ElevenLabs Music v2.5 | 0.918 | f1: run_m17dx1mpy2smpd6hfz09g9gxed8j5px1, run_m1751yhms3zcrhmn0x13v292js8j44z8 (15s); run_m175n5v1q1mhh17vx8enh11ds18j4grb, run_m17dhacnt851z43y4a0r5c8wps8j4a7e (30s). f2: run_m17fngdzn2e8zm3nmg6abh0qz98j479x, run_m17436ayp9kq63q4anat3cmjqn8j4rvp (15s); run_m1703zvbsnn2xtps5g8dhybzw98j4rmc, run_m17f2jt1b2jxkktb8shvgb9kmh8j4ct3 (30s). f3: run_m17cvzakmxmntt9gp7sq8mdgh58j49k4, run_m17aegr3ztys288y6w7swyda198j5tg6 (15s); run_m17frjjd8arvc8n24mmjhhne798j51bq, run_m1780ytdgk4sjmfdvegjs3y3wx8j5bn2 (30s) |
| S1-S18 | sound effects (bonk, zip, bell, snip, stamp, creak, shh, seam ripper, thread pull, needle, jar lid, fishing line, card slide, hum, switch, dusk ambience, curtain, pizzicato) | ElevenLabs SFX | 2.592 | run_m170ssg7drsjq4ngvadhzwjpws8j4agg, run_m178aeq589jjgbw4p2q6kh7f218j449e, run_m171tss1sfpaafw9czqwa0f4798j4s1r, run_m173wef9v5ykk80k38xgz405sn8j5jbr, run_m17bkqk724wx90xe18mb54mj1n8j5gs4, run_m171skww15448zb347bt1epwan8j5r3k, run_m17b9emdw61877h48eff6gw6x58j52q2, run_m17aq2znf1hhs6tm4vc6vrdcbh8j5hhe, run_m173ssxazfpyc7jwzr08phd7fs8j4tcd, run_m175spzc4h20dkcbr9gcthe18x8j51ma, run_m178gqx0rcvbxqjsa54a1s56kh8j4dc9, run_m171kt6efvfaa2kskxjqvwr3kh8j5hvg, run_m176tbm1fd6jjb0n3p5pcemsax8j5svs, run_m17261wzqkq46n82mbhw2dvyvd8j4h6x, run_m17b11e97qcczt84fzx2eas0d18j50wy, run_m178p63px3rdkfxg52md472c8s8j5tgh, run_m172kyecp5v9f7k68e7b2cpehs8j48a1, run_m17d91x4f8y50hn5aesadka9r18j5mgd |

Running total after batch A + audio: US$5.85.

## Batch B and cut-outs (13 Nov 2026)

| # | What | Model | Cost (USD) | Result |
|---|---|---|---|---|
| B1 | Relit house "wrong" (black sky, flat floodlit facade, cold blue windows), edit of the dusk plate | i2i-gemini-3-pro 4K | 0.36 | run_m1767f8ma8dzys06vfcwgefj6d8j4h83 |
| B2 | Relit house "wrong", the other aspect | i2i-gemini-3-pro 4K | 0.36 | run_m17eq7xady4mg73qjsezt482r98j4bds |
| B3 | plain ghost, shrug pose (eyeless), edit of A1 | i2i-gemini-3-pro 4K | 0.36 | run_m1709k2725g891xhzsd2pkn50n8j4831 |
| C1-C4 | background removal | i2i-birefnet | 0.008 | run_m177ar0n4bxj5vanbnvqybj1x98j4y26, run_m17a0v563z2q88arrxw6b61vp98j43cz, run_m1769ba384bctn1mn1az7rba458j5f9m, run_m171w3f3aw8s88sywecdx2syhx8j4z9e |

Running total: US$6.94. Balance read on 14 Nov 2026: US$14.29 (21.23 - 14.29 = 6.94, matches). No video takes were bought: every move in the six films is code animation or the two existing stop-motion takes.

## Post-production notes

- Sound effects were peak-normalized to -1 dBFS (`promo/tools/normalize_sfx.py`); the untouched originals are in `promo/studio/public/audio/raw/`. Several ElevenLabs takes came back very quiet (pizzicato, jar lid, dusk, thread pull: peaks near -30 dBFS).
- Final films are mastered to -14 LUFS integrated, -1.5 dBTP (`promo/tools/master.py`, two-pass loudnorm, video stream copied).

## v2 remake (14 Nov 2026): real desk, one felt soul

Founder's notes on v1: sound not good, animation and keyframes could be better, use the AI more, too kid-like for developers and pro ChatGPT/Claude users. Decisions: photoreal night desk + code-drawn developer screens, one deadpan felt ghost, dark electronic score with real foley, stay within the US$14.29 balance, Film 3 retold for developers. Shot list: `promo/v2/SHOTS.md`.

| What | Model | Cost (USD) | Runs |
|---|---|---|---|
| Hero keyframe S1-h (desk at 2 a.m.) | i2i-gemini-3-pro 2K, ref: house ghost felt | 0.18 | run_m170xzhr0k1d6fbmxmbd20yrvh8j6yy3 |
| 12 keyframes: S1-h2 (dark screen edit), S1-v, S2-h/v, S3-h/v, S4-h/v (i2i, ref S1-h); S5-h/v, S6-h/v (is2i, refs S1-h + Root Cause) | Nano Banana Pro 2K | 2.16 | run_m177eqznnf5ve1avb1n2yb1tv58j7tgy, run_m1764z6bwh2bvnx4141wjmtttx8j7h2x, run_m176az14axrgxwkaddvrdb40s98j7xxn, run_m17e3m8f5qxc4feqtz9d1zgek58j6fqb, run_m175bs9xxm0eq2xm5g59xs0tfh8j6fpj, run_m174kjtw6a89yzrp0103496cxs8j6615, run_m170qee1t550bzejf7ckqm0m6d8j6yqa, run_m17dmhkr2bz7jrgmcnqe4sksps8j6gw4, run_m1763gedwcwz3ac4mwzjhhk34n8j7ste, run_m176ch9btdgr43wcx8exvwj1898j7rh0, run_m17049s6hjkkn14wvwf8ydk3yx8j6pk5, run_m171mdmnt29be7fe03ng39m2y58j6w3m |
| 12 clips, 5 s, 768P | MiniMax H3 Max i2v | 5.76 | run_m179enwkfv3pcbrt4nxyka8v798j6qg4, run_m17cjsa2c5qejvhm2a9ecfs6kh8j7drv, run_m177b2ea6m89mt44v52k0hfrhd8j62zy, run_m1715peamnegnzdk8gqjbv4sfs8j6vhf, run_m17btvv6c0shzawa7h2ekbx58d8j7psk, run_m1759z1qxd5t66zfrrmv63gmen8j61cr, run_m17a44qh4ty0e97n9enqxj18jx8j6175, run_m175j4jkzzd7y24hcgk742e7m58j6zk6, run_m17ex6wed6eam17sqgrch0kd9x8j65yk, run_m176hswj7vhjmyy1h91spg4qv18j7raj, run_m177adp2hf70rd2mfg4gxn5pzd8j7n70, run_m175kv7f98pn0wn1hs2vjptgpx8j6qq9 |
| 6 music beds (3 x 30 s, 3 x 15 s), dark minimal electronic, 120 BPM | ElevenLabs Music v2.5 | 0.459 | run_m17cp0ry07sjr7j1r03p0p65vh8j7vaf, run_m1735y956c4z8d1m6y7455hznx8j7nb8, run_m1782wc2z75kbkvzv0k2n73ha98j7947, run_m17argzczm92v31hh84z5nsjtn8j76ae, run_m17aq0htbhrmzpb9ryz36g4k5d8j7qey, run_m177sa9dsv26qdfn0hf3xznaw18j70x2 |
| 8 foley: keyboard, ping, phone buzz, room tone, low boom, jar, whoosh, UI tick | ElevenLabs SFX | 1.152 | run_m17dj1xd5yzb253t3mnwfzhkbx8j7ehr, run_m17atdx00fdzhc9gx0yqs04h9d8j76h1, run_m173e5ck0gnnncvjggwktfs3cd8j7bgb, run_m17br435xrm8ss7ntbgwr05n9n8j73s2, run_m17197srqgaa6ygd4s2s5kd0xn8j77jh, run_m17612sccqj4nr5t79e9e4tp558j6s8s, run_m175x8hh4g5k1876v64ta779p98j6dn8, run_m176dsm8ahvcd7dpjg1hzby87n8j70r4 |
| Reference upload: Root Cause (cast cut-out on plum) | asset_jd742p6368ajxdm5cmac8mbeax8j7d0j | free | |

v2 total: US$9.71. Project total: US$16.65. Expected balance after: about US$4.58.

## v3 sound menu (14 Nov 2026): back to felt, calmer and slower

Founder's notes on v2: style is wrong (back to the felt look), too fast and hard to take in, sound not good. Plan agreed: Film 1 vertical first, about 18 s, four beats, three lines at most, calmer felt motion; the founder picks the music by ear from a short menu before the edit.

| What | Model | Cost (USD) | Runs |
|---|---|---|---|
| 5 music options, 15 s each: lo-fi jazz, sly tango, heist jazz trio, felt piano, warm acoustic | ElevenLabs Music v2.5 | 0.255 | run_m1796hspkdj3axxxzmfhtsgtq58j6k51, run_m175kxs7dyxsc6pevkp826qbes8j6hb3, run_m174zj1v7jwkaymw4409jhp85h8j7t7m, run_m17d1qqdksdvwjwpv9varvf9p58j765x, run_m17316rz4jqt6wvrq6a6x8e1a18j66ht |

Levelled to -16 LUFS each in `promo/sound-menu/`. Project total: US$16.91. Balance after: about US$4.33.
