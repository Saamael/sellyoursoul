// Ledger service: grant, and hold / capture / release for paid and free funding (design 6.3, 9, 9b).
// Topup, x402 and rotate come later and use `post()` the same way.
//
// Free credit is its own money (R-Y12 to R-Y14):
// - `free:<key>` is credited only by `grant` (from `promo`) and `release_free`.
// - A free capture moves `escrow_free` to `promo_spent`. It has no seller entry and no house entry.
// - A free hold bumps `free_taste` (CHECK count <= per_soul_max, the key's own limit: 5 for every public free key,
//   5 to 100 for a founder's gift candle); a free release gives the taste back.
// - A paid capture writes `soul_payers`; a free capture never does.

import type { Db, Stmt } from '../keys/db.ts';
import type { GrantLedger } from '../keys/mint.ts';
import { commit, postStatements, type Entry, type PostResult } from './post.ts';
import type { LedgerFailure } from './errors.ts';
import { split } from './split.ts';

/** Free answers per soul for a key the public doors mint (`api_keys.per_soul_max` default, migration 0010). */
export const FREE_TASTES_PER_SOUL = 5;
export const HOLD_TTL_MS = 5 * 60 * 1000;

export const buyerBalanceId = (keyId: string) => `buyer:${keyId}`;
export const freeBalanceId = (keyId: string) => `free:${keyId}`;

export type Funding = 'paid' | 'free';

function requirePositiveInt(n: number, what: string): void {
  if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`${what} must be a positive integer`);
}

// ---- grant ---------------------------------------------------------------

/** Statements of the balanced `grant:<keyId>` posting: `promo` -n, `balanceId` +n. Fails when promo is short. */
export function grantStatements(a: { db: Db; keyId: string; balanceId: string; amountMicro: number; now: number }): Stmt[] {
  requirePositiveInt(a.amountMicro, 'grant amount');
  return postStatements({
    db: a.db,
    id: `grant:${a.keyId}`,
    kind: 'grant',
    entries: [
      { balanceId: 'promo', amount: -a.amountMicro },
      { balanceId: a.balanceId, amount: a.amountMicro },
    ],
    now: a.now,
  });
}

export const giftPostingId = (idemKey: string) => `gift:${idemKey}`;

/**
 * Statements of a founder's gift candle (POST /api/admin/keys/gift): `promo` -n, `free:<keyId>` +n, kind `grant`,
 * so it is free credit under every rule of section 9b. The posting id is `gift:<idemKey>`: a second gift with the
 * same request id fails on the postings primary key and rolls its whole batch back. Fails when promo is short.
 */
export function giftStatements(a: { db: Db; idemKey: string; keyId: string; amountMicro: number; now: number }): Stmt[] {
  requirePositiveInt(a.amountMicro, 'gift amount');
  return postStatements({
    db: a.db,
    id: giftPostingId(a.idemKey),
    kind: 'grant',
    entries: [
      { balanceId: 'promo', amount: -a.amountMicro },
      { balanceId: freeBalanceId(a.keyId), amount: a.amountMicro },
    ],
    now: a.now,
  });
}

/** The `GrantLedger` that `mintDemoKey` takes (src/keys/mint.ts). */
export const grantLedger: GrantLedger = { grantStatements };

export function grant(a: { db: Db; keyId: string; balanceId: string; amountMicro: number; now: number }): Promise<PostResult> {
  return commit(a.db, grantStatements(a));
}

// ---- funding choice ---------------------------------------------------------

export type FundingChoice = { ok: true; funding: Funding } | { ok: false; reason: 'free_limit' | 'no_credit' };

async function balanceOf(db: Db, id: string): Promise<number> {
  const row = await db.prepare('SELECT amount FROM balances WHERE id = ?').bind(id).first<{ amount: number }>();
  return row?.amount ?? 0;
}

/** Free answers this key may take from one soul: `api_keys.per_soul_max`, 5 unless the key is a gift candle. */
export async function perSoulMaxOf(db: Db, keyId: string): Promise<number> {
  const row = await db.prepare('SELECT per_soul_max FROM api_keys WHERE id = ?').bind(keyId).first<{ per_soul_max: number }>();
  return row?.per_soul_max ?? FREE_TASTES_PER_SOUL;
}

/**
 * Made once, before the hold, from a read of both balances (design 6.3).
 * Free credit first while the key has it and fewer tastes from this soul than its per-soul limit; otherwise paid credit.
 */
export async function chooseFunding(a: { db: Db; keyId: string; soulId: string; priceMicro: number }): Promise<FundingChoice> {
  const [free, paid, taste, max] = [
    await balanceOf(a.db, freeBalanceId(a.keyId)),
    await balanceOf(a.db, buyerBalanceId(a.keyId)),
    await a.db.prepare('SELECT count FROM free_taste WHERE key_id = ? AND soul_id = ?').bind(a.keyId, a.soulId).first<{ count: number }>(),
    await perSoulMaxOf(a.db, a.keyId),
  ];
  const tastes = taste?.count ?? 0;
  const freeCovers = free >= a.priceMicro;
  if (freeCovers && tastes < max) return { ok: true, funding: 'free' };
  if (paid >= a.priceMicro) return { ok: true, funding: 'paid' };
  if (freeCovers) return { ok: false, reason: 'free_limit' };
  return { ok: false, reason: 'no_credit' };
}

