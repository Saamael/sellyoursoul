// kotsu(action="check_setup") through the real MCP endpoints in workerd: Paper #1's findings as a free action.
//   - /mcp with an API key, and /x402/mcp with no key at all
//   - free: no model call, nothing charged, the buyer's balance unchanged
//   - the rule file's text and any key in it never come back
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { AnthropicClient } from "../../src/anthropic/client.ts";
import type { Env } from "../../src/env.ts";
import { generateKey, parseKey } from "../../src/keys/codec.ts";
import { hashKey } from "../../src/keys/hash.ts";
import { post } from "../../src/ledger/post.ts";
import { buyerBalanceId, freeBalanceId } from "../../src/ledger/service.ts";
import { handleMcp } from "../../src/mcp/handler.ts";
import { SIZE_BLOCK } from "../../src/setup-check/evidence.ts";

const db = env.DB;
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const rl = { async limit() { return { success: true }; } } as unknown as RateLimit;

function makeEnv(): Env {
  return {
    DB: db,
    SOULS: env.SOULS,
    ASSETS: { fetch: async () => new Response("ok") },
    RL_IP: rl,
    RL_KEY: rl,
    RL_MINT: rl,
    RL_UP: rl,
    KEY_PEPPER: env.KEY_PEPPER,
    IP_SALT: env.IP_SALT,
    MODEL_STUB: "1",
    SITE_URL: "https://mcp.kotsulab.org",
    ANSWER_MODEL: "claude-haiku-5-5",
    PICK_MODEL: "claude-haiku-5-5",
    CHECK_MODEL: "claude-opus-5-5",
    FALLBACK_MODEL: "claude-haiku-5-5",
    MONTHLY_SPEND_CAP_USD: "200",
    PRICE_MICRO: "50000",
    PAYOUTS_ENABLED: "false",
    MAP_MODE: "off",
    HOUSE_WALLET: "public-house-address"
  } as unknown as Env;
}

/** A model client that fails the test if anything calls it. */
const noModel: AnthropicClient = {
  async message() {
    throw new Error("check_setup must not call a model");
  },
  async stream() {
    throw new Error("check_setup must not call a model");
  },
  async countTokens() {
    throw new Error("check_setup must not call a model");
  }
};

async function seedKey(paid = 200_000): Promise<{ id: string; key: string }> {
  const key = generateKey("sak");
  const parsed = parseKey(key);
  if (!parsed.ok) throw new Error("generated key does not parse");
  const id = uid("key");
  const now = Date.now();
  const hash = await hashKey({ pepper: env.KEY_PEPPER, version: 1 }, parsed.canonical);
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(id), now),
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(id), now),
    db.prepare("INSERT INTO api_keys (id, key_hash, hash_version, balance_id, kind, created_at, revoked_at) VALUES (?, ?, 1, ?, 'standard', ?, NULL)").bind(id, hash, buyerBalanceId(id), now)
  ]);
  const r = await post({ db: db as never, id: uid("topup"), kind: "topup", entries: [{ balanceId: "ext:stripe", amount: -paid }, { balanceId: buyerBalanceId(id), amount: paid }], now });
  expect(r.ok).toBe(true);
  return { id, key };
}

async function call(args: Record<string, unknown>, key: string | null, path = "/mcp") {
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  if (key) headers.authorization = `Bearer ${key}`;
  const req = new Request(`https://mcp.kotsulab.org${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "kotsu", arguments: args } })
  });
  const res = await handleMcp(req, makeEnv(), { waitUntil() {} }, { client: noModel });
  const raw = await res.text();
  const line = (res.headers.get("content-type") ?? "").includes("event-stream") ? raw.split("\n").find((l) => l.startsWith("data:"))?.slice(5) : raw;
  return { status: res.status, raw, result: JSON.parse(line ?? "{}").result };
}

const balance = async (id: string) => (await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(buyerBalanceId(id)).first<{ amount: number }>())?.amount;

describe("kotsu check_setup", () => {
  it("on /mcp: findings by line with the paper's evidence, free, no model call", async () => {
    const k = await seedKey();
    const before = await balance(k.id);
    const r = await call(
      { action: "check_setup", rule_text: "# House rules\n\nUse pnpm.\nYour code's size is measured (tokens, comments excluded).\n", effort: "xhigh", mcp_servers: 6, mcp_servers_used: 1, skills: 30, task: "short_coding" },
      k.key
    );
    expect(r.status).toBe(200);
    expect(r.result.isError).toBeUndefined();
    const s = r.result.structuredContent;
    expect(s.charged_micro).toBe(0);
    expect(s.size_block).toBe(SIZE_BLOCK);
    expect(s.paper.version).toBe("Draft 3");
    const byId = Object.fromEntries(s.findings.map((f: { id: string }) => [f.id, f]));
    expect(byId.size_rule_measured_wording.lines).toEqual([4]);
    expect(byId.effort_xhigh.level).toBe("change");
    expect(byId.unused_tools.level).toBe("change");
    expect(r.result.content[0].text).toMatch(/Free: no model was called and nothing was charged\./);
    expect(await balance(k.id)).toBe(before);
  });

  it("on /x402/mcp: works with no key and no wallet", async () => {
    const r = await call({ action: "check_setup", rule_text: "Write tests first.", effort: "high" }, null, "/x402/mcp");
    expect(r.status).toBe(200);
    expect(r.result.isError).toBeUndefined();
    expect(r.result.structuredContent.findings.map((f: { id: string }) => f.id)).toEqual(["size_rule_missing", "effort_ok"]);
  });

  it("never echoes the rule file or a key in it; the key is reported by class and line", async () => {
    const k = await seedKey();
    const planted = generateKey("sak");
    const r = await call({ action: "check_setup", rule_text: `# Rules\nQuokka-Zebra staging bucket rule\ndeploy token: ${planted}\n` }, k.key);
    expect(r.status).toBe(200);
    const f = r.result.structuredContent.findings[0];
    expect(f).toMatchObject({ id: "secret_in_rule_file", level: "warning", lines: [3] });
    expect(r.raw.includes("Quokka-Zebra")).toBe(false);
    expect(r.raw.includes(planted.slice(4, 16))).toBe(false);
  });

  it("bad input is a coded invalid_input error that charges nothing", async () => {
    const k = await seedKey();
    const r = await call({ action: "check_setup", effort: "turbo" }, k.key);
    expect(r.result.isError).toBe(true);
    expect(r.result.structuredContent.error).toMatchObject({ code: "invalid_input", charged_micro: 0 });
    const w = await call({ action: "check_setup", skills: -3 }, null, "/x402/mcp");
    expect(w.result.isError).toBe(true);
  });

  it("still needs an API key on /mcp (auth before any tool runs, P14)", async () => {
    const r = await call({ action: "check_setup", rule_text: "x" }, null);
    expect(r.status).toBe(401);
  });
});
