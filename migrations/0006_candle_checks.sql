-- Where each free key came from, as scrambled values only (src/keys/origin.ts). One row per minted key, written in
-- the mint batch on both doors. Read by the farming watch. Rows are deleted after ORIGIN_KEEP_DAYS.
CREATE TABLE key_origins (
  key_id TEXT PRIMARY KEY REFERENCES api_keys(id),
  door TEXT NOT NULL CHECK (door IN ('browser','agent')),
  net TEXT NOT NULL,          -- originNet(IP_SALT, ip)
  mark TEXT,                  -- originMark(IP_SALT, device_mark), NULL when none was sent or DEVICE_MARK is off
  asn INTEGER,                -- request.cf.asn, NULL when unknown
  created_at INTEGER NOT NULL
);
CREATE INDEX key_origins_net ON key_origins(net);
CREATE INDEX key_origins_mark ON key_origins(mark) WHERE mark IS NOT NULL;
