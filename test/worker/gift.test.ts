// Gift candles in workerd: POST /api/admin/keys/gift through the Worker's own fetch(), and the money behind it.
// The founder mints one key with free credit and its own per-soul limit. It is free credit under every rule of
// design 9 and 9b: souls earn 0 from it, the per-soul limit holds in the database (free_taste CHECK), and the
// public doors' limits, the starter editions and the stats are not touched.
// The admin secret and every key are generated at runtime. No key-shaped literal is in this file.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { mintDemoKey } from "../../src/keys/mint.ts";
import { lookupApiKey } from "../../src/keys/store.ts";
import { post } from "../../src/ledger/post.ts";
import { buyerBalanceId, capture, chooseFunding, freeBalanceId, grantLedger, hold, release, type Funding } from "../../src/ledger/service.ts";
import { setSink } from "../../src/log/redact.ts";
import { resetPoolCache } from "../../src/api/pool.ts";
import { countRows } from "./helpers/db.ts";

const db = env.DB;
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
const SECRET = `adm-${crypto.randomUUID()}-${crypto.randomUUID()}`;
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const NOW = 1_800_000_000_000;

const BASE_ENV = {
  SITE_URL: "https://example.test",
  ANSWER_MODEL: "claude-opus-5-5",
  PICK_MODEL: "claude-haiku-5-5",
  CHECK_MODEL: "claude-opus-5-5",
  FALLBACK_MODEL: "claude-haiku-5-5",
  MONTHLY_SPEND_CAP_USD: "200",
  PRICE_MICRO: "50000",
  PAYOUTS_ENABLED: "false",
  MAP_MODE: "off",
  HOUSE_WALLET: "test-house"
};

const passRl = { limit: async () => ({ success: true }) };
function makeEnv(over: Record<string, unknown> = {}): Env {
  return {
    DB: db,
    SOULS: env.SOULS,
    KEY_PEPPER: env.KEY_PEPPER,
    IP_SALT: env.IP_SALT,
    MODEL_STUB: "1",
    ADMIN_SECRET: SECRET,
    ASSETS: { fetch: async () => new Response("asset") },
    RL_IP: passRl,
    RL_KEY: passRl,
    RL_MINT: passRl,
    RL_UP: passRl,
    ...BASE_ENV,
    ...over
  } as unknown as Env;
}

let logged: string[] = [];
let restoreSink: () => void = () => {};
beforeEach(() => {
  logged = [];
  restoreSink = setSink((l) => logged.push(l));
  resetPoolCache();
});
afterEach(() => restoreSink());

interface Sent {
  status: number;
  text: string;
  json: any;
}

async function call(method: string, path: string, body: unknown, o: { auth?: string | null; env?: Env } = {}): Promise<Sent> {
  const worker = createWorker({});
  const headers = new Headers({ "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.77" });
  const auth = o.auth === undefined ? `Bearer ${SECRET}` : o.auth;
  if (auth !== null) headers.set("Authorization", auth);
  const ctx = { waitUntil: () => undefined, passThroughOnException() {} } as unknown as ExecutionContext;
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  const res = await worker.fetch(new Request(`https://example.test${path}`, init), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, text, json };
}

const gift = (body: unknown, o: { auth?: string | null; env?: Env } = {}) => call("POST", "/api/admin/keys/gift", body, o);
const giftBody = (over: Record<string, unknown> = {}) => ({ amount_cents: 2000, per_soul_max: 20, idem_key: uid("gift"), ...over });

async function amountOf(id: string): Promise<number> {
  return (await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(id).first<{ amount: number }>())?.amount ?? 0;
}
async function one<T>(sql: string, ...v: unknown[]): Promise<T> {
  const r = await db.prepare(sql).bind(...v).first<T>();
  if (!r) throw new Error("no row");
  return r;
}
async function snap() {
  return {
    keys: await countRows(db, "api_keys"),
    balances: await countRows(db, "balances"),
    postings: await countRows(db, "postings"),
    entries: await countRows(db, "ledger_entries"),
    quotas: await countRows(db, "quotas"),
    origins: await countRows(db, "key_origins"),
    promo: await amountOf("promo")
  };
}

async function seedSoul(priceMicro: number): Promise<string> {
  const soulId = uid("soul");
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', 0, ?)").bind(`seller:${soulId}`, NOW),
    db
      .prepare("INSERT INTO souls (id, slug, status, price_micro, seller_balance_id, nonce, created_at, updated_at) VALUES (?, ?, 'listed', ?, ?, 'abcdef012345', ?, ?)")
      .bind(soulId, soulId, priceMicro, `seller:${soulId}`, NOW, NOW)
  ]);
  return soulId;
}

