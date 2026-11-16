// D1 error strings the ledger maps to reasons (docs/backend/spikes/S5-d1-batch.md).
// Match on the middle part, never the whole string. The CHECK text is the whole expression,
// so a change to a CHECK in a migration changes the string; the worker test runs every entry
// against the migrated schema.

export type LedgerFailure =
  | 'not_enough_credit' // a balance would go negative
  | 'free_limit' // free_taste CHECK (count <= per_soul_max), migration 0010
  | 'unbalanced' // seal CHECK: entries do not sum to 0, or fewer than 2
  | 'already_posted' // postings.id exists: an idempotent replay
  | 'already_settled' // settlements primary key: the answer was settled before
  | 'idem_replay' // answers (api_key_id, idem_key) exists: return the stored reply
  | 'answer_exists'; // answers.id exists

export const ERROR_FRAGMENTS: ReadonlyArray<readonly [LedgerFailure, string]> = [
  ['not_enough_credit', "CHECK constraint failed: kind = 'external' OR amount >= 0"],
  ['free_limit', 'CHECK constraint failed: count <= per_soul_max'],
  ['unbalanced', 'CHECK constraint failed: total = 0'],
  ['unbalanced', 'CHECK constraint failed: entry_count >= 2'],
  ['already_posted', 'UNIQUE constraint failed: postings.id'],
  ['already_settled', 'UNIQUE constraint failed: settlements.answer_id'],
  ['idem_replay', 'UNIQUE constraint failed: answers.api_key_id, answers.idem_key'],
  ['answer_exists', 'UNIQUE constraint failed: answers.id'],
];

function messages(e: unknown): string[] {
  const out: string[] = [];
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur instanceof Error; i++) {
    out.push(cur.message);
    cur = cur.cause;
  }
  return out;
}

/** The reason for a batch failure, or null when the error is not one the ledger knows. */
export function classify(e: unknown): LedgerFailure | null {
  const all = messages(e);
  for (const [reason, fragment] of ERROR_FRAGMENTS) {
    if (all.some((m) => m.includes(fragment))) return reason;
  }
  return null;
}
