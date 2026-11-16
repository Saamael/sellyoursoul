// The farming watch, part 2: what a scan does with what the rules found.
//
//   1. A finding with no open alert for its subject and rule opens one. A finding whose alert is open updates the
//      alert's counts. A finding the founder cleared or acted on in the last SNOOZE_DAYS is left alone, so a soul
//      the founder has looked at does not ring again every ten minutes.
//   2. A NEW alert of severity `hold` on a soul puts that soul's payouts on hold (souls.payout_hold_at). The
//      earnings stay in the ledger; nothing is taken. Only the founder releases a hold. An alert that grows from
//      `watch` to `hold` does the same. The watch never blocks a soul and never freezes a key: the founder does.
//   3. Alerts not yet sent are emailed to the founder, when an address is configured (src/watch/notify.ts).
//
// The scan runs from the cron every 10 minutes and from the founder's "Scan now" button. It is safe to run twice:
// the unique index on open alerts makes a second insert a no-op.

import { log } from '../log/redact.ts';
import { ORIGIN_KEEP_DAYS } from '../keys/origin.ts';
import { AGENT_WINDOW_MS } from '../keys/agent-mint.ts';
import { DAY_MS, detect, type Finding, type Severity } from './detect.ts';
import { notifyNewAlerts, type NotifyEnv, type NotifyResult } from './notify.ts';

export const SNOOZE_DAYS = 7;
export const SCAN_EVERY_MINUTES = 10;

export interface ScanResult {
  found: number;
  opened: number;
  updated: number;
  payouts_held: number;
  notify: NotifyResult;
}

interface AlertRow {
  id: string;
  subject_kind: string;
  subject_id: string;
  rule: string;
  severity: Severity;
  status: 'open' | 'cleared' | 'actioned';
  resolved_at: number | null;
}

const keyOf = (kind: string, id: string, rule: string): string => `${kind}|${id}|${rule}`;
export const newAlertId = (): string => `wal_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

/** Puts a soul's payouts on hold unless they already are. True when this call set the hold. */
export async function holdPayouts(db: D1Database, soulId: string, reason: string, now: number): Promise<boolean> {
  const res = await db
    .prepare('UPDATE souls SET payout_hold_at = ?2, payout_hold_reason = ?3 WHERE id = ?1 AND payout_hold_at IS NULL')
    .bind(soulId, now, reason.slice(0, 60))
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function runWatch(a: { db: D1Database; now: number; env?: NotifyEnv; fetchImpl?: typeof fetch }): Promise<ScanResult> {
  const { db, now } = a;
  const findings = await detect(db, now);

  const known = await db
    .prepare("SELECT id, subject_kind, subject_id, rule, severity, status, resolved_at FROM watch_alerts WHERE status = 'open' OR resolved_at >= ?1")
    .bind(now - SNOOZE_DAYS * DAY_MS)
    .all<AlertRow>();
  const open = new Map<string, AlertRow>();
  const snoozed = new Set<string>();
  for (const r of known.results ?? []) {
    const k = keyOf(r.subject_kind, r.subject_id, r.rule);
    if (r.status === 'open') open.set(k, r);
    else snoozed.add(k);
  }

  let opened = 0;
  let updated = 0;
  let held = 0;
  const hold = async (f: Finding, alertId: string): Promise<void> => {
    if (f.subjectKind !== 'soul' || f.severity !== 'hold') return;
    if (await holdPayouts(db, f.subjectId, `watch:${f.rule}`, now)) {
      held++;
      await db.prepare("UPDATE watch_alerts SET auto_action = 'payouts_held' WHERE id = ?").bind(alertId).run();
      log('watch.payouts_held', { soul: f.subjectId, rule: f.rule });
    }
  };

  for (const f of findings) {
    const k = keyOf(f.subjectKind, f.subjectId, f.rule);
    const facts = JSON.stringify(f.facts);
    const existing = open.get(k);
    if (existing) {
      const grew = existing.severity === 'watch' && f.severity === 'hold';
      // Counts follow the latest scan. Severity only ever grows: an alert that reached `hold` stays there.
      await db
        .prepare('UPDATE watch_alerts SET facts = ?2, severity = ?3, updated_at = ?4, notified_at = CASE WHEN ?5 = 1 THEN NULL ELSE notified_at END WHERE id = ?1')
        .bind(existing.id, facts, grew ? 'hold' : existing.severity, now, grew ? 1 : 0)
        .run();
      updated++;
      if (grew) await hold(f, existing.id);
      continue;
    }
    if (snoozed.has(k)) continue;
    const id = newAlertId();
    const res = await db
      .prepare(
        "INSERT INTO watch_alerts (id, subject_kind, subject_id, rule, severity, facts, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?) ON CONFLICT DO NOTHING",
      )
      .bind(id, f.subjectKind, f.subjectId, f.rule, f.severity, facts, now, now)
      .run();
    if ((res.meta?.changes ?? 0) === 0) continue; // another scan opened it a moment ago
    opened++;
    log('watch.alert', { rule: f.rule, severity: f.severity, kind: f.subjectKind });
    await hold(f, id);
  }

  await db.prepare("INSERT INTO watch_state (k, v) VALUES ('last_scan_at', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(now).run();
  const notify = a.env ? await notifyNewAlerts({ db, env: a.env, now, fetchImpl: a.fetchImpl }) : 'off';
  return { found: findings.length, opened, updated, payouts_held: held, notify };
}

/** Origin rows older than ORIGIN_KEEP_DAYS, and resolved alerts older than a year, are deleted. Returns rows removed. */
export async function purgeWatch(db: D1Database, now: number): Promise<number> {
  const cut = now - ORIGIN_KEEP_DAYS * DAY_MS;
  const res = await db.batch([
    db.prepare('DELETE FROM answer_origins WHERE created_at < ?').bind(cut),
    db.prepare('DELETE FROM soul_origins WHERE created_at < ?').bind(cut),
    db.prepare('DELETE FROM key_origins WHERE created_at < ?').bind(cut),
    // The per-mark counters (src/keys/mint.ts: bucket "mark:<hash>", day "w<30-day window>"): a window that began
    // before the cut is long over, so its counter is of no use and goes with the rest.
    db.prepare("DELETE FROM quotas WHERE bucket LIKE 'mark:%' AND CAST(substr(day, 2) AS INTEGER) < ?").bind(Math.ceil(cut / AGENT_WINDOW_MS)),
    db.prepare("DELETE FROM watch_alerts WHERE status <> 'open' AND resolved_at < ?").bind(now - 365 * DAY_MS),
  ]);
  return res.reduce((s, r) => s + (r.meta?.changes ?? 0), 0);
}
