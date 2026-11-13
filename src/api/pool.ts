// GET /api/pool (R-Y22, design section 9d): how many free keys are left, from the same promo
// balance the mint spends. No key, edition list or buyer data. Cached 5 seconds.
// The route lines and the per-IP rate limit live in src/index.ts / src/api/keys.ts (owned by 1.14).

import type { Db } from '../keys/db.ts';
import { EDITION_MAX } from '../keys/edition.ts';
import { json } from '../http/respond.ts';

/** One free key is US$1. */
export const FREE_KEY_MICRO = 1_000_000;
export const POOL_CACHE_SECONDS = 5;

export interface PoolBody {
  free_keys_left: number;
  total: number;
}

/** floor(promo balance / 1,000,000), never below 0. */
export async function freeKeysLeft(db: Db): Promise<number> {
  const row = await db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>();
  const amount = row?.amount ?? 0;
  return Math.max(0, Math.floor(amount / FREE_KEY_MICRO));
}

export async function poolBody(db: Db): Promise<PoolBody> {
  return { free_keys_left: await freeKeysLeft(db), total: EDITION_MAX };
}

// A short memo per isolate, on top of the HTTP cache header, so a burst reads D1 once.
let memo: { at: number; body: PoolBody; db: Db } | null = null;

/** Handler for GET /api/pool. `now` is a number of ms; pass it in tests. */
export async function poolHandler(db: Db, now: number = Date.now()): Promise<Response> {
  if (!memo || memo.db !== db || now - memo.at >= POOL_CACHE_SECONDS * 1000 || now < memo.at) {
    memo = { at: now, body: await poolBody(db), db };
  }
  const res = json(memo.body);
  res.headers.set('Cache-Control', `public, max-age=${POOL_CACHE_SECONDS}`);
  return res;
}

/** For tests. */
export function resetPoolCache(): void {
  memo = null;
}
