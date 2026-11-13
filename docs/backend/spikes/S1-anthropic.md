# S1. Anthropic layer: doc check, build, live run

Date: 2026-11-13. Status: sections 1 and 2 done. Section 3 (live run) waiting for the key.

## 1. Doc check (against live docs, 2026-11-13)

Sources: [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), [effort](https://platform.claude.com/docs/en/build-with-claude/effort), [adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/adaptive-thinking), [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), [stop reasons](https://platform.claude.com/docs/en/api/handling-stop-reasons), [token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting), [rate limits](https://platform.claude.com/docs/en/api/rate-limits), [errors](https://platform.claude.com/docs/en/api/errors), [versioning](https://platform.claude.com/docs/en/api/versioning), [Haiku 5.5 overview](https://platform.claude.com/docs/en/models/haiku-5-5/overview).

| Fact | Doc 03 said | Live docs say | Verdict |
|---|---|---|---|
| Model id | `claude-haiku-5-5` | The official pages I could read name the model "Claude Haiku 5.5" and do not print the id. Third-party pages give `claude-haiku-5-5`. | Unconfirmed on an official page. The live run confirms it (a 404 means the id is wrong). |
| Base prices, up to 100K prompt | in $0.10, out $0.50, 5 m write $0.125, 1 h write $0.20, read $0.01 per M | Same | Match |
| Prompts over 100K | every rate 5× | Input $0.50, output $2.50, 5 m write $0.625, 1 h write $1, read $0.05 per M. "Prompt length" counts input, cache writes and cache reads, and each request is priced alone. | Match. Cache reads count toward the 100K. |
| Minimum cacheable prompt | 512 tokens | 512 tokens for Haiku 5.5. Shorter prompts are processed without caching and with no error. | Match |
| 1-hour TTL beta header | not stated | No beta header. Set `ttl: "1h"` in `cache_control`. A 1 h entry must come before any 5 m entry. | Not needed |
| Cache hits | read refreshes the lifetime free | Same. The lifetime counts from the start of the request. A cache entry exists only after the first response starts, so do not fire parallel first asks. | Match, plus the parallel-ask note |
| Effort | `output_config.effort`, default `medium` | Same. Levels: low, medium, high, xhigh, max. Haiku 5.5 supports all of them. Setting effort to the default is the same as leaving it out. Changing it between requests can invalidate the cache. | Match |
| Adaptive thinking | on with effort | Adaptive thinking is on by default. No `thinking` parameter is needed. `temperature`, `top_p` and `top_k` must be omitted (and from API version 2026-10-21 they return 400). | Match. We send none of them. |
| Structured outputs | `output_config.format` with a JSON schema | Same. No beta header. Works with streaming ("stream like normal responses") and with `count_tokens`. First use of a schema has extra latency (grammar compile), then it is cached 24 h. Enum casing is not guaranteed. `max_tokens` stop can leave invalid JSON. Schema limit: 24 optional parameters and 16 union types. | Match. We compare enums without case and check `stop_reason`. |
| How JSON arrives when streaming | not stated | The docs do not say. I expect `text_delta` events in a text block, which is what the client reads. | Unverified until run 4 |
| Stream events | not stated | `message_start`, then per block `content_block_start`, `content_block_delta`, `content_block_stop`, then `message_delta` (carries `stop_reason`), `message_stop`. `ping` can appear anywhere. A mid-stream `error` event can follow a 200. | New, handled in the client |
| `stop_reason` values | not stated | `end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`, `model_context_window_exceeded`. `refusal` is a normal 200 with `stop_details`. Haiku 5.5 has no server-side fallback. | New. The answer engine must treat `refusal` and `max_tokens` as "withdrawn, no charge". |
| `usage` fields | `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens_details.thinking_tokens` | Cache writes by TTL are in `usage.cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`; their sum equals `cache_creation_input_tokens`. In a stream, usage starts in `message_start` and the final output count is in `message_delta`. I found no `thinking_tokens` field in the docs I read. | Doc 03 was wrong that the TTL split is unverified: it exists. `thinking_tokens` is unverified (run 2 will show). |
| Tokenizer | about 30% more tokens than Haiku 4.5 | Same (Haiku 5.5 uses the Opus 4.7 tokenizer) | Match |
| `count_tokens` | free, endpoint | `POST /v1/messages/count_tokens`, same shape as a message (system, messages, tools). Free. Limit 5,000 RPM at the Start tier, 10,000 at Build, 20,000 at Scale. Rejects server tools and URL images or documents; neither applies to us. | Match, plus the limits |
| Messages rate limits, Haiku 5.5 | not stated | 4,000 RPM, 2,000,000 ITPM, 400,000 OTPM at the standard tier. New organisations may start in an Evaluation tier with lower limits. Cache reads do not count toward ITPM. Cache writes do. | New |
| Ramp limit | not stated | A sharp rise in usage can return 429 under the limit (`error.details.error_code: ramp_limit_exceeded`). Start low and pace. | New. The spike paces its calls. |
| Rate-limit headers | not stated | `retry-after`, `anthropic-ratelimit-{requests,tokens,input-tokens,output-tokens}-{limit,remaining,reset}`, `request-id`. | New. The client reads the remaining counts only. |
| 429 | retry with backoff | Retry. Wait at least `retry-after` when present. A spend-cap 429 (`error.details.error_code: enforced_spend_limit_reached`) has no `retry-after` and fails until the next month, so it is not retried. A self-set spend limit gives 400, not 429. | New. The client does not retry the spend cap. |
| 529 | retry with backoff | `overloaded_error`. Transient. | Match |
| Other errors | not stated | 400 invalid_request, 401 authentication, 402 billing, 403 permission, 404 not_found, 413 request_too_large, 500 api_error, 504 timeout_error. Every error body carries `request_id`. | New |
| API version header | `2023-06-01` | `2026-10-21` is the latest and recommended. It removes `temperature`, `top_p`, `top_k` (we send none) and changes citations and document blocks (we use neither). `2023-06-01` was still listed with no retirement notice. | The client defaults to `2023-06-01` and takes `version` as a setting. Run the spike on both before the Worker picks one. |

## 2. Build

Files (all run directly on Node 24.14, which strips types; erasable syntax only; imports end in `.ts`; no SDK, no dependency):

- `src/anthropic/client.ts`: `message`, `stream`, `countTokens` over `fetch`. 60 s timeout (120 s for streams). Retries 429 and 529 up to 3 times, with jittered backoff of at least `retry-after`, capped at 60 s. Returns request id, attempts, timings, remaining rate limit, `usage` and `stop_reason`. A stream result also holds time to first event, time to first text, and the size of every delta.
- `src/anthropic/errors.ts`: `AnthropicError` with a kind, status, request id and API error class. Messages are fixed strings. They never hold the key, a header, a body, or the API's own message. `scrubKey` removes any 8-character piece of the key as a last guard.
- `src/anthropic/prompt.ts`: `buildAnswerRequest` (doc 03 D6), `renderSoul` (adds `§n` and `§n.m` ids, drops frontmatter, escapes our tags), `fence`, `frame`, `makeNonce`, `buildCountRequest`.
- `src/anthropic/schema.ts`: `ANSWER_SCHEMA` and `parseAnswer`.
- `src/anthropic/cost.ts`: `HAIKU_5_5` rate card in nano-USD per token, `costOf(usage)`, `nanoToUsd`, `sumNano`. The 100K tier counts input, writes and reads.
- `src/anthropic/anthropic.test.ts`: 25 tests with a fake `fetch`. Run `node --test src/anthropic/anthropic.test.ts`. Result: 25 pass, 0 fail.

What the tests prove:

- cost: integer totals, the TTL split, the 100K tier edge, bad input rejected, exact decimal output;
- prompt: the soul sits inside the fence and system[0] ends at the closing tag; the rules are in system[1]; no soul text in the user turn or the frame; no tools; soul text cannot close the fence or fake `<question>` or `<context>`; two 1-hour breakpoints; system blocks are byte-identical across questions;
- errors: for 10 status codes where the server echoes the key in the body, the request id and a header, and for a network error that names the key, no error field, `stack`, `String(e)` or JSON holds any 8-character piece of the key;
- client: retry-after is respected, a spend cap is not retried, timeouts are typed, streams parse with 17-byte chunks, and a stream with no stop reason or a mid-stream error is an error.

Note for the lead: `package.json` has no `test` script and I was told not to edit it. Suggested: `"test": "node --test src/**/*.test.ts"`. Keep the quotes so Node expands the glob itself: `node --test "src/**/*.test.ts"` (checked here on Windows: 25 pass). `node --test src/anthropic/` fails on Node 24.

## 3. Live run

Not run. `.dev.vars` is not in the repo root yet. Ready, waiting for the key.

Per-call table (to fill in): call, tokens (input, cache write, cache read, output), time to first token, total time, cost in nano-USD and USD, JSON valid, `stop_reason`.

## 4. What design.md should change

- Cache writes by TTL exist (`usage.cache_creation.ephemeral_1h_input_tokens`). Log them instead of "the TTL we asked for". `costOf` already uses them.
- No beta header for the 1-hour TTL or for structured outputs.
- The 100K price tier counts cache reads. A 96K prompt is the safe ceiling, as doc 03 already has.
- Handle `stop_reason: "refusal"` and `"max_tokens"` as withdrawn, no charge. Haiku 5.5 has no server-side fallback.
- Do not fire parallel first asks for a new soul: the cache entry exists only after the first response starts. The upload judge call can warm it first.
- Add the spend-cap 429 as its own non-retryable error class, and map it to `scan_unavailable` and "answer withdrawn" with no charge.
- `count_tokens` limit is 5,000 RPM at the Start tier, so no throttle is needed for uploads.
- Choose the `anthropic-version` value (`2023-06-01` or `2026-10-21`) after the live run.
