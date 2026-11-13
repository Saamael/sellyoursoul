// One question to one soul, end to end: validate, search, gated pick, (elicit), answer.
//   needs_context  -> the picked chunks depend on a setup field the asker did not give. No answer model, no charge.
//   not_covered    -> nothing fits. No answer model, no charge.
//   answered       -> an answer, with the chunks it drew on and the setup it assumed.
// Model calls go through `deps.client`, so tests use a fake fetch and count calls by purpose.

import type { AnthropicClient } from "./client.ts";
import { costOf, RATE_CARDS } from "./cost.ts";
import { parseAnswer, type Answer } from "./schema.ts";
import { parseSoul, generateIndex, type IntakeField, type ParsedSoul, type ParsedChunk } from "./soul-format.ts";
import { buildSearchDocs, search, mergePicks, type SearchDoc, type Hit } from "./search.ts";
import { buildIndexFromParsed, resolvePickParsed } from "./pick.ts";
import { buildChunkAnswerRequest, validChunkIds, NOT_COVERED_SENTENCE } from "./answer-chunks.ts";
import { checkVerbatim } from "./verbatim.ts";
import {
  assumptionRule, buildGatedPickRequest, elicitRequest, needsContextReply, neededFields, parseGatedPick, setupContext,
  validateContext, inferFromQuestion, type ElicitRequest, type ElicitResult, type NeedsContextReply
} from "./intake.ts";

export const NOT_COVERED_FLOOR = 6;
export const MAX_QUESTION_BYTES = 2000;

export interface PreparedSoul {
  parsed: ParsedSoul;
  byId: Map<string, ParsedChunk>;
  docs: SearchDoc[];
  about: string;
  index: string;
  fields: IntakeField[];
  name: string;
}

/** Parse a soul once per published version. Throws when the soul has problems; uploads are checked before this. */
export function prepareSoul(raw: string, name = "this soul", overlay: Record<string, string[]> = {}): PreparedSoul {
  const parsed = parseSoul(raw);
  if (!parsed.ok) throw new Error(`soul has ${parsed.problems.length} problems`);
  // Fields the author approved from the Opus check, for chunks that carry no `Depends on:` line of their own. The text is not changed.
  const names = new Set((parsed.intake ?? []).map((f) => f.name));
  for (const c of parsed.chunks) if (c.depends_on.length === 0 && overlay[c.id]) c.depends_on = overlay[c.id]!.filter((n) => names.has(n));
  const byId = new Map(parsed.chunks.map((c) => [c.id, c]));
  return {
    parsed,
    byId,
    docs: buildSearchDocs(parsed.chunks),
    about: byId.get("about")!.body,
    index: buildIndexFromParsed(parsed.chunks),
    fields: parsed.intake ?? [],
    name: parsed.title ?? name
  };
}

export interface CallLog {
  purpose: "pick" | "answer" | "check" | "map";
  model: string;
  cost_nano: number;
  ms: number;
  cache: "cold" | "warm" | "none";
  input_tokens: number;
  output_tokens: number;
}

export interface AskDeps {
  client: AnthropicClient;
  pickModel: string;
  answerModel: string;
  nonce: string;
  /** When the buyer's client supports form elicitation, the server may ask for the missing fields in the same call. */
  elicit?: (req: ElicitRequest) => Promise<ElicitResult>;
  /** Chunks loaded for the answer. Default 2 (R-A3). */
  maxChunks?: number;
  effort?: "low" | "medium" | "high";
  /** Word search over the live version, injected (for example `FtsChunkSearch` bound to a soul and version). Default: the in-process scorer. */
  chunkSearch?: (question: string, k: number) => Promise<Hit[]>;
}

export type AskReply =
  | (NeedsContextReply & { calls: CallLog[]; elicited?: "declined" })
  | { status: "not_covered"; charged: false; text: string; calls: CallLog[] }
  | { status: "invalid"; charged: false; reason: "question_too_long" | "question_empty" | "pick_failed" | "answer_failed"; calls: CallLog[] }
  | {
      status: "answered";
      charged: boolean;
      answer: Answer;
      chunks: string[];
      given: Record<string, string>;
      missing: string[];
      elicited: boolean;
      /** Fields filled from words in the question itself. */
      inferred: string[];
      verbatim_ok: boolean;
      calls: CallLog[];
    };

function logOf(purpose: CallLog["purpose"], model: string, usage: any, ms: number): CallLog {
  const card = RATE_CARDS[model];
  const c = card ? costOf(usage, card) : null;
  const read = c?.cache_read_tokens ?? 0;
  const write = (c?.cache_write_1h_tokens ?? 0) + (c?.cache_write_5m_tokens ?? 0);
  return {
    purpose,
    model,
    cost_nano: c?.total_nano ?? 0,
    ms: Math.round(ms),
    cache: read > 0 ? "warm" : write > 0 ? "cold" : "none",
    input_tokens: (c?.input_tokens ?? 0) + read + write,
    output_tokens: c?.output_tokens ?? 0
  };
}

