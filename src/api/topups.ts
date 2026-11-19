// Top-up routes (PAYMENTS.md, flows B and C). All need the buyer's API key, except the two webhooks.
//
//   POST /api/topups                 { method, amount_cents }      open a top-up; returns how to pay it
//   GET  /api/topups/:id             where the top-up stands (re-checks a pending onchain settlement)
//   POST /api/topups/:id/pay         usdc_signed: PAYMENT-SIGNATURE header (or { payment }) with the signed authorization
//   POST /api/topups/:id/claim       usdc_transfer: { tx_hash } of the transfer that was sent
//   POST /api/topups/:id/confirm     stripe: the buyer is back from Stripe's Checkout page
//   POST /api/webhooks/stripe        Stripe events: session completed or expired, refund, dispute opened and closed
//   POST /api/topups/:id/capture     paypal: after the buyer approved on PayPal (PayPal is not offered)
//   POST /api/webhooks/paypal        PayPal events: capture completed, refunded, reversed, dispute opened

import { parseConfig } from '../config.ts';
import type { Env } from '../env.ts';
import { errorBody } from '../http/errors.ts';
import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody, readJsonBody, readRawBody } from '../http/validate.ts';
import type { Db } from '../keys/db.ts';
import { log } from '../log/redact.ts';
import { networkByCaip2, usd, usdcString, type UsdcNetwork } from '../payments/chains.ts';
import { CARD_PACKS_CENTS, methodStatus, parsePayments, type PaymentsConfig, type TopupMethod } from '../payments/config.ts';
import { checkUsdcTransfer } from '../payments/onchain.ts';
import { PayPal, captureFromOrder, captureIdOfRefund, microFromValue } from '../payments/paypal.ts';
import { Stripe, centsOf, sessionView, verifySignature, type SessionView } from '../payments/stripe.ts';
import {
  clawback,
  createTopup,
  creditTopup,
  firstSeen,
  freezeKey,
  getTopup,
  LATE_GRACE_MS,
  sendToReview,
  unfreezeAfterDispute,
  type TopupRow,
} from '../payments/topups.ts';
import {
  checkPayload,
  decodeHeader,
  encodeHeader,
  H_REQUIRED,
  H_RESPONSE,
  H_SIGNATURE,
  HttpFacilitator,
  paymentRequired,
  payerHandle,
  requirementsFor,
  settlementResponse,
  type Facilitator,
} from '../payments/x402.ts';
import { authApiKey, overLimit, nowOf, type Req } from './keys.ts';

const dbOf = (env: Env) => env.DB as unknown as Db;

const CREATE_BODY = v.object({
  method: v.oneOf<TopupMethod>('usdc_signed', 'usdc_transfer', 'stripe', 'paypal'),
  amount_cents: v.integer(100, 100_000),
});

const CLAIM_BODY = v.object({ tx_hash: v.string({ minBytes: 66, maxBytes: 66, pattern: /^0x[0-9a-fA-F]{64}$/ }) });

/** The public view of a top-up, with what the buyer needs to pay it. No other key's data, no provider ids. */
export function topupView(t: TopupRow, cfg: PaymentsConfig, siteUrl: string): Record<string, unknown> {
  const base: Record<string, unknown> = {
    topup_id: t.id,
    method: t.method,
    status: t.status,
    amount_micro: t.amount_micro,
    amount_display: usd(t.amount_micro),
    credited_micro: t.credited_micro,
    refunded_micro: t.refunded_micro,
    created_at: t.created_at,
    expires_at: t.expires_at,
    ...(t.tx_hash ? { tx_hash: t.tx_hash } : {}),
  };
  if (t.status !== 'open') return base;
  const network = t.network ? networkByCaip2(t.network) : null;
  if (t.method === 'usdc_transfer' && network && cfg.x402.on && t.expect_micro !== null) {
    base.send = {
      network: network.caip2,
      network_label: network.label,
      chain_id: network.chainId,
      asset: network.usdc,
      to: cfg.x402.payTo,
      amount_usdc: usdcString(t.expect_micro),
      amount_base_units: String(t.expect_micro),
      note: `Send exactly ${usdcString(t.expect_micro)} USDC on ${network.label} to this address, then claim it with the transaction hash. Another amount or another network is not credited automatically.`,
    };
  }
  if (t.method === 'usdc_signed' && network && cfg.x402.on) {
    base.payment_required = paymentRequired('sign this authorization', resourceOf(siteUrl, t.id), [requirementsFor(network, cfg.x402.payTo, t.amount_micro)]);
  }
  return base;
}

const resourceOf = (siteUrl: string, id: string) => ({ url: `${siteUrl}/api/topups/${id}/pay`, description: 'Sell Your Soul answer credit', mimeType: 'application/json' });

async function ownTopup(r: Req, keyId: string): Promise<TopupRow | Response> {
  const t = await getTopup(dbOf(r.env), r.params.id ?? '');
  if (!t || t.api_key_id !== keyId) return errorResponse('topup_not_found');
  return t;
}

function facilitatorOf(r: Req, cfg: PaymentsConfig): Facilitator | null {
  if (!cfg.x402.on) return null;
  return r.deps.facilitator ?? new HttpFacilitator({ url: cfg.x402.facilitatorUrl, cdp: cfg.x402.cdp, fetchImpl: r.deps.fetchImpl });
}

