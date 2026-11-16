-- 0010_gift_candles.sql: the per-soul free-answer limit becomes a property of the key (gift candles).
--
-- A gift candle is a key the founder mints by hand (POST /api/admin/keys/gift) for an early expert: more free credit
-- from the same promo pool, and its own limit of free answers per soul. A regular free key keeps 5.
--
-- 1. api_keys.per_soul_max: free answers this key may take from one soul. Every existing key and every key the public
--    doors mint gets the default, 5. Only the founder's gift route writes another value (5 to 100).
-- 2. free_taste keeps its database guard, now against the key's own limit: the row carries per_soul_max (copied from
--    the key in the free hold batch) and CHECK (count <= per_soul_max). SQLite cannot change a CHECK in place, so the
--    table is rebuilt with foreign keys deferred (as 0004 did for postings). Existing rows keep their counts and get 5.

ALTER TABLE api_keys ADD COLUMN per_soul_max INTEGER NOT NULL DEFAULT 5 CHECK (per_soul_max BETWEEN 5 AND 100);

PRAGMA defer_foreign_keys = true;

CREATE TABLE free_taste_new (        -- answers a free key has taken from one soul; bumped in the free hold batch
  key_id TEXT NOT NULL REFERENCES api_keys(id), soul_id TEXT NOT NULL REFERENCES souls(id),
  count INTEGER NOT NULL,
  per_soul_max INTEGER NOT NULL DEFAULT 5 CHECK (per_soul_max BETWEEN 5 AND 100),
  CHECK (count <= per_soul_max),
  PRIMARY KEY (key_id, soul_id)
);
INSERT INTO free_taste_new (key_id, soul_id, count, per_soul_max) SELECT key_id, soul_id, count, 5 FROM free_taste;
DROP TABLE free_taste;
ALTER TABLE free_taste_new RENAME TO free_taste;

PRAGMA defer_foreign_keys = false;
