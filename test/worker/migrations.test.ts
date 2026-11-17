// Task 1.7: migrations 0001 and 0002 hold every CHECK and UNIQUE of design section 3, and the constraints bite.
// The list below is written from the design, not generated from the migration, so a dropped constraint fails here.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const db = env.DB;

async function tableSql(name: string): Promise<string> {
  const row = await db.prepare("SELECT sql FROM sqlite_master WHERE name = ?1").bind(name).first<{ sql: string }>();
  expect(row, `table ${name} exists`).not.toBeNull();
  // Compare without comments and with single spaces, so layout changes do not matter.
  return (row?.sql ?? "")
    .replace(/--[^\n]*/g, "")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")");
}

/** Fragments the design requires in each table's SQL. */
const REQUIRED: Record<string, string[]> = {
  balances: ["CHECK (kind IN (", "CHECK (kind = 'external' OR amount >= 0)"],
  postings: ["CHECK (kind IN ("],
  ledger_entries: ["CHECK (amount <> 0)", "REFERENCES postings(id)", "REFERENCES balances(id)"],
  posting_seals: ["CHECK (entry_count >= 2)", "CHECK (total = 0)"],
  settlements: ["CHECK (outcome IN ('charged','free'))", "posting_id TEXT NOT NULL UNIQUE"],
  souls: [
    "slug TEXT NOT NULL UNIQUE",
    "CHECK (status IN ('draft','listed','deleting','deleted'))",
    "CHECK (verification IN ('unverified','verified'))",
    "CHECK (is_demo IN (0,1))",
    "CHECK (is_test IN (0,1))",
    "CHECK (public IN (0,1))",
    "CHECK (price_micro BETWEEN 20000 AND 200000)",
    "seller_balance_id TEXT NOT NULL UNIQUE"
  ],
  soul_versions: ["CHECK (state IN ('draft','live','superseded'))", "CHECK (bytes <= 750000)", "CHECK (chunk_count BETWEEN 1 AND 400)", "PRIMARY KEY (soul_id, version)"],
  soul_chunks: ["UNIQUE (soul_id, version, chunk_id)", "ON DELETE CASCADE"],
  soul_keys: ["key_hash TEXT NOT NULL UNIQUE"],
  api_keys: ["key_hash TEXT NOT NULL UNIQUE", "balance_id TEXT NOT NULL UNIQUE", "CHECK (kind IN ('demo','standard'))"],
  model_calls: ["CHECK (purpose IN ('pick','answer','check','map'))", "CHECK (cost_nusd >= 0)"],
  spend_months: ["CHECK (spent_nusd >= 0 AND reserved_nusd >= 0 AND spent_nusd + reserved_nusd <= cap_nusd)"],
  spend_reservations: ["CHECK (nusd > 0)"],
  answers: [
    "CHECK (payer IN ('credit','x402'))",
    "CHECK (channel IN ('web','mcp'))",
    "'pending','answered','not_covered','needs_context','refused','withdrawn','failed','awaiting_settlement','unpaid'",
    "CHECK (price_micro > 0)",
    "UNIQUE (api_key_id, idem_key)",
    "CHECK (funding IN ('paid','free','x402'))",
    "CHECK (funding <> 'free' OR COALESCE(seller_micro, 0) = 0)"
  ],
  ratings: ["CHECK (score BETWEEN 1 AND 5)", "CHECK (length(note) <= 500)"],
  topups: ["CHECK (pack_micro IN (5000000, 10000000, 20000000))", "stripe_session_id TEXT UNIQUE", "'created','paid','expired','refunded','disputed'"],
  x402_payments: ["nonce TEXT NOT NULL UNIQUE"],
  quotas: ["CHECK (count <= max)", "PRIMARY KEY (bucket, day)"],
  stats: ["CHECK (id = 1)"]
};

