// The answer service (task 1.13, design 6.1 to 6.3 and 6.5). Both REST (`POST /api/ask`, 1.14) and MCP (`ask_soul`, 1.15) call it.
//
// ---------------------------------------------------------------------------------------------------------------
// INTERFACE
//
//   askSoul(deps: AskSoulDeps, input: AskSoulInput): Promise<AskSoulResult>
//
//   input  { keyId, soulId, question, context?, idemKey, channel: "web" | "mcp", history? }
//          keyId is the `api_keys.id` that the router resolved from the bearer key. This file never sees a key.
//   result { ok: true,  reply: AskReply }                       status answered | not_covered | needs_context | refused
//          { ok: false, error: { code, message, charged_micro: 0, http } }   the error table of design 7.3
//   AskReply.answered carries: answer_id, label, answer, drawn_from [{id, title}], assumed?, model,
//          funding "paid" | "free", cost {charged_micro, to_soul_micro, to_house_micro, display}, credit_left.
//   Every other reply carries answer_id and a cost of "No charge". Nothing in a reply holds a chunk body.
//
//   deps   { db, client, search (FtsChunkSearch), pickModel, answerModel, fallbackModel, capNusd,
//            waitUntil?, captureExtras?, suggest?, elicit?, now?, newId?, replayWaitMs?, sleep? }
//
// RULES THE CALLER CAN RELY ON
//   - Order (6.1): replay, validate, key-shape screen, soul, funding choice, extraction pre-check, FTS, gated pick,
//     not covered, needs context, chunk load, hold, reserve and answer call, guards G1 to G5, capture or release.
//   - Money moves only through src/ledger. A hold exists before the answer model is called (P33). Capture happens only
//     after guardAnswer passed on the whole text and the answer is billable (P24). Every other end releases the hold.
//   - Not covered, needs context, refused, withdrawn and failed cost nothing. They are free outcomes (P5, P26, P27).
//   - A free taste (funding "free") pays the seller 0 and is counted as a free taste (P43). A free key that has used
//     5 tastes on a soul and has no paid credit gets `free_limit` before any model call (P45).
//   - The same (keyId, idemKey) always returns the one stored reply: one hold, one settlement, one answer_id (P6).
//     A replay of a failed or withdrawn answer returns that outcome again; the caller picks a new idemKey to retry.
//   - Every model call goes through `guardedCall` (monthly cap, Haiku fallback for answers only).
//   - The pipeline runs to its end inside `deps.waitUntil` when it is given, so a dropped client does not leave a hold.
//   - Questions, context and answers are never logged. Only the answer text (after the guards) is stored, for replay.
//
// NOT HERE: rate limits (the router), the x402 rail (3.x), ratings (2.x), routing by the house (2.x). `captureExtras`
// is the hook where 2.10 and 3.5 add their rows to the capture batch; it returns an empty list now.
// ---------------------------------------------------------------------------------------------------------------

import { loadChunks, loadLiveSoul } from "./adapter.ts";
import type { ChunkSearch } from "./fts.ts";
import {
  EXTRACTION_REFUSAL,
  KEY_SHAPED_REFUSAL,
  WITHDRAWN_MESSAGE,
  guardAnswer,
  inputHasKeyShape,
  screenInput,
  type GuardPass
} from "./guards.ts";
import { guardedCall, type Plan, type SpendDeps } from "./spend.ts";
import { NOT_COVERED_FLOOR } from "../anthropic/ask.ts";
import { NOT_COVERED_SENTENCE, buildChunkAnswerRequest, type LoadedChunk } from "../anthropic/answer-chunks.ts";
import type { AnthropicClient } from "../anthropic/client.ts";
import {
  assumptionRule,
  buildGatedPickRequest,
  elicitRequest,
  inferFromQuestion,
  needsContextReply,
  neededFields,
  parseGatedPick,
  setupContext,
  validateContext,
  type ElicitRequest,
  type ElicitResult
} from "../anthropic/intake.ts";
import { PICK_MAX_TOKENS, resolvePickParsed } from "../anthropic/pick.ts";
import type { EarlierTurn, MessagesRequest } from "../anthropic/prompt.ts";
import { mergePicks, type Hit } from "../anthropic/search.ts";
import type { Stmt } from "../keys/db.ts";
import { noteGap } from "./gaps.ts";
import {
  buyerBalanceId,
  capture,
  chooseFunding,
  FREE_TASTES_PER_SOUL,
  freeBalanceId,
  hold,
  perSoulMaxOf,
  release,
  type Funding,
  type ReleaseStatus
} from "../ledger/service.ts";
import { split } from "../ledger/split.ts";
import { log } from "../log/redact.ts";

