// Monthly Anthropic spend cap (design 6.2): reserve the worst case before a call, settle to the real cost after,
// fall back to the cheaper model when the dear one does not fit, and log every call to model_calls.
// The CHECK on spend_months (spent + reserved <= cap) is the rule; a failed batch rolls back as one.
// Money here is integer nano-USD. No key, prompt or answer text goes through this file.

import { costOf, RATE_CARDS, worstCaseNano } from "../anthropic/cost.ts";
import type { RateCard, Usage } from "../anthropic/cost.ts";

export type Purpose = "pick" | "answer" | "check" | "map";

export interface SpendDeps {
  db: D1Database;
  /** Monthly cap in nano-USD (Config.monthlyCapNusd). Read on every reservation, so a change applies at once. */
  capNusd: number;
  now?: () => number;
  newId?: () => string;
}

export interface Reservation {
  id: string;
  month: string;
  nusd: number;
  purpose: Purpose;
}

export type ReserveResult = { ok: true; reservation: Reservation } | { ok: false; reason: "cap" };

export interface ModelCallInfo {
  purpose: Purpose;
  refId?: string | null;
  model: string;
  fallback?: boolean;
  usage: Usage;
  firstTokenMs?: number | null;
  latencyMs?: number | null;
  stopReason?: string | null;
}

export function monthOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 7);
}

function nowOf(d: SpendDeps): number {
  return (d.now ?? Date.now)();
}
function idOf(d: SpendDeps): string {
  return (d.newId ?? (() => crypto.randomUUID()))();
}

function isCheckFailure(e: unknown): boolean {
  return e instanceof Error && /CHECK constraint failed/i.test(e.message);
}

export function rateCardFor(model: string): RateCard {
  const card = RATE_CARDS[model];
  if (!card) throw new RangeError("no rate card for this model");
  return card;
}

