// The founder's overview: every soul with its counts and money, and the site's totals.
//
//   GET /api/admin/overview[?limit=1..200][&before=<created_at ms>][&status=draft|listed|deleting|deleted]
//   Authorization: Bearer <ADMIN_SECRET>
//
// Order, as on every founder route: the per-IP limiter, then the secret (adminOk), then the query string.
// A wrong, missing or short secret, or none configured, answers the same `admin_only`.
//
// Read-only. Two SELECT statements in one D1 batch (one round trip), never a statement per soul.
// Every value bound into SQL is a number or a status from a fixed list; the SQL text is built from constants only.
//
// What never leaves: soul text (versions, sections, summary), questions, contexts, answers, rating notes, keys,
// key hashes, IP hashes and payout addresses (only whether one is set). Counts, the names an owner chose, and
// money as stored: integer micro-USD, and nano-USD for model spend.
//
// Paging: newest first by created_at, then id. `before` takes the `next_before` of the previous page. A page
// never splits souls that share one created_at: it can then hold a few more than `limit`, so none is skipped.

import { errorResponse, json } from '../http/respond.ts';
import { monthOf } from '../answer/spend.ts';
import { DAY_MS } from '../payments/earnings.ts';
import { adminOk } from './earnings.ts';
import { FREE_KEY_MICRO } from './pool.ts';
import { ipKeyOf, nowOf, overLimit, type Req } from './keys.ts';

export const OVERVIEW_DEFAULT_LIMIT = 50;
export const OVERVIEW_MAX_LIMIT = 200;
export const SOUL_STATUSES = ['draft', 'listed', 'deleting', 'deleted'] as const;
export type SoulStatus = (typeof SOUL_STATUSES)[number];

const PARAMS: ReadonlySet<string> = new Set(['limit', 'before', 'status']);

interface Query {
  limit: number;
  before: number | null;
  status: SoulStatus | null;
}

/** The query string, or the name of the first field that is wrong. Anything not listed is refused. */
export function parseOverviewQuery(sp: URLSearchParams): Query | { field: string } {
  const seen = new Set<string>();
  for (const k of sp.keys()) {
    if (!PARAMS.has(k)) return { field: '(query)' };
    if (seen.has(k)) return { field: k };
    seen.add(k);
  }
  let limit = OVERVIEW_DEFAULT_LIMIT;
  const l = sp.get('limit');
  if (l !== null) {
    if (!/^[1-9][0-9]{0,2}$/.test(l) || Number(l) > OVERVIEW_MAX_LIMIT) return { field: 'limit' };
    limit = Number(l);
  }
  let before: number | null = null;
  const b = sp.get('before');
  if (b !== null) {
    if (!/^[1-9][0-9]{0,15}$/.test(b) || !Number.isSafeInteger(Number(b))) return { field: 'before' };
    before = Number(b);
  }
  let status: SoulStatus | null = null;
  const s = sp.get('status');
  if (s !== null) {
    const hit = SOUL_STATUSES.find((x) => x === s);
    if (!hit) return { field: 'status' };
    status = hit;
  }
  return { limit, before, status };
}

// ---------- totals: one statement ----------

/** Outcome of an answer row, by status and funding. `other`: pending, withdrawn, awaiting_settlement, unpaid. */
const OUTCOMES = [
  ['answered_paid', "status = 'answered' AND funding IN ('paid','x402')"],
  ['answered_free', "status = 'answered' AND funding = 'free'"],
  ['not_covered', "status = 'not_covered'"],
  ['needs_context', "status = 'needs_context'"],
  ['refused', "status = 'refused'"],
  ['failed', "status = 'failed'"],
  ['other', "status NOT IN ('answered','not_covered','needs_context','refused','failed')"],
] as const;
type Outcome = (typeof OUTCOMES)[number][0];

/** ?1 = 24 hours ago, ?2 = 7 days ago (both by created_at, the time the question came in). Constants only. */
const OUTCOME_COLS = OUTCOMES.flatMap(([name, cond]) => [
  `SUM(CASE WHEN created_at >= ?1 AND ${cond} THEN 1 ELSE 0 END) AS d1_${name}`,
  `SUM(CASE WHEN ${cond} THEN 1 ELSE 0 END) AS d7_${name}`,
]).join(', ');

