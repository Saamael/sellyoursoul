// The founder's watch page: alerts the farming watch raised, what is on hold, and the switches to act.
//
//   GET  /api/admin/watch            open alerts, the latest resolved ones, souls on hold or blocked, frozen keys,
//                                    today's free-key counts (given and refused, by reason), where soul pictures stand,
//                                    and the topics of what souls could not answer in the last 30 days
//   POST /api/admin/watch/scan       run the watch now
//   POST /api/admin/watch/act        { action, alert_id?, soul_id?, key_id? }
//        clear_alert      alert_id            looked at it, nothing wrong (the same alert stays quiet for 7 days)
//        close_alert      alert_id            dealt with it: closes the alert as acted on (quiet for 7 days too)
//        hold_payouts     soul_id             earnings stay in the ledger, nothing is paid out
//        release_payouts  soul_id
//        block_soul       soul_id             the soul answers nothing and is not listed
//        unblock_soul     soul_id
//        freeze_key       key_id              the key runs nothing (reason `fraud`)
//        unfreeze_key     key_id              only a freeze made here; a payment dispute freeze is not touched
//   An action sent with `alert_id` also closes that alert as acted on.
//
// Order, as on every founder route: the per-IP limiter, then the secret, then the body. Every action is written
// to payment_events (provider `admin`) with its type and the id it touched. Every action can be undone by its
// opposite. Nothing here moves money or deletes anything.
//
// What never leaves: questions, answers, keys, key hashes, network hashes in full, payout addresses.

import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody } from '../http/validate.ts';
import { utcDay } from '../keys/quota.ts';
import { log } from '../log/redact.ts';
import { freezeKey } from '../payments/topups.ts';
import { RULES, type Rule } from '../watch/detect.ts';
import { notifyChannel, RULE_TEXT } from '../watch/notify.ts';
import { holdPayouts, runWatch, SCAN_EVERY_MINUTES, SNOOZE_DAYS } from '../watch/scan.ts';
import { looksPerDay } from '../souls/look-jobs.ts';
import { adminOk } from './earnings.ts';
import { agentKeysPerDay, browserKeysPerDay, dbOf, ipKeyOf, nowOf, overLimit, type Req } from './keys.ts';

async function denied(r: Req): Promise<Response | null> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  return (await adminOk(r)) ? null : errorResponse('admin_only');
}

const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const numOrNull = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