function paypalOf(r: Req, cfg: PaymentsConfig): PayPal | null {
  return cfg.paypal.on ? new PayPal({ env: cfg.paypal.env, clientId: cfg.paypal.clientId, clientSecret: cfg.paypal.clientSecret, fetchImpl: r.deps.fetchImpl }) : null;
}

async function authed(r: Req): Promise<{ keyId: string } | Response> {
  const auth = await authApiKey(r);
  if (!auth.ok) return auth.response;
  if (await overLimit(r.env.RL_KEY, auth.keyId)) return errorResponse('rate_limited');
  return { keyId: auth.keyId };
}

// ---------- POST /api/topups ----------

export async function postTopup(r: Req): Promise<Response> {
  const a = await authed(r);
  if (a instanceof Response) return a;
  const body = await parseBody(r.request, 2048, CREATE_BODY);
  if (!body.ok) return body.response;
  const cfg = parsePayments(r.env);
  const method = body.value.method;
  const status = methodStatus(cfg, method);
  if (!status.ok) return errorResponse('payments_off', { extra: { reason: status.reason } });
  const amountMicro = body.value.amount_cents * 10_000;
  if (amountMicro < cfg.topups.minMicro || amountMicro > cfg.topups.maxMicro) {
    return errorResponse('invalid_input', { extra: { field: 'amount_cents', min_cents: cfg.topups.minMicro / 10_000, max_cents: cfg.topups.maxMicro / 10_000 } });
  }
  // A card buys one of the fixed packs, nothing in between.
  if (method === 'stripe' && !CARD_PACKS_CENTS.includes(body.value.amount_cents)) {
    return errorResponse('invalid_input', { extra: { field: 'amount_cents', packs_cents: [...CARD_PACKS_CENTS] } });
  }
  const db = dbOf(r.env);
  const now = nowOf(r);
  const siteUrl = parseConfig(r.env).siteUrl;
  const network = method === 'paypal' || method === 'stripe' || !cfg.x402.on ? null : cfg.x402.network;
  const t = await createTopup(db, { keyId: a.keyId, method, amountMicro, network, now });

  if (method === 'stripe') return startStripeCheckout(r, t, cfg, siteUrl);

  if (method === 'paypal') {
    const pp = paypalOf(r, cfg)!;
    try {
      const order = await pp.createOrder({
        topupId: t.id,
        amountMicro,
        returnUrl: `${siteUrl}/topup?topup=${t.id}&paypal=return`,
        cancelUrl: `${siteUrl}/topup?topup=${t.id}&paypal=cancel`,
      });
      await db.prepare('UPDATE credit_topups SET provider_ref = ? WHERE id = ?').bind(order.orderId, t.id).run();
      return json({ ...topupView(t, cfg, siteUrl), approve_url: order.approveUrl }, 201);
    } catch (e) {
      log('topup.paypal_create_failed', { error: e instanceof Error ? e.name : 'unknown' });
      await db.prepare("UPDATE credit_topups SET status = 'failed', note = 'create_failed' WHERE id = ?").bind(t.id).run();
      return errorResponse('topup_failed');
    }
  }
  return json(topupView(t, cfg, siteUrl), 201);
}

// ---------- GET /api/topups/:id ----------

export async function getTopupRoute(r: Req): Promise<Response> {
  const a = await authed(r);
  if (a instanceof Response) return a;
  let t = await ownTopup(r, a.keyId);
  if (t instanceof Response) return t;
  const cfg = parsePayments(r.env);
  // A signed top-up whose settlement came back pending is credited once the chain shows it.
  if (t.method === 'usdc_signed' && t.status === 'open' && t.tx_hash) {
    await confirmPendingSigned(r, cfg, t);
    t = (await getTopup(dbOf(r.env), t.id)) ?? t;
  }
  return json(topupView(t, cfg, parseConfig(r.env).siteUrl));
}

async function confirmPendingSigned(r: Req, cfg: PaymentsConfig, t: TopupRow): Promise<void> {
  const network = t.network ? networkByCaip2(t.network) : null;
  if (!network || !cfg.x402.on || !cfg.topups.rpcUrl || !t.tx_hash) return;
  const c = await checkUsdcTransfer({ rpcUrl: cfg.topups.rpcUrl, network, txHash: t.tx_hash, to: cfg.x402.payTo, fetchImpl: r.deps.fetchImpl });
  if (c.ok && c.amountMicro >= t.amount_micro) await creditTopup(dbOf(r.env), t, { paidMicro: t.amount_micro, source: 'usdc', now: nowOf(r) });
  else if (!c.ok && c.reason === 'failed') await sendToReview(dbOf(r.env), t.id, 'settle_failed');
}

// ---------- POST /api/topups/:id/pay (usdc_signed) ----------

