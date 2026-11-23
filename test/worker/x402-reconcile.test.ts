// The x402 reconciler (src/payments/x402-reconcile.ts) in workerd with local D1: rows seeded directly, a fake Base node.
// Addresses are made up; no key or secret is real.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { commit, postStatements } from "../../src/ledger/post.ts";
import type { Db } from "../../src/keys/db.ts";
import { setSink } from "../../src/log/redact.ts";
import { NETWORKS } from "../../src/payments/chains.ts";
import { TRANSFER_TOPIC } from "../../src/payments/onchain.ts";
import { reconcileX402 } from "../../src/payments/x402-reconcile.ts";

const db = env.DB;
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const hex = (bytes: number) => `0x${[...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
const pad = (a: string) => `0x${a.slice(2).toLowerCase().padStart(64, "0")}`;

const HOUSE = "0x1111111111111111111111111111111111111111";
const PAYER = "0x2222222222222222222222222222222222222222";
const RPC = "https://rpc.example.test/node";
const NOW = Date.UTC(2026, 10, 19, 12, 0, 0);
const MIN = 60_000;
const PRICE = 50_000;
const SELLER = 35_000;
const HOUSE_CUT = 15_000;

// ---------- the fake Base node ----------
interface Receipt { status: "0x1" | "0x0"; amount: number; to: string }
const receipts = new Map<string, Receipt>();
let rpcCalls = 0;
const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url !== RPC) return new Response("no", { status: 404 });
  rpcCalls++;
  const { method, params } = JSON.parse(String(init?.body));
  let result: unknown = null;
  if (method === "eth_chainId") result = `0x${(8453).toString(16)}`;
  if (method === "eth_blockNumber") result = "0x100";
  if (method === "eth_getBlockByNumber") result = { timestamp: `0x${Math.floor(NOW / 1000).toString(16)}` };
  if (method === "eth_getTransactionReceipt") {
    const r = receipts.get(params[0]);
    result = r
      ? { status: r.status, blockNumber: "0xf0", logs: r.status === "0x1" ? [{ address: NETWORKS.base.usdc, topics: [TRANSFER_TOPIC, pad(PAYER), pad(r.to)], data: `0x${r.amount.toString(16)}` }] : [] }
      : null;
  }
  return Response.json({ jsonrpc: "2.0", id: 1, result });
}) as typeof fetch;

const withRpc = { url: RPC, payTo: HOUSE };
const run = (rpc: { url: string; payTo: string } | null = null, now = NOW) => reconcileX402({ db, now, rpc, fetchImpl: fakeFetch });

// ---------- seeding ----------
async function seedSoul(): Promise<{ soulId: string; sellerBalance: string }> {
  const soulId = uid("soul");
  const sellerBalance = `seller:${soulId}`;
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', 0, ?)").bind(sellerBalance, NOW),
    db
      .prepare("INSERT INTO souls (id, slug, status, price_micro, live_version, seller_balance_id, nonce, paid_answers_count, created_at, updated_at) VALUES (?, ?, 'listed', ?, 1, ?, 'abcdefabcdef', 1, ?, ?)")
      .bind(soulId, soulId, PRICE, sellerBalance, NOW, NOW),
  ]);
  return { soulId, sellerBalance };
}

/** An answered, captured paid answer: the seller holds 70% and the house 30% of the price. */
async function seedCapturedAnswer(): Promise<{ answerId: string; soulId: string; sellerBalance: string }> {
  const { soulId, sellerBalance } = await seedSoul();
  const answerId = uid("ans");
  await db
    .prepare(
      "INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, seller_micro, house_micro, funding, answer, created_at, settled_at) VALUES (?, ?, 1, 'credit', NULL, ?, 'web', 'answered', ?, ?, ?, 'paid', 'seeded answer text', ?, ?)",
    )
    .bind(answerId, soulId, uid("idem"), PRICE, SELLER, HOUSE_CUT, NOW - 20 * MIN, NOW - 20 * MIN)
    .run();
  const d = db as unknown as Db;
  const r = await commit(
    d,
    postStatements({
      db: d,
      id: `seed:${answerId}`,
      kind: "x402_in",
      answerId,
      entries: [{ balanceId: "ext:x402", amount: -PRICE }, { balanceId: sellerBalance, amount: SELLER }, { balanceId: "house", amount: HOUSE_CUT }],
      now: NOW - 20 * MIN,
    }),
  );
  expect(r.ok).toBe(true);
  return { answerId, soulId, sellerBalance };
}

async function seedSettlement(o: { refId: string; status: string; createdAt: number; txHash?: string | null; purpose?: "answer" | "topup"; error?: string | null }): Promise<string> {
  const nonce = hex(32);
  await db
    .prepare("INSERT INTO x402_settlements (nonce, network, payer_handle, purpose, ref_id, amount_micro, status, tx_hash, error, created_at, settled_at) VALUES (?, 'eip155:8453', 'handle-test', ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(nonce, o.purpose ?? "answer", o.refId, PRICE, o.status, o.txHash ?? null, o.error ?? null, o.createdAt, o.status === "pending" || o.status === "settled" ? o.createdAt : null)
    .run();
  return nonce;
}

const settlement = (nonce: string) => db.prepare("SELECT status, error, settled_at FROM x402_settlements WHERE nonce = ?").bind(nonce).first<{ status: string; error: string | null; settled_at: number | null }>();
const answer = (id: string) => db.prepare("SELECT status, answer FROM answers WHERE id = ?").bind(id).first<{ status: string; answer: string | null }>();
const balance = async (id: string) => (await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(id).first<{ amount: number }>())!.amount;
const reversal = (answerId: string) => db.prepare("SELECT id FROM postings WHERE id = ?").bind(`x402void:capture:${answerId}`).first<{ id: string }>();
const postingCount = async () => (await db.prepare("SELECT COUNT(*) AS n FROM postings").first<{ n: number }>())!.n;

let lines: string[] = [];
let restore: () => void = () => {};
beforeEach(async () => {
  // Each test owns the table: the reconciler reads every row, so leftovers from another test would be counted.
  await db.prepare("DELETE FROM x402_settlements").run();
  receipts.clear();
  rpcCalls = 0;
  lines = [];
  restore = setSink((l) => lines.push(l));
});
afterEach(() => restore());
const events = (name: string) => lines.map((l) => JSON.parse(l)).filter((l) => l.event === name);

describe("x402 reconciler: rows stuck in 'settling'", () => {
  it("an answer stuck past 10 minutes is marked failed and its capture reversed: the seller's 70% goes back", async () => {
    const a = await seedCapturedAnswer();
    expect(await balance(a.sellerBalance)).toBe(SELLER);
    const houseBefore = await balance("house");
    const nonce = await seedSettlement({ refId: a.answerId, status: "settling", createdAt: NOW - 11 * MIN });

    const r = await run();
    expect(r.stuck).toBe(1);
    expect(await settlement(nonce)).toMatchObject({ status: "failed", error: "stuck_settling" });
    expect(await answer(a.answerId)).toEqual({ status: "unpaid", answer: null });
    expect(await balance(a.sellerBalance)).toBe(0);
    expect(await balance("house")).toBe(houseBefore - HOUSE_CUT);
    expect(await reversal(a.answerId)).not.toBeNull();
    // Logged with the nonce and the answer id, so the founder can refund by hand if the payment did land.
    const e = events("x402.reconcile_failed");
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ error: "stuck_settling", nonce, ref_id: a.answerId, purpose: "answer", reversed: true });
  });

  it("a row younger than 10 minutes is left alone (a live request may still be settling it)", async () => {
    const a = await seedCapturedAnswer();
    const nonce = await seedSettlement({ refId: a.answerId, status: "settling", createdAt: NOW - 5 * MIN });
    const r = await run();
    expect(r.stuck).toBe(0);
    expect((await settlement(nonce))!.status).toBe("settling");
    expect((await answer(a.answerId))!.status).toBe("answered");
    expect(await balance(a.sellerBalance)).toBe(SELLER);
  });

  it("a stuck top-up is closed as failed with no ledger change (its credit is only granted after settling)", async () => {
    const before = await postingCount();
    const nonce = await seedSettlement({ refId: uid("top"), status: "settling", createdAt: NOW - 30 * MIN, purpose: "topup" });
    const r = await run();
    expect(r.stuckTopups).toBe(1);
    expect(await settlement(nonce)).toMatchObject({ status: "failed", error: "stuck_settling" });
    expect(await postingCount()).toBe(before);
    expect(events("x402.reconcile_failed")[0]).toMatchObject({ purpose: "topup", nonce });
  });

  it("a settle written at the same moment wins: the reconciler's update is conditional on 'settling'", async () => {
    const a = await seedCapturedAnswer();
    const nonce = await seedSettlement({ refId: a.answerId, status: "settling", createdAt: NOW - 11 * MIN });
    // The real settle lands after the reconciler read the row but before it wrote: simulate by settling it first,
    // then running with a database whose first SELECT still returns the stale 'settling' row.
    const stale = await db.prepare("SELECT nonce, network, purpose, ref_id, amount_micro, tx_hash, created_at FROM x402_settlements WHERE nonce = ?").bind(nonce).all();
    await db.prepare("UPDATE x402_settlements SET status = 'settled', tx_hash = ?, settled_at = ? WHERE nonce = ?").bind(hex(32), NOW, nonce).run();
    let first = true;
    const racing = {
      batch: (s: D1PreparedStatement[]) => db.batch(s),
      prepare: (sql: string) => {
        if (first && sql.includes("status = 'settling' AND created_at <=")) {
          first = false;
          return { bind: () => ({ all: async () => stale }) };
        }
        return db.prepare(sql);
      },
    } as unknown as D1Database;
    const r = await reconcileX402({ db: racing, now: NOW, rpc: null });
    expect(r.stuck).toBe(0);
    expect((await settlement(nonce))!.status).toBe("settled");
    expect((await answer(a.answerId))!.status).toBe("answered");
    expect(await balance(a.sellerBalance)).toBe(SELLER);
  });
});

describe("x402 reconciler: settled and pending rows", () => {
  it("a settled row is never touched", async () => {
    const a = await seedCapturedAnswer();
    const nonce = await seedSettlement({ refId: a.answerId, status: "settled", createdAt: NOW - 3 * 60 * MIN, txHash: hex(32) });
    const r = await run(withRpc);
    expect(r).toMatchObject({ stuck: 0, settled: 0, failed: 0, retried: 0 });
    expect((await settlement(nonce))!.status).toBe("settled");
    expect(await balance(a.sellerBalance)).toBe(SELLER);
    expect(rpcCalls).toBe(0);
  });

  it("pending + a successful receipt with the USDC transfer to the house wallet: settled, nothing reversed", async () => {
    const a = await seedCapturedAnswer();
    const tx = hex(32);
    receipts.set(tx, { status: "0x1", amount: PRICE, to: HOUSE });
    const nonce = await seedSettlement({ refId: a.answerId, status: "pending", createdAt: NOW - 20 * MIN, txHash: tx });
    const r = await run(withRpc);
    expect(r.settled).toBe(1);
    expect(await settlement(nonce)).toMatchObject({ status: "settled", settled_at: NOW });
    expect((await answer(a.answerId))!.status).toBe("answered");
    expect(await balance(a.sellerBalance)).toBe(SELLER);
    expect(await reversal(a.answerId)).toBeNull();
  });

  it("pending + a failed receipt (0x0): capture reversed, row failed", async () => {
    const a = await seedCapturedAnswer();
    const tx = hex(32);
    receipts.set(tx, { status: "0x0", amount: PRICE, to: HOUSE });
    const nonce = await seedSettlement({ refId: a.answerId, status: "pending", createdAt: NOW - 20 * MIN, txHash: tx });
    const r = await run(withRpc);
    expect(r.failed).toBe(1);
    expect(await settlement(nonce)).toMatchObject({ status: "failed", error: "tx_failed" });
    expect(await answer(a.answerId)).toEqual({ status: "unpaid", answer: null });
    expect(await balance(a.sellerBalance)).toBe(0);
  });

  it("pending + a successful receipt that paid someone else: reversed as tx_no_transfer", async () => {
    const a = await seedCapturedAnswer();
    const tx = hex(32);
    receipts.set(tx, { status: "0x1", amount: PRICE, to: PAYER });
    const nonce = await seedSettlement({ refId: a.answerId, status: "pending", createdAt: NOW - 20 * MIN, txHash: tx });
    await run(withRpc);
    expect(await settlement(nonce)).toMatchObject({ status: "failed", error: "tx_no_transfer" });
    expect(await balance(a.sellerBalance)).toBe(0);
  });

  it("pending with no receipt: waits under 24 hours, reversed as tx_not_found after", async () => {
    const a = await seedCapturedAnswer();
    const nonce = await seedSettlement({ refId: a.answerId, status: "pending", createdAt: NOW - 60 * MIN, txHash: hex(32) });
    const early = await run(withRpc);
    expect(early.waiting).toBe(1);
    expect((await settlement(nonce))!.status).toBe("pending");
    expect(await balance(a.sellerBalance)).toBe(SELLER);
    const late = await run(withRpc, NOW + 24 * 60 * MIN);
    expect(late.failed).toBe(1);
    expect(await settlement(nonce)).toMatchObject({ status: "failed", error: "tx_not_found" });
    expect(await balance(a.sellerBalance)).toBe(0);
  });

  it("pending younger than 15 minutes is not checked yet", async () => {
    const a = await seedCapturedAnswer();
    const tx = hex(32);
    receipts.set(tx, { status: "0x0", amount: PRICE, to: HOUSE });
    const nonce = await seedSettlement({ refId: a.answerId, status: "pending", createdAt: NOW - 10 * MIN, txHash: tx });
    await run(withRpc);
    expect((await settlement(nonce))!.status).toBe("pending");
    expect(rpcCalls).toBe(0);
  });

  it("pending with no RPC configured: untouched, one log line with the count", async () => {
    const a = await seedCapturedAnswer();
    const n1 = await seedSettlement({ refId: a.answerId, status: "pending", createdAt: NOW - 20 * MIN, txHash: hex(32) });
    const b = await seedCapturedAnswer();
    const n2 = await seedSettlement({ refId: b.answerId, status: "pending", createdAt: NOW - 3 * 24 * 60 * MIN, txHash: hex(32) });
    const r = await run(null);
    expect(r.unchecked).toBe(2);
    expect((await settlement(n1))!.status).toBe("pending");
    expect((await settlement(n2))!.status).toBe("pending");
    expect(await balance(a.sellerBalance)).toBe(SELLER);
    expect(await balance(b.sellerBalance)).toBe(SELLER);
    const e = events("x402.reconcile_pending_unchecked");
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ count: 2, reason: "no_rpc_url" });
  });
});

describe("x402 reconciler: idempotent", () => {
  it("running twice changes nothing more: no second reversal, no status change, no new posting", async () => {
    const stuck = await seedCapturedAnswer();
    const nStuck = await seedSettlement({ refId: stuck.answerId, status: "settling", createdAt: NOW - 11 * MIN });
    const failedTx = hex(32);
    receipts.set(failedTx, { status: "0x0", amount: PRICE, to: HOUSE });
    const bad = await seedCapturedAnswer();
    await seedSettlement({ refId: bad.answerId, status: "pending", createdAt: NOW - 20 * MIN, txHash: failedTx });
    const okTx = hex(32);
    receipts.set(okTx, { status: "0x1", amount: PRICE, to: HOUSE });
    const good = await seedCapturedAnswer();
    await seedSettlement({ refId: good.answerId, status: "pending", createdAt: NOW - 20 * MIN, txHash: okTx });

    const first = await run(withRpc);
    expect(first).toMatchObject({ stuck: 1, failed: 1, settled: 1, retried: 0 });
    const snapshot = {
      postings: await postingCount(),
      house: await balance("house"),
      sellers: [await balance(stuck.sellerBalance), await balance(bad.sellerBalance), await balance(good.sellerBalance)],
      rows: (await db.prepare("SELECT nonce, status, error, settled_at FROM x402_settlements ORDER BY nonce").all()).results,
    };
    expect(snapshot.sellers).toEqual([0, 0, SELLER]);

    const second = await run(withRpc);
    expect(second).toMatchObject({ stuck: 0, stuckTopups: 0, failed: 0, settled: 0, retried: 0 });
    expect(await postingCount()).toBe(snapshot.postings);
    expect(await balance("house")).toBe(snapshot.house);
    expect([await balance(stuck.sellerBalance), await balance(bad.sellerBalance), await balance(good.sellerBalance)]).toEqual(snapshot.sellers);
    expect((await db.prepare("SELECT nonce, status, error, settled_at FROM x402_settlements ORDER BY nonce").all()).results).toEqual(snapshot.rows);
    expect((await settlement(nStuck))!.error).toBe("stuck_settling");
  });

  it("a row this job failed whose reversal never committed is reversed on the next run", async () => {
    const a = await seedCapturedAnswer();
    await seedSettlement({ refId: a.answerId, status: "failed", error: "stuck_settling", createdAt: NOW - 60 * MIN });
    const r = await run();
    expect(r.retried).toBe(1);
    expect((await answer(a.answerId))!.status).toBe("unpaid");
    expect(await balance(a.sellerBalance)).toBe(0);
    expect((await run()).retried).toBe(0);
  });

  it("a failed row written by payAndAsk itself is not the reconciler's to reverse", async () => {
    const a = await seedCapturedAnswer();
    await seedSettlement({ refId: a.answerId, status: "failed", error: "insufficient_funds", createdAt: NOW - 60 * MIN });
    expect((await run()).retried).toBe(0);
    expect(await balance(a.sellerBalance)).toBe(SELLER);
  });
});

describe("x402 reconciler: the cron", () => {
  it("runs from the minute cron at minute 5 of every 10, and not at other minutes", async () => {
    const worker = createWorker({ fetchImpl: fakeFetch });
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext;
    const e = {
      DB: db,
      SOULS: env.SOULS,
      KEY_PEPPER: env.KEY_PEPPER,
      IP_SALT: env.IP_SALT,
      SITE_URL: "https://example.test",
      HOUSE_WALLET: HOUSE,
      X402_NETWORK: "base",
      CDP_API_KEY_ID: "fake-key-id",
      CDP_API_KEY_SECRET: "fake-secret",
    } as unknown as Env;
    const a = await seedCapturedAnswer();
    // The real clock decides "stuck" in the cron, so this row is far in the past.
    const nonce = await seedSettlement({ refId: a.answerId, status: "settling", createdAt: Date.now() - 60 * MIN });
    const at = (minute: number) => Date.UTC(2026, 10, 19, 9, minute, 0);
    await worker.scheduled({ cron: "* * * * *", scheduledTime: at(7) } as ScheduledController, e, ctx);
    await Promise.all(pending);
    expect((await settlement(nonce))!.status).toBe("settling");
    await worker.scheduled({ cron: "* * * * *", scheduledTime: at(15) } as ScheduledController, e, ctx);
    await Promise.all(pending);
    expect(await settlement(nonce)).toMatchObject({ status: "failed", error: "stuck_settling" });
    expect(await balance(a.sellerBalance)).toBe(0);
    expect(events("x402.reconcile")[0]).toMatchObject({ stuck: 1 });
  });
});
