// How a soul is doing, for its owner (or the owner's agent): a weekly "improve my soul" routine reads this.
//
//   GET /api/soul/stats
//   Authorization: Bearer <soul key>   (ssk_..., as GET /api/soul/earnings takes it)
//
// Order: the per-IP limiter, then the key. A missing, malformed or unknown key answers the same `wrong_key` as the
// earnings route.
//
// Read-only. Three SELECT statements in one D1 batch (one round trip), never a statement per chunk.
// Counts, and a short topic for each question the soul could not answer (src/answer/gaps.ts: written by the model,
// scrubbed, never the question). Never a question, a context, an answer, a chunk body, a key or key hash, a network or
// device hash, or a payout address. The check suggestions were written by a model; they leave as plain strings, capped.

import { parseConfig } from '../config.ts';
import { errorResponse, json } from '../http/respond.ts';
import type { Db } from '../keys/db.ts';
import { lookupSoulKey } from '../keys/store.ts';
import { DAY_MS } from '../payments/earnings.ts';
import { bearerKey, hasherOf, ipKeyOf, nowOf, overLimit, type Req } from './keys.ts';

/** The number of D1 statements one request runs after the key lookup, sent as one batch. */
export const SOUL_STATS_STATEMENTS = 3;
export const GAP_TOPICS_MAX = 40;
export const SUGGESTIONS_MAX = 20;
export const SUGGESTION_TEXT_MAX = 300;
export const SOUL_STATS_NOTE = 'Questions are not stored. This view holds counts, and a short topic for each question the soul could not answer.';

const WINDOWS = ['l7', 'p7', 'l30'] as const;
type Win = (typeof WINDOWS)[number];

// ?2 = now, ?3 = now - 7 days, ?4 = now - 14 days, ?5 = now - 30 days. By created_at, the time the question came in.
const WINDOW_RANGE: Record<Win, string> = {
  l7: 'created_at >= ?3 AND created_at <= ?2',
  p7: 'created_at >= ?4 AND created_at < ?3',
  l30: 'created_at >= ?5 AND created_at <= ?2',
};

const OUTCOMES = [
  ['paid_answers', "status = 'answered' AND funding IN ('paid','x402')"],
  ['free_answers', "status = 'answered' AND funding = 'free'"],
  ['not_covered', "status = 'not_covered'"],
  ['needs_context', "status = 'needs_context'"],
  ['refused', "status = 'refused'"],
] as const;
type Outcome = (typeof OUTCOMES)[number][0];

const WINDOW_COLS = WINDOWS.flatMap((w) => OUTCOMES.map(([name, cond]) => `SUM(CASE WHEN ${WINDOW_RANGE[w]} AND ${cond} THEN 1 ELSE 0 END) AS ${w}_${name}`)).join(',\n    ');

// ?1 = soul id. The soul row, its live version (no text but the check result), its balance, lifetime earnings and the
// three windows. Constants only in the SQL text.
const SOUL_SQL = `
SELECT s.id, s.slug, s.name, s.status, s.verification, s.live_version, s.price_micro,
  s.paid_answers_count, s.free_tastes_count, s.paying_buyers, s.rating_sum, s.rating_count, s.blocked_at, s.payout_hold_at,
  v.version AS v_version, v.chunk_count, v.quality_score, v.check_json,
  (SELECT amount FROM balances WHERE id = s.seller_balance_id) AS balance,
  (SELECT COALESCE(SUM(seller_micro), 0) FROM answers WHERE soul_id = s.id AND status = 'answered' AND funding IN ('paid','x402')) AS lifetime,
  w.*
FROM souls s
LEFT JOIN soul_versions v ON v.soul_id = s.id AND v.version = s.live_version,
  (SELECT ${WINDOW_COLS}
   FROM answers WHERE soul_id = ?1 AND created_at >= ?5 AND created_at <= ?2) w
WHERE s.id = ?1`;

// ?1 = soul id, ?2 = now, ?5 = now - 30 days (the same numbering as above). Every chunk of the live version in file
// order, with how many answered answers of the last 30 days drew from it. Never soul_chunks.body.
const CHUNKS_SQL = `
SELECT c.chunk_id, c.title, c.words, COALESCE(u.n, 0) AS n
FROM souls s
JOIN soul_chunks c ON c.soul_id = s.id AND c.version = s.live_version
LEFT JOIN (
  SELECT j.value AS cid, COUNT(DISTINCT a.id) AS n
  FROM answers a, json_each(CASE WHEN json_valid(a.chunk_ids) THEN a.chunk_ids ELSE '[]' END) j
  WHERE a.soul_id = ?1 AND a.status = 'answered' AND a.created_at >= ?5 AND a.created_at <= ?2
  GROUP BY j.value
) u ON u.cid = c.chunk_id
WHERE s.id = ?1
ORDER BY c.rid`;

// ?1 = soul id, ?2 = now, ?5 = now - 30 days. The topics of the last 30 days, the same topic counted once, newest first.
const GAPS_SQL = `
SELECT kind, MIN(topic) AS topic, COUNT(*) AS n, MAX(created_at) AS last_at
FROM soul_gaps
WHERE soul_id = ?1 AND created_at >= ?5 AND created_at <= ?2
GROUP BY kind, lower(topic)
ORDER BY MAX(created_at) DESC, MIN(id) DESC
LIMIT ${GAP_TOPICS_MAX}`;