export async function payTopup(r: Req): Promise<Response> {
  const a = await authed(r);
  if (a instanceof Response) return a;
  const t = await ownTopup(r, a.keyId);
  if (t instanceof Response) return t;
  const cfg = parsePayments(r.env);
  const siteUrl = parseConfig(r.env).siteUrl;
  if (t.method !== 'usdc_signed') return errorResponse('invalid_input', { extra: { field: 'method' } });
  if (t.status === 'paid') return json(topupView(t, cfg, siteUrl));
  const now = nowOf(r);
  if (t.status !== 'open' || t.expires_at < now) return errorResponse('topup_closed');
  const status = methodStatus(cfg, 'usdc_signed');
  if (!status.ok || !cfg.x402.on) return errorResponse('payments_off', { extra: { reason: status.ok ? 'x402_off' : status.reason } });
  const network: UsdcNetwork | null = t.network ? networkByCaip2(t.network) : null;
  if (!network || network.caip2 !== cfg.x402.network.caip2) return errorResponse('topup_closed');

  // The payment: the x402 header, or { payment } in the body for clients that cannot set headers.
  let raw: unknown = r.request.headers.get(H_SIGNATURE) === null ? null : (decodeHeader(r.request.headers.get(H_SIGNATURE)) ?? { malformed: true });
  if (raw === null) {
    const b = await readJsonBody(r.request, 8192);
    if (b.ok && typeof b.value === 'object' && b.value !== null && 'payment' in b.value) raw = (b.value as { payment: unknown }).payment;
  }
  const req = requirementsFor(network, cfg.x402.payTo, t.amount_micro);
  const required = (error: string, code: 'payment_required' | 'payment_invalid' | 'payment_failed') => {
    const pr = paymentRequired(error, resourceOf(siteUrl, t.id), [req]);
    return json({ ...pr, ...errorBody(code, { extra: { reason: error } }) }, 402, { [H_REQUIRED]: encodeHeader(pr) });
  };
  if (raw === null) return required('PAYMENT-SIGNATURE header is required', 'payment_required');
  const local = checkPayload(raw, req, Math.floor(now / 1000));
  if (!local.ok) return required(local.reason, 'payment_invalid');

  const db = dbOf(r.env);
  const facilitator = facilitatorOf(r, cfg)!;
  const prior = await db.prepare('SELECT status, ref_id, tx_hash FROM x402_settlements WHERE nonce = ?').bind(local.nonce).first<{ status: string; ref_id: string; tx_hash: string | null }>();
  if (prior && prior.ref_id !== t.id) return required('this authorization was already used', 'payment_invalid');
  if (prior?.status === 'failed') return required('this payment failed before; sign a new one', 'payment_failed');
  if (prior) return errorResponse('in_progress');

  const verdict = await facilitator.verify(local.payload, req);
  if (!verdict.isValid) return required(verdict.invalidReason, 'payment_invalid');

  const handle = await payerHandle(r.env.KEY_PEPPER ?? '', network.caip2, local.payer);
  const lock = await db
    .prepare("INSERT OR IGNORE INTO x402_settlements (nonce, network, payer_handle, purpose, ref_id, amount_micro, status, created_at) VALUES (?, ?, ?, 'topup', ?, ?, 'settling', ?)")
    .bind(local.nonce, network.caip2, handle, t.id, t.amount_micro, now)
    .run();
  if ((lock.meta?.changes ?? 0) === 0) return errorResponse('in_progress');

  const s = await facilitator.settle(local.payload, req);
  if (s.status === 'failed') {
    await db.prepare("UPDATE x402_settlements SET status = 'failed', error = ? WHERE nonce = ?").bind(s.errorReason.slice(0, 120), local.nonce).run();
    return required(s.errorReason, 'payment_failed');
  }
  await db.prepare('UPDATE x402_settlements SET status = ?, tx_hash = ?, settled_at = ? WHERE nonce = ?').bind(s.status, s.transaction, nowOf(r), local.nonce).run();
  const headers = { [H_RESPONSE]: encodeHeader(settlementResponse({ transaction: s.transaction, network: s.network, payer: s.payer })) };

  // Pending (submitted, not yet final) with a node to check: credit once the chain shows it (GET re-checks).
  // Without a node the facilitator's word is taken, as it is for answers.
  if (s.status === 'pending' && cfg.topups.rpcUrl) {
    await db.prepare('UPDATE credit_topups SET tx_hash = ? WHERE id = ?').bind(s.transaction, t.id).run();
    const fresh = (await getTopup(db, t.id)) ?? t;
    return json({ ...topupView(fresh, cfg, siteUrl), confirming: true }, 202, headers);
  }
  const c = await creditTopup(db, t, { paidMicro: t.amount_micro, source: 'usdc', now: nowOf(r), txHash: s.transaction });
  if (!c.ok) {
    log('topup.credit_failed', { method: 'usdc_signed', reason: c.reason });
    await sendToReview(db, t.id, 'credit_failed', { txHash: s.transaction });
  }
  log('topup.paid', { method: 'usdc_signed', network: network.caip2 });
  return json(topupView((await getTopup(db, t.id)) ?? t, cfg, siteUrl), 200, headers);
}

// ---------- POST /api/topups/:id/claim (usdc_transfer) ----------

