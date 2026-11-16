// Demo mint: one batch of quota bump, the paid balance `buyer:<keyId>`, the free balance
// `free:<keyId>`, the key row and a `grant` posting that credits the FREE balance only
// (design section 9, P44). Free credit never lands in the paid balance.
//
// The route passes the real ledger: `mintDemoKey({ ..., ledger: grantLedger })` with
// `grantLedger` from src/ledger/service.ts. Tests may pass a stub.
//
// The limits, all in the same batch, so any full one rolls everything back:
//   mark:<hash>     a device mark the page sent: DEVICE_MARK_MAX_DESKTOP or _PHONE keys per 30-day window
//   mint:<hash>     1 key per network per UTC day
//   browserday      the ceiling for everyone per UTC day (BROWSER_KEYS_PER_DAY), when the route passes one
//   the promo pool
// The same batch writes one key_origins row (src/keys/origin.ts) that the farming watch reads.

import { generateKey, newHandle } from './codec.ts';
import type { Db, Stmt } from './db.ts';
import { CANDLE_REF_DEFAULT_MICRO, candleRefStatement, EDITION_MAX, editionStatements } from './edition.ts';
import { AGENT_WINDOW_MS } from './agent-mint.ts';
import { hashIp, hashScoped, type KeyHasher } from './hash.ts';
import { originMark, originNet } from './origin.ts';
import { quotaBump, quotaBumpPeriod, utcDay } from './quota.ts';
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
  /** The device mark the page sent (`d:` or `m:` + 64 hex), already checked by the route. Null or absent: no mark limit. */
  deviceMark?: string | null;
  /** request.cf.asn, for the key_origins row. */
  asn?: number | null;
  /** Free browser keys for everyone per UTC day. Absent: no daily ceiling. 0 switches free browser keys off. */
  maxBrowserPerDay?: number;
}

/** Approved spec: 1 free key per IP hash per day. */
export const DEMO_KEYS_PER_IP_PER_DAY = 1;
/** Free keys per desktop device mark per 30-day window. */
export const DEVICE_MARK_MAX_DESKTOP = 2;
/** Free keys per phone or tablet device mark per 30-day window. Higher: phones of one model give one mark. */
export const DEVICE_MARK_MAX_PHONE = 6;
/** BROWSER_KEYS_PER_DAY when it is not set. */
export const BROWSER_KEYS_PER_DAY_DEFAULT = 50;
/** A device mark as the page sends it. */
export const DEVICE_MARK_RE = /^[dm]:[0-9a-f]{64}$/;
export { EDITION_MAX };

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
  | { ok: false; reason: 'device_has_key'; error: 'candle_device' }
  | { ok: false; reason: 'limit_reached'; error: 'quota_full' }
  | { ok: false; reason: 'day_full' | 'off'; error: 'candles_paused' }
  | { ok: false; reason: 'pool_empty'; error: 'promo_empty' };

/** Refusals the farming watch counts per UTC day, as `refused:<kind>` rows in `quotas`. */
export type RefusalKind = 'hosting' | 'mark' | 'day' | 'network';

/**
 * Adds 1 to today's `refused:<kind>` counter. It runs on its own, after the refusal is decided, never in a mint
 * batch. A failure here is swallowed: a counter must never turn a refusal into an error.
 */
export async function countRefusal(db: Db, kind: RefusalKind, now: Date): Promise<void> {
  try {
    await db
      .prepare(
        'INSERT INTO quotas (bucket, day, count, max) VALUES (?, ?, 1, 1000000000) ' +
          'ON CONFLICT (bucket, day) DO UPDATE SET count = count + 1',
      )
      .bind(`refused:${kind}`, utcDay(now))
      .run();
  } catch {
    /* counting is best effort */
  }
}

/** The kind a refused mint counts as, or null when it is not one the watch counts. */
export function refusalKindOf(error: string): RefusalKind | null {
  if (error === 'candle_device') return 'mark';
  if (error === 'quota_full') return 'network';
  if (error === 'candles_paused') return 'day';
  if (error === 'candle_vpn') return 'hosting';
  return null;
}

/**
 * Mints one demo API key. The returned `apiKey` is the only place the key appears.
 * Turnstile and rate limits run in the route before this call.
 */
