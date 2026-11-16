// Task 1.9 properties on local D1 (workerd): P2 to P7 and P43 to P47 (ledger part), plus the error-string map.
// P1 and the append-only source rule run under node: src/ledger/ledger.test.ts.
// Ids and key hashes are generated at runtime. No key-shaped literal appears here.
import { env } from "cloudflare:test";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { mintDemoKey } from "../../src/keys/mint.ts";
import { ERROR_FRAGMENTS, classify, type LedgerFailure } from "../../src/ledger/errors.ts";
import { post } from "../../src/ledger/post.ts";
import {
  buyerBalanceId,
  capture,
  chooseFunding,
  freeBalanceId,
  grant,
  grantLedger,
  hold,
  release,
  sweepExpired,
  type Funding,
} from "../../src/ledger/service.ts";
import { split } from "../../src/ledger/split.ts";

const db = env.DB;
const NOW = 1_800_000_000_000;
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

type Row = Record<string, unknown>;
async function all<T = Row>(sql: string, ...v: unknown[]): Promise<T[]> {
  return (await db.prepare(sql).bind(...v).all<T>()).results;
}
async function one<T = Row>(sql: string, ...v: unknown[]): Promise<T> {
  const r = await db.prepare(sql).bind(...v).first<T>();
  if (!r) throw new Error("no row");
  return r;
}
async function amountOf(id: string): Promise<number> {
  return (await one<{ amount: number }>("SELECT amount FROM balances WHERE id = ?", id)).amount;
}

// ---- seeds ---------------------------------------------------------------
async function seedKey(): Promise<string> {
  const keyId = uid("key");
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(keyId), NOW),
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(keyId), NOW),
    db
      .prepare("INSERT INTO api_keys (id, key_hash, balance_id, kind, created_at) VALUES (?, ?, ?, 'standard', ?)")
      .bind(keyId, uid("hash"), buyerBalanceId(keyId), NOW),
  ]);
  return keyId;
}
async function seedSoul(priceMicro: number): Promise<string> {
  const soulId = uid("soul");
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', 0, ?)").bind(`seller:${soulId}`, NOW),
    db
      .prepare("INSERT INTO souls (id, slug, status, price_micro, seller_balance_id, nonce, created_at, updated_at) VALUES (?, ?, 'listed', ?, ?, 'abcdef012345', ?, ?)")
      .bind(soulId, soulId, priceMicro, `seller:${soulId}`, NOW, NOW),
  ]);
  return soulId;
}
async function topup(keyId: string, amount: number): Promise<void> {
  const r = await post({
    db,
    id: uid("topup"),
    kind: "topup",
    entries: [
      { balanceId: "ext:stripe", amount: -amount },
      { balanceId: buyerBalanceId(keyId), amount },
    ],
    now: NOW,
  });
  expect(r.ok).toBe(true);
}
async function grantFree(keyId: string, amountMicro = 1_000_000): Promise<void> {
  const r = await grant({ db, keyId, balanceId: freeBalanceId(keyId), amountMicro, now: NOW });
  expect(r.ok).toBe(true);
}

let seq = 0;
const holdArgs = (keyId: string, soulId: string, priceMicro: number, funding: Funding, idemKey = uid("idem"), answerId = uid("ans")) => ({
  db,
  answerId,
  keyId,
  soulId,
  soulVersion: 1,
  idemKey,
  channel: "mcp" as const,
  priceMicro,
  funding,
  now: NOW + ++seq,
});

// ---- invariants (P2, P3, P4, P5, P43, P44, P47) ------------------------------
async function expectNone(label: string, sql: string): Promise<void> {
  const rows = await all(sql);
  expect(rows, label).toEqual([]);
}