let seq = 0;
const holdArgs = (keyId: string, soulId: string, priceMicro: number, funding: Funding) => ({
  db,
  answerId: uid("ans"),
  keyId,
  soulId,
  soulVersion: 1,
  idemKey: uid("idem"),
  channel: "mcp" as const,
  priceMicro,
  funding,
  now: NOW + ++seq
});

/** The funding choice, the hold and a capture, as the answer service runs them. */
async function askAndCapture(keyId: string, soulId: string, price: number) {
  const choice = await chooseFunding({ db, keyId, soulId, priceMicro: price });
  if (!choice.ok) return { ok: false as const, reason: choice.reason };
  const args = holdArgs(keyId, soulId, price, choice.funding);
  const h = await hold(args);
  if (!h.ok) return { ok: false as const, reason: h.reason };
  expect((await capture({ db, answerId: args.answerId, now: args.now + 1 })).ok).toBe(true);
  return { ok: true as const, funding: choice.funding, answerId: args.answerId };
}

/** The ledger invariants of design 9 and 9b that gift candles could break. */
async function checkLedger(): Promise<void> {
  expect((await one<{ s: number }>("SELECT COALESCE(SUM(amount),0) AS s FROM balances")).s, "sum of balances").toBe(0);
  const none = async (label: string, sql: string) => expect((await db.prepare(sql).all()).results, label).toEqual([]);
  await none("balance <> sum of entries", "SELECT b.id FROM balances b WHERE b.amount <> COALESCE((SELECT SUM(amount) FROM ledger_entries e WHERE e.balance_id = b.id), 0)");
  await none("negative balance", "SELECT id FROM balances WHERE kind <> 'external' AND amount < 0");
  await none(
    "unsealed or wrong seal",
    `SELECT p.id FROM postings p LEFT JOIN posting_seals s ON s.posting_id = p.id
     WHERE s.posting_id IS NULL OR s.total <> 0 OR s.entry_count < 2
        OR s.entry_count <> (SELECT COUNT(*) FROM ledger_entries e WHERE e.posting_id = p.id)`
  );
  await none(
    "seller entry beside free money",
    `SELECT DISTINCT posting_id FROM ledger_entries WHERE balance_id LIKE 'seller:%' AND posting_id IN
       (SELECT posting_id FROM ledger_entries WHERE balance_id LIKE 'free:%' OR balance_id IN ('escrow_free','promo','promo_spent'))`
  );
  await none("free answer with seller money", "SELECT id FROM answers WHERE funding = 'free' AND COALESCE(seller_micro,0) <> 0");
  await none(
    "free credit from the wrong posting",
    `SELECT e.id FROM ledger_entries e JOIN postings p ON p.id = e.posting_id
     WHERE e.balance_id LIKE 'free:%' AND e.amount > 0 AND p.kind NOT IN ('grant','release_free')`
  );
  await none(
    "grant not from promo",
    "SELECT p.id FROM postings p WHERE p.kind = 'grant' AND NOT EXISTS (SELECT 1 FROM ledger_entries e WHERE e.posting_id = p.id AND e.balance_id = 'promo' AND e.amount < 0)"
  );
  await none(
    "free_taste over the key's limit, or not the free answers",
    `SELECT t.key_id FROM free_taste t JOIN api_keys k ON k.id = t.key_id
     WHERE t.count > k.per_soul_max OR t.per_soul_max <> k.per_soul_max OR t.count <> (SELECT COUNT(*) FROM answers a
       WHERE a.api_key_id = t.key_id AND a.soul_id = t.soul_id AND a.funding = 'free' AND a.status IN ('pending','answered'))`
  );
}