// ---------------------------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------------------------

export const MIN_QUESTION_BYTES = 3;
export const MAX_QUESTION_BYTES = 2000;
export const MAX_HISTORY_TURNS = 2;
export const MAX_HISTORY_BYTES = 4000;
/** Best head-only FTS score below which a question that the pick left empty is "not covered" (S4 recommendation). */
export const HEAD_SCORE_FLOOR = 1;

export interface Cost {
  charged_micro: number;
  to_soul_micro: number;
  to_house_micro: number;
  display: string;
}

export interface CreditLeft {
  paid_micro_usd: number;
  free_micro_usd: number;
  answers_left: number;
}

export interface Suggestion {
  soul_id: string;
  /** The soul's public slug, so a page can link to it. */
  slug?: string;
  name: string;
  reason: string;
}

export type AskReply =
  | {
      status: "answered";
      answer_id: string;
      label: string;
      answer: string;
      drawn_from: Array<{ id: string; title: string }>;
      assumed?: string[];
      model: string;
      funding: Funding;
      cost: Cost;
      credit_left: CreditLeft;
    }
  | { status: "not_covered"; answer_id: string; answer: typeof NOT_COVERED_SENTENCE; suggestion?: Suggestion; cost: Cost }
  | {
      status: "needs_context";
      answer_id: string;
      questions: Array<{ field: string; question: string; values: string[]; open: boolean }>;
      message: string;
      cost: Cost;
    }
  | { status: "refused"; answer_id: string; message: string; cost: Cost };

export type AskErrorCode =
  | "no_credit"
  | "free_limit"
  | "secret_in_input"
  | "soul_unavailable"
  | "answer_failed"
  | "invalid_input"
  | "idem_conflict"
  | "in_progress"
  | "replay_expired";

export interface AskError {
  code: AskErrorCode;
  message: string;
  charged_micro: 0;
  http: number;
}

export type AskSoulResult = { ok: true; reply: AskReply } | { ok: false; error: AskError };

/** Chunk bodies in one answer, lookups included. */
export const MAX_LOADED_CHUNKS = 8;
/**
 * Chunks loaded before the one answer call. Four up front and no second call measured the same usefulness as two plus a
 * lookup turn, at about 60% of the cost and time (replay of 36 situations, 2026-11-19).
 */
// Raised to 6 on 29 Nov 2026: in a blind test on 12 buyer questions with Opus 5.5 answering, 6 chunks scored
// 23.3/30 against 22.8 for 4 (better on 6 questions, worse on 1).
export const DEFAULT_CHUNKS = 6;
/**
 * Lookup turns by default: one. When the loaded chunks leave part of the question open, the model may name up to 2
 * more chunks by title and is asked once more; the first answer stands if the second fails. Each lookup is a second
 * full answer call: answer quality first (29 Nov 2026).
 */
export const DEFAULT_LOOKUPS = 1;
/** Titles offered for a lookup. */
const MAX_OTHER_TITLES = 40;

export interface AskSoulInput {
  /** `api_keys.id` of the caller. */
  keyId: string;
  soulId: string;
  question: string;
  context?: unknown;
  /** 8 to 64 printable characters. Web: a fresh UUID per ask. MCP: `request_id`, else the hash of design 8.2. */
  idemKey: string;
  channel: "web" | "mcp";
  /** Web chat only: the last 2 turns, 4,000 bytes. */
  history?: Array<{ q: string; a: string }>;
}

/** What a capture hook needs to build its rows. No text. */
export interface CaptureInfo {
  answerId: string;
  soulId: string;
  soulVersion: number;
  keyId: string;
  funding: Funding;
  priceMicro: number;
  sellerMicro: number;
  houseMicro: number;
  chunkIds: string[];
}

