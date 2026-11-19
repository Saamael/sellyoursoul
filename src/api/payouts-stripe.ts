// Bank payouts through Stripe Connect (PAYMENTS.md, flow D). For sellers in the US.
//
// Soul key (ssk_...):
//   POST /api/soul/payout-method/stripe            choose bank payouts; returns a one-time link to Stripe's own form
// Founder (Authorization: Bearer <ADMIN_SECRET>):
//   POST /api/admin/payouts/stripe-run { dry_run?, soul_id? }   the monthly run: list what would go out, or send it
//
// The seller's identity, bank details and tax number are typed on Stripe's page and stay at Stripe. This server keeps
// the connected account's id and whether Stripe says it can be paid. Money moves only in the founder's run, one
// transfer and one ledger posting per soul per month:
//   payout:stripe:<soul>:<period>   seller:<soul> -(transfer + fee),  ext:payout +transfer,  house +fee
// The fee is Stripe's price for the payout, taken from the seller (the founder's choice, 18 Nov 2026).

import { parseConfig } from '../config.ts';
import type { Env } from '../env.ts';
import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody } from '../http/validate.ts';
import type { Db } from '../keys/db.ts';
import { commit, postStatements } from '../ledger/post.ts';
import { log } from '../log/redact.ts';
import { parsePayments, stripePayoutSplit, type StripePayoutsConfig } from '../payments/config.ts';
import { ADDRESS_WAIT_MS, payoutReport, periodOf, soulEarnings, type SoulEarnings } from '../payments/earnings.ts';
import { StripeConnect, StripeError, type AccountView } from '../payments/stripe.ts';
import { admin, cfgOf, soulOf } from './earnings.ts';
import { nowOf, type Req } from './keys.ts';

const dbOf = (env: Env) => env.DB as unknown as Db;
type On = Extract<StripePayoutsConfig, { on: true }>;

const connectOf = (r: Req, c: On) => new StripeConnect({ secretKey: c.secretKey, fetchImpl: r.deps.fetchImpl });

interface AccountRow {
  account_id: string;
  livemode: number;
  ready: number;
  details_submitted: number;
  checked_at: number | null;
}

const accountRow = (db: Db, soulId: string) =>
  db.prepare('SELECT account_id, livemode, ready, details_submitted, checked_at FROM stripe_accounts WHERE soul_id = ?').bind(soulId).first<AccountRow>();

async function saveAccount(db: Db, soulId: string, a: AccountView, now: number): Promise<void> {
  await db
    .prepare('UPDATE stripe_accounts SET ready = ?, details_submitted = ?, checked_at = ? WHERE soul_id = ? AND account_id = ?')
    .bind(a.ready ? 1 : 0, a.detailsSubmitted ? 1 : 0, now, soulId, a.id)
    .run();
}

/** What the seller's page shows about bank payouts: whether they can be chosen, what they cost, and where this soul stands. */
export interface BankPayoutView {
  open: boolean;
  country: 'US';
  fee_fixed_micro: number;
  fee_bps: number;
  /** 'none': not chosen. 'pending': Stripe still needs something from the seller. 'ready': Stripe can pay them. */
  status: 'none' | 'pending' | 'ready';
}

/**
 * For GET /api/soul/earnings. When this soul uses bank payouts and Stripe has not said "ready" yet, ask Stripe (at
 * most once a minute), so a seller coming back from the form sees the truth without a webhook.
 */
export async function bankPayoutView(r: Req, soulId: string, method: string | null): Promise<BankPayoutView> {
  const c = parsePayments(r.env).payouts.stripe;
  const base = { open: c.on, country: 'US' as const, fee_fixed_micro: c.on ? c.feeFixedMicro : 0, fee_bps: c.on ? c.feeBps : 0 };
  if (method !== 'stripe_connect') return { ...base, status: 'none' };
  const db = dbOf(r.env);
  const row = await accountRow(db, soulId);
  if (!row) return { ...base, status: 'none' };
  const now = nowOf(r);
  if (c.on && row.ready !== 1 && (row.checked_at === null || now - row.checked_at > 60_000) && (row.livemode === 1) === c.live) {
    try {
      const a = await connectOf(r, c).retrieveAccount(row.account_id);
      if (a) {
        await saveAccount(db, soulId, a, now);
        return { ...base, status: a.ready ? 'ready' : 'pending' };
      }
    } catch (e) {
      log('payout.stripe_account_check_failed', { error: e instanceof Error ? e.name : 'unknown' });
    }
  }
  return { ...base, status: row.ready === 1 ? 'ready' : 'pending' };
}