export async function claimTopup(r: Req): Promise<Response> {
  const a = await authed(r);
  if (a instanceof Response) return a;
  const t = await ownTopup(r, a.keyId);
  if (t instanceof Response) return t;
  const body = await parseBody(r.request, 1024, CLAIM_BODY);
  if (!body.ok) return body.response;
  const cfg = parsePayments(r.env);
  const siteUrl = parseConfig(r.env).siteUrl;
  if (t.method !== 'usdc_transfer') return errorResponse('invalid_input', { extra: { field: 'method' } });
  const txHash = body.value.tx_hash.toLowerCase();
  if (t.status === 'paid' && t.tx_hash === txHash) return json(topupView(t, cfg, siteUrl));
  if (t.status !== 'open' && t.status !== 'expired') return errorResponse('topup_closed');
  const status = methodStatus(cfg, 'usdc_transfer');
  if (!status.ok || !cfg.x402.on || !cfg.topups.rpcUrl) return errorResponse('payments_off', { extra: { reason: status.ok ? 'x402_off' : status.reason } });
  const network = t.network ? networkByCaip2(t.network) : null;
  if (!network || network.caip2 !== cfg.x402.network.caip2 || t.expect_micro === null) return errorResponse('topup_closed');

  const db = dbOf(r.env);
  const used = await db.prepare('SELECT id FROM credit_topups WHERE tx_hash = ?').bind(txHash).first<{ id: string }>();
  if (used && used.id !== t.id) return errorResponse('topup_closed', { extra: { reason: 'tx_already_claimed' } });

  const c = await checkUsdcTransfer({ rpcUrl: cfg.topups.rpcUrl, network, txHash, to: cfg.x402.payTo, notBefore: t.created_at, fetchImpl: r.deps.fetchImpl });
  if (!c.ok) {
    if (c.reason === 'rpc_error' || c.reason === 'wrong_chain') {
      log('topup.rpc', { reason: c.reason });
      return errorResponse('server_error');
    }
    return errorResponse('transfer_not_found', { extra: { reason: c.reason, ...(c.confirmations !== undefined ? { confirmations: c.confirmations, needed: network.confirmations } : {}) } });
  }

  // The exact amount, with its unique tail, is the only thing that ties a transfer to this top-up. Any other amount
  // could be anyone's: reserving its hash here would let a stranger who watches the house wallet take another buyer's
  // transfer onto their own top-up and block that buyer's claim. So it is refused and nothing is written.
  const now = nowOf(r);
  if (c.amountMicro !== t.expect_micro) {
    return errorResponse('transfer_not_found', {
      message: 'That transfer is not the exact amount this top-up asks for, so it cannot be claimed here. Nothing was charged or credited. If you sent it, write to hello@sellyoursoul.dev with the transaction hash and a person will check it.',
      extra: { reason: 'amount_mismatch' },
    });
  }
  if (t.status === 'expired') {
    // An expired top-up's amount can be handed out again. A late transfer is this buyer's only when it landed within
    // the grace and no newer top-up had been given the same amount by then.
    const newer = await db
      .prepare("SELECT 1 AS n FROM credit_topups WHERE method = 'usdc_transfer' AND network = ? AND expect_micro = ? AND id != ? AND created_at >= ? AND created_at <= ? LIMIT 1")
      .bind(t.network, t.expect_micro, t.id, t.created_at, c.blockTime + 60_000)
      .first<{ n: number }>();
    if (newer || c.blockTime > t.expires_at + LATE_GRACE_MS) {
      return errorResponse('transfer_not_found', {
        message: 'That transfer came in after this top-up closed, so it cannot be claimed here. Nothing was charged or credited. If you sent it, write to hello@sellyoursoul.dev with the transaction hash and a person will check it.',
        extra: { reason: 'too_late' },
      });
    }
    // The exact amount, late: the hash is this buyer's, and a person credits it.
    try {
      await sendToReview(db, t.id, 'late', { paidMicro: c.amountMicro, txHash });
    } catch {
      return errorResponse('topup_closed', { extra: { reason: 'tx_already_claimed' } });
    }
    log('topup.review', { note: 'late' });
    return json({ ...topupView((await getTopup(db, t.id)) ?? t, cfg, siteUrl), review: 'late', message: 'We found your transfer, but it came in after this top-up closed, so a person will check it and credit it by hand. Nothing is lost.' }, 202);
  }
  let credited;
  try {
    credited = await creditTopup(db, t, { paidMicro: c.amountMicro, source: 'usdc', now, txHash });
  } catch {
    return errorResponse('topup_closed', { extra: { reason: 'tx_already_claimed' } });
  }
  if (!credited.ok) return errorResponse(credited.reason === 'closed' ? 'topup_closed' : 'server_error');
  log('topup.paid', { method: 'usdc_transfer', network: network.caip2 });
  return json(topupView((await getTopup(db, t.id)) ?? t, cfg, siteUrl));
}

// ---------- POST /api/topups/:id/capture (paypal) ----------