async function checkInvariants(): Promise<void> {
  // P3: the sum of all balances is 0 and each balance equals the sum of its entries.
  expect((await one<{ s: number }>("SELECT COALESCE(SUM(amount),0) AS s FROM balances")).s, "sum of balances").toBe(0);
  await expectNone(
    "balance <> sum of entries",
    "SELECT b.id FROM balances b WHERE b.amount <> COALESCE((SELECT SUM(amount) FROM ledger_entries e WHERE e.balance_id = b.id), 0)",
  );
  // P2: only external balances may be negative.
  await expectNone("negative balance", "SELECT id FROM balances WHERE kind <> 'external' AND amount < 0");
  // P4: every posting has a seal that matches its entries, sums to 0, and counts at least 2.
  await expectNone(
    "unsealed or wrong seal",
    `SELECT p.id FROM postings p LEFT JOIN posting_seals s ON s.posting_id = p.id
     WHERE s.posting_id IS NULL OR s.total <> 0 OR s.entry_count < 2
        OR s.entry_count <> (SELECT COUNT(*) FROM ledger_entries e WHERE e.posting_id = p.id)
        OR s.total <> (SELECT COALESCE(SUM(amount),0) FROM ledger_entries e WHERE e.posting_id = p.id)`,
  );
  // Holds are exactly the pending answers.
  for (const [escrow, funding] of [["escrow", "paid"], ["escrow_free", "free"]] as const) {
    const pending = await one<{ s: number }>("SELECT COALESCE(SUM(price_micro),0) AS s FROM answers WHERE status = 'pending' AND funding = ?", funding);
    expect(await amountOf(escrow), `${escrow} holds the pending ${funding} answers`).toBe(pending.s);
  }
  // P5: a settlement exists exactly for settled answers; charged exactly when answered.
  await expectNone(
    "settlement mismatch",
    `SELECT a.id FROM answers a LEFT JOIN settlements s ON s.answer_id = a.id
     WHERE (a.status = 'pending' AND s.answer_id IS NOT NULL)
        OR (a.status <> 'pending' AND s.answer_id IS NULL)
        OR (a.status = 'answered' AND s.outcome <> 'charged')
        OR (a.status NOT IN ('pending','answered') AND s.outcome <> 'free')`,
  );
  // P43 (a): no posting with a seller entry has a free, escrow_free, promo or promo_spent entry.
  await expectNone(
    "seller entry beside free money",
    `SELECT DISTINCT posting_id FROM ledger_entries WHERE balance_id LIKE 'seller:%' AND posting_id IN
       (SELECT posting_id FROM ledger_entries WHERE balance_id LIKE 'free:%' OR balance_id IN ('escrow_free','promo','promo_spent'))`,
  );
  // P43 (b): each seller balance equals the seller_micro of its paid answers.
  await expectNone(
    "seller balance <> paid answers",
    `SELECT b.id FROM balances b WHERE b.kind = 'seller' AND b.amount <> COALESCE(
       (SELECT SUM(a.seller_micro) FROM answers a JOIN souls s ON s.id = a.soul_id
        WHERE s.seller_balance_id = b.id AND a.funding IN ('paid','x402') AND a.status = 'answered'), 0)`,
  );
  // P43 (c): a free answer has seller_micro 0.
  await expectNone("free answer with seller money", "SELECT id FROM answers WHERE funding = 'free' AND COALESCE(seller_micro,0) <> 0");
  // P44: free: balances are credited only by grant and release_free; a grant comes from promo; top-ups never touch free:.
  await expectNone(
    "free credit from the wrong posting",
    `SELECT e.id FROM ledger_entries e JOIN postings p ON p.id = e.posting_id
     WHERE e.balance_id LIKE 'free:%' AND e.amount > 0 AND p.kind NOT IN ('grant','release_free')`,
  );
  await expectNone(
    "grant not from promo",
    `SELECT p.id FROM postings p WHERE p.kind = 'grant' AND NOT EXISTS (SELECT 1 FROM ledger_entries e WHERE e.posting_id = p.id AND e.balance_id = 'promo' AND e.amount < 0)`,
  );
  await expectNone(
    "free and paid mixed in one answer",
    `SELECT p.answer_id FROM postings p JOIN ledger_entries e ON e.posting_id = p.id WHERE p.answer_id IS NOT NULL
     GROUP BY p.answer_id
     HAVING SUM(e.balance_id LIKE 'buyer:%') > 0 AND SUM(e.balance_id LIKE 'free:%') > 0`,
  );
  await expectNone("promo_spent without an answer", "SELECT e.id FROM ledger_entries e JOIN postings p ON p.id = e.posting_id WHERE e.balance_id = 'promo_spent' AND p.kind <> 'capture_free'");
  // P45: free_taste equals the free answers that are pending or answered, and never exceeds 5.
  await expectNone(
    "free_taste mismatch",
    `SELECT t.key_id FROM free_taste t WHERE t.count > 5 OR t.count <> (SELECT COUNT(*) FROM answers a
       WHERE a.api_key_id = t.key_id AND a.soul_id = t.soul_id AND a.funding = 'free' AND a.status IN ('pending','answered'))`,
  );
  // P47: paying_buyers is the number of distinct paying buyers; counters count their own kind only.
  await expectNone(
    "ranking counters",
    `SELECT s.id FROM souls s WHERE
       s.paying_buyers <> (SELECT COUNT(DISTINCT a.api_key_id) FROM answers a WHERE a.soul_id = s.id AND a.funding IN ('paid','x402') AND a.status = 'answered')
    OR s.paying_buyers <> (SELECT COUNT(*) FROM soul_payers p WHERE p.soul_id = s.id)
    OR s.paid_answers_count <> (SELECT COUNT(*) FROM answers a WHERE a.soul_id = s.id AND a.funding = 'paid' AND a.status = 'answered')
    OR s.free_tastes_count <> (SELECT COUNT(*) FROM answers a WHERE a.soul_id = s.id AND a.funding = 'free' AND a.status = 'answered')`,
  );
  await expectNone("free payers", "SELECT p.soul_id FROM soul_payers p WHERE NOT EXISTS (SELECT 1 FROM answers a WHERE a.soul_id = p.soul_id AND a.api_key_id = p.payer_id AND a.funding = 'paid' AND a.status = 'answered')");
}

