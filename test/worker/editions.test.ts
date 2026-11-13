// Task 1.21 on local D1 (workerd): starter editions, candle reference, pool count.
// P61 (editions), P62 (pool count), P63 (candle level), P11 (quotas hold), P45 (mint part: the grant lands in free:<key>, never buyer:<key>).
// Keys are generated at runtime. No key-shaped literal appears here.
import { env } from "cloudflare:test";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { poolHandler, resetPoolCache } from "../../src/api/pool.ts";
import { candleLevel, candleRefAfterTopup, EDITION_MAX, nextEditionExpr } from "../../src/keys/edition.ts";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { mintDemoKey } from "../../src/keys/mint.ts";
import { grantLedger } from "../../src/ledger/service.ts";
import { log, setSink } from "../../src/log/redact.ts";

const db = env.DB;
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
const NOW = new Date("2026-11-13T12:00:00Z");
const GRANT = 1_000_000;
const ip = () => `198.51.100.${Math.floor(Math.random() * 250) + 1}-${crypto.randomUUID()}`;

type Row = Record<string, unknown>;
async function one<T = Row>(sql: string, ...v: unknown[]): Promise<T> {
  const r = await db.prepare(sql).bind(...v).first<T>();
  if (!r) throw new Error("no row");
  return r;
}
const amountOf = async (id: string) => (await one<{ amount: number }>("SELECT amount FROM balances WHERE id = ?", id)).amount;
const fails = async (run: () => Promise<unknown>): Promise<string> => {
  try {
    await run();
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return "";
};
const mint = (grantMicro = GRANT) =>
  mintDemoKey({ db: db as never, hasher, ledger: grantLedger, ipSalt: env.IP_SALT, ip: ip(), now: NOW, grantMicro });

describe("migration 0003", () => {
  it("adds edition and candle_ref_micro, with the CHECK, the partial unique index and the default", async () => {
    const cols = (await db.prepare("SELECT name, \"notnull\" AS nn, dflt_value FROM pragma_table_info('api_keys')").all<{ name: string; nn: number; dflt_value: string | null }>()).results;
    const edition = cols.find((c) => c.name === "edition");
    const ref = cols.find((c) => c.name === "candle_ref_micro");
    expect(edition?.nn).toBe(0);
    expect(ref?.nn).toBe(1);
    expect(ref?.dflt_value).toBe("1000000");

    const idx = await one<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name = 'api_keys_edition'");
    expect(idx.sql.replace(/\s+/g, " ")).toContain("UNIQUE INDEX api_keys_edition ON api_keys(edition) WHERE edition IS NOT NULL");
  });
});

describe("candle level (P63)", () => {
  it("edges: above 60% is full, 20% to 60% is half, below 20% is stub", () => {
    const ref = 1_000_000;
    expect(candleLevel(ref, ref)).toEqual({ level: "full", percent: 100 });
    expect(candleLevel(600_001, ref).level).toBe("full");
    expect(candleLevel(600_000, ref)).toEqual({ level: "half", percent: 60 });
    expect(candleLevel(200_000, ref)).toEqual({ level: "half", percent: 20 });
    expect(candleLevel(199_999, ref)).toEqual({ level: "stub", percent: 19 });
    expect(candleLevel(0, ref)).toEqual({ level: "stub", percent: 0 });
    // A balance above the reference still reads 100.
    expect(candleLevel(3 * ref, ref)).toEqual({ level: "full", percent: 100 });
    // No reference: an empty candle, never a throw or NaN.
    expect(candleLevel(5, 0)).toEqual({ level: "stub", percent: 0 });
  });

  it("is monotone in the balance and a top-up never lowers the reference", () => {
    const rank = { stub: 0, half: 1, full: 2 } as const;
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000_000 }), fc.integer({ min: 0, max: 200_000_000 }), fc.integer({ min: 0, max: 200_000_000 }), (ref, a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const x = candleLevel(lo, ref);
        const y = candleLevel(hi, ref);
        expect(rank[x.level]).toBeLessThanOrEqual(rank[y.level]);
        expect(x.percent).toBeLessThanOrEqual(y.percent);
        expect(x.percent).toBeGreaterThanOrEqual(0);
        expect(y.percent).toBeLessThanOrEqual(100);
      }),
    );
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e9 }), fc.integer({ min: 0, max: 1e9 }), (ref, after) => {
        expect(candleRefAfterTopup(ref, after)).toBeGreaterThanOrEqual(ref);
        expect(candleRefAfterTopup(ref, after)).toBe(Math.max(ref, after));
      }),
    );
    // After a top-up to a larger balance the candle reads full again.
    const ref = candleRefAfterTopup(1_000_000, 6_000_000);
    expect(candleLevel(6_000_000, ref).level).toBe("full");
  });
});