// ?3 = this month (UTC), as spend_months keys it.
const TOTALS_SQL = `
SELECT s.*, a.*,
  (SELECT COUNT(*) FROM postings WHERE id >= 'grant:' AND id < 'grant;' AND kind = 'grant') AS grants,
  (SELECT amount FROM balances WHERE id = 'promo') AS promo,
  (SELECT paid_answers FROM stats WHERE id = 1) AS stat_paid_answers,
  (SELECT free_tastes FROM stats WHERE id = 1) AS stat_free_answers,
  (SELECT paid_to_souls_micro FROM stats WHERE id = 1) AS stat_paid_to_souls,
  (SELECT spent_nusd FROM spend_months WHERE month = ?3) AS spent_nusd,
  (SELECT reserved_nusd FROM spend_months WHERE month = ?3) AS reserved_nusd,
  (SELECT cap_nusd FROM spend_months WHERE month = ?3) AS cap_nusd
FROM
  (SELECT COUNT(*) AS souls_all,
     SUM(status = 'draft') AS st_draft, SUM(status = 'listed') AS st_listed,
     SUM(status = 'deleting') AS st_deleting, SUM(status = 'deleted') AS st_deleted,
     SUM(public = 1) AS souls_public, SUM(is_demo = 1) AS souls_demo, SUM(is_test = 1) AS souls_test
   FROM souls) s,
  (SELECT ${OUTCOME_COLS} FROM answers WHERE created_at >= ?2) a`;

// ---------- rows: one statement ----------
// ?1 status or NULL, ?2 before or NULL, ?3 limit - 1 (the offset of the page's last row), ?4 = 30 days ago.
// `f` is every soul the filter keeps (ids and times only), `edge` the created_at of the page's last row, `page` the
// souls at or after the edge (so ties at the edge stay together), `agg` one grouped pass over their answers.
// Only the columns below are read: never souls.summary, soul_chunks, a question, a context or an answer.
const ROWS_SQL = `
WITH f AS (
  SELECT id, created_at FROM souls WHERE (?1 IS NULL OR status = ?1) AND (?2 IS NULL OR created_at < ?2)
),
edge AS (
  SELECT created_at AS c FROM f ORDER BY created_at DESC, id DESC LIMIT 1 OFFSET ?3
),
page AS (
  SELECT s.id, s.slug, s.name, s.domain, s.tags, s.status, s.public, s.is_demo, s.is_test, s.verification,
         s.created_at, s.updated_at, s.live_version, s.price_micro, s.paid_answers_count, s.free_tastes_count,
         s.paying_buyers, s.rating_sum, s.rating_count, s.seller_balance_id, s.look_rev
  FROM souls s JOIN f ON f.id = s.id
  WHERE NOT EXISTS (SELECT 1 FROM edge) OR s.created_at >= (SELECT c FROM edge)
),
agg AS (
  SELECT a.soul_id,
    MAX(CASE WHEN a.status = 'answered' THEN COALESCE(a.settled_at, a.created_at) END) AS last_answer_at,
    SUM(CASE WHEN a.status = 'answered' AND a.funding IN ('paid','x402') AND COALESCE(a.seller_micro, 0) > 0 THEN a.seller_micro ELSE 0 END) AS earned,
    SUM(CASE WHEN a.status = 'not_covered' AND a.created_at >= ?4 THEN 1 ELSE 0 END) AS nc30,
    SUM(CASE WHEN a.status = 'needs_context' AND a.created_at >= ?4 THEN 1 ELSE 0 END) AS nx30,
    SUM(CASE WHEN a.status = 'refused' AND a.created_at >= ?4 THEN 1 ELSE 0 END) AS rf30
  FROM answers a WHERE a.soul_id IN (SELECT id FROM page) GROUP BY a.soul_id
)
SELECT p.id, p.slug, p.name, p.domain, p.tags, p.status, p.public, p.is_demo, p.is_test, p.verification,
  p.created_at, p.updated_at, p.live_version, v.chunk_count, v.bytes, v.quality_score, p.price_micro,
  p.paid_answers_count, p.free_tastes_count, p.paying_buyers, p.rating_sum, p.rating_count,
  b.amount AS balance, g.earned, g.last_answer_at, g.nc30, g.nx30, g.rf30,
  (pm.soul_id IS NOT NULL) AS has_payout, (p.look_rev IS NOT NULL) AS has_look,
  (SELECT COUNT(*) FROM f) AS matched
FROM page p
LEFT JOIN soul_versions v ON v.soul_id = p.id AND v.version = p.live_version
LEFT JOIN balances b ON b.id = p.seller_balance_id
LEFT JOIN payout_methods pm ON pm.soul_id = p.id
LEFT JOIN agg g ON g.soul_id = p.id
ORDER BY p.created_at DESC, p.id DESC`;

/** The number of D1 statements one request runs, sent as one batch. */
export const OVERVIEW_STATEMENTS = 2;

interface RowDb {
  id: string;
  slug: string;
  name: string | null;
  domain: string | null;
  tags: string | null;
  status: SoulStatus;
  public: number;
  is_demo: number;
  is_test: number;
  verification: string;
  created_at: number;
  updated_at: number;
  live_version: number | null;
  chunk_count: number | null;
  bytes: number | null;
  quality_score: number | null;
  price_micro: number;
  paid_answers_count: number;
  free_tastes_count: number;
  paying_buyers: number;
  rating_sum: number;
  rating_count: number;
  balance: number | null;
  earned: number | null;
  last_answer_at: number | null;
  nc30: number | null;
  nx30: number | null;
  rf30: number | null;
  has_payout: number;
  has_look: number;
  matched: number;
}

