-- 0005_payments.sql: crypto and PayPal money in, seller money out (PAYMENTS.md).
-- 0004 is reserved for ratings routing (tasks.md 2.10). Money stays integer micro-USD; 1 micro-USD = 1 USDC base unit.
--
-- 1. postings.kind gains the kinds this file's flows post. SQLite cannot change a CHECK in place, so the table is
--    rebuilt with foreign keys deferred to the end of the migration (Cloudflare D1's documented way).
-- 2. External balances for the new rails.
-- 3. x402 settlements (one row per signed payment nonce), credit top-ups, provider webhook events.
-- 4. Seller payout addresses, tax-form status (status only, never the form or a tax number), payouts.
-- 5. Frozen keys (a disputed top-up freezes the key's paid credit).

PRAGMA defer_foreign_keys = true;

CREATE TABLE postings_new (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('genesis','grant','hold','capture','release','hold_free','capture_free','release_free','x402','topup','refund','rotate','x402_in','x402_void','payout','payout_return','adjust')),
  answer_id TEXT, created_at INTEGER NOT NULL
);
INSERT INTO postings_new (id, kind, answer_id, created_at) SELECT id, kind, answer_id, created_at FROM postings;
DROP TABLE postings;
ALTER TABLE postings_new RENAME TO postings;

PRAGMA defer_foreign_keys = false;

INSERT INTO balances (id, kind, amount, created_at) VALUES
  ('ext:usdc', 'external', 0, 0),     -- USDC top-ups (signed or plain transfer) and crypto refunds
  ('ext:paypal', 'external', 0, 0),   -- PayPal top-ups, refunds and disputes
  ('ext:payout', 'external', 0, 0),   -- USDC sent to sellers from the LLC wallet
  ('ext:adjust', 'external', 0, 0);   -- manual corrections by the founder, each with a reason in payment_events

-- x402: one row per signed authorization nonce. The row is the lock that lets only one request settle a payment.
CREATE TABLE x402_settlements (
  nonce TEXT PRIMARY KEY,                           -- the EIP-3009 nonce, lower-case 0x + 64 hex
  network TEXT NOT NULL,                            -- CAIP-2, e.g. eip155:8453
  payer_handle TEXT NOT NULL,                       -- 'x402:' + HMAC(KEY_PEPPER, network + lower-case payer address); never the address
  purpose TEXT NOT NULL CHECK (purpose IN ('answer','topup')),
  ref_id TEXT NOT NULL,                             -- answer id or top-up id
  amount_micro INTEGER NOT NULL CHECK (amount_micro > 0),
  status TEXT NOT NULL CHECK (status IN ('settling','settled','pending','failed')),
  tx_hash TEXT UNIQUE,
  error TEXT,                                       -- facilitator error code only
  created_at INTEGER NOT NULL, settled_at INTEGER
);
CREATE INDEX x402_settlements_status ON x402_settlements(status, created_at);

-- Credit top-ups from people. The old Stripe-shaped `topups` table stays unused.
CREATE TABLE credit_topups (
  id TEXT PRIMARY KEY,                              -- top_...
  api_key_id TEXT NOT NULL REFERENCES api_keys(id),
  method TEXT NOT NULL CHECK (method IN ('usdc_signed','usdc_transfer','paypal','coinbase_checkout')),
  network TEXT,                                     -- CAIP-2 for crypto methods
  amount_micro INTEGER NOT NULL CHECK (amount_micro BETWEEN 1000000 AND 1000000000),   -- what we asked for (US$1 to US$1,000)
  expect_micro INTEGER,                             -- usdc_transfer: the exact amount to send (amount plus a unique tail under 1 cent)
  status TEXT NOT NULL CHECK (status IN ('open','paid','expired','review','refunded','disputed','failed')),
  provider_ref TEXT UNIQUE,                         -- PayPal order id, checkout id
  capture_ref TEXT UNIQUE,                          -- PayPal capture id (refunds and disputes name it)
  tx_hash TEXT UNIQUE,                              -- onchain transfer, when there is one
  paid_micro INTEGER NOT NULL DEFAULT 0,            -- what arrived
  credited_micro INTEGER NOT NULL DEFAULT 0,        -- what the ledger credited
  refunded_micro INTEGER NOT NULL DEFAULT 0,
  note TEXT,                                        -- a code for review cases (underpaid, overpaid, late), never free text from a payer
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, paid_at INTEGER
);
CREATE INDEX credit_topups_key ON credit_topups(api_key_id, created_at);
-- Two open transfer top-ups can never ask for the same exact amount on the same network: the amount is the binding.
CREATE UNIQUE INDEX credit_topups_open_amount ON credit_topups(network, expect_micro) WHERE status = 'open' AND method = 'usdc_transfer';

-- Webhook and admin events, kept once. A resend with the same provider and event id changes nothing.
CREATE TABLE payment_events (
  provider TEXT NOT NULL,                           -- 'paypal', 'admin', 'coinbase'
  event_id TEXT NOT NULL,
  type TEXT NOT NULL,
  ref_id TEXT,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (provider, event_id)
);

-- Seller side ---------------------------------------------------------------
CREATE TABLE payout_methods (
  soul_id TEXT PRIMARY KEY REFERENCES souls(id),
  kind TEXT NOT NULL CHECK (kind IN ('usdc_base')),
  address TEXT NOT NULL CHECK (length(address) = 42 AND substr(address, 1, 2) = '0x'),
  active_from INTEGER NOT NULL,                     -- set time + 7 days; a payout never goes to an address before this
  created_at INTEGER NOT NULL
);
CREATE TABLE tax_profiles (
  soul_id TEXT PRIMARY KEY REFERENCES souls(id),
  form TEXT NOT NULL CHECK (form IN ('w9','w8ben','w8bene')),
  status TEXT NOT NULL CHECK (status IN ('received','rejected')),
  received_at INTEGER NOT NULL                      -- the form itself lives outside this database
);
CREATE TABLE payouts (
  id TEXT PRIMARY KEY,                              -- pay_...
  soul_id TEXT NOT NULL REFERENCES souls(id),
  amount_micro INTEGER NOT NULL CHECK (amount_micro > 0),
  address TEXT NOT NULL,
  network TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent','returned')),
  tx_hash TEXT NOT NULL UNIQUE,
  period TEXT NOT NULL,                             -- '2026-11'
  created_at INTEGER NOT NULL
);
CREATE INDEX payouts_soul ON payouts(soul_id, created_at);

ALTER TABLE api_keys ADD COLUMN frozen_at INTEGER;
ALTER TABLE api_keys ADD COLUMN frozen_reason TEXT CHECK (frozen_reason IS NULL OR frozen_reason IN ('dispute','refund','fraud'));