// ---- hold ------------------------------------------------------------------

export interface HoldArgs {
  db: Db;
  answerId: string;
  keyId: string;
  soulId: string;
  soulVersion: number;
  idemKey: string;
  channel: 'web' | 'mcp';
  priceMicro: number;
  funding: Funding;
  now: number;
  ttlMs?: number;
}

export type HoldResult = { ok: true } | { ok: false; reason: LedgerFailure };

/**
 * Paid: `buyer:<key>` -p, `escrow` +p. Free: `free:<key>` -p, `escrow_free` +p, `free_taste` +1.
 * Both insert the pending answer row. A short balance, a taste over the key's per-soul limit or a repeated idem key
 * rolls the batch back.
 */
export async function hold(a: HoldArgs): Promise<HoldResult> {
  requirePositiveInt(a.priceMicro, 'price');
  const free = a.funding === 'free';
  const extra: Stmt[] = [
    a.db
      .prepare(
        "INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, funding, hold_expires_at, created_at) VALUES (?, ?, ?, 'credit', ?, ?, ?, 'pending', ?, ?, ?, ?)",
      )
      .bind(a.answerId, a.soulId, a.soulVersion, a.keyId, a.idemKey, a.channel, a.priceMicro, a.funding, a.now + (a.ttlMs ?? HOLD_TTL_MS), a.now),
  ];
  if (free) {
    extra.push(
      a.db
        // The row carries the key's own limit, read in this statement; the table CHECK (count <= per_soul_max) is the
        // guard. A key with no row gives NULL, which the NOT NULL column refuses, so no taste is ever unguarded.
        .prepare(
          'INSERT INTO free_taste (key_id, soul_id, count, per_soul_max) VALUES (?, ?, 1, (SELECT per_soul_max FROM api_keys WHERE id = ?)) ' +
            'ON CONFLICT (key_id, soul_id) DO UPDATE SET count = count + 1',
        )
        .bind(a.keyId, a.soulId, a.keyId),
    );
  }
  const entries: Entry[] = [
    { balanceId: free ? freeBalanceId(a.keyId) : buyerBalanceId(a.keyId), amount: -a.priceMicro },
    { balanceId: free ? 'escrow_free' : 'escrow', amount: a.priceMicro },
  ];
  return commit(
    a.db,
    postStatements({ db: a.db, id: `hold:${a.answerId}`, kind: free ? 'hold_free' : 'hold', answerId: a.answerId, entries, now: a.now, extra }),
  );
}

// ---- capture and release ---------------------------------------------------

interface PendingAnswer {
  id: string;
  soul_id: string;
  api_key_id: string | null;
  price_micro: number;
  funding: 'paid' | 'free' | 'x402';
  status: string;
}

export type SettleResult = { ok: true } | { ok: false; reason: LedgerFailure | 'no_answer' | 'not_pending' };

async function readAnswer(db: Db, answerId: string): Promise<PendingAnswer | null> {
  return db
    .prepare('SELECT id, soul_id, api_key_id, price_micro, funding, status FROM answers WHERE id = ?')
    .bind(answerId)
    .first<PendingAnswer>();
}

