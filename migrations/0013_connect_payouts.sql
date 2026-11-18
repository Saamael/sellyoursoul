-- 0013_connect_payouts.sql: sellers in the US can be paid to a bank account through Stripe Connect (PAYMENTS.md, flow D).
--
-- 1. payout_methods.kind gains 'stripe_connect', and such a row has no address. SQLite cannot change a CHECK in
--    place, so the table is rebuilt with foreign keys deferred (as 0004 and 0012 did). Every row is kept.
-- 2. stripe_accounts: one Stripe connected account per soul. We keep its id, its country, whether it was made with a
--    live key, and whether Stripe says it can be paid. Never a name, a bank detail or a tax number: those live at Stripe.
-- 3. payouts: which method sent it, and the fee taken from the seller. For a Stripe payout, tx_hash holds the Stripe
--    transfer id (tr_...), address the connected account id and network the word 'stripe'; amount_micro is what left
--    the seller's balance (the transfer plus the fee), so paid_out still adds up with lifetime earnings.
--    At most one Stripe payout per soul per month: Stripe bills each paid account once a month.
--
-- Nothing here turns bank payouts on: that needs 'stripe_connect' in PAYOUT_METHODS and a Stripe key.

PRAGMA defer_foreign_keys = true;

CREATE TABLE payout_methods_new (
  soul_id TEXT PRIMARY KEY REFERENCES souls(id),
  kind TEXT NOT NULL CHECK (kind IN ('usdc_base','stripe_connect')),
  address TEXT CHECK (
    (kind = 'usdc_base' AND address IS NOT NULL AND length(address) = 42 AND substr(address, 1, 2) = '0x')
    OR (kind = 'stripe_connect' AND address IS NULL)
  ),
  active_from INTEGER NOT NULL,                     -- set time + 7 days; a payout never goes out by this method before this
  created_at INTEGER NOT NULL
);
INSERT INTO payout_methods_new (soul_id, kind, address, active_from, created_at)
  SELECT soul_id, kind, address, active_from, created_at FROM payout_methods;
DROP TABLE payout_methods;
ALTER TABLE payout_methods_new RENAME TO payout_methods;

PRAGMA defer_foreign_keys = false;

CREATE TABLE stripe_accounts (
  soul_id TEXT PRIMARY KEY REFERENCES souls(id),
  account_id TEXT NOT NULL UNIQUE,                  -- acct_...
  livemode INTEGER NOT NULL CHECK (livemode IN (0, 1)),
  country TEXT NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0 CHECK (ready IN (0, 1)),            -- Stripe says transfers and bank payouts are on
  details_submitted INTEGER NOT NULL DEFAULT 0 CHECK (details_submitted IN (0, 1)),
  checked_at INTEGER,                               -- when we last asked Stripe
  created_at INTEGER NOT NULL
);

ALTER TABLE payouts ADD COLUMN method TEXT NOT NULL DEFAULT 'usdc_base' CHECK (method IN ('usdc_base','stripe_connect'));
ALTER TABLE payouts ADD COLUMN fee_micro INTEGER NOT NULL DEFAULT 0 CHECK (fee_micro >= 0);
CREATE UNIQUE INDEX payouts_stripe_period ON payouts(soul_id, period) WHERE method = 'stripe_connect';