export async function ask(soul: PreparedSoul, input: { question: string; context?: unknown }, deps: AskDeps): Promise<AskReply> {
  const calls: CallLog[] = [];
  const q = input.question.trim();
  if (!q) return { status: "invalid", charged: false, reason: "question_empty", calls };
  if (new TextEncoder().encode(q).length > MAX_QUESTION_BYTES) return { status: "invalid", charged: false, reason: "question_too_long", calls };

  const ctx = validateContext(input.context, soul.fields);
  const inf = inferFromQuestion(q, soul.fields, ctx.given);
  let given = inf.given;
  const hits: Hit[] = deps.chunkSearch ? await deps.chunkSearch(q, 5) : search(soul.docs, q, 5);

  // 1. pick, and decide whether the answer depends on a field that is missing
  let pickText: string;
  try {
    const r = await deps.client.message(buildGatedPickRequest({ about: soul.about, index: soul.index, fields: soul.fields, nonce: deps.nonce, question: q, given, model: deps.pickModel }));
    calls.push(logOf("pick", deps.pickModel, r.usage, r.totalMs));
    pickText = r.text;
  } catch {
    return { status: "invalid", charged: false, reason: "pick_failed", calls };
  }
  const gp = parseGatedPick(pickText);
  if (!gp.ok) return { status: "invalid", charged: false, reason: "pick_failed", calls };
  const resolved = resolvePickParsed({ chunks: gp.pick.chunks, also_load: gp.pick.also_load }, soul.parsed.chunks);
  const modelIds = resolved.ids;

  // 2. not covered: the model named nothing and the words do not match either
  if (modelIds.length === 0 && (hits[0]?.score ?? 0) < NOT_COVERED_FLOOR) {
    return { status: "not_covered", charged: false, text: NOT_COVERED_SENTENCE, calls };
  }

  // 3. needs context: the answer depends on fields the asker did not give
  let missingNeeded = modelIds.length ? neededFields(gp.pick.depends_on, soul.fields, given) : [];
  let elicited = false;
  if (missingNeeded.length > 0 && deps.elicit) {
    const res = await deps.elicit(elicitRequest(soul.fields, missingNeeded));
    if (res.action === "accept") {
      const merged = validateContext({ ...given, ...res.content }, soul.fields);
      given = merged.given;
      elicited = true;
      missingNeeded = neededFields(missingNeeded, soul.fields, given);
    } else {
      return { ...needsContextReply(soul.fields, missingNeeded), calls, elicited: "declined" };
    }
  }
  if (missingNeeded.length > 0) return { ...needsContextReply(soul.fields, missingNeeded), calls };

  // 4. answer
  const maxChunks = deps.maxChunks ?? 2;
  const merged = mergePicks(modelIds.slice(0, maxChunks), hits, maxChunks);
  const linked = modelIds.filter((id) => !modelIds.slice(0, 3).includes(id));
  const ids = [...merged.ids, ...linked.filter((id) => !merged.ids.includes(id))];
  const loaded = ids.map((id) => ({ id, title: soul.byId.get(id)!.title, text: soul.byId.get(id)!.body }));
  const stillMissing = soul.fields.map((f) => f.name).filter((n) => !(n in given));
  const req = buildChunkAnswerRequest({
    aboutText: soul.about,
    chunks: loaded,
    soulName: soul.name,
    nonce: deps.nonce,
    question: q,
    context: setupContext(given),
    model: deps.answerModel,
    effort: deps.effort ?? "medium"
  });
  const rule = assumptionRule(stillMissing);
  if (rule) req.system[req.system.length - 1]!.text += `\n${rule}`;
  try {
    const r = await deps.client.message(req);
    calls.push(logOf("answer", deps.answerModel, r.usage, r.totalMs));
    const pa = parseAnswer(r.text);
    if (!pa.ok) return { status: "invalid", charged: false, reason: "answer_failed", calls };
    const answer = { ...pa.answer, sections_used: validChunkIds(pa.answer.sections_used, loaded) };
    const v = checkVerbatim(answer.answer, loaded.map((c) => c.text));
    const billable = answer.refusal === "none" && answer.coverage !== "not_covered" && answer.sections_used.length > 0 && v.ok;
    return { status: "answered", charged: billable, answer, chunks: ids, given, missing: stillMissing, elicited, inferred: inf.inferred, verbatim_ok: v.ok, calls };
  } catch {
    return { status: "invalid", charged: false, reason: "answer_failed", calls };
  }
}

export { generateIndex };
