// Task 1.8, P30 and P31 against local D1 in workerd. Each test works in its own UTC month, so tests do not touch each other.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { createStubClient } from "./helpers/stub-client.ts";
import { guardedCall, release, releaseStale, reserve, settle, spendStatus } from "../../src/answer/spend.ts";
import type { SpendDeps } from "../../src/answer/spend.ts";
import { HAIKU_5_5, OPUS_5_5 } from "../../src/anthropic/cost.ts";
import type { MessagesRequest } from "../../src/anthropic/prompt.ts";

const db = env.DB;
let monthCounter = 0;
/** A fresh month per call, far from any real date. */
function deps(capNusd: number): SpendDeps & { month: string } {
  const n = monthCounter++;
  const at = Date.UTC(2100 + Math.floor(n / 12), n % 12, 5);
  return { db, capNusd, now: () => at, month: new Date(at).toISOString().slice(0, 7) };
}

async function row(month: string) {
  return (await db.prepare("SELECT * FROM spend_months WHERE month = ?1").bind(month).first<Record<string, number>>())!;
}

const req = { model: "m", max_tokens: 10, system: [], messages: [] } as MessagesRequest;

describe("P30 spend cap", () => {
  it("spent + reserved never passes the cap, for random concurrent reservations and settlements", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 5000 }),
        fc.array(fc.tuple(fc.integer({ min: 1, max: 2000 }), fc.integer({ min: 0, max: 100 })), { minLength: 1, maxLength: 12 }),
        async (cap, calls) => {
          const d = deps(cap);
          let made = 0;
          let reservedOk = 0;
          await Promise.all(
            calls.map(async ([est, pct]) => {
              const got = await reserve(d, "answer", est);
              if (!got.ok) return;
              reservedOk++;
              made++; // the model would be called here, only after a reservation
              // settle with a real cost between 0 and the estimate (Haiku input is 100 nano per token)
              await settle(d, got.reservation, {
                purpose: "answer",
                model: HAIKU_5_5.model,
                usage: { input_tokens: Math.floor((est * pct) / 100 / 100), output_tokens: 0 }
              });
            })
          );
          const r = await row(d.month);
          expect(r.spent_nusd + r.reserved_nusd).toBeLessThanOrEqual(cap);
          expect(r.reserved_nusd).toBe(0);
          expect(made).toBe(reservedOk);
        }
      ),
      { numRuns: 15 }
    );
  });

  it("reservations that stay open also stay under the cap, and a refusal is counted", async () => {
    const d = deps(1000);
    const results = await Promise.all([400, 400, 400, 400].map((n) => reserve(d, "answer", n)));
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    const r = await row(d.month);
    expect(r.reserved_nusd).toBe(800);
    expect(r.refused_count).toBe(2);
    expect(r.spent_nusd + r.reserved_nusd).toBeLessThanOrEqual(r.cap_nusd);
  });

  it("settles to the real cost, frees the rest, and settling twice changes nothing", async () => {
    const d = deps(10_000_000);
    const got = await reserve(d, "pick", 1_000_000);
    if (!got.ok) throw new Error("expected a reservation");
    const call = { purpose: "pick" as const, refId: "ask_1", model: HAIKU_5_5.model, usage: { input_tokens: 1000, output_tokens: 100 }, firstTokenMs: 12.4, latencyMs: 80 };
    const cost = await settle(d, got.reservation, call);
    expect(cost).toBe(1000 * 100 + 100 * 500);
    await settle(d, got.reservation, call);
    const r = await row(d.month);
    expect(r.spent_nusd).toBe(cost);
    expect(r.reserved_nusd).toBe(0);
    const calls = await db.prepare("SELECT * FROM model_calls WHERE ref_id = 'ask_1'").all<Record<string, unknown>>();
    expect(calls.results).toHaveLength(1);
    expect(calls.results[0]).toMatchObject({ purpose: "pick", model: HAIKU_5_5.model, rate_card: HAIKU_5_5.name, cost_nusd: cost, fallback: 0, first_token_ms: 12, latency_ms: 80 });
  });

  it("release gives the reservation back once; the cron releases old ones", async () => {
    const d = deps(1000);
    const a = await reserve(d, "answer", 300);
    const b = await reserve(d, "answer", 200);
    if (!a.ok || !b.ok) throw new Error("expected reservations");
    expect(await release(d, a.reservation)).toBe(true);
    expect(await release(d, a.reservation)).toBe(false);
    expect((await row(d.month)).reserved_nusd).toBe(200);
    const later = { ...d, now: () => d.now!() + 11 * 60_000 };
    // The database is shared with other tests in this file, so other months may release too.
    expect(await releaseStale(later)).toBeGreaterThanOrEqual(1);
    expect((await row(d.month)).reserved_nusd).toBe(0);
  });

  it("a changed cap applies on the next reservation, and status shows exact decimals", async () => {
    const d = deps(1000);
    expect((await reserve(d, "answer", 900)).ok).toBe(true);
    expect((await reserve(d, "answer", 900)).ok).toBe(false);
    expect((await reserve({ ...d, capNusd: 2000 }, "answer", 900)).ok).toBe(true);
    const s = await spendStatus(d);
    expect(s).toMatchObject({ month: d.month, cap_usd: "0.000002000", reserved_usd: "0.000001800", spent_usd: "0.000000000" });
  });
});