export interface OverviewSoul {
  soul_id: string;
  slug: string;
  name: string | null;
  domain: string | null;
  tags: string[];
  status: SoulStatus;
  public: boolean;
  is_demo: boolean;
  is_test: boolean;
  verification: string;
  created_at: number;
  updated_at: number;
  live_version: number | null;
  sections: number | null;
  bytes: number | null;
  quality_score: number | null;
  price_micro: number;
  paid_answers: number;
  free_answers: number;
  paying_buyers: number;
  /** souls.rating_sum / rating_count: the mean of each rating buyer's own mean, to one decimal, from the first rating. */
  rating_average: number | null;
  /** Buyers who rated (souls.rating_count). The public pages show a rating only from 3 of them. */
  rating_count: number;
  balance_micro: number;
  lifetime_earned_micro: number;
  last_answer_at: number | null;
  not_covered_30d: number;
  needs_context_30d: number;
  refused_30d: number;
  has_payout_address: boolean;
  has_look: boolean;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** souls.tags is a JSON array of words; anything else reads as no tags. */
function tagsOf(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string').slice(0, 50) : [];
  } catch {
    return [];
  }
}

function soulOf(r: RowDb): OverviewSoul {
  return {
    soul_id: r.id,
    slug: r.slug,
    name: r.name,
    domain: r.domain,
    tags: tagsOf(r.tags),
    status: r.status,
    public: r.public === 1,
    is_demo: r.is_demo === 1,
    is_test: r.is_test === 1,
    verification: r.verification,
    created_at: r.created_at,
    updated_at: r.updated_at,
    live_version: numOrNull(r.live_version),
    sections: numOrNull(r.chunk_count),
    bytes: numOrNull(r.bytes),
    quality_score: numOrNull(r.quality_score),
    price_micro: num(r.price_micro),
    paid_answers: num(r.paid_answers_count),
    free_answers: num(r.free_tastes_count),
    paying_buyers: num(r.paying_buyers),
    rating_average: r.rating_count > 0 ? Math.round((num(r.rating_sum) / r.rating_count) * 10) / 10 : null,
    rating_count: num(r.rating_count),
    balance_micro: num(r.balance),
    lifetime_earned_micro: num(r.earned),
    last_answer_at: numOrNull(r.last_answer_at),
    not_covered_30d: num(r.nc30),
    needs_context_30d: num(r.nx30),
    refused_30d: num(r.rf30),
    has_payout_address: r.has_payout === 1,
    has_look: r.has_look === 1,
  };
}

function outcomes(t: Record<string, unknown>, prefix: 'd1' | 'd7'): Record<Outcome, number> {
  const out = {} as Record<Outcome, number>;
  for (const [name] of OUTCOMES) out[name] = num(t[`${prefix}_${name}`]);
  return out;
}

export async function adminOverview(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  if (!(await adminOk(r))) return errorResponse('admin_only');
  const q = parseOverviewQuery(r.url.searchParams);
  if ('field' in q) return errorResponse('invalid_input', { extra: { field: q.field } });

  const now = nowOf(r);
  const month = monthOf(now);
  const db = r.env.DB;
  const [totalsRes, rowsRes] = await db.batch([
    db.prepare(TOTALS_SQL).bind(now - DAY_MS, now - 7 * DAY_MS, month),
    db.prepare(ROWS_SQL).bind(q.status, q.before, q.limit - 1, now - 30 * DAY_MS),
  ]);
  const t = ((totalsRes?.results ?? [])[0] ?? {}) as Record<string, unknown>;
  const rows = (rowsRes?.results ?? []) as unknown as RowDb[];
  const souls = rows.map(soulOf);
  const matched = rows.length > 0 ? num(rows[0]!.matched) : 0;
  const last = souls[souls.length - 1];
  const souls_all = num(t.souls_all);
  const souls_public = num(t.souls_public);

  return json({
    generated_at: now,
    totals: {
      souls: {
        all: souls_all,
        by_status: { draft: num(t.st_draft), listed: num(t.st_listed), deleting: num(t.st_deleting), deleted: num(t.st_deleted) },
        public: souls_public,
        private: souls_all - souls_public,
        demo: num(t.souls_demo),
        test: num(t.souls_test),
      },
      answers: { last_24h: outcomes(t, 'd1'), last_7d: outcomes(t, 'd7') },
      free_keys: { given_out: num(t.grants), left: Math.max(0, Math.floor(num(t.promo) / FREE_KEY_MICRO)) },
      paid: {
        paid_answers: num(t.stat_paid_answers),
        free_answers: num(t.stat_free_answers),
        paid_to_souls_micro: num(t.stat_paid_to_souls),
      },
      model_spend: { month, spent_nusd: num(t.spent_nusd), reserved_nusd: num(t.reserved_nusd), cap_nusd: numOrNull(t.cap_nusd) },
    },
    souls,
    page: {
      limit: q.limit,
      status: q.status,
      before: q.before,
      next_before: last && matched > souls.length ? last.created_at : null,
    },
  });
}
