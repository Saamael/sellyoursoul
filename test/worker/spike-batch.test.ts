// Spike S5: what D1 batch() does with failures, on local D1 (workerd). Findings go to docs/backend/spikes/S5-d1-batch.md.
// Uses its own small tables that copy the shapes in design section 3, so it does not depend on migrations/.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";

const db = env.DB;

const SCHEMA = [
  `CREATE TABLE sp_balances (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('buyer','seller','house','promo','escrow','external')), amount INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, CHECK (kind = 'external' OR amount >= 0))`,
  `CREATE TABLE sp_postings (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('grant','hold','capture','release')), created_at INTEGER NOT NULL)`,
  `CREATE TABLE sp_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, posting_id TEXT NOT NULL REFERENCES sp_postings(id), balance_id TEXT NOT NULL REFERENCES sp_balances(id), amount INTEGER NOT NULL CHECK (amount <> 0), created_at INTEGER NOT NULL)`,
  `CREATE TABLE sp_seals (posting_id TEXT PRIMARY KEY REFERENCES sp_postings(id), entry_count INTEGER NOT NULL CHECK (entry_count >= 2), total INTEGER NOT NULL CHECK (total = 0))`,
  `CREATE TABLE sp_chunks (rid INTEGER PRIMARY KEY AUTOINCREMENT, chunk_id TEXT NOT NULL UNIQUE, body TEXT NOT NULL)`,
  `CREATE VIRTUAL TABLE sp_fts USING fts5(head, body, chunk_id UNINDEXED, tokenize = 'unicode61')`,
  `CREATE TABLE sp_spend (month TEXT PRIMARY KEY, cap INTEGER NOT NULL, spent INTEGER NOT NULL DEFAULT 0, reserved INTEGER NOT NULL DEFAULT 0, CHECK (spent >= 0 AND reserved >= 0 AND spent + reserved <= cap))`,
  `CREATE TABLE sp_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, note TEXT NOT NULL)`,
  `CREATE TABLE sp_t (id INTEGER PRIMARY KEY, v INTEGER NOT NULL)`
];

async function count(table: string): Promise<number> {
  const r = await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
  return r?.n ?? 0;
}

async function failure(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return "";
}

const found: Record<string, string> = {};

beforeAll(async () => {
  for (const sql of SCHEMA) await db.prepare(sql).run();
  await db
    .prepare("INSERT INTO sp_balances (id, kind, amount, created_at) VALUES ('a','buyer',100,0),('b','escrow',0,0),('ext','external',0,0)")
    .run();
});

