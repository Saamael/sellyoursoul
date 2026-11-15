// Daily quota helper over the D1 `quotas` table (bucket, day, count, max, CHECK count <= max).

import type { Db, Stmt } from './db.ts';

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * A statement that adds 1 to a bucket for the day. When the bucket is full the
 * CHECK constraint fails, so inside a batch the whole batch rolls back. Put it
 * first in any batch that creates something.
 */
export function quotaBump(db: Db, bucket: string, now: Date, max: number): Stmt {
  return db
    .prepare(
      'INSERT INTO quotas (bucket, day, count, max) VALUES (?, ?, 1, ?) ' +
        'ON CONFLICT (bucket, day) DO UPDATE SET count = count + 1',
    )
    .bind(bucket, utcDay(now), max);
}

/**
 * The same as `quotaBump` for a period that is not a day: `period` is any label, such as a 30-day window number
 * or a date. Unlike `quotaBump`, the row takes the caller's `max` on every bump, so a limit that is raised or
 * lowered in the settings applies from the next request, not from the next period.
 */
export function quotaBumpPeriod(db: Db, bucket: string, period: string, max: number): Stmt {
  return db
    .prepare(
      'INSERT INTO quotas (bucket, day, count, max) VALUES (?, ?, 1, ?) ' +
        'ON CONFLICT (bucket, day) DO UPDATE SET count = count + 1, max = excluded.max',
    )
    .bind(bucket, period, max);
}

/** Gives one slot back for the day, never below zero. For a slot that was taken for work we then failed to do. */
export async function giveBackQuota(db: Db, bucket: string, now: Date): Promise<void> {
  await db.prepare('UPDATE quotas SET count = count - 1 WHERE bucket = ? AND day = ? AND count > 0').bind(bucket, utcDay(now)).run();
}

/** Stand-alone take: true when a slot was taken, false when the bucket is full. */
export async function takeQuota(db: Db, bucket: string, now: Date, max: number): Promise<boolean> {
  try {
    await db.batch([quotaBump(db, bucket, now, max)]);
    return true;
  } catch {
    return false;
  }
}
