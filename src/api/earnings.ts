// Seller earnings and the founder's payout tools (PAYMENTS.md, flow D).
//
// Soul key (ssk_...):
//   GET  /api/soul/earnings                    balance, held, available, what blocks a payout
//   PUT  /api/soul/payout-method { address }   USDC on Base; a new or changed address waits 7 days
//   POST /api/soul/payout-method/stripe        a bank account through Stripe Connect (src/api/payouts-stripe.ts)
// Founder (Authorization: Bearer <ADMIN_SECRET>):
//   GET  /api/admin/payouts/report[?format=csv]                         every soul with a balance
//   POST /api/admin/payouts { soul_id, amount_micro, tx_hash }          record a payout sent from the LLC wallet
//   POST /api/admin/payouts/stripe-run { dry_run?, soul_id? }            the bank payout run (src/api/payouts-stripe.ts)
//   PUT  /api/admin/tax/:soul_id { form, status }                       W-9 / W-8BEN received or rejected (status only)
//   POST /api/admin/topups/:id/resolve { action, amount_micro, ... }    settle a top-up in review, or record a refund

import type { Env } from '../env.ts';
import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody } from '../http/validate.ts';
import type { Db } from '../keys/db.ts';
import { lookupSoulKey } from '../keys/store.ts';
import { commit, postStatements } from '../ledger/post.ts';
import { log } from '../log/redact.ts';
import { isAddress, sameAddress } from '../payments/chains.ts';
import { parsePayments } from '../payments/config.ts';
import { ADDRESS_WAIT_MS, payoutReport, periodOf, reportCsv, soulEarnings } from '../payments/earnings.ts';
import { checkUsdcTransfer } from '../payments/onchain.ts';
import { clawback, creditTopup, getTopup, sourceOf } from '../payments/topups.ts';
import { baseHeaders } from '../http/respond.ts';
import { bearerKey, hasherOf, ipKeyOf, nowOf, overLimit, type Req } from './keys.ts';
import { bankPayoutView } from './payouts-stripe.ts';

const dbOf = (env: Env) => env.DB as unknown as Db;

export async function soulOf(r: Req): Promise<string | Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const key = bearerKey(r.request);
  if (!key) return errorResponse('wrong_key');
  const found = await lookupSoulKey(dbOf(r.env), hasherOf(r.env), key);
  return found.found ? found.soulId : errorResponse('wrong_key');
}

export function cfgOf(env: Env) {
  const p = parsePayments(env).payouts;
  return { holdDays: p.holdDays, minMicro: p.minMicro, enabled: p.enabled };
}

// ---------- GET /api/soul/earnings ----------

export async function getEarnings(r: Req): Promise<Response> {
  const soulId = await soulOf(r);
  if (soulId instanceof Response) return soulId;
  const cfg = cfgOf(r.env);
  const e = await soulEarnings(dbOf(r.env), soulId, nowOf(r), cfg);
  if (!e) return errorResponse('wrong_key');
  // The founder's flags and the Stripe account id are not the seller's to see.
  const { flags: _f, top_buyer_share: _t, stripe_account: _a, stripe_ready: _r, ...mine } = e;
  void _f;
  void _t;
  void _a;
  void _r;
  const bank = await bankPayoutView(r, soulId, e.payout_method);
  // A seller back from Stripe's form sees "ready" at once: the blocker is taken from what Stripe just said.
  const blockers = bank.status === 'ready' ? mine.blockers.filter((b) => b !== 'stripe_not_ready') : mine.blockers;
  return json({
    ...mine,
    blockers,
    bank_payouts: bank,
    hold_days: cfg.holdDays,
    minimum_micro: cfg.minMicro,
    schedule:
      e.payout_method === 'stripe_connect'
        ? 'Monthly, to your bank account through Stripe, from the first business days of each month.'
        : 'Monthly, in USDC on Base, from the first business days of each month.',
  });
}

// ---------- PUT /api/soul/payout-method ----------

const METHOD_BODY = v.object({ address: v.string({ minBytes: 42, maxBytes: 42, pattern: /^0x[0-9a-fA-F]{40}$/ }) });