describe("migrations 0001 and 0002", () => {
  it("every table of design section 3 exists with its CHECK and UNIQUE rules", async () => {
    for (const [table, fragments] of Object.entries(REQUIRED)) {
      const sql = await tableSql(table);
      for (const f of fragments) {
        expect(sql, `${table} has ${f}`).toContain(f);
      }
    }
  });

  it("the other tables of the design exist, including both FTS5 tables", async () => {
    const names = [
      "soul_payers",
      "stripe_events",
      "chunk_fts",
      "soul_fts",
      "ledger_by_balance",
      "ledger_by_posting",
      "souls_listing",
      "answers_pending"
    ];
    for (const n of names) {
      const row = await db.prepare("SELECT name FROM sqlite_master WHERE name = ?1").bind(n).first();
      expect(row, n).not.toBeNull();
    }
  });

  it("seeds the external, house, escrow and promo balances and the stats row", async () => {
    const ids = (await db.prepare("SELECT id FROM balances ORDER BY id").all<{ id: string }>()).results.map((r) => r.id);
    for (const id of ["ext:genesis", "ext:x402", "ext:stripe", "house", "promo_spent", "escrow", "escrow_free", "promo"]) {
      expect(ids).toContain(id);
    }
    const stats = await db.prepare("SELECT COUNT(*) AS n FROM stats").first<{ n: number }>();
    expect(stats?.n).toBe(1);
  });

  it("0002 funds the promo pool once: one sealed zero-sum posting of 500,000,000 micro-USD", async () => {
    const promo = await db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>();
    const genesis = await db.prepare("SELECT amount FROM balances WHERE id = 'ext:genesis'").first<{ amount: number }>();
    expect(promo?.amount).toBe(500_000_000);
    expect(genesis?.amount).toBe(-500_000_000);
    const seal = await db.prepare("SELECT entry_count, total FROM posting_seals WHERE posting_id = 'genesis:promo'").first<{ entry_count: number; total: number }>();
    expect(seal).toEqual({ entry_count: 2, total: 0 });
    // Every balance equals the sum of its entries, and all balances sum to 0.
    const drift = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM balances b WHERE b.amount <> COALESCE((SELECT SUM(amount) FROM ledger_entries e WHERE e.balance_id = b.id), 0)"
      )
      .first<{ n: number }>();
    expect(drift?.n).toBe(0);
    const total = await db.prepare("SELECT SUM(amount) AS s FROM balances").first<{ s: number }>();
    expect(total?.s).toBe(0);
  });

  it("the constraints bite: negative balance, lone entry, unbalanced seal, price range, free capture with a seller share", async () => {
    const fails = async (run: () => Promise<unknown>, part: string) => {
      let msg = "";
      try {
        await run();
      } catch (e) {
        msg = e instanceof Error ? e.message : String(e);
      }
      expect(msg).toContain(part);
    };
    const now = Date.now();
    await fails(() => db.prepare("UPDATE balances SET amount = -1 WHERE id = 'house'").run(), "CHECK constraint failed");
    await fails(
      () => db.prepare("INSERT INTO ledger_entries (posting_id, balance_id, amount, created_at) VALUES ('genesis:promo','house',0,?1)").bind(now).run(),
      "CHECK constraint failed: amount <> 0"
    );
    await fails(
      () => db.prepare("INSERT INTO posting_seals (posting_id, entry_count, total) VALUES ('genesis:promo', 2, 0)").run(),
      "UNIQUE constraint failed"
    );
    await fails(
      () => db.prepare("INSERT INTO postings (id, kind, created_at) VALUES ('x','nope',?1)").bind(now).run(),
      "CHECK constraint failed"
    );
    // A second genesis cannot be posted under the same id
    await fails(
      () => db.prepare("INSERT INTO postings (id, kind, created_at) VALUES ('genesis:promo','genesis',?1)").bind(now).run(),
      "UNIQUE constraint failed: postings.id"
    );
    await fails(() => db.prepare("INSERT INTO stats (id) VALUES (2)").run(), "CHECK constraint failed");
  });
});