async function sellerTotal(): Promise<number> {
  return (await one<{ s: number }>("SELECT COALESCE(SUM(amount),0) AS s FROM balances WHERE kind = 'seller'")).s;
}

// ---- a model of one ask -------------------------------------------------------
type Outcome = "capture" | "release" | "pending" | "race";

/** funding choice, hold, then the outcome. Returns what happened. */
async function ask(keyId: string, soulId: string, price: number, outcome: Outcome) {
  const choice = await chooseFunding({ db, keyId, soulId, priceMicro: price });
  if (!choice.ok) return { held: false as const, reason: choice.reason };
  const args = holdArgs(keyId, soulId, price, choice.funding);
  const h = await hold(args);
  if (!h.ok) return { held: false as const, reason: h.reason };
  const now = args.now + 1;
  let settled: string = "pending";
  if (outcome === "capture") settled = (await capture({ db, answerId: args.answerId, now })).ok ? "captured" : "lost";
  else if (outcome === "release") settled = (await release({ db, answerId: args.answerId, now, status: "withdrawn" })).ok ? "released" : "lost";
  else if (outcome === "race") {
    const [c, r] = await Promise.all([capture({ db, answerId: args.answerId, now }), release({ db, answerId: args.answerId, now, status: "failed" })]);
    expect([c.ok, r.ok].filter(Boolean).length, "exactly one of capture and release wins").toBe(1);
    settled = c.ok ? "captured" : "released";
  }
  return { held: true as const, funding: choice.funding, answerId: args.answerId, settled };
}

type Op =
  | { t: "topup"; k: number; n: number }
  | { t: "grant"; k: number }
  | { t: "ask"; k: number; s: number; out: Outcome }
  | { t: "replay"; k: number; s: number }
  | { t: "burst"; k: number; s: number; n: number }
  | { t: "sweep" };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ t: fc.constant("topup" as const), k: fc.nat(2), n: fc.integer({ min: 1, max: 600_000 }) }),
  fc.record({ t: fc.constant("grant" as const), k: fc.nat(2) }),
  fc.record({ t: fc.constant("ask" as const), k: fc.nat(2), s: fc.nat(1), out: fc.constantFrom<Outcome>("capture", "capture", "release", "pending", "race") }),
  fc.record({ t: fc.constant("replay" as const), k: fc.nat(2), s: fc.nat(1) }),
  fc.record({ t: fc.constant("burst" as const), k: fc.nat(2), s: fc.nat(1), n: fc.integer({ min: 2, max: 6 }) }),
  fc.record({ t: fc.constant("sweep" as const) }),
);

