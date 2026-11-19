// Credit top-ups for people (PAYMENTS.md, flows B and C). Every way in ends in the same posting:
//   topup:<top-up id>   ext:usdc, ext:stripe or ext:paypal  -paid,   buyer:<key>  +paid
// The posting id is the top-up id, so one top-up can credit once, whatever retries, webhooks or twins arrive.
//
// Methods:
//   usdc_signed    the buyer's wallet signs an EIP-3009 authorization (the x402 payload) for the exact amount; the
//                  facilitator verifies and settles it. No gas for the buyer, no amount guessing.
//   usdc_transfer  the buyer sends a plain USDC transfer on Base to HOUSE_WALLET for an exact amount with a unique tail
//                  under one cent (10.004213), then claims it with the transaction hash. The tail binds the transfer to
//                  this top-up: a stranger who copies the hash cannot claim it, because no other open top-up asks for
//                  that amount. Only the exact amount can be claimed: any other amount could be anyone's transfer, so
//                  it is refused and nothing is written (the buyer writes to support with the hash).
//   stripe         a card, on Stripe's own Checkout page, for one of the fixed packs. The signed webhook credits it;
//                  the buyer coming back to the site credits it through the same function, whichever is first.
//   paypal         PayPal order, approved on PayPal, captured here; webhooks back it up. Not offered (17 Nov 2026).
// Refunds and reversals take back only credit that is still unspent; a dispute or a shortfall freezes the key.
// A dispute that is won, or an inquiry that closes, lifts the freeze it caused.

import type { Db, Stmt } from '../keys/db.ts';
import { commit, postStatements } from '../ledger/post.ts';
import { buyerBalanceId, freeBalanceId } from '../ledger/service.ts';
import type { UsdcNetwork } from './chains.ts';
import type { TopupMethod } from './config.ts';

export type TopupStatus = 'open' | 'paid' | 'expired' | 'review' | 'refunded' | 'disputed' | 'failed';

export interface TopupRow {
  id: string;
  api_key_id: string;
  method: TopupMethod;
  network: string | null;
  amount_micro: number;
  expect_micro: number | null;
  status: TopupStatus;
  provider_ref: string | null;
  capture_ref: string | null;
  tx_hash: string | null;
  paid_micro: number;
  credited_micro: number;
  refunded_micro: number;
  note: string | null;
  created_at: number;
  expires_at: number;
  paid_at: number | null;
}

/** How long each method's top-up stays open. A transfer gets a day: bank-to-exchange-to-wallet can be slow. */
export const TTL_MS: Record<TopupMethod, number> = {
  usdc_signed: 30 * 60_000,
  usdc_transfer: 24 * 60 * 60_000,
  stripe: 60 * 60_000,
  paypal: 3 * 60 * 60_000,
};

/**
 * A transfer that lands after its top-up expired is still that buyer's (it goes to review as `late`) for this long, and
 * only while nobody newer was handed the same amount: an expired top-up's amount is free to hand out again.
 */
export const LATE_GRACE_MS = 24 * 60 * 60_000;

/** The external balance a method's money comes in from, and goes back to. */
export type TopupSource = 'usdc' | 'stripe' | 'paypal';
export const sourceOf = (method: TopupMethod): TopupSource => (method === 'stripe' ? 'stripe' : method === 'paypal' ? 'paypal' : 'usdc');

const COLS =
  'id, api_key_id, method, network, amount_micro, expect_micro, status, provider_ref, capture_ref, tx_hash, paid_micro, credited_micro, refunded_micro, note, created_at, expires_at, paid_at';

