// Pay per answer with x402 (agents with a wallet, no API key). REST: POST /api/x402/ask. MCP: /x402/mcp ask_soul.
//
// Order, and why:
//   1. The soul's price sets the requirement (5¢ by default). No payment: answer 402 with PAYMENT-REQUIRED.
//   2. Local checks, then the facilitator's read-only /verify. Nothing has moved yet.
//   3. The payer gets a shadow key (`key_x402_<handle>`), which can never be used as a bearer key. A provisional credit
//      of the price (`x402_in`) lets the normal answer service run unchanged: hold, guards, capture or release.
//   4. Only a delivered, billable answer is settled (/settle). Not covered, needs context, refused and failed answers
//      are never settled, so an off-topic question costs nothing, and the provisional credit is voided (`x402_void`).
//   5. If settlement fails after the answer was captured, the capture is reversed and the text is held back.
//
// Mainnet: the credit is paid credit; the seller earns 70% as with any paid answer.
// Free start (mainnet): a wallet seen for the first time gets the same US$1 of free credit as a free API key, from the
// same promo pool and the same daily slot per IP. While it lasts (5 answers per soul, as for any free key), answers are
// free: the signed payment is verified, which proves the wallet and that it holds the price, but it is never settled.
// Testnet: the credit is free credit; the answer counts as a free taste, the seller earns nothing, and a wallet gets
// at most 5 answers per soul. Test USDC never becomes seller earnings.
//
// One row in x402_settlements per nonce is the lock: only the request that inserts it calls /settle.

import type { AskReply, AskSoulResult } from '../answer/service.ts';
import type { Db, Stmt } from '../keys/db.ts';
import { buyerBalanceId, freeBalanceId, grantStatements } from '../ledger/service.ts';
import { hashIp } from '../keys/hash.ts';
import { quotaBump, quotaBumpPeriod, utcDay } from '../keys/quota.ts';
import { commit, postStatements } from '../ledger/post.ts';
import { log } from '../log/redact.ts';
import type { UsdcNetwork } from './chains.ts';
import {
  checkPayload,
  payerHandle,
  paymentRequired,
  requirementsFor,
  requirementsV1,
  settlementResponse,
  type Facilitator,
  type PaymentRequired,
  type Resource,
  type SettlementResponse,
  type V1Wire,
} from './x402.ts';

