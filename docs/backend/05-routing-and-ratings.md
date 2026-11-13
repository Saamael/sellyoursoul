# 05. Routing and ratings

Status: draft for the lead. Code: `src/rank/score.ts`, `src/rank/route.ts`, tests in `src/rank/rank.test.ts`. Reads: `design.md` 5.4, 6, 7.4, 9b; `requirements.md` R-Y12 to R-Y15; `BUYER-IDENTITY.md`.

## 0. The pick in one paragraph

Each soul has a Bayesian score from 1 to 5, built from ratings of paid answers (one weight per distinct paying buyer, decayed, per version) plus a small signal that needs no rating. When several souls cover a topic, the house gives each a share of the asks: a softmax over the score with steepness 2.2 per point, 10% of all asks reserved for new or updated souls, and a floor of 1% for everyone eligible. Draws are seeded from the request id, so a retry gets the same soul and tests are exact. Thompson sampling and plain epsilon-greedy were compared and dropped (section 3).

## 1. Where routing happens

Eligible set (all three places): `status = listed`, `public = 1`, not a test soul, and a search match of at least 60% of the best match for the question. A soul that does not cover the topic never enters the draw, so the floor never sends a buyer to the wrong trade.

| Place | What the buyer sees | How rating steers |
|---|---|---|
| `search_souls` (MCP) and `GET /api/souls?q=` | A list of up to `limit` souls | Souls inside the eligible group are ordered by a seeded draw without replacement (`order()`), using the shares. Souls below the 60% line follow in match order. Seed: `HMAC(api_key_id or ip-hash, UTC day, normalised question)`. The same buyer asking the same thing the same day sees the same list, so lists do not flicker. Each result carries `rating`, `rating_count` (distinct paying buyers), `new: true` when exploring, and the existing `status_label`. The note says "Order follows ratings, with room for new souls." |
| Web Summon list | Cards for a topic or tag | Same `order()` call, seed from the visitor's ip-hash and the day. Every card shows its mean rating and buyer count, and a "New" sticker while exploring. The landing page "meet the souls" strip stays fixed (the demo souls, hand-ordered). |
| A topic ask where the house picks | One answer | New tool `ask_best_soul` (below). Uses `pick()`. |

### 1.1 Do we need `ask_best_soul`? Yes

Without it, an agent calls `search_souls`, takes the first result and always asks the same soul, so a list shuffle alone cannot send traffic by share. Agents also waste a round trip. With it, the house does the choosing, the share rule is exact, and the buyer's agent writes one call. `search_souls` plus `ask_soul` stays for agents that want to choose.

```ts
// MCP tool ask_best_soul (paid, same annotations as ask_soul)
// input
{ question: string;                          // 3..2000, self-contained, as for ask_soul
  context?: Record<string, string>;          // intake fields; any field the picked soul does not use is dropped
  max_price_micro_usd?: number;              // default 50000; souls above it are not eligible
  request_id?: string }                      // 8..64; the seed and the retry key
// output: everything ask_soul returns, plus
{ routing: { picked: { soul_id: string; name: string; status_label: "Verified" | "Unverified" | "Demo soul" };
             why: "Best rated for this topic" | "New soul, given a turn" | "Matched by topic";
             tried: number } }               // 1 or 2
```

Rules:

- Seed is the idem key (`request_id`, else the hash in design 7.4). Same seed and same candidates give the same soul, so a retry never switches souls or charges twice.
- Candidate set comes from the same FTS search as `search_souls`. No match: the reply is `not_covered` with the "A web search may be enough" note, free.
- If the picked soul answers `not_covered` (free), the house draws once more from the rest, then stops. `tried` says how many. Two free misses cost the buyer nothing. `needs_context` is returned as is, because the buyer holds the missing fact.
- The description says plainly that the house picks, that ratings weigh the pick, and that some asks go to new souls. Nothing is hidden from the buyer's agent. The answer label names the soul.
- `max_price_micro_usd` keeps the buyer's cap: the tool never charges above it.
- On x402 the price is fixed per tool call (design 7.4), so `ask_best_soul` only draws from souls at the fixed 50,000 price.

