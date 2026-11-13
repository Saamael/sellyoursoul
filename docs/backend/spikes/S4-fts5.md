# S4: D1 FTS5 on the acceptance questions

Date: 2026-11-14. Task 1.3. Tests: `test/worker/fts.test.ts` (workerd, 7 tests) and `src/answer/fts.test.ts` (node, pure parts). Code: `src/answer/fts.ts`.

Scope: local D1 only (Miniflare through `@cloudflare/vitest-plugin`). The remote preview D1 run is not done: builders may not touch the Cloudflare account. The lead repeats it once 1.2 is done (see "Remote run" below).

Data: the founder's arch-viz soul, read from outside the repo at test time and never copied in (39 chunks, 36 searchable after `about`, `index` and `intake` are left out). The test skips when the file is missing. Only chunk ids and scores are recorded here.

## Result

FTS5 works on D1 and ranks as well as `src/anthropic/search.ts`.

| Measure | FTS5 (`bm25(chunk_fts, 3.0, 1.0)`) | `search.ts` |
|---|---|---|
| Expected chunk in top 3, of 15 | 15 | 15 |
| Expected chunk first, of 15 | 13 (14 once `look.materials-imperfections` counts, as the brief allows) | 14 |

Where they differ:

- "colour scheme for a living room render": FTS5 puts `look.styling-layout` (5.11) first and `look.styling-dressing` (3.31, expected) second. `search.ts` has them the other way round. Both are in the top 3.
- "fingerprints and smudges on a mirror": both put `look.materials-imperfections` first and `look.materials-metal-glass` second. The brief accepts this.

Top 3 per question (FTS5 score, higher is better, which is `-bm25`):

| Question (short) | Top 3 |
|---|---|
| velvet sofa | look.materials-fabric-leather 10.13, mistakes.materials 6.49, look.materials-basics 3.51 |
| camera height | look.camera-composition 2.26, look.styling-layout 1.80, look.critique 1.66 |
| Unreal or Blender walkthrough | tool.unreal-when 11.68, tool.unreal-deliverables 10.64, mistakes.unreal 6.10 |
| herringbone floor | model.interior-elements 6.60, look.materials-wood-stone 0.70, tool.max-workflow 0.68 |
| SketchUp 100 times too big | tool.import-cleanup 6.39, tool.blender-workflow 6.09, tool.unreal-handoff 5.68 |
| V-Ray include exclude | look.light-tricks 7.41, tool.max-to-blender 4.38, tool.unreal-lookdev-render 3.51 |
| interior too dark | look.light-interior 4.54, mistakes.light 4.26, mistakes.camera-render-styling 3.05 |
| hang art above a sofa | look.styling-layout 11.54, look.styling-dressing 7.14, mistakes.camera-render-styling 5.87 |
| chesterfield tufting | model.upholstery 11.87 (the only match) |
| Forest Pack | tool.max-to-blender 8.70, tool.max-workflow 5.28, tool.unreal-handoff 4.72 |
| fingerprints on a mirror | look.materials-imperfections 7.70, look.materials-metal-glass 7.34, mistakes.materials 3.85 |
| Lumen flicker | tool.unreal-lookdev-render 10.43, tool.unreal-when 9.97, mistakes.unreal 9.78 |
| curtains with tieback | model.soft-decor 10.22, look.styling-dressing 4.38, look.materials-fabric-leather 3.77 |
| railing meets the post | model.profiles-railings 7.09, mistakes.modeling 4.19, tool.unreal-handoff 3.59 |
| colour scheme | look.styling-layout 5.11, look.styling-dressing 3.31, look.light-principles 0.10 |

## The not-covered floor does not carry over

The full FTS5 score cannot be the "not covered" floor that doc 04 E6 set from `search.ts` (lowest real 13.1, sourdough 3.8, floor 6).

| Signal | Lowest real question | "how to bake sourdough bread" |
|---|---|---|
| Full FTS5 score (head 3x, body 1x) | 2.26 ("camera height") | 2.67 (`tool.import-cleanup`) |
| `search.ts` score | 13.1 | 3.8 |
| FTS5 head-only score | 3.07 | 0 |

- bm25 is not on a fixed scale. It depends on the corpus, so 5 or 6 means different things in different souls. Body words such as "bake" and "bread" give the sourdough question a score above the lowest real one.
- Head-only (id words, title, `Load when`) separates cleanly on this soul: the sourdough question matches no head at all. `FtsChunkSearch.headScore()` returns it; 0 means nothing in the soul's own list of covered questions matches.
- Recommendation: not covered when the model names no chunk and `headScore` is under 1. The margin is one sample wide (3.07 against 0), so recalibrate when 1.8 or 2.x has a second soul. Because a model pick can still rescue a question, this only gates the no-pick case, as E6 already says.

## Choices in `src/answer/fts.ts`

- Interface: `ChunkSearch.search(soulId, version, question, k) -> {id, score}[]`, higher score first. No bodies leave the module.
- MATCH builder: lower-case, hyphens split, letters and digits only, the same stop words as `search.ts`, at most 24 tokens of at most 40 characters, each double-quoted and joined with OR. No FTS5 operator, column filter or `NEAR` can come from a question. The string is passed as a bound parameter. A question of stop words only returns no hits without querying.
- Lower-casing at index time (`chunkHead`, `chunkBody`) and at query time. `unicode61` folds case too, so this is a belt and braces step that keeps the stored text predictable.
- Head is `id words + title + load_when`; id dots and hyphens become spaces, so "light interior" matches `look.light-interior`.
- `bm25(chunk_fts, 3.0, 1.0, 0.0, 0.0, 0.0)`: one weight per column in table order, and the 3 UNINDEXED columns need a weight each. Ties break on the later chunk id first, as in `search.ts`.
- `indexStatements()` returns the INSERTs for the publish batch; `deleteIndexStatement()` removes a version or a whole soul. Both use `prepare().bind()`.
- Filtering by `soul_id` and `version` on UNINDEXED columns works, and results never cross souls or versions (tested).
- `MemoryChunkSearch` wraps `search.ts` behind the same interface. It is not needed for ranking (FTS5 passed) and is kept only as the fallback design section 3 promises. Its scores are on a different scale from FTS5.

## Weak spots

- No stemming (`unicode61`). "curtains" does not match "curtain", and British "colour" does not match "color". It did not cost an acceptance question here. A `porter` tokenizer would need a migration, so it is a request, not a change.
- Short queries rank flat: "camera height" scores 2.26 first and 1.66 third, so the top 3 is close to a tie there. The model pick (E4) has to carry that case.

## Remote run

Not done. To repeat on the preview D1 after 1.2: apply `migrations/`, insert the same chunk rows with `indexStatements`, then run the SELECT in `FtsChunkSearch.search` for the 15 questions with `wrangler d1 execute <preview db> --remote`. Compare top 3 and the head-only score with the table above.

## Requests

- Owner of the design (section 3 / doc 04 E6): replace the `search.ts` floor with the head-only rule above, or confirm to keep an in-process floor.
- Owner of `migrations/` (1.2): optional, a `porter unicode61` tokenizer on `chunk_fts` if stemming matters. Not needed to pass the acceptance questions.
- Owner of `src/keys/` (not mine): `npm run typecheck` fails on `src/keys/keys.test.ts(49)` and `src/keys/mint.ts(67)`. My files typecheck.
