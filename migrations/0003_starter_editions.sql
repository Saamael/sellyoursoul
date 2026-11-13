-- 0003_starter_editions.sql: starter editions and the candle reference (task 1.21, design sections 3 and 9d).
-- edition: 1 to 500, the order a free key was handed out. Null on keys started with card credit and on keys after the 500th.
--   Not secret, not derived from the key. It is never logged next to a key, a key hash or a key handle (P61).
-- candle_ref_micro: what the key started with, or its balance after its last top-up if larger (R-Y21).
--   The default is the US$1 grant, so keys minted before this migration keep a sane reference.

ALTER TABLE api_keys ADD COLUMN edition INTEGER CHECK (edition IS NULL OR edition BETWEEN 1 AND 500);
ALTER TABLE api_keys ADD COLUMN candle_ref_micro INTEGER NOT NULL DEFAULT 1000000 CHECK (candle_ref_micro >= 0);

CREATE UNIQUE INDEX api_keys_edition ON api_keys(edition) WHERE edition IS NOT NULL;