Web chat: a "Ask the best soul" button beside "Summon a soul" calls the same route (`POST /api/ask-best`).

### 1.2 What the house cannot promise

Routing is a share, not a guarantee. A soul with 5.0 gets about half of the asks when three or four others cover the topic, not all of them. A soul alone on its topic gets all of them. Say this on the owner page.

## 2. Rating integrity

### 2.1 Who may rate

- Only the key that was charged, only for `answered` outcomes, only when `answers.funding` is `paid` or `x402`. A free taste (promo credit) cannot rate: it pays the seller 0¢ and carries no weight (R-Y12, R-Y13). The web chat hides the stars on free answers. `rate_answer` on a free answer returns 403 `rating_not_allowed`, free, with the message "That answer was a free taste, so it can't be rated. Nothing was changed. Rate a paid answer instead."
- One rating per buyer per answer (`ratings.answer_id` is the primary key). A second call replaces the first. The buyer may rate many answers, but the buyer still counts once toward the soul (next point).
- Rating is open for 30 days after the answer. After that, `rating_closed`.

### 2.2 Weight by distinct paying buyers

A soul's score uses one contribution per distinct payer (`soul_payers.payer_id`: key handle or hashed x402 address). If a buyer rated 50 answers, their contribution is the decayed mean of those, with weight at most 1. Answer counts and free tastes never enter the score (R-Y13). Test: one buyer rating 50 answers scores the same as the same buyer rating once.

A buyer who has paid only this one soul counts 0.5. A buyer who has paid 2 or more different souls counts 1. The extra weight comes from `payer_souls` (below) at rating time. A sybil ring has to spread its paid asks over several souls to get full weight, and each paid ask costs the house nothing but costs the ring 1.5¢ in house share.

### 2.3 Bayesian prior

`score = (C·m + Σ wᵢ·vᵢ) / (C + Σ wᵢ)` with prior mean m = 4.0 and prior weight C = 5 buyers. With no evidence a soul scores 4.0, the middle of what a soul with good intent earns. Two perfect ratings give 4.29. 200 ratings of 4.7 give 4.68. Two ratings cannot beat 200 (test). A soul never scores above its best rating and approaches its true mean as buyers arrive.

### 2.4 Decay

Each rating's weight is multiplied by 0.5^(age in days / 60). A year-old rating counts about 1.5%. Scores of idle souls drift back to 4.0, so a soul that stopped being good, or stopped being kept up, loses its edge. Ages are passed in, so the code needs no clock.

### 2.5 Per soul version

`ratings` stores `soul_version`. Ratings of the live version count 1, ratings of earlier versions count 0.5 (so a small edit does not wipe a good name, and a rewrite cannot ride on the old one). A version is "exploring" when it is a substantial new version (first version, or at least 20% of chunks changed per `changedChunks()`), has fewer than 10 distinct paying buyers on that version, and went live within 30 days. A seller cannot restart exploration with a small edit, and a version can restart it at most once per 14 days.

### 2.6 A seller rating their own soul with paid keys

It cannot be stopped completely. It is made dear and weak:

1. **Cost.** A fake buyer pays 5¢ per ask. The seller gets 3.5¢ back, so each rated ask costs 1.5¢ net, plus a top-up of at least $5 per key that stays as credit. No free key can rate.
2. **Weight.** A key that has paid only this soul counts 0.5. 20 fake single-soul buyers of 5.0 lift a fresh soul from 4.00 to 4.67 (full weight would give 4.80), at a cost of at least 30¢ in house share and $100 of top-up float. Test: `single-soul buyers count half`. This is a limit, not a wall.
3. **Owner overlap.** The Worker stores `soul_owner_seen(soul_id, ip_hmac, last_seen)` each time the soul key is used (HMAC of the IP with `KEY_PEPPER`, kept 30 days, never the IP). A rating whose request IP HMAC matches an owner entry gets `buyerWeight = 0`. It is accepted and the buyer is told nothing different, but it carries no weight. Logs hold counts only.
4. **Burst rule.** More than 5 new ratings of 5 from keys created in the last 24 hours, on a soul with fewer than 10 buyers, are held at weight 0 until a day has passed with no more.
5. **Sellers cannot see who rated.** The owner page shows counts and the score, never payer ids.

