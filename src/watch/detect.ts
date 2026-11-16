// The farming watch, part 1: the rules. Read-only. Each rule is one SQL statement over answers and the origin
// tables, and returns findings: a subject (a soul, a place, or the site), a rule name, a severity and the counts
// that made it fire. Nothing here writes, holds or blocks: src/watch/scan.ts decides what to do with a finding.
//
// What farming looks like, and the rule that sees it:
//   the owner asks their own soul                         owner_network        (same network as the upload)
//   one buyer makes most of a soul's paid answers         one_buyer_majority
//   many new keys that ask this one soul and nothing else fresh_key_swarm
//   many keys asking one soul from one or two networks    few_networks
//   a sudden flood of questions at one soul               burst
//   one network that keeps taking free keys               many_keys_one_place
//   the day's free keys ran out                           candle_ceiling
//
// Severity `hold` means money is involved (paid answers): the scan puts the soul's payouts on hold until the
// founder has looked. Severity `watch` only raises an alert.
//
// Facts hold counts and ids only: never a question, an answer, a network address or a key.

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export const RULES = ['owner_network', 'one_buyer_majority', 'fresh_key_swarm', 'few_networks', 'burst', 'many_keys_one_place', 'candle_ceiling'] as const;
export type Rule = (typeof RULES)[number];
export type Severity = 'watch' | 'hold';
export type SubjectKind = 'soul' | 'place' | 'site';

/** The thresholds, in one place. Change one here and its test. */
export const LIMITS = {
  /** owner_network, 7 days: paid answers from the owner's network that put payouts on hold. */
  ownerPaidHold: 3,
  /** owner_network, 7 days: answers of any funding from the owner's network that raise an alert. */
  ownerAnyWatch: 10,
  /** one_buyer_majority, 7 days: at least this many paid answers, and one key made more than half of them. */
  majorityMinPaid: 20,
  /** fresh_key_swarm, 24 hours: at least this many keys asked the soul, and this share of them are new single-soul keys. */
  swarmMinKeys: 8,
  swarmFreshShare: 0.75,
  /** fresh_key_swarm and few_networks: paid answers inside the pattern that put payouts on hold. */
  patternPaidHold: 5,
  /** few_networks, 24 hours: at least this many keys from at most this many networks. */
  fewNetMinKeys: 6,
  fewNetMaxNets: 2,
  /** burst: questions at one soul in one hour, or in 24 hours. */
  burstHour: 40,
  burstDay: 300,
  /** many_keys_one_place, 30 days: free keys taken from one network. */
  placeKeys: 6,
} as const;

export interface Finding {
  subjectKind: SubjectKind;
  subjectId: string;
  rule: Rule;
  severity: Severity;
  facts: Record<string, unknown>;
}

const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const PAID = "funding IN ('paid','x402')";

type Row = Record<string, unknown>;

async function rows(db: D1Database, sql: string, ...binds: unknown[]): Promise<Row[]> {
  const res = await db.prepare(sql).bind(...binds).all<Row>();
  return res.results ?? [];
}

// ---------- the rules ----------

/** Answers that came from the network the soul was uploaded from, by the question's network or the key's. */
const OWNER_NETWORK_SQL = `
SELECT a.soul_id AS soul_id,
  SUM(CASE WHEN a.${PAID} THEN 1 ELSE 0 END) AS paid,
  COUNT(*) AS total,
  COUNT(DISTINCT a.api_key_id) AS keys
FROM answers a
JOIN soul_origins so ON so.soul_id = a.soul_id
LEFT JOIN answer_origins ao ON ao.answer_id = a.id
LEFT JOIN key_origins ko ON ko.key_id = a.api_key_id
WHERE a.created_at >= ?1 AND a.status = 'answered' AND (ao.net = so.net OR ko.net = so.net)
GROUP BY a.soul_id
HAVING SUM(CASE WHEN a.${PAID} THEN 1 ELSE 0 END) >= ?2 OR COUNT(*) >= ?3`;

const MAJORITY_SQL = `
SELECT soul_id, MAX(c) AS top, SUM(c) AS total, COUNT(*) AS buyers FROM (
  SELECT soul_id, api_key_id, COUNT(*) AS c FROM answers
  WHERE created_at >= ?1 AND status = 'answered' AND ${PAID}
  GROUP BY soul_id, api_key_id)
GROUP BY soul_id
HAVING SUM(c) >= ?2 AND MAX(c) * 2 > SUM(c)`;

