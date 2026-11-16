// Gift candles: a key the founder mints by hand for an early expert (POST /api/admin/keys/gift).
//
// A gift candle is free credit in every way the site knows (design sections 9 and 9b): the credit sits in
// `free:<keyId>`, comes from the same `promo` pool as every free key, and answers funded from it run through the
// existing free hold and capture, which pay the soul 0. It differs from a public free key in three ways only:
//   - the amount: US$1 to US$50, chosen by the founder;
//   - its per-soul limit of free answers: 5 to 100, chosen by the founder (`api_keys.per_soul_max`, migration 0010;
//     the free_taste CHECK holds it in the database);
//   - it takes no public door's limit (no per-network, per-device or per-day slot), no starter edition number and
//     no key_origins row: it was handed out by the founder, not taken from the site.
//
// One batch: both balances, the key row, its limit and candle reference, and the `gift:<idemKey>` posting. A
// request id used before, or a pool that cannot cover the amount, rolls the whole batch back.

import { generateKey, newHandle } from './codec.ts';
import type { Db, Stmt } from './db.ts';
import { candleRefStatement } from './edition.ts';
import type { KeyHasher } from './hash.ts';
import { apiKeyInsert } from './store.ts';
import { giftPostingId, giftStatements } from '../ledger/service.ts';

export const GIFT_MIN_CENTS = 100;
export const GIFT_MAX_CENTS = 5000;
export const GIFT_PER_SOUL_MIN = 5;
export const GIFT_PER_SOUL_MAX = 100;
/** The founder's request id: 8 to 64 letters, digits, underscores or hyphens. It becomes part of a posting id. */
export const GIFT_IDEM_RE = /^[A-Za-z0-9_-]{8,64}$/;

export const centsToMicro = (cents: number): number => cents * 10_000;

export interface GiftArgs {
  db: Db;
  hasher: KeyHasher;
  idemKey: string;
  amountMicro: number;
  perSoulMax: number;
  now: number;
}

export type GiftResult =
  | { ok: true; keyId: string; apiKey: string; amountMicro: number; perSoulMax: number }
  | { ok: false; reason: 'idem_used' }
  | { ok: false; reason: 'pool_short'; poolMicro: number };

export async function mintGiftKey(a: GiftArgs): Promise<GiftResult> {
  if (!GIFT_IDEM_RE.test(a.idemKey)) throw new RangeError('gift request id has the wrong shape');
  if (!Number.isSafeInteger(a.amountMicro) || a.amountMicro < centsToMicro(GIFT_MIN_CENTS) || a.amountMicro > centsToMicro(GIFT_MAX_CENTS)) {
    throw new RangeError('gift amount out of range');
  }
  if (!Number.isInteger(a.perSoulMax) || a.perSoulMax < GIFT_PER_SOUL_MIN || a.perSoulMax > GIFT_PER_SOUL_MAX) {
    throw new RangeError('gift per-soul limit out of range');
  }

  const keyId = newHandle('key');
  const paidBalanceId = `buyer:${keyId}`;
  const freeBalanceId = `free:${keyId}`;
  const apiKey = generateKey('sak');
  const insertKey = await apiKeyInsert(a.db, a.hasher, { keyId, balanceId: paidBalanceId, kind: 'demo', canonicalKey: apiKey, now: a.now });

  const statements: Stmt[] = [
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(paidBalanceId, a.now),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId, a.now),
    insertKey,
    a.db.prepare('UPDATE api_keys SET per_soul_max = ? WHERE id = ?').bind(a.perSoulMax, keyId),
    // The candle is full at the gift, not at the US$1 of a public free key.
    candleRefStatement(a.db, keyId, a.amountMicro),
    // Free credit only, never buyer:<keyId> (P44).
    ...giftStatements({ db: a.db, idemKey: a.idemKey, keyId, amountMicro: a.amountMicro, now: a.now }),
  ];

  try {
    await a.db.batch(statements);
  } catch {
    // The batch rolled back as a whole: no key row, no balance, no posting. A request id used before first.
    const used = await a.db.prepare('SELECT 1 AS x FROM postings WHERE id = ?').bind(giftPostingId(a.idemKey)).first<{ x: number }>();
    if (used) return { ok: false, reason: 'idem_used' };
    const pool = (await a.db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>())?.amount ?? 0;
    if (pool < a.amountMicro) return { ok: false, reason: 'pool_short', poolMicro: pool };
    throw new Error('Gift mint failed for a reason that is neither a used request id nor the promo pool.');
  }
  return { ok: true, keyId, apiKey, amountMicro: a.amountMicro, perSoulMax: a.perSoulMax };
}
