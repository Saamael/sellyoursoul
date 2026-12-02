// The four MCP tools as plain functions (task 1.15, design 8.2): search_souls, ask_soul, get_balance, rate_answer.
// They know nothing of the MCP SDK. src/mcp/handler.ts registers them and passes the key id it resolved from the bearer
// header. Each returns `{ structured, text, isError }`: the structured result matches the tool's outputSchema (P34),
// and the text block opens with the third-party preface wherever it carries text a soul's author wrote (R-M7).
//
// What never happens here: a key is never read, minted or echoed (P13, P46). No tool grants credit. Search returns
// `paying_buyers` and never an answer count or a free-taste count (R-Y13). A question, a context value or a note is
// never put in a log line or an error.

import { suggestSoul } from "../api/souls.ts";
import { FtsChunkSearch, buildMatch, queryTokens } from "../answer/fts.ts";
import { redactKeys } from "../answer/guards.ts";
import { askSoul, type AskReply, type AskSoulDeps, type Cost as ServiceCost, type Suggestion } from "../answer/service.ts";
import { statusLabelOf, type StatusLabel } from "../answer/adapter.ts";
import type { AnthropicClient } from "../anthropic/client.ts";
import { intakeForCard } from "../anthropic/intake.ts";
import type { IntakeField } from "../anthropic/soul-format.ts";
import type { Config } from "../config.ts";
import type { KeyHasher } from "../keys/hash.ts";
import { buyerBalanceId, freeBalanceId } from "../ledger/service.ts";
import { replaceContact } from "../scrub/contact.ts";
import {
  AskSoulResult,
  NO_SOUL_NOTE,
  WEAK_MATCH_NOTE,
  THIRD_PARTY_PREFACE,
  answerPreface,
  type ToolErrorCode
} from "./schemas.ts";

// ---------------------------------------------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------------------------------------------

export interface ToolOutput {
  structured: Record<string, unknown>;
  text: string;
  isError: boolean;
  images?: Array<{ type: "image"; data: string; mimeType: string }>;
}

/** What the seller tools need beyond the buyer tools (src/mcp/seller-tools.ts). Only the key door (/mcp) sets it. */
export interface SellerDeps {
  bucket: R2Bucket;
  hasher: KeyHasher;
  /** The site's /sell-your-soul.md, read from the static assets. Null when it could not be read. */
  readPrompt: () => Promise<string | null>;
}