/** A key is "fresh" here when it was made at most a day before its first question to this soul and has never asked another soul. */
const SWARM_SQL = `
WITH recent AS (
  SELECT a.soul_id AS soul_id, a.api_key_id AS key_id, MIN(a.created_at) AS first_ask,
    SUM(CASE WHEN a.status = 'answered' AND a.${PAID} THEN 1 ELSE 0 END) AS paid
  FROM answers a WHERE a.created_at >= ?1 AND a.api_key_id IS NOT NULL
  GROUP BY a.soul_id, a.api_key_id
),
marked AS (
  SELECT r.soul_id, r.paid,
    CASE WHEN k.created_at >= r.first_ask - ${DAY_MS}
          AND NOT EXISTS (SELECT 1 FROM answers o WHERE o.api_key_id = r.key_id AND o.soul_id <> r.soul_id)
         THEN 1 ELSE 0 END AS fresh
  FROM recent r JOIN api_keys k ON k.id = r.key_id
)
SELECT soul_id, COUNT(*) AS keys, SUM(fresh) AS fresh, SUM(CASE WHEN fresh = 1 THEN paid ELSE 0 END) AS fresh_paid
FROM marked GROUP BY soul_id HAVING COUNT(*) >= ?2`;

const FEW_NETWORKS_SQL = `
SELECT ao.soul_id AS soul_id, COUNT(DISTINCT ao.key_id) AS keys, COUNT(DISTINCT ao.net) AS nets, COUNT(*) AS asks,
  SUM(CASE WHEN a.status = 'answered' AND a.${PAID} THEN 1 ELSE 0 END) AS paid
FROM answer_origins ao JOIN answers a ON a.id = ao.answer_id
WHERE ao.created_at >= ?1
GROUP BY ao.soul_id
HAVING COUNT(DISTINCT ao.key_id) >= ?2 AND COUNT(DISTINCT ao.net) <= ?3`;

const BURST_SQL = `
SELECT soul_id, SUM(CASE WHEN created_at >= ?2 THEN 1 ELSE 0 END) AS hour, COUNT(*) AS day
FROM answers WHERE created_at >= ?1
GROUP BY soul_id
HAVING SUM(CASE WHEN created_at >= ?2 THEN 1 ELSE 0 END) >= ?3 OR COUNT(*) >= ?4`;

const PLACE_SQL = `
SELECT net, COUNT(*) AS keys, SUM(door = 'browser') AS browser, SUM(door = 'agent') AS agent
FROM key_origins WHERE created_at >= ?1
GROUP BY net HAVING COUNT(*) >= ?2`;

const CEILING_SQL = `
SELECT bucket, count, max FROM quotas WHERE day = ?1 AND bucket IN ('browserday', 'agentday') AND count >= max`;

/** The keys behind a soul's recent answers, busiest first: ids, counts and age only. */
const TOP_KEYS_SQL = `
SELECT a.api_key_id AS key_id, COUNT(*) AS asks,
  SUM(CASE WHEN a.status = 'answered' AND a.${PAID} THEN 1 ELSE 0 END) AS paid,
  SUM(CASE WHEN a.status = 'answered' AND a.funding = 'free' THEN 1 ELSE 0 END) AS free,
  k.created_at AS key_created_at, k.frozen_at AS frozen_at
FROM answers a LEFT JOIN api_keys k ON k.id = a.api_key_id
WHERE a.soul_id = ?1 AND a.created_at >= ?2 AND a.api_key_id IS NOT NULL
GROUP BY a.api_key_id ORDER BY COUNT(*) DESC, a.api_key_id LIMIT 8`;

const PLACE_KEYS_SQL = `
SELECT o.key_id AS key_id, o.door AS door, o.created_at AS key_created_at, k.frozen_at AS frozen_at,
  (SELECT COUNT(*) FROM answers a WHERE a.api_key_id = o.key_id) AS asks
FROM key_origins o LEFT JOIN api_keys k ON k.id = o.key_id
WHERE o.net = ?1 AND o.created_at >= ?2 ORDER BY o.created_at DESC LIMIT 12`;

export interface KeyFact {
  key_id: string;
  asks: number;
  paid?: number;
  free?: number;
  door?: string;
  key_created_at: number | null;
  frozen: boolean;
}