export interface AskSoulDeps {
  db: D1Database;
  client: AnthropicClient;
  search: ChunkSearch;
  pickModel: string;
  answerModel: string;
  fallbackModel: string;
  /** Monthly spend cap in nano-USD (Config.monthlyCapNusd). */
  capNusd: number;
  /** Keeps the pipeline alive after the client leaves (`ctx.waitUntil`). */
  waitUntil?: (p: Promise<unknown>) => void;
  /** 2.10 and 3.5 register their rows here. Runs inside the capture batch. */
  captureExtras?: (info: CaptureInfo) => Stmt[];
  /** Soul search for the `suggestion` of a not-covered reply. A failure here never fails the ask. */
  suggest?: (question: string, excludeSoulId: string) => Promise<Suggestion | undefined>;
  /** MCP form elicitation for missing fields (design 6.4). */
  elicit?: (req: ElicitRequest) => Promise<ElicitResult>;
  /** Chunks loaded for an answer: the pick first, then word-search hits. Default DEFAULT_CHUNKS. */
  maxChunks?: number;
  /**
   * Lookup turns: after an answer, the model may name other chunks (by title) that hold the rest of the question.
   * They are loaded and the answer is asked once more. Default DEFAULT_LOOKUPS (off); 1 or 2 turns it on. At most MAX_LOADED_CHUNKS in all.
   */
  maxLookups?: number;
  now?: () => number;
  newId?: () => string;
  /**
   * The asker's scrambled network (src/keys/origin.ts), when the route knows it. Stored beside the answer id for
   * the farming watch (answer_origins), never in the answer row. A failure to store it never fails the ask.
   */
  originNet?: string;
  /** How long a replay waits for an answer that is still running. Default 20,000 ms. */
  replayWaitMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

// ---------------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------------

const NO_CHARGE: Cost = { charged_micro: 0, to_soul_micro: 0, to_house_micro: 0, display: "No charge" };

const ERRORS: Record<AskErrorCode, { http: number; message: string }> = {
  no_credit: {
    http: 402,
    message: "Your credit is used up. Nothing was charged for this question. Add credit, or ask from an agent with a wallet."
  },
  free_limit: {
    http: 402,
    message: freeLimitMessage(FREE_TASTES_PER_SOUL)
  },
  secret_in_input: { http: 422, message: KEY_SHAPED_REFUSAL },
  soul_unavailable: { http: 404, message: "This soul isn't taking questions right now. Nothing was charged. Try another soul." },
  answer_failed: { http: 502, message: "The soul couldn't answer just now. Nothing was charged. Ask again in a moment." },
  invalid_input: {
    http: 400,
    message: "That question or its details didn't fit the limits. Nothing was sent or charged. Shorten it and ask again."
  },
  idem_conflict: {
    http: 409,
    message: "That request id was already used for another soul. Nothing was charged. Use a new request id."
  },
  in_progress: {
    http: 409,
    message: "Your first try of this question is still running. Nothing extra was charged. Ask again in a moment."
  },
  replay_expired: {
    http: 409,
    message: "That answer is no longer stored. Nothing more was charged. Ask the question again with a new request id."
  }
};

function fail(code: AskErrorCode): AskSoulResult {
  const e = ERRORS[code];
  return { ok: false, error: { code, message: e.message, charged_micro: 0, http: e.http } };
}

/** The free_limit wording with the key's own number: 5 for a public free key, more for a gift candle. */
function freeLimitMessage(n: number): string {
  return `You've had ${n} free answers from this soul. Nothing was charged. Ask another soul, or add credit.`;
}

/** free_limit for this key. Only the number in the message differs from `fail("free_limit")`. */
async function failFreeLimit(db: D1Database, keyId: string): Promise<AskSoulResult> {
  const e = ERRORS.free_limit;
  const n = await perSoulMaxOf(db, keyId);
  return { ok: false, error: { code: "free_limit", message: freeLimitMessage(n), charged_micro: 0, http: e.http } };
}

const encoder = new TextEncoder();
const bytesOf = (s: string) => encoder.encode(s).length;

function cents(micro: number): string {
  const c = micro / 10_000;
  return Number.isInteger(c) ? `${c}¢` : `${c.toFixed(1)}¢`;
}

function plainName(name: string): string {
  return name.replace(/[<>\r\n`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

/** The money line of design 7.2. A free taste shows the credit it used and that the soul earned nothing. */
export function costLine(funding: Funding, priceMicro: number, soulName: string): Cost {
  const { seller, house } = split(priceMicro);
  const name = plainName(soulName);
  if (funding === "free") {
    return {
      charged_micro: priceMicro,
      to_soul_micro: 0,
      to_house_micro: 0,
      display: `Free taste: ${cents(priceMicro)} of free credit. ${name} earns nothing from this one`
    };
  }
  return {
    charged_micro: priceMicro,
    to_soul_micro: seller,
    to_house_micro: house,
    display: `${cents(priceMicro)}: ${cents(seller)} to ${name}, ${cents(house)} to the house`
  };
}

/** Upper bound for prompt tokens: bytes of every system and user block divided by 2, plus a margin for the schema. */
function tokenUpperBound(req: MessagesRequest): number {
  let n = 0;
  for (const s of req.system) n += bytesOf(s.text);
  for (const m of req.messages) n += bytesOf(m.content);
  return Math.ceil(n / 2) + 256;
}

const printable = (s: string) => /^[\x21-\x7e]+$/.test(s);

function cleanHistory(history: AskSoulInput["history"]): EarlierTurn[] | null {
  if (history === undefined) return [];
  if (!Array.isArray(history)) return null;
  const turns = history.slice(-MAX_HISTORY_TURNS);
  const out: EarlierTurn[] = [];
  let total = 0;
  for (const t of turns) {
    if (!t || typeof t.q !== "string" || typeof t.a !== "string") return null;
    total += bytesOf(t.q) + bytesOf(t.a);
    out.push({ question: t.q, answer: t.a });
  }
  return total > MAX_HISTORY_BYTES ? null : out;
}

// ---------------------------------------------------------------------------------------------------------------
// Stored answers and replay
// ---------------------------------------------------------------------------------------------------------------

interface StoredAnswer {
  id: string;
  soul_id: string;
  status: string;
  price_micro: number;
  funding: Funding | "x402";
  answer: string | null;
}

async function findAnswer(db: D1Database, keyId: string, idemKey: string): Promise<StoredAnswer | null> {
  return db
    .prepare("SELECT id, soul_id, status, price_micro, funding, answer FROM answers WHERE api_key_id = ? AND idem_key = ?")
    .bind(keyId, idemKey)
    .first<StoredAnswer>();
}

async function creditLeft(db: D1Database, keyId: string, priceMicro: number): Promise<CreditLeft> {
  const read = async (id: string) => (await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(id).first<{ amount: number }>())?.amount ?? 0;
  const paid = await read(buyerBalanceId(keyId));
  const free = await read(freeBalanceId(keyId));
  return { paid_micro_usd: paid, free_micro_usd: free, answers_left: Math.floor((paid + free) / priceMicro) };
}

type StoredReply = Exclude<AskReply, { status: "answered" }> | (Omit<Extract<AskReply, { status: "answered" }>, "credit_left">);

async function replayOf(deps: AskSoulDeps, keyId: string, idemKey: string, soulId: string, first: StoredAnswer): Promise<AskSoulResult> {
  let row = first;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const step = 150;
  for (let i = 0; row.status === "pending" && i < Math.ceil((deps.replayWaitMs ?? 20_000) / step); i++) {
    await sleep(step);
    row = (await findAnswer(deps.db, keyId, idemKey)) ?? row;
  }
  if (row.soul_id !== soulId) return fail("idem_conflict");
  switch (row.status) {
    case "pending":
      return fail("in_progress");
    case "withdrawn":
      return { ok: true, reply: { status: "refused", answer_id: row.id, message: WITHDRAWN_MESSAGE, cost: NO_CHARGE } };
    case "answered":
    case "not_covered":
    case "needs_context":
    case "refused": {
      if (!row.answer) return fail("replay_expired");
      let stored: StoredReply;
      try {
        stored = JSON.parse(row.answer) as StoredReply;
      } catch {
        return fail("replay_expired");
      }
      if (stored.status === "answered") {
        return { ok: true, reply: { ...stored, credit_left: await creditLeft(deps.db, keyId, row.price_micro) } };
      }
      return { ok: true, reply: stored };
    }
    default:
      return fail("answer_failed");
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The pipeline
// ---------------------------------------------------------------------------------------------------------------

export async function askSoul(deps: AskSoulDeps, input: AskSoulInput): Promise<AskSoulResult> {
  const run = pipeline(deps, input).catch((e: unknown): AskSoulResult => {
    log("answer.unexpected", { error: e instanceof Error ? e.name : "unknown" });
    return fail("answer_failed");
  });
  deps.waitUntil?.(run.then(() => undefined));
  if (deps.originNet) {
    const noted = run.then((res) => noteOrigin(deps, input, res));
    if (deps.waitUntil) deps.waitUntil(noted);
    else await noted;
  }
  return run;
}

/** One row per answer id: which soul, which key, which scrambled network. The first write for an id stands. */
async function noteOrigin(deps: AskSoulDeps, input: AskSoulInput, res: AskSoulResult): Promise<void> {
  if (!res.ok || !deps.originNet || typeof input.keyId !== "string" || typeof input.soulId !== "string") return;
  try {
    await deps.db
      .prepare("INSERT INTO answer_origins (answer_id, soul_id, key_id, net, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (answer_id) DO NOTHING")
      .bind(res.reply.answer_id, input.soulId, input.keyId, deps.originNet, (deps.now ?? Date.now)())
      .run();
  } catch (e) {
    log("answer.origin_failed", { error: e instanceof Error ? e.name : "unknown" });
  }
}

async function pipeline(deps: AskSoulDeps, input: AskSoulInput): Promise<AskSoulResult> {
  const { db } = deps;
  const now = () => (deps.now ?? Date.now)();
  const spend: SpendDeps = { db, capNusd: deps.capNusd, now: deps.now };

  // 1. validate shape, then replay
  const q = typeof input.question === "string" ? input.question.trim() : "";
  const qBytes = bytesOf(q);
  if (qBytes < MIN_QUESTION_BYTES || qBytes > MAX_QUESTION_BYTES) return fail("invalid_input");
  if (typeof input.idemKey !== "string" || input.idemKey.length < 8 || input.idemKey.length > 64 || !printable(input.idemKey)) {
    return fail("invalid_input");
  }
  if (typeof input.keyId !== "string" || typeof input.soulId !== "string") return fail("invalid_input");
  const earlier = cleanHistory(input.history);
  if (earlier === null) return fail("invalid_input");

  const prior = await findAnswer(db, input.keyId, input.idemKey);
  if (prior) return replayOf(deps, input.keyId, input.idemKey, input.soulId, prior);

  // 2. key-shaped input is refused before anything is sent or stored
  const screen = screenInput(q, input.context);
  if (!screen.ok && screen.kind === "key_shaped") return fail("secret_in_input");
  if (earlier.some((t) => inputHasKeyShape(t.question) || inputHasKeyShape(t.answer))) return fail("secret_in_input");

  // 3. the live soul and the context
  const live = await loadLiveSoul(db, input.soulId);
  if (!live) return fail("soul_unavailable");
  const ctx = validateContext(input.context, live.fields);
  if (ctx.problems.some((p) => p === "too_big" || p === "too_many_keys" || p === "not_object")) return fail("invalid_input");

  // 4. funding choice, from a read of both balances. Free limit and no credit come before any model call.
  const choice = await chooseFunding({ db, keyId: input.keyId, soulId: live.soulId, priceMicro: live.priceMicro });
  if (!choice.ok) return choice.reason === "free_limit" ? failFreeLimit(db, input.keyId) : fail(choice.reason);
  const funding = choice.funding;

  const label = `Answer from ${plainName(live.name)} (${live.statusLabel}) on Sell Your Soul`;
  const newAnswerId = () => (deps.newId ? deps.newId() : `ans_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`);

  /** Store a free outcome (no hold) and return its reply, or the stored reply when the idem key was taken meanwhile. */
  const freeOutcome = async (
    status: "not_covered" | "needs_context" | "refused",
    build: (answerId: string) => AskReply,
    given: Record<string, string>
  ): Promise<AskSoulResult> => {
    const answerId = newAnswerId();
    const reply = build(answerId);
    const col = { not_covered: "not_covered_count", needs_context: "needs_context_count", refused: "refused_count" }[status];
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, funding, given_fields, answer, created_at, settled_at)
             VALUES (?, ?, ?, 'credit', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            answerId,
            live.soulId,
            live.version,
            input.keyId,
            input.idemKey,
            input.channel,
            status,
            live.priceMicro,
            funding,
            JSON.stringify(Object.keys(given)),
            JSON.stringify(reply),
            now(),
            now()
          ),
        db.prepare(`UPDATE souls SET ${col} = ${col} + 1 WHERE id = ?`).bind(live.soulId)
      ]);
    } catch (e) {
      if (e instanceof Error && /UNIQUE constraint failed: answers\.api_key_id, answers\.idem_key/.test(e.message)) {
        const stored = await findAnswer(db, input.keyId, input.idemKey);
        if (stored) return replayOf(deps, input.keyId, input.idemKey, input.soulId, stored);
      }
      throw e;
    }
    return { ok: true, reply };
  };

  const notCovered = async (given: Record<string, string>): Promise<AskSoulResult> => {
    let suggestion: Suggestion | undefined;
    try {
      suggestion = await deps.suggest?.(q, live.soulId);
    } catch {
      suggestion = undefined;
    }
    return freeOutcome("not_covered", (id) => ({
      status: "not_covered",
      answer_id: id,
      answer: NOT_COVERED_SENTENCE,
      ...(suggestion ? { suggestion } : {}),
      cost: NO_CHARGE
    }), given);
  };

  // 5. extraction pre-check: the fixed refusal, free, no model call
  if (!screen.ok && screen.kind === "extraction") {
    return freeOutcome("refused", (id) => ({ status: "refused", answer_id: id, message: EXTRACTION_REFUSAL, cost: NO_CHARGE }), {});
  }

  // 6. word search and the gated pick (Haiku, through the spend cap)
  const hits: Hit[] = await deps.search.search(live.soulId, live.version, q, 5);
  const inferred = inferFromQuestion(q, live.fields, ctx.given);
  let given = inferred.given;

  const pickReq = (model: string) =>
    buildGatedPickRequest({ about: live.about, index: live.index, fields: live.fields, nonce: live.nonce, question: q, given, model });
  const pickPlan: Plan = { model: deps.pickModel, inputTokensUpperBound: tokenUpperBound(pickReq(deps.pickModel)), maxTokens: PICK_MAX_TOKENS };
  const picked = await guardedCall(spend, "pick", null, pickPlan, null, async (model) => {
    const m = await deps.client.message(pickReq(model));
    return { value: m.text, usage: m.usage, latencyMs: m.totalMs, stopReason: m.stopReason };
  });
  if (!picked.ok) return fail("answer_failed");
  const gp = parseGatedPick(picked.value);
  if (!gp.ok) return fail("answer_failed");
  const modelIds = resolvePickParsed({ chunks: gp.pick.chunks, also_load: gp.pick.also_load }, live.chunks).ids;

  // 7. not covered: the model named nothing and the words do not match either
  if (modelIds.length === 0) {
    const head = (deps.search as { headScore?: (s: string, v: number, q: string) => Promise<number> }).headScore;
    const covered =
      typeof head === "function"
        ? (await head.call(deps.search, live.soulId, live.version, q)) >= HEAD_SCORE_FLOOR
        : (hits[0]?.score ?? 0) >= NOT_COVERED_FLOOR;
    // No topic is kept here: nothing in the soul is near the question, so it is off the soul's field, and asking the
    // pick step for a topic made it write ten times more and sometimes run out of room (17 Nov 2026).
    if (!covered) return notCovered(given);
  }

  // 8. needs context: the picked chunks depend on setup the asker did not give. Asked once only: an asker who already
  // gave some setup (in `context` or in the question's words) gets the answer, with the setup it assumes named in its
  // first sentence (assumptionRule below). The pick names fields afresh on each call, so asking again could go on for
  // several rounds, a different field each time (live check, 30 Nov 2026).
  const gaveSetup = Object.keys(given).length > 0;
  let missingNeeded = modelIds.length && !gaveSetup ? neededFields(gp.pick.depends_on, live.fields, given) : [];
  if (missingNeeded.length > 0 && deps.elicit) {
    const res = await deps.elicit(elicitRequest(live.fields, missingNeeded));
    if (res.action === "accept") {
      given = validateContext({ ...given, ...res.content }, live.fields).given;
      missingNeeded = neededFields(missingNeeded, live.fields, given);
    }
  }
  if (missingNeeded.length > 0) {
    const nc = needsContextReply(live.fields, missingNeeded);
    return freeOutcome("needs_context", (id) => ({ status: "needs_context", answer_id: id, questions: nc.questions, message: nc.message, cost: NO_CHARGE }), given);
  }

  // 9. choose and load the chunks: only these bodies and the about section go to the model
  const known = new Set(live.chunks.map((c) => c.id));
  const max = deps.maxChunks ?? DEFAULT_CHUNKS;
  const merged = mergePicks(modelIds.slice(0, max), hits.filter((h) => known.has(h.id)), max);
  const linked = modelIds.filter((id) => !modelIds.slice(0, 3).includes(id));
  const ids = [...merged.ids, ...linked.filter((id) => !merged.ids.includes(id))];
  let loaded = await loadChunks(db, live.soulId, live.version, ids);
  if (loaded.length === 0) return notCovered(given);

  // 10. hold before the answer model is called (P33)
  const answerId = newAnswerId();
  const held = await hold({
    db,
    answerId,
    keyId: input.keyId,
    soulId: live.soulId,
    soulVersion: live.version,
    idemKey: input.idemKey,
    channel: input.channel,
    priceMicro: live.priceMicro,
    funding,
    now: now()
  });
  if (!held.ok) {
    if (held.reason === "idem_replay") {
      const stored = await findAnswer(db, input.keyId, input.idemKey);
      return stored ? replayOf(deps, input.keyId, input.idemKey, input.soulId, stored) : fail("answer_failed");
    }
    if (held.reason === "not_enough_credit") return fail("no_credit");
    if (held.reason === "free_limit") return failFreeLimit(db, input.keyId);
    return fail("answer_failed");
  }

  const releaseWith = async (status: ReleaseStatus, extra: D1PreparedStatement[] = []) => {
    await release({ db, answerId, now: now(), status, extra: extra as unknown as Stmt[] });
  };

  // 11. the answer call, reserved against the cap, with one retry on a verbatim failure
  const stillMissing = live.fields.map((f) => f.name).filter((n) => !(n in given));
  const maxLookups = Math.max(0, Math.min(2, deps.maxLookups ?? DEFAULT_LOOKUPS));
  let lookups = 0;
  // Titles of the chunks not loaded, offered only while a lookup turn is still open and there is room for more.
  const othersNow = (): { id: string; title: string }[] =>
    lookups < maxLookups && loaded.length < MAX_LOADED_CHUNKS
      ? live.chunks.filter((c) => !loaded.some((l) => l.id === c.id)).slice(0, MAX_OTHER_TITLES).map((c) => ({ id: c.id, title: c.title }))
      : [];
  const answerReq = (model: string, ownWords: boolean): MessagesRequest => {
    const req = buildChunkAnswerRequest({
      aboutText: live.about,
      chunks: loaded,
      others: othersNow(),
      soulName: live.name,
      nonce: live.nonce,
      question: q,
      context: setupContext(given),
      earlierTurns: earlier,
      model,
      effort: "medium"
    });
    const rule = assumptionRule(stillMissing);
    const last = req.system[req.system.length - 1]!;
    if (rule) last.text += `\n${rule}`;
    if (ownWords) last.text += "\n- Use your own words. Do not copy phrases from the chunks or the about section.";
    return req;
  };
  const primary = (ownWords: boolean): Plan => {
    const req = answerReq(deps.answerModel, ownWords);
    return { model: deps.answerModel, inputTokensUpperBound: tokenUpperBound(req), maxTokens: req.max_tokens };
  };
  const fallbackPlan = (ownWords: boolean): Plan | null => {
    if (!deps.fallbackModel || deps.fallbackModel === deps.answerModel) return null;
    const req = answerReq(deps.fallbackModel, ownWords);
    return { model: deps.fallbackModel, inputTokensUpperBound: tokenUpperBound(req), maxTokens: req.max_tokens };
  };

  let passed: GuardPass | null = null;
  let modelUsed = deps.answerModel;
  for (let attempt = 0; attempt < 2 && !passed; attempt++) {
    const own = attempt === 1;
    const out = await guardedCall(spend, "answer", answerId, primary(own), fallbackPlan(own), async (model) => {
      const m = await deps.client.message(answerReq(model, own));
      return { value: m.text, usage: m.usage, latencyMs: m.totalMs, stopReason: m.stopReason };
    });
    if (!out.ok) {
      await releaseWith("failed");
      return fail("answer_failed");
    }
    modelUsed = out.model;
    // No answer text leaves this function before every guard has passed on the whole text.
    const g = guardAnswer(out.value, { chunks: loaded, aboutText: live.about });
    if (g.ok) {
      passed = g;
      break;
    }
    log("answer.guard_failed", { answer_id: answerId, guard: g.guard, reason: g.reason, retry: g.retryable && attempt === 0, ...(g.numbers ?? {}) });
    if (!(g.retryable && attempt === 0)) {
      await releaseWith("withdrawn");
      return { ok: true, reply: { status: "refused", answer_id: answerId, message: WITHDRAWN_MESSAGE, cost: NO_CHARGE } };
    }
  }
  if (!passed) {
    await releaseWith("withdrawn");
    return { ok: true, reply: { status: "refused", answer_id: answerId, message: WITHDRAWN_MESSAGE, cost: NO_CHARGE } };
  }

  // 11b. the lookup turn (off by default, see DEFAULT_LOOKUPS): the model named other chunks that hold the rest of the question. Load them and ask once
  // more. Only bodies the model asked for by id are added. If the second call fails or a guard stops it, the first
  // answer stands, so a lookup can make an answer better but never loses one.
  while (passed.refusal === "none" && passed.more_chunks.length > 0 && lookups < maxLookups) {
    lookups++;
    const room = MAX_LOADED_CHUNKS - loaded.length;
    const wanted = passed.more_chunks.filter((id) => known.has(id) && !loaded.some((l) => l.id === id)).slice(0, Math.max(0, room));
    if (wanted.length === 0) break;
    const extra = await loadChunks(db, live.soulId, live.version, wanted);
    if (extra.length === 0) break;
    const before = loaded;
    loaded = [...loaded, ...extra];
    const out = await guardedCall(spend, "answer", answerId, primary(false), fallbackPlan(false), async (model) => {
      const m = await deps.client.message(answerReq(model, false));
      return { value: m.text, usage: m.usage, latencyMs: m.totalMs, stopReason: m.stopReason };
    });
    const g = out.ok ? guardAnswer(out.value, { chunks: loaded, aboutText: live.about }) : null;
    if (out.ok && g && g.ok && g.refusal === "none" && (g.billable_if_delivered || !passed.billable_if_delivered)) {
      passed = g;
      modelUsed = out.model;
      log("answer.lookup", { answer_id: answerId, added: extra.length, kept: "second" });
    } else {
      loaded = before;
      log("answer.lookup", { answer_id: answerId, added: extra.length, kept: "first", guard: g && !g.ok ? g.guard : null });
      break;
    }
  }

  const countOf = (col: string) => db.prepare(`UPDATE souls SET ${col} = ${col} + 1 WHERE id = ?`).bind(live.soulId);
  const keepReply = (reply: unknown) =>
    db
      .prepare("UPDATE answers SET model = ?, given_fields = ?, answer = ? WHERE id = ?")
      .bind(modelUsed, JSON.stringify(Object.keys(given)), JSON.stringify(reply), answerId);

  // 12. free outcomes decided by the model: refused, or not covered
  if (passed.refusal !== "none") {
    const message = passed.refusal === "extraction" ? EXTRACTION_REFUSAL : "This soul can't help with that one. Nothing was charged. Ask about what the soul knows instead.";
    const reply: AskReply = { status: "refused", answer_id: answerId, message, cost: NO_CHARGE };
    await releaseWith("refused", [keepReply(reply), countOf("refused_count")]);
    return { ok: true, reply };
  }
  if (!passed.billable_if_delivered) {
    let suggestion: Suggestion | undefined;
    try {
      suggestion = await deps.suggest?.(q, live.soulId);
    } catch {
      suggestion = undefined;
    }
    const reply: AskReply = { status: "not_covered", answer_id: answerId, answer: NOT_COVERED_SENTENCE, ...(suggestion ? { suggestion } : {}), cost: NO_CHARGE };
    await releaseWith("not_covered", [keepReply(reply), countOf("not_covered_count")]);
    await noteGap(db, live.soulId, "not_covered", passed.not_in_soul, now());
    return { ok: true, reply };
  }

  // 13. billable and every guard passed: capture, then deliver
  const cost = costLine(funding, live.priceMicro, live.name);
  const stored: Omit<Extract<AskReply, { status: "answered" }>, "credit_left"> = {
    status: "answered",
    answer_id: answerId,
    label,
    answer: passed.answer,
    drawn_from: passed.drawn_from,
    ...(stillMissing.length ? { assumed: stillMissing } : {}),
    model: modelUsed,
    funding,
    cost
  };
  const drawnIds = passed.drawn_from.map((d) => d.id);
  const info: CaptureInfo = {
    answerId,
    soulId: live.soulId,
    soulVersion: live.version,
    keyId: input.keyId,
    funding,
    priceMicro: live.priceMicro,
    sellerMicro: cost.to_soul_micro,
    houseMicro: cost.to_house_micro,
    chunkIds: drawnIds
  };
  const extra = [
    db.prepare("UPDATE answers SET chunk_ids = ? WHERE id = ?").bind(JSON.stringify(drawnIds), answerId),
    keepReply(stored),
    ...(deps.captureExtras?.(info) ?? [])
  ] as unknown as Stmt[];
  let cap: Awaited<ReturnType<typeof capture>>;
  try {
    cap = await capture({ db, answerId, now: now(), extra });
  } catch {
    // The capture batch rolled back as one. Nothing was delivered, so the hold goes back.
    await releaseWith("failed");
    return fail("answer_failed");
  }
  if (!cap.ok) {
    // The hold may have been swept, or settled by a twin. Nothing was delivered, so nothing is owed.
    if (cap.reason !== "not_pending" && cap.reason !== "already_settled" && cap.reason !== "no_answer") await releaseWith("failed");
    return fail("answer_failed");
  }
  // An answer that covered only part: what was missing, for the soul's owner. After the capture, and never part of it.
  if (passed.coverage === "partial") await noteGap(db, live.soulId, "partial", passed.not_in_soul, now());
  return { ok: true, reply: { ...stored, credit_left: await creditLeft(db, input.keyId, live.priceMicro) } };
}
