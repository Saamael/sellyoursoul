// The farming watch, part 3: telling the founder. One email per scan that opened something. Two ways to send it;
// each is off until its three settings exist (set with `wrangler secret put`). Loops is used when both are set.
//
//   Loops (a transactional email made in the Loops dashboard, with the data variables `title`, `alerts`, `link`):
//     LOOPS_API_KEY            a Loops API key
//     LOOPS_ALERT_TEMPLATE_ID  the transactional email's id
//     ALERT_EMAIL_TO           where alerts go
//   Resend (plain text, no template):
//     RESEND_API_KEY           a Resend key that may send
//     ALERT_EMAIL_TO           where alerts go
//     ALERT_EMAIL_FROM         a sender on a domain verified in Resend, e.g. "Sell Your Soul watch <watch@example.com>"
//
// With neither complete nothing is sent and alerts wait on the founder's page. The email holds what the page
// holds: a soul's public name and slug, the rule, counts. No key, no address, no question, no answer.
// A failed send is tried again on the next scan; an alert is marked as sent only after the sender accepted it.
// Loops limits each data variable to 500 characters, so its `alerts` text names the first few and counts the rest.

import { log } from '../log/redact.ts';
import { DAY_MS, type Rule } from './detect.ts';

export interface NotifyEnv {
  LOOPS_API_KEY?: string;
  LOOPS_ALERT_TEMPLATE_ID?: string;
  RESEND_API_KEY?: string;
  ALERT_EMAIL_TO?: string;
  ALERT_EMAIL_FROM?: string;
  SITE_URL?: string;
}

export type NotifyChannel = 'loops' | 'resend';
/** Loops allows 500 characters per data variable. */
export const LOOPS_VARIABLE_MAX = 500;
const LOOPS_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export type NotifyResult = 'off' | 'none' | 'sent' | 'failed';

const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const FROM_RE = /^(?:[^<>\r\n]{0,80}<[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}>|[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24})$/;

/** Which sender is fully set up, Loops first, or null when neither is. */
export function notifyChannel(env: NotifyEnv): NotifyChannel | null {
  if (!EMAIL_RE.test((env.ALERT_EMAIL_TO ?? '').trim())) return null;
  if (env.LOOPS_API_KEY && env.LOOPS_API_KEY.length >= 8 && LOOPS_ID_RE.test((env.LOOPS_ALERT_TEMPLATE_ID ?? '').trim())) return 'loops';
  if (env.RESEND_API_KEY && env.RESEND_API_KEY.length >= 8 && FROM_RE.test((env.ALERT_EMAIL_FROM ?? '').trim())) return 'resend';
  return null;
}

export function notifyConfigured(env: NotifyEnv): boolean {
  return notifyChannel(env) !== null;
}

/** The alert lines as one text of at most LOOPS_VARIABLE_MAX characters: whole lines only, then a count of the rest. */
export function loopsAlertsText(lines: string[]): string {
  const kept: string[] = [];
  let used = 0;
  for (const line of lines) {
    const rest = lines.length - kept.length - 1;
    const tail = rest > 0 ? ` And ${rest} more on the founder page.` : '';
    const one = line.replace(/^- /, '');
    if (used + one.length + 1 + tail.length > LOOPS_VARIABLE_MAX) break;
    kept.push(one);
    used += one.length + 1;
  }
  const left = lines.length - kept.length;
  if (kept.length === 0) return `${lines.length} new ${lines.length === 1 ? 'alert' : 'alerts'}. Open the founder page to read ${lines.length === 1 ? 'it' : 'them'}.`;
  return (kept.join(' ') + (left > 0 ? ` And ${left} more on the founder page.` : '')).slice(0, LOOPS_VARIABLE_MAX);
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
  const channel = notifyChannel(a.env);
  if (!channel) return 'off';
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

  const to = (a.env.ALERT_EMAIL_TO ?? '').trim();
  let ok = false;
  try {
    const send = a.fetchImpl ?? fetch;
    let r: Response;
    if (channel === 'loops') {
      r = await send('https://app.loops.so/api/v1/transactional', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${a.env.LOOPS_API_KEY}`,
          'Content-Type': 'application/json',
          // The same alerts are never mailed twice: a retry after a lost reply gets 409, which counts as sent.
          'Idempotency-Key': `watch-${pending[0]!.id}-${pending.length}`.slice(0, 100),
        },
        body: JSON.stringify({
          email: to,
          transactionalId: (a.env.LOOPS_ALERT_TEMPLATE_ID ?? '').trim(),
          addToAudience: false,
          dataVariables: { title: subject.slice(0, LOOPS_VARIABLE_MAX), alerts: loopsAlertsText(lines), link: `${site}/admin`.slice(0, LOOPS_VARIABLE_MAX) },
        }),
      });
      ok = (r.status >= 200 && r.status <= 299) || r.status === 409;
    } else {
      r = await send('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${a.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: (a.env.ALERT_EMAIL_FROM ?? '').trim(), to: [to], subject, text }),
      });
      ok = r.status >= 200 && r.status <= 299;
    }
    if (!ok) log('watch.notify_failed', { status: r.status, via: channel });
  } catch (e) {
    log('watch.notify_failed', { class: e instanceof Error ? e.name : 'unknown', via: channel });
  }
  if (!ok) return 'failed';
  await a.db.batch(pending.map((p) => a.db.prepare('UPDATE watch_alerts SET notified_at = ?2 WHERE id = ?1').bind(p.id, a.now)));
  return 'sent';
}