describe("S5 D1 batch semantics (local)", () => {
  it("1. a CHECK failure in the middle rolls back the whole batch", async () => {
    const before = await count("sp_balances");
    const msg = await failure(() =>
      db.batch([
        db.prepare("UPDATE sp_balances SET amount = amount - 40 WHERE id = 'a'"),
        db.prepare("UPDATE sp_balances SET amount = amount + 40 WHERE id = 'b'"),
        db.prepare("UPDATE sp_balances SET amount = amount - 100 WHERE id = 'a'"), // 60 - 100 < 0
        db.prepare("INSERT INTO sp_audit (note) VALUES ('should not exist')")
      ])
    );
    found.checkMessage = msg;
    expect(msg).not.toBe("");
    const a = await db.prepare("SELECT amount FROM sp_balances WHERE id='a'").first<{ amount: number }>();
    const b = await db.prepare("SELECT amount FROM sp_balances WHERE id='b'").first<{ amount: number }>();
    expect(a?.amount).toBe(100);
    expect(b?.amount).toBe(0);
    expect(await count("sp_audit")).toBe(0);
    expect(await count("sp_balances")).toBe(before);
  });

  it("2. the seal trick: entries that do not sum to 0 roll back the posting", async () => {
    const t = Date.now();
    const seal = db.prepare(
      "INSERT INTO sp_seals (posting_id, entry_count, total) SELECT posting_id, COUNT(*), SUM(amount) FROM sp_entries WHERE posting_id = ?1 GROUP BY posting_id"
    );
    // Unbalanced: -10 and +9
    const msg = await failure(() =>
      db.batch([
        db.prepare("INSERT INTO sp_postings (id, kind, created_at) VALUES ('p1','hold',?1)").bind(t),
        db.prepare("INSERT INTO sp_entries (posting_id, balance_id, amount, created_at) VALUES ('p1','a',-10,?1)").bind(t),
        db.prepare("INSERT INTO sp_entries (posting_id, balance_id, amount, created_at) VALUES ('p1','b',9,?1)").bind(t),
        seal.bind("p1")
      ])
    );
    found.sealMessage = msg;
    expect(msg).not.toBe("");
    expect(await count("sp_postings")).toBe(0);
    expect(await count("sp_entries")).toBe(0);
    expect(await count("sp_seals")).toBe(0);

    // One entry only: the sum is not 0, but the count rule is checked too. The first failing CHECK names itself.
    const lone = await failure(() =>
      db.batch([
        db.prepare("INSERT INTO sp_postings (id, kind, created_at) VALUES ('p2','hold',?1)").bind(t),
        db.prepare("INSERT INTO sp_entries (posting_id, balance_id, amount, created_at) VALUES ('p2','a',5,?1)").bind(t),
        seal.bind("p2")
      ])
    );
    found.sealLoneMessage = lone;
    expect(lone).not.toBe("");
    expect(await count("sp_postings")).toBe(0);

    // Balanced: -10 and +10 commits, including the balance updates
    await db.batch([
      db.prepare("INSERT INTO sp_postings (id, kind, created_at) VALUES ('p3','hold',?1)").bind(t),
      db.prepare("INSERT INTO sp_entries (posting_id, balance_id, amount, created_at) VALUES ('p3','a',-10,?1)").bind(t),
      db.prepare("INSERT INTO sp_entries (posting_id, balance_id, amount, created_at) VALUES ('p3','b',10,?1)").bind(t),
      db.prepare("UPDATE sp_balances SET amount = amount - 10 WHERE id='a'"),
      db.prepare("UPDATE sp_balances SET amount = amount + 10 WHERE id='b'"),
      seal.bind("p3")
    ]);
    expect(await count("sp_seals")).toBe(1);

    // Replaying the same posting id fails on the primary key, so nothing is posted twice
    const replay = await failure(() =>
      db.batch([
        db.prepare("INSERT INTO sp_postings (id, kind, created_at) VALUES ('p3','hold',?1)").bind(t),
        db.prepare("UPDATE sp_balances SET amount = amount - 10 WHERE id='a'")
      ])
    );
    found.replayMessage = replay;
    expect(replay).not.toBe("");
    const a = await db.prepare("SELECT amount FROM sp_balances WHERE id='a'").first<{ amount: number }>();
    expect(a?.amount).toBe(90);
  });

  it("3. a foreign key to a missing balance fails and rolls back", async () => {
    const t = Date.now();
    const msg = await failure(() =>
      db.batch([
        db.prepare("INSERT INTO sp_postings (id, kind, created_at) VALUES ('p4','grant',?1)").bind(t),
        db.prepare("INSERT INTO sp_entries (posting_id, balance_id, amount, created_at) VALUES ('p4','ext',-5,?1)").bind(t),
        db.prepare("INSERT INTO sp_entries (posting_id, balance_id, amount, created_at) VALUES ('p4','missing',5,?1)").bind(t)
      ])
    );
    found.fkMessage = msg;
    expect(msg).not.toBe("");
    expect(await db.prepare("SELECT 1 FROM sp_postings WHERE id='p4'").first()).toBeNull();
    // The enforcement is on: PRAGMA says so
    const fk = await db.prepare("PRAGMA foreign_keys").first<{ foreign_keys: number }>();
    found.foreignKeysPragma = String(fk?.foreign_keys);
  });

  it("4. an FTS5 insert inside a batch rolls back with the batch", async () => {
    const msg = await failure(() =>
      db.batch([
        db.prepare("INSERT INTO sp_chunks (chunk_id, body) VALUES ('c1','alpha beta')"),
        db.prepare("INSERT INTO sp_fts (head, body, chunk_id) VALUES ('t','alpha beta','c1')"),
        db.prepare("INSERT INTO sp_chunks (chunk_id, body) VALUES ('c1','duplicate id')") // UNIQUE fails
      ])
    );
    found.ftsBatchMessage = msg;
    expect(msg).not.toBe("");
    expect(await count("sp_chunks")).toBe(0);
    expect(await count("sp_fts")).toBe(0);
    const hit = await db.prepare("SELECT chunk_id FROM sp_fts WHERE sp_fts MATCH 'alpha'").all();
    expect(hit.results.length).toBe(0);

    // A good batch is searchable, bm25 works, and delete from FTS inside a batch works
    await db.batch([
      db.prepare("INSERT INTO sp_chunks (chunk_id, body) VALUES ('c2','alpha beta gamma')"),
      db.prepare("INSERT INTO sp_fts (head, body, chunk_id) VALUES ('Title two','alpha beta gamma','c2')")
    ]);
    const ranked = await db
      .prepare("SELECT chunk_id, bm25(sp_fts, 3.0, 1.0) AS score FROM sp_fts WHERE sp_fts MATCH ?1 ORDER BY score LIMIT 5")
      .bind('"alpha" OR "gamma"')
      .all<{ chunk_id: string; score: number }>();
    expect(ranked.results[0]?.chunk_id).toBe("c2");
    await db.batch([db.prepare("DELETE FROM sp_fts WHERE chunk_id = ?1").bind("c2"), db.prepare("DELETE FROM sp_chunks WHERE chunk_id = ?1").bind("c2")]);
    expect(await count("sp_fts")).toBe(0);
  });

  it("5. the spend-cap CHECK fails a reservation that would pass the cap", async () => {
    await db.prepare("INSERT INTO sp_spend (month, cap, spent, reserved) VALUES ('2026-11', 100, 60, 30)").run();
    const msg = await failure(() => db.prepare("UPDATE sp_spend SET reserved = reserved + 20 WHERE month='2026-11'").run());
    found.capMessage = msg;
    expect(msg).not.toBe("");
    const row = await db.prepare("SELECT reserved FROM sp_spend").first<{ reserved: number }>();
    expect(row?.reserved).toBe(30);
  });

  it("6. error messages for mapping", async () => {
    const unique = await failure(() => db.prepare("INSERT INTO sp_balances (id, kind, amount, created_at) VALUES ('a','buyer',0,0)").run());
    const notnull = await failure(() => db.prepare("INSERT INTO sp_balances (id, kind, created_at) VALUES (NULL,'buyer',0)").run());
    const kindCheck = await failure(() => db.prepare("INSERT INTO sp_balances (id, kind, amount, created_at) VALUES ('z','nope',0,0)").run());
    found.uniqueMessage = unique;
    found.notNullMessage = notnull;
    found.kindCheckMessage = kindCheck;
    expect(unique).toMatch(/UNIQUE|PRIMARY/i);
    expect(kindCheck).toMatch(/CHECK/i);
  });

  it("7. triggers work in a migration-style script and roll back with a batch", async () => {
    const msg = await failure(async () => {
      await db.prepare("CREATE TRIGGER sp_t_audit AFTER INSERT ON sp_t BEGIN INSERT INTO sp_audit (note) VALUES ('t:' || NEW.id); END").run();
    });
    found.triggerCreateMessage = msg;
    expect(msg).toBe("");
    await db.prepare("INSERT INTO sp_t (id, v) VALUES (1, 1)").run();
    expect((await db.prepare("SELECT note FROM sp_audit WHERE note='t:1'").first())?.note).toBe("t:1");
    const failMsg = await failure(() =>
      db.batch([db.prepare("INSERT INTO sp_t (id, v) VALUES (2, 2)"), db.prepare("INSERT INTO sp_t (id, v) VALUES (2, 3)")])
    );
    expect(failMsg).not.toBe("");
    expect(await db.prepare("SELECT note FROM sp_audit WHERE note='t:2'").first()).toBeNull();
  });

});

// The error strings recorded in `found` are copied into docs/backend/spikes/S5-d1-batch.md.
// To print them again, add `console.log(JSON.stringify(found, null, 1))` in an afterAll. They hold table and column names only.