describe("starter editions (P61, P11, P45 mint part)", () => {
  it("a mint gets edition 1, sets the candle reference to the grant, and credits free:<key> only", async () => {
    const promoBefore = await amountOf("promo");
    const res = await mint();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.edition).toBe(1);
    const row = await one<{ edition: number; candle_ref_micro: number }>("SELECT edition, candle_ref_micro FROM api_keys WHERE id = ?", res.keyId);
    expect(row).toEqual({ edition: 1, candle_ref_micro: GRANT });
    expect(await amountOf(res.freeBalanceId)).toBe(GRANT);
    expect(await amountOf(res.paidBalanceId)).toBe(0);
    expect(await amountOf("promo")).toBe(promoBefore - GRANT);
    // The edition is not derived from the key: the key row and the hash do not contain it as text we could read back.
    expect(res.apiKey).not.toContain(`${res.edition}:`);
  });

  it("a grant of another size sets its own reference", async () => {
    const res = await mint(1_500_000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await one<{ c: number }>("SELECT candle_ref_micro AS c FROM api_keys WHERE id = ?", res.keyId)).c).toBe(1_500_000);
  });

  it("concurrent mints never share an edition and the numbers run in order from 1", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => mint()));
    const editions = results.flatMap((r) => (r.ok && r.edition !== null ? [r.edition] : []));
    expect(editions).toHaveLength(20);
    expect(new Set(editions).size).toBe(20);
    const all = (await db.prepare("SELECT edition FROM api_keys WHERE edition IS NOT NULL ORDER BY edition").all<{ edition: number }>()).results.map((r) => r.edition);
    expect(all).toEqual(Array.from({ length: all.length }, (_, i) => i + 1));
  });

  it("the CHECK and the unique index bite", async () => {
    const res = await mint();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const taken = (await one<{ edition: number }>("SELECT edition FROM api_keys WHERE id = ?", res.keyId)).edition;
    expect(await fails(() => db.prepare("UPDATE api_keys SET edition = 0 WHERE id = ?").bind(res.keyId).run())).toContain("CHECK constraint failed");
    expect(await fails(() => db.prepare("UPDATE api_keys SET edition = 501 WHERE id = ?").bind(res.keyId).run())).toContain("CHECK constraint failed");
    const other = await mint();
    expect(other.ok).toBe(true);
    if (!other.ok) return;
    expect(await fails(() => db.prepare("UPDATE api_keys SET edition = ? WHERE id = ?").bind(taken, other.keyId).run())).toContain("UNIQUE constraint failed");
    // Two keys with no edition are fine.
    await db.prepare("UPDATE api_keys SET edition = NULL WHERE id IN (?, ?)").bind(res.keyId, other.keyId).run();
  });

  it("the counter expression reads the quotas row the mint bumps", async () => {
    const n = await one<{ n: number }>(`SELECT ${nextEditionExpr()} AS n`);
    expect(n.n).toBeGreaterThan(0);
    expect(n.n).toBeLessThanOrEqual(EDITION_MAX);
  });

  it("a mint refused for an empty pool uses up no edition", async () => {
    const before = await one<{ count: number }>("SELECT count FROM quotas WHERE bucket = 'edition:starter' AND day = 'all'");
    const pool = await amountOf("promo");
    const res = await mint(pool + 1);
    expect(res).toEqual({ ok: false, reason: "pool_empty", error: "promo_empty" });
    const after = await one<{ count: number }>("SELECT count FROM quotas WHERE bucket = 'edition:starter' AND day = 'all'");
    expect(after.count).toBe(before.count);
  });

  it("after 500 editions, keys still mint with no edition; the number never exceeds 500", async () => {
    await db.prepare("UPDATE quotas SET count = 498 WHERE bucket = 'edition:starter' AND day = 'all'").run();
    const got: Array<number | null> = [];
    for (let i = 0; i < 4; i++) {
      const r = await mint();
      expect(r.ok).toBe(true);
      if (r.ok) got.push(r.edition);
    }
    expect(got).toEqual([499, 500, null, null]);
    const max = await one<{ m: number }>("SELECT MAX(edition) AS m FROM api_keys");
    expect(max.m).toBeLessThanOrEqual(500);
  });
});

