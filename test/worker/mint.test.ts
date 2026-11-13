// Task 1.6 mint against local D1 (workerd) with the real grantLedger from src/ledger.
// P11 (quotas hold, the pool is never overspent) and P44 (free credit never lands in a paid balance).
// Keys are generated at runtime. No key-shaped literal appears here.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { mintDemoKey } from "../../src/keys/mint.ts";
import { lookupApiKey } from "../../src/keys/store.ts";
import { grantLedger } from "../../src/ledger/service.ts";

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
const countOf = async (table: string) => (await one<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)).n;

const mint = (ipAddress: string, grantMicro = GRANT) =>
  mintDemoKey({ db: db as never, hasher, ledger: grantLedger, ipSalt: env.IP_SALT, ip: ipAddress, now: NOW, grantMicro });

describe("demo mint with the real ledger", () => {
  it("a funded mint credits free:<key>, takes the grant out of promo, and leaves buyer:<key> at 0", async () => {
    const promoBefore = await amountOf("promo");
    const res = await mint(ip());
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.freeBalanceId).toBe(`free:${res.keyId}`);
    expect(res.paidBalanceId).toBe(`buyer:${res.keyId}`);
    expect(res.balanceId).toBe(res.freeBalanceId);
    expect((await one<{ kind: string }>("SELECT kind FROM balances WHERE id = ?", res.freeBalanceId)).kind).toBe("free");
    expect((await one<{ kind: string }>("SELECT kind FROM balances WHERE id = ?", res.paidBalanceId)).kind).toBe("buyer");
    expect(await amountOf(res.freeBalanceId)).toBe(GRANT);
    expect(await amountOf(res.paidBalanceId)).toBe(0);
    expect(await amountOf("promo")).toBe(promoBefore - GRANT);

    // One balanced grant posting: promo -n, free:<key> +n. Nothing touches the paid balance.
    const entries = (
      await db.prepare("SELECT balance_id, amount FROM ledger_entries WHERE posting_id = ? ORDER BY amount").bind(`grant:${res.keyId}`).all<{ balance_id: string; amount: number }>()
    ).results;
    expect(entries).toEqual([
      { balance_id: "promo", amount: -GRANT },
      { balance_id: res.freeBalanceId, amount: GRANT },
    ]);
    const onPaid = await db.prepare("SELECT COUNT(*) AS n FROM ledger_entries WHERE balance_id = ?").bind(res.paidBalanceId).first<{ n: number }>();
    expect(onPaid?.n).toBe(0);

    // The key row points at the paid balance, stores a hash, and the key opens it.
    const row = await one<{ balance_id: string; kind: string; key_hash: string }>("SELECT balance_id, kind, key_hash FROM api_keys WHERE id = ?", res.keyId);
    expect(row.balance_id).toBe(res.paidBalanceId);
    expect(row.kind).toBe("demo");
    expect(row.key_hash).not.toContain(res.apiKey.slice(4, 12));
    expect(await lookupApiKey(db as never, hasher, res.apiKey)).toMatchObject({ found: true, keyId: res.keyId, balanceId: res.paidBalanceId });
  });

  it("a short pool returns pool_empty and writes nothing", async () => {
    const pool = await amountOf("promo");
    const before = {
      keys: await countOf("api_keys"),
      balances: await countOf("balances"),
      postings: await countOf("postings"),
      entries: await countOf("ledger_entries"),
      quotas: await countOf("quotas"),
    };
    const res = await mint(ip(), pool + 1);
    expect(res).toEqual({ ok: false, reason: "pool_empty", error: "promo_empty" });
    expect({
      keys: await countOf("api_keys"),
      balances: await countOf("balances"),
      postings: await countOf("postings"),
      entries: await countOf("ledger_entries"),
      quotas: await countOf("quotas"),
    }).toEqual(before);
    expect(await amountOf("promo")).toBe(pool);
  });

  it("2 mints from one IP hash in a day: the second returns quota_full and writes nothing", async () => {
    const address = ip();
    const first = await mint(address);
    expect(first.ok).toBe(true);
    const promo = await amountOf("promo");
    const keys = await countOf("api_keys");
    const second = await mint(address);
    expect(second).toEqual({ ok: false, reason: "limit_reached", error: "quota_full" });
    expect(await countOf("api_keys")).toBe(keys);
    expect(await amountOf("promo")).toBe(promo);
    // The next UTC day opens the door again.
    const nextDay = await mintDemoKey({
      db: db as never, hasher, ledger: grantLedger, ipSalt: env.IP_SALT, ip: address, now: new Date("2026-11-14T00:00:01Z"), grantMicro: GRANT,
    });
    expect(nextDay.ok).toBe(true);
  });

  it("concurrent mints from one IP create one key, and promo drops by one grant", async () => {
    const address = ip();
    const promo = await amountOf("promo");
    const results = await Promise.all(Array.from({ length: 6 }, () => mint(address)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results) if (!r.ok) expect(r.error).toBe("quota_full");
    expect(await amountOf("promo")).toBe(promo - GRANT);
  });
});