export interface X402AskDeps {
  db: D1Database;
  facilitator: Facilitator;
  network: UsdcNetwork;
  payTo: string;
  pepper: string;
  now: () => number;
  /** Runs the answer service for the shadow key. `newId` must be passed to askSoul so we know which answers we made. */
  ask: (a: { keyId: string; idemKey: string; newId: () => string }) => Promise<AskSoulResult>;
  /** Mainnet free start for new wallets. Absent: none. The IP slot is shared with free API keys (`mint:<ip hash>`). */
  /** maxAllPerDay: free starts for all wallets together in one UTC day (X402_FREE_STARTS_PER_DAY); 0 gives none. */
  freeStart?: { grantMicro: number; ipSalt: string; ip: string; maxPerDay: number; maxAllPerDay: number };
  /** How long a twin request waits for another request's settlement. */
  waitMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface X402AskInput {
  soulId: string;
  /** The question as asked. The paid answer is tied to it, so a copied payment cannot read the answer back with another question. */
  question: string;
  /** The decoded PaymentPayload, or null when the request carried none. */
  payment: unknown | null;
  resource: Resource;
}

export type PaidReply = Omit<Extract<AskReply, { status: 'answered' }>, 'credit_left' | 'funding'> & { funding: 'x402' };
/** A free-start answer: nothing settled, paid from the wallet's free credit. */
export type FreeReply = Extract<AskReply, { status: 'answered' }> & { funding: 'free' };
export type X402Reply = Exclude<AskReply, { status: 'answered' }> | PaidReply | FreeReply;

export type X402AskResult =
  | { kind: 'payment_required'; required: PaymentRequired; code: 'payment_required' | 'payment_invalid' | 'payment_failed' }
  | { kind: 'error'; code: string; http: number; message: string }
  | { kind: 'reply'; reply: X402Reply; settlement?: SettlementResponse };

export const shadowKeyId = (handle: string) => `key_x402_${handle.slice(0, 24)}`;
/**
 * The answer's idempotency key for one signed payment: part of the nonce plus a tag of the signature. A request
 * that copies a public nonce with a made-up signature lands on a different key, so it can never replay the paid
 * answer of the wallet that really signed (security audit 2026-11-19).
 */
export const idemOf = (nonce: string, sigTag: string) => `x4${nonce.slice(2, 32)}${sigTag.slice(0, 32)}`;

/**
 * 32 hex characters of SHA-256 over the signature (lowercased), the soul and the question. A settled payment is public
 * on chain, so a copy of it with any other question lands on another key and is refused, never given the paid answer.
 */
export async function signatureTag(signature: string, soulId: string, question: string): Promise<string> {
  const bound = [signature.toLowerCase(), soulId, question.trim()].join('|');
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bound)));
  return Array.from(d.subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

interface SoulPrice {
  price_micro: number;
}

async function soulPrice(db: D1Database, soulId: string): Promise<number | null> {
  const row = await db
    .prepare("SELECT price_micro FROM souls WHERE id = ? AND status = 'listed' AND live_version IS NOT NULL AND blocked_at IS NULL")
    .bind(soulId)
    .first<SoulPrice>();
  return row?.price_micro ?? null;
}

async function ensureShadowKey(db: D1Database, keyId: string, handle: string, now: number): Promise<void> {
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(keyId), now),
    db.prepare("INSERT OR IGNORE INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(keyId), now),
    // key_hash is not the shape of any real key hash, so no bearer key can ever resolve to this row.
    db
      .prepare("INSERT OR IGNORE INTO api_keys (id, key_hash, hash_version, balance_id, kind, created_at, candle_ref_micro) VALUES (?, ?, 0, ?, 'standard', ?, 0)")
      .bind(keyId, `x402:${handle}`, buyerBalanceId(keyId), now),
  ]);
}

/**
 * Gives a wallet's shadow key its one free start, once ever (the posting id `grant:<keyId>` is unique). Takes the
 * day's free slot for this IP in the same batch, so one IP gets one free start a day across keys and wallets.
 * A full slot or an empty promo pool rolls the batch back and the wallet simply pays.
 */
async function tryFreeStart(db: D1Database, keyId: string, f: NonNullable<X402AskDeps['freeStart']>, now: number): Promise<boolean> {
  const done = await db.prepare('SELECT 1 AS x FROM postings WHERE id = ?').bind(`grant:${keyId}`).first<{ x: number }>();
  if (done) return false;
  const at = new Date(now);
  const ipHash = await hashIp(f.ipSalt, f.ip, at);
  const d = db as unknown as Db;
  try {
    // The day's ceiling for everyone too, so many wallets on many networks cannot empty the promo pool (security audit 2026-11-19).
    await d.batch([quotaBump(d, `mint:${ipHash}`, at, f.maxPerDay), quotaBumpPeriod(d, 'x402_free_start', utcDay(at), f.maxAllPerDay), ...grantStatements({ db: d, keyId, balanceId: freeBalanceId(keyId), amountMicro: f.grantMicro, now })]);
  } catch {
    return false;
  }
  log('x402.free_start', {});
  return true;
}

interface SettlementRow {
  status: 'settling' | 'settled' | 'pending' | 'failed';
  tx_hash: string | null;
  network: string;
  ref_id: string;
  payer_handle: string;
  purpose: string;
}

const readSettlement = (db: D1Database, nonce: string) =>
  db.prepare('SELECT status, tx_hash, network, ref_id, payer_handle, purpose FROM x402_settlements WHERE nonce = ?').bind(nonce).first<SettlementRow>();

