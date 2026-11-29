-- 0014_kotsu_act1.sql: Google identity verification ($5 starter credit + payout unlock)
-- and persistent D1 anti-Sybil / diff-hash throttling for `kotsu(action="verify_draft")`.

CREATE TABLE IF NOT EXISTS google_identities (
  google_sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  api_key_id TEXT NOT NULL REFERENCES api_keys(id),
  starter_credit_granted INTEGER NOT NULL DEFAULT 0 CHECK (starter_credit_granted IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS google_identities_by_key ON google_identities(api_key_id);

CREATE TABLE IF NOT EXISTS draft_verify_throttle (
  key_id TEXT NOT NULL,
  soul_id TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  query_count INTEGER NOT NULL DEFAULT 0,
  diff_hashes_json TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (key_id, soul_id)
);