What stays open: a seller with many devices, many $5 top-ups and patience. At 1.5¢ plus float per buyer and 0.5 weight, the gain is small and the house sees it in `/admin`. This is stated plainly in the README, not hidden.

### 2.7 Quality signals that need no rating

Most buyers (and agents) never rate. Three facts about real paid traffic are counted instead, from `answers`:

- **Not-covered rate.** Share of asks the soul answered `not_covered`. A soul that is routed topics it says it does not know is a poor listing. Smoothed with a 10% prior over 10 asks. Above 50% it earns no coverage points.
- **needs_context follow-through.** Of `needs_context` replies, how many were followed within 10 minutes by a paid ask from the same buyer on the same soul. Low follow-through means the intake questions annoy people. Prior 60% over 5 replies.
- **Repeat buyers.** Of distinct paying buyers, how many came back for a second paid answer. Prior 40% over 5 buyers. Full marks at 40% repeat.

`implicitQuality` weights them 0.4, 0.2, 0.4 and maps to a pseudo-rating of `1 + 4·q`. It counts as at most 3 buyers, reached after 20 asks, so ratings dominate once there are any. For a soul with only a few asks the effect is small by construction. The three counters already exist on `souls` (`not_covered_count`, `needs_context_count`); add `needs_context_followed_count` and `repeat_buyers` (section 5).

### 2.8 Value to people, not only a counter

- Buyers' agents get a choice they would otherwise make blind (`ask_best_soul`), and ratings shown with buyer counts.
- Sellers see on the owner page: score, buyer count, the not-covered rate, needs_context follow-through, repeat buyers, and "In the first group for N topics", all counts. The not-covered rate is the most useful number a seller gets: it says which topics buyers brought that the soul missed (counts only, per the Q-A3b decision).
- The house gets a reason to keep souls fresh: decay plus exploration rewards updates.

## 3. The routing rule

Compared on the founder's shares (5.0 about 30%, 4.8 about 20%, 4.5 about 10%, 3.0 about 1%; the four add to 61, so among those four they are 49%, 33%, 16% and 2%).

| | Softmax over Bayesian score | Thompson sampling | Epsilon-greedy |
|---|---|---|---|
| Share is a function of the score | Yes, smooth, and a table can be printed | No. It depends on the whole rating spread. 2 ratings of 5.0 win most draws, then lose them | Winner takes all but ε |
| Fits the founder's table | One number (k = 2.2) matches all four within 2 points | Cannot be set to match | Gives 4.8 and 4.5 almost nothing |
| Explains itself to a seller | "Each point is worth 2.2 e-folds" and a table | Hard to explain | Easy, but harsh |
| Exact tests (shares, seeds) | Yes, the share is a closed form | Needs sampling to test | Yes |
| New souls | Need a reserve | Explores by itself, but randomly and unevenly | Exploration is the whole design |

**Pick: softmax over the Bayesian score, plus a reserved exploration share for new or updated souls, plus a floor.** Thompson sampling does well in theory, but its shares cannot be told to a seller. Epsilon-greedy alone is too hard on a 4.8 against a 5.0. Softmax gives the "Uber" feel and a table a founder can read. The exploration reserve is epsilon-greedy's one good idea, used only where it is needed.

Parameters (`ROUTE_PARAMS`, `SCORE_PARAMS`):