function asPaid(reply: AskReply): X402Reply {
  if (reply.status !== 'answered') return reply;
  const { credit_left: _c, funding: _f, ...rest } = reply;
  void _c;
  void _f;
  return { ...rest, funding: 'x402' };
}

export async function payAndAsk(deps: X402AskDeps, input: X402AskInput): Promise<X402AskResult> {
  const { db } = deps;
  const price = await soulPrice(db, input.soulId);
  if (price === null) return { kind: 'error', code: 'soul_unavailable', http: 404, message: "This soul isn’t taking questions right now. Nothing was charged. Try another soul." };
  const req = requirementsFor(deps.network, deps.payTo, price);
  const required = (error: string) => paymentRequired(error, input.resource, [req]);

  if (input.payment === null) return { kind: 'payment_required', code: 'payment_required', required: required('PAYMENT-SIGNATURE header is required') };
  const nowSec = Math.floor(deps.now() / 1000);
  const local = checkPayload(input.payment, req, nowSec);
  if (!local.ok) return { kind: 'payment_required', code: 'payment_invalid', required: required(local.reason) };

  const handle = await payerHandle(deps.pepper, deps.network.caip2, local.payer);
  const keyId = shadowKeyId(handle);
  const idemKey = idemOf(local.nonce, await signatureTag(local.payload.payload.signature, input.soulId, input.question));
  const testnet = deps.network.testnet;
  // A v1 payment goes to the facilitator as v1, with the requirement in v1 form.
  const v1Req = local.version === 1 ? requirementsV1(req, input.resource) : null;
  const wire: V1Wire | undefined = local.v1 && v1Req ? { payload: local.v1, requirements: v1Req } : undefined;

  // A nonce already settled or settling: replay, never a second charge.
  const prior = await readSettlement(db, local.nonce);
  if (prior && prior.status === 'failed') return { kind: 'payment_required', code: 'payment_failed', required: required('this payment failed before; sign a new one') };

  // A nonce with a row was verified before (and may be spent on chain by now), so it is not verified again. Nonces
  // and payer addresses are public on chain, so a row only stands in for the check when this same wallet sent this
  // same signature for an answer, and that answer exists under this signature's key. Anything else is refused before
  // any credit, key or model call (security audit 2026-11-19).
  if (prior) {
    const replay =
      prior.payer_handle === handle &&
      prior.purpose === 'answer' &&
      (await db.prepare('SELECT 1 AS x FROM answers WHERE api_key_id = ? AND idem_key = ?').bind(keyId, idemKey).first<{ x: number }>()) !== null;
    if (!replay) {
      log('x402.nonce_reuse_refused', {});
      return { kind: 'payment_required', code: 'payment_invalid', required: required('this authorization was already used; sign a new one') };
    }
  }
  if (!prior) {
    const v = await deps.facilitator.verify(local.payload, req, wire);
    if (!v.isValid) return { kind: 'payment_required', code: 'payment_invalid', required: required(v.invalidReason) };
  }

  // One signed payment asks one question (migration 0016). The first request claims the nonce for its question;
  // the same payment with another question or soul is refused here, before any credit, key or model call, so one
  // 5-cent signature cannot run many answers at once. The same request sent again holds the same claim and goes on.
  await db.prepare('INSERT OR IGNORE INTO x402_nonce_claims (nonce, idem_key, created_at) VALUES (?, ?, ?)').bind(local.nonce, idemKey, deps.now()).run();
  const claim = await db.prepare('SELECT idem_key FROM x402_nonce_claims WHERE nonce = ?').bind(local.nonce).first<{ idem_key: string }>();
  if (!claim || claim.idem_key !== idemKey) {
    log('x402.nonce_claimed_elsewhere', {});
    return { kind: 'payment_required', code: 'payment_invalid', required: required('this authorization was already used for another question; sign a new one') };
  }

  const now = deps.now();
  await ensureShadowKey(db, keyId, handle, now);
  if (!testnet && deps.freeStart) await tryFreeStart(db, keyId, deps.freeStart, now);

  const existing = await db.prepare('SELECT id FROM answers WHERE api_key_id = ? AND idem_key = ?').bind(keyId, idemKey).first<{ id: string }>();
  let creditId: string | null = null;
  const target = testnet ? freeBalanceId(keyId) : buyerBalanceId(keyId);
  if (!existing) {
    creditId = `x402in:${local.nonce}:${crypto.randomUUID().slice(0, 8)}`;
    const credited = await commit(
      db as unknown as Db,
      postStatements({ db: db as unknown as Db, id: creditId, kind: 'x402_in', entries: [{ balanceId: 'ext:x402', amount: -price }, { balanceId: target, amount: price }], now }),
    );
    if (!credited.ok) {
      log('x402.credit_failed', { reason: credited.reason });
      return { kind: 'error', code: 'answer_failed', http: 502, message: "The soul couldn’t answer just now. Nothing was charged. Ask again in a moment." };
    }
  }

  const voidCredit = async () => {
    if (!creditId) return;
    const r = await commit(
      db as unknown as Db,
      postStatements({ db: db as unknown as Db, id: `x402void:${creditId.slice(7)}`, kind: 'x402_void', entries: [{ balanceId: target, amount: -price }, { balanceId: 'ext:x402', amount: price }], now: deps.now() }),
    );
    if (!r.ok) log('x402.void_failed', { reason: r.reason });
  };

  const made = new Set<string>();
  const newId = () => {
    const id = `ans_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    made.add(id);
    return id;
  };
  let result: AskSoulResult;
  try {
    result = await deps.ask({ keyId, idemKey, newId });
  } catch (e) {
    await voidCredit();
    throw e;
  }

  if (!result.ok) {
    await voidCredit();
    const e = result.error;
    if (e.code === 'free_limit' && testnet) {
      return { kind: 'error', code: 'free_limit', http: 402, message: 'On test USDC a wallet gets 5 answers from each soul. Nothing was charged. Ask another soul.' };
    }
    return { kind: 'error', code: e.code, http: e.http, message: e.message };
  }

  const reply = result.reply;
  // Paid from free credit (mainnet free start): the payment is never settled, so the wallet is not charged.
  if (!testnet && reply.status === 'answered' && reply.funding === 'free') {
    await voidCredit();
    return { kind: 'reply', reply: reply as FreeReply };
  }
  const createdHere = made.has(reply.answer_id);
  if (reply.status !== 'answered') {
    // Free outcome: nothing is settled. Our provisional credit was released back by the service, so it is voided.
    await voidCredit();
    return { kind: 'reply', reply };
  }
  // Answered. If this call did not make the answer (a twin or a retry made it), our credit was not used.
  if (!createdHere) await voidCredit();

  // Take the settlement lock, or follow whoever holds it.
  const lock = await db
    .prepare("INSERT OR IGNORE INTO x402_settlements (nonce, network, payer_handle, purpose, ref_id, amount_micro, status, created_at) VALUES (?, ?, ?, 'answer', ?, ?, 'settling', ?)")
    .bind(local.nonce, deps.network.caip2, handle, reply.answer_id, price, deps.now())
    .run();
  if ((lock.meta?.changes ?? 0) === 0) {
    const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    let row = await readSettlement(db, local.nonce);
    for (let i = 0; row && row.status === 'settling' && i < Math.ceil((deps.waitMs ?? 15_000) / 250); i++) {
      await sleep(250);
      row = await readSettlement(db, local.nonce);
    }
    if (row && (row.status === 'settled' || row.status === 'pending') && row.tx_hash && row.ref_id === reply.answer_id) {
      return { kind: 'reply', reply: asPaid(reply), settlement: settlementResponse({ transaction: row.tx_hash, network: row.network, payer: local.payer }) };
    }
    // This call made and captured an answer, but the nonce belongs to another answer: undo the capture, so no
    // seller is credited for money that will never arrive.
    if (createdHere && (!row || row.ref_id !== reply.answer_id)) await reverseCapture(db, reply.answer_id, deps.now());
    if (row && row.status === 'failed') return { kind: 'payment_required', code: 'payment_failed', required: required('settlement failed') };
    return { kind: 'error', code: 'in_progress', http: 409, message: 'Your first try of this question is still running. Nothing was charged twice. Ask again in a moment.' };
  }

  const s = await deps.facilitator.settle(local.payload, req, wire);
  if (s.status === 'settled' || s.status === 'pending') {
    await db.batch([
      db.prepare('UPDATE x402_settlements SET status = ?, tx_hash = ?, settled_at = ? WHERE nonce = ?').bind(s.status, s.transaction, deps.now(), local.nonce),
      db.prepare("UPDATE answers SET payer = 'x402' WHERE id = ?").bind(reply.answer_id),
    ]);
    log('x402.settled', { purpose: 'answer', status: s.status, network: deps.network.caip2 });
    return { kind: 'reply', reply: asPaid(reply), settlement: settlementResponse({ transaction: s.transaction, network: s.network, payer: s.payer }) };
  }

  // Settlement failed after the capture: reverse it and hold the text back.
  await reverseCapture(db, reply.answer_id, deps.now());
  await db.prepare("UPDATE x402_settlements SET status = 'failed', error = ? WHERE nonce = ?").bind(s.errorReason, local.nonce).run();
  log('x402.settle_failed', { reason: s.errorReason });
  return { kind: 'payment_required', code: 'payment_failed', required: required(s.errorReason) };
}

interface CapturedRow {
  soul_id: string;
  funding: 'paid' | 'free' | 'x402';
  price_micro: number;
  seller_micro: number | null;
  house_micro: number | null;
  status: string;
}

/** Undo a capture whose x402 payment never settled. The answer becomes `unpaid` and its text is dropped. */
export async function reverseCapture(db: D1Database, answerId: string, now: number): Promise<boolean> {
  const a = await db
    .prepare('SELECT soul_id, funding, price_micro, seller_micro, house_micro, status FROM answers WHERE id = ?')
    .bind(answerId)
    .first<CapturedRow>();
  if (!a || a.status !== 'answered') return false;
  const d = db as unknown as Db;
  const extra: Stmt[] = [
    d.prepare("UPDATE answers SET status = 'unpaid', answer = NULL WHERE id = ? AND status = 'answered'").bind(answerId),
  ];
  let entries;
  if (a.funding === 'free') {
    entries = [
      { balanceId: 'promo_spent', amount: -a.price_micro },
      { balanceId: 'ext:x402', amount: a.price_micro },
    ];
    extra.push(
      d.prepare('UPDATE stats SET free_tastes = MAX(free_tastes - 1, 0) WHERE id = 1'),
      d.prepare('UPDATE souls SET free_tastes_count = MAX(free_tastes_count - 1, 0) WHERE id = ?').bind(a.soul_id),
    );
  } else {
    const seller = await db.prepare('SELECT seller_balance_id FROM souls WHERE id = ?').bind(a.soul_id).first<{ seller_balance_id: string }>();
    if (!seller) return false;
    const s = a.seller_micro ?? 0;
    const h = a.house_micro ?? 0;
    entries = [{ balanceId: 'ext:x402', amount: s + h }];
    if (s > 0) entries.push({ balanceId: seller.seller_balance_id, amount: -s });
    if (h > 0) entries.push({ balanceId: 'house', amount: -h });
    extra.push(
      d.prepare('UPDATE stats SET paid_answers = MAX(paid_answers - 1, 0), paid_to_souls_micro = MAX(paid_to_souls_micro - ?, 0) WHERE id = 1').bind(s),
      d.prepare('UPDATE souls SET paid_answers_count = MAX(paid_answers_count - 1, 0) WHERE id = ?').bind(a.soul_id),
    );
  }
  const r = await commit(d, postStatements({ db: d, id: `x402void:capture:${answerId}`, kind: 'x402_void', answerId, entries, now, extra }));
  if (!r.ok) log('x402.reverse_failed', { reason: r.reason });
  return r.ok;
}