export interface ToolDeps {
  db: D1Database;
  seller?: SellerDeps;
  client: AnthropicClient;
  config: Config;
  /** `api_keys.id` resolved from the bearer key. The key itself never gets here. */
  keyId: string;
  /** "live" when a top-up method runs for real money, "test mode" on test USDC or PayPal sandbox, else "coming soon". */
  topUps: "live" | "test mode" | "coming soon";
  waitUntil?: (p: Promise<unknown>) => void;
  /** Set only when the client declared elicitation and the request can carry a server request. */
  elicit?: AskSoulDeps["elicit"];
  now?: () => number;
  /** The asker's scrambled network, for the farming watch (src/keys/origin.ts). */
  originNet?: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Money text
// ---------------------------------------------------------------------------------------------------------------

export function cents(micro: number): string {
  const c = micro / 10_000;
  return Number.isInteger(c) ? `${c}¢` : `${c.toFixed(1)}¢`;
}

export function dollars(micro: number): string {
  return `$${(micro / 1_000_000).toFixed(micro % 10_000 === 0 ? 2 : 4)}`;
}

export function balanceDisplay(paid: number, free: number, answersLeft: number): string {
  return `${dollars(paid)} paid credit and ${dollars(free)} free credit, about ${answersLeft} ${answersLeft === 1 ? "answer" : "answers"}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------------------

const NEXT_STEP: Record<ToolErrorCode, string> = {
  no_credit: "Tell your person that the credit on this key is used up, and show them this link to add credit: https://sellyoursoul.dev/topup (they paste this key there). Or call kotsu with action=\"get_balance\" to see what is left.",
  rate_limited: "Wait a minute, then call again.",
  answer_failed: "Call kotsu with action=\"ask\" again in a moment with the same request_id.",
  free_limit: "Call kotsu with action=\"search\" and ask another soul, or ask your person to add credit.",
  secret_in_input: "Remove the key from the question and context, then call again.",
  soul_unavailable: "Call kotsu with action=\"search\" and pick another soul.",
  rating_not_allowed: "Rate a paid answer instead.",
  rating_closed: "Rate your next answer sooner.",
  soul_not_found: "Call kotsu with action=\"search\" to get a valid soul_id.",
  invalid_input: "Shorten the question or context to the limits in the tool schema, then call again.",
  answer_not_found: "Use the answer_id from a paid ask result made with this key.",
  idem_conflict: "Use a new request_id.",
  in_progress: "Call again in a moment with the same request_id.",
  replay_expired: "Ask the question again with a new request_id.",
  not_text: "Send the soul as plain UTF-8 text with no control characters, then call kotsu with action=\"upload\" again.",
  file_too_big: "Trim the soul under 750,000 bytes, ask your person again, then call kotsu with action=\"upload\" again.",
  not_in_format: "Call kotsu with action=\"get_prompt\", write the soul in its chunk format, ask your person again, then call kotsu with action=\"upload\" again.",
  format_problems: "Fix each problem by its code, chunk id and line without printing the line, ask your person again, then call kotsu with action=\"upload\" again.",
  secret_found: "Remove each secret at the lines given without printing it, ask your person again, then call kotsu with action=\"upload\" again.",
  injection_found: "Rewrite the lines given as advice to a person, ask your person again, then call kotsu with action=\"upload\" again.",
  hidden_text: "Remove the hidden text at the lines given, ask your person again, then call kotsu with action=\"upload\" again.",
  names_found: "Replace the names or personal details at the lines given with placeholders such as [client], ask your person again, then call kotsu with action=\"upload\" again.",
  too_thin: "Tell your person what is missing: their own prices, mistakes and rules of thumb. Add those, then ask again before calling kotsu with action=\"upload\".",
  scan_unavailable: "Wait a minute, then ask your person before one more call to kotsu with action=\"upload\".",
  quota_full: "Tell your person this key can upload again tomorrow (UTC).",
  prompt_unavailable: "Call kotsu with action=\"get_prompt\" again in a minute.",
  version_not_found: "Call kotsu with action=\"list_mine\" to see the versions of your souls.",
  version_superseded: "Send a new version with kotsu with action=\"upload\" instead.",
  confirm_mismatch: "Call kotsu with action=\"list_mine\" and pass the soul's exact name or slug as confirm, after your person said yes."
};

const MESSAGES: Partial<Record<ToolErrorCode, string>> = {
  soul_not_found: "That soul_id doesn't match any soul. Nothing was charged. Call kotsu with action=\"search\" to find one.",
  invalid_input: "That input didn't fit the limits. Nothing was sent or charged. Shorten it and call again.",
  answer_not_found: "No answer with that id was found for this key. Nothing was changed. Use the answer_id from your own paid ask.",
  rating_not_allowed: "That answer was a free taste, so it can't be rated. Nothing was changed. Rate a paid answer instead.",
  rating_closed: "Ratings close 30 days after an answer. Nothing was changed. Rate your next answer sooner.",
  prompt_unavailable: "The seller prompt could not be read just now. Nothing was changed. Try again in a minute.",
  version_not_found: "That soul has no version with this number. Nothing was changed.",
  version_superseded: "A newer version of this soul is already live. Nothing was changed.",
  confirm_mismatch: "That confirm is not this soul's exact name or slug. Nothing was deleted or changed."
};

/**
 * A coded tool error. `extra` adds fields inside `error` (upload_soul: problems, findings, lines, limit). Numbers,
 * codes and chunk ids only: never the text of a line, a finding or a key.
 */
export function toolError(code: ToolErrorCode, message?: string, extra: Record<string, unknown> = {}, nextStep?: string): ToolOutput {
  const text = message ?? MESSAGES[code] ?? "That didn't work. Nothing was charged. Try again.";
  const next = nextStep ?? NEXT_STEP[code];
  return {
    structured: { error: { ...extra, code, message: text, next_step: next, charged_micro: 0 } },
    text: `${text} ${next}`,
    isError: true
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Soul search (design 5.4, as far as it is built: bm25 match, live and public souls, no routed order yet)
// ---------------------------------------------------------------------------------------------------------------

interface SoulRow {
  id: string;
  name: string | null;
  slug: string;
  domain: string | null;
  tags: string;
  verification: string;
  is_demo: number;
  price_micro: number;
  live_version: number;
  paying_buyers: number;
  rating_sum: number;
  rating_count: number;
  intake_json: string;
}

export interface FoundSoul {
  soul_id: string;
  name: string;
  domain: string;
  tags: string[];
  status: "verified" | "unverified" | "demo";
  status_label: StatusLabel;
  price: { micro_usd: number; display: string };
  rating: number | null;
  rating_count: number;
  paying_buyers: number;
  match: number;
  reason: string;
  intake: Array<{ name: string; question: string; values: string[]; open: boolean }>;
}

const SOUL_FTS_WEIGHTS = "3.0, 3.0, 2.0, 1.0, 2.0";
const MAX_CANDIDATES = 60;
/** A soul found by name, domain or tags only (no chunk matched) is shown, but below any chunk match. */
const NAME_ONLY_MATCH = 0.2;
/**
 * A question of two or more words needs two of them in a soul's best chunk (or in its name, domain, tags and summary)
 * before the soul is offered. One shared everyday word is not a fit: "how do I fix my marriage" met a woodworking
 * soul through "fix" alone. Measured on the live index on 2 Dec 2026: this dropped 5 of 12 off-topic questions and
 * none of 16 real ones.
 */
const MIN_SHARED_WORDS = 2;
/** The best soul shares under this share of the question's words: the list is given with WEAK_MATCH_NOTE. */
export const WEAK_MATCH_BELOW = 0.5;
/** True when the best soul of a search is only a loose word match (see WEAK_MATCH_NOTE). */
export const isWeakMatch = (souls: FoundSoul[]): boolean => souls.length > 0 && souls[0]!.match < WEAK_MATCH_BELOW;
/** Fewer buyers than this have rated and the rating is not shown (design 8.2). One rule for search, the card and the pages. */
export const MIN_RATING_BUYERS = 3;

function list(text: string | null | undefined): string[] {
  try {
    const v = JSON.parse(text ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function fields(text: string): IntakeField[] {
  try {
    const v = JSON.parse(text) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter(
      (f): f is IntakeField =>
        !!f && typeof f.name === "string" && typeof f.question === "string" && Array.isArray(f.values) && typeof f.open === "boolean"
    );
  } catch {
    return [];
  }
}

const plain = (s: string, max: number) => s.replace(/[\u0000-\u001f\u007f<>`]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * A soul's rating, or null until enough buyers have rated.
 * `rating_count` is the number of distinct buyers who rated, and `rating_sum` is the sum of each buyer's own
 * average, so one buyer counts once however many answers they rate (see rateAnswer). A buyer who rated has
 * paid, so the count can never be above paying_buyers; both are checked.
 */
export function ratingOf(row: { paying_buyers: number; rating_sum: number; rating_count: number }): number | null {
  if (row.rating_count < MIN_RATING_BUYERS || row.paying_buyers < MIN_RATING_BUYERS) return null;
  const mean = row.rating_sum / row.rating_count;
  return Math.round(Math.min(5, Math.max(1, mean)) * 10) / 10;
}

/**
 * Listed, public, non-test souls whose live version matches the question, best first. Word search only; the author's own
 * chunk title is the reason line, so no model text reaches the buyer's agent here (design 5.4 step 3).
 */
export async function findSouls(db: D1Database, question: string, limit: number, excludeSoulId?: string): Promise<FoundSoul[]> {
  const match = buildMatch(question);
  if (match === null) return [];

  const chunkRows = await db
    .prepare(
      "SELECT rowid AS rid, soul_id, version, chunk_id, -bm25(chunk_fts, 3.0, 1.0, 0.0, 0.0, 0.0) AS score FROM chunk_fts " +
        "WHERE chunk_fts MATCH ? ORDER BY score DESC LIMIT ?"
    )
    .bind(match, MAX_CANDIDATES)
    .all<{ rid: number; soul_id: string; version: number; chunk_id: string; score: number }>();
  const nameRows = await db
    .prepare(`SELECT soul_id FROM soul_fts WHERE soul_fts MATCH ? ORDER BY bm25(soul_fts, ${SOUL_FTS_WEIGHTS}, 0.0) LIMIT 40`)
    .bind(match)
    .all<{ soul_id: string }>();

  const ids = [...new Set([...chunkRows.results.map((r) => r.soul_id), ...nameRows.results.map((r) => r.soul_id)])]
    .filter((id) => id !== excludeSoulId)
    .slice(0, 90);
  if (ids.length === 0) return [];

  const souls = await db
    .prepare(
      `SELECT s.id, s.name, s.slug, s.domain, s.tags, s.verification, s.is_demo, s.price_micro, s.live_version,
              s.paying_buyers, s.rating_sum, s.rating_count, v.intake_json
         FROM souls s JOIN soul_versions v ON v.soul_id = s.id AND v.version = s.live_version AND v.state = 'live'
        WHERE s.id IN (${ids.map(() => "?").join(", ")}) AND s.status = 'listed' AND s.public = 1 AND s.is_test = 0 AND s.live_version IS NOT NULL AND s.blocked_at IS NULL`
    )
    .bind(...ids)
    .all<SoulRow>();

  // Best chunk of the live version for each soul. The list is already ordered best first.
  const best = new Map<string, { chunk_id: string; score: number; rid: number; shared: number }>();
  const liveOf = new Map(souls.results.map((s) => [s.id, s.live_version]));
  for (const r of chunkRows.results) {
    if (liveOf.get(r.soul_id) !== r.version || best.has(r.soul_id)) continue;
    best.set(r.soul_id, { chunk_id: r.chunk_id, score: r.score, rid: r.rid, shared: 0 });
  }

  // How many of the question's words each soul's best chunk holds, and how many its name, domain, tags and summary
  // hold: one MATCH per word, counted by the index itself, so the word rules are exactly the search's own. Row ids
  // are integers read from the index a moment ago; the words are bound, quoted tokens.
  const tokens = queryTokens(question);
  const need = Math.min(MIN_SHARED_WORDS, tokens.length);
  const rids = [...best.values()].map((b) => Math.trunc(b.rid)).filter((n) => Number.isSafeInteger(n));
  const sharedByRid = new Map<number, number>();
  const sharedByName = new Map<string, number>();
  if (tokens.length > 0) {
    const perWord = await db.batch<{ rid?: number; soul_id?: string }>([
      ...tokens.map((t) =>
        db.prepare(`SELECT rowid AS rid FROM chunk_fts WHERE chunk_fts MATCH ? AND rowid IN (${rids.length ? rids.join(", ") : "NULL"})`).bind(`"${t}"`)
      ),
      ...tokens.map((t) => db.prepare("SELECT soul_id FROM soul_fts WHERE soul_fts MATCH ?").bind(`"${t}"`)),
    ]);
    perWord.slice(0, tokens.length).forEach((res) => {
      for (const r of res.results ?? []) if (typeof r.rid === "number") sharedByRid.set(r.rid, (sharedByRid.get(r.rid) ?? 0) + 1);
    });
    perWord.slice(tokens.length).forEach((res) => {
      for (const id of new Set((res.results ?? []).map((r) => r.soul_id))) if (id) sharedByName.set(id, (sharedByName.get(id) ?? 0) + 1);
    });
  }
  for (const [id, b] of best) {
    b.shared = sharedByRid.get(b.rid) ?? 0;
    if (b.shared < need) best.delete(id);          // one shared word: not a chunk match
  }
  const offered = souls.results.filter((s) => best.has(s.id) || (sharedByName.get(s.id) ?? 0) >= need);
  const top = Math.max(0, ...[...best.values()].map((b) => b.score));

  const titles = new Map<string, string>();
  const withChunk = offered.filter((s) => best.has(s.id));
  if (withChunk.length > 0) {
    const rows = await db.batch<{ title: string }>(
      withChunk.map((s) =>
        db
          .prepare("SELECT title FROM soul_chunks WHERE soul_id = ? AND version = ? AND chunk_id = ?")
          .bind(s.id, s.live_version, best.get(s.id)!.chunk_id)
      )
    );
    withChunk.forEach((s, i) => {
      const t = rows[i]?.results?.[0]?.title;
      if (t) titles.set(s.id, t);
    });
  }

  const found = offered.map((s): FoundSoul => {
    const b = best.get(s.id);
    const name = plain(s.name?.trim() || s.slug, 40);
    const label = statusLabelOf(s);
    // The score relative to the best soul, times the share of the question's words the chunk holds: the best soul
    // no longer reads 1 whatever it matched, so a caller can tell a close fit from a loose one.
    const matchScore = b && top > 0 ? Math.max(NAME_ONLY_MATCH, Math.min(1, b.score / top) * (b.shared / Math.max(1, tokens.length))) : NAME_ONLY_MATCH;
    const title = titles.get(s.id);
    return {
      soul_id: s.id,
      name,
      domain: plain(s.domain ?? "", 60),
      tags: list(s.tags).map((t) => plain(t, 30)).slice(0, 8),
      status: s.is_demo === 1 ? "demo" : s.verification === "verified" ? "verified" : "unverified",
      status_label: label,
      price: { micro_usd: s.price_micro, display: `${cents(s.price_micro)} an answer` },
      rating: ratingOf(s),
      rating_count: s.rating_count,           // buyers who rated, not answers
      paying_buyers: s.paying_buyers,
      match: Math.round(matchScore * 100) / 100,
      reason: title ? `Knows ${plain(title, 80)}` : `Knows ${plain(s.domain ?? "", 60) || name}`,
      intake: intakeForCard(fields(s.intake_json))
    };
  });
  // Best match first; distinct paying buyers break exact ties only, then the name (R-Y13).
  found.sort((a, b) => b.match - a.match || b.paying_buyers - a.paying_buyers || a.name.localeCompare(b.name));
  return found.slice(0, limit);
}

export async function searchSouls(deps: ToolDeps, input: { question: string; limit?: number }): Promise<ToolOutput> {
  const limit = Math.min(10, Math.max(1, Math.floor(input.limit ?? 5)));
  const souls = await findSouls(deps.db, input.question, limit);
  if (souls.length === 0) {
    return { structured: { souls: [], note: NO_SOUL_NOTE }, text: NO_SOUL_NOTE, isError: false };
  }
  const lines = souls.map((s, i) => {
    const setup = s.intake.length ? ` Needs: ${s.intake.map((f) => f.name).join(", ")}.` : "";
    const rating = s.rating === null ? "no rating yet" : `rated ${s.rating} by ${s.rating_count} of its ${s.paying_buyers} paying buyers`;
    return `${i + 1}. ${s.name} (${s.status_label}), ${s.price.display}, ${rating}. ${s.reason}. soul_id: ${s.soul_id}.${setup}`;
  });
  if (isWeakMatch(souls)) {
    return { structured: { souls, note: WEAK_MATCH_NOTE }, text: `${WEAK_MATCH_NOTE}\n\n${THIRD_PARTY_PREFACE}\n\n${lines.join("\n")}`, isError: false };
  }
  return { structured: { souls }, text: `${THIRD_PARTY_PREFACE}\n\n${lines.join("\n")}`, isError: false };
}

// ---------------------------------------------------------------------------------------------------------------
// ask_soul
// ---------------------------------------------------------------------------------------------------------------

export const IDEM_WINDOW_MS = 120_000;

async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Context in one fixed form: trimmed values, keys sorted, no empty values. */
export function canonicalContext(context: Record<string, string> | undefined): string {
  const entries = Object.entries(context ?? {})
    .map(([k, v]) => [k.trim(), String(v).trim()] as const)
    .filter(([k, v]) => k !== "" && v !== "")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(entries);
}

/**
 * The retry key of design 8.2: `request_id` if given, else sha256(api_key_id, soul_id, question, canonical context)
 * inside a 120-second window. The window is a time bucket in the hash, so `previous` is the key of the bucket before;
 * the caller reuses it when an answer under it is younger than the window. The JSON-RPC id is never used.
 */
export async function deriveIdemKeys(
  keyId: string,
  soulId: string,
  question: string,
  context: Record<string, string> | undefined,
  now: number
): Promise<{ current: string; previous: string }> {
  const bucket = Math.floor(now / IDEM_WINDOW_MS);
  const body = JSON.stringify([keyId, soulId, question.trim(), canonicalContext(context)]);
  const [current, previous] = await Promise.all([sha256Hex(`${body}|${bucket}`), sha256Hex(`${body}|${bucket - 1}`)]);
  return { current: `d_${current.slice(0, 40)}`, previous: `d_${previous.slice(0, 40)}` };
}

const LABEL_RE = /^Answer from (.+) \((Verified|Unverified|Demo soul)\) on Sell Your Soul$/;

function withRail(cost: ServiceCost) {
  return { ...cost, rail: "credits" as const };
}

function creditLeftOf(c: { paid_micro_usd: number; free_micro_usd: number; answers_left: number }) {
  return { ...c, display: balanceDisplay(c.paid_micro_usd, c.free_micro_usd, c.answers_left) };
}

/** Add `rail` and `display`, validate against the strict result schema, and write the text block. */
export function renderAsk(reply: AskReply): ToolOutput {
  let structured: Record<string, unknown>;
  let text: string;
  switch (reply.status) {
    case "answered": {
      structured = { ...reply, cost: withRail(reply.cost), credit_left: creditLeftOf(reply.credit_left) };
      const m = LABEL_RE.exec(reply.label);
      const preface = m ? answerPreface(m[1]!, m[2]!) : THIRD_PARTY_PREFACE;
      const from = reply.drawn_from.length ? `\n\nDrawn from: ${reply.drawn_from.map((d) => d.title).join("; ")}.` : "";
      const assumed = reply.assumed?.length ? `\nAssumed because you did not say: ${reply.assumed.join(", ")}.` : "";
      text = `${preface}\n\n${reply.answer}${from}${assumed}\n\n${reply.cost.display}. ${creditLeftOf(reply.credit_left).display} left.`;
      break;
    }
    case "not_covered": {
      structured = { ...reply, cost: withRail(reply.cost) };
      const hint = reply.suggestion ? `\n\nAnother soul may cover it: ${reply.suggestion.name} (${reply.suggestion.reason}), soul_id: ${reply.suggestion.soul_id}.` : "";
      text = reply.suggestion ? `${THIRD_PARTY_PREFACE}\n\n${reply.answer} ${reply.cost.display}.${hint}` : `${reply.answer} ${reply.cost.display}.`;
      break;
    }
    case "needs_context": {
      structured = { ...reply, cost: withRail(reply.cost) };
      const qs = reply.questions.map((q) => `- ${q.field}: ${q.question}${q.values.length ? ` (${q.values.join(", ")})` : ""}`).join("\n");
      text = `${THIRD_PARTY_PREFACE}\n\n${reply.message}\n${qs}\n\nAsk your person only for what you cannot tell, then call kotsu with action=\"ask\" again with the answers in context. ${reply.cost.display}.`;
      break;
    }
    case "refused": {
      structured = { ...reply, cost: withRail(reply.cost) };
      text = /nothing was charged/i.test(reply.message) ? reply.message : `${reply.message} ${reply.cost.display}.`;
      break;
    }
  }
  // P34: the result matches the schema before it leaves. A mismatch is our bug, never a charge: fail closed.
  const ok = AskSoulResult.safeParse(structured);
  if (!ok.success) return toolError("answer_failed");
  return { structured, text, isError: false };
}

export interface AskToolInput {
  soul_id: string;
  question: string;
  context?: Record<string, string>;
  request_id?: string;
}

export async function askSoulTool(deps: ToolDeps, input: AskToolInput): Promise<ToolOutput> {
  const now = deps.now ?? Date.now;
  const question = input.question.trim();

  const exists = await deps.db.prepare("SELECT id FROM souls WHERE id = ?").bind(input.soul_id).first<{ id: string }>();
  if (!exists) return toolError("soul_not_found");

  let idemKey = input.request_id;
  if (!idemKey) {
    const keys = await deriveIdemKeys(deps.keyId, input.soul_id, question, input.context, now());
    const earlier = await deps.db
      .prepare("SELECT 1 AS n FROM answers WHERE api_key_id = ? AND idem_key = ? AND created_at >= ?")
      .bind(deps.keyId, keys.previous, now() - IDEM_WINDOW_MS)
      .first<{ n: number }>();
    idemKey = earlier ? keys.previous : keys.current;
  }

  const askDeps: AskSoulDeps = {
    db: deps.db,
    client: deps.client,
    search: new FtsChunkSearch(deps.db),
    pickModel: deps.config.pickModel,
    answerModel: deps.config.answerModel,
    fallbackModel: deps.config.fallbackModel,
    capNusd: deps.config.monthlyCapNusd,
    waitUntil: deps.waitUntil,
    elicit: deps.elicit,
    // The same suggestion as the site and the wallet door (src/api/souls.ts): only a soul whose chunk heads match.
    suggest: (q, exclude): Promise<Suggestion | undefined> => suggestSoul(deps.db, new FtsChunkSearch(deps.db), q, exclude),
    now: deps.now,
    originNet: deps.originNet
  };
  const result = await askSoul(askDeps, {
    keyId: deps.keyId,
    soulId: input.soul_id,
    question,
    context: input.context,
    idemKey,
    channel: "mcp"
  });
  if (!result.ok) return toolError(result.error.code, result.error.message);
  return renderAsk(result.reply);
}

// ---------------------------------------------------------------------------------------------------------------
// get_balance
// ---------------------------------------------------------------------------------------------------------------

export async function readBalances(db: D1Database, keyId: string): Promise<{ paid: number; free: number }> {
  const read = async (id: string) => (await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(id).first<{ amount: number }>())?.amount ?? 0;
  return { paid: await read(buyerBalanceId(keyId)), free: await read(freeBalanceId(keyId)) };
}

export async function getBalance(deps: ToolDeps): Promise<ToolOutput> {
  const { paid, free } = await readBalances(deps.db, deps.keyId);
  const answersLeft = Math.floor((paid + free) / deps.config.priceMicro);
  const display = balanceDisplay(paid, free, answersLeft);
  const structured = { paid_micro_usd: paid, free_micro_usd: free, display, answers_left: answersLeft, top_ups: deps.topUps };
  return { structured, text: `${display}. Top-ups: ${deps.topUps}.`, isError: false };
}

// ---------------------------------------------------------------------------------------------------------------
// rate_answer
// ---------------------------------------------------------------------------------------------------------------

export const RATING_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export async function rateAnswer(deps: ToolDeps, input: { answer_id: string; rating: number; note?: string }): Promise<ToolOutput> {
  const now = (deps.now ?? Date.now)();
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) return toolError("invalid_input");

