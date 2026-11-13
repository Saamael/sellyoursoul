// usage -> integer nano-USD (1e-9 USD), from a named rate card. Integers only.
// Source: Anthropic pricing page, checked 2026-11-13 (see docs/backend/spikes/S1-anthropic.md).

export interface Rates {
  /** nano-USD per token */
  input: number;
  output: number;
  write5m: number;
  write1h: number;
  read: number;
}

export interface RateCard {
  name: string;
  model: string;
  /** A prompt over this many tokens (input + cache writes + cache reads) pays the long rates. */
  longThreshold: number;
  standard: Rates;
  long: Rates;
}

export const HAIKU_5_5: RateCard = {
  name: "haiku-5-5@2026-11-13",
  model: "claude-haiku-5-5",
  longThreshold: 100_000,
  // $0.10, $0.50, $0.125, $0.20, $0.01 per million tokens = these nano-USD per token
  standard: { input: 100, output: 500, write5m: 125, write1h: 200, read: 10 },
  // $0.50, $2.50, $0.625, $1.00, $0.05 per million tokens
  long: { input: 500, output: 2500, write5m: 625, write1h: 1000, read: 50 }
};

// Sonnet 5.5 and Opus 5.5 have no long-prompt surcharge: the full 1M window is billed at the standard rate
// (pricing page, "Long context pricing"), so `long` equals `standard`. Minimum cacheable prompt: 512 tokens
// for both (prompt caching page). Prices checked 2026-11-13.
const SONNET_RATES: Rates = { input: 2000, output: 10_000, write5m: 2500, write1h: 4000, read: 100 };
const OPUS_RATES: Rates = { input: 4000, output: 20_000, write5m: 5000, write1h: 8000, read: 200 };

export const SONNET_5_5: RateCard = {
  name: "sonnet-5-5@2026-11-13",
  model: "claude-sonnet-5-5",
  longThreshold: Number.MAX_SAFE_INTEGER,
  // $2, $10, $2.50, $4, $0.10 per million tokens
  standard: SONNET_RATES,
  long: SONNET_RATES
};

export const OPUS_5_5: RateCard = {
  name: "opus-5-5@2026-11-13",
  model: "claude-opus-5-5",
  longThreshold: Number.MAX_SAFE_INTEGER,
  // $4, $20, $5, $8, $0.20 per million tokens
  standard: OPUS_RATES,
  long: OPUS_RATES
};

export const RATE_CARDS: Record<string, RateCard> = {
  [HAIKU_5_5.model]: HAIKU_5_5,
  [SONNET_5_5.model]: SONNET_5_5,
  [OPUS_5_5.model]: OPUS_5_5
};

/** Minimum cacheable prompt length in tokens, per model. */
export const MIN_CACHEABLE_TOKENS: Record<string, number> = {
  "claude-haiku-5-5": 512,
  "claude-sonnet-5-5": 512,
  "claude-opus-5-5": 512
};

export interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation?: {
    ephemeral_5m_input_tokens?: number;
    ephemeral_1h_input_tokens?: number;
  } | null;
}

export interface CostBreakdown {
  tier: "standard" | "long";
  input_tokens: number;
  output_tokens: number;
  cache_write_5m_tokens: number;
  cache_write_1h_tokens: number;
  cache_read_tokens: number;
  input_nano: number;
  output_nano: number;
  write_nano: number;
  read_nano: number;
  total_nano: number;
}

function count(value: unknown, field: string): number {
  if (value === undefined || value === null) return 0;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`usage.${field} must be a non-negative integer`);
  }
  return value;
}

/**
 * Cost of one call. If the response has no per-TTL split, writes are charged at `assumedWriteTtl`
 * (we ask for 1 hour, so that is the default).
 */
export function costOf(usage: Usage, card: RateCard = HAIKU_5_5, assumedWriteTtl: "5m" | "1h" = "1h"): CostBreakdown {
  const input = count(usage.input_tokens, "input_tokens");
  const output = count(usage.output_tokens, "output_tokens");
  const read = count(usage.cache_read_input_tokens, "cache_read_input_tokens");
  const writeTotal = count(usage.cache_creation_input_tokens, "cache_creation_input_tokens");

  let w5 = 0;
  let w1 = 0;
  const split = usage.cache_creation;
  if (split) {
    w5 = count(split.ephemeral_5m_input_tokens, "cache_creation.ephemeral_5m_input_tokens");
    w1 = count(split.ephemeral_1h_input_tokens, "cache_creation.ephemeral_1h_input_tokens");
  }
  if (w5 + w1 !== writeTotal) {
    // No split, or one that does not add up: charge the whole write at the TTL we asked for.
    w5 = assumedWriteTtl === "5m" ? writeTotal : 0;
    w1 = assumedWriteTtl === "1h" ? writeTotal : 0;
  }

  const promptTokens = input + writeTotal + read;
  const tier = promptTokens > card.longThreshold ? "long" : "standard";
  const r = tier === "long" ? card.long : card.standard;

  const input_nano = input * r.input;
  const output_nano = output * r.output;
  const write_nano = w5 * r.write5m + w1 * r.write1h;
  const read_nano = read * r.read;
  const total_nano = input_nano + output_nano + write_nano + read_nano;
  if (!Number.isSafeInteger(total_nano)) throw new RangeError("cost is not a safe integer");

  return {
    tier,
    input_tokens: input,
    output_tokens: output,
    cache_write_5m_tokens: w5,
    cache_write_1h_tokens: w1,
    cache_read_tokens: read,
    input_nano,
    output_nano,
    write_nano,
    read_nano,
    total_nano
  };
}

/**
 * Worst-case cost of a call, for the spend reservation (design 6.2). Never below `costOf` for any usage whose
 * prompt tokens (input + cache writes + cache reads) are at most `inputTokensUpperBound` and whose output is at most
 * `maxOutputTokens`. Every prompt token is priced at the dearest input-side rate of the tier it could fall in.
 */
export function worstCaseNano(card: RateCard, inputTokensUpperBound: number, maxOutputTokens: number): number {
  if (!Number.isSafeInteger(inputTokensUpperBound) || inputTokensUpperBound < 0) {
    throw new RangeError("inputTokensUpperBound must be a non-negative integer");
  }
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 0) {
    throw new RangeError("maxOutputTokens must be a non-negative integer");
  }
  const r = inputTokensUpperBound > card.longThreshold ? card.long : card.standard;
  const inputRate = Math.max(r.input, r.write5m, r.write1h, r.read);
  const total = inputTokensUpperBound * inputRate + maxOutputTokens * r.output;
  if (!Number.isSafeInteger(total)) throw new RangeError("worst case is not a safe integer");
  return total;
}

/** Exact decimal string for a nano-USD integer, with no floats. 1_500_000 -> "0.001500000". */
export function nanoToUsd(nano: number): string {
  if (!Number.isSafeInteger(nano) || nano < 0) throw new RangeError("nano must be a non-negative integer");
  const whole = Math.floor(nano / 1_000_000_000);
  const frac = nano % 1_000_000_000;
  return `${whole}.${String(frac).padStart(9, "0")}`;
}

/** Sum of several calls. Integers in, integer out. */
export function sumNano(costs: Array<{ total_nano: number }>): number {
  let total = 0;
  for (const c of costs) total += c.total_nano;
  if (!Number.isSafeInteger(total)) throw new RangeError("sum is not a safe integer");
  return total;
}