export async function captureTopup(r: Req): Promise<Response> {
  const a = await authed(r);
  if (a instanceof Response) return a;
  const t = await ownTopup(r, a.keyId);
  if (t instanceof Response) return t;
  const cfg = parsePayments(r.env);
  const siteUrl = parseConfig(r.env).siteUrl;
  if (t.method !== 'paypal') return errorResponse('invalid_input', { extra: { field: 'method' } });
  if (t.status === 'paid') return json(topupView(t, cfg, siteUrl));
  if (t.status !== 'open' || !t.provider_ref) return errorResponse('topup_closed');
  const pp = paypalOf(r, cfg);
  if (!pp) return errorResponse('payments_off', { extra: { reason: 'paypal_not_configured' } });
  let cap;
  try {
    cap = await pp.captureOrder(t.provider_ref, t.id);
  } catch (e) {
    log('topup.paypal_capture_error', { error: e instanceof Error ? e.name : 'unknown' });
    return errorResponse('topup_failed');
  }
  if (!cap.ok) {
    if (cap.reason === 'not_approved') return errorResponse('topup_failed', { message: 'PayPal has not approved this payment yet. Nothing was charged. Finish on PayPal, then try again.' });
    if (cap.reason === 'declined') return errorResponse('topup_failed', { message: 'PayPal declined this payment. Nothing was charged. Try another card or account.' });
    return errorResponse('topup_failed');
  }
  return applyPaypalCapture(r, t, cap.captureId, cap.amountMicro, cfg, siteUrl);
}

async function applyPaypalCapture(r: Req, t: TopupRow, captureId: string, amountMicro: number, cfg: PaymentsConfig, siteUrl: string): Promise<Response> {
  const db = dbOf(r.env);
  if (amountMicro !== t.amount_micro) {
    await sendToReview(db, t.id, amountMicro < t.amount_micro ? 'underpaid' : 'overpaid', { paidMicro: amountMicro });
    await db.prepare('UPDATE credit_topups SET capture_ref = ? WHERE id = ?').bind(captureId, t.id).run();
    return json({ ...topupView((await getTopup(db, t.id)) ?? t, cfg, siteUrl), review: 'amount_mismatch' }, 202);
  }
  const c = await creditTopup(db, t, { paidMicro: amountMicro, source: 'paypal', now: nowOf(r), captureRef: captureId });
  if (!c.ok) return errorResponse(c.reason === 'closed' ? 'topup_closed' : 'server_error');
  if (!c.replay) log('topup.paid', { method: 'paypal' });
  return json(topupView((await getTopup(db, t.id)) ?? t, cfg, siteUrl));
}

// ---------- POST /api/webhooks/paypal ----------

const ok = () => json({ received: true });

export async function paypalWebhook(r: Req): Promise<Response> {
  const cfg = parsePayments(r.env);
  if (!cfg.paypal.on || !cfg.paypal.webhookId) return errorResponse('payments_off', { extra: { reason: 'paypal_webhook_not_configured' } });
  const body = await readJsonBody(r.request, 64_000);
  if (!body.ok || typeof body.value !== 'object' || body.value === null) return errorResponse('invalid_input', { extra: { field: '(body)' } });
  const event = body.value as { id?: unknown; event_type?: unknown; resource?: Record<string, unknown> };
  if (typeof event.id !== 'string' || typeof event.event_type !== 'string' || typeof event.resource !== 'object' || event.resource === null) {
    return errorResponse('invalid_input', { extra: { field: '(body)' } });
  }
  const pp = paypalOf(r, cfg)!;
  let verified = false;
  try {
    verified = await pp.verifyWebhook(r.request.headers, body.value, cfg.paypal.webhookId);
  } catch {
    verified = false;
  }
  if (!verified) {
    log('paypal.webhook_unverified', { type: event.event_type.slice(0, 64) });
    return errorResponse('wrong_key');
  }

  const db = dbOf(r.env);
  const seen = await db.prepare("SELECT 1 AS n FROM payment_events WHERE provider = 'paypal' AND event_id = ?").bind(event.id).first<{ n: number }>();
  if (seen) return ok();
  const now = nowOf(r);
  const res = event.resource;
  let refId: string | null = null;

  switch (event.event_type) {
    case 'PAYMENT.CAPTURE.COMPLETED': {
      const cap = captureFromOrder({ purchase_units: [{ payments: { captures: [res] } }] });
      if (!cap.ok || !cap.customId) break;
      const t = await getTopup(db, cap.customId);
      if (!t || t.method !== 'paypal') break;
      refId = t.id;
      if (t.status === 'open' || t.status === 'expired') await applyPaypalCapture(r, t, cap.captureId, cap.amountMicro, cfg, '');
      break;
    }
    case 'PAYMENT.CAPTURE.REFUNDED':
    case 'PAYMENT.CAPTURE.REVERSED': {
      const t = await topupForRefund(db, res);
      const micro = microFromValue((res.amount as { value?: unknown } | undefined)?.value);
      if (!t || micro === null) break;
      refId = t.id;
      const c = await clawback(db, t, { refundMicro: micro, eventId: event.id, now, source: 'paypal' });
      if (c.ok && !c.replay) log('topup.clawback', { taken: c.takenMicro, short: c.shortMicro });
      break;
    }
    case 'CUSTOMER.DISPUTE.CREATED': {
      const txs = (res.disputed_transactions as { seller_transaction_id?: string }[] | undefined) ?? [];
      for (const tx of txs) {
        if (typeof tx.seller_transaction_id !== 'string') continue;
        const t = await db.prepare('SELECT id, api_key_id FROM credit_topups WHERE capture_ref = ?').bind(tx.seller_transaction_id).first<{ id: string; api_key_id: string }>();
        if (!t) continue;
        refId = t.id;
        await db.prepare("UPDATE credit_topups SET status = 'disputed' WHERE id = ?").bind(t.id).run();
        await freezeKey(db, t.api_key_id, 'dispute', now);
        log('topup.disputed', {});
      }
      break;
    }
    default:
      break;
  }
  await db
    .prepare('INSERT OR IGNORE INTO payment_events (provider, event_id, type, ref_id, received_at) VALUES (?, ?, ?, ?, ?)')
    .bind('paypal', event.id.slice(0, 80), event.event_type.slice(0, 64), refId, now)
    .run();
  return ok();
}