describe("ledger properties on local D1", () => {
  it("P2 P3 P4 P5 P43 P44 P45 P47: random command sequences keep every invariant after every step", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 1, maxLength: 12 }), fc.integer({ min: 20_000, max: 200_000 }), async (ops, price) => {
        const keys = [await seedKey(), await seedKey(), await seedKey()];
        const souls = [await seedSoul(price), await seedSoul(price)];
        for (const op of ops) {
          const before = await sellerTotal();
          let onlyFree = false;
          if (op.t === "topup") await topup(keys[op.k]!, op.n);
          else if (op.t === "grant") await grant({ db, keyId: keys[op.k]!, balanceId: freeBalanceId(keys[op.k]!), amountMicro: 1_000_000, now: NOW });
          else if (op.t === "ask") {
            const r = await ask(keys[op.k]!, souls[op.s]!, price, op.out);
            onlyFree = r.held && r.funding === "free";
          } else if (op.t === "replay") {
            // P6: the same (key, idem key) twice: one hold, one answer.
            const choice = await chooseFunding({ db, keyId: keys[op.k]!, soulId: souls[op.s]!, priceMicro: price });
            if (choice.ok) {
              const idem = uid("idem");
              const first = holdArgs(keys[op.k]!, souls[op.s]!, price, choice.funding, idem);
              const second = holdArgs(keys[op.k]!, souls[op.s]!, price, choice.funding, idem);
              const a = await hold(first);
              const b = await hold(second);
              expect(a.ok).toBe(true);
              // A repeat is refused. With the balance short for a second hold, the credit check can fire first.
              expect(b.ok).toBe(false);
              if (!b.ok) expect(["idem_replay", "not_enough_credit", "free_limit"]).toContain(b.reason);
              await capture({ db, answerId: first.answerId, now: first.now + 1 });
              const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM answers WHERE api_key_id = ? AND idem_key = ?", keys[op.k], idem);
              expect(n.n).toBe(1);
            }
          } else if (op.t === "burst") {
            await Promise.all(Array.from({ length: op.n }, () => ask(keys[op.k]!, souls[op.s]!, price, "capture")));
          } else await sweepExpired({ db, now: NOW + 10_000_000_000 });
          await checkInvariants();
          // P43 (d): a step whose only charge was free credit leaves the sellers' total unchanged.
          if (onlyFree) expect(await sellerTotal()).toBe(before);
        }
      }),
      { numRuns: 15 },
    );
  }, 120_000);

  it("P1 on the ledger: a paid capture pays split(p), and the entries sum to the price", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 20_000, max: 200_000 }), async (price) => {
        const key = await seedKey();
        const soul = await seedSoul(price);
        await topup(key, price);
        const args = holdArgs(key, soul, price, "paid");
        expect((await hold(args)).ok).toBe(true);
        expect((await capture({ db, answerId: args.answerId, now: args.now + 1 })).ok).toBe(true);
        const { seller, house } = split(price);
        expect(await amountOf(`seller:${soul}`)).toBe(seller);
        expect(await amountOf(buyerBalanceId(key))).toBe(0);
        const a = await one<{ seller_micro: number; house_micro: number }>("SELECT seller_micro, house_micro FROM answers WHERE id = ?", args.answerId);
        expect(a.seller_micro + a.house_micro).toBe(price);
        expect(a.seller_micro).toBe(seller);
      }),
      { numRuns: 20 },
    );
  }, 60_000);

  it("P5: a release gives the buyer back every micro, and a late capture is a no-op", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 20_000, max: 200_000 }), fc.constantFrom("not_covered", "needs_context", "refused", "withdrawn", "failed", "unpaid" as const), async (price, status) => {
        const key = await seedKey();
        const soul = await seedSoul(price);
        await topup(key, price * 2);
        const args = holdArgs(key, soul, price, "paid");
        await hold(args);
        expect(await amountOf(buyerBalanceId(key))).toBe(price);
        const rel = await release({ db, answerId: args.answerId, now: args.now + 1, status: status as "refused" });
        expect(rel.ok).toBe(true);
        expect(await amountOf(buyerBalanceId(key))).toBe(price * 2);
        expect((await capture({ db, answerId: args.answerId, now: args.now + 2 })).ok).toBe(false);
        expect(await amountOf(`seller:${soul}`)).toBe(0);
        expect((await one<{ n: number }>("SELECT COUNT(*) AS n FROM settlements WHERE answer_id = ?", args.answerId)).n).toBe(1);
        await checkInvariants();
      }),
      { numRuns: 15 },
    );
  }, 60_000);

  it("P5: a capture and a release at once leave one settlement, even when the pending read is stale", async () => {
    const key = await seedKey();
    const soul = await seedSoul(50_000);
    await topup(key, 50_000);
    const args = holdArgs(key, soul, 50_000, "paid");
    await hold(args);
    // Both settle statements are built from the same pending row, so only the settlements key can stop the second.
    const [c, r] = await Promise.all([capture({ db, answerId: args.answerId, now: NOW + 100 }), release({ db, answerId: args.answerId, now: NOW + 100 })]);
    expect([c.ok, r.ok].filter(Boolean)).toHaveLength(1);
    expect((await one<{ n: number }>("SELECT COUNT(*) AS n FROM settlements WHERE answer_id = ?", args.answerId)).n).toBe(1);
    await checkInvariants();
  });

  it("P6: N concurrent holds with one (key, idem key) give one hold and one answer", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 2, max: 8 }), fc.constantFrom<Funding>("paid", "free"), async (n, funding) => {
        const key = await seedKey();
        const soul = await seedSoul(50_000);
        if (funding === "paid") await topup(key, 1_000_000);
        else await grantFree(key);
        const idem = uid("idem");
        const results = await Promise.all(Array.from({ length: n }, () => hold(holdArgs(key, soul, 50_000, funding, idem))));
        expect(results.filter((r) => r.ok)).toHaveLength(1);
        for (const r of results) if (!r.ok) expect(["idem_replay", "already_posted"]).toContain(r.reason);
        expect((await one<{ n: number }>("SELECT COUNT(*) AS n FROM answers WHERE api_key_id = ? AND idem_key = ?", key, idem)).n).toBe(1);
        const spent = funding === "paid" ? 1_000_000 - (await amountOf(buyerBalanceId(key))) : 1_000_000 - (await amountOf(freeBalanceId(key)));
        expect(spent).toBe(50_000);
        await checkInvariants();
      }),
      { numRuns: 10 },
    );
  }, 60_000);

  it("P7: with balance b and N concurrent asks at price p, exactly min(N, floor(b / p)) holds succeed", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 20_000, max: 200_000 }), fc.integer({ min: 0, max: 600_000 }), fc.integer({ min: 1, max: 10 }), async (price, extra, n) => {
        const key = await seedKey();
        const soul = await seedSoul(price);
        const b = 3 * price + extra;
        await topup(key, b);
        const results = await Promise.all(Array.from({ length: n }, () => hold(holdArgs(key, soul, price, "paid"))));
        expect(results.filter((r) => r.ok).length).toBe(Math.min(n, Math.floor(b / price)));
        for (const r of results) if (!r.ok) expect(r.reason).toBe("not_enough_credit");
        expect(await amountOf(buyerBalanceId(key))).toBeGreaterThanOrEqual(0);
        await checkInvariants();
      }),
      { numRuns: 15 },
    );
  }, 60_000);

  it("P45: N concurrent free asks from one key to one soul make at most 5 holds, and a release gives a taste back", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 20_000, max: 166_666 }), fc.integer({ min: 6, max: 12 }), async (price, n) => {
        const key = await seedKey();
        const soul = await seedSoul(price);
        await grantFree(key, 1_000_000);
        const hs = Array.from({ length: n }, () => holdArgs(key, soul, price, "free"));
        const results = await Promise.all(hs.map((h) => hold(h)));
        expect(results.filter((r) => r.ok)).toHaveLength(5);
        for (const r of results) if (!r.ok) expect(r.reason).toBe("free_limit");
        expect((await one<{ count: number }>("SELECT count FROM free_taste WHERE key_id = ? AND soul_id = ?", key, soul)).count).toBe(5);
        // The funding choice says so before any model call.
        expect(await chooseFunding({ db, keyId: key, soulId: soul, priceMicro: price })).toEqual({ ok: false, reason: "free_limit" });
        // A released free hold gives the taste back.
        const held = hs.filter((_, i) => results[i]!.ok);
        expect((await release({ db, answerId: held[0]!.answerId, now: NOW + 500, status: "withdrawn" })).ok).toBe(true);
        expect((await one<{ count: number }>("SELECT count FROM free_taste WHERE key_id = ? AND soul_id = ?", key, soul)).count).toBe(4);
        expect((await hold(holdArgs(key, soul, price, "free"))).ok).toBe(true);
        await checkInvariants();
      }),
      { numRuns: 8 },
    );
  }, 60_000);

  it("P43 P44: free asks pay the seller 0, count as free tastes, and spend promo", async () => {
    const key = await seedKey();
    const soul = await seedSoul(50_000);
    await grantFree(key);
    const promoBefore = await amountOf("promo");
    const spentBefore = await amountOf("promo_spent");
    const sellers = await sellerTotal();
    const stats = await one<{ free_tastes: number; paid_answers: number; paid_to_souls_micro: number }>("SELECT free_tastes, paid_answers, paid_to_souls_micro FROM stats WHERE id = 1");
    const r = await ask(key, soul, 50_000, "capture");
    expect(r).toMatchObject({ held: true, funding: "free", settled: "captured" });
    expect(await sellerTotal()).toBe(sellers);
    expect(await amountOf(`seller:${soul}`)).toBe(0);
    expect(await amountOf("house")).toBeGreaterThanOrEqual(0);
    expect(await amountOf("promo_spent")).toBe(spentBefore + 50_000);
    expect(await amountOf("promo")).toBe(promoBefore);
    const row = await one<Row>("SELECT free_tastes_count, paid_answers_count, paying_buyers FROM souls WHERE id = ?", soul);
    expect(row).toMatchObject({ free_tastes_count: 1, paid_answers_count: 0, paying_buyers: 0 });
    const after = await one<{ free_tastes: number; paid_answers: number; paid_to_souls_micro: number }>("SELECT free_tastes, paid_answers, paid_to_souls_micro FROM stats WHERE id = 1");
    expect(after).toEqual({ free_tastes: stats.free_tastes + 1, paid_answers: stats.paid_answers, paid_to_souls_micro: stats.paid_to_souls_micro });
    expect((await all("SELECT * FROM soul_payers WHERE soul_id = ?", soul))).toEqual([]);
    // The table CHECK refuses a free answer with seller money.
    const err = await db.prepare("UPDATE answers SET seller_micro = 1 WHERE funding = 'free' AND soul_id = ?").bind(soul).run().then(() => "", (e: Error) => e.message);
    expect(err).toContain("CHECK constraint failed");
    await checkInvariants();
  });

  it("P43 P44: a free key with paid credit pays the seller only from the paid balance", async () => {
    const key = await seedKey();
    const soul = await seedSoul(50_000);
    await grantFree(key, 50_000);
    await topup(key, 100_000);
    expect(await ask(key, soul, 50_000, "capture")).toMatchObject({ funding: "free" });
    expect(await ask(key, soul, 50_000, "capture")).toMatchObject({ funding: "paid" });
    expect(await amountOf(`seller:${soul}`)).toBe(35_000);
    expect(await amountOf(freeBalanceId(key))).toBe(0);
    await checkInvariants();
  });

  it("P47: paying_buyers counts distinct paying buyers; free tastes and repeat asks leave it alone; a self-asking seller loses the house cut", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.record({ k: fc.nat(3), free: fc.boolean() }), { minLength: 1, maxLength: 10 }), async (history) => {
        const keys = [await seedKey(), await seedKey(), await seedKey(), await seedKey()];
        const soul = await seedSoul(50_000);
        const payers = new Set<number>();
        for (const h of history) {
          const key = keys[h.k]!;
          if (h.free) {
            await grantFree(key, 50_000).catch(() => undefined);
          }
          const r = await ask(key, soul, 50_000, "capture");
          if (!h.free && !r.held) {
            await topup(key, 50_000);
            const again = await ask(key, soul, 50_000, "capture");
            if (again.held && again.funding === "paid") payers.add(h.k);
          } else if (r.held && r.funding === "paid") payers.add(h.k);
        }
        const row = await one<{ paying_buyers: number }>("SELECT paying_buyers FROM souls WHERE id = ?", soul);
        expect(row.paying_buyers).toBe(payers.size);
        await checkInvariants();
      }),
      { numRuns: 15 },
    );

    const owner = await seedKey();
    const soul = await seedSoul(50_000);
    await topup(owner, 100_000);
    const start = await amountOf(buyerBalanceId(owner));
    await ask(owner, soul, 50_000, "capture");
    await ask(owner, soul, 50_000, "capture");
    const sellerGot = await amountOf(`seller:${soul}`);
    expect(sellerGot - (start - (await amountOf(buyerBalanceId(owner))))).toBe(-30_000); // 2 x (35,000 - 50,000)
    expect((await one<{ paying_buyers: number }>("SELECT paying_buyers FROM souls WHERE id = ?", soul)).paying_buyers).toBe(1);
  });

  it("P4: unbalanced and lone entries are refused and leave no trace", async () => {
    const key = await seedKey();
    await topup(key, 1000);
    const postings = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM postings")).n;
    const entries = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM ledger_entries")).n;
    const bad = [
      [{ balanceId: "ext:stripe", amount: -999 }, { balanceId: buyerBalanceId(key), amount: 1000 }],
      [{ balanceId: buyerBalanceId(key), amount: 5 }],
    ];
    for (const e of bad) {
      expect(await post({ db, id: uid("topup"), kind: "topup", entries: e, now: NOW })).toEqual({ ok: false, reason: "unbalanced" });
    }
    expect((await one<{ n: number }>("SELECT COUNT(*) AS n FROM postings")).n).toBe(postings);
    expect((await one<{ n: number }>("SELECT COUNT(*) AS n FROM ledger_entries")).n).toBe(entries);
    expect(await amountOf(buyerBalanceId(key))).toBe(1000);
    await checkInvariants();
  });

  it("a posting id used twice changes nothing the second time", async () => {
    const key = await seedKey();
    const entries = [
      { balanceId: "ext:stripe", amount: -700 },
      { balanceId: buyerBalanceId(key), amount: 700 },
    ];
    const id = uid("topup");
    expect(await post({ db, id, kind: "topup", entries, now: NOW })).toEqual({ ok: true });
    expect(await post({ db, id, kind: "topup", entries, now: NOW })).toEqual({ ok: false, reason: "already_posted" });
    expect(await amountOf(buyerBalanceId(key))).toBe(700);
  });

  it("a hold without enough credit is refused and changes nothing", async () => {
    const key = await seedKey();
    const soul = await seedSoul(50_000);
    await topup(key, 49_999);
    const r = await hold(holdArgs(key, soul, 50_000, "paid"));
    expect(r).toEqual({ ok: false, reason: "not_enough_credit" });
    expect((await one<{ n: number }>("SELECT COUNT(*) AS n FROM answers WHERE soul_id = ?", soul)).n).toBe(0);
    expect(await chooseFunding({ db, keyId: key, soulId: soul, priceMicro: 50_000 })).toEqual({ ok: false, reason: "no_credit" });
    await checkInvariants();
  });
});

