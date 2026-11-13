# Animation 2 on the page: the skeleton's exit, and the ghost rising in ball b

The founder's story for the skeleton: the door opens, it says "shh", then the door closes. The new exit clip replaces the reversed opening. Ball b gets its own clip: the ghost rises out of the clouds.

Your fix is committed as `aac3b6d`. The lead's own check passed: 5 performances at 4× CPU, all in order, 0 skipped, 0 stalls, holds at most 5.6 ms beyond plan, and 0 change on the static left door.

## Inputs

| What | Where |
|---|---|
| Exit clip: 48 frames at 12 fps, in Animation 1's box | `design/round-2/mascot/anim/skeleton-closet-exit/frames/` (git-ignored; `alpha.webm` is the source) |
| Ball clip: 49 frames at 12 fps, 783×990 | `design/round-2/mascot/anim/crystal-ball/frames/` (git-ignored; `alpha.webm` is the source) |
| Sheets | `sheet.jpg` in each folder |
| Player and frame tool | `assets/js/anim.js`, `tools/make-anim.mjs` (yours) |

## The skeleton

1. Exit beats: "shh" 1–8, a tiny wave 9–26, steps back 27–35, pulls the door shut 36–38, closed 39–48.
2. Story: the opening as now, a short "shh" hold, then the exit clip.
3. The whole "shh" beat (your hold plus exit 1–8) lasts about 1.2 s. Trim the hold to fit.
4. The joint must not pop. Cut from the hold frame that best matches exit frame 1, and show the joint in the wobble strip.
5. Register the exit to the same closed plate, and make one soft mask for both clips.
6. End the performance when the door is shut. The closed tail adds nothing.
7. The founder may still ask for a take without the wave. Keep the exit as its own list, so a new take swaps in with no player change.

## Ball b

1. Beats: clouds only 1–10, the ghost rises 11–16, floats and blinks 17–42, settles into the ball b pose 43–49. Frame 49 matches the ball b still.
2. Before its first view, the ball rests on a hidden frame near frame 8, so the wait is short. Swap from the still to that frame while the ball is still off screen.
3. View: when the agents section is at least 60% on screen, the ghost rises once and rests on frame 49.
4. Poke at rest (hover, tap, focus, Enter): the ghost dips back into the clouds and rises again. Nothing jumps at either end.
5. Label it with a verb, 1 to 3 words, that names the result, such as "Wake the ghost".
6. Reduced motion and no JS: the ball b still, with no clip frames fetched.
7. The globe, the cushion and the tassel never move. Keep the static alpha plus the ghost's path, so the dome stays as see-through as the still.
8. Put it in the landing's agents section and on `connect.html`. On `connect.html`, add only the `data-anim` hook and the script; the pages designer is idle.

## Budget

- The skeleton at most 1.0 MB, the ball at most 700 KB, both fetched lazily as now.
- Peak decoded memory at most 40 MB with both clips loaded.
- Drop exact and near repeats first. Lower the quality evenly only if that is not enough.

## Gate

The lead reruns an independent check, so report honestly.

- Desktop and phone, at 1× and 4× CPU: every performance in story order, 0 skipped frames, 0 stalls, and no hold more than 40 ms beyond plan.
- 5 hovers in 10 s start at most 2 performances per clip.
- Static parts change by 0 levels: the skeleton's left door, and the ball outside the dome.
- Reduced motion: stills only, and no clip requests.
- All rail gates still pass. No console errors, failed requests or overflow. Shots at 1440×900 and 390×844.
- Report a film sheet for each story, the sizes and the peak memory. Do not commit; the lead commits.