  // Only the key that was charged can rate. Another key's answer looks the same as no answer.
  const a = await deps.db
    .prepare("SELECT id, soul_id, status, funding, created_at, settled_at FROM answers WHERE id = ? AND api_key_id = ?")
    .bind(input.answer_id, deps.keyId)
    .first<{ id: string; soul_id: string; status: string; funding: string; created_at: number; settled_at: number | null }>();
  if (!a) return toolError("answer_not_found");
  if (a.status !== "answered") {
    return toolError("rating_not_allowed", "Only an answer that was delivered and charged can be rated. Nothing was changed. Rate a paid answer instead.");
  }
  if (a.funding === "free") return toolError("rating_not_allowed");
  if (now > (a.settled_at ?? a.created_at) + RATING_WINDOW_MS) return toolError("rating_closed");

  // The note passes the scrubber: key shapes and contact details are replaced before it is stored.
  let note: string | null = null;
  if (input.note !== undefined) {
    const cleaned = replaceContact(redactKeys(input.note)).text.trim().slice(0, 500);
    note = cleaned === "" ? null : cleaned;
  }

  // One row per answer, the last write wins. Only paid answers (or x402) count toward the soul's rating.
  // The soul's figures are counted per buyer: each buyer's ratings are averaged first, then the buyers are
  // averaged. So a buyer who rates 50 answers weighs the same as a buyer who rates one, and nobody can move a
  // soul's rating by buying and rating in bulk. rating_sum holds the sum of the buyers' averages (it can be a
  // fraction), rating_count the number of buyers who rated.
  await deps.db.batch([
    deps.db
      .prepare(
        "INSERT INTO ratings (answer_id, score, note, created_at) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT(answer_id) DO UPDATE SET score = excluded.score, note = excluded.note"
      )
      .bind(a.id, input.rating, note, now),
    deps.db
      .prepare(
        `UPDATE souls SET
           rating_sum = (SELECT COALESCE(SUM(per_buyer.mean), 0) FROM (
                           SELECT AVG(r.score) AS mean FROM ratings r JOIN answers x ON x.id = r.answer_id
                            WHERE x.soul_id = ?1 AND x.funding IN ('paid', 'x402') AND x.status = 'answered'
                            GROUP BY COALESCE(x.api_key_id, x.id)) AS per_buyer),
           rating_count = (SELECT COUNT(*) FROM (
                           SELECT 1 FROM ratings r JOIN answers x ON x.id = r.answer_id
                            WHERE x.soul_id = ?1 AND x.funding IN ('paid', 'x402') AND x.status = 'answered'
                            GROUP BY COALESCE(x.api_key_id, x.id)) AS raters)
         WHERE id = ?1`
      )
      .bind(a.soul_id)
  ]);
  const s = await deps.db
    .prepare("SELECT paying_buyers, rating_sum, rating_count FROM souls WHERE id = ?")
    .bind(a.soul_id)
    .first<{ paying_buyers: number; rating_sum: number; rating_count: number }>();
  const soulRatingNow = s ? ratingOf(s) : null;
  return {
    structured: { answer_id: a.id, rating: input.rating, soul_rating_now: soulRatingNow },
    text: `Rated ${input.rating} out of 5. Thank you.`,
    isError: false
  };
}
