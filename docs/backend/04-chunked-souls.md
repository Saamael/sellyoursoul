# 04. Chunked souls: format, upload, picking, answering

Date: 2026-11-13. Status: draft for the lead to merge into design.md. Written from the founder's private chunked-souls notes (not in the public repo; they win over `CHUNKED-SOULS-BRIEF.md`), then built and measured on the founder's arch-viz soul (`spikes/anthropic/chunked.ts`, `docs/backend/spikes/S3-chunked-archvyz.md`). Code: `src/anthropic/soul-format.ts`, `search.ts`, `pick.ts`, `answer-chunks.ts`, `verbatim.ts`, `soul-check.ts`, `chunk-map.ts`. 89 tests pass (`node --test "src/**/*.test.ts"`). Section 12 adds intake (the buyer's setup) on top of all of this.

## 1. Summary

- A soul is a set of chunks in one file. A chunk starts at `## id: Title` and has a required `Load when:` line. The server parses and checks the file in code, in about 6 ms for 2,082 lines. The arch-viz soul parses to 39 chunks with 0 problems.
- Opus is not needed to split a well-formed soul. For a well-formed file Opus only checks it (hidden orders, names, know-how) and suggests better `Load when` lines. Measured: US$0.37 and 10 s for an 80,000-token soul. For a file that does not follow the format, Opus proposes a chunk map (ids, titles, `Load when`, line ranges) and the owner approves it before anything is saved. Measured: US$0.50 and 57 s, and on the well-formed file it kept all 39 chunks with identical line ranges.
- Answers pick chunks with word search plus a model that names ids from the index. No embeddings. On the 15 acceptance questions: word search 15 of 15 in the top 3 (and 15 of 15 first), the model alone 15 of 15, merged 15 of 15.
- The answering model sees the about section and 2 or 3 chunks. Measured prompts: about 8,350 tokens with 3 chunks. Two chunks come to about 6,200, so "about 5,000 input tokens" needs 1 to 2 chunks or smaller chunks (section 6).
- Per answer (3 chunks, warm): Haiku 0.09¢, Sonnet 2.0¢, Opus 4.3¢. At the 5¢ price the house keeps 1.5¢, so only Haiku clearly fits. See section 8.

## 2. Decisions

| # | Decision | Choice | Why | Rejected |
|---|---|---|---|---|
| E1 | Who splits the file | Code, at `## id: Title` lines outside code fences | Free, instant, exact, and the seller's own split is the contract. | Opus splits every upload (US$0.50 and 57 s for a split the file already has). |
| E2 | Opus on a well-formed soul | Check only: judge findings by class and line, quality score, tags, up to 8 suggestions. Never rewrites text. | The judge work from doc 03 still needs a reader of the whole soul. Measured: 5 suggestions, 0 findings, quality 9. | Skipping the judge for formatted souls (hidden orders would pass). |
| E3 | Opus on a file that does not follow the format | Proposes a chunk map; the drop page or the seller's agent shows it; nothing saved until the owner confirms | The seller approved their words, not our split. The map points at line ranges and holds no rewritten text. | Saving Opus's split without a yes. |
| E4 | Picking | Word search (top 5) merged with the model naming ids from the index; 3 chunks at most, plus 2 linked chunks only when the model asks | Matches the founder's brief. Both halves hit 15 of 15 here; each covers the other's blind spot (words versus synonyms). | Embeddings and a vector index. |
| E5 | Picker model | Haiku 5.5, effort `low` | Same accuracy as Sonnet here, at US$0.0001 warm against US$0.0016. | Sonnet or Opus as picker. |
| E6 | Not covered | The model names no chunk and the best word-search score is under a floor. No answer call, no charge. | Costs nothing and is fast. On the arch-viz soul the lowest top score among the 15 real questions is 13.1; "how to bake sourdough bread" scored 3.8. Floor 6 (half the lowest). | Always calling the answering model. |
| E7 | Not-covered sentence | `Not covered in this soul. Ask me directly.` (the founder's, spoken by the soul). All three models returned it exactly when forced. | Founder decision. | The voice.md style for this line. |
| E8 | Verbatim limit | 20 consecutive words and 35% copied, as P5. Implemented in `verbatim.ts`. | `security.md` and doc 03 D10. | The founder agent's 25 words. |
| E9 | Chunk bodies | In D1 (about 6 to 8 KB each), with the whole file in R2 per version | Chunk reads must be fast and joinable to FTS5. Doc 01 notes the 2 MB D1 row cap; a chunk is far below it. | Bodies in R2 (one fetch per chunk). |
| E10 | Version rule | Every upload is a new version; old versions stay; a version goes live only after the owner confirms. The author sees changed chunks by hash. | Founder brief. `hashChunks` and `changedChunks` do it. | Overwriting. |

## 3. The file format (contract with sellers)

```text
# <soul name>                         optional title and intro text
## about: Who this soul is            always loaded; Load when is optional here
## index: What this soul covers       always loaded; generated if missing
## look.light-interior: Interior light
Load when: lighting an interior, a dark room, window glass letting light in
Applies to: Blender 5.1 (Cycles)      optional
... body ...
Links: [[look.light-principles]]       optional; [[id]] works anywhere in the body
```

Rules checked in `parseSoul` (every problem is listed, by code, id and line number; never by text):

| Code | When |
|---|---|
| `empty` | no text |
| `file_too_big` | over the byte cap |
| `too_many_chunks` | over the chunk cap |
| `bad_heading` | a `## ` line that is not `## id: Title` (ids use `a-z`, `0-9`, `.` and `-`) |
| `loose_text` | text before the first chunk, other than a `# title` line and its intro |
| `duplicate_id` | the same id twice |
| `no_about` | no `about` chunk |
| `missing_load_when` | a chunk other than `about` and `index` has no `Load when:` within its first 5 lines |
| `broken_link` | a `[[id]]` with no such chunk (links inside code fences are ignored) |
| `chunk_too_big` | over 1,100 words (warning from 1,000) |

Two corrections to the founder's numbers, from the real soul:

- The soul has 873 words per chunk on average, which is about 2,100 tokens (80,370 tokens over 39 chunks), not 500 to 1,300. The largest is 985 words, about 2,550 tokens. The author's own builder fails above 1,100 words, so use words, not tokens, as the limit. A 1,300-token limit would reject almost every chunk of the example soul.
- `about` is about 560 tokens by estimate, and the cached prefix (preamble plus about) measured 1,014 tokens. The index is 37 lines and 15 KB. With the preamble and about, the cached pick prefix measured about 6,700 tokens, not the 1,400 the founder agent estimated for about plus index. It is the cost of the pick step, not the answer step.

Tests that passed on the real file (in memory, no change to the file): the soul as it is (39 chunks, 0 problems); a renamed link target (`broken_link`); a duplicated heading (`duplicate_id`, plus a `broken_link` because its target vanished); a `## ` line inside a code fence (still 39 chunks, 0 problems); a chunk with no `Load when` (`missing_load_when` on that id); no `about`; loose text; a chunk over 1,100 words.

Sections for growth: past about 80 chunks, one `index.<section>` chunk per section and a root index that lists sections only. `parseSoul` already derives `section` from the id; `generateIndex` groups by it.

## 4. Upload

```mermaid
sequenceDiagram
  participant S as Seller agent or /drop
  participant W as API Worker
  participant A as Anthropic
  S->>W: POST /api/souls (soul text)
  W->>W: normalise, size caps, parseSoul (6 ms)
  alt follows the format, 0 problems
    W->>A: Opus check (judge + suggestions), streamed
    W-->>S: NDJSON progress, then a draft version
  else problems
    W-->>S: 422 with every problem (code, id, line). Nothing saved
  else not in the format at all
    W->>A: Opus chunk map (streamed), checked in code
    W-->>S: the proposed map for approval. Nothing saved yet
  end
  S->>W: confirm (soul key)
  W->>W: write R2 version, D1 chunks, FTS5 rows; publish
```

- Scan order for the security rules is unchanged: normalise, parse and size, secrets, injection rules, Opus judge. Parsing now sits where "parse and schema" was. The secret and contact-data scrub of doc 03 section 3.3 runs on each chunk body before storage.
- The judge reads the whole file with line numbers. Findings are `{class, line}`. The model's suggestions for a `Load when` line are the model's words, shown to the seller as proposals, never written into the soul.
- Opus check call: `buildCheckRequest`. No cache breakpoint (it runs once per upload). Opus map call: `buildMapRequest`, checked by `checkMap` (ranges tile every line once, ids unique and well-formed, every link resolves, size limits). In the run it passed all checks and matched the soul's own split on 39 of 39 chunks and 39 of 39 line ranges.
- Timing changes doc 03 D3. The check call took 10 s for 88,000 input tokens and fits a streamed NDJSON reply. The map call took 57 s for 7,350 output tokens (about 130 tokens a second), so a map for a large unformatted soul should be an approval step with polling, not part of a 20 s request.

### Caps (proposal)

Opus 5.5 has a 1M-token context window and a 128K output limit, with no long-prompt surcharge (Anthropic pricing and models pages, 2026-11-13). The binding limits are cost and time, not the window.

| Cap | Proposal | Reason |
|---|---|---|
| File size | 750,000 bytes (about 300,000 tokens at 2.5 bytes a token) | The check call costs US$4 per million input tokens plus about 9% for line numbers: US$0.37 for 80,000 tokens, about US$1.35 for 300,000. A 1M-token file would cost about US$4.40 and use half of the 2M tokens a minute that Opus 5.5 allows. |
| Chunks | 400 | Map output is about 190 tokens a chunk (7,350 for 39): 400 chunks is 75,000 tokens and several minutes. Also the index must stay small enough to cache and read. |
| Words per chunk | 1,100 | The author's builder limit. About 2,700 tokens. |
| Map mode (file not in the format) | 120,000 tokens and 150 chunks | Map output time and cost grow with chunk count. At 150 chunks: about 28,000 output tokens (3.5 minutes) for US$0.57, plus about US$0.53 for 120,000 tokens in: about US$1.10. |
| Index (pick step) | 150 lines before sections are needed | 37 lines cost about 5,000 tokens. Beyond 150 lines use the sections rule above. |

Cost of one upload (Opus 5.5, measured for 80,000 tokens, projected for the cap):

| Soul | Check mode | Map mode |
|---|---|---|
| 80,000 tokens, 39 chunks | US$0.37, 10 s | US$0.50, 57 s |
| 300,000 tokens, 150 chunks (check) | about US$1.35, about 25 s | not allowed (over the map-mode cap) |

## 5. Answering

1. Load `about` and the generated index for the published version. In the Worker both come from D1; they are the same for every question.
2. Word search over `id + title + Load when` (3x) and the body, top 5. In the Worker this is D1 FTS5 (section 7).
3. Pick call (Haiku 5.5, effort `low`, structured output `{chunks: [], also_load: []}`): the model sees about, index lines (`id | title | Load when | links`), and the question. `resolvePickParsed` drops unknown ids, keeps 3 picks, and accepts an `also_load` id only when a chosen chunk links to it (at most 2).
4. Merge (`mergePicks`): chunks both found first, then the model's and the search's picks in turn, up to 3. In the run the third slot was nearly always search filler that did not help the answer; start with 2 (see section 6).
5. If the model named nothing and the best score is under the floor, reply with the not-covered sentence. No answer call, no charge.
6. Answer call: `buildChunkAnswerRequest`.
   - `system[0]` = preamble + about in the nonce fence, 1-hour cache breakpoint (the same for every question).
   - `system[1]` = the chosen chunks in the same fence, each under `=== chunk <id>: <Title> ===`. No breakpoint by default.
   - `system[2]` = the answering frame (`chunkFrame`), which comes last. It carries the exact not-covered sentence, the 15-word line limit, the `[CHECK]` rule and chunk ids for `sections_used`.
   - User turn: question, context, earlier turns and the one-line reminder.
7. Output guards from doc 03 (G1 to G5) are unchanged. G2 now checks `sections_used` against the loaded chunk ids (`validChunkIds`). G3 is `checkVerbatim` against the loaded chunk bodies.
8. Store: version, chunk ids, tokens, cost, covered. Not-covered questions go on the author's to-do list.
9. The buyer gets the answer text only. No chunk bodies and, by default, no chunk titles (see section 9).

What can be cached: the about prefix (about 1,000 tokens) and, for the pick step, about plus index (about 6,700 tokens with the preamble). The chosen chunks change per question, so the answer step caches little. Measured: the answer step read 1,014 tokens from cache on every warm call, which saves very little; a 5-minute breakpoint on the chunk block pays only for follow-up questions in one chat. Caching matters for the pick step: Haiku picks cost US$0.0001 warm against US$0.0014 cold.

## 6. Quality and cost, measured

From S3 (8 blind questions plus a not-covered one, 3 models, same chunks, effort `medium`):

| | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 |
|---|---|---|---|
| Measured cost per answer, 3 chunks, about 8,350 prompt tokens | US$0.00094 | US$0.0204 | US$0.0425 |
| At about 5,000 input tokens, about cached (warm) | US$0.00062 | US$0.0141 | US$0.0298 |
| Mean output tokens | 343 | 515 | 599 |
| Mean time to first token | 0.9 s | 1.0 s | 0.9 s |
| Mean total time | 2.5 s | 4.3 s | 6.1 s |
| Verbatim guard failures (of 9; 20 words or 35%) | 0 | 2 | 0 |
| Not-covered sentence exact | yes | yes | yes |

Reading the blind answers, all three are correct and grounded; Sonnet and Opus add more structure and side cases, and Opus is the most careful. The gap on this soul is small. Details and the blind answers are in the S3 doc.

Picking (15 acceptance questions): word search 15/15 top 3 and 15/15 first; Haiku alone 15/15 and 15/15; Sonnet alone 15/15 and 15/15; merged 15/15 at 1, 2 or 3 chunks. The acceptance set is the founder agent's, written against the prototype, so a perfect score is partly expected; a harder set (synonyms, two-topic questions, questions with no word overlap) is the next test. The merge was kept because it is free and keeps a safety net: if the model misses, the search still finds the chunk, and the other way round.

Input budget: the founder asked for about 5,000 tokens. Preamble, about and the frame come to about 1,900 tokens, so 5,000 leaves room for one chunk of 2,100 tokens plus the question. Two chunks give about 6,200 and three about 8,350. Options: (a) load 2 chunks by default and 3 only when the model and the search disagree on the first; (b) ask sellers for smaller chunks (400 to 600 words, which is what the founder's brief says); (c) accept about 8,000 tokens and price it.

## 7. Storage and search in D1

D1 supports FTS5 ("FTS5 module for full-text search, including fts5vocab", Cloudflare D1 SQL statements page, checked 2026-11-13). `bm25()` takes one weight per column and returns lower numbers for better matches. Proposed tables:

```sql
CREATE TABLE soul_chunks (
  soul_version_id TEXT NOT NULL, chunk_id TEXT NOT NULL, section TEXT NOT NULL,
  title TEXT NOT NULL, load_when TEXT NOT NULL, applies_to TEXT NOT NULL DEFAULT ',
  links_out TEXT NOT NULL DEFAULT '[]', words INTEGER NOT NULL, tokens INTEGER NOT NULL,
  hash TEXT NOT NULL, body TEXT NOT NULL,
  PRIMARY KEY (soul_version_id, chunk_id)
);
CREATE VIRTUAL TABLE chunk_fts USING fts5(head, body, soul_version_id UNINDEXED, chunk_id UNINDEXED, tokenize = 'unicode61');
-- head = id with dots as spaces + title + load_when, lower-cased
SELECT chunk_id FROM chunk_fts WHERE chunk_fts MATCH ?1 AND soul_version_id = ?2 ORDER BY bm25(chunk_fts, 3.0, 1.0) LIMIT 5;
```

Notes:

- Build the MATCH string in code from lower-cased words joined with OR, each word quoted, after dropping the stop words in `search.ts`. A community report says D1's FTS5 matched case-sensitively, so lower-case at index time and at query time.
- The spike uses the TypeScript scorer in `search.ts` (IDF weighted, 3x for id, title and Load when, term counts capped). FTS5 bm25 is not the same formula. The acceptance set must be run against D1 itself in the Worker tests before launch. I did not test D1 here.
- Use bound parameters (`prepare().bind()`), never string-built SQL, as `security.md` requires.
- Deleting a soul removes the R2 objects, the D1 chunk rows and the FTS5 rows together.

## 8. Money

Price 5¢; the soul gets 3.5¢ and the house 1.5¢. Model cost per answer, measured with the full pick step added (Haiku, warm, US$0.0001):

| Answering model | Cost, 3 chunks | Cost, about 5,000 tokens | Against the house's 1.5¢ |
|---|---|---|---|
| Haiku 5.5 | 0.09¢ | 0.06¢ | Well under |
| Sonnet 5.5 | 2.0¢ | 1.4¢ | 0.5¢ over with 3 chunks, 0.1¢ under with 5,000 tokens |
| Opus 5.5 | 4.3¢ | 3.0¢ | 1.5 to 2.8¢ over |

With US$1,000 a month of credit: about 1,000,000 Haiku answers, 70,000 Sonnet answers or 33,000 Opus answers (at 3¢). That is plenty for a hackathon. For a live marketplace Opus needs a price near 10¢ to keep the house whole. The ledger rule is unchanged: the split sums to the price and no balance goes negative; model cost is a margin question, not a ledger question.

Uploads add US$0.37 (check) or US$0.50 (map) per 80,000-token soul. Not-covered answers cost the picker only (about 0.01¢ warm).

## 9. Open decisions, with a recommendation each

| Question | Recommendation |
|---|---|
| Answering model | Haiku 5.5 by default; Sonnet 5.5 as an upgrade; Opus 5.5 only with a higher price or for demos. Founder to decide; he picked Opus in the S2 blind read. |
| Chunk titles shown to buyers | No by default; show "Drawn from" as section names (the part of the id before the first dot, for example "look"), which leak little. Titles can reveal the table of contents of a soul, which helps scraping. |
| Generated index | Yes. Generate it in code when missing (`generateIndex`), and always build the pick index from parsed chunks, so a stale seller index cannot mislead the picker. |
| Languages | Word search here is for English text (the spike tokenizer keeps only a to z and digits). Keep model naming of ids as the main route for other languages and test it before promising them. |
| Soul-to-soul search (which soul answers this) | Not covered by chunking. Keep the one-card-per-soul search of doc 03 section 3.5 (embeddings of a short card), or replace it with the same word search over soul names, domains and tags. Founder to decide whether "no embeddings" extends to soul search. |
| Stemming | Plain `unicode61` matches the prototype. Test `porter unicode61` on a harder question set before adopting it. |

## 10. What changes in other documents

Doc 01 (architecture):

- D15 storage: R2 keeps one object per version; D1 gets `soul_chunks` and `chunk_fts`. Chunk bodies are read server-side only.
- D3 scan timing: parse first (6 ms); the Opus check streams (about 10 s for 80,000 tokens); the map for an unformatted file is an approval step.
- D17 model-call log: add purposes `pick`, `check` and `map`; `answer` rows get `chunks_loaded` and the chunk ids.
- D19 tests: add the acceptance-question test against D1 FTS5 and the parse tests of `soulformat.test.ts`.

Doc 03 (answer engine and trust):

- Section 3.1 (soul.md format): replaced by section 3 here. Frontmatter is no longer required; `name`, `domain` and tags come from the `# title` line, the about chunk and the Opus check (the judge returns tags).
- Section 3.2 (upload scan): "parse and schema" becomes `parseSoul`; the Haiku judge becomes the Opus check; add map mode.
- D2 and the 80,000-token cap: replaced by the caps in section 4. `count_tokens` is still used to size the file; the per-chunk limit is in words.
- D6 prompt layout: three system blocks (about, chunks, frame) instead of two; the rules still come last.
- D8 answer schema: `sections_used` holds chunk ids, not `§n.m` ids.
- D9 billing rule: unchanged, plus "no chunk picked means no charge".
- D10 and G3: unchanged (20 words, 35%). Sonnet failed it on 2 of 9 answers.
- Section 3.4 cost tables: replace with section 8 here. A cold 26,000-token answer no longer exists; the large cached block is gone.
- Section 3.5: the soul card is now optional (see section 9).
- Section 3.6 (upload judge): the same checks, now on a formatted file.

Requirements:

- R-F1: drop the frontmatter requirement. A soul has a `# title` line, an `about` chunk, and chunks with `Load when` lines.
- R-F2: replace "named sections" with the chunk format of section 3. The exact format and its checks live in `soul-format.ts`.
- R-F3: replace "reject any soul over 80K tokens" with the caps in section 4 (750,000 bytes, 400 chunks, 1,100 words a chunk). Keep the 20K to 30K token target? The founder's soul is 80,000 tokens, so drop the target.
- R-F4: the schema is now the parser (`parseSoul`) shared by the scanner and the tests.
- R-P3: the seller prompt must make the agent write chunks in the format: `## id: Title`, a `Load when:` line, 400 to 1,000 words, links as `[[id]]`, an `about` chunk, and no secrets, names or orders to an AI. The consent step is unchanged. Step 10 adds "confirm the version" after the upload reply. The prompt is a product artifact owned by someone else; I did not edit it.
- New: R-F5 "versions and confirm": every upload is a new version; the owner confirms before it is live; old versions are kept.

## 11. Not done and unverified

- D1 FTS5 itself: not run. The ranking in the spike is a TypeScript port.
- The 15 acceptance questions are the founder agent's. They scored 15 of 15 in every mode, so they do not separate the modes. I did not write a harder set.
- Quality is one sample per question on one soul, read once. It is a first read.
- The Opus map was run once, on a file that already had the format. I did not run it on an unformatted soul.
- The pipeline's not-covered rule was tested on one off-topic question.
- I did not run the premium case where `also_load` links are requested: the pickers never asked for any link in 32 picks.

## 12. Intake: the soul asks for the buyer's setup before it answers

Date: 2026-11-13. Written after the founder's idea: the best answer depends on the buyer's setup (Blender or 3ds Max; Cycles, EEVEE, V-Ray or Corona; or, for an AI-image soul, text-to-image or image-to-image and which tool). The soul should get what it needs before it answers, and the buyer's agent should supply it, asking its person only when it has to. Built and tested: `src/anthropic/intake.ts`, `ask.ts`, and changes in `soul-format.ts`, `soul-check.ts`, `pick.ts`. 89 tests pass (`node --test "src/**/*.test.ts"`). Runner: `spikes/anthropic/intake.ts`; gate stability: `spikes/anthropic/intake-stability.ts`. Founder-facing answers are in `.private/chunked/S4-intake-archvyz.md`, not in the repo.

### 12.1 Decisions

| # | Decision | Choice | Why | Rejected |
|---|---|---|---|---|
| I1 | Where intake lives | An optional `## intake: What I need to know` chunk, one line per field: `- name | question | value, value, other` | Same file, same parser, same version rules as every other chunk. The author sees it and approves it. | A separate schema file (a second thing to keep in step). |
| I2 | Which chunks depend on which field | An optional line in a chunk, `Depends on: app, renderer`. The Opus check proposes these lines; the author approves them. Until approved they sit beside the soul as an overlay, never in the text. | The gate needs to know which chunks branch on setup. Measured: without these hints Haiku guessed from titles and over-asked (section 12.5). | Letting the gate guess from the index alone. |
| I3 | Who writes the questions the agent is told to ask | The author's own intake lines, copied into the reply by code | No model-written text from an untrusted soul reaches the buyer's agent (doc 03 D12). The questions are fixed and reviewed. | A model writing a tailored question per call. |
| I4 | The gate | Haiku, in the same call as the chunk pick. It returns `depends_on`: fields named by the chosen chunks' `setup:` hints that the asker did not give. Code then drops unknown names and names that were given. | One call, about US$0.00015 warm. | A second call that reads the chunk bodies (not needed once the hints exist). |
| I5 | Setup stated in the question | Code fills a field when exactly one of its listed values appears as a whole word in the question ("in Blender with Cycles"). The agent's own context wins. | Haiku asked for a renderer even when the question named it (8 of 8 runs). Code is stable and free. | Trusting the model to see it. |
| I6 | No answer when the setup is missing | Reply `needs_context`: 1 to 3 questions, `charged: false`, and no answer model is called | Founder's rule. Also the cheapest path. | Answering for a guessed setup. |
| I7 | When the gate says "does not depend" | Answer as now. The frame adds one line naming the missing fields, and asks the model to start with one short "Assuming ..." sentence only if the chunks give different advice by setup. | Founder's rule: say which setup the answer assumes. | Silence. |
| I8 | Elicitation | Optional. If the client declares form-mode elicitation, the server may send one `elicitation/create` for the missing fields in the same call and continue with the answers. A decline or an empty answer gives `needs_context`. `needs_context` is always the fallback. | Not all clients support it (section 12.4). | Relying on elicitation. |

### 12.2 The format

```text
## intake: What I need to know

Tell me your setup so the settings fit.

- app | Which 3D app do you work in? | Blender, 3ds Max, other
- renderer | Which renderer do you use? | Cycles, EEVEE, V-Ray, Corona, other
- notes | Anything else about your scene? |
```

- `name`: lower-case letters, digits and underscores, starting with a letter, at most 32 characters. Question at most 160 characters. At most 12 values of at most 40 characters. At most 6 fields. A list that includes `other`, or has no values, is open (examples). Any other list is closed.
- The chunk needs no `Load when`. It is never searched, never picked and never loaded into an answer: the buyer's setup reaches the model as data in the question turn instead.
- Problems, by code, id and line: `intake_bad_line`, `intake_duplicate_field`, `intake_too_many_fields`, `intake_no_fields`, `intake_unknown_field` (a `Depends on:` line names a field the intake does not list).
- A soul with no intake chunk works exactly as before (`intake` is `null`).

### 12.3 What the buyer's agent sees, and the reply

- `search_souls` results and a soul's card return `intake`: `[{name, question, values, open}]` (`intakeForCard`).
- `ask_soul` takes `{soul_id, question, context}`. `context` is an object of `name: string`, at most 12 keys, at most 2,000 bytes, each value at most 120 characters. Its schema is built per soul from the intake (`contextInputSchema`). Unknown keys are dropped and counted, never echoed. Values of `unknown`, `n/a`, `idk` and the like count as missing. A value off a closed list is kept and flagged. Control and bidi characters are stripped. Context is untrusted data: it goes into the user turn inside the `<context>` tag, escaped.
- The `ask_soul` tool description is fixed text (`ASK_SOUL_DESCRIPTION`; nothing from a soul goes into it). It tells the agent to fill `context` from what it already knows about its person's work, to ask the person only for what it cannot tell, never to guess, and that a `needs_context` reply costs nothing. It also says not to put secrets or personal details in context.
- The reply when the setup is missing:

```json
{
  "status": "needs_context",
  "charged": false,
  "questions": [
    { "field": "renderer", "question": "Which renderer do you use?", "values": ["Cycles", "EEVEE", "V-Ray", "Corona", "other"], "open": true }
  ],
  "message": "This soul's answer depends on your setup. Nothing was charged. Ask your person these questions, then call again with the answers in context."
}
```

- Other statuses: `answered` (with `charged`, chunk ids, the setup used, the fields still missing and the fields inferred from the question), `not_covered` (the founder's sentence, no charge) and `invalid`. Billing rule D9 is unchanged: `needs_context` and `not_covered` are never charged.
- The ledger: nothing is held for a `needs_context` call. The agent calls again with the answers, which is a new ask.

### 12.4 MCP elicitation: spec and client support

Checked 2026-11-13.

- **The protocol.** Elicitation lets a server ask the user for input during a request. Form mode collects structured data through the client, with a flat JSON Schema of primitives and enums. URL mode sends the user to a page, and the data does not pass through the client ([spec, draft](https://modelcontextprotocol.io/specification/draft/client/elicitation)). A client must declare the capability, and a server must not send a mode the client did not declare. In revision 2026-07-28 the declaration travels in `_meta` on every request, and the server asks by returning an `InputRequiredResult` that holds an `elicitation/create` request ([client matrix with the spec wording, dated 2026-10-26](https://modelcontextprotocol.info/docs/clients/)). An empty `elicitation` object means form mode only. The spec forbids using form mode for sensitive data ([2025-06-18 elicitation page](https://modelcontextprotocol.io/specification/2025-06-18/client/elicitation)); intake fields are about the person's tools, not secrets, so form mode is allowed, and the tool description says not to put secrets in context.
- **Stateless servers.** Because `InputRequiredResult` ends the request and the client retries, a Worker does not have to hold a stream open while the person types ([a Cloudflare Workers write-up, secondary source](https://rizzdev.hashnode.dev/mcp-elicitation-no-longer-holds-a-stream)). I did not test this against a real client, and I did not verify the exact retry shape, so the design returns `needs_context` as the portable path. `ask()` takes an optional `elicit` callback for transports that can ask in-call; the same `elicitRequest` object is what a stateless server would return as the input request.

| Client | Elicitation | Source and caveat |
|---|---|---|
| Claude Code | Yes, form and URL modes | Vendor page: "MCP servers can request structured input from you mid-task using elicitation" ([Claude Code MCP docs](https://code.claude.com/docs/en/mcp), quoted in the [client matrix](https://modelcontextprotocol.info/docs/clients/)). The matrix measured version 2.1.292 declaring `form` and `url`. Served only in interactive terminal sessions, so a headless run needs the `needs_context` path. |
| Cursor | Yes | Vendor wording "Elicitation Supported" ([client matrix](https://modelcontextprotocol.info/docs/clients/), [Cursor listed in a client guide](https://eseospace.com/blog/learn-mcp-choosing-a-client/)). |
| VS Code (Copilot) | Yes | Vendor wording "Elicitation: request input from the user" ([client matrix](https://modelcontextprotocol.info/docs/clients/)). |
| Kiro | Yes | IDE 0.10 changelog: servers "can also request additional input from you through elicitation" ([kiro.dev changelog](https://kiro.dev/changelog/ide/0-10/)); CLI 2.34.0 shipped MCP Elicitation ([kiro.dev changelog](https://kiro.dev/changelog/cli/2-34/), whose text I could not read; a [secondary article](https://note.com/newtat/n/n1c1f6ac70015) dates it 2026-10-23). An old issue ([#4580](https://github.com/kirodotdev/Kiro/issues/4580), December 2025) says it was missing; the changelogs supersede it. URL mode is still a request ([#4785](https://github.com/kirodotdev/Kiro/issues/4785)). |
| Claude apps (claude.ai, Desktop, mobile) | Not confirmed | A GitHub issue says the Desktop app does not support it, and that only the CLI does ([anthropics/claude-code #41110](https://github.com/anthropics/claude-code/issues/41110), March 2026). I found no later statement. Treat as unsupported. |
| ChatGPT | Not confirmed | OpenAI's pages on custom MCP servers and developer mode ([help article](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt-beta)) do not mention elicitation, and custom servers are limited to Business and Enterprise/Edu on the web. Treat as unsupported. |

Consequence: elicitation helps in Claude Code (interactive), Cursor, VS Code and Kiro. For everyone else, and for any agent running without a person at the keyboard, `needs_context` is the path, and it works the same everywhere. Build `needs_context` first; elicitation is an extra on top. A client's declaration is checked with `clientSupportsFormElicitation` before the server sends anything.

### 12.5 Measured on the arch-viz soul

The soul has no intake chunk. The Opus check (the same call as the upload check, now with an intake suggestion and a `branches` list) proposed one; I added it in memory only. The founder's file was not edited. Gate: Haiku 5.5. Answers: Opus 5.5. Spend for this work: US$1.91 of the US$2.00 cap.

The Opus check:

| Run | Cost | Time | Suggested intake | Chunks that depend on a field |
|---|---|---|---|---|
| A, without the strictness rule | US$0.40 | 21 s | 2 fields (app, renderer) | 31 of 37 (app 28, renderer 5) |
| B, told to be strict about "side by side" answers | US$0.39 | 17 s | 1 field (deliverable) | 2 of 37 |

The same upload check on the same soul gave two different intakes. That is expected from a model, and it is why the author approves the intake and the `Depends on` lines once per version, and why the gate must not depend on the check being repeatable. Run A's loose lines made the gate ask for the app on questions the soul answers both ways. Run B's strict lines made it ask nothing about the app or the renderer, so the question about velvet got an answer with an "assuming" sentence for the one field it had. A third run (C) used a hand-written intake (app, renderer) with `Depends on` on only the 3 velvet chunks, as an author would; that is the behaviour the design wants.

Six questions, run C (hand-written intake, Haiku gate, Opus answers; costs are measured):

| # | Case | Result | Calls and cost |
|---|---|---|---|
| 1 | Velvet, no context | `needs_context`, asks app and renderer, no charge | gate only, US$0.0014 (cold) |
| 2 | Velvet, Blender + Cycles | answered, chunks the same 3 as below | gate US$0.00015, answer US$0.044, 6.7 s |
| 3 | Velvet, 3ds Max + Corona | answered, `partial` coverage, says its numbers come from Blender | gate US$0.00015, answer US$0.049, 9.3 s |
| 7 | Velvet, no context, simulated elicitation (accepts Blender + Cycles) | answered in the same call | gate US$0.00015, answer US$0.046, 7.3 s |
| 8 | Velvet, Blender only | `needs_context`, asks only the renderer | gate only, US$0.00015 |

Cases for the other three questions were run in run B (Opus-suggested intake, which has no app or renderer field): camera height was answered with no question (US$0.040); the AI image question was answered from the chunks on AI upscaling and review, `partial`, with the soul's limit stated and an "Assuming a still image" line (US$0.042); the off-topic question returned the not-covered sentence for the gate cost alone (US$0.00014). In run A (loose lines) the AI image question returned `needs_context` for the app, which is the over-asking the hints and the strictness rule were added to prevent.

Does the answer change with the setup? Yes. Word overlap (Jaccard, 1 is identical) between the Blender + Cycles answer and the 3ds Max + Corona answer is 0.43. Two answers for the same setup (context against elicitation) overlap 0.68, so the setup moves the answer by more than run-to-run noise. The 3ds Max answer is written in Corona's terms, and it is honest about what the soul does not have. The same 3 chunks are loaded in both, so the setup changes the answer, not the picked chunks. A soul that wants fuller 3ds Max answers needs a chunk for it.

Gate stability (Haiku, 8 repeats per case, 56 calls, US$0.009; hand-written intake, final prompt):

| Case | Decisions (8 runs each) |
|---|---|
| Velvet, no context | needs app + renderer, 8 of 8 |
| Velvet, Blender + Cycles | answer, 8 of 8 |
| Velvet, Blender only | needs renderer, 8 of 8 |
| Velvet, "in Blender with Cycles" in the question | answer, 8 of 8 (filled by code) |
| Camera height, no context | answer, 8 of 8 |
| AI image, no context | answer, 8 of 8 |
| Herringbone floor, no context | answer, 8 of 8 |

Earlier prompt versions were less stable: with no inference from the question, "in Blender with Cycles" still asked for the renderer 8 of 8 times; with an added rule about "side by side" answers, the camera case flipped in 2 of 8 and one reply was not valid JSON. I removed that rule and moved the "side by side" idea into the upload check instead. A bad pick reply is handled as `invalid` with no charge.

Cost: a gate adds about US$0.00015 (warm) and 1 to 1.5 s. A `needs_context` or `not_covered` reply costs only that. With intake, the answer prompt is about 8,800 input tokens for 3 chunks and the setup (the about chunk, 1,000 tokens, cached). Opus answers cost US$0.04 to 0.05, as in section 6.

### 12.6 What the author sees

On upload the Opus check returns, besides findings and quality: suggested intake fields (at most 5) and, per chunk, the fields its advice depends on. The drop page shows the suggested chunk text and the `Depends on` lines. The author approves, edits or ignores them. Only an approved intake is added to the new version. Nothing the model suggests is written into the seller's text without a yes.

### 12.7 Changes in other documents

- Doc 01: `soul_chunks` gets `depends_on` (JSON list). A `soul_intake` table (or a JSON column on the version) holds the fields. The `ask_soul` and `search_souls` tool schemas get `context` and `intake`.
- Doc 03: D12 stands (no model text reaches the buyer's agent: the questions are the author's). G2 and G3 are unchanged. The user turn gains a `<context>` block with the setup lines. The frame gains the assumption rule.
- R-F: add the `intake` chunk and the `Depends on:` line to the format. R-P3: the seller prompt asks the agent to propose an intake and the `Depends on` lines, and to show them for approval.
- Doc 02 (agents): the MCP tool descriptions and the `needs_context` reply; the wording of `ASK_SOUL_DESCRIPTION` is the product text to review against `voice.md`.

### 12.8 Not done and unverified

- No real MCP client was tried. The elicitation request and the capability check follow the spec text. The client table is from vendor pages and a dated third-party matrix, not from my own probe.
- The Opus intake is not repeatable (two runs, two intakes). I tested the gate on a hand-written intake for the main comparison, and on Opus's intake only for the other cases.
- One soul, one setup axis. A soul about AI image generation (tool and mode) was not tested; the unit tests use a made-up soul.
- The velvet answers were read by me once. The Jaccard figure is a rough signal, not a quality score.
- The gate was measured with 8 repeats on 7 cases. That is a stability check, not an accuracy benchmark.