// ---------- POST /api/soul/payout-method/stripe ----------

export async function postStripePayoutMethod(r: Req): Promise<Response> {
  const soulId = await soulOf(r);
  if (soulId instanceof Response) return soulId;
  const c = parsePayments(r.env).payouts.stripe;
  if (!c.on) return errorResponse('payments_off', { message: 'Bank payouts are not open yet. Nothing was changed.', extra: { reason: `bank_payouts_${c.reason}` } });
  const db = dbOf(r.env);
  const now = nowOf(r);
  const stripe = connectOf(r, c);
  const site = parseConfig(r.env).siteUrl || r.url.origin;

  let onboardingUrl: string;
  let account: AccountView | null = null;
  let newAccount = false;
  try {
    let row = await accountRow(db, soulId);
    newAccount = false;
    // An account made with a test key is never used with a live key, or the other way round.
    if (row && (row.livemode === 1) !== c.live) {
      await db.prepare('DELETE FROM stripe_accounts WHERE soul_id = ?').bind(soulId).run();
      row = null;
    }
    if (!row) {
      newAccount = true;
      account = await stripe.createAccount({ soulId, country: c.country });
      await db
        .prepare('INSERT INTO stripe_accounts (soul_id, account_id, livemode, country, ready, details_submitted, checked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (soul_id) DO NOTHING')
        .bind(soulId, account.id, c.live ? 1 : 0, c.country, account.ready ? 1 : 0, account.detailsSubmitted ? 1 : 0, now, now)
        .run();
      row = await accountRow(db, soulId);
    }
    if (!row) return errorResponse('server_error');
    onboardingUrl = await stripe.createAccountLink({ accountId: row.account_id, returnUrl: `${site}/key?stripe=return`, refreshUrl: `${site}/key?stripe=refresh` });
  } catch (e) {
    log('payout.stripe_onboarding_failed', { error: e instanceof Error ? e.name : 'unknown', code: e instanceof StripeError ? e.code : null });
    return errorResponse('topup_failed', { message: 'We couldn’t reach Stripe to set up bank payouts. Nothing was changed. Try again in a moment.' });
  }

  // Choosing a new way to be paid waits 7 days, as a new USDC address does: a stolen soul key can't redirect money quickly.
  const prev = await db.prepare('SELECT kind, active_from FROM payout_methods WHERE soul_id = ?').bind(soulId).first<{ kind: string; active_from: number }>();
  let activeFrom = prev?.active_from ?? 0;
  // A new Stripe account is a new place for the money too, so it waits the same 7 days (security audit 2026-11-19).
  const changed = !prev || prev.kind !== 'stripe_connect' || newAccount;
  if (changed) {
    activeFrom = now + ADDRESS_WAIT_MS;
    await db
      .prepare("INSERT INTO payout_methods (soul_id, kind, address, active_from, created_at) VALUES (?, 'stripe_connect', NULL, ?, ?) ON CONFLICT (soul_id) DO UPDATE SET kind = 'stripe_connect', address = NULL, active_from = excluded.active_from")
      .bind(soulId, activeFrom, now)
      .run();
    log('payout.method_set', { kind: 'stripe_connect', changed: prev !== null });
  }
  return json({
    payout_method: 'stripe_connect',
    onboarding_url: onboardingUrl,
    active_from: activeFrom,
    changed,
    fee_fixed_micro: c.feeFixedMicro,
    fee_bps: c.feeBps,
    message: 'Finish on Stripe’s page: it asks who you are and where to pay you. We never see those details. For your safety, payouts by a new method start after 7 days.',
  });
}

// ---------- POST /api/admin/payouts/stripe-run ----------

const RUN_BODY = v.object({
  dry_run: v.optional(v.boolean()),
  soul_id: v.optional(v.string({ minBytes: 1, maxBytes: 64, pattern: /^[A-Za-z0-9_-]+$/ })),
});

type RunStatus = 'would_send' | 'sent' | 'already_paid_this_month' | 'fee_leaves_nothing' | 'stripe_not_ready' | 'stripe_error' | 'ledger_error' | 'not_attempted';

interface RunLine {
  soul_id: string;
  status: RunStatus;
  taken_micro: number;
  fee_micro: number;
  transfer_micro: number;
  transfer_id?: string;
  reason?: string;
}