describe("grant and the mint", () => {
  it("P11: grants never take more than the promo pool holds, and a short pool rolls the whole mint back", async () => {
    const pool = await amountOf("promo");
    const keys = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM api_keys")).n;
    const hasher = hasherFromEnv({ KEY_PEPPER: "test-pepper-not-a-secret" } as never);
    const tooBig = await mintDemoKey({ db, hasher, ledger: grantLedger, ipSalt: "salt", ip: "203.0.113.9", now: new Date(NOW), grantMicro: pool + 1 });
    expect(tooBig).toEqual({ ok: false, reason: "pool_empty", error: "promo_empty" });
    expect((await one<{ n: number }>("SELECT COUNT(*) AS n FROM api_keys")).n).toBe(keys);
    expect(await amountOf("promo")).toBe(pool);

    const ok = await mintDemoKey({ db, hasher, ledger: grantLedger, ipSalt: "salt", ip: "203.0.113.10", now: new Date(NOW), grantMicro: 1_000_000 });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(await amountOf(ok.balanceId)).toBe(1_000_000);
      expect((await one<{ kind: string }>("SELECT kind FROM postings WHERE id = ?", `grant:${ok.keyId}`)).kind).toBe("grant");
    }
    expect(await amountOf("promo")).toBe(pool - 1_000_000);
    await checkInvariants();
  });

  it("grant needs a positive integer", () => {
    expect(() => grantLedger.grantStatements({ db, keyId: "k", balanceId: "b", amountMicro: 0, now: NOW })).toThrow();
    expect(() => grantLedger.grantStatements({ db, keyId: "k", balanceId: "b", amountMicro: 1.5, now: NOW })).toThrow();
  });
});

