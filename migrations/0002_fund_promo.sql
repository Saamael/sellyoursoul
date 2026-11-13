-- 0002_fund_promo.sql: fund the free-credit pool once, with one sealed posting ext:genesis -> promo.
-- Pool size: US$500 = 500,000,000 micro-USD (requirements Q-L1). The posting id makes a second run fail on the primary key.
-- Runs in the migration, so preview and production start with the same pool. Demo souls are seeded by a script, not here.

INSERT INTO postings (id, kind, answer_id, created_at)
VALUES ('genesis:promo', 'genesis', NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000);

INSERT INTO ledger_entries (posting_id, balance_id, amount, created_at) VALUES
  ('genesis:promo', 'ext:genesis', -500000000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('genesis:promo', 'promo',        500000000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);

UPDATE balances SET amount = amount - 500000000 WHERE id = 'ext:genesis';
UPDATE balances SET amount = amount + 500000000 WHERE id = 'promo';

INSERT INTO posting_seals (posting_id, entry_count, total)
SELECT posting_id, COUNT(*), SUM(amount) FROM ledger_entries WHERE posting_id = 'genesis:promo' GROUP BY posting_id;