describe("P31 fall-back", () => {
  const primary = { model: OPUS_5_5.model, inputTokensUpperBound: 10_000, maxTokens: 4000 };
  const small = { model: HAIKU_5_5.model, inputTokensUpperBound: 10_000, maxTokens: 4000 };
  const opusEst = 10_000 * 4000 + 4000 * 20_000; // 120,000,000 nano
  const haikuEst = 10_000 * 125 + 4000 * 500; // 3,250,000 nano

  it("uses Opus when it fits", async () => {
    const d = deps(opusEst * 2);
    const stub = createStubClient([{ text: "ok" }]);
    const res = await guardedCall(d, "answer", "a1", primary, small, async (m) => ({ value: (await stub.message({ ...req, model: m })).text, usage: { input_tokens: 10, output_tokens: 5 } }));
    expect(res).toMatchObject({ ok: true, model: OPUS_5_5.model, fallback: false });
    expect(stub.calls[0]?.model).toBe(OPUS_5_5.model);
  });

  it("falls back to Haiku when only Haiku fits, logs fallback = 1, and counts it", async () => {
    const d = deps(opusEst - 1);
    const stub = createStubClient([{ text: "ok" }]);
    const res = await guardedCall(d, "answer", "a2", primary, small, async (m) => ({ value: (await stub.message({ ...req, model: m })).text, usage: { input_tokens: 10, output_tokens: 5 } }));
    expect(res).toMatchObject({ ok: true, model: HAIKU_5_5.model, fallback: true });
    expect(stub.calls.map((c) => c.model)).toEqual([HAIKU_5_5.model]);
    const call = await db.prepare("SELECT model, fallback FROM model_calls WHERE ref_id = 'a2'").first<{ model: string; fallback: number }>();
    expect(call).toEqual({ model: HAIKU_5_5.model, fallback: 1 });
    expect((await row(d.month)).fallback_count).toBe(1);
  });

  it("when both fail, no model is called, nothing is spent, and the caller sees `cap`", async () => {
    const d = deps(haikuEst - 1);
    const stub = createStubClient([]);
    const res = await guardedCall(d, "answer", "a3", primary, small, async (m) => ({ value: (await stub.message({ ...req, model: m })).text, usage: {} }));
    expect(res).toEqual({ ok: false, reason: "cap" });
    expect(stub.calls).toHaveLength(0);
    const r = await row(d.month);
    expect(r.spent_nusd + r.reserved_nusd).toBe(0);
  });

  it("uploads, picks and maps never fall back", async () => {
    for (const purpose of ["check", "pick", "map"] as const) {
      const d = deps(opusEst - 1);
      const stub = createStubClient([]);
      const res = await guardedCall(d, purpose, "u1", primary, small, async (m) => ({ value: (await stub.message({ ...req, model: m })).text, usage: {} }));
      expect(res).toEqual({ ok: false, reason: "cap" });
      expect(stub.calls).toHaveLength(0);
    }
  });

  it("a failing model call releases its reservation and spends nothing", async () => {
    const d = deps(opusEst * 2);
    const stub = createStubClient([{ error: "overloaded", status: 529 }]);
    const res = await guardedCall(d, "answer", "a4", primary, small, async (m) => ({ value: (await stub.message({ ...req, model: m })).text, usage: {} }));
    expect(res).toMatchObject({ ok: false, reason: "error" });
    const r = await row(d.month);
    expect(r.spent_nusd + r.reserved_nusd).toBe(0);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM model_calls WHERE ref_id = 'a4'").first<{ n: number }>())?.n).toBe(0);
  });
});