async function topupForRefund(db: Db, res: Record<string, unknown>): Promise<TopupRow | null> {
  if (typeof res.custom_id === 'string') {
    const t = await getTopup(db, res.custom_id);
    if (t) return t;
  }
  const capId = captureIdOfRefund(res) ?? (typeof res.id === 'string' && /^[A-Z0-9]{8,32}$/.test(res.id) ? res.id : null);
  if (!capId) return null;
  const row = await db.prepare('SELECT id FROM credit_topups WHERE capture_ref = ?').bind(capId).first<{ id: string }>();
  return row ? getTopup(db, row.id) : null;
}

// ---------- stripe: card top-ups on Stripe's own Checkout page ----------

function stripeOf(r: Req, cfg: PaymentsConfig): Stripe | null {
  return cfg.stripe.on ? new Stripe({ secretKey: cfg.stripe.secretKey, fetchImpl: r.deps.fetchImpl }) : null;
}

type StripeApply = 'paid' | 'replay' | 'unpaid' | 'review' | 'not_ours' | 'closed' | 'ledger';

/**
 * The one place a card payment becomes credit: the webhook and the buyer's return both call it, in either order,
 * any number of times. The session must be the one this top-up opened, in the same mode as our key, paid, in USD,
 * for the pack's price. The credit is the top-up's own amount (set from the pack table), not a number Stripe sent.
 */
async function applyStripeSession(db: Db, t: TopupRow, s: SessionView, live: boolean, now: number): Promise<StripeApply> {
  if (t.method !== 'stripe' || t.provider_ref === null || s.id !== t.provider_ref || s.livemode !== live) return 'not_ours';
  if (s.paymentStatus !== 'paid') return 'unpaid';
  if (t.status === 'paid') return 'replay';
  if (t.status !== 'open' && t.status !== 'expired') return t.status === 'review' ? 'review' : 'closed';
  const want = centsOf(t.amount_micro);
  if (s.currency !== 'usd' || s.amountTotalCents !== want) {
    const note = s.currency !== 'usd' ? 'wrong_currency' : (s.amountTotalCents ?? 0) < want ? 'underpaid' : 'overpaid';
    await sendToReview(db, t.id, note, { paidMicro: s.currency === 'usd' && s.amountTotalCents !== null ? s.amountTotalCents * 10_000 : undefined });
    if (s.paymentIntent) await db.prepare('UPDATE credit_topups SET capture_ref = COALESCE(capture_ref, ?) WHERE id = ?').bind(s.paymentIntent, t.id).run();
    log('topup.review', { note });
    return 'review';
  }
  const c = await creditTopup(db, t, { paidMicro: t.amount_micro, source: 'stripe', now, captureRef: s.paymentIntent });
  if (!c.ok) return c.reason === 'closed' ? 'closed' : 'ledger';
  if (!c.replay) log('topup.paid', { method: 'stripe' });
  return c.replay ? 'replay' : 'paid';
}

async function startStripeCheckout(r: Req, t: TopupRow, cfg: PaymentsConfig, siteUrl: string): Promise<Response> {
  const db = dbOf(r.env);
  const st = stripeOf(r, cfg);
  if (!st || !cfg.stripe.on) return errorResponse('payments_off', { extra: { reason: 'stripe_not_configured' } });
  const price = parseConfig(r.env).priceMicro || 50_000;
  const answers = Math.floor(t.amount_micro / price).toLocaleString('en-US');
  try {
    const s = await st.createSession({
      topupId: t.id,
      amountMicro: t.amount_micro,
      name: `Sell Your Soul credit: ${answers} answers`,
      successUrl: `${siteUrl}/topup?topup=${t.id}&card=return`,
      cancelUrl: `${siteUrl}/topup?topup=${t.id}&card=cancel`,
      expiresAtS: Math.floor(t.expires_at / 1000),
    });
    // A session in the other mode than our key says something is badly wrong: never send a buyer to it.
    if (s.livemode !== cfg.stripe.live) throw new Error('mode_mismatch');
    await db.prepare('UPDATE credit_topups SET provider_ref = ? WHERE id = ?').bind(s.sessionId, t.id).run();
    return json({ ...topupView(t, cfg, siteUrl), checkout_url: s.url }, 201);
  } catch (e) {
    log('topup.stripe_create_failed', { error: e instanceof Error ? e.name : 'unknown' });
    await db.prepare("UPDATE credit_topups SET status = 'failed', note = 'create_failed' WHERE id = ?").bind(t.id).run();
    return errorResponse('topup_failed');
  }
}

// ---------- POST /api/topups/:id/confirm (stripe) ----------

