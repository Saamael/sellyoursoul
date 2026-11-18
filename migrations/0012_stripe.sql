-- 0012_stripe.sql: card top-ups through Stripe Checkout (PAYMENTS.md, flow C).
--
-- 1. credit_topups.method gains 'stripe'. SQLite cannot change a CHECK in place, so the table is rebuilt with
--    foreign keys deferred to the end of the migration (the same way 0004 rebuilt postings). Every row and both
--    indexes are kept. For a Stripe top-up, provider_ref is the Checkout Session id (cs_...) and capture_ref is
--    the PaymentIntent id (pi_...), which is what a refund or a dispute names.
-- 2. No new balance: 'ext:stripe', the external balance card money comes in from, exists since 0001.
--    The Stripe-shaped `topups` and `stripe_events` tables of 0001 stay unused: card top-ups live in
--    credit_topups and payment_events with every other way to add credit.
--
-- Nothing here turns Stripe on: that needs STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and 'stripe' in TOPUP_METHODS.

PRAGMA defer_foreign_keys = true;

CREATE TABLE credit_topups_new (
  id TEXT PRIMARY KEY,                              -- top_...
  api_key_id TEXT NOT NULL REFERENCES api_keys(id),
  method TEXT NOT NULL CHECK (method IN ('usdc_signed','usdc_transfer','paypal','coinbase_checkout','stripe')),
  network TEXT,                                     -- CAIP-2 for crypto methods
  amount_micro INTEGER NOT NULL CHECK (amount_micro BETWEEN 1000000 AND 1000000000),   -- what we asked for (US$1 to US$1,000)
  expect_micro INTEGER,                             -- usdc_transfer: the exact amount to send (amount plus a unique tail under 1 cent)
  status TEXT NOT NULL CHECK (status IN ('open','paid','expired','review','refunded','disputed','failed')),
  provider_ref TEXT UNIQUE,                         -- Stripe Checkout Session id, PayPal order id
  capture_ref TEXT UNIQUE,                          -- Stripe PaymentIntent id, PayPal capture id (refunds and disputes name it)
  tx_hash TEXT UNIQUE,                              -- onchain transfer, when there is one
  paid_micro INTEGER NOT NULL DEFAULT 0,            -- what arrived
  credited_micro INTEGER NOT NULL DEFAULT 0,        -- what the ledger credited
  refunded_micro INTEGER NOT NULL DEFAULT 0,
  note TEXT,                                        -- a code for review cases (underpaid, overpaid, late), never free text from a payer
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, paid_at INTEGER
);
INSERT INTO credit_topups_new (id, api_key_id, method, network, amount_micro, expect_micro, status, provider_ref, capture_ref, tx_hash, paid_micro, credited_micro, refunded_micro, note, created_at, expires_at, paid_at)
  SELECT id, api_key_id, method, network, amount_micro, expect_micro, status, provider_ref, capture_ref, tx_hash, paid_micro, credited_micro, refunded_micro, note, created_at, expires_at, paid_at FROM credit_topups;
DROP TABLE credit_topups;
ALTER TABLE credit_topups_new RENAME TO credit_topups;
CREATE INDEX credit_topups_key ON credit_topups(api_key_id, created_at);
CREATE UNIQUE INDEX credit_topups_open_amount ON credit_topups(network, expect_micro) WHERE status = 'open' AND method = 'usdc_transfer';

PRAGMA defer_foreign_keys = false;