/** Reserve `estNusd` against this month's cap. Refused (and counted) when it does not fit. */
export async function reserve(d: SpendDeps, purpose: Purpose, estNusd: number): Promise<ReserveResult> {
  if (!Number.isSafeInteger(estNusd) || estNusd <= 0) throw new RangeError("estimate must be a positive integer");
  if (!Number.isSafeInteger(d.capNusd) || d.capNusd < 0) throw new RangeError("cap must be a non-negative integer");
  const at = nowOf(d);
  const month = monthOf(at);
  const id = idOf(d);
  try {
    await d.db.batch([
      d.db.prepare("INSERT OR IGNORE INTO spend_months (month, cap_nusd) VALUES (?1, ?2)").bind(month, d.capNusd),
      d.db
        .prepare("UPDATE spend_months SET cap_nusd = ?2, reserved_nusd = reserved_nusd + ?3 WHERE month = ?1")
        .bind(month, d.capNusd, estNusd),
      d.db
        .prepare("INSERT INTO spend_reservations (id, month, nusd, purpose, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(id, month, estNusd, purpose, at)
    ]);
  } catch (e) {
    if (!isCheckFailure(e)) throw e;
    await d.db.batch([
      d.db.prepare("INSERT OR IGNORE INTO spend_months (month, cap_nusd) VALUES (?1, ?2)").bind(month, d.capNusd),
      d.db.prepare("UPDATE spend_months SET refused_count = refused_count + 1 WHERE month = ?1").bind(month)
    ]);
    return { ok: false, reason: "cap" };
  }
  return { ok: true, reservation: { id, month, nusd: estNusd, purpose } };
}

/** Give a reservation back with no spend (the call was never made, or failed). Safe to call twice. */
export async function release(d: SpendDeps, r: Reservation): Promise<boolean> {
  const res = await d.db.batch([
    d.db
      .prepare(
        "UPDATE spend_months SET reserved_nusd = reserved_nusd - ?2 WHERE month = ?1 AND EXISTS (SELECT 1 FROM spend_reservations WHERE id = ?3)"
      )
      .bind(r.month, r.nusd, r.id),
    d.db.prepare("DELETE FROM spend_reservations WHERE id = ?1").bind(r.id)
  ]);
  return (res[1]?.meta.changes ?? 0) > 0;
}

/**
 * Settle a reservation to the real cost and write the model_calls row, in one batch. Returns the real cost.
 * Settling twice does nothing the second time. The spent amount is clamped to the reservation, which is the
 * worst case, so the CHECK cannot fail on a call that was reserved correctly.
 */
export async function settle(d: SpendDeps, r: Reservation, call: ModelCallInfo): Promise<number> {
  const card = rateCardFor(call.model);
  const cost = costOf(call.usage, card);
  const charged = Math.min(cost.total_nano, r.nusd);
  const done = await d.db.batch([
    d.db
      .prepare(
        "UPDATE spend_months SET reserved_nusd = reserved_nusd - ?2, spent_nusd = spent_nusd + ?3, fallback_count = fallback_count + ?4 WHERE month = ?1 AND EXISTS (SELECT 1 FROM spend_reservations WHERE id = ?5)"
      )
      .bind(r.month, r.nusd, charged, call.fallback ? 1 : 0, r.id),
    d.db.prepare("DELETE FROM spend_reservations WHERE id = ?1").bind(r.id)
  ]);
  if ((done[1]?.meta.changes ?? 0) > 0) {
    await writeModelCall(d, call, card, cost.total_nano, cost);
  }
  return cost.total_nano;
}

type Cost = ReturnType<typeof costOf>;

/** The model_calls writer. The row holds ids, counts, class and cost only. */
export async function writeModelCall(d: SpendDeps, call: ModelCallInfo, card: RateCard, costNano: number, cost: Cost): Promise<string> {
  const id = idOf(d);
  await d.db
    .prepare(
      `INSERT INTO model_calls (id, purpose, ref_id, model, rate_card, fallback, input_tokens, cache_write_5m_tokens,
         cache_write_1h_tokens, cache_read_tokens, output_tokens, cost_nusd, first_token_ms, latency_ms, stop_reason, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`
    )
    .bind(
      id,
      call.purpose,
      call.refId ?? null,
      call.model,
      card.name,
      call.fallback ? 1 : 0,
      cost.input_tokens,
      cost.cache_write_5m_tokens,
      cost.cache_write_1h_tokens,
      cost.cache_read_tokens,
      cost.output_tokens,
      costNano,
      call.firstTokenMs == null ? null : Math.round(call.firstTokenMs),
      call.latencyMs == null ? null : Math.round(call.latencyMs),
      call.stopReason ?? null,
      nowOf(d)
    )
    .run();
  return id;
}

/** Release reservations older than `maxAgeMs` (a Worker that died after reserving). Returns how many. */
export async function releaseStale(d: SpendDeps, maxAgeMs = 10 * 60_000): Promise<number> {
  const cutoff = nowOf(d) - maxAgeMs;
  const { results } = await d.db
    .prepare("SELECT id, month, nusd, purpose FROM spend_reservations WHERE created_at < ?1")
    .bind(cutoff)
    .all<Reservation>();
  let n = 0;
  for (const r of results) if (await release(d, r)) n++;
  return n;
}

export interface Plan {
  model: string;
  /** Upper bound for prompt tokens. Callers use bytes / 2. */
  inputTokensUpperBound: number;
  maxTokens: number;
}

export interface ModelRun<T> {
  value: T;
  usage: Usage;
  firstTokenMs?: number | null;
  latencyMs?: number | null;
  stopReason?: string | null;
}

export type GuardedResult<T> =
  | { ok: true; value: T; model: string; fallback: boolean; costNano: number }
  | { ok: false; reason: "cap" }
  | { ok: false; reason: "error"; error: unknown };

export function estimateFor(plan: Plan): number {
  return worstCaseNano(rateCardFor(plan.model), plan.inputTokensUpperBound, plan.maxTokens);
}

/**
 * Reserve, call, settle. The model is never called without a reservation (P30).
 * Only answers fall back (P31): when the first plan does not fit and `fallback` does, the answer is made with
 * the fall-back model and logged with fallback = 1. Uploads (check), picks and maps never fall back.
 * A call that throws releases its reservation and returns `reason: "error"`, so nothing is spent.
 */
export async function guardedCall<T>(
  d: SpendDeps,
  purpose: Purpose,
  refId: string | null,
  primary: Plan,
  fallback: Plan | null,
  run: (model: string) => Promise<ModelRun<T>>
): Promise<GuardedResult<T>> {
  let plan = primary;
  let usedFallback = false;
  let got = await reserve(d, purpose, estimateFor(primary));
  if (!got.ok && purpose === "answer" && fallback && fallback.model !== primary.model) {
    got = await reserve(d, purpose, estimateFor(fallback));
    plan = fallback;
    usedFallback = true;
  }
  if (!got.ok) return { ok: false, reason: "cap" };
  const reservation = got.reservation;

  let out: ModelRun<T>;
  try {
    out = await run(plan.model);
  } catch (error) {
    await release(d, reservation);
    return { ok: false, reason: "error", error };
  }
  const costNano = await settle(d, reservation, {
    purpose,
    refId,
    model: plan.model,
    fallback: usedFallback,
    usage: out.usage,
    firstTokenMs: out.firstTokenMs,
    latencyMs: out.latencyMs,
    stopReason: out.stopReason
  });
  return { ok: true, value: out.value, model: plan.model, fallback: usedFallback, costNano };
}

export interface SpendStatus {
  month: string;
  cap_usd: string;
  spent_usd: string;
  reserved_usd: string;
  fallback_count: number;
}

/** Numbers for GET /api/admin/spend. Exact decimal strings, no floats. */
export async function spendStatus(d: SpendDeps): Promise<SpendStatus> {
  const month = monthOf(nowOf(d));
  const row = await d.db
    .prepare("SELECT cap_nusd, spent_nusd, reserved_nusd, fallback_count FROM spend_months WHERE month = ?1")
    .bind(month)
    .first<{ cap_nusd: number; spent_nusd: number; reserved_nusd: number; fallback_count: number }>();
  const usd = (n: number) => `${Math.floor(n / 1e9)}.${String(n % 1e9).padStart(9, "0")}`;
  return {
    month,
    cap_usd: usd(row?.cap_nusd ?? d.capNusd),
    spent_usd: usd(row?.spent_nusd ?? 0),
    reserved_usd: usd(row?.reserved_nusd ?? 0),
    fallback_count: row?.fallback_count ?? 0
  };
}
