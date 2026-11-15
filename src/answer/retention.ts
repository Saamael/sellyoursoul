// How long answer text is kept (requirements R-S7): 30 days, then it is deleted.
//
// The row stays: its id, the soul, the outcome, the price and the split are the receipt, and the ledger points
// at it. Only the text goes: `answer` (the stored reply), and `question` and `context`, which today's code never
// fills but which the table has. A repeat of the same request after that finds no text and answers
// `replay_expired` (src/answer/service.ts), which is correct: the retry window is two minutes, not a month.
//
// Runs from the hourly tick of the cron. It works in slices so one run never rewrites a large part of the table.

export const ANSWER_TEXT_DAYS = 30;
const DAY_MS = 86_400_000;

/** Deletes the text of answers older than 30 days. Returns how many rows lost their text. */
export async function purgeOldAnswerText(a: { db: D1Database; now: number; limit?: number }): Promise<number> {
  const before = a.now - ANSWER_TEXT_DAYS * DAY_MS;
  const res = await a.db
    .prepare(
      `UPDATE answers SET question = NULL, context = NULL, answer = NULL
       WHERE id IN (
         SELECT id FROM answers
         WHERE created_at < ?1 AND status <> 'pending'
           AND (answer IS NOT NULL OR question IS NOT NULL OR context IS NOT NULL)
         LIMIT ?2)`,
    )
    .bind(before, a.limit ?? 500)
    .run();
  return res.meta?.changes ?? 0;
}