/** The most souls one call pays. The Worker has a limit on outside calls per request; run it again for the rest. */
const RUN_BATCH = 20;

/**
 * The founder's monthly run for bank payouts. With `dry_run` (the default) it only lists what would go out. Without
 * it, for each soul that is payable and paid by Stripe: ask Stripe that the account is still ready, make the transfer
 * (or find the one already made for this soul and month), then post it to the ledger. Safe to run again: a soul paid
 * this month is skipped, and a transfer that was made but not booked is found by its group and booked, not repeated.
 * A transfer Stripe plainly refused (a 4xx, for example a short balance) is remembered in payment_events, so the
 * next run asks Stripe afresh instead of being handed the old refusal for the same Idempotency-Key.
 */
export async function adminStripePayoutRun(r: Req): Promise<Response> {
  const denied = await admin(r);
  if (denied) return denied;
  const body = await parseBody(r.request, 1024, RUN_BODY);
  if (!body.ok) return body.response;
  const pay = parsePayments(r.env);
  if (!pay.payouts.enabled) return errorResponse('payouts_not_live');
  const c = pay.payouts.stripe;
  if (!c.on) return errorResponse('payments_off', { extra: { reason: `bank_payouts_${c.reason}` } });
  const dryRun = body.value.dry_run !== false;
  const db = dbOf(r.env);
  const now = nowOf(r);
  const period = periodOf(now);
  const cfg = cfgOf(r.env);

  let rows: SoulEarnings[];
  if (body.value.soul_id) {
    const one = await soulEarnings(db, body.value.soul_id, now, cfg);
    if (!one) return errorResponse('invalid_input', { extra: { field: 'soul_id' } });
    rows = [one];
  } else rows = await payoutReport(r.env.DB, now, cfg);
  const stripe = connectOf(r, c);
  // A seller who finished Stripe's form but never came back to their page is still "not ready" in our records.
  // Ask Stripe about those before deciding who is due, so nobody is skipped for a stale flag.
  const stale = rows.filter((e) => e.payout_method === 'stripe_connect' && e.stripe_account !== null && e.blockers.length === 1 && e.blockers[0] === 'stripe_not_ready').slice(0, RUN_BATCH);
  for (const e of stale) {
    try {
      const a = await stripe.retrieveAccount(e.stripe_account as string);
      if (!a) continue;
      await saveAccount(db, e.soul_id, a, now);
      const fresh = a.ready ? await soulEarnings(db, e.soul_id, now, cfg) : null;
      if (fresh) rows[rows.indexOf(e)] = fresh;
    } catch (err) {
      log('payout.stripe_account_check_failed', { error: err instanceof Error ? err.name : 'unknown' });
    }
  }
  const due = rows.filter((e) => e.payout_method === 'stripe_connect' && e.payableMicro > 0 && e.stripe_account !== null);

  const lines: RunLine[] = [];
  let stopped: string | null = null;
  let attempted = 0;

  for (const e of due) {
    const split = stripePayoutSplit(e.payableMicro, c);
    const line: RunLine = { soul_id: e.soul_id, status: 'would_send', taken_micro: split.takenMicro, fee_micro: split.feeMicro, transfer_micro: split.transferCents * 10_000 };
    lines.push(line);
    if (split.transferCents <= 0) {
      Object.assign(line, { status: 'fee_leaves_nothing', taken_micro: 0, transfer_micro: 0 });
      continue;
    }
    const paid = await db.prepare("SELECT tx_hash FROM payouts WHERE soul_id = ? AND period = ? AND method = 'stripe_connect'").bind(e.soul_id, period).first<{ tx_hash: string }>();
    if (paid) {
      Object.assign(line, { status: 'already_paid_this_month', transfer_id: paid.tx_hash });
      continue;
    }
    if (dryRun) continue;
    if (stopped !== null || attempted >= RUN_BATCH) {
      Object.assign(line, { status: 'not_attempted', reason: stopped ?? 'batch_full_run_again' });
      continue;
    }
    attempted++;
    const accountId = e.stripe_account as string;
    const group = `payout_${e.soul_id}_${period}`;
    try {
      const account = await stripe.retrieveAccount(accountId);
      if (account) await saveAccount(db, e.soul_id, account, now);
      if (!account || !account.ready) {
        line.status = 'stripe_not_ready';
        continue;
      }
      // A transfer for this soul and month that was made before (and not booked) is used, never made again.
      const made = (await stripe.transfersOf(group)).find((t) => t.destination === accountId && !t.reversed);
      let transfer = made ?? null;
      if (!transfer) {
        const refused = await db.prepare("SELECT COUNT(*) AS n FROM payment_events WHERE provider = 'stripe_payout' AND ref_id = ?").bind(group).first<{ n: number }>();
        const attempt = refused?.n ?? 0;
        try {
          transfer = await stripe.createTransfer({ accountId, cents: split.transferCents, group, soulId: e.soul_id, period, attempt });
        } catch (err) {
          // A plain refusal made nothing, so the next try may use a new key. A timeout or a 5xx may have made the
          // transfer: the key stays, and the next run also looks for it by its group.
          if (err instanceof StripeError && err.status >= 400 && err.status < 500 && err.status !== 409 && err.status !== 429) {
            await db
              .prepare("INSERT OR IGNORE INTO payment_events (provider, event_id, type, ref_id, received_at) VALUES ('stripe_payout', ?, ?, ?, ?)")
              .bind(`${group}:${attempt}`, `refused:${err.code ?? err.status}`.slice(0, 64), group, now)
              .run();
          }
          throw err;
        }
      }
      if (transfer.currency !== 'usd' || transfer.livemode !== c.live || transfer.destination !== accountId) throw new StripeError('create transfer', 502, 'unexpected_transfer');
      const transferMicro = transfer.amountCents * 10_000;
      const takenMicro = transferMicro + split.feeMicro;
      const seller = await db.prepare('SELECT seller_balance_id AS b FROM souls WHERE id = ?').bind(e.soul_id).first<{ b: string }>();
      if (!seller) throw new Error('no seller balance');
      const res = await commit(
        db,
        postStatements({
          db,
          id: `payout:stripe:${e.soul_id}:${period}`,
          kind: 'payout',
          entries: [
            { balanceId: seller.b, amount: -takenMicro },
            { balanceId: 'ext:payout', amount: transferMicro },
            ...(split.feeMicro > 0 ? [{ balanceId: 'house', amount: split.feeMicro }] : []),
          ],
          now,
          extra: [
            db
              .prepare("INSERT INTO payouts (id, soul_id, amount_micro, address, network, status, tx_hash, period, created_at, method, fee_micro) VALUES (?, ?, ?, ?, 'stripe', 'sent', ?, ?, ?, 'stripe_connect', ?)")
              .bind(`pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`, e.soul_id, takenMicro, accountId, transfer.id, period, now, split.feeMicro),
          ],
        }),
      );
      if (!res.ok && res.reason !== 'already_posted') {
        // The money left Stripe but is not booked. Running again finds the transfer by its group and books it.
        Object.assign(line, { status: 'ledger_error', transfer_id: transfer.id, reason: res.reason });
        stopped = 'ledger_error';
        log('payout.stripe_not_booked', { reason: res.reason });
        continue;
      }
      Object.assign(line, { status: 'sent', transfer_id: transfer.id, taken_micro: takenMicro, transfer_micro: transferMicro });
      log('payout.sent', { method: 'stripe_connect' });
    } catch (err) {
      const code = err instanceof StripeError ? (err.code ?? `http_${err.status}`) : 'error';
      Object.assign(line, { status: 'stripe_error', reason: code });
      log('payout.stripe_failed', { code });
      // Not enough in our Stripe balance: the next ones would fail the same way, so stop here.
      if (code === 'balance_insufficient') stopped = 'balance_insufficient';
    }
  }

  const sum = (s: RunStatus, k: 'transfer_micro' | 'fee_micro') => lines.filter((l) => l.status === s).reduce((a, l) => a + l[k], 0);
  const count = (s: RunStatus) => lines.filter((l) => l.status === s).length;
  return json({
    period,
    dry_run: dryRun,
    lines,
    would_send: { count: count('would_send'), transfer_micro: sum('would_send', 'transfer_micro'), fee_micro: sum('would_send', 'fee_micro') },
    sent: { count: count('sent'), transfer_micro: sum('sent', 'transfer_micro'), fee_micro: sum('sent', 'fee_micro') },
    stopped,
    note: dryRun
      ? 'Nothing was sent. Check the list and that the Stripe balance covers would_send.transfer_micro, then call again with {"dry_run": false}.'
      : 'Sent transfers are booked. Lines with stripe_error, ledger_error or not_attempted are safe to run again.',
  });
}
