// The one write primitive for money. One posting = one batch(): the posting row, each entry with
// its balance UPDATE, the seal row, then extra statements. Every rule is a CHECK that rolls the
// whole batch back (design 6.3). Nothing here updates or deletes ledger_entries, postings or posting_seals.

import type { Db, Stmt } from '../keys/db.ts';
import { classify, type LedgerFailure } from './errors.ts';

export type PostingKind =
  | 'genesis'
  | 'grant'
  | 'hold'
  | 'capture'
  | 'release'
  | 'hold_free'
  | 'capture_free'
  | 'release_free'
  | 'x402'
  | 'topup'
  | 'refund'
  | 'rotate'
  | 'x402_in'
  | 'x402_void'
  | 'payout'
  | 'payout_return'
  | 'adjust';

export interface Entry {
  balanceId: string;
  /** Signed micro-USD, non-zero. Negative takes money out of the balance. */
  amount: number;
}

export interface PostArgs {
  db: Db;
  /** Deterministic id, e.g. `hold:<answer id>`. A second post with the same id changes nothing. */
  id: string;
  kind: PostingKind;
  answerId?: string | null;
  entries: Entry[];
  now: number;
  /** Statements that must commit or roll back with the posting, after the seal. */
  extra?: Stmt[];
}

export type PostResult = { ok: true } | { ok: false; reason: LedgerFailure };

export function postStatements(a: PostArgs): Stmt[] {
  for (const e of a.entries) {
    if (!Number.isSafeInteger(e.amount) || e.amount === 0) throw new RangeError('entry amounts are non-zero integers');
  }
  const { db } = a;
  const stmts: Stmt[] = [
    db.prepare('INSERT INTO postings (id, kind, answer_id, created_at) VALUES (?, ?, ?, ?)').bind(a.id, a.kind, a.answerId ?? null, a.now),
  ];
  for (const e of a.entries) {
    stmts.push(
      db.prepare('INSERT INTO ledger_entries (posting_id, balance_id, amount, created_at) VALUES (?, ?, ?, ?)').bind(a.id, e.balanceId, e.amount, a.now),
      db.prepare('UPDATE balances SET amount = amount + ? WHERE id = ?').bind(e.amount, e.balanceId),
    );
  }
  stmts.push(
    db
      .prepare(
        'INSERT INTO posting_seals (posting_id, entry_count, total) SELECT posting_id, COUNT(*), SUM(amount) FROM ledger_entries WHERE posting_id = ? GROUP BY posting_id',
      )
      .bind(a.id),
  );
  if (a.extra) stmts.push(...a.extra);
  return stmts;
}

/** Commit one posting. Known failures come back as a reason; anything else is rethrown. */
export async function post(a: PostArgs): Promise<PostResult> {
  return commit(a.db, postStatements(a));
}

export async function commit(db: Db, statements: Stmt[]): Promise<PostResult> {
  try {
    await db.batch(statements);
    return { ok: true };
  } catch (e) {
    const reason = classify(e);
    if (reason === null) throw e;
    return { ok: false, reason };
  }
}