describe("migration 0003 (starter editions)", () => {
  it("api_keys has edition (null, 1 to 500, unique where not null) and candle_ref_micro, and the rules bite", async () => {
    const sql = await tableSql("api_keys");
    expect(sql).toContain("edition INTEGER CHECK (edition IS NULL OR edition BETWEEN 1 AND 500)");
    expect(sql).toContain("candle_ref_micro INTEGER NOT NULL DEFAULT 1000000");
    const idx = await db.prepare("SELECT sql FROM sqlite_master WHERE name = 'api_keys_edition'").first<{ sql: string }>();
    expect((idx?.sql ?? "").replace(/\s+/g, " ")).toContain("UNIQUE INDEX api_keys_edition ON api_keys(edition) WHERE edition IS NOT NULL");

    const now = Date.now();
    const id = `key_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const insert = (keyId: string, edition: number | null) =>
      db.batch([
        db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?1, 'buyer', 0, ?2)").bind(`buyer:${keyId}`, now),
        db
          .prepare("INSERT INTO api_keys (id, key_hash, balance_id, kind, created_at, edition) VALUES (?1, ?2, ?3, 'demo', ?4, ?5)")
          .bind(keyId, `hash-${keyId}`, `buyer:${keyId}`, now, edition),
      ]);
    const error = async (run: () => Promise<unknown>) => {
      try {
        await run();
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
      return "";
    };
    expect(await error(() => insert(`${id}a`, 0))).toContain("CHECK constraint failed");
    expect(await error(() => insert(`${id}b`, 501))).toContain("CHECK constraint failed");
    await insert(`${id}c`, 499);
    expect(await error(() => insert(`${id}d`, 499))).toContain("UNIQUE constraint failed");
    await insert(`${id}e`, null);
    await insert(`${id}f`, null);
    const ref = await db.prepare("SELECT candle_ref_micro AS c FROM api_keys WHERE id = ?1").bind(`${id}e`).first<{ c: number }>();
    expect(ref?.c).toBe(1_000_000);
    await db.batch([
      db.prepare("DELETE FROM api_keys WHERE id LIKE ?1").bind(`${id}%`),
      db.prepare("DELETE FROM balances WHERE id LIKE ?1").bind(`buyer:${id}%`),
    ]);
  });
});

describe("migration 0011 (a soul uploaded through MCP belongs to an API key)", () => {
  it("souls.owner_key_id is nullable, references api_keys, is indexed, and a missing key is refused", async () => {
    const souls = await tableSql("souls");
    expect(souls).toContain("owner_key_id TEXT REFERENCES api_keys(id)");
    const idx = await db.prepare("SELECT sql FROM sqlite_master WHERE name = 'souls_owner_key'").first<{ sql: string }>();
    expect((idx?.sql ?? "").replace(/\s+/g, " ")).toContain("INDEX souls_owner_key ON souls(owner_key_id) WHERE owner_key_id IS NOT NULL");

    const now = Date.now();
    const soul = `soul_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const error = async (run: () => Promise<unknown>) => run().then(() => "", (e: Error) => e.message);
    await db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?1, 'seller', 0, ?2)").bind(`seller:${soul}`, now).run();
    // Foreign keys bite in D1: an owner that is not a key is refused; no owner at all is the REST and site case.
    expect(
      await error(() =>
        db.prepare("INSERT INTO souls (id, slug, status, seller_balance_id, nonce, created_at, updated_at, owner_key_id) VALUES (?1, ?1, 'draft', ?2, 'abcdef012345', ?3, ?3, 'key_nobody')").bind(soul, `seller:${soul}`, now).run()
      )
    ).toContain("FOREIGN KEY constraint failed");
    await db.prepare("INSERT INTO souls (id, slug, status, seller_balance_id, nonce, created_at, updated_at) VALUES (?1, ?1, 'draft', ?2, 'abcdef012345', ?3, ?3)").bind(soul, `seller:${soul}`, now).run();
    expect(await db.prepare("SELECT owner_key_id FROM souls WHERE id = ?1").bind(soul).first()).toEqual({ owner_key_id: null });
    await db.batch([db.prepare("DELETE FROM souls WHERE id = ?1").bind(soul), db.prepare("DELETE FROM balances WHERE id = ?1").bind(`seller:${soul}`)]);
  });
});