export async function mintDemoKey(a: MintArgs): Promise<MintResult> {
  const perDay = a.maxBrowserPerDay;
  if (perDay !== undefined && (!Number.isInteger(perDay) || perDay < 1)) return { ok: false, reason: 'off', error: 'candles_paused' };
  const keyId = newHandle('key');
  const paidBalanceId = `buyer:${keyId}`;
  const freeBalanceId = `free:${keyId}`;
  const apiKey = generateKey('sak');
  const nowMs = a.now.getTime();
  const ipHash = await hashIp(a.ipSalt, a.ip, a.now);
  const insertKey = await apiKeyInsert(a.db, a.hasher, { keyId, balanceId: paidBalanceId, kind: 'demo', canonicalKey: apiKey, now: nowMs });
  const max = a.maxPerDay ?? DEMO_KEYS_PER_IP_PER_DAY;
  const withEdition = a.edition ?? true;
  const bucket = `mint:${ipHash}`;
  const window = `w${Math.floor(nowMs / AGENT_WINDOW_MS)}`;
  const mark = a.deviceMark && DEVICE_MARK_RE.test(a.deviceMark) ? a.deviceMark : null;
  const markMax = mark?.startsWith('m:') ? DEVICE_MARK_MAX_PHONE : DEVICE_MARK_MAX_DESKTOP;
  const markBucket = mark ? `mark:${await hashScoped(a.ipSalt, `mark|${mark}|${window}`)}` : null;
  const dayBucket = 'browserday';
  const origin = a.db
    .prepare("INSERT INTO key_origins (key_id, door, net, mark, asn, created_at) VALUES (?, 'browser', ?, ?, ?, ?)")
    .bind(keyId, await originNet(a.ipSalt, a.ip), mark ? await originMark(a.ipSalt, mark) : null, a.asn ?? null, nowMs);
  const statements: Stmt[] = [
    // The limits first: each fails the batch when it is full.
    ...(markBucket ? [quotaBumpPeriod(a.db, markBucket, window, markMax)] : []),
    quotaBump(a.db, bucket, a.now, max),
    ...(perDay !== undefined ? [quotaBumpPeriod(a.db, dayBucket, utcDay(a.now), perDay)] : []),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(paidBalanceId, nowMs),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId, nowMs),
    insertKey,
    origin,
    ...(withEdition ? editionStatements(a.db, keyId) : []),
    // The column default is the US$1 grant, so only another grant size needs its own reference.
    ...(withEdition && a.grantMicro !== CANDLE_REF_DEFAULT_MICRO ? [candleRefStatement(a.db, keyId, a.grantMicro)] : []),
    // The grant goes to the free balance. Never to buyer:<keyId> (P44).
    ...a.ledger.grantStatements({ db: a.db, keyId, balanceId: freeBalanceId, amountMicro: a.grantMicro, now: nowMs }),
  ];
  try {
    await a.db.batch(statements);
  } catch {
    // The batch rolled back as a whole: no key row, no balance, no posting.
    // Tell the causes apart, narrowest first: the device, the network, the day for everyone, then the promo pool.
    const count = async (b: string, period: string): Promise<number> =>
      (await a.db.prepare('SELECT count FROM quotas WHERE bucket = ? AND day = ?').bind(b, period).first<{ count: number }>())?.count ?? 0;
    if (markBucket && (await count(markBucket, window)) >= markMax) return { ok: false, reason: 'device_has_key', error: 'candle_device' };
    if ((await count(bucket, utcDay(a.now))) >= max) return { ok: false, reason: 'limit_reached', error: 'quota_full' };
    if (perDay !== undefined && (await count(dayBucket, utcDay(a.now))) >= perDay) return { ok: false, reason: 'day_full', error: 'candles_paused' };
    const pool = await a.db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>();
    if (!pool || pool.amount < a.grantMicro) return { ok: false, reason: 'pool_empty', error: 'promo_empty' };
    throw new Error('Demo mint failed for a reason that is none of its limits and not the promo pool.');
  }
  let edition: number | null = null;
  if (withEdition) {
    const row = await a.db.prepare('SELECT edition FROM api_keys WHERE id = ?').bind(keyId).first<{ edition: number | null }>();
    edition = row?.edition ?? null;
  }
  return { ok: true, keyId, balanceId: freeBalanceId, freeBalanceId, paidBalanceId, apiKey, edition };
}
