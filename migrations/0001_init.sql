-- 0001_init.sql: the whole schema of design section 3. Copied from the design; change the design first.
-- Money is integer micro-USD. Model cost is integer nano-USD. D1 enforces foreign keys.
-- FTS5 rows are written by code in the same batch as the chunk rows (no triggers).

-- Money -----------------------------------------------------------------
CREATE TABLE balances (
  id         TEXT PRIMARY KEY,   -- 'buyer:key_...' (paid), 'free:key_...' (free), 'seller:soul_...', 'house','promo_spent','escrow','escrow_free','promo','ext:genesis','ext:x402','ext:stripe'
  kind       TEXT NOT NULL CHECK (kind IN ('buyer','free','seller','house','promo','escrow','external')),
  amount     INTEGER NOT NULL DEFAULT 0,        -- micro-USD
  created_at INTEGER NOT NULL,
  CHECK (kind = 'external' OR amount >= 0)
);
CREATE TABLE postings (
  id TEXT PRIMARY KEY,  -- 'grant:key_...','hold:ans_...','capture:ans_...','release:ans_...','x402:<tx>','topup:top_...','refund:top_...'  (free answers: same ids; the funding is on the answer row)
  kind TEXT NOT NULL CHECK (kind IN ('genesis','grant','hold','capture','release','hold_free','capture_free','release_free','x402','topup','refund','rotate')),
  answer_id TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  posting_id TEXT NOT NULL REFERENCES postings(id),
  balance_id TEXT NOT NULL REFERENCES balances(id),
  amount INTEGER NOT NULL CHECK (amount <> 0), created_at INTEGER NOT NULL
);
CREATE INDEX ledger_by_balance ON ledger_entries(balance_id);
CREATE INDEX ledger_by_posting ON ledger_entries(posting_id);
CREATE TABLE posting_seals (
  posting_id TEXT PRIMARY KEY REFERENCES postings(id),
  entry_count INTEGER NOT NULL CHECK (entry_count >= 2),
  total INTEGER NOT NULL CHECK (total = 0)
);
CREATE TABLE settlements (
  answer_id TEXT PRIMARY KEY,
  outcome TEXT NOT NULL CHECK (outcome IN ('charged','free')),
  posting_id TEXT NOT NULL UNIQUE REFERENCES postings(id), created_at INTEGER NOT NULL
);

