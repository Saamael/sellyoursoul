// Starter editions and the candle (design section 9d, R-Y20, R-Y21; P61, P63).
// Needs migration 0003 (`api_keys.edition`, `api_keys.candle_ref_micro`).

import type { Db, Stmt } from './db.ts';

/** Starter keys are numbered 1 to this. Later keys still mint, with no edition. */
export const EDITION_MAX = 500;
export const EDITION_BUCKET = 'edition:starter';
export const EDITION_DAY = 'all';
/** Default of pi_keys.candle_ref_micro in migration 0003: the US$1 grant. */
export const CANDLE_REF_DEFAULT_MICRO = 1_000_000;

/** SQL for "the number just handed out": the counter row that the bump below moved. */
export function nextEditionExpr(): string {
  return `(SELECT count FROM quotas WHERE bucket = '${EDITION_BUCKET}' AND day = '${EDITION_DAY}')`;
}

/**
 * Two statements, run right after the key row exists. The counter is a `quotas` row with
 * max 500. The first bumps it only while count < max; the second reads `changes()` of that
 * bump, so a key gets a number only when the bump really happened. A batch is one
 * transaction, so a rolled-back mint gives its number back and two mints never share one.
 * Once 500 are out, keys still mint with no edition.
 */
export function editionStatements(db: Db, keyId: string): Stmt[] {
  return [
    db
      .prepare(
        'INSERT INTO quotas (bucket, day, count, max) VALUES (?, ?, 1, ?) ' +
          'ON CONFLICT (bucket, day) DO UPDATE SET count = count + 1 WHERE count < max',
      )
      .bind(EDITION_BUCKET, EDITION_DAY, EDITION_MAX),
    db.prepare(`UPDATE api_keys SET edition = ${nextEditionExpr()} WHERE id = ? AND changes() = 1`).bind(keyId),
  ];
}

/** The reference of a new free key is the grant. Runs in the mint batch after the key row. */
export function candleRefStatement(db: Db, keyId: string, refMicro: number): Stmt {
  return db.prepare('UPDATE api_keys SET candle_ref_micro = ? WHERE id = ?').bind(refMicro, keyId);
}

export type CandleLevel = 'full' | 'half' | 'stub';
export interface Candle {
  level: CandleLevel;
  /** 0 to 100, whole number, rounded down. For the label only; the level is computed from the exact ratio. */
  percent: number;
}

/**
 * balance over reference: full above 60%, half from 20% to 60% (both edges in), stub below 20%.
 * Integer arithmetic, so the edges are exact. A reference of 0 or less reads as an empty candle.
 */
export function candleLevel(balanceMicro: number, refMicro: number): Candle {
  const balance = Number.isFinite(balanceMicro) ? Math.max(0, Math.floor(balanceMicro)) : 0;
  const ref = Number.isFinite(refMicro) ? Math.floor(refMicro) : 0;
  if (ref <= 0) return { level: 'stub', percent: 0 };
  const percent = Math.min(100, Math.floor((balance * 100) / ref));
  const level: CandleLevel = balance * 100 > ref * 60 ? 'full' : balance * 100 >= ref * 20 ? 'half' : 'stub';
  return { level, percent };
}

/** After a top-up: the larger of the current reference and the balance after the top-up. Never lowers it. */
export function candleRefAfterTopup(currentRefMicro: number, balanceAfterMicro: number): number {
  return Math.max(currentRefMicro, balanceAfterMicro);
}