describe("error-string map against the migrated schema", () => {
  it("each mapped fragment is what D1 says today, and classify maps it to its reason", async () => {
    const key = await seedKey();
    const soul = await seedSoul(50_000);
    await topup(key, 100_000);
    const args = holdArgs(key, soul, 50_000, "paid");
    await hold(args);
    await capture({ db, answerId: args.answerId, now: NOW + 1 });
    const free = await seedKey();
    await grantFree(free);
    for (let i = 0; i < 5; i++) expect((await hold(holdArgs(free, soul, 20_000, "free"))).ok).toBe(true);

    const sealed = (id: string, entries: Array<[string, number]>) => [
      db.prepare("INSERT INTO postings (id, kind, created_at) VALUES (?, 'topup', 0)").bind(id),
      ...entries.flatMap(([b, n]) => [
        db.prepare("INSERT INTO ledger_entries (posting_id, balance_id, amount, created_at) VALUES (?, ?, ?, 0)").bind(id, b, n),
        db.prepare("UPDATE balances SET amount = amount + ? WHERE id = ?").bind(n, b),
      ]),
      db.prepare("INSERT INTO posting_seals (posting_id, entry_count, total) SELECT posting_id, COUNT(*), SUM(amount) FROM ledger_entries WHERE posting_id = ? GROUP BY posting_id").bind(id),
    ];
    const cases: Array<[LedgerFailure, string, () => Promise<unknown>]> = [
      ["not_enough_credit", "CHECK constraint failed: kind = 'external' OR amount >= 0", () => db.prepare("UPDATE balances SET amount = -1 WHERE id = 'house'").run()],
      ["free_limit", "CHECK constraint failed: count <= per_soul_max", () => db.prepare("UPDATE free_taste SET count = 6 WHERE key_id = ?").bind(free).run()],
      ["unbalanced", "CHECK constraint failed: total = 0", () => db.batch(sealed(uid("t"), [["house", 5], ["promo_spent", 3]]))],
      ["unbalanced", "CHECK constraint failed: entry_count >= 2", () => db.batch(sealed(uid("t"), [["house", 5]]))],
      ["already_posted", "UNIQUE constraint failed: postings.id", () => db.prepare("INSERT INTO postings (id, kind, created_at) VALUES (?, 'hold', 0)").bind(`hold:${args.answerId}`).run()],
      ["already_settled", "UNIQUE constraint failed: settlements.answer_id", () => db.prepare("INSERT INTO settlements (answer_id, outcome, posting_id, created_at) VALUES (?, 'free', ?, 0)").bind(args.answerId, uid("p")).run()],
      [
        "idem_replay",
        "UNIQUE constraint failed: answers.api_key_id, answers.idem_key",
        () => db.prepare("INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, created_at) VALUES (?, ?, 1, 'credit', ?, ?, 'web', 'pending', 1, 0)").bind(uid("ans"), soul, key, args.idemKey).run(),
      ],
      ["answer_exists", "UNIQUE constraint failed: answers.id", () => db.prepare("INSERT INTO answers (id, soul_id, soul_version, payer, idem_key, channel, status, price_micro, created_at) VALUES (?, ?, 1, 'credit', ?, 'web', 'pending', 1, 0)").bind(args.answerId, soul, uid("idem")).run()],
    ];
    for (const [reason, fragment, run] of cases) {
      const message = await run().then(() => "", (e: Error) => e.message);
      expect(message, `${reason}: ${fragment}`).toContain(fragment);
      expect(classify(new Error(message)), fragment).toBe(reason);
    }
    // Every entry in the map was provoked.
    expect(cases.map((c) => c[1]).sort()).toEqual(ERROR_FRAGMENTS.map((f) => f[1]).sort());
    // The hold service reports a repeated idem key as idem_replay.
    expect(await hold(holdArgs(key, soul, 50_000, "paid", args.idemKey))).toEqual({ ok: false, reason: "idem_replay" });
    expect(classify(new Error("D1_ERROR: something else"))).toBeNull();
    await checkInvariants();
  });
});