/** The buyer is back from Stripe: read the session from Stripe (never from the browser) and credit it if it is paid. */
export async function confirmTopup(r: Req): Promise<Response> {
  const a = await authed(r);
  if (a instanceof Response) return a;
  const t = await ownTopup(r, a.keyId);
  if (t instanceof Response) return t;
  const cfg = parsePayments(r.env);
  const siteUrl = parseConfig(r.env).siteUrl;
  if (t.method !== 'stripe') return errorResponse('invalid_input', { extra: { field: 'method' } });
  if (t.status === 'paid') return json(topupView(t, cfg, siteUrl));
  if (t.status === 'review') return json({ ...topupView(t, cfg, siteUrl), review: t.note ?? 'review' }, 202);
  if ((t.status !== 'open' && t.status !== 'expired') || !t.provider_ref) return errorResponse('topup_closed');
  const st = stripeOf(r, cfg);
  if (!st || !cfg.stripe.on) return errorResponse('payments_off', { extra: { reason: 'stripe_not_configured' } });
  let s: SessionView | null;
  try {
    s = await st.retrieveSession(t.provider_ref);
  } catch (e) {
    log('topup.stripe_retrieve_error', { error: e instanceof Error ? e.name : 'unknown' });
    return errorResponse('topup_failed', { message: 'We couldn’t reach Stripe to check this payment. Nothing was charged twice. Try again in a moment.' });
  }
  const db = dbOf(r.env);
  const done = s ? await applyStripeSession(db, t, s, cfg.stripe.live, nowOf(r)) : 'not_ours';
  const fresh = (await getTopup(db, t.id)) ?? t;
  if (done === 'paid' || done === 'replay') return json(topupView(fresh, cfg, siteUrl));
  if (done === 'review') return json({ ...topupView(fresh, cfg, siteUrl), review: fresh.note ?? 'review' }, 202);
  if (done === 'unpaid') return errorResponse('topup_failed', { message: 'Stripe has not taken a payment for this top-up. Nothing was charged. Start again to pay.' });
  return errorResponse(done === 'ledger' ? 'server_error' : 'topup_closed');
}

// ---------- POST /api/webhooks/stripe ----------

const objId = (v: unknown): string | null =>
  typeof v === 'string' && v !== '' ? v : typeof v === 'object' && v !== null && typeof (v as { id?: unknown }).id === 'string' ? (v as { id: string }).id : null;

async function topupByPaymentIntent(db: Db, pi: string | null): Promise<TopupRow | null> {
  if (!pi || !/^pi_[A-Za-z0-9_]{8,250}$/.test(pi)) return null;
  const row = await db.prepare("SELECT id FROM credit_topups WHERE capture_ref = ? AND method = 'stripe'").bind(pi).first<{ id: string }>();
  return row ? getTopup(db, row.id) : null;
}

/**
 * Stripe events (snapshot payloads). Only a body whose Stripe-Signature matches our signing secret is read at all.
 * An event id is handled once; a refund and a closed dispute are also handled once per refund or dispute id, because
 * Stripe can describe the same thing in two events. A failure of our own answers 500, so Stripe sends it again.
 *
 *   checkout.session.completed, checkout.session.async_payment_succeeded   credit the top-up (once)
 *   checkout.session.expired                                              close an unpaid top-up
 *   refund.created, refund.updated (status succeeded)                     take back unspent credit; a shortfall freezes the key
 *   refund.failed                                                         logged for the founder; nothing moves
 *   charge.dispute.created                                                mark the top-up disputed and freeze the key
 *   charge.dispute.closed   lost: take the credit back, the key stays frozen. won or warning_closed: unfreeze
 */
