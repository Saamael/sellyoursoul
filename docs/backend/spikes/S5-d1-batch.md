# S5: D1 batch semantics

Date: 2026-11-13. Task 1.4. Test: `test/worker/spike-batch.test.ts` (8 tests, all pass).

Scope: local D1 only (workerd through `@cloudflare/vitest-plugin`, Wrangler 4.162.0). The remote run is not done: builders may not touch the Cloudflare account. The lead repeats it after the preview D1 exists (`npx vitest run test/worker/spike-batch.test.ts` cannot reach remote, so run the same statements with `wrangler d1 execute sys-preview --remote`, or tell me and I will add a script). Task 1.8 appends the model latency numbers to this note.

## Result

| # | Question | Answer (local) |
|---|---|---|
| 1 | Does a CHECK failure mid-batch roll back everything? | Yes. Earlier UPDATEs and a later INSERT in the same `batch()` leave no trace. `batch()` rejects with the error. |
| 2 | The seal trick (`INSERT INTO posting_seals ... SELECT posting_id, COUNT(*), SUM(amount) FROM ledger_entries WHERE posting_id = ? GROUP BY posting_id`) | Works. Entries summing to something other than 0 fail `total = 0`; a lone entry fails `entry_count >= 2`. Posting, entries and balance updates all roll back. A balanced posting commits. Re-sending the same posting id fails on the primary key, so a replay changes nothing. |
| 3 | Foreign key to a missing balance | Fails with `FOREIGN KEY constraint failed` and rolls the batch back. `PRAGMA foreign_keys` is 1: enforcement is on by default. |
| 4 | FTS5 insert inside a batch | Rolls back with the batch: a later UNIQUE failure leaves no row in the base table and none in the FTS5 table. `bm25()` ranking and `DELETE FROM fts WHERE chunk_id = ?` (UNINDEXED column) both work inside `batch()`. |
| 5 | Spend-cap CHECK (`spent + reserved <= cap`) | A reservation past the cap fails the UPDATE; the row is unchanged. |
| 6 | Error strings | See below. |
| 7 | Triggers in a migration | `CREATE TRIGGER` works, fires, and its writes roll back with a failed batch. We still use no triggers (design 3). |

## Error strings to map

Every message starts with `D1_ERROR: ` and ends with `: SQLITE_CONSTRAINT (extended: <code>)`. The constraint text is in the middle. Match on the middle part and the extended code, never on the whole string.

| Failure | Middle part | Extended code |
|---|---|---|
| CHECK | `CHECK constraint failed: <the CHECK expression>` | `SQLITE_CONSTRAINT_CHECK` |
| UNIQUE | `UNIQUE constraint failed: <table>.<column>` | `SQLITE_CONSTRAINT_UNIQUE` |
| Primary key | `UNIQUE constraint failed: <table>.<column>` | `SQLITE_CONSTRAINT_PRIMARYKEY` |
| Foreign key | `FOREIGN KEY constraint failed` (no table or column) | `SQLITE_CONSTRAINT_FOREIGNKEY` |
| NOT NULL | `NOT NULL constraint failed: <table>.<column>` (not captured: see the note on TEXT keys) | `SQLITE_CONSTRAINT_NOTNULL` |

Mapping rules for the ledger and spend code:

- `CHECK constraint failed: kind = 'external' OR amount >= 0` means a balance would go negative: answer `not_enough_credit`.
- `CHECK constraint failed: spent >= 0 AND reserved >= 0 AND spent + reserved <= cap` means the monthly cap: use the fall-back model, then `answer_failed`.
- `UNIQUE constraint failed: postings.id` means the posting was already made: treat it as done (idempotent replay).
- `UNIQUE constraint failed: answers.api_key_id, answers.idem_key` means a replay of the same ask: return the stored reply.
- The CHECK text is the whole expression, so changing a CHECK in a migration changes the string. Keep the strings in one map in `src/ledger/` and cover them with a test that runs against the migrated schema.
- Which CHECK fires first follows the column order of the table (the lone-entry test named `entry_count >= 2`, not `total = 0`). Do not rely on the order for two failures at once.

## Notes for other owners

- A `TEXT PRIMARY KEY` column without `NOT NULL` accepts NULL in SQLite (the test inserted a NULL id into a table declared `id TEXT PRIMARY KEY`). Ids in design section 3 are always set by code, so this is harmless, but a missing id would not fail loudly. Request to the design owner: add `NOT NULL` to the TEXT primary keys. Migration 0001 follows the design as written for now.
- `batch()` runs as one transaction. Statements run in order, so a seal statement must come after its entries.
- Error strings carry table and column names only, never row values, so they are safe to log as a class.