describe("POST /api/admin/keys/gift", () => {
  it("mints one key holding free credit with its own per-soul limit, from promo, in one sealed gift posting", async () => {
    const before = await snap();
    const statsBefore = await one<Record<string, number>>("SELECT paid_answers, free_tastes, paid_to_souls_micro FROM stats WHERE id = 1");
    const idem = uid("gift");
    const r = await gift({ amount_cents: 5000, per_soul_max: 30, idem_key: idem, note: "early expert, lighting" });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ amount_cents: 5000, free_micro_usd: 50_000_000, per_soul_max: 30, answers_left: 1000, note: "early expert, lighting" });
    const apiKey: string = r.json.api_key;
    expect(apiKey.startsWith("sak_")).toBe(true);

    // The key opens: lookup by hash finds the key the reply names.
    const found = await lookupApiKey(db as never, hasher, apiKey);
    expect(found).toMatchObject({ found: true, keyId: r.json.key_id });
    const keyId: string = r.json.key_id;

    // Free credit only; the paid balance starts at 0. The row holds the limit, the candle reference and no edition.
    expect(await amountOf(freeBalanceId(keyId))).toBe(50_000_000);
    expect(await amountOf(buyerBalanceId(keyId))).toBe(0);
    expect(await one("SELECT per_soul_max, candle_ref_micro, edition, kind FROM api_keys WHERE id = ?", keyId)).toEqual({
      per_soul_max: 30,
      candle_ref_micro: 50_000_000,
      edition: null,
      kind: "demo"
    });
    const posting = await one<{ kind: string }>("SELECT kind FROM postings WHERE id = ?", `gift:${idem}`);
    expect(posting.kind).toBe("grant");
    const entries = (await db.prepare("SELECT balance_id, amount FROM ledger_entries WHERE posting_id = ? ORDER BY amount").bind(`gift:${idem}`).all()).results;
    expect(entries).toEqual([
      { balance_id: "promo", amount: -50_000_000 },
      { balance_id: freeBalanceId(keyId), amount: 50_000_000 }
    ]);
    expect(await one("SELECT entry_count, total FROM posting_seals WHERE posting_id = ?", `gift:${idem}`)).toEqual({ entry_count: 2, total: 0 });

    // Exactly one key, two balances, one posting; no public-door quota, no starter edition number, no key_origins row.
    const after = await snap();
    expect(after).toEqual({
      ...before,
      keys: before.keys + 1,
      balances: before.balances + 2,
      postings: before.postings + 1,
      entries: before.entries + 2,
      promo: before.promo - 50_000_000
    });
    expect(await one<Record<string, number>>("SELECT paid_answers, free_tastes, paid_to_souls_micro FROM stats WHERE id = 1")).toEqual(statsBefore);

    // The candle reads full at the gift, and the balance route shows the free credit.
    const bal = await call("GET", "/api/balance", undefined, { auth: `Bearer ${apiKey}` });
    expect(bal.status).toBe(200);
    expect(bal.json).toMatchObject({ free_micro_usd: 50_000_000, paid_micro_usd: 0, candle: { level: "full", percent: 100 } });

    // The key is in the reply only, never in a log line.
    expect(logged.join("\n").includes(apiKey)).toBe(false);
    expect(logged.join("\n").includes("sak_")).toBe(false);
    await checkLedger();
  });

  it("the same idem_key a second time mints nothing and answers gift_idem_used, even when the two race", async () => {
    const idem = uid("gift");
    const first = await gift(giftBody({ idem_key: idem }));
    expect(first.status).toBe(201);
    const before = await snap();
    const again = await gift(giftBody({ idem_key: idem, amount_cents: 500 }));
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe("gift_idem_used");
    expect(again.json.error.charged_micro).toBe(0);
    expect(again.text.includes("sak_")).toBe(false);
    expect(await snap()).toEqual(before);

    const raced = uid("gift");
    const both = await Promise.all([gift(giftBody({ idem_key: raced })), gift(giftBody({ idem_key: raced }))]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(both.find((r) => r.status === 409)!.json.error.code).toBe("gift_idem_used");
    expect((await db.prepare("SELECT COUNT(*) AS n FROM postings WHERE id = ?").bind(`gift:${raced}`).first<{ n: number }>())!.n).toBe(1);
    await checkLedger();
  });

  it("a missing, wrong or partial secret, or none configured, answers admin_only and writes nothing", async () => {
    const before = await snap();
    const cases: Array<[string, Sent]> = [
      ["missing header", await gift(giftBody(), { auth: null })],
      ["wrong secret", await gift(giftBody(), { auth: `Bearer ${SECRET}x` })],
      ["prefix of the secret", await gift(giftBody(), { auth: `Bearer ${SECRET.slice(0, 12)}` })],
      ["not a bearer", await gift(giftBody(), { auth: SECRET })],
      ["no secret configured", await gift(giftBody(), { env: makeEnv({ ADMIN_SECRET: undefined }) })],
      ["short secret configured", await gift(giftBody(), { auth: "Bearer short", env: makeEnv({ ADMIN_SECRET: "short" }) })]
    ];
    for (const [name, r] of cases) {
      expect(r.status, name).toBe(401);
      expect(r.json.error.code, name).toBe("admin_only");
      expect(r.text.includes("sak_"), name).toBe(false);
    }
    // The per-IP limiter comes first, as on every founder route.
    const limited = await gift(giftBody(), { env: makeEnv({ RL_IP: { limit: async () => ({ success: false }) } }) });
    expect(limited.json.error.code).toBe("rate_limited");
    expect(await snap()).toEqual(before);
  });

  it("refuses a body out of range or of the wrong shape, and writes nothing", async () => {
    const before = await snap();
    const bad: Array<[string, unknown]> = [
      ["amount below US$1", giftBody({ amount_cents: 99 })],
      ["amount above US$50", giftBody({ amount_cents: 5001 })],
      ["amount not whole", giftBody({ amount_cents: 100.5 })],
      ["amount as text", giftBody({ amount_cents: "2000" })],
      ["limit below 5", giftBody({ per_soul_max: 4 })],
      ["limit above 100", giftBody({ per_soul_max: 101 })],
      ["idem too short", giftBody({ idem_key: "abc1234" })],
      ["idem too long", giftBody({ idem_key: "a".repeat(65) })],
      ["idem with a colon", giftBody({ idem_key: "gift:12345" })],
      ["note with an email address", giftBody({ note: "someone@example.test" })],
      ["note empty", giftBody({ note: "" })],
      ["unknown field", giftBody({ email: "x" })],
      ["missing idem", { amount_cents: 1000, per_soul_max: 10 }],
      ["not json", "not json"]
    ];
    for (const [name, body] of bad) {
      const r = await gift(body);
      expect(r.status, name).toBe(400);
      expect(r.json.error.code, name).toBe("invalid_input");
    }
    expect(await snap()).toEqual(before);
  });

  it("refuses a gift the pool cannot cover, says what the pool holds, and changes nothing", async () => {
    // Bring the pool down to US$40 with an ordinary grant to a holder key, and give it back afterwards.
    const holder = uid("key");
    await db.batch([
      db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(holder), NOW),
      db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(holder), NOW),
      db.prepare("INSERT INTO api_keys (id, key_hash, balance_id, kind, created_at) VALUES (?, ?, ?, 'standard', ?)").bind(holder, uid("hash"), buyerBalanceId(holder), NOW)
    ]);
    const drained = (await amountOf("promo")) - 40_000_000;
    expect(drained).toBeGreaterThan(0);
    expect((await post({ db, id: `grant:${holder}`, kind: "grant", entries: [{ balanceId: "promo", amount: -drained }, { balanceId: freeBalanceId(holder), amount: drained }], now: NOW })).ok).toBe(true);
    try {
      const before = await snap();
      const r = await gift(giftBody({ amount_cents: 4001 }));
      expect(r.status).toBe(409);
      expect(r.json.error.code).toBe("gift_pool_short");
      expect(r.json.error.pool_micro).toBe(40_000_000);
      expect(r.text.includes("sak_")).toBe(false);
      expect(await snap()).toEqual(before);
      // Exactly what is left still goes out.
      const exact = await gift(giftBody({ amount_cents: 4000 }));
      expect(exact.status).toBe(201);
      expect(await amountOf("promo")).toBe(0);
      expect((await gift(giftBody({ amount_cents: 100 }))).json.error.code).toBe("gift_pool_short");
    } finally {
      const back = (await amountOf(freeBalanceId(holder))) + 0;
      await post({ db, id: uid("adjust"), kind: "adjust", entries: [{ balanceId: freeBalanceId(holder), amount: -back }, { balanceId: "promo", amount: back }], now: NOW });
    }
    await checkLedger();
  });
});

