// Demo mint: one batch of quota bump, the paid balance `buyer:<keyId>`, the free balance
// `free:<keyId>`, the key row and a `grant` posting that credits the FREE balance only
// (design section 9, P44). Free credit never lands in the paid balance.
//
// The route passes the real ledger: `mintDemoKey({ ..., ledger: grantLedger })` with
// `grantLedger` from src/ledger/service.ts. Tests may pass a stub.

import { generateKey, newHandle } from './codec.ts';
import type { Db, Stmt } from './db.ts';
import { hashIp, type KeyHasher } from './hash.ts';
import { quotaBump, utcDay } from './quota.ts';
import { apiKeyInsert } from './store.ts';

export interface GrantLedger {
  /**
   * Statements that move `amountMicro` from the promo balance to `balanceId` as a
   * balanced `grant:<keyId>` posting. They run inside the mint batch. They must
   * fail (and so roll the batch back) when the promo pool cannot cover the grant.
   */
  grantStatements(args: { db: Db; keyId: string; balanceId: string; amountMicro: number; now: number }): Stmt[];
}

export interface MintArgs {
  db: Db;
  hasher: KeyHasher;
  ledger: GrantLedger;
  ipSalt: string;
  ip: string;
  now: Date;
  /** Keys per IP-hash per day. Default 1 (approved spec). src/config.ts has no such var. */
  maxPerDay?: number;
  /** Free credit in micro-USD. */
  grantMicro: number;
  /**
   * Give the key an edition number (1 to 500, from a counter in `quotas`). Off by default:
   * it needs the `api_keys.edition` column, which migration 0001 does not have yet.
   */
  edition?: boolean;
}

/** Approved spec: 1 free key per IP hash per day. */
export const DEMO_KEYS_PER_IP_PER_DAY = 1;
/** Starter keys are numbered 1 to this. Later keys still mint, with no edition. */
export const EDITION_MAX = 500;

export type MintResult =
  | {
      ok: true;
      keyId: string;
      /** Where the grant landed: `free:<keyId>`. Same as `freeBalanceId`. */
      balanceId: string;
      freeBalanceId: string;
      /** `buyer:<keyId>`, the paid balance. It starts at 0 and is also `api_keys.balance_id`. */
      paidBalanceId: string;
      apiKey: string;
      /** 1 to 500 when `edition` is on and the counter has not run out, otherwise null. */
      edition: number | null;
    }
  // `error` is the row of the table in src/http/errors.ts.
  | { ok: false; reason: 'limit_reached'; error: 'quota_full' }
  | { ok: false; reason: 'pool_empty'; error: 'promo_empty' };

/**
 * Mints one demo API key. The returned `apiKey` is the only place the key appears.
 * Turnstile and rate limits run in the route before this call.
 */
export async function mintDemoKey(a: MintArgs): Promise<MintResult> {
  const keyId = newHandle('key');
  const paidBalanceId = `buyer:${keyId}`;
  const freeBalanceId = `free:${keyId}`;
  const apiKey = generateKey('sak');
  const nowMs = a.now.getTime();
  const ipHash = await hashIp(a.ipSalt, a.ip, a.now);
  const insertKey = await apiKeyInsert(a.db, a.hasher, { keyId, balanceId: paidBalanceId, kind: 'demo', canonicalKey: apiKey, now: nowMs });
  const max = a.maxPerDay ?? DEMO_KEYS_PER_IP_PER_DAY;
  const bucket = `mint:${ipHash}`;
  const statements: Stmt[] = [
    quotaBump(a.db, bucket, a.now, max),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(paidBalanceId, nowMs),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId, nowMs),
    insertKey,
    ...(a.edition ? editionStatements(a.db, keyId) : []),
    // The grant goes to the free balance. Never to buyer:<keyId> (P44).
    ...a.ledger.grantStatements({ db: a.db, keyId, balanceId: freeBalanceId, amountMicro: a.grantMicro, now: nowMs }),
  ];
  try {
    await a.db.batch(statements);
  } catch {
    // The batch rolled back as a whole: no key row, no balance, no posting.
    // Tell the two causes apart: a full daily quota first, then a short promo pool.
    const q = await a.db
      .prepare('SELECT count FROM quotas WHERE bucket = ? AND day = ?')
      .bind(bucket, utcDay(a.now))
      .first<{ count: number }>();
    if (q && q.count >= max) return { ok: false, reason: 'limit_reached', error: 'quota_full' };
    const pool = await a.db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>();
    if (!pool || pool.amount < a.grantMicro) return { ok: false, reason: 'pool_empty', error: 'promo_empty' };
    throw new Error('Demo mint failed for a reason that is neither the daily limit nor the promo pool.');
  }
  let edition: number | null = null;
  if (a.edition) {
    const row = await a.db.prepare('SELECT edition FROM api_keys WHERE id = ?').bind(keyId).first<{ edition: number | null }>();
    edition = row?.edition ?? null;
  }
  return { ok: true, keyId, balanceId: freeBalanceId, freeBalanceId, paidBalanceId, apiKey, edition };
}

const EDITION_BUCKET = 'edition:starter';
const EDITION_DAY = 'all';

/**
 * Two statements, run right after the key row exists. The counter is a `quotas` row with
 * max 500. The first statement bumps it only while count < max; the second reads
 * `changes()` of that bump, so a key gets a number only when the bump really happened,
 * and two concurrent mints never share one. Once 500 are out, keys still mint with no edition.
 */
function editionStatements(db: Db, keyId: string): Stmt[] {
  return [
    db
      .prepare(
        'INSERT INTO quotas (bucket, day, count, max) VALUES (?, ?, 1, ?) ' +
          'ON CONFLICT (bucket, day) DO UPDATE SET count = count + 1 WHERE count < max',
      )
      .bind(EDITION_BUCKET, EDITION_DAY, EDITION_MAX),
    db
      .prepare('UPDATE api_keys SET edition = (SELECT count FROM quotas WHERE bucket = ? AND day = ?) WHERE id = ? AND changes() = 1')
      .bind(EDITION_BUCKET, EDITION_DAY, keyId),
  ];
}