/** Delivered and billable. Paid: escrow to seller and house. Free: escrow_free to promo_spent, seller gets 0. */
export async function capture(a: { db: Db; answerId: string; now: number; extra?: Stmt[] }): Promise<SettleResult> {
  const ans = await readAnswer(a.db, a.answerId);
  if (!ans) return { ok: false, reason: 'no_answer' };
  if (ans.status !== 'pending') return { ok: false, reason: 'not_pending' };
  if (ans.funding === 'x402') throw new Error('x402 answers settle through the x402 posting');
  const { db } = a;
  const p = ans.price_micro;
  const postingId = `capture:${ans.id}`;
  const settle = db.prepare("INSERT INTO settlements (answer_id, outcome, posting_id, created_at) VALUES (?, 'charged', ?, ?)").bind(ans.id, postingId, a.now);
  const answerRow = (seller: number, house: number) =>
    db
      .prepare("UPDATE answers SET status = 'answered', seller_micro = ?, house_micro = ?, settled_at = ? WHERE id = ? AND status = 'pending'")
      .bind(seller, house, a.now, ans.id);

  if (ans.funding === 'free') {
    const extra = [
      settle,
      answerRow(0, 0),
      db.prepare('UPDATE souls SET free_tastes_count = free_tastes_count + 1 WHERE id = ?').bind(ans.soul_id),
      db.prepare('UPDATE stats SET free_tastes = free_tastes + 1 WHERE id = 1'),
      ...(a.extra ?? []),
    ];
    const entries: Entry[] = [
      { balanceId: 'escrow_free', amount: -p },
      { balanceId: 'promo_spent', amount: p },
    ];
    return commit(db, postStatements({ db, id: postingId, kind: 'capture_free', answerId: ans.id, entries, now: a.now, extra }));
  }

  const seller = await db.prepare('SELECT seller_balance_id FROM souls WHERE id = ?').bind(ans.soul_id).first<{ seller_balance_id: string }>();
  if (!seller) return { ok: false, reason: 'no_answer' };
  const { seller: s, house: h } = split(p);
  const entries: Entry[] = [{ balanceId: 'escrow', amount: -p }];
  if (s > 0) entries.push({ balanceId: seller.seller_balance_id, amount: s });
  if (h > 0) entries.push({ balanceId: 'house', amount: h });
  const extra: Stmt[] = [
    settle,
    answerRow(s, h),
    db.prepare('UPDATE stats SET paid_answers = paid_answers + 1, paid_to_souls_micro = paid_to_souls_micro + ? WHERE id = 1').bind(s),
    db.prepare('UPDATE souls SET paid_answers_count = paid_answers_count + 1 WHERE id = ?').bind(ans.soul_id),
    // paying_buyers moves only when the next statement really added a row (changes() = 0 after an ignored insert).
    db.prepare('INSERT OR IGNORE INTO soul_payers (soul_id, payer_id, first_paid_at) VALUES (?, ?, ?)').bind(ans.soul_id, ans.api_key_id, a.now),
    db.prepare('UPDATE souls SET paying_buyers = paying_buyers + 1 WHERE id = ? AND changes() = 1').bind(ans.soul_id),
    ...(a.extra ?? []),
  ];
  return commit(db, postStatements({ db, id: postingId, kind: 'capture', answerId: ans.id, entries, now: a.now, extra }));
}

export type ReleaseStatus = 'not_covered' | 'needs_context' | 'refused' | 'withdrawn' | 'failed' | 'unpaid';

/** Anything but a delivered, billable answer: the hold goes back, the settlement is `free`, and a free taste is returned. */
export async function release(a: { db: Db; answerId: string; now: number; status?: ReleaseStatus; extra?: Stmt[] }): Promise<SettleResult> {
  const ans = await readAnswer(a.db, a.answerId);
  if (!ans) return { ok: false, reason: 'no_answer' };
  if (ans.status !== 'pending') return { ok: false, reason: 'not_pending' };
  if (ans.funding === 'x402') throw new Error('x402 answers have no hold to release');
  const { db } = a;
  const free = ans.funding === 'free';
  const postingId = `release:${ans.id}`;
  const p = ans.price_micro;
  const extra: Stmt[] = [
    db.prepare("INSERT INTO settlements (answer_id, outcome, posting_id, created_at) VALUES (?, 'free', ?, ?)").bind(ans.id, postingId, a.now),
    db.prepare("UPDATE answers SET status = ?, settled_at = ? WHERE id = ? AND status = 'pending'").bind(a.status ?? 'failed', a.now, ans.id),
  ];
  if (free) {
    extra.push(db.prepare('UPDATE free_taste SET count = count - 1 WHERE key_id = ? AND soul_id = ? AND count > 0').bind(ans.api_key_id, ans.soul_id));
  }
  extra.push(...(a.extra ?? []));
  const entries: Entry[] = free
    ? [
        { balanceId: 'escrow_free', amount: -p },
        { balanceId: freeBalanceId(String(ans.api_key_id)), amount: p },
      ]
    : [
        { balanceId: 'escrow', amount: -p },
        { balanceId: buyerBalanceId(String(ans.api_key_id)), amount: p },
      ];
  return commit(db, postStatements({ db, id: postingId, kind: free ? 'release_free' : 'release', answerId: ans.id, entries, now: a.now, extra }));
}

interface ListingStmt extends Stmt {
  bind(...values: unknown[]): ListingStmt;
  all<T>(): Promise<{ results: T[] }>;
}
/** A `Db` whose statements can list rows. D1Database satisfies it. */
export interface ListingDb extends Db {
  prepare(sql: string): ListingStmt;
}

/** The minute cron: release every pending answer past `hold_expires_at`. Returns how many were released. */
export async function sweepExpired(a: { db: ListingDb; now: number; limit?: number }): Promise<number> {
  const rows = await a.db
    .prepare('SELECT id FROM answers WHERE status = ? AND hold_expires_at <= ? ORDER BY hold_expires_at LIMIT ?')
    .bind('pending', a.now, a.limit ?? 50)
    .all<{ id: string }>();
  let n = 0;
  for (const r of rows.results) {
    const res = await release({ db: a.db, answerId: r.id, now: a.now, status: 'failed' });
    if (res.ok) n++;
  }
  return n;
}