describe("GET /api/pool (P62)", () => {
  it("equals floor(promo / 1,000,000), carries no key data, and is cached for 5 seconds", async () => {
    resetPoolCache();
    const t0 = 1_000_000;
    const res = await poolHandler(db as never, t0);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=5");
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["free_keys_left", "total"]);
    expect(body.total).toBe(500);
    expect(body.free_keys_left).toBe(Math.floor((await amountOf("promo")) / 1_000_000));

    // A mint inside the 5 seconds does not show yet; after 5 seconds it does.
    const r = await mint();
    expect(r.ok).toBe(true);
    const cached = (await (await poolHandler(db as never, t0 + 4_999)).json()) as { free_keys_left: number };
    expect(cached.free_keys_left).toBe((body.free_keys_left as number));
    const fresh = (await (await poolHandler(db as never, t0 + 5_000)).json()) as { free_keys_left: number };
    expect(fresh.free_keys_left).toBe(Math.floor((await amountOf("promo")) / 1_000_000));
    expect(fresh.free_keys_left).toBe((body.free_keys_left as number) - 1);
  });

  it("rounds down, and never goes below 0, whatever mints did", async () => {
    resetPoolCache();
    await db.prepare("UPDATE balances SET amount = 2999999 WHERE id = 'promo'").run();
    expect(((await (await poolHandler(db as never, 10)).json()) as { free_keys_left: number }).free_keys_left).toBe(2);
    await db.prepare("UPDATE balances SET amount = 0 WHERE id = 'promo'").run();
    expect(((await (await poolHandler(db as never, 20_000)).json()) as { free_keys_left: number }).free_keys_left).toBe(0);
    // With the pool empty the mint says so, and the count stays 0.
    expect(await mint()).toEqual({ ok: false, reason: "pool_empty", error: "promo_empty" });
    expect(((await (await poolHandler(db as never, 40_000)).json()) as { free_keys_left: number }).free_keys_left).toBe(0);
  });
});

describe("logging (P61)", () => {
  it("no log call in src/ passes an edition", () => {
    // Raw text of every non-test source file, read at build time by vite (workerd has no file system).
    const files = (import.meta as unknown as { glob(p: string[], o: object): Record<string, string> }).glob(["../../src/**/*.ts", "!../../src/**/*.test.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const names = Object.keys(files);
    expect(names.length).toBeGreaterThan(10);
    for (const [name, text] of Object.entries(files)) {
      for (const call of text.matchAll(/\blog\(\s*['"`][^)]*?\)\s*;/gs)) {
        expect(/edition/i.test(call[0]), `${name}: ${call[0].slice(0, 80)}`).toBe(false);
      }
    }
  });

  it("the logger drops an edition that sits beside a key, a key hash or a key handle", () => {
    const lines: string[] = [];
    const restore = setSink((l) => lines.push(l));
    try {
      const handle = `key_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      const hash = "h".repeat(8) + crypto.randomUUID().replace(/-/g, "");
      log("mint", { edition: 88, key_id: handle, key_hash: hash, key_handle: handle, api_key_id: handle, handle, balance_id: `buyer:${handle}` });
      log("mint.ok", { edition: 88, key: handle });
      log("mint.edition", { edition: 88 });
    } finally {
      restore();
    }
    for (const line of lines) {
      const f = JSON.parse(line) as Record<string, unknown>;
      const hasEdition = "edition" in f;
      const hasKeyThing = Object.entries(f).some(([k, v]) => /key|handle|hash/i.test(k) || (typeof v === "string" && /(^|:)key_/.test(v)));
      expect(hasEdition && hasKeyThing, line).toBe(false);
    }
  });
});
