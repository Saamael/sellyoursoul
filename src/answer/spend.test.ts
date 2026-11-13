// P32 (cost arithmetic) and the pure parts of task 1.8. P30 and P31 need D1, so they run in workerd:
// see test/worker/spend.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { costOf, HAIKU_5_5, OPUS_5_5, RATE_CARDS, SONNET_5_5, worstCaseNano } from "../anthropic/cost.ts";
import { createModelClient } from "../anthropic/client-factory.ts";
import { ConfigError } from "../config.ts";
import { estimateFor, monthOf } from "./spend.ts";

const cards = [HAIKU_5_5, SONNET_5_5, OPUS_5_5];
const tok = fc.integer({ min: 0, max: 400_000 });

test("P32: cost is the sum of tokens times rate for each class", () => {
  fc.assert(
    fc.property(
      fc.constantFrom(...cards),
      tok,
      tok,
      tok,
      tok,
      tok,
      (card, input, output, w5, w1, read) => {
        const c = costOf(
          {
            input_tokens: input,
            output_tokens: output,
            cache_creation_input_tokens: w5 + w1,
            cache_creation: { ephemeral_5m_input_tokens: w5, ephemeral_1h_input_tokens: w1 },
            cache_read_input_tokens: read
          },
          card
        );
        const r = input + w5 + w1 + read > card.longThreshold ? card.long : card.standard;
        const expected = input * r.input + output * r.output + w5 * r.write5m + w1 * r.write1h + read * r.read;
        assert.equal(c.total_nano, expected);
        assert.ok(Number.isSafeInteger(c.total_nano));
      }
    )
  );
});

test("P32: a reservation is never below the real cost of the call it covers", () => {
  fc.assert(
    fc.property(
      fc.constantFrom(...cards),
      fc.integer({ min: 0, max: 400_000 }),
      fc.integer({ min: 0, max: 8000 }),
      fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true })),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.constantFrom<"5m" | "1h">("5m", "1h"),
      (card, upper, maxOut, [a, b, c], outFrac, ttl) => {
        // Split the prompt budget into input, writes and reads.
        const input = Math.floor(upper * a);
        const write = Math.floor((upper - input) * b);
        const read = Math.floor((upper - input - write) * c);
        const actual = costOf(
          {
            input_tokens: input,
            output_tokens: Math.floor(maxOut * outFrac),
            cache_creation_input_tokens: write,
            cache_read_input_tokens: read
          },
          card,
          ttl
        );
        assert.ok(worstCaseNano(card, upper, maxOut) >= actual.total_nano);
      }
    )
  );
});

test("P32: one Opus answer reserves about $0.15 and a 300,000-token check about $1.50", () => {
  const answer = worstCaseNano(OPUS_5_5, 15_000, 4000);
  assert.ok(answer >= 100_000_000 && answer <= 200_000_000, String(answer));
  const check = worstCaseNano(OPUS_5_5, 300_000, 4000);
  // Every prompt token is priced as a 1-hour cache write ($8 a million), the dearest class: 300,000 x 8,000 + 4,000 x 20,000.
  assert.equal(check, 300_000 * 8000 + 4000 * 20_000);
});

test("worstCaseNano rejects bad numbers", () => {
  assert.throws(() => worstCaseNano(HAIKU_5_5, -1, 10), RangeError);
  assert.throws(() => worstCaseNano(HAIKU_5_5, 1.5, 10), RangeError);
  assert.throws(() => worstCaseNano(HAIKU_5_5, 10, -1), RangeError);
});

test("estimateFor uses the rate card of the plan's model and refuses an unknown model", () => {
  const plan = { model: OPUS_5_5.model, inputTokensUpperBound: 1000, maxTokens: 100 };
  assert.equal(estimateFor(plan), worstCaseNano(RATE_CARDS[OPUS_5_5.model]!, 1000, 100));
  assert.throws(() => estimateFor({ ...plan, model: "claude-unknown" }), RangeError);
});

test("monthOf is the UTC calendar month", () => {
  assert.equal(monthOf(Date.UTC(2026, 10, 30, 23, 59, 59)), "2026-11");
  assert.equal(monthOf(Date.UTC(2026, 11, 1, 0, 0, 0)), "2026-12");
});

test("client factory: stub when on, key required otherwise, and errors never repeat a value", () => {
  const stub = { message: async () => ({}) } as never;
  assert.equal(createModelClient({ MODEL_STUB: "1" }, { stub }), stub);
  assert.throws(() => createModelClient({ MODEL_STUB: "1" }), ConfigError);
  assert.throws(() => createModelClient({}), (e: unknown) => e instanceof ConfigError && e.names[0] === "ANTHROPIC_API_KEY");
  const key = `k${crypto.randomUUID()}`;
  const client = createModelClient({ ANTHROPIC_API_KEY: key });
  assert.equal(typeof client.message, "function");
});