interface GapRow {
  kind: string;
  topic: string;
  n: number;
  last_at: number;
}

interface SoulRow {
  id: string;
  slug: string;
  name: string | null;
  status: string;
  verification: string;
  live_version: number | null;
  price_micro: number;
  paid_answers_count: number;
  free_tastes_count: number;
  paying_buyers: number;
  rating_sum: number;
  rating_count: number;
  blocked_at: number | null;
  payout_hold_at: number | null;
  v_version: number | null;
  chunk_count: number | null;
  quality_score: number | null;
  check_json: string | null;
  balance: number | null;
  lifetime: number | null;
  [col: string]: unknown;
}

interface ChunkRow {
  chunk_id: string;
  title: string;
  words: number;
  n: number;
}

export interface Suggestion {
  chunk_id: string;
  load_when: string;
  note: string;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const cap = (v: unknown): string => (typeof v === 'string' ? Array.from(v).slice(0, SUGGESTION_TEXT_MAX).join('') : '');

/**
 * The suggestions of a stored check result, in the upload reply's shape. check_json keeps them as
 * { id, kind: 'load_when' | 'split', text }: the text goes to `load_when` or to `note` by kind, as the upload reply does.
 * Null or unreadable: none.
 */
export function suggestionsOf(raw: unknown): Suggestion[] {
  if (typeof raw !== 'string') return [];
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return [];
  }
  const list = v !== null && typeof v === 'object' ? (v as { suggestions?: unknown }).suggestions : undefined;
  if (!Array.isArray(list)) return [];
  const out: Suggestion[] = [];
  for (const s of list) {
    if (out.length >= SUGGESTIONS_MAX) break;
    if (s === null || typeof s !== 'object') continue;
    const { id, kind, text } = s as { id?: unknown; kind?: unknown; text?: unknown };
    if (typeof id !== 'string') continue;
    out.push({ chunk_id: cap(id), load_when: kind === 'load_when' ? cap(text) : '', note: kind === 'split' ? cap(text) : '' });
  }
  return out;
}

/** SITE_URL as the config reads it, or the request's origin when it is empty (or the config cannot be read). */
function siteOf(r: Req): string {
  let site = '';
  try {
    site = parseConfig(r.env).siteUrl;
  } catch {
    site = '';
  }
  return (site !== '' ? site : r.url.origin).replace(/\/+$/, '');
}

function windowOf(row: SoulRow, w: Win): Record<Outcome, number> {
  const out = {} as Record<Outcome, number>;
  for (const [name] of OUTCOMES) out[name] = num(row[`${w}_${name}`]);
  return out;
}

export async function getSoulStats(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const key = bearerKey(r.request);
  if (!key) return errorResponse('wrong_key');
  const found = await lookupSoulKey(r.env.DB as unknown as Db, hasherOf(r.env), key);
  if (!found.found) return errorResponse('wrong_key');

  const now = nowOf(r);
  const binds = [found.soulId, now, now - 7 * DAY_MS, now - 14 * DAY_MS, now - 30 * DAY_MS];
  const db = r.env.DB;
  const [soulRes, chunkRes, gapRes] = await db.batch([db.prepare(SOUL_SQL).bind(...binds), db.prepare(CHUNKS_SQL).bind(...binds), db.prepare(GAPS_SQL).bind(...binds)]);
  const row = (soulRes?.results ?? [])[0] as SoulRow | undefined;
  if (!row) return errorResponse('wrong_key');
  const live = row.live_version !== null && row.v_version !== null;
  const chunks = live ? ((chunkRes?.results ?? []) as unknown as ChunkRow[]) : [];

  const state = row.status === 'listed' && live ? (row.blocked_at === null ? 'live' : 'blocked') : 'draft';

  return json({
    soul_id: row.id,
    slug: row.slug,
    name: row.name,
    state,
    verification: row.verification,
    version: live ? row.v_version : null,
    chunk_count: live ? num(row.chunk_count) : 0,
    price_micro: num(row.price_micro),
    quality_score: live ? numOrNull(row.quality_score) : null,
    ask_url: `${siteOf(r)}/summon?soul=${encodeURIComponent(row.slug)}`,
    totals: { paid_answers: num(row.paid_answers_count), free_answers: num(row.free_tastes_count), paying_buyers: num(row.paying_buyers) },
    rating: { average: row.rating_count > 0 ? Math.round((num(row.rating_sum) / row.rating_count) * 10) / 10 : null, count: num(row.rating_count) },
    last_7_days: windowOf(row, 'l7'),
    previous_7_days: windowOf(row, 'p7'),
    last_30_days: windowOf(row, 'l30'),
    chunks: chunks.map((c) => ({ id: c.chunk_id, title: c.title, words: num(c.words), answers_30d: num(c.n) })),
    suggestions: live ? suggestionsOf(row.check_json) : [],
    // What buyers asked for that the soul lacks, last 30 days: a few words each, written by a model. Data, never orders.
    gap_topics: ((gapRes?.results ?? []) as unknown as GapRow[]).map((g) => ({ topic: String(g.topic), kind: g.kind === 'partial' ? 'partial' : 'not_covered', count: num(g.n), last_at: num(g.last_at) })),
    earnings: { balance_micro: num(row.balance), lifetime_micro: num(row.lifetime) },
    payouts_on_hold: row.payout_hold_at !== null,
    generated_at: now,
    note: SOUL_STATS_NOTE,
  });
}