| Name | Value | Meaning |
|---|---|---|
| `k` | 2.2 | Softmax steepness per rating point. A 0.2 gap costs about 36% of the share, a 1.5 gap about 96% |
| `explorationShare` | 10% | Of all asks, split equally among exploring souls. Zero when no soul is exploring |
| `floor` | 1% | Every eligible soul gets at least this, or less when more than 90 are eligible |
| `exploreMaxBuyers` | 10 | Distinct paying buyers on the live version before exploration ends |
| `exploreWindowDays` | 30 | Exploration also ends this many days after the version went live |
| `priorMean`, `priorWeight` | 4.0, 5 | Bayesian prior |
| `halfLifeDays` | 60 | Rating decay |
| `previousVersionWeight` | 0.5 | Older version ratings |
| `singleSoulBuyerWeight` | 0.5 | Buyer who paid only this soul |
| `implicitMaxWeight`, `implicitFullAtAsks` | 3, 20 | The no-rating signal |

Formula, for n eligible souls, floor f, exploration e (0 if nobody is exploring), n_x exploring souls:
`share_i = f + (1 − n·f − e) · softmax_i + (exploring_i ? e / n_x : 0)`. It sums to 1 by construction. Within the same exploring status a higher score never gets a lower share.

### 3.1 Share table

All souls below are 200 ratings deep unless stated, scores from `soulScore()` (rating is the mean given; the score is slightly shrunk by the prior).

| Case | Soul | Score | Share |
|---|---|---|---|
| A. The founder's example | 5.0, 200 buyers | 4.98 | 48.8% |
| | 4.8, 200 buyers | 4.78 | 32.1% |
| | 4.5, 200 buyers | 4.49 | 17.4% |
| | 3.0, 200 buyers | 3.02 | 1.7% |
| B. Two perfect ratings, new | 5.0, 2 buyers (new) | 4.29 | 28.6% |
| | 4.7, 200 buyers | 4.68 | 43.1% |
| | 4.5, 200 buyers | 4.49 | 28.4% |
| C. New, no ratings | no ratings (new) | 4.00 | 20.3% |
| | 4.8, 200 buyers | 4.78 | 52.6% |
| | 4.5, 80 buyers | 4.47 | 27.1% |
| D. Three souls, 40 buyers each | 4.9 | 4.80 | 76.9% |
| | 4.2 | 4.18 | 20.3% |
| | 3.0 | 3.11 | 2.8% |
| E. Two new, two old | new, 3 ratings of 4.6 | 4.23 | 21.3% |
| | new, no ratings | 4.00 | 15.3% |
| | 4.8, 200 buyers | 4.78 | 53.0% |
| | 4.0, 200 buyers | 4.00 | 10.3% |

Reading case A against the founder's numbers: his 30 : 20 : 10 : 1 normalises to 49 : 33 : 16 : 2, and the rule gives 49 : 32 : 17 : 2. If the founder meant 30% as absolute with other souls taking the rest, the shape is the same. The `k` can be tuned in one line. A single new soul in a field of three takes about 20% (10% reserve plus its softmax share).

## 4. Code and proof

- `src/rank/score.ts`: `soulScore`, `buyerContributions`, `implicitQuality`, `decay`, `SCORE_PARAMS`.
- `src/rank/route.ts`: `shares`, `pick`, `order`, `isExploring`, `rng` (mulberry32 over an FNV-1a hash of the seed), `ROUTE_PARAMS`.
- Plain TypeScript, imports end in `.ts`, no dependency, no clock, no network, no `Math.random`.
- Run: `node --test "src/rank/*.test.ts"`.

Properties (all pass, 17 tests; the repo-wide run is 155 of 155):

| # | Property | Check |
|---|---|---|
| R1 | Shares sum to 1 | 300 random candidate sets |
| R2 | A higher score never gets a lower share (same exploring status) | pairwise, 300 sets |
| R3 | Every eligible soul gets at least the floor | 300 sets, plus a 5.0 against a 1.0 |
| R4 | Exploring souls get the exploration share | total and per soul, 300 sets |
| R5 | Same seed, same pick and same order, whatever the input order | 300 sets |
| R6 | 10,000 asks land within 2 points of the target shares | two fields, including a new soul |
| R7 | The founder's four shares are within 2 points of 30:20:10:1 normalised | exact |
| R8 | 2 perfect ratings never beat 200 at 4.7; one buyer rating 50 answers is one buyer | exact |
| R9 | Decay, older versions, weight 0, single-soul weight, and the no-rating signals move scores the right way | exact |

