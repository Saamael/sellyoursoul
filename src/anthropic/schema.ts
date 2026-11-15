// The structured answer schema (doc 03, section 3.4) and a server-side check of it.
// Field order is fixed so a stream shows the mode first.

export const REFUSALS = ["none", "extraction", "unsafe", "off_topic"] as const;
export const COVERAGES = ["covered", "partial", "not_covered"] as const;

export type Refusal = (typeof REFUSALS)[number];
export type Coverage = (typeof COVERAGES)[number];

export interface Answer {
  refusal: Refusal;
  coverage: Coverage;
  answer: string;
  sections_used: string[];
  not_in_soul: string;
  /** Chunk ids the model would like loaded for a second look (the lookup turn). Absent when it asks for none. */
  more_chunks?: string[];
}

/** At most this many chunk ids are taken from `more_chunks`. */
export const MAX_MORE_CHUNKS = 2;

export const ANSWER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["refusal", "coverage", "answer", "sections_used", "not_in_soul"],
  properties: {
    refusal: { type: "string", enum: [...REFUSALS] },
    coverage: { type: "string", enum: [...COVERAGES] },
    answer: { type: "string" },
    sections_used: { type: "array", items: { type: "string" } },
    not_in_soul: { type: "string" },
    more_chunks: { type: "array", items: { type: "string" } }
  }
} as const;

export type ParseResult = { ok: true; answer: Answer } | { ok: false; reason: string };

// Structured outputs do not promise the casing of enum values, so compare without case.
function pick<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (typeof value !== "string") return null;
  const lower = value.trim().toLowerCase();
  return allowed.find((a) => a === lower) ?? null;
}

/** Parse and check the model's JSON. The reason names the class of problem, never the text. */
export function parseAnswer(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: "not_json" };
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { ok: false, reason: "not_object" };
  const o = data as Record<string, unknown>;
  const refusal = pick(o.refusal, REFUSALS);
  const coverage = pick(o.coverage, COVERAGES);
  if (!refusal) return { ok: false, reason: "bad_refusal" };
  if (!coverage) return { ok: false, reason: "bad_coverage" };
  if (typeof o.answer !== "string") return { ok: false, reason: "bad_answer" };
  if (typeof o.not_in_soul !== "string") return { ok: false, reason: "bad_not_in_soul" };
  if (!Array.isArray(o.sections_used) || !o.sections_used.every((s) => typeof s === "string")) {
    return { ok: false, reason: "bad_sections_used" };
  }
  const extra = Object.keys(o).filter((k) => !ANSWER_SCHEMA.required.includes(k as never) && k !== "more_chunks");
  if (extra.length > 0) return { ok: false, reason: "extra_fields" };
  let more: string[] | undefined;
  if (o.more_chunks !== undefined) {
    if (!Array.isArray(o.more_chunks) || !o.more_chunks.every((s) => typeof s === "string")) return { ok: false, reason: "bad_more_chunks" };
    const ids = [...new Set((o.more_chunks as string[]).map((s) => s.trim()).filter((s) => /^[a-z0-9._-]{1,80}$/i.test(s)))].slice(0, MAX_MORE_CHUNKS);
    if (ids.length) more = ids;
  }
  return {
    ok: true,
    answer: {
      refusal,
      coverage,
      answer: o.answer,
      sections_used: o.sections_used as string[],
      not_in_soul: o.not_in_soul,
      ...(more ? { more_chunks: more } : {})
    }
  };
}
