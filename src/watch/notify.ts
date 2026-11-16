// The farming watch, part 3: telling the founder. One plain-text email per scan that opened something, sent
// through Resend's HTTP API. It is off until three settings exist (set with `wrangler secret put`):
//
//   RESEND_API_KEY     a Resend key that may send
//   ALERT_EMAIL_TO     where alerts go
//   ALERT_EMAIL_FROM   a sender on a domain verified in Resend, e.g. "Sell Your Soul watch <watch@example.com>"
//
// With any of them missing nothing is sent and alerts wait on the founder's page. The email holds what the page
// holds: a soul's public name and slug, the rule, counts. No key, no address, no question, no answer.
// A failed send is tried again on the next scan; an alert is marked as sent only after a 2xx.

import { log } from '../log/redact.ts';
import { DAY_MS, type Rule } from './detect.ts';

export interface NotifyEnv {
  RESEND_API_KEY?: string;
  ALERT_EMAIL_TO?: string;
  ALERT_EMAIL_FROM?: string;
  SITE_URL?: string;
}

export type NotifyResult = 'off' | 'none' | 'sent' | 'failed';

const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const FROM_RE = /^(?:[^<>\r\n]{0,80}<[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}>|[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24})$/;

export function notifyConfigured(env: NotifyEnv): boolean {
  return Boolean(env.RESEND_API_KEY && env.RESEND_API_KEY.length >= 8 && EMAIL_RE.test((env.ALERT_EMAIL_TO ?? '').trim()) && FROM_RE.test((env.ALERT_EMAIL_FROM ?? '').trim()));
}

/** What each rule means, in the words the founder's page and the email both use. */
export const RULE_TEXT: Record<Rule, string> = {
  owner_network: 'Questions to this soul came from the same network it was uploaded from.',
  one_buyer_majority: 'One buyer made more than half of this soul’s paid answers.',
  fresh_key_swarm: 'Many new keys asked this soul and no other soul.',
  few_networks: 'Many keys asked this soul from only one or two networks.',
  burst: 'A sudden flood of questions at this soul.',
  many_keys_one_place: 'One network keeps taking free keys.',
  candle_ceiling: 'The day’s free keys were all given out.',
};

interface Pending {
  id: string;
  subject_kind: string;
  subject_id: string;
  rule: string;
  severity: string;
  auto_action: string | null;
  name: string | null;
  slug: string | null;
}

export async function notifyNewAlerts(a: { db: D1Database; env: NotifyEnv; now: number; fetchImpl?: typeof fetch }): Promise<NotifyResult> {
  if (!notifyConfigured(a.env)) return 'off';
  // Only alerts opened in the last day: switching the email on must not send a pile of old ones.
  const res = await a.db
    .prepare(
      `SELECT w.id, w.subject_kind, w.subject_id, w.rule, w.severity, w.auto_action, s.name, s.slug
       FROM watch_alerts w LEFT JOIN souls s ON w.subject_kind = 'soul' AND s.id = w.subject_id
       WHERE w.status = 'open' AND w.notified_at IS NULL AND w.created_at >= ?1 ORDER BY w.severity = 'hold' DESC, w.created_at LIMIT 30`,
    )
    .bind(a.now - DAY_MS)
    .all<Pending>();
  const pending = res.results ?? [];
  if (pending.length === 0) return 'none';

  const site = (a.env.SITE_URL ?? '').replace(/\/+$/, '');
  const lines = pending.map((p) => {
    const who = p.subject_kind === 'soul' ? `Soul "${p.name ?? 'No name'}" (${p.slug ?? p.subject_id})` : p.subject_kind === 'place' ? 'A network' : 'The site';
    const what = RULE_TEXT[p.rule as Rule] ?? p.rule;
    const done = p.auto_action === 'payouts_held' ? ' Its payouts are on hold until you look.' : '';
    return `- ${who}: ${what}${done}`;
  });
  const holds = pending.filter((p) => p.auto_action === 'payouts_held').length;
  const subject = `Sell Your Soul watch: ${pending.length} new ${pending.length === 1 ? 'alert' : 'alerts'}${holds > 0 ? `, ${holds} with payouts on hold` : ''}`;
  const text = [
    `The watch opened ${pending.length} ${pending.length === 1 ? 'alert' : 'alerts'}.`,
    '',
    ...lines,
    '',
    `Open the founder page to look and decide: ${site}/admin`,
    'Nothing was blocked. A hold only pauses payouts; you release it or keep it.',
  ].join('\n');

  let ok = false;
  try {
    const r = await (a.fetchImpl ?? fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${a.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: (a.env.ALERT_EMAIL_FROM ?? '').trim(), to: [(a.env.ALERT_EMAIL_TO ?? '').trim()], subject, text }),
    });
    ok = r.status >= 200 && r.status <= 299;
    if (!ok) log('watch.notify_failed', { status: r.status });
  } catch (e) {
    log('watch.notify_failed', { class: e instanceof Error ? e.name : 'unknown' });
  }
  if (!ok) return 'failed';
  await a.db.batch(pending.map((p) => a.db.prepare('UPDATE watch_alerts SET notified_at = ?2 WHERE id = ?1').bind(p.id, a.now)));
  return 'sent';
}