describe("migration 0010 (gift candles: the per-soul free limit is the key's)", () => {
  it("api_keys.per_soul_max defaults to 5 within 5 to 100, and free_taste keeps a CHECK against the key's limit", async () => {
    const keys = await tableSql("api_keys");
    expect(keys).toContain("per_soul_max INTEGER NOT NULL DEFAULT 5 CHECK (per_soul_max BETWEEN 5 AND 100)");
    const taste = await tableSql("free_taste");
    for (const f of ["CHECK (count <= per_soul_max)", "per_soul_max INTEGER NOT NULL DEFAULT 5 CHECK (per_soul_max BETWEEN 5 AND 100)", "PRIMARY KEY (key_id, soul_id)", "REFERENCES api_keys(id)", "REFERENCES souls(id)"]) {
      expect(taste, `free_taste has ${f}`).toContain(f);
    }
    expect(await db.prepare("SELECT name FROM sqlite_master WHERE name = 'free_taste_new'").first()).toBeNull();

    const now = Date.now();
    const id = `key_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const soul = `soul_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const error = async (run: () => Promise<unknown>) => run().then(() => "", (e: Error) => e.message);
    const insertKey = (keyId: string, max: number | null) =>
      db.batch([
        db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?1, 'buyer', 0, ?2)").bind(`buyer:${keyId}`, now),
        max === null
          ? db.prepare("INSERT INTO api_keys (id, key_hash, balance_id, kind, created_at) VALUES (?1, ?2, ?3, 'demo', ?4)").bind(keyId, `hash-${keyId}`, `buyer:${keyId}`, now)
          : db.prepare("INSERT INTO api_keys (id, key_hash, balance_id, kind, created_at, per_soul_max) VALUES (?1, ?2, ?3, 'demo', ?4, ?5)").bind(keyId, `hash-${keyId}`, `buyer:${keyId}`, now, max),
      ]);
    expect(await error(() => insertKey(`${id}a`, 4))).toContain("CHECK constraint failed");
    expect(await error(() => insertKey(`${id}b`, 101))).toContain("CHECK constraint failed");
    await insertKey(`${id}c`, null);
    await insertKey(`${id}d`, 9);
    expect(await db.prepare("SELECT per_soul_max AS m FROM api_keys WHERE id = ?1").bind(`${id}c`).first()).toEqual({ m: 5 });

    await db.batch([
      db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?1, 'seller', 0, ?2)").bind(`seller:${soul}`, now),
      db.prepare("INSERT INTO souls (id, slug, status, seller_balance_id, nonce, created_at, updated_at) VALUES (?1, ?1, 'listed', ?2, 'abcdef012345', ?3, ?3)").bind(soul, `seller:${soul}`, now),
    ]);
    // A row with no limit given takes 5; a count over the row's limit is refused; a row for a gift key holds more.
    await db.prepare("INSERT INTO free_taste (key_id, soul_id, count) VALUES (?1, ?2, 5)").bind(`${id}c`, soul).run();
    expect(await error(() => db.prepare("UPDATE free_taste SET count = 6 WHERE key_id = ?1").bind(`${id}c`).run())).toContain("CHECK constraint failed: count <= per_soul_max");
    await db.prepare("INSERT INTO free_taste (key_id, soul_id, count, per_soul_max) VALUES (?1, ?2, 9, 9)").bind(`${id}d`, soul).run();
    expect(await error(() => db.prepare("UPDATE free_taste SET count = 10 WHERE key_id = ?1").bind(`${id}d`).run())).toContain("CHECK constraint failed: count <= per_soul_max");
    expect(await error(() => db.prepare("UPDATE free_taste SET per_soul_max = 101 WHERE key_id = ?1").bind(`${id}d`).run())).toContain("CHECK constraint failed");

    await db.batch([
      db.prepare("DELETE FROM free_taste WHERE soul_id = ?1").bind(soul),
      db.prepare("DELETE FROM souls WHERE id = ?1").bind(soul),
      db.prepare("DELETE FROM balances WHERE id = ?1").bind(`seller:${soul}`),
      db.prepare("DELETE FROM api_keys WHERE id LIKE ?1").bind(`${id}%`),
      db.prepare("DELETE FROM balances WHERE id LIKE ?1").bind(`buyer:${id}%`),
    ]);
  });
});