function keyFact(r: Row): KeyFact {
  return {
    key_id: String(r.key_id ?? ''),
    asks: n(r.asks),
    ...(r.paid !== undefined ? { paid: n(r.paid) } : {}),
    ...(r.free !== undefined ? { free: n(r.free) } : {}),
    ...(typeof r.door === 'string' ? { door: r.door } : {}),
    key_created_at: typeof r.key_created_at === 'number' ? r.key_created_at : null,
    frozen: typeof r.frozen_at === 'number',
  };
}

/** Runs every rule once and returns what fired. `now` is the scan's clock in ms. */
export async function detect(db: D1Database, now: number): Promise<Finding[]> {
  const d1 = now - DAY_MS;
  const d7 = now - 7 * DAY_MS;
  const d30 = now - 30 * DAY_MS;
  const day = new Date(now).toISOString().slice(0, 10);
  const L = LIMITS;

  const [owner, majority, swarm, fewNets, burst, places, ceilings] = await Promise.all([
    rows(db, OWNER_NETWORK_SQL, d7, L.ownerPaidHold, L.ownerAnyWatch),
    rows(db, MAJORITY_SQL, d7, L.majorityMinPaid),
    rows(db, SWARM_SQL, d1, L.swarmMinKeys),
    rows(db, FEW_NETWORKS_SQL, d1, L.fewNetMinKeys, L.fewNetMaxNets),
    rows(db, BURST_SQL, d1, now - HOUR_MS, L.burstHour, L.burstDay),
    rows(db, PLACE_SQL, d30, L.placeKeys),
    rows(db, CEILING_SQL, day),
  ]);

  const out: Finding[] = [];
  const soul = (r: Row, rule: Rule, severity: Severity, facts: Record<string, unknown>): void => {
    out.push({ subjectKind: 'soul', subjectId: String(r.soul_id), rule, severity, facts });
  };

  for (const r of owner) {
    soul(r, 'owner_network', n(r.paid) >= L.ownerPaidHold ? 'hold' : 'watch', { days: 7, paid_answers: n(r.paid), answers: n(r.total), keys: n(r.keys) });
  }
  for (const r of majority) {
    soul(r, 'one_buyer_majority', 'hold', { days: 7, paid_answers: n(r.total), top_buyer_answers: n(r.top), buyers: n(r.buyers) });
  }
  for (const r of swarm) {
    const keys = n(r.keys);
    const fresh = n(r.fresh);
    if (keys === 0 || fresh / keys < L.swarmFreshShare) continue;
    soul(r, 'fresh_key_swarm', n(r.fresh_paid) >= L.patternPaidHold ? 'hold' : 'watch', { hours: 24, keys, new_single_soul_keys: fresh, paid_answers_from_them: n(r.fresh_paid) });
  }
  for (const r of fewNets) {
    soul(r, 'few_networks', n(r.paid) >= L.patternPaidHold ? 'hold' : 'watch', { hours: 24, keys: n(r.keys), networks: n(r.nets), questions: n(r.asks), paid_answers: n(r.paid) });
  }
  for (const r of burst) {
    soul(r, 'burst', 'watch', { questions_last_hour: n(r.hour), questions_last_24h: n(r.day) });
  }

  // The keys behind each flagged soul, so the founder can freeze one from the alert. One read per flagged soul.
  const soulIds = [...new Set(out.map((f) => f.subjectId))];
  const keysBySoul = new Map<string, KeyFact[]>();
  for (const id of soulIds.slice(0, 40)) keysBySoul.set(id, (await rows(db, TOP_KEYS_SQL, id, d7)).map(keyFact));
  for (const f of out) f.facts.top_keys = keysBySoul.get(f.subjectId) ?? [];

  for (const r of places) {
    const net = String(r.net ?? '');
    out.push({
      subjectKind: 'place',
      // A short piece of the scrambled value: enough to tell two places apart, not the stored value itself.
      subjectId: `net:${net.slice(0, 16)}`,
      rule: 'many_keys_one_place',
      severity: 'watch',
      facts: { days: 30, free_keys: n(r.keys), from_browser: n(r.browser), from_agent: n(r.agent), top_keys: (await rows(db, PLACE_KEYS_SQL, net, d30)).map(keyFact) },
    });
  }
  for (const r of ceilings) {
    const door = r.bucket === 'agentday' ? 'agent' : 'browser';
    out.push({ subjectKind: 'site', subjectId: `candles:${door}`, rule: 'candle_ceiling', severity: 'watch', facts: { day, door, given: n(r.count), ceiling: n(r.max) } });
  }
  return out;
}