export function newTopupId(): string {
  return `top_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
}

/** A random tail of 1 to 9,999 micro-USD (under one cent), from crypto randomness. */
export function randomTail(): number {
  const b = crypto.getRandomValues(new Uint32Array(1))[0]!;
  return (b % 9999) + 1;
}

export async function getTopup(db: Db, id: string): Promise<TopupRow | null> {
  return db.prepare(`SELECT ${COLS} FROM credit_topups WHERE id = ?`).bind(id).first<TopupRow>();
}

export async function isFrozen(db: Db, keyId: string): Promise<boolean> {
  const row = await db.prepare('SELECT frozen_at FROM api_keys WHERE id = ?').bind(keyId).first<{ frozen_at: number | null }>();
  return row !== null && row.frozen_at !== null;
}

/** Open top-ups past their time become expired. Their transfer amounts are free to hand out again. */
export function expireStatement(db: Db, now: number): Stmt {
  return db.prepare("UPDATE credit_topups SET status = 'expired' WHERE status = 'open' AND expires_at < ?").bind(now);
}

export async function createTopup(
  db: Db,
  a: { keyId: string; method: TopupMethod; amountMicro: number; network: UsdcNetwork | null; now: number; id?: string },
): Promise<TopupRow> {
  await expireStatement(db, a.now).run();
  const network = a.method === 'usdc_signed' || a.method === 'usdc_transfer' ? (a.network?.caip2 ?? null) : null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const id = a.id ?? newTopupId();
    const expect = a.method === 'usdc_transfer' ? a.amountMicro + randomTail() : null;
    try {
      await db
        .prepare(
          "INSERT INTO credit_topups (id, api_key_id, method, network, amount_micro, expect_micro, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)",
        )
        .bind(id, a.keyId, a.method, network, a.amountMicro, expect, a.now, a.now + TTL_MS[a.method])
        .run();
      const row = await getTopup(db, id);
      if (row) return row;
    } catch (e) {
      // Only an exact-amount clash is retried, with a new tail.
      if (!(e instanceof Error) || !/credit_topups\.(network|expect_micro)/.test(`${e.message} ${String((e as { cause?: unknown }).cause ?? '')}`)) throw e;
    }
  }
  throw new Error('could not find a free transfer amount');
}

export type CreditResult = { ok: true; credited: number; replay: boolean } | { ok: false; reason: 'closed' | 'ledger' };

/**
 * Credit what arrived, once. `source` picks the external balance. Extra columns (tx hash, capture id) are written in
 * the same batch. A second call for the same top-up is a replay and changes nothing.
 */
export async function creditTopup(
  db: Db,
  t: TopupRow,
  a: { paidMicro: number; source: TopupSource; now: number; txHash?: string | null; captureRef?: string | null; note?: string | null },
): Promise<CreditResult> {
  if (t.status === 'paid') return { ok: true, credited: t.credited_micro, replay: true };
  if (t.status !== 'open' && t.status !== 'expired' && t.status !== 'review') return { ok: false, reason: 'closed' };
  const buyer = buyerBalanceId(t.api_key_id);
  const r = await commit(
    db,
    postStatements({
      db,
      id: `topup:${t.id}`,
      kind: 'topup',
      entries: [
        { balanceId: `ext:${a.source}`, amount: -a.paidMicro },
        { balanceId: buyer, amount: a.paidMicro },
      ],
      now: a.now,
      extra: [
        db
          .prepare(
            "UPDATE credit_topups SET status = 'paid', paid_micro = ?, credited_micro = ?, paid_at = ?, tx_hash = COALESCE(?, tx_hash), capture_ref = COALESCE(?, capture_ref), note = COALESCE(?, note) WHERE id = ?",
          )
          .bind(a.paidMicro, a.paidMicro, a.now, a.txHash ?? null, a.captureRef ?? null, a.note ?? null, t.id),
        // The candle's reference moves up to the new balance (R-Y21): a top-up relights it.
        db
          .prepare(
            'UPDATE api_keys SET candle_ref_micro = MAX(candle_ref_micro, (SELECT COALESCE(SUM(amount), 0) FROM balances WHERE id IN (?, ?))) WHERE id = ?',
          )
          .bind(buyer, freeBalanceId(t.api_key_id), t.api_key_id),
      ],
    }),
  );
  if (r.ok) return { ok: true, credited: a.paidMicro, replay: false };
  if (r.reason === 'already_posted') {
    const again = await getTopup(db, t.id);
    return { ok: true, credited: again?.credited_micro ?? a.paidMicro, replay: true };
  }
  return { ok: false, reason: 'ledger' };
}

/** Put a top-up aside for a person to look at. Nothing is credited. */
export async function sendToReview(db: Db, id: string, note: string, fields: { paidMicro?: number; txHash?: string | null } = {}): Promise<void> {
  await db
    .prepare("UPDATE credit_topups SET status = 'review', note = ?, paid_micro = COALESCE(?, paid_micro), tx_hash = COALESCE(?, tx_hash) WHERE id = ? AND status IN ('open','expired','review')")
    .bind(note, fields.paidMicro ?? null, fields.txHash ?? null, id)
    .run();
}

export async function freezeKey(db: Db, keyId: string, reason: 'dispute' | 'refund' | 'fraud', now: number): Promise<void> {
  await db.prepare('UPDATE api_keys SET frozen_at = COALESCE(frozen_at, ?), frozen_reason = COALESCE(frozen_reason, ?) WHERE id = ?').bind(now, reason, keyId).run();
}

/**
 * Lift a freeze that a dispute caused, once no top-up of the key is still disputed. A freeze for another reason
 * (a refund shortfall, fraud) stays: only the founder lifts those.
 */
export async function unfreezeAfterDispute(db: Db, keyId: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE api_keys SET frozen_at = NULL, frozen_reason = NULL WHERE id = ? AND frozen_reason = 'dispute' AND NOT EXISTS (SELECT 1 FROM credit_topups WHERE api_key_id = ? AND status = 'disputed')")
    .bind(keyId, keyId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

export type ClawbackResult = { ok: true; takenMicro: number; shortMicro: number; replay: boolean } | { ok: false; reason: 'not_paid' | 'ledger' };

/**
 * Money went back to the payer (refund or reversal). Take back what is still unspent, up to the refund, from the paid
 * balance. Whatever was already spent is the shortfall: the key is frozen so it cannot be repeated. `eventId` makes it
 * idempotent per refund.
 */
export async function clawback(db: Db, t: TopupRow, a: { refundMicro: number; eventId: string; now: number; source: TopupSource }): Promise<ClawbackResult> {
  if (t.credited_micro <= 0) return { ok: false, reason: 'not_paid' };
  const postingId = `refund:${t.id}:${a.eventId}`.slice(0, 120);
  const done = await db.prepare('SELECT 1 AS n FROM postings WHERE id = ?').bind(postingId).first<{ n: number }>();
  if (done) return { ok: true, takenMicro: 0, shortMicro: 0, replay: true };

  const buyer = buyerBalanceId(t.api_key_id);
  const bal = await db.prepare('SELECT amount FROM balances WHERE id = ?').bind(buyer).first<{ amount: number }>();
  const want = Math.min(a.refundMicro, t.credited_micro - t.refunded_micro);
  const take = Math.max(0, Math.min(want, bal?.amount ?? 0));
  const short = Math.max(0, a.refundMicro - take);
  const status = t.refunded_micro + a.refundMicro >= t.credited_micro ? 'refunded' : 'paid';
  const update = db
    .prepare('UPDATE credit_topups SET refunded_micro = refunded_micro + ?, status = ? WHERE id = ?')
    .bind(a.refundMicro, status, t.id);

  if (take > 0) {
    const r = await commit(
      db,
      postStatements({ db, id: postingId, kind: 'refund', entries: [{ balanceId: buyer, amount: -take }, { balanceId: `ext:${a.source}`, amount: take }], now: a.now, extra: [update] }),
    );
    if (!r.ok) return r.reason === 'already_posted' ? { ok: true, takenMicro: 0, shortMicro: 0, replay: true } : { ok: false, reason: 'ledger' };
  } else {
    await update.run();
  }
  if (short > 0) await freezeKey(db, t.api_key_id, 'refund', a.now);
  return { ok: true, takenMicro: take, shortMicro: short, replay: false };
}

/** Record a provider event once. False when it was seen before. */
export async function firstSeen(db: Db, provider: string, eventId: string, type: string, refId: string | null, now: number): Promise<boolean> {
  const r = await db
    .prepare('INSERT OR IGNORE INTO payment_events (provider, event_id, type, ref_id, received_at) VALUES (?, ?, ?, ?, ?)')
    .bind(provider, eventId, type.slice(0, 64), refId, now)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}