export async function stripeWebhook(r: Req): Promise<Response> {
  const cfg = parsePayments(r.env);
  if (!cfg.stripe.on) return errorResponse('payments_off', { extra: { reason: `stripe_${cfg.stripe.reason}` } });
  const raw = await readRawBody(r.request, 256_000);
  if (raw === null) return errorResponse('invalid_input', { extra: { field: '(body)' } });
  const now = nowOf(r);
  const sig = await verifySignature(raw, r.request.headers.get('stripe-signature'), cfg.stripe.webhookSecret, Math.floor(now / 1000));
  if (!sig.ok) {
    log('stripe.webhook_unverified', { reason: sig.reason });
    return errorResponse('wrong_key');
  }
  let event: { id?: unknown; type?: unknown; livemode?: unknown; data?: { object?: unknown } } | null;
  try {
    event = JSON.parse(raw) as typeof event;
  } catch {
    return errorResponse('invalid_input', { extra: { field: '(body)' } });
  }
  const obj = typeof event === 'object' && event !== null && typeof event.data === 'object' && event.data !== null ? event.data.object : null;
  if (typeof event !== 'object' || event === null || typeof event.id !== 'string' || !/^evt_[A-Za-z0-9_]{8,200}$/.test(event.id) || typeof event.type !== 'string' || typeof obj !== 'object' || obj === null) {
    return errorResponse('invalid_input', { extra: { field: '(body)' } });
  }
  const eventId = event.id;
  const type = event.type.slice(0, 64);
  // A test event on a live key (or the other way round) is never ours to act on.
  if ((event.livemode === true) !== cfg.stripe.live) {
    log('stripe.webhook_wrong_mode', { type });
    return ok();
  }

  const db = dbOf(r.env);
  const seen = await db.prepare("SELECT 1 AS n FROM payment_events WHERE provider = 'stripe' AND event_id = ?").bind(eventId).first<{ n: number }>();
  if (seen) return ok();
  const o = obj as Record<string, unknown>;
  let refId: string | null = null;
  const again = () => errorResponse('server_error');
  const forget = (marker: string) => db.prepare("DELETE FROM payment_events WHERE provider = 'stripe' AND event_id = ?").bind(marker).run();

  switch (type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const s = sessionView(o);
      if (!s || !s.topupId) break;
      const t = await getTopup(db, s.topupId);
      if (!t) break;
      const done = await applyStripeSession(db, t, s, cfg.stripe.live, now);
      if (done === 'ledger') return again();
      if (done !== 'not_ours') refId = t.id;
      break;
    }
    case 'checkout.session.expired': {
      const s = sessionView(o);
      if (!s || !s.topupId) break;
      const u = await db.prepare("UPDATE credit_topups SET status = 'expired' WHERE id = ? AND method = 'stripe' AND provider_ref = ? AND status = 'open'").bind(s.topupId, s.id).run();
      if ((u.meta?.changes ?? 0) > 0) refId = s.topupId;
      break;
    }
    case 'refund.created':
    case 'refund.updated': {
      const id = objId(o.id);
      if (o.object !== 'refund' || !id || !/^(re|pyr)_[A-Za-z0-9_]{8,200}$/.test(id) || o.status !== 'succeeded') break;
      if (o.currency !== 'usd' || !Number.isSafeInteger(o.amount) || (o.amount as number) <= 0) break;
      const t = await topupByPaymentIntent(db, objId(o.payment_intent));
      if (!t) break;
      refId = t.id;
      const marker = `refund:${id}`;
      if (!(await firstSeen(db, 'stripe', marker, type, t.id, now))) break;
      const c = await clawback(db, t, { refundMicro: (o.amount as number) * 10_000, eventId: id, now, source: 'stripe' });
      if (!c.ok && c.reason === 'ledger') {
        await forget(marker);
        return again();
      }
      if (c.ok && !c.replay) log('topup.clawback', { taken: c.takenMicro, short: c.shortMicro });
      break;
    }
    case 'refund.failed': {
      const t = await topupByPaymentIntent(db, objId(o.payment_intent));
      if (!t) break;
      refId = t.id;
      // The money did not reach the buyer after all. Nothing is credited back by itself: the founder decides.
      log('topup.refund_failed', {});
      break;
    }
    case 'charge.dispute.created': {
      const id = objId(o.id);
      if (o.object !== 'dispute' || !id) break;
      const t = await topupByPaymentIntent(db, objId(o.payment_intent));
      if (!t) break;
      refId = t.id;
      // Events can arrive out of order: a dispute that already closed is not opened again.
      const closed = await db.prepare("SELECT 1 AS n FROM payment_events WHERE provider = 'stripe' AND event_id = ?").bind(`dispute_closed:${id}`).first<{ n: number }>();
      if (closed) break;
      await db.prepare("UPDATE credit_topups SET status = 'disputed' WHERE id = ? AND status = 'paid'").bind(t.id).run();
      await freezeKey(db, t.api_key_id, 'dispute', now);
      log('topup.disputed', {});
      break;
    }
    case 'charge.dispute.closed': {
      const id = objId(o.id);
      if (o.object !== 'dispute' || !id) break;
      const t = await topupByPaymentIntent(db, objId(o.payment_intent));
      if (!t) break;
      refId = t.id;
      const outcome = o.status === 'lost' ? 'lost' : o.status === 'won' || o.status === 'warning_closed' ? 'won' : null;
      if (!outcome) {
        log('topup.dispute_closed', { outcome: 'unknown' });
        break;
      }
      const marker = `dispute_closed:${id}`;
      if (!(await firstSeen(db, 'stripe', marker, type, t.id, now))) break;
      if (outcome === 'lost') {
        const micro = o.currency === 'usd' && Number.isSafeInteger(o.amount) && (o.amount as number) > 0 ? (o.amount as number) * 10_000 : t.credited_micro;
        const c = await clawback(db, t, { refundMicro: micro, eventId: id, now, source: 'stripe' });
        if (!c.ok && c.reason === 'ledger') {
          await forget(marker);
          return again();
        }
        // The buyer took the money back through their bank: the key stays frozen until the founder looks.
        await freezeKey(db, t.api_key_id, 'dispute', now);
      } else {
        await db.prepare("UPDATE credit_topups SET status = 'paid' WHERE id = ? AND status = 'disputed'").bind(t.id).run();
        await unfreezeAfterDispute(db, t.api_key_id);
      }
      log('topup.dispute_closed', { outcome });
      break;
    }
    default:
      break;
  }
  await db
    .prepare('INSERT OR IGNORE INTO payment_events (provider, event_id, type, ref_id, received_at) VALUES (?, ?, ?, ?, ?)')
    .bind('stripe', eventId, type, refId, now)
    .run();
  return ok();
}