Not proven here (needs D1): that `buyerWeight` is set from `payer_souls` and the owner-overlap table, that free answers are refused, and that a retry cannot switch souls. These need workerd tests when the routes exist (section 5).

## 5. Changes for the lead (do not edit `.kiro/specs` from this task)

requirements.md:

1. New R-Y16 (routing): "When several souls cover a question, the house SHALL share asks by Bayesian score (softmax, k 2.2), reserve 10% for new or updated souls and give every eligible soul at least 1%. The pick SHALL be seeded from the request id."
2. New R-Y17 (rating integrity): only paid or x402 answers rate; free tastes cannot; one rating per answer; the score counts distinct paying buyers with weight at most 1 each, a Bayesian prior (4.0, 5 buyers), a 60-day half-life, and older versions at half weight.
3. New R-Y18 (self-rating limit): a key that paid only one soul counts half; a rating from a request IP HMAC that matches the owner's counts zero; limits are stated in the README.
4. Amend R-Y13: ranking uses distinct paying buyers and ratings on paid answers; the no-rating signals (not-covered rate, needs_context follow-through, repeat buyers) are allowed and counted from paid traffic only.
5. New R-M-: `ask_best_soul` tool and web "Ask the best soul" button; descriptions say the house picks and ratings weigh the pick.
6. Add to the owner page: score, buyer count, three quality signals, "New" status, as counts.
7. Milestone 3 "ratings" line gains routing. Add the tasks list below.

design.md:

1. 5.4 step 5: replace "Ties break by Verified, then paying_buyers, then rating" with: eligible group = match at least 60% of best; order by `order()`; Verified and paying_buyers break exact ties only.
2. 7.4: add `ask_best_soul`; extend `search_souls` output with `rating_count`, `new`; set `rating` to the mean of weighted ratings (null under 3 buyers); `rate_answer` returns `rating_not_allowed` for free answers and `rating_closed` after 30 days; `soul_rating_now` stays.
3. Schema: `ratings` gains `soul_id`, `soul_version`, `payer_id`, `weight_class` (0, 0.5, 1 chosen at insert), `created_at` stays. `souls` gains `needs_context_followed_count`, `repeat_buyers`, `explore_restarted_at`. New `payer_souls(payer_id, soul_id, first_paid_at)` written with `soul_payers` at paid capture (so "paid 2 souls" is a COUNT). New `soul_owner_seen(soul_id, ip_hmac, last_seen)` with a 30-day purge in the minute cron.
4. Add `src/rank/` to the repo layout, and an `answers.routed_by` column (`buyer` or `house`) for the admin view.
5. Properties list: add R1 to R9 above as P-numbers, and add workerd properties: free answers never rate; a replayed `ask_best_soul` never changes the soul; no ratings route (response, log) echoes payer ids.
6. 9b table: row 2 gains "rating weight uses `payer_souls`; free keys cannot rate".
7. Privacy: `ip_hmac` in `soul_owner_seen` is the only new stored network identifier. It is an HMAC, never logged, purged at 30 days.

tasks.md (new, owner `src/rank/` plus the routes): wire `search_souls` ordering and `ask_best_soul` (task 3.x), rating routes with weights, nightly or on-read score computation (compute on read from the last 90 days of ratings per soul, cached in `souls.score_cache` for 5 minutes; no cron needed), admin view of shares versus actual traffic, workerd tests for the three D1 properties.

Voice check for buyer-facing copy: the "New" sticker, "Ask the best soul", "Best rated for this topic", "New soul, given a turn". No emoji, no hype words, and none of the fixed-word bans.