-- Souls, versions, chunks ------------------------------------------------
CREATE TABLE souls (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE,
  name TEXT, domain TEXT, tags TEXT NOT NULL DEFAULT '[]', summary TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft','listed','deleting','deleted')),   -- draft: no live version yet
  verification TEXT NOT NULL DEFAULT 'unverified' CHECK (verification IN ('unverified','verified')),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  public  INTEGER NOT NULL DEFAULT 0 CHECK (public IN (0,1)),
  price_micro INTEGER NOT NULL DEFAULT 50000 CHECK (price_micro BETWEEN 20000 AND 200000),
  live_version INTEGER,
  seller_balance_id TEXT NOT NULL UNIQUE REFERENCES balances(id),
  nonce TEXT NOT NULL,                              -- 12 hex chars, fixed per soul version in use (prompt fence)
  paid_answers_count INTEGER NOT NULL DEFAULT 0, free_tastes_count INTEGER NOT NULL DEFAULT 0,   -- paid answers and free tastes, never added together
  paying_buyers INTEGER NOT NULL DEFAULT 0,                 -- distinct paying buyers (rows in soul_payers); the only "popular" signal
  rating_sum INTEGER NOT NULL DEFAULT 0, rating_count INTEGER NOT NULL DEFAULT 0,   -- ratings of paid answers only
  not_covered_count INTEGER NOT NULL DEFAULT 0, needs_context_count INTEGER NOT NULL DEFAULT 0, refused_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX souls_listing ON souls(status, public, is_test);

CREATE TABLE soul_versions (
  soul_id TEXT NOT NULL REFERENCES souls(id), version INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('draft','live','superseded')),
  r2_key TEXT NOT NULL, bytes INTEGER NOT NULL CHECK (bytes <= 750000),
  chunk_count INTEGER NOT NULL CHECK (chunk_count BETWEEN 1 AND 400),
  est_tokens INTEGER NOT NULL, sha256 TEXT NOT NULL,
  intake_json TEXT NOT NULL DEFAULT '[]',           -- IntakeField[] from soul-format.ts
  chunk_hashes TEXT NOT NULL,                       -- {id: sha256}, for changedChunks()
  check_json TEXT,                                  -- Opus check result: scores, tags, summary, suggestions (no findings text)
  quality_score INTEGER, created_at INTEGER NOT NULL, published_at INTEGER,
  PRIMARY KEY (soul_id, version)
);
CREATE TABLE soul_chunks (
  rid INTEGER PRIMARY KEY AUTOINCREMENT,
  soul_id TEXT NOT NULL, version INTEGER NOT NULL, chunk_id TEXT NOT NULL, section TEXT NOT NULL,
  title TEXT NOT NULL, load_when TEXT NOT NULL, applies_to TEXT NOT NULL DEFAULT '',
  links_out TEXT NOT NULL DEFAULT '[]', words INTEGER NOT NULL, est_tokens INTEGER NOT NULL,
  hash TEXT NOT NULL, start_line INTEGER NOT NULL, end_line INTEGER NOT NULL,
  body TEXT NOT NULL,                               -- server side only. Never selected by any route handler outside src/answer/
  UNIQUE (soul_id, version, chunk_id),
  FOREIGN KEY (soul_id, version) REFERENCES soul_versions(soul_id, version) ON DELETE CASCADE
);
-- FTS5, maintained by code in the same batch as the chunk rows (no triggers, doc 01 D5).
CREATE VIRTUAL TABLE chunk_fts USING fts5(head, body, soul_id UNINDEXED, version UNINDEXED, chunk_id UNINDEXED, tokenize = 'unicode61');
CREATE VIRTUAL TABLE soul_fts  USING fts5(name, domain, tags, summary, load_whens, soul_id UNINDEXED, tokenize = 'unicode61');

CREATE TABLE soul_keys (soul_id TEXT PRIMARY KEY REFERENCES souls(id), key_hash TEXT NOT NULL UNIQUE,
  hash_version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE api_keys (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, hash_version INTEGER NOT NULL DEFAULT 1,
  balance_id TEXT NOT NULL UNIQUE REFERENCES balances(id), kind TEXT NOT NULL CHECK (kind IN ('demo','standard')),
  created_at INTEGER NOT NULL, last_used_at INTEGER, revoked_at INTEGER);

-- Model calls and the spend cap ------------------------------------------
CREATE TABLE model_calls (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('pick','answer','check','map')),
  ref_id TEXT, model TEXT NOT NULL, rate_card TEXT NOT NULL, fallback INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL, cache_write_5m_tokens INTEGER NOT NULL DEFAULT 0, cache_write_1h_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL,
  cost_nusd INTEGER NOT NULL CHECK (cost_nusd >= 0), first_token_ms INTEGER, latency_ms INTEGER, stop_reason TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE spend_months (
  month TEXT PRIMARY KEY,                           -- '2026-11' (UTC)
  cap_nusd INTEGER NOT NULL, spent_nusd INTEGER NOT NULL DEFAULT 0, reserved_nusd INTEGER NOT NULL DEFAULT 0,
  fallback_count INTEGER NOT NULL DEFAULT 0, refused_count INTEGER NOT NULL DEFAULT 0,
  CHECK (spent_nusd >= 0 AND reserved_nusd >= 0 AND spent_nusd + reserved_nusd <= cap_nusd)
);
CREATE TABLE spend_reservations (
  id TEXT PRIMARY KEY, month TEXT NOT NULL REFERENCES spend_months(month), nusd INTEGER NOT NULL CHECK (nusd > 0),
  purpose TEXT NOT NULL, created_at INTEGER NOT NULL
);

-- Answers ----------------------------------------------------------------
CREATE TABLE answers (
  id TEXT PRIMARY KEY, soul_id TEXT NOT NULL REFERENCES souls(id), soul_version INTEGER NOT NULL,
  payer TEXT NOT NULL CHECK (payer IN ('credit','x402')),
  api_key_id TEXT REFERENCES api_keys(id), idem_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('web','mcp')),
  status TEXT NOT NULL CHECK (status IN ('pending','answered','not_covered','needs_context','refused','withdrawn','failed','awaiting_settlement','unpaid')),
  price_micro INTEGER NOT NULL CHECK (price_micro > 0), seller_micro INTEGER, house_micro INTEGER,
  funding TEXT NOT NULL DEFAULT 'paid' CHECK (funding IN ('paid','free','x402')),   -- 'free' = a free taste: seller_micro is 0
  model TEXT, chunk_ids TEXT NOT NULL DEFAULT '[]', given_fields TEXT NOT NULL DEFAULT '[]',   -- field names only
  question TEXT, context TEXT, answer TEXT,          -- text, purged after 30 days
  hold_expires_at INTEGER, created_at INTEGER NOT NULL, settled_at INTEGER,
  UNIQUE (api_key_id, idem_key),
  CHECK (funding <> 'free' OR COALESCE(seller_micro, 0) = 0)   -- a table constraint, so it sits after the columns (the design draft had it between two columns)
);
CREATE INDEX answers_pending ON answers(status, hold_expires_at);
CREATE TABLE ratings (answer_id TEXT PRIMARY KEY REFERENCES answers(id),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5), note TEXT CHECK (length(note) <= 500), created_at INTEGER NOT NULL);