function factsOf(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string') return {};
  try {
    const o: unknown = JSON.parse(raw);
    return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// ---------- GET /api/admin/watch ----------

const ALERTS_SQL = `
SELECT w.id, w.subject_kind, w.subject_id, w.rule, w.severity, w.facts, w.status, w.auto_action,
  w.created_at, w.updated_at, w.resolved_at, w.notified_at,
  s.name, s.slug, s.status AS soul_status, s.payout_hold_at, s.blocked_at, s.is_demo, s.is_test,
  (SELECT amount FROM balances WHERE id = s.seller_balance_id) AS balance
FROM watch_alerts w LEFT JOIN souls s ON w.subject_kind = 'soul' AND s.id = w.subject_id`;

const HELD_SQL = `
SELECT s.id, s.name, s.slug, s.status, s.payout_hold_at, s.payout_hold_reason, s.blocked_at,
  (SELECT amount FROM balances WHERE id = s.seller_balance_id) AS balance
FROM souls s WHERE s.payout_hold_at IS NOT NULL OR s.blocked_at IS NOT NULL
ORDER BY COALESCE(s.blocked_at, s.payout_hold_at) DESC LIMIT 100`;

const FROZEN_SQL = `
SELECT k.id, k.frozen_at, k.frozen_reason, k.created_at,
  (SELECT COUNT(*) FROM answers a WHERE a.api_key_id = k.id) AS asks
FROM api_keys k WHERE k.frozen_at IS NOT NULL ORDER BY k.frozen_at DESC LIMIT 100`;

const CANDLE_BUCKETS = ['browserday', 'agentday', 'refused:hosting', 'refused:mark', 'refused:day', 'refused:network', 'lookday'] as const;

// ?1 = 30 days ago. What souls could not answer: a few words each (src/answer/gaps.ts), the same topic counted once.
const GAP_TOPICS_SQL = `
SELECT g.soul_id, s.name, s.slug, g.kind, MIN(g.topic) AS topic, COUNT(*) AS n, MAX(g.created_at) AS last_at
FROM soul_gaps g LEFT JOIN souls s ON s.id = g.soul_id
WHERE g.created_at >= ?1
GROUP BY g.soul_id, g.kind, lower(g.topic)
ORDER BY MAX(g.created_at) DESC, MIN(g.id) DESC
LIMIT 60`;

function alertOf(r: Record<string, unknown>): Record<string, unknown> {
  const rule = RULES.find((x) => x === r.rule) as Rule | undefined;
  return {
    id: r.id,
    subject_kind: r.subject_kind,
    subject_id: r.subject_id,
    rule: r.rule,
    rule_text: rule ? RULE_TEXT[rule] : String(r.rule),
    severity: r.severity,
    status: r.status,
    auto_action: r.auto_action ?? null,
    facts: factsOf(r.facts),
    created_at: num(r.created_at),
    updated_at: num(r.updated_at),
    resolved_at: numOrNull(r.resolved_at),
    emailed_at: numOrNull(r.notified_at),
    soul:
      r.subject_kind === 'soul'
        ? {
            soul_id: r.subject_id,
            name: typeof r.name === 'string' ? r.name : null,
            slug: typeof r.slug === 'string' ? r.slug : null,
            status: typeof r.soul_status === 'string' ? r.soul_status : null,
            payouts_on_hold: typeof r.payout_hold_at === 'number',
            blocked: typeof r.blocked_at === 'number',
            demo_or_test: r.is_demo === 1 || r.is_test === 1,
            balance_micro: num(r.balance),
          }
        : null,
  };
}

export async function adminWatch(r: Req): Promise<Response> {
  const no = await denied(r);
  if (no) return no;
  const db = r.env.DB;
  const now = nowOf(r);
  const day = utcDay(new Date(now));
  const [openRes, doneRes, heldRes, frozenRes, quotaRes, stateRes, lookRes, gapRes] = await db.batch([
    db.prepare(`${ALERTS_SQL} WHERE w.status = 'open' ORDER BY w.severity = 'hold' DESC, w.updated_at DESC LIMIT 100`),
    db.prepare(`${ALERTS_SQL} WHERE w.status <> 'open' ORDER BY w.resolved_at DESC LIMIT 20`),
    db.prepare(HELD_SQL),
    db.prepare(FROZEN_SQL),
    db.prepare(`SELECT bucket, count, max FROM quotas WHERE day = ?1 AND bucket IN (${CANDLE_BUCKETS.map(() => '?').join(', ')})`).bind(day, ...CANDLE_BUCKETS),
    db.prepare("SELECT v FROM watch_state WHERE k = 'last_scan_at'"),
    db.prepare('SELECT state, COUNT(*) AS n FROM soul_look_jobs GROUP BY state'),
    db.prepare(GAP_TOPICS_SQL).bind(now - 30 * 86_400_000),
  ]);
  const looks = new Map<string, number>();
  for (const row of (lookRes?.results ?? []) as Record<string, unknown>[]) looks.set(String(row.state), num(row.n));
  const q = new Map<string, { count: number; max: number }>();
  for (const row of (quotaRes?.results ?? []) as Record<string, unknown>[]) q.set(String(row.bucket), { count: num(row.count), max: num(row.max) });
  // The ceiling is the setting as it stands now; the row's own `max` is what applied at the day's last key.
  const given = (b: string, ceiling: number) => ({ given: q.get(b)?.count ?? 0, ceiling });
  const last = ((stateRes?.results ?? [])[0] as Record<string, unknown> | undefined)?.v;

  return json({
    generated_at: now,
    last_scan_at: numOrNull(last),
    scan_every_minutes: SCAN_EVERY_MINUTES,
    quiet_days_after_clear: SNOOZE_DAYS,
    email: { configured: notifyChannel(r.env) !== null, via: notifyChannel(r.env) },
    alerts: ((openRes?.results ?? []) as Record<string, unknown>[]).map(alertOf),
    resolved: ((doneRes?.results ?? []) as Record<string, unknown>[]).map(alertOf),
    souls_on_hold: ((heldRes?.results ?? []) as Record<string, unknown>[]).map((s) => ({
      soul_id: s.id,
      name: typeof s.name === 'string' ? s.name : null,
      slug: s.slug,
      status: s.status,
      payouts_on_hold: typeof s.payout_hold_at === 'number',
      payout_hold_at: numOrNull(s.payout_hold_at),
      payout_hold_reason: typeof s.payout_hold_reason === 'string' ? s.payout_hold_reason : null,
      blocked: typeof s.blocked_at === 'number',
      blocked_at: numOrNull(s.blocked_at),
      balance_micro: num(s.balance),
    })),
    frozen_keys: ((frozenRes?.results ?? []) as Record<string, unknown>[]).map((k) => ({
      key_id: k.id,
      frozen_at: numOrNull(k.frozen_at),
      reason: typeof k.frozen_reason === 'string' ? k.frozen_reason : null,
      key_created_at: numOrNull(k.created_at),
      asks: num(k.asks),
    })),
    // Soul pictures (src/souls/look-jobs.ts): off until LEONARDO_API_KEY is set.
    pictures: {
      on: Boolean(r.env.LEONARDO_API_KEY) && looksPerDay(r.env) > 0,
      started_today: q.get('lookday')?.count ?? 0,
      ceiling: looksPerDay(r.env),
      waiting: looks.get('queued') ?? 0,
      in_progress: (looks.get('generating') ?? 0) + (looks.get('cutting') ?? 0),
      made: looks.get('done') ?? 0,
      failed: looks.get('failed') ?? 0,
    },
    // What souls could not answer, last 30 days: a few words each, written by a model. Data, never orders.
    gap_topics: ((gapRes?.results ?? []) as Record<string, unknown>[]).map((g) => ({
      soul_id: g.soul_id,
      name: typeof g.name === 'string' ? g.name : null,
      slug: typeof g.slug === 'string' ? g.slug : null,
      topic: String(g.topic),
      kind: g.kind === 'partial' ? 'partial' : 'not_covered',
      count: num(g.n),
      last_at: num(g.last_at),
    })),
    free_keys_today: {
      day,
      browser: given('browserday', browserKeysPerDay(r.env)),
      agent: given('agentday', agentKeysPerDay(r.env)),
      refused: {
        vpn_or_server_network: q.get('refused:hosting')?.count ?? 0,
        same_device: q.get('refused:mark')?.count ?? 0,
        same_network: q.get('refused:network')?.count ?? 0,
        daily_ceiling: q.get('refused:day')?.count ?? 0,
      },
    },
  });
}

// ---------- POST /api/admin/watch/scan ----------

export async function adminWatchScan(r: Req): Promise<Response> {
  const no = await denied(r);
  if (no) return no;
  const res = await runWatch({ db: r.env.DB, now: nowOf(r), env: r.env, fetchImpl: r.deps.fetchImpl });
  return json(res);
}

// ---------- POST /api/admin/watch/act ----------

const ACTIONS = ['clear_alert', 'close_alert', 'hold_payouts', 'release_payouts', 'block_soul', 'unblock_soul', 'freeze_key', 'unfreeze_key'] as const;
type Action = (typeof ACTIONS)[number];
const ID = { minBytes: 1, maxBytes: 64, pattern: /^[A-Za-z0-9_-]+$/ };
const ACT_BODY = v.object({
  action: v.oneOf(...ACTIONS),
  alert_id: v.optional(v.string(ID)),
  soul_id: v.optional(v.string(ID)),
  key_id: v.optional(v.string(ID)),
});

const changed = (res: { meta?: { changes?: number } }): boolean => (res.meta?.changes ?? 0) > 0;

export async function adminWatchAct(r: Req): Promise<Response> {
  const no = await denied(r);
  if (no) return no;
  const body = await parseBody(r.request, 1024, ACT_BODY);
  if (!body.ok) return body.response;
  const { action, alert_id: alertId, soul_id: soulId, key_id: keyId } = body.value;
  const db = r.env.DB;
  const now = nowOf(r);
  const missing = (field: string) => errorResponse('invalid_input', { extra: { field } });

  let did = false;
  let ref: string;
  const act: Action = action;
  switch (act) {
    case 'clear_alert':
    case 'close_alert': {
      if (!alertId) return missing('alert_id');
      ref = alertId;
      did = changed(
        await db
          .prepare("UPDATE watch_alerts SET status = ?3, resolved_at = ?2, updated_at = ?2 WHERE id = ?1 AND status = 'open'")
          .bind(alertId, now, act === 'clear_alert' ? 'cleared' : 'actioned')
          .run(),
      );
      if (!did) return missing('alert_id');
      break;
    }
    case 'hold_payouts':
    case 'release_payouts':
    case 'block_soul':
    case 'unblock_soul': {
      if (!soulId) return missing('soul_id');
      ref = soulId;
      const soul = await db.prepare('SELECT id FROM souls WHERE id = ?').bind(soulId).first<{ id: string }>();
      if (!soul) return missing('soul_id');
      if (act === 'hold_payouts') did = await holdPayouts(db, soulId, 'founder', now);
      else if (act === 'release_payouts') did = changed(await db.prepare('UPDATE souls SET payout_hold_at = NULL, payout_hold_reason = NULL WHERE id = ? AND payout_hold_at IS NOT NULL').bind(soulId).run());
      else if (act === 'block_soul') did = changed(await db.prepare('UPDATE souls SET blocked_at = ?2 WHERE id = ?1 AND blocked_at IS NULL').bind(soulId, now).run());
      else did = changed(await db.prepare('UPDATE souls SET blocked_at = NULL WHERE id = ? AND blocked_at IS NOT NULL').bind(soulId).run());
      break;
    }
    case 'freeze_key':
    case 'unfreeze_key': {
      if (!keyId) return missing('key_id');
      ref = keyId;
      const key = await db.prepare('SELECT frozen_at, frozen_reason FROM api_keys WHERE id = ?').bind(keyId).first<{ frozen_at: number | null; frozen_reason: string | null }>();
      if (!key) return missing('key_id');
      if (act === 'freeze_key') {
        did = key.frozen_at === null;
        if (did) await freezeKey(dbOf(r.env), keyId, 'fraud', now);
      } else {
        // A freeze from a payment dispute or a spent refund is the payment flow's to lift, never this page's.
        if (key.frozen_at !== null && key.frozen_reason !== 'fraud') return errorResponse('invalid_input', { extra: { field: 'key_id', reason: 'frozen_by_a_payment_dispute' } });
        did = changed(await db.prepare("UPDATE api_keys SET frozen_at = NULL, frozen_reason = NULL WHERE id = ? AND frozen_reason = 'fraud'").bind(keyId).run());
      }
      break;
    }
  }

  // An action taken from an alert closes it as acted on. Clearing or closing already closed it.
  if (alertId && act !== 'clear_alert' && act !== 'close_alert') {
    await db.prepare("UPDATE watch_alerts SET status = 'actioned', resolved_at = ?2, updated_at = ?2 WHERE id = ?1 AND status = 'open'").bind(alertId, now).run();
  }
  await db
    .prepare("INSERT INTO payment_events (provider, event_id, type, ref_id, received_at) VALUES ('admin', ?, ?, ?, ?)")
    .bind(`watch:${crypto.randomUUID()}`, `watch.${act}`, ref, now)
    .run();
  log('watch.act', { action: act, changed: did });
  return json({ action: act, ref_id: ref, changed: did });
}
