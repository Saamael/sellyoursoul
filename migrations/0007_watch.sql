-- 0007_watch.sql: the farming watch (src/watch/). 0006 is the candle checks (key_origins).
--
-- 1. Where a soul was uploaded from and where each question came from, as scrambled network values only
--    (src/keys/origin.ts). Rows are deleted after 90 days. No raw address is stored anywhere.
-- 2. Alerts the watch raises for the founder, and what was done about each.
-- 3. Two switches on a soul the founder (or the watch, for the first one) can set:
--    payout_hold_at: earnings stay in the ledger but nothing is paid out while it is set.
--    blocked_at:     the soul answers nothing and is not listed while it is set.
-- No foreign keys on the new tables: they are side records, written after the fact, and must never make a
-- money batch or a delete fail.

CREATE TABLE soul_origins (
  soul_id TEXT PRIMARY KEY,
  net TEXT NOT NULL,                 -- originNet(IP_SALT, uploader's address)
  created_at INTEGER NOT NULL
);
CREATE INDEX soul_origins_net ON soul_origins(net);

CREATE TABLE answer_origins (
  answer_id TEXT PRIMARY KEY,
  soul_id TEXT NOT NULL,
  key_id TEXT NOT NULL,
  net TEXT NOT NULL,                 -- originNet(IP_SALT, asker's address)
  created_at INTEGER NOT NULL
);
CREATE INDEX answer_origins_soul ON answer_origins(soul_id, created_at);
CREATE INDEX answer_origins_created ON answer_origins(created_at);

CREATE TABLE watch_alerts (
  id TEXT PRIMARY KEY,               -- wal_...
  subject_kind TEXT NOT NULL CHECK (subject_kind IN ('soul','place','site')),
  subject_id TEXT NOT NULL,          -- soul id, 'net:<16 hex>' or 'mark:<16 hex>', or 'candles'
  rule TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('watch','hold')),
  facts TEXT NOT NULL DEFAULT '{}',  -- JSON: counts and ids only, never a question, an answer or an address
  status TEXT NOT NULL CHECK (status IN ('open','cleared','actioned')),
  auto_action TEXT,                  -- 'payouts_held' when the watch set the hold itself
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  resolved_at INTEGER,
  notified_at INTEGER
);
-- One open alert per subject and rule: a later scan updates it instead of adding another.
CREATE UNIQUE INDEX watch_alerts_open ON watch_alerts(subject_kind, subject_id, rule) WHERE status = 'open';
CREATE INDEX watch_alerts_status ON watch_alerts(status, updated_at);

CREATE TABLE watch_state (k TEXT PRIMARY KEY, v INTEGER NOT NULL);

ALTER TABLE souls ADD COLUMN payout_hold_at INTEGER;
ALTER TABLE souls ADD COLUMN payout_hold_reason TEXT;   -- 'watch:<rule>' or 'founder'
ALTER TABLE souls ADD COLUMN blocked_at INTEGER;

-- The watch reads answers by time.
CREATE INDEX answers_created ON answers(created_at);