-- Payments ---------------------------------------------------------------
CREATE TABLE topups (
  id TEXT PRIMARY KEY,                               -- top_...
  api_key_id TEXT NOT NULL REFERENCES api_keys(id), pack_micro INTEGER NOT NULL CHECK (pack_micro IN (5000000, 10000000, 20000000)),
  stripe_session_id TEXT UNIQUE, status TEXT NOT NULL CHECK (status IN ('created','paid','expired','refunded','disputed')),
  credited_micro INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, paid_at INTEGER
);
CREATE TABLE stripe_events (id TEXT PRIMARY KEY, type TEXT NOT NULL, received_at INTEGER NOT NULL);
CREATE TABLE x402_payments (
  tx_hash TEXT PRIMARY KEY, nonce TEXT NOT NULL UNIQUE, answer_id TEXT NOT NULL, amount_micro INTEGER NOT NULL, created_at INTEGER NOT NULL
);

-- Anti-farming (section 9b) ------------------------------------------------
CREATE TABLE free_taste (            -- answers a free key has taken from one soul; bumped in the free hold batch
  key_id TEXT NOT NULL REFERENCES api_keys(id), soul_id TEXT NOT NULL REFERENCES souls(id),
  count INTEGER NOT NULL CHECK (count <= 5), PRIMARY KEY (key_id, soul_id)
);
CREATE TABLE soul_payers (           -- distinct paying buyers per soul; written once at the first paid capture
  soul_id TEXT NOT NULL REFERENCES souls(id),
  payer_id TEXT NOT NULL,            -- 'key_...' handle, or 'x402:' + HMAC(KEY_PEPPER, lower-cased payer address)
  first_paid_at INTEGER NOT NULL, PRIMARY KEY (soul_id, payer_id)
);

-- Limits and stats -------------------------------------------------------
CREATE TABLE quotas (bucket TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL, max INTEGER NOT NULL,
  CHECK (count <= max), PRIMARY KEY (bucket, day));
CREATE TABLE stats (id INTEGER PRIMARY KEY CHECK (id = 1), paid_answers INTEGER NOT NULL DEFAULT 0, free_tastes INTEGER NOT NULL DEFAULT 0, paid_to_souls_micro INTEGER NOT NULL DEFAULT 0);
INSERT INTO stats (id) VALUES (1);
INSERT INTO balances (id, kind, amount, created_at) VALUES
  ('ext:genesis','external',0,0), ('ext:x402','external',0,0), ('ext:stripe','external',0,0),
  ('house','house',0,0), ('promo_spent','house',0,0), ('escrow','escrow',0,0), ('escrow_free','escrow',0,0), ('promo','promo',0,0);