export async function putPayoutMethod(r: Req): Promise<Response> {
  const soulId = await soulOf(r);
  if (soulId instanceof Response) return soulId;
  const body = await parseBody(r.request, 1024, METHOD_BODY);
  if (!body.ok) return body.response;
  const address = body.value.address;
  const house = r.env.HOUSE_WALLET;
  if (!isAddress(address) || /^0x0{40}$/i.test(address) || (isAddress(house) && sameAddress(house, address))) {
    return errorResponse('invalid_input', { extra: { field: 'address' } });
  }
  const db = dbOf(r.env);
  const now = nowOf(r);
  const prev = await db.prepare('SELECT address, active_from FROM payout_methods WHERE soul_id = ?').bind(soulId).first<{ address: string | null; active_from: number }>();
  // A soul paid through Stripe has no address: saving one switches it back to USDC, with the 7-day wait.
  if (prev && prev.address !== null && sameAddress(prev.address, address)) return json({ address: prev.address, network: 'eip155:8453', active_from: prev.active_from, changed: false });
  const activeFrom = now + ADDRESS_WAIT_MS;
  await db
    .prepare(
      "INSERT INTO payout_methods (soul_id, kind, address, active_from, created_at) VALUES (?, 'usdc_base', ?, ?, ?) ON CONFLICT (soul_id) DO UPDATE SET kind = 'usdc_base', address = excluded.address, active_from = excluded.active_from",
    )
    .bind(soulId, address, activeFrom, now)
    .run();
  log('payout.address_set', { changed: prev !== null });
  return json({
    address,
    network: 'eip155:8453',
    active_from: activeFrom,
    changed: true,
    message: 'Saved. For your safety, payouts go to a new address only after 7 days. Send USDC on Base only to a wallet you control; an exchange deposit address must support Base.',
  });
}

// ---------- founder routes ----------

export async function adminOk(r: Req): Promise<boolean> {
  const secret = r.env.ADMIN_SECRET ?? '';
  const got = /^Bearer[ \t]+(\S+)$/i.exec(r.request.headers.get('authorization') ?? '')?.[1] ?? '';
  if (secret.length < 32 || got.length === 0) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(secret)), crypto.subtle.digest('SHA-256', enc.encode(got))]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

export async function admin(r: Req): Promise<Response | null> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  return (await adminOk(r)) ? null : errorResponse('admin_only');
}

