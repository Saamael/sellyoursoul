// Demo mint: one batch of quota bump, buyer balance, key row and a `grant` posting.
//
// The grant posting belongs to the ledger (task 1.9). Until it lands, callers pass
// a `GrantLedger`; tests pass a stub. Wiring the real ledger is one line in the
// route (task 1.11): `mintDemoKey({ ..., ledger: realLedger })`.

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
}

/** Approved spec: 1 free key per IP hash per day. */
export const DEMO_KEYS_PER_IP_PER_DAY = 1;

export type MintResult =
  | { ok: true; keyId: string; balanceId: string; apiKey: string }
  // `error` is the row of the table in src/http/errors.ts.
  | { ok: false; reason: 'limit_reached'; error: 'quota_full' }
  | { ok: false; reason: 'pool_empty'; error: 'promo_empty' };

/**
 * Mints one demo API key. The returned `apiKey` is the only place the key appears.
 * Turnstile and rate limits run in the route before this call.
 */
export async function mintDemoKey(a: MintArgs): Promise<MintResult> {
  const keyId = newHandle('key');
  const balanceId = `buyer:${keyId}`;
  const apiKey = generateKey('sak');
  const nowMs = a.now.getTime();
  const ipHash = await hashIp(a.ipSalt, a.ip, a.now);
  const insertKey = await apiKeyInsert(a.db, a.hasher, { keyId, balanceId, kind: 'demo', canonicalKey: apiKey, now: nowMs });
  const max = a.maxPerDay ?? DEMO_KEYS_PER_IP_PER_DAY;
  const bucket = `mint:${ipHash}`;
  const statements: Stmt[] = [
    quotaBump(a.db, bucket, a.now, max),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(balanceId, nowMs),
    insertKey,
    ...a.ledger.grantStatements({ db: a.db, keyId, balanceId, amountMicro: a.grantMicro, now: nowMs }),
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
  return { ok: true, keyId, balanceId, apiKey };
}