describe("gift candle answers", () => {
  it("free answers stop at exactly per_soul_max on one soul, in the funding choice and in the database; another soul is fresh", async () => {
    const r = await gift(giftBody({ amount_cents: 500, per_soul_max: 7 }));
    const keyId: string = r.json.key_id;
    const price = 20_000;
    const soul = await seedSoul(price);
    for (let i = 0; i < 7; i++) expect(await askAndCapture(keyId, soul, price), `answer ${i + 1}`).toMatchObject({ ok: true, funding: "free" });
    expect(await chooseFunding({ db, keyId, soulId: soul, priceMicro: price })).toEqual({ ok: false, reason: "free_limit" });
    // The database refuses an 8th free taste even when the funding choice is skipped.
    expect(await hold(holdArgs(keyId, soul, price, "free"))).toEqual({ ok: false, reason: "free_limit" });
    const err = await db.prepare("UPDATE free_taste SET count = 8 WHERE key_id = ? AND soul_id = ?").bind(keyId, soul).run().then(() => "", (e: Error) => e.message);
    expect(err).toContain("CHECK constraint failed: count <= per_soul_max");
    expect(await one("SELECT count, per_soul_max FROM free_taste WHERE key_id = ? AND soul_id = ?", keyId, soul)).toEqual({ count: 7, per_soul_max: 7 });
    // The limit is per soul: another soul takes free answers from the same key.
    const other = await seedSoul(price);
    expect(await askAndCapture(keyId, other, price)).toMatchObject({ ok: true, funding: "free" });
    await checkLedger();
  });

  it("concurrent free asks from one gift key to one soul make exactly per_soul_max holds, and a release gives one back", async () => {
    const r = await gift(giftBody({ amount_cents: 1000, per_soul_max: 6 }));
    const keyId: string = r.json.key_id;
    const soul = await seedSoul(50_000);
    const hs = Array.from({ length: 11 }, () => holdArgs(keyId, soul, 50_000, "free"));
    const results = await Promise.all(hs.map((h) => hold(h)));
    expect(results.filter((x) => x.ok)).toHaveLength(6);
    for (const x of results) if (!x.ok) expect(x.reason).toBe("free_limit");
    const held = hs.filter((_, i) => results[i]!.ok);
    expect((await release({ db, answerId: held[0]!.answerId, now: NOW + 9_000, status: "withdrawn" })).ok).toBe(true);
    expect((await hold(holdArgs(keyId, soul, 50_000, "free"))).ok).toBe(true);
    expect((await hold(holdArgs(keyId, soul, 50_000, "free"))).ok).toBe(false);
    await checkLedger();
  });

  it("the soul earns 0 from gift-funded answers: no seller entry, no paying buyer, the money goes to promo_spent", async () => {
    const r = await gift(giftBody({ amount_cents: 300, per_soul_max: 10 }));
    const keyId: string = r.json.key_id;
    const soul = await seedSoul(50_000);
    const spentBefore = await amountOf("promo_spent");
    const houseBefore = await amountOf("house");
    const statsBefore = await one<{ free_tastes: number; paid_answers: number; paid_to_souls_micro: number }>("SELECT free_tastes, paid_answers, paid_to_souls_micro FROM stats WHERE id = 1");
    for (let i = 0; i < 6; i++) expect(await askAndCapture(keyId, soul, 50_000)).toMatchObject({ ok: true, funding: "free" });
    expect(await amountOf(`seller:${soul}`)).toBe(0);
    expect(await amountOf("house")).toBe(houseBefore);
    expect(await amountOf("promo_spent")).toBe(spentBefore + 300_000);
    expect(await amountOf(freeBalanceId(keyId))).toBe(3_000_000 - 300_000);
    expect(await one("SELECT free_tastes_count, paid_answers_count, paying_buyers FROM souls WHERE id = ?", soul)).toEqual({
      free_tastes_count: 6,
      paid_answers_count: 0,
      paying_buyers: 0
    });
    expect((await db.prepare("SELECT COUNT(*) AS n FROM answers WHERE api_key_id = ? AND (funding <> 'free' OR seller_micro <> 0)").bind(keyId).first<{ n: number }>())!.n).toBe(0);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM soul_payers WHERE soul_id = ?").bind(soul).first<{ n: number }>())!.n).toBe(0);
    // The site's stats count them as free tastes only, never as paid answers or money to souls.
    expect(await one("SELECT free_tastes, paid_answers, paid_to_souls_micro FROM stats WHERE id = 1")).toEqual({ ...statsBefore, free_tastes: statsBefore.free_tastes + 6 });
    await checkLedger();
  });

  it("a regular free key from the public door still stops at 5 per soul", async () => {
    const res = await mintDemoKey({ db, hasher, ledger: grantLedger, ipSalt: "gift-test-salt", ip: "198.51.100.77", now: new Date(NOW), grantMicro: 1_000_000 });
    if (!res.ok) throw new Error(`mint failed: ${res.reason}`);
    expect(await one("SELECT per_soul_max FROM api_keys WHERE id = ?", res.keyId)).toEqual({ per_soul_max: 5 });
    const soul = await seedSoul(20_000);
    for (let i = 0; i < 5; i++) expect(await askAndCapture(res.keyId, soul, 20_000)).toMatchObject({ ok: true, funding: "free" });
    expect(await chooseFunding({ db, keyId: res.keyId, soulId: soul, priceMicro: 20_000 })).toEqual({ ok: false, reason: "free_limit" });
    expect(await hold(holdArgs(res.keyId, soul, 20_000, "free"))).toEqual({ ok: false, reason: "free_limit" });
    expect(await one("SELECT count, per_soul_max FROM free_taste WHERE key_id = ? AND soul_id = ?", res.keyId, soul)).toEqual({ count: 5, per_soul_max: 5 });
    await checkLedger();
  });
});