export async function adminPayoutReport(r: Req): Promise<Response> {
  const denied = await admin(r);
  if (denied) return denied;
  const now = nowOf(r);
  const rows = await payoutReport(r.env.DB, now, cfgOf(r.env));
  if (r.url.searchParams.get('format') === 'csv') {
    const h = baseHeaders('text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="payouts-${periodOf(now)}.csv"` });
    return new Response(reportCsv(rows), { status: 200, headers: h });
  }
  const payable = rows.filter((x) => x.payableMicro > 0);
  return json({
    period: periodOf(now),
    generated_at: now,
    souls: rows,
    total_payable_micro: payable.reduce((s, x) => s + x.payableMicro, 0),
    payable_count: payable.length,
    note: 'Run scripts/payouts.ts for the sanctions screen before sending. Record each transfer with POST /api/admin/payouts.',
  });
}

const PAYOUT_BODY = v.object({
  soul_id: v.string({ minBytes: 1, maxBytes: 64, pattern: /^[A-Za-z0-9_-]+$/ }),
  amount_micro: v.integer(1, 100_000_000_000),
  tx_hash: v.string({ minBytes: 66, maxBytes: 66, pattern: /^0x[0-9a-fA-F]{64}$/ }),
});

export async function adminRecordPayout(r: Req): Promise<Response> {
  const denied = await admin(r);
  if (denied) return denied;
  const body = await parseBody(r.request, 2048, PAYOUT_BODY);
  if (!body.ok) return body.response;
  const pay = parsePayments(r.env);
  if (!pay.payouts.enabled) return errorResponse('payouts_not_live');
  if (!pay.x402.on || !pay.topups.rpcUrl) return errorResponse('payments_off', { extra: { reason: pay.x402.on ? 'no_rpc_url' : `x402_${pay.x402.reason}` } });
  const db = dbOf(r.env);
  const now = nowOf(r);
  const { soul_id: soulId, amount_micro: amount } = body.value;
  const txHash = body.value.tx_hash.toLowerCase();

  const e = await soulEarnings(db, soulId, now, cfgOf(r.env));
  if (!e) return errorResponse('invalid_input', { extra: { field: 'soul_id' } });
  if (!e.payout_address || e.address_active_from === null || e.address_active_from > now) return errorResponse('invalid_input', { extra: { field: 'soul_id', reason: 'no_active_address' } });
  // A soul under review is paid nothing until the founder releases the hold on the watch page.
  if (e.blockers.includes('under_review')) return errorResponse('invalid_input', { extra: { field: 'soul_id', reason: 'payouts_on_hold' } });
  if (amount > e.availableMicro) return errorResponse('invalid_input', { extra: { field: 'amount_micro', reason: 'more_than_available', available_micro: e.availableMicro } });

  // The transfer must be on chain: from the house wallet, to the seller's address, at least the amount.
  const c = await checkUsdcTransfer({ rpcUrl: pay.topups.rpcUrl, network: pay.x402.network, txHash, to: e.payout_address, from: pay.x402.payTo, fetchImpl: r.deps.fetchImpl });
  if (!c.ok) return errorResponse('transfer_not_found', { extra: { reason: c.reason } });
  if (c.amountMicro !== amount) return errorResponse('invalid_input', { extra: { field: 'amount_micro', reason: 'does_not_match_transfer', transfer_micro: c.amountMicro } });

  const id = `pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const seller = await db.prepare('SELECT seller_balance_id AS b FROM souls WHERE id = ?').bind(soulId).first<{ b: string }>();
  if (!seller) return errorResponse('invalid_input', { extra: { field: 'soul_id' } });
  let res;
  try {
    res = await commit(
      db,
      postStatements({
        db,
        id: `payout:${txHash}`,
        kind: 'payout',
        entries: [
          { balanceId: seller.b, amount: -amount },
          { balanceId: 'ext:payout', amount },
        ],
        now,
        extra: [
          db
            .prepare("INSERT INTO payouts (id, soul_id, amount_micro, address, network, status, tx_hash, period, created_at) VALUES (?, ?, ?, ?, ?, 'sent', ?, ?, ?)")
            .bind(id, soulId, amount, e.payout_address, pay.x402.network.caip2, txHash, periodOf(now), now),
        ],
      }),
    );
  } catch {
    return errorResponse('topup_closed', { message: 'That transaction is already recorded as a payout. Nothing was changed.' });
  }
  if (!res.ok) return res.reason === 'already_posted' ? errorResponse('topup_closed', { message: 'That transaction is already recorded as a payout. Nothing was changed.' }) : errorResponse('invalid_input', { extra: { reason: res.reason } });
  log('payout.recorded', { network: pay.x402.network.caip2 });
  return json({ payout_id: id, soul_id: soulId, amount_micro: amount, tx_hash: txHash, period: periodOf(now) }, 201);
}

const TAX_BODY = v.object({ form: v.oneOf('w9', 'w8ben', 'w8bene'), status: v.oneOf('received', 'rejected') });

export async function adminSetTax(r: Req): Promise<Response> {
  const denied = await admin(r);
  if (denied) return denied;
  const body = await parseBody(r.request, 512, TAX_BODY);
  if (!body.ok) return body.response;
  const db = dbOf(r.env);
  const soulId = r.params.soul_id ?? '';
  const exists = await db.prepare('SELECT id FROM souls WHERE id = ?').bind(soulId).first<{ id: string }>();
  if (!exists) return errorResponse('invalid_input', { extra: { field: 'soul_id' } });
  await db
    .prepare('INSERT INTO tax_profiles (soul_id, form, status, received_at) VALUES (?, ?, ?, ?) ON CONFLICT (soul_id) DO UPDATE SET form = excluded.form, status = excluded.status, received_at = excluded.received_at')
    .bind(soulId, body.value.form, body.value.status, nowOf(r))
    .run();
  return json({ soul_id: soulId, form: body.value.form, status: body.value.status });
}

const RESOLVE_BODY = v.object({
  action: v.oneOf('credit', 'refund'),
  amount_micro: v.integer(1, 1_000_000_000),
  /** A refund sent back onchain, on Stripe or on PayPal; any unique reference of it. */
  reference: v.optional(v.string({ minBytes: 4, maxBytes: 80, pattern: /^[A-Za-z0-9_:-]+$/ })),
});

export async function adminResolveTopup(r: Req): Promise<Response> {
  const denied = await admin(r);
  if (denied) return denied;
  const body = await parseBody(r.request, 1024, RESOLVE_BODY);
  if (!body.ok) return body.response;
  const db = dbOf(r.env);
  const t = await getTopup(db, r.params.id ?? '');
  if (!t) return errorResponse('topup_not_found');
  const now = nowOf(r);
  const source = sourceOf(t.method);
  if (body.value.action === 'credit') {
    if (t.status !== 'review') return errorResponse('topup_closed');
    const c = await creditTopup(db, t, { paidMicro: body.value.amount_micro, source, now, note: `resolved_${t.note ?? 'review'}`.slice(0, 40) });
    if (!c.ok) return errorResponse(c.reason === 'closed' ? 'topup_closed' : 'server_error');
    log('topup.resolved', { action: 'credit' });
  } else {
    if (!body.value.reference) return errorResponse('invalid_input', { extra: { field: 'reference' } });
    if (t.credited_micro === 0) {
      // Money sent back for a transfer that was never credited (a review case): only the record changes.
      await db.prepare("UPDATE credit_topups SET status = 'refunded', refunded_micro = ? WHERE id = ? AND credited_micro = 0").bind(body.value.amount_micro, t.id).run();
      const after = await getTopup(db, t.id);
      return json({ topup_id: t.id, status: after?.status, credited_micro: 0, refunded_micro: after?.refunded_micro });
    }
    const c = await clawback(db, t, { refundMicro: body.value.amount_micro, eventId: `admin:${body.value.reference}`, now, source });
    if (!c.ok) return errorResponse('topup_closed', { extra: { reason: c.reason } });
    log('topup.resolved', { action: 'refund' });
  }
  const after = await getTopup(db, t.id);
  return json({ topup_id: t.id, status: after?.status, credited_micro: after?.credited_micro, refunded_micro: after?.refunded_micro });
}
