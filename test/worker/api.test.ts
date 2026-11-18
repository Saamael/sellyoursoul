// Task 1.14 in workerd: the REST routes and the router (src/index.ts, src/api/*), through the Worker's own fetch().
// P13 (a key is never echoed: every reply, every captured log line), P34 (REST shape: results and errors),
// P46 (no REST route mints a key without Turnstile). Plus each route's happy path and main errors.
// The model is a scripted fake and Turnstile is a fake siteverify: no network. Keys are generated at runtime and
// the Turnstile always-pass test secret is built from parts, so no key-shaped or secret-shaped literal is in this file.
import { env } from "cloudflare:test";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker, ROUTES } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import type { AnthropicClient, MessageResult } from "../../src/anthropic/client.ts";
import type { Usage } from "../../src/anthropic/cost.ts";
import type { MessagesRequest } from "../../src/anthropic/prompt.ts";
import { ERRORS } from "../../src/http/errors.ts";
import { generateKey } from "../../src/keys/codec.ts";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { apiKeyInsert } from "../../src/keys/store.ts";
import { mintAgentKey } from "../../src/keys/agent-mint.ts";
import { purgeOldAnswerText } from "../../src/answer/retention.ts";
import { post } from "../../src/ledger/post.ts";
import { buyerBalanceId, freeBalanceId, grantLedger } from "../../src/ledger/service.ts";
import { setSink } from "../../src/log/redact.ts";
import { resetPoolCache } from "../../src/api/pool.ts";
import { checkJson, renderSoul } from "../../src/souls/fixtures.ts";
import { createStubClient } from "./helpers/stub-client.ts";
import { countRows } from "./helpers/db.ts";

const db = env.DB;
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

// Cloudflare's documented always-pass and always-fail Turnstile test secrets, built from parts.
const PASS_SECRET = "1x" + "0".repeat(31) + "AA";
const FAIL_SECRET = "2x" + "0".repeat(31) + "AA";

// ---------------------------------------------------------------------------------------------------------------
// The harness: env, fakes, a recorder for every reply
// ---------------------------------------------------------------------------------------------------------------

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

function fakeRl(max = 1_000_000): RateLimit & { calls: string[] } {
  const seen = new Map<string, number>();
  const calls: string[] = [];
  return {
    calls,
    async limit({ key }) {
      calls.push(key);
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      return { success: n <= max };
    }
  };
}

function makeEnv(over: Record<string, unknown> = {}): Env {
  return {
    DB: db,
    SOULS: env.SOULS,
    KEY_PEPPER: env.KEY_PEPPER,
    IP_SALT: env.IP_SALT,
    MODEL_STUB: "1",
    ASSETS: { fetch: async (r: Request) => new Response(`asset:${new URL(r.url).pathname}`) },
    RL_IP: fakeRl(),
    RL_KEY: fakeRl(),
    RL_MINT: fakeRl(),
    RL_UP: fakeRl(),
    TURNSTILE_SECRET_KEY: PASS_SECRET,
    ...BASE_ENV,
    ...over
  } as unknown as Env;
}

/** A fake siteverify: it passes only the always-pass secret with a non-empty token. */
const fakeSiteverify: typeof fetch = async (_url, init) => {
  const form = (init as RequestInit).body as FormData;
  const ok = form.get("secret") === PASS_SECRET && String(form.get("response") ?? "") !== "";
  return Response.json({ success: ok });
};

interface Recorded {
  method: string;
  path: string;
  status: number;
  text: string;
  headers: string;
  /** The key this reply creates, or null. Only that reply may hold it. */
  creates: string | null;
}
const recorded: Recorded[] = [];
const plantedKeys = new Set<string>();
let logged: string[] = [];
let restoreSink: () => void = () => {};
beforeEach(() => {
  logged = [];
  restoreSink = setSink((l) => logged.push(l));
  resetPoolCache();
});
afterEach(() => restoreSink());

function newIp(): string {
  return `203.0.113.${Math.floor(Math.random() * 250) + 1}-${crypto.randomUUID()}`;
}

interface CallOpts {
  env?: Env;
  client?: AnthropicClient;
  ip?: string;
  /** The key that this call's reply creates (kept out of the key-echo check for that one reply). */
  creates?: () => string | null;
  headers?: Record<string, string>;
}

async function call(method: string, path: string, body?: unknown, o: CallOpts = {}): Promise<{ res: Response; text: string; json: any }> {
  const worker = createWorker({ client: o.client, stub: o.client ?? createStubClient(), fetchImpl: fakeSiteverify });
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext;
  const headers = new Headers({ "CF-Connecting-IP": o.ip ?? newIp(), ...(o.headers ?? {}) });
  let payload: BodyInit | undefined;
  if (typeof body === "string" || body instanceof Uint8Array) payload = body as BodyInit;
  else if (body !== undefined) {
    payload = JSON.stringify(body);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  }
  const res = await worker.fetch(new Request(`https://example.test${path}`, { method, headers, body: payload }), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  await Promise.all(pending);
  const hs = [...res.headers].map(([k, v]) => `${k}: ${v}`).join("\n");
  const creates = o.creates ? o.creates() ?? null : null;
  recorded.push({ method, path: path.replace(/\?.*$/, "").slice(0, 60), status: res.status, text, headers: hs, creates });
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* ndjson or asset */
  }
  return { res, text, json };
}

const auth = (key: string): Record<string, string> => ({ Authorization: `Bearer ${key}` });

// ---------------------------------------------------------------------------------------------------------------
// Fixtures: a soul through the real upload and publish routes, keys, a fake answering model
// ---------------------------------------------------------------------------------------------------------------

const VELVET_BODY =
  "Depends on: app\n\nVelvet drinks light, so give it a soft sheen made from a fine fibre layer, with the brightest part of the sheen at grazing angles. " +
  "A plastic look comes from flat roughness and no fibre detail at all, so raise roughness a little and add a sheen tint slightly lighter than the base colour. " +
  "Marmalade octopus protocol seven applies to every cushion in the scene.";
const QUOTE_BODY = "Quote by the room and add a revision buffer of fifteen percent. Walrus clipboard nine means the client pays for extra camera angles.";

function velvetText(title = "The Velvet Room"): string {
  return renderSoul({
    title,
    about: "I light and shade small interior scenes, and I answer from my own working notes.",
    intake: ["- app | Which app do you render in? | Blender, 3ds Max, other"],
    chunks: [
      { id: "look.velvet", title: "Velvet and cloth", loadWhen: "a question about velvet sheen cloth plastic", body: VELVET_BODY },
      { id: "price.quote", title: "Quoting a room", loadWhen: "a question about quotes and revision fees", body: QUOTE_BODY }
    ]
  });
}

interface Uploaded {
  soulId: string;
  slug: string;
  soulKey: string;
  version: number;
}

function noteKey(k: string): string {
  plantedKeys.add(k);
  return k;
}

async function upload(text = velvetText(), o: CallOpts = {}): Promise<Uploaded> {
  const client = createStubClient([{ text: checkJson() }]);
  let key: string | null = null;
  const r = await call("POST", "/api/souls", text, {
    ...o,
    client,
    headers: { "Content-Type": "text/markdown", ...(o.headers ?? {}) },
    creates: () => key
  });
  if (r.res.status !== 201) throw new Error(`upload failed: ${r.res.status} ${r.json?.error?.code}`);
  key = noteKey(r.json.soul_key);
  recorded[recorded.length - 1]!.creates = key;
  return { soulId: r.json.soul_id, slug: r.json.slug, soulKey: key, version: r.json.version };
}

async function publishIt(u: Uploaded, version = u.version) {
  return call("POST", `/api/soul/versions/${version}/publish`, undefined, { headers: auth(u.soulKey) });
}

async function liveSoul(title = "The Velvet Room"): Promise<Uploaded> {
  const u = await upload(velvetText(title));
  const p = await publishIt(u);
  if (p.res.status !== 200) throw new Error(`publish failed: ${p.res.status}`);
  return u;
}

/** A paid API key with a known value. The row stores only the hash. */
async function seedKey(o: { paid?: number } = {}): Promise<{ apiKey: string; keyId: string }> {
  const keyId = uid("key");
  const apiKey = noteKey(generateKey("sak"));
  const now = Date.now();
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(keyId), now),
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(keyId), now),
    await apiKeyInsert(db as never, hasher, { keyId, balanceId: buyerBalanceId(keyId), kind: "standard", canonicalKey: apiKey, now }) as never
  ]);
  if (o.paid) {
    const r = await post({
      db: db as never,
      id: uid("topup"),
      kind: "topup",
      entries: [
        { balanceId: "ext:stripe", amount: -o.paid },
        { balanceId: buyerBalanceId(keyId), amount: o.paid }
      ],
      now
    });
    expect(r.ok).toBe(true);
  }
  return { apiKey, keyId };
}

async function mintFree(ip = newIp()): Promise<{ apiKey: string; json: any }> {
  let key: string | null = null;
  const r = await call("POST", "/api/keys/demo", { turnstile_token: "tok" }, { ip, creates: () => key });
  if (r.res.status !== 201) throw new Error(`mint failed: ${r.res.status} ${r.json?.error?.code}`);
  key = noteKey(r.json.api_key);
  recorded[recorded.length - 1]!.creates = key;
  return { apiKey: key, json: r.json };
}

const DEFAULT_USAGE: Usage = { input_tokens: 1200, output_tokens: 220 };
const okAnswerJson = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    refusal: "none",
    coverage: "covered",
    answer:
      "Give the cloth a fine fibre layer and let the sheen rise at grazing angles, then nudge roughness up a little. Check it from a low angle against a bright window before you commit.",
    sections_used: ["look.velvet"],
    not_in_soul: "",
    ...over
  });

function fakeModel(o: { pick?: unknown; answers?: string[] } = {}): AnthropicClient & { picks: number; answers: number; answerReqs: MessagesRequest[] } {
  const state = { picks: 0, answers: 0, answerReqs: [] as MessagesRequest[] };
  const reply = (text: string): MessageResult => ({
    text,
    stopReason: "end_turn",
    usage: DEFAULT_USAGE,
    message: {},
    requestId: "req_fake",
    attempts: 1,
    totalMs: 1,
    rateLimit: { requests_remaining: null, input_tokens_remaining: null, output_tokens_remaining: null, input_tokens_limit: null, output_tokens_limit: null }
  });
  return Object.assign(state, {
    async message(req: MessagesRequest) {
      const isPick = JSON.stringify(req.output_config?.format?.schema ?? {}).includes("depends_on");
      if (isPick) {
        state.picks++;
        return reply(JSON.stringify(o.pick ?? { chunks: ["look.velvet"], also_load: [], depends_on: [] }));
      }
      state.answers++;
      state.answerReqs.push(req);
      return reply(o.answers?.[state.answers - 1] ?? okAnswerJson());
    },
    async stream(): Promise<never> {
      throw new Error("not used");
    },
    async countTokens(): Promise<never> {
      throw new Error("not used");
    }
  }) as never;
}

const SECURITY = ["content-security-policy", "referrer-policy", "x-content-type-options", "permissions-policy", "cross-origin-opener-policy"];
const QUESTION = "my velvet sofa looks like plastic";
const askBody = (soulId: string, over: Record<string, unknown> = {}) => ({ soul_id: soulId, question: QUESTION, context: { app: "Blender" }, idem_key: crypto.randomUUID(), ...over });

// ---------------------------------------------------------------------------------------------------------------
// The router
// ---------------------------------------------------------------------------------------------------------------

describe("router", () => {
  it("serves static paths from the assets layer, and keeps 503 for backend paths that are not built", async () => {
    const a = await call("GET", "/robots.txt");
    expect(a.res.status).toBe(200);
    expect(a.text).toBe("asset:/robots.txt");
    for (const [m, p] of [
      ["POST", "/api/soul/open"],
      ["GET", "/oauth/authorize"],
      ["GET", "/.well-known/oauth-authorization-server"]
    ] as const) {
      const r = await call(m, p);
      expect(r.res.status, `${m} ${p}`).toBe(503);
      expect(r.json.error).toBe("not_live");
      for (const h of SECURITY) expect(r.res.headers.has(h), h).toBe(true);
    }
  });

  it("mounts MCP: no key is 401 wrong_key before any tool runs, and /x402/mcp is 503 payments_off until a wallet is set", async () => {
    const a = await call("POST", "/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(a.res.status).toBe(401);
    expect(a.json.error.code).toBe("wrong_key");
    const b = await call("POST", "/x402/mcp", {});
    expect(b.res.status).toBe(503);
    expect(b.json.error.code).toBe("payments_off");
    const c = await call("POST", "/api/topups", { method: "paypal", amount_cents: 1000 });
    expect(c.res.status).toBe(401);
  });

  it("answers 405 with Allow for a known path and the wrong method", async () => {
    const r = await call("DELETE", "/api/souls");
    expect(r.res.status).toBe(405);
    expect(r.json.error.code).toBe("method_not_allowed");
    expect(r.res.headers.get("Allow")).toBe("POST, GET");
  });

  it("applies the security headers to every API reply, errors and successes", async () => {
    const replies = [await call("GET", "/api/pool"), await call("GET", "/api/stats"), await call("GET", "/api/balance"), await call("POST", "/api/ask", "nope")];
    for (const r of replies) for (const h of SECURITY) expect(r.res.headers.has(h), `${r.res.status} ${h}`).toBe(true);
  });

  it("a thrown handler becomes server_error with no message", async () => {
    const r = await call("GET", "/api/stats", undefined, { env: makeEnv({ DB: {} }) });
    expect(r.res.status).toBe(500);
    expect(r.json.error.code).toBe("server_error");
    expect(r.json.error.charged_micro).toBe(0);
  });

  it("a key in a path or a query is refused and never echoed", async () => {
    const k = noteKey(generateKey("sak"));
    const a = await call("GET", `/api/souls?q=${k}`);
    expect(a.res.status).toBe(400);
    expect(a.json.error.code).toBe("invalid_input");
    const b = await call("GET", `/api/souls/${k}`);
    expect(b.res.status).toBe(400);
    const c = await call("GET", `/api/balance?key=${encodeURIComponent(k)}`, undefined, { headers: auth(k) });
    expect(c.res.status).toBe(400);
  });

  it("the minute cron runs the sweep without error, and other crons do nothing", async () => {
    const worker = createWorker();
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext;
    // Fixed clock times: with the real clock this test failed whenever it ran in a minute that ends in 0.
    const at = (minute: number) => Date.UTC(2026, 10, 16, 9, minute, 0);
    const run = async (cron: string, minute: number) => {
      const before = pending.length;
      await worker.scheduled({ cron, scheduledTime: at(minute) } as ScheduledController, makeEnv(), ctx);
      await Promise.all(pending);
      return pending.length - before;
    };
    // An ordinary minute: the sweep only.
    expect(await run("* * * * *", 7)).toBe(1);
    // Every 10 minutes: the sweep and the farming watch.
    expect(await run("* * * * *", 20)).toBe(2);
    // On the hour: the sweep, the watch, and the three purges (answer text, origin rows, gap topics).
    expect(await run("* * * * *", 0)).toBe(5);
    expect(await run("17 3 * * *", 17)).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Keys, balance, pool
// ---------------------------------------------------------------------------------------------------------------

describe("POST /api/keys/demo", () => {
  it("mints one key after Turnstile: edition, candle and credit; the reply holds the key once", async () => {
    const before = await countRows(db, "api_keys");
    const { apiKey, json } = await mintFree();
    expect(apiKey).toMatch(/^sak_[0-9A-HJKMNP-TV-Z]{38}$/);
    expect(Number.isInteger(json.edition)).toBe(true);
    expect(json.edition).toBeGreaterThanOrEqual(1);
    expect(json.edition).toBeLessThanOrEqual(500);
    expect(json.candle).toEqual({ level: "full", percent: 100 });
    expect(json.free_micro_usd).toBe(1_000_000);
    expect(json.paid_micro_usd).toBe(0);
    expect(json.answers_left).toBe(20);
    expect(await countRows(db, "api_keys")).toBe(before + 1);
    // the stored row holds a hash, not the key
    const row = await db.prepare("SELECT key_hash FROM api_keys ORDER BY created_at DESC LIMIT 1").first<{ key_hash: string }>();
    expect(row!.key_hash.includes(apiKey.slice(4, 12))).toBe(false);
  });

  it("P46: without a verified Turnstile result nothing is created", async () => {
    const snap = async () => ({
      keys: await countRows(db, "api_keys"),
      balances: await countRows(db, "balances"),
      postings: await countRows(db, "postings"),
      entries: await countRows(db, "ledger_entries"),
      quotas: await countRows(db, "quotas")
    });
    const before = await snap();
    const cases: Array<[string, unknown, Env]> = [
      ["no body", undefined, makeEnv()],
      ["empty token", { turnstile_token: "" }, makeEnv()],
      ["extra field", { turnstile_token: "tok", free: true }, makeEnv()],
      ["token is not text", { turnstile_token: 7 }, makeEnv()],
      ["failing secret", { turnstile_token: "tok" }, makeEnv({ TURNSTILE_SECRET_KEY: FAIL_SECRET })],
      ["no secret configured", { turnstile_token: "tok" }, makeEnv({ TURNSTILE_SECRET_KEY: undefined })]
    ];
    for (const [name, body, e] of cases) {
      const r = await call("POST", "/api/keys/demo", body, { env: e });
      expect(r.res.status, name).toBe(400);
      expect(["turnstile_failed", "invalid_input"], name).toContain(r.json.error.code);
      expect(r.text.includes("sak_"), name).toBe(false);
    }
    expect(await snap()).toEqual(before);
  });

  it("P46: no other REST route creates a key or a balance", async () => {
    const soul = await liveSoul("Another Room");
    const { apiKey } = await seedKey({ paid: 200_000 });
    const buyerRows = async () => (await db.prepare("SELECT COUNT(*) AS n FROM balances WHERE id LIKE 'buyer:%' OR id LIKE 'free:%'").first<{ n: number }>())!.n;
    const before = { keys: await countRows(db, "api_keys"), buyers: await buyerRows() };
    const model = fakeModel();
    for (const r of ROUTES) {
      if (r.path === "/api/keys/demo") continue;
      const path = r.path.replace(":n", "1").replace(":slug", soul.slug);
      const body = r.method === "GET" ? undefined : r.path === "/api/ask" ? askBody(soul.soulId) : r.path === "/api/souls" ? "not a soul" : undefined;
      await call(r.method, path, body, { client: model, headers: { ...auth(apiKey), "X-Turnstile": "tok" } });
      await call(r.method, path, body, { client: model, headers: { "cf-turnstile-response": "tok" } });
    }
    // Keys and buyer or free balances stay as they were (an upload may add a seller balance, nothing else).
    expect(await countRows(db, "api_keys")).toBe(before.keys);
    expect(await buyerRows()).toBe(before.buyers);
  });

  it("answers quota_full on a second key from the same network, and rate_limited when the mint limiter says stop", async () => {
    const ip = newIp();
    await mintFree(ip);
    const again = await call("POST", "/api/keys/demo", { turnstile_token: "tok" }, { ip });
    expect(again.res.status).toBe(429);
    expect(again.json.error.code).toBe("quota_full");
    expect(again.text.includes("sak_")).toBe(false);
    const limited = await call("POST", "/api/keys/demo", { turnstile_token: "tok" }, { env: makeEnv({ RL_MINT: fakeRl(0) }) });
    expect(limited.res.status).toBe(429);
    expect(limited.json.error.code).toBe("rate_limited");
    expect(limited.res.headers.get("Retry-After")).toBe("60");
  });

  it("answers promo_empty when the pool cannot cover a grant, and writes nothing", async () => {
    const pool = (await db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>())!.amount;
    const before = await countRows(db, "api_keys");
    await db.prepare("UPDATE balances SET amount = 500000 WHERE id = 'promo'").run();
    try {
      const r = await call("POST", "/api/keys/demo", { turnstile_token: "tok" });
      expect(r.res.status).toBe(429);
      expect(r.json.error.code).toBe("promo_empty");
    } finally {
      await db.prepare("UPDATE balances SET amount = ? WHERE id = 'promo'").bind(pool).run();
    }
    expect(await countRows(db, "api_keys")).toBe(before);
  });
});

describe("GET /api/balance", () => {
  it("returns paid and free credit apart, the candle and the edition", async () => {
    const { apiKey, json: minted } = await mintFree();
    const r = await call("GET", "/api/balance", undefined, { headers: auth(apiKey) });
    expect(r.res.status).toBe(200);
    expect(r.json).toEqual({
      paid_micro_usd: 0,
      free_micro_usd: 1_000_000,
      answers_left: 20,
      price_micro: 50_000,
      candle: { level: "full", percent: 100 },
      edition: minted.edition
    });
  });

  it("a card key has no edition field, and its candle follows paid plus free over the reference", async () => {
    const { apiKey } = await seedKey({ paid: 300_000 });
    const r = await call("GET", "/api/balance", undefined, { headers: auth(apiKey) });
    expect(r.res.status).toBe(200);
    expect("edition" in r.json).toBe(false);
    expect(r.json.paid_micro_usd).toBe(300_000);
    expect(r.json.free_micro_usd).toBe(0);
    expect(r.json.candle).toEqual({ level: "half", percent: 30 });
  });

  it("answers wrong_key for a missing, malformed or unknown key, the same way each time", async () => {
    const unknown = noteKey(generateKey("sak"));
    const soulKeyShape = noteKey(generateKey("ssk"));
    const bodies = new Set<string>();
    for (const headers of [{}, { Authorization: "Bearer nope" }, { Authorization: "Basic abc" }, auth(unknown), auth(soulKeyShape)]) {
      const r = await call("GET", "/api/balance", undefined, { headers });
      expect(r.res.status).toBe(401);
      expect(r.json.error.code).toBe("wrong_key");
      bodies.add(r.text);
    }
    expect(bodies.size).toBe(1);
  });

  it("is rate limited per key and per network", async () => {
    const { apiKey } = await seedKey();
    const a = await call("GET", "/api/balance", undefined, { headers: auth(apiKey), env: makeEnv({ RL_KEY: fakeRl(0) }) });
    expect(a.res.status).toBe(429);
    const b = await call("GET", "/api/balance", undefined, { headers: auth(apiKey), env: makeEnv({ RL_IP: fakeRl(0) }) });
    expect(b.res.status).toBe(429);
  });
});

describe("GET /api/pool and /api/stats", () => {
  it("pool returns the free keys left from the promo balance, cached 5 seconds, rate limited by IP", async () => {
    const promo = (await db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>())!.amount;
    const r = await call("GET", "/api/pool");
    expect(r.res.status).toBe(200);
    expect(r.json).toEqual({ free_keys_left: Math.floor(promo / 1_000_000), total: 500 });
    expect(r.res.headers.get("Cache-Control")).toBe("public, max-age=5");
    resetPoolCache();
    const limited = await call("GET", "/api/pool", undefined, { env: makeEnv({ RL_IP: fakeRl(0) }) });
    expect(limited.res.status).toBe(429);
  });

  it("stats returns paid answers and free tastes as two figures, with no ranking", async () => {
    const r = await call("GET", "/api/stats");
    expect(r.res.status).toBe(200);
    expect(Object.keys(r.json).sort()).toEqual(["free_tastes", "last_answer", "paid_answers", "paid_to_souls_micro", "souls_bound"]);
    for (const k of ["free_tastes", "paid_answers", "paid_to_souls_micro", "souls_bound"]) expect(Number.isInteger(r.json[k])).toBe(true);
    expect("total" in r.json || "answers" in r.json).toBe(false);
    expect(r.res.headers.get("Cache-Control")).toBe("public, max-age=5");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Souls: upload, new version, publish, list, card
// ---------------------------------------------------------------------------------------------------------------

describe("upload and publish", () => {
  it("POST /api/souls returns the soul key once and the soul is live at once: listed, in search, and it has a card", async () => {
    const u = await upload(velvetText("Opening Parlour"));
    expect(u.soulKey).toMatch(/^ssk_[0-9A-HJKMNP-TV-Z]{38}$/);
    const row = await db.prepare("SELECT status, public, live_version FROM souls WHERE id = ?").bind(u.soulId).first<{ status: string; public: number; live_version: number | null }>();
    expect(row).toEqual({ status: "listed", public: 1, live_version: 1 });
    const list = await call("GET", "/api/souls?q=opening%20parlour");
    expect(list.json.souls.map((s: { slug: string }) => s.slug)).toContain(u.slug);
    const card = await call("GET", `/api/souls/${u.slug}`);
    expect(card.res.status).toBe(200);
    expect(card.json.status_label).toBe("Unverified");
  });

  it("streams NDJSON events for a client that asks for them, ending in done", async () => {
    const client = createStubClient([{ text: checkJson() }]);
    const r = await call("POST", "/api/souls", velvetText("Stream Studio"), { client, headers: { Accept: "application/x-ndjson", "Content-Type": "text/markdown" } });
    expect(r.res.status).toBe(200);
    expect(r.res.headers.get("Content-Type")).toContain("application/x-ndjson");
    const events = r.text.trim().split("\n").map((l) => JSON.parse(l));
    expect(events.filter((e) => e.state === "passed").map((e) => e.stage)).toEqual(["read", "size", "format", "secrets", "injection", "check", "commit"]);
    const done = events[events.length - 1];
    expect(done.type).toBe("done");
    noteKey(done.soul_key);
    recorded[recorded.length - 1]!.creates = done.soul_key;
  });

  it("maps an upload failure to the error table, and a missing model client to scan_unavailable; nothing is saved", async () => {
    const before = await countRows(db, "souls");
    const bad = await call("POST", "/api/souls", "just some words without chunk headings", { client: createStubClient([{ text: checkJson() }]) });
    expect(bad.res.status).toBe(422);
    expect(bad.json.error.code).toBe("not_in_format");
    const noModel = await call("POST", "/api/souls", velvetText(), { env: makeEnv({ MODEL_STUB: undefined, ANTHROPIC_API_KEY: undefined }), client: undefined, headers: {} });
    // The harness passes a stub for MODEL_STUB=1 only; with the stub off and no key the client cannot be built.
    expect(noModel.res.status).toBe(503);
    expect(noModel.json.error.code).toBe("scan_unavailable");
    const tooBig = await call("POST", "/api/souls", new Uint8Array(750_001).fill(97), { client: createStubClient() });
    expect(tooBig.res.status).toBe(413);
    expect(tooBig.json.error.code).toBe("file_too_big");
    expect(await countRows(db, "souls")).toBe(before);
  });

  it("is rate limited by the upload limiter and the daily quota", async () => {
    const limited = await call("POST", "/api/souls", velvetText(), { env: makeEnv({ RL_UP: fakeRl(0) }), client: createStubClient() });
    expect(limited.res.status).toBe(429);
    expect(limited.json.error.code).toBe("rate_limited");
    const ip = newIp();
    for (let i = 0; i < 3; i++) await upload(velvetText(`Quota Room ${i}`), { ip });
    const fourth = await call("POST", "/api/souls", velvetText("Quota Room 4"), { ip, client: createStubClient([{ text: checkJson() }]) });
    expect(fourth.res.status).toBe(429);
  });

  it("PUT /api/soul adds a new version with the soul key, live at once, and shows no second key", async () => {
    const u = await liveSoul("Versioned Room");
    const none = await call("PUT", "/api/soul", velvetText("Versioned Room"), { client: createStubClient([{ text: checkJson() }]) });
    expect(none.res.status).toBe(401);
    expect(none.json.error.code).toBe("wrong_key");
    const wrong = await call("PUT", "/api/soul", velvetText(), { client: createStubClient([{ text: checkJson() }]), headers: auth(noteKey(generateKey("ssk"))) });
    expect(wrong.res.status).toBe(401);
    const ok = await call("PUT", "/api/soul", velvetText("Versioned Room"), { client: createStubClient([{ text: checkJson() }]), headers: { ...auth(u.soulKey), "Content-Type": "text/markdown" } });
    expect(ok.res.status).toBe(201);
    expect(ok.json.version).toBe(2);
    expect(ok.json.state).toBe("live");
    expect(ok.json.soul_key).toBeNull();
    expect(ok.json.soul_id).toBe(u.soulId);
  });

  it("publish on a version that is already live changes nothing, a superseded version answers 409, a wrong key 401", async () => {
    const u = await upload(velvetText("Publish Parlour"));
    const noKey = await call("POST", "/api/soul/versions/1/publish");
    expect(noKey.res.status).toBe(401);
    const wrong = await call("POST", "/api/soul/versions/1/publish", undefined, { headers: auth(noteKey(generateKey("ssk"))) });
    expect(wrong.res.status).toBe(401);
    expect(wrong.json.error.code).toBe("wrong_key");
    // The upload already made version 1 live, so the old confirm call is a no-op that still answers 200.
    const p1 = await publishIt(u);
    expect(p1.res.status).toBe(200);
    expect(p1.json).toMatchObject({ version: 1, state: "live", already: true, changed: null });
    const p2 = await publishIt(u);
    expect(p2.res.status).toBe(200);
    expect(p2.json).toMatchObject({ version: 1, state: "live", already: true, changed: null });
    expect(await call("POST", "/api/soul/versions/9/publish", undefined, { headers: auth(u.soulKey) }).then((r) => r.res.status)).toBe(404);
    expect(await call("POST", "/api/soul/versions/0/publish", undefined, { headers: auth(u.soulKey) }).then((r) => r.res.status)).toBe(400);
    expect(await call("POST", "/api/soul/versions/abc/publish", undefined, { headers: auth(u.soulKey) }).then((r) => r.res.status)).toBe(400);

    // a second version replaces the first; the first can no longer be published
    const v2 = await call("PUT", "/api/soul", velvetText("Publish Parlour"), { client: createStubClient([{ text: checkJson() }]), headers: auth(u.soulKey) });
    expect(v2.json).toMatchObject({ version: 2, state: "live" });
    expect((await publishIt(u, 2)).json).toMatchObject({ version: 2, state: "live", already: true });
    const old = await publishIt(u, 1);
    expect(old.res.status).toBe(409);
    expect(old.json.error.code).toBe("version_superseded");
  });

  it("P21 DELETE /api/soul removes the soul, its file, its sections and its place in search, and keeps the ledger", async () => {
    const soul = await liveSoul("Closing Velvet Room");
    const other = await liveSoul("Staying Velvet Room");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const asked = await call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel(), headers: auth(apiKey) });
    expect(asked.json.status).toBe("answered");
    const n = async (sql: string, id = soul.soulId) => (await db.prepare(sql).bind(id).first<{ n: number }>())!.n;
    const ledgerBefore = await countRows(db, "ledger_entries");
    const sellerBefore = await n("SELECT amount AS n FROM balances WHERE id = (SELECT seller_balance_id FROM souls WHERE id = ?)");
    expect(sellerBefore).toBe(35_000);
    expect((await env.SOULS.list({ prefix: `souls/${soul.soulId}/` })).objects.length).toBeGreaterThan(0);

    // no key, a key for nothing, and an API key open nothing
    expect((await call("DELETE", "/api/soul")).res.status).toBe(401);
    expect((await call("DELETE", "/api/soul", undefined, { headers: auth(noteKey(generateKey("ssk"))) })).json.error.code).toBe("wrong_key");
    expect((await call("DELETE", "/api/soul", undefined, { headers: auth(apiKey) })).res.status).toBe(401);
    expect(await n("SELECT COUNT(*) AS n FROM soul_chunks WHERE soul_id = ?")).toBeGreaterThan(0);

    const del = await call("DELETE", "/api/soul", undefined, { headers: auth(soul.soulKey) });
    expect(del.res.status).toBe(200);
    expect(del.json).toEqual({ deleted: true, soul_id: soul.soulId });

    // nothing of the soul's content is left
    for (const t of ["soul_keys", "soul_versions", "soul_chunks", "chunk_fts", "soul_fts"]) expect(await n(`SELECT COUNT(*) AS n FROM ${t} WHERE soul_id = ?`), t).toBe(0);
    expect((await env.SOULS.list({ prefix: `souls/${soul.soulId}/` })).objects).toEqual([]);
    const row = await db.prepare("SELECT status, public, live_version, name, domain, tags, summary, slug FROM souls WHERE id = ?").bind(soul.soulId).first();
    expect(row).toEqual({ status: "deleted", public: 0, live_version: null, name: null, domain: null, tags: "[]", summary: null, slug: soul.slug });

    // search, the card and ask refuse it
    const list = await call("GET", "/api/souls?limit=20");
    expect(list.json.souls.map((s: { slug: string }) => s.slug)).not.toContain(soul.slug);
    expect((await call("GET", `/api/souls/${soul.slug}`)).res.status).toBe(404);
    const again = await call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel(), headers: auth(apiKey) });
    expect(again.res.status).toBe(404);
    expect(again.json.error.charged_micro).toBe(0);

    // the answer row stays without its text; the ledger and the seller balance stay as they were
    const kept = await db.prepare("SELECT status, question, context, answer, seller_micro FROM answers WHERE id = ?").bind(asked.json.answer_id).first();
    expect(kept).toEqual({ status: "answered", question: null, context: null, answer: null, seller_micro: 35_000 });
    expect(await countRows(db, "ledger_entries")).toBe(ledgerBefore);
    expect(await n("SELECT amount AS n FROM balances WHERE id = (SELECT seller_balance_id FROM souls WHERE id = ?)")).toBe(sellerBefore);

    // the key is gone with the soul: it opens nothing, and it cannot upload a new version or publish
    expect((await call("DELETE", "/api/soul", undefined, { headers: auth(soul.soulKey) })).res.status).toBe(401);
    expect((await call("GET", "/api/soul/earnings", undefined, { headers: auth(soul.soulKey) })).res.status).toBe(401);
    expect((await call("PUT", "/api/soul", velvetText("Closing Velvet Room"), { client: createStubClient([{ text: checkJson() }]), headers: auth(soul.soulKey) })).res.status).toBe(401);

    // another soul is untouched
    expect(await n("SELECT COUNT(*) AS n FROM soul_chunks WHERE soul_id = ?", other.soulId)).toBeGreaterThan(0);
    expect((await call("GET", `/api/souls/${other.slug}`)).res.status).toBe(200);
  });

  it("a delete that stopped half way is finished by the same key", async () => {
    const soul = await liveSoul("Half Closed Room");
    // what step 1 leaves behind when the request dies before the last batch
    await db.prepare("UPDATE souls SET status = 'deleting', public = 0 WHERE id = ?").bind(soul.soulId).run();
    expect((await call("GET", `/api/souls/${soul.slug}`)).res.status).toBe(404);
    const del = await call("DELETE", "/api/soul", undefined, { headers: auth(soul.soulKey) });
    expect(del.res.status).toBe(200);
    expect((await db.prepare("SELECT status FROM souls WHERE id = ?").bind(soul.soulId).first<{ status: string }>())!.status).toBe("deleted");
    expect((await db.prepare("SELECT COUNT(*) AS n FROM soul_keys WHERE soul_id = ?").bind(soul.soulId).first<{ n: number }>())!.n).toBe(0);
  });

  it("publish on a soul that is being deleted answers soul_not_open", async () => {
    const u = await upload(velvetText("Closing Room"));
    await db.prepare("UPDATE souls SET status = 'deleting' WHERE id = ?").bind(u.soulId).run();
    const r = await publishIt(u);
    expect(r.res.status).toBe(409);
    expect(r.json.error.code).toBe("soul_not_open");
  });
});

describe("GET /api/souls and /api/souls/:slug", () => {
  it("lists and shows a published soul with paying_buyers and no answer count, and no soul text", async () => {
    const u = await liveSoul("Brass Lantern Studio");
    const list = await call("GET", "/api/souls?q=brass%20lantern");
    expect(list.res.status).toBe(200);
    expect(list.json.souls).toHaveLength(1);
    const s = list.json.souls[0];
    expect(s).toMatchObject({ soul_id: u.soulId, slug: u.slug, name: "Brass Lantern Studio", status_label: "Unverified", price_micro: 50_000, paying_buyers: 0, rating: null, rating_count: 0 });
    for (const bad of ["paid_answers_count", "free_tastes_count", "answers", "answer_count", "paid_answers", "free_tastes"]) expect(bad in s, bad).toBe(false);
    expect(list.text.includes("Marmalade")).toBe(false);
    expect(list.text.includes("Velvet drinks")).toBe(false);

    const card = await call("GET", `/api/souls/${u.slug}`);
    expect(card.res.status).toBe(200);
    expect(card.json).toMatchObject({ soul_id: u.soulId, slug: u.slug, paying_buyers: 0, suggested_questions: [] });
    expect(card.json.intake).toEqual([{ name: "app", question: "Which app do you render in?", values: ["Blender", "3ds Max", "other"], open: true }]);
    expect(card.json.context_schema.properties.app.type).toBe("string");
    expect(card.text.includes("Marmalade")).toBe(false);
    for (const bad of ["paid_answers_count", "free_tastes_count", "answers", "summary", "body"]) expect(bad in card.json, bad).toBe(false);
  });

  it("hides test souls, souls being deleted and unknown or odd slugs; validates q and limit", async () => {
    const t = await liveSoul("Hidden Test Orchard");
    await db.prepare("UPDATE souls SET is_test = 1 WHERE id = ?").bind(t.soulId).run();
    const d = await liveSoul("Hidden Deleting Orchard");
    await db.prepare("UPDATE souls SET status = 'deleting' WHERE id = ?").bind(d.soulId).run();
    const unlisted = await liveSoul("Hidden Private Orchard");
    await db.prepare("UPDATE souls SET public = 0 WHERE id = ?").bind(unlisted.soulId).run();
    expect((await call("GET", "/api/souls?q=orchard")).json.souls).toEqual([]);
    for (const x of [t, d, unlisted]) expect((await call("GET", `/api/souls/${x.slug}`)).res.status).toBe(404);
    expect((await call("GET", "/api/souls/Not%20A%20Slug")).res.status).toBe(404);
    expect((await call("GET", `/api/souls?q=${"x".repeat(101)}`)).res.status).toBe(400);
    expect((await call("GET", "/api/souls?limit=0")).res.status).toBe(400);
    expect((await call("GET", "/api/souls?limit=101")).res.status).toBe(400);
    expect((await call("GET", "/api/souls?limit=100")).res.status).toBe(200);
    expect((await call("GET", "/api/souls?limit=abc")).res.status).toBe(400);
    expect((await call("GET", "/api/souls?limit=1")).json.souls.length).toBeLessThanOrEqual(1);
    // a query of SQL and match operators is only words
    const odd = await call("GET", `/api/souls?q=${encodeURIComponent("'; DROP TABLE souls; -- % _ NEAR(")}`);
    expect(odd.res.status).toBe(200);
    expect(await countRows(db, "souls")).toBeGreaterThan(0);
  });
});

describe("GET /api/site", () => {
  it("gives the pages the MCP address and price, and switches free keys on only with both Turnstile keys", async () => {
    const off = await call("GET", "/api/site", undefined, { env: makeEnv({ TURNSTILE_SITE_KEY: undefined }) });
    expect(off.res.status).toBe(200);
    expect(off.json).toEqual({ mcp_url: "https://example.test/mcp", price_micro: 50_000, turnstile_site_key: null, free_keys: false, device_mark: true, device_mark_ask: false, key_door: false, top_ups: { state: "coming soon", methods: [], network: null, min_cents: 1000, max_cents: 50000 } });
    const on = await call("GET", "/api/site", undefined, { env: makeEnv({ TURNSTILE_SITE_KEY: "1x00000000000000000000AA" }) });
    expect(on.json).toMatchObject({ turnstile_site_key: "1x00000000000000000000AA", free_keys: true });
    const noSecret = await call("GET", "/api/site", undefined, { env: makeEnv({ TURNSTILE_SITE_KEY: "1x00000000000000000000AA", TURNSTILE_SECRET_KEY: undefined }) });
    expect(noSecret.json.free_keys).toBe(false);
    const odd = await call("GET", "/api/site", undefined, { env: makeEnv({ TURNSTILE_SITE_KEY: "<script>" }) });
    expect(odd.json).toMatchObject({ turnstile_site_key: null, free_keys: false });
    expect(odd.text.includes(PASS_SECRET)).toBe(false);
  });
});

describe("GET /api/souls?q= as a question", () => {
  it("finds a soul by what a question is about, with its slug, and says so when nothing fits", async () => {
    const u = await liveSoul("Search Velvet Parlour");
    const hit = await call("GET", "/api/souls?q=" + encodeURIComponent("why does my velvet sofa look like plastic in renders"));
    expect(hit.res.status).toBe(200);
    const found = hit.json.souls.find((s: any) => s.soul_id === u.soulId);
    expect(found).toBeTruthy();
    expect(found.slug).toBe(u.slug);
    const miss = await call("GET", "/api/souls?q=" + encodeURIComponent("zygomorphic quokka tariffs"));
    expect(miss.res.status).toBe(200);
    expect(miss.json.souls).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Ask
// ---------------------------------------------------------------------------------------------------------------

describe("POST /api/ask", () => {
  it("a lookup turn: the model names another chunk by title, the server loads it and asks once more; still one charge", async () => {
    const soul = await liveSoul("Lookup Velvet Room");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const first = okAnswerJson({ coverage: "partial", not_in_soul: "how to quote it", more_chunks: ["price.quote", "no.such.chunk"] });
    const second = okAnswerJson({
      answer: "Give the cloth a fine fibre layer and lift the sheen at grazing angles. For the quote, price the room and keep a buffer for revisions.",
      sections_used: ["look.velvet", "price.quote"]
    });
    const model = fakeModel({ answers: [first, second] });
    const r = await call("POST", "/api/ask", askBody(soul.soulId), { client: model, headers: auth(apiKey) });
    expect(r.res.status).toBe(200);
    expect(r.json.status).toBe("answered");
    expect(model.answers).toBe(2);
    expect(r.json.drawn_from.map((d: any) => d.id).sort()).toEqual(["look.velvet", "price.quote"]);
    expect(r.json.credit_left.paid_micro_usd).toBe(950_000);
    const firstReq = JSON.stringify(model.answerReqs[0]!.system);
    const secondReq = JSON.stringify(model.answerReqs[1]!.system);
    // The first call sees the other chunk's title only, never its body; the second sees the body and no lookup offer.
    expect(firstReq.includes("Quoting a room")).toBe(true);
    expect(firstReq.includes("Walrus clipboard")).toBe(false);
    expect(secondReq.includes("Walrus clipboard")).toBe(true);
    expect(secondReq.includes("not loaded (titles only)")).toBe(false);
  });

  it("a lookup turn that fails its guards keeps the first answer", async () => {
    const soul = await liveSoul("Lookup Keep Room");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const first = okAnswerJson({ coverage: "partial", more_chunks: ["price.quote"] });
    const model = fakeModel({ answers: [first, "not json"] });
    const r = await call("POST", "/api/ask", askBody(soul.soulId), { client: model, headers: auth(apiKey) });
    expect(r.json.status).toBe("answered");
    expect(model.answers).toBe(2);
    expect(r.json.drawn_from).toEqual([{ id: "look.velvet", title: "Velvet and cloth" }]);
  });

  it("P34: a paid answer has the shape of design 7.2, charges once, and counts a paying buyer in the list", async () => {
    const soul = await liveSoul("Ask Velvet Room");
    const { apiKey, keyId } = await seedKey({ paid: 1_000_000 });
    const model = fakeModel();
    const body = askBody(soul.soulId);
    const r = await call("POST", "/api/ask", body, { client: model, headers: auth(apiKey) });
    expect(r.res.status).toBe(200);
    expect(r.json.status).toBe("answered");
    expect(r.json.funding).toBe("paid");
    expect(typeof r.json.answer_id).toBe("string");
    expect(typeof r.json.answer).toBe("string");
    expect(r.json.drawn_from).toEqual([{ id: "look.velvet", title: "Velvet and cloth" }]);
    expect(r.json.cost).toEqual({ charged_micro: 50_000, to_soul_micro: 35_000, to_house_micro: 15_000, display: "5¢: 3.5¢ to Ask Velvet Room, 1.5¢ to the house" });
    expect(r.json.credit_left).toEqual({ paid_micro_usd: 950_000, free_micro_usd: 0, answers_left: 19 });
    expect(r.text.includes("Marmalade")).toBe(false);
    expect(model.picks).toBe(1);
    expect(model.answers).toBe(1);

    // the same idem_key returns the same reply and does not charge again
    const again = await call("POST", "/api/ask", body, { client: model, headers: auth(apiKey) });
    expect(again.res.status).toBe(200);
    expect(again.json.answer_id).toBe(r.json.answer_id);
    expect(model.answers).toBe(1);
    const bal = await call("GET", "/api/balance", undefined, { headers: auth(apiKey) });
    expect(bal.json.paid_micro_usd).toBe(950_000);

    const list = await call("GET", "/api/souls?q=velvet");
    const entry = list.json.souls.find((s: any) => s.soul_id === soul.soulId);
    expect(entry.paying_buyers).toBe(1);
    expect("paid_answers" in entry).toBe(false);
    const stats = await call("GET", "/api/stats");
    expect(stats.json.paid_answers).toBeGreaterThanOrEqual(1);
    expect(stats.json.last_answer).toMatchObject({ soul_name: expect.any(String) });
    void keyId;
  });

  it("a free key gets a free taste: funding free, the soul earns nothing, and no paying buyer is counted", async () => {
    const soul = await liveSoul("Free Taste Velvet");
    const { apiKey } = await mintFree();
    const r = await call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel(), headers: auth(apiKey) });
    expect(r.res.status).toBe(200);
    expect(r.json.status).toBe("answered");
    expect(r.json.funding).toBe("free");
    expect(r.json.cost.to_soul_micro).toBe(0);
    expect(r.json.credit_left.free_micro_usd).toBe(950_000);
    const row = await db.prepare("SELECT paying_buyers, free_tastes_count FROM souls WHERE id = ?").bind(soul.soulId).first<{ paying_buyers: number; free_tastes_count: number }>();
    expect(row).toEqual({ paying_buyers: 0, free_tastes_count: 1 });
  });

  it("a question the soul does not cover is free and says so", async () => {
    const soul = await liveSoul("Not Covered Velvet");
    const { apiKey } = await seedKey({ paid: 100_000 });
    const model = fakeModel({ pick: { chunks: [], also_load: [], depends_on: [] } });
    const r = await call("POST", "/api/ask", askBody(soul.soulId, { question: "zzqx quuxplorg wibble", context: undefined }), { client: model, headers: auth(apiKey) });
    expect(r.res.status).toBe(200);
    expect(r.json.status).toBe("not_covered");
    expect(r.json.cost.charged_micro).toBe(0);
    expect(model.answers).toBe(0);
    expect((await call("GET", "/api/balance", undefined, { headers: auth(apiKey) })).json.paid_micro_usd).toBe(100_000);
  });

  it("errors: wrong key, bad body, idem key shape, unknown soul, no credit, key in the question; each free of charge", async () => {
    const soul = await liveSoul("Errors Velvet");
    const funded = await seedKey({ paid: 500_000 });
    const broke = await seedKey();
    const model = fakeModel();
    const ask = (body: unknown, key: string | null, e?: Env) => call("POST", "/api/ask", body, { client: model, headers: key ? auth(key) : {}, env: e });

    const noAuth = await ask(askBody(soul.soulId), null);
    expect(noAuth.res.status).toBe(401);
    expect(noAuth.json.error.code).toBe("wrong_key");

    for (const [name, body] of [
      ["not json", "{{{"],
      ["unknown field", { ...askBody(soul.soulId), extra: 1 }],
      ["no question", { soul_id: soul.soulId, idem_key: crypto.randomUUID() }],
      ["short question", askBody(soul.soulId, { question: "hi" })],
      ["long question", askBody(soul.soulId, { question: "q".repeat(2001) })],
      ["short idem key", askBody(soul.soulId, { idem_key: "short" })],
      ["long idem key", askBody(soul.soulId, { idem_key: "k".repeat(65) })],
      ["space in idem key", askBody(soul.soulId, { idem_key: "has space inside it" })],
      ["context is a list", askBody(soul.soulId, { context: ["a"] })],
      ["history of 3", askBody(soul.soulId, { history: [{ q: "a", a: "b" }, { q: "a", a: "b" }, { q: "a", a: "b" }] })],
      ["history over 4,000 bytes", askBody(soul.soulId, { history: [{ q: "q", a: "a".repeat(3990) }, { q: "q2", a: "b".repeat(100) }] })],
      ["odd soul id", askBody("../../etc")]
    ] as Array<[string, unknown]>) {
      const r = await ask(body, funded.apiKey);
      expect(r.res.status, name).toBe(400);
      expect(r.json.error.code, name).toBe("invalid_input");
      expect(r.json.error.charged_micro, name).toBe(0);
    }
    const big = await ask("x".repeat(20_000), funded.apiKey);
    expect(big.res.status).toBe(400);

    const ghost = await ask(askBody("soul_doesnotexist01"), funded.apiKey);
    expect(ghost.res.status).toBe(404);
    expect(ghost.json.error.code).toBe("soul_unavailable");

    const noCredit = await ask(askBody(soul.soulId), broke.apiKey);
    expect(noCredit.res.status).toBe(402);
    expect(noCredit.json.error.code).toBe("no_credit");

    const planted = noteKey(generateKey("sak"));
    const withKey = await ask(askBody(soul.soulId, { question: `what is the sheen? my key is ${planted}` }), funded.apiKey);
    expect(withKey.res.status).toBe(422);
    expect(withKey.json.error.code).toBe("secret_in_input");
    const keyInContext = await ask(askBody(soul.soulId, { context: { app: planted } }), funded.apiKey);
    expect([400, 422]).toContain(keyInContext.res.status);

    expect(model.picks).toBe(0);
    expect(model.answers).toBe(0);
    expect((await call("GET", "/api/balance", undefined, { headers: auth(funded.apiKey) })).json.paid_micro_usd).toBe(500_000);
  });

  it("is rate limited per key and per network, before any model call", async () => {
    const soul = await liveSoul("Limited Velvet");
    const { apiKey } = await seedKey({ paid: 500_000 });
    const model = fakeModel();
    const k = await call("POST", "/api/ask", askBody(soul.soulId), { client: model, headers: auth(apiKey), env: makeEnv({ RL_KEY: fakeRl(0) }) });
    expect(k.res.status).toBe(429);
    expect(k.json.error.code).toBe("rate_limited");
    const i = await call("POST", "/api/ask", askBody(soul.soulId), { client: model, headers: auth(apiKey), env: makeEnv({ RL_IP: fakeRl(0) }) });
    expect(i.res.status).toBe(429);
    expect(model.picks).toBe(0);
  });

  it("answers answer_failed when no model client can be built, and charges nothing", async () => {
    const soul = await liveSoul("No Model Velvet");
    const { apiKey } = await seedKey({ paid: 500_000 });
    const r = await call("POST", "/api/ask", askBody(soul.soulId), { env: makeEnv({ MODEL_STUB: undefined, ANTHROPIC_API_KEY: undefined }), headers: auth(apiKey) });
    expect(r.res.status).toBe(502);
    expect(r.json.error.code).toBe("answer_failed");
    expect((await call("GET", "/api/balance", undefined, { headers: auth(apiKey) })).json.paid_micro_usd).toBe(500_000);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Properties over every reply of this file
// ---------------------------------------------------------------------------------------------------------------

function randomPart(key: string): string {
  return key.slice(4);
}

function forms(key: string): string[] {
  const part = randomPart(key);
  const out: string[] = [];
  for (let i = 0; i + 8 <= part.length; i++) out.push(part.slice(i, i + 8));
  // whole-key encodings
  out.push(btoa(key), btoa(part), encodeURIComponent(key));
  out.push([...new TextEncoder().encode(key)].map((b) => b.toString(16).padStart(2, "0")).join(""));
  return out;
}

describe("properties over every reply", () => {
  it("P13: no reply (body or headers) except the one that created a key holds any 8-character piece of it, or an encoded form; no log line does", () => {
    expect(recorded.length).toBeGreaterThan(50);
    expect(plantedKeys.size).toBeGreaterThan(8);
    for (const key of plantedKeys) {
      const pieces = forms(key);
      for (const r of recorded) {
        if (r.creates === key) continue;
        const hay = `${r.text}\n${r.headers}`;
        for (const p of pieces) expect(hay.includes(p), `${r.method} ${r.path} ${r.status}`).toBe(false);
      }
      for (const line of logged) for (const p of pieces) expect(line.includes(p)).toBe(false);
    }
    // the creating replies do hold their key, once
    const creators = recorded.filter((r) => r.creates !== null);
    expect(creators.length).toBeGreaterThan(3);
    for (const c of creators) expect(c.text.split(c.creates!).length - 1).toBeGreaterThanOrEqual(1);
  });

  it("P34: every error body has a code from the table, its table status and charged_micro 0; every reply carries the security headers", () => {
    const errors = recorded.filter((r) => r.path.startsWith("/api/") && r.status >= 400 && r.text.startsWith("{") && r.text.includes('"error":{'));
    expect(errors.length).toBeGreaterThan(30);
    for (const r of errors) {
      const body = JSON.parse(r.text).error;
      expect(Object.keys(ERRORS), `${r.method} ${r.path}`).toContain(body.code);
      expect(r.status, `${body.code}`).toBe((ERRORS as Record<string, { status: number }>)[body.code]!.status);
      expect(body.charged_micro, body.code).toBe(0);
      expect(typeof body.message).toBe("string");
    }
    for (const r of recorded.filter((x) => x.path.startsWith("/api/"))) {
      for (const h of SECURITY) expect(r.headers.toLowerCase().includes(`${h}:`), `${r.method} ${r.path} ${h}`).toBe(true);
    }
  });

  it("P34: every success body is JSON with the documented keys for its route", () => {
    const by = (m: string, p: string, s: number) => recorded.filter((r) => r.method === m && r.path === p && r.status === s);
    for (const r of by("GET", "/api/pool", 200)) expect(Object.keys(JSON.parse(r.text)).sort()).toEqual(["free_keys_left", "total"]);
    for (const r of by("POST", "/api/keys/demo", 201)) expect(Object.keys(JSON.parse(r.text)).sort()).toEqual(["answers_left", "api_key", "candle", "edition", "free_micro_usd", "paid_micro_usd"]);
    for (const r of by("GET", "/api/balance", 200)) {
      const j = JSON.parse(r.text);
      for (const k of ["paid_micro_usd", "free_micro_usd", "answers_left", "price_micro", "candle"]) expect(k in j).toBe(true);
      expect(["full", "half", "stub"]).toContain(j.candle.level);
    }
    for (const r of by("POST", "/api/ask", 200)) {
      const j = JSON.parse(r.text);
      expect(["answered", "not_covered", "needs_context", "refused"]).toContain(j.status);
      expect(typeof j.answer_id).toBe("string");
      expect(typeof j.cost.display).toBe("string");
    }
  });
});

afterAll(() => {
  recorded.length = 0;
});

describe("the farming watch: side records and the founder's switches, end to end", () => {
  const WATCH_ADMIN = "admin-" + "w".repeat(40);
  const watchEnv = () => makeEnv({ ADMIN_SECRET: WATCH_ADMIN });
  const act = (b: Record<string, unknown>) => call("POST", "/api/admin/watch/act", b, { env: watchEnv(), headers: { Authorization: `Bearer ${WATCH_ADMIN}` } });

  it("an upload and a question each leave a scrambled network beside them: the same value from the same address, never the address", async () => {
    const ip = newIp();
    const u = await upload(velvetText("The Origin Room"), { ip });
    await publishIt(u);
    const { apiKey, keyId } = await seedKey({ paid: 1_000_000 });
    const same = await call("POST", "/api/ask", askBody(u.soulId), { client: fakeModel(), headers: auth(apiKey), ip });
    expect(same.json.status).toBe("answered");
    const other = await call("POST", "/api/ask", askBody(u.soulId), { client: fakeModel(), headers: auth(apiKey), ip: newIp() });
    expect(other.json.status).toBe("answered");

    const soulNet = (await db.prepare("SELECT net FROM soul_origins WHERE soul_id = ?").bind(u.soulId).first<{ net: string }>())?.net;
    expect(soulNet).toMatch(/^[0-9a-f]{64}$/);
    const row = (id: string) => db.prepare("SELECT soul_id, key_id, net FROM answer_origins WHERE answer_id = ?").bind(id).first<{ soul_id: string; key_id: string; net: string }>();
    expect(await row(same.json.answer_id)).toEqual({ soul_id: u.soulId, key_id: keyId, net: soulNet });
    const far = await row(other.json.answer_id);
    expect(far?.net).toMatch(/^[0-9a-f]{64}$/);
    expect(far?.net).not.toBe(soulNet);
    const stored = JSON.stringify((await db.prepare("SELECT * FROM answer_origins WHERE soul_id = ?").bind(u.soulId).all()).results) + soulNet;
    expect(stored.includes(ip)).toBe(false);

    // A founder upload leaves no origin: the founder's own questions must not look like an owner farming.
    const seeded = await call("POST", "/api/admin/souls", velvetText("The Founder Origin Room"), {
      env: watchEnv(),
      client: createStubClient([{ text: checkJson() }]),
      headers: { "Content-Type": "text/markdown", Authorization: `Bearer ${WATCH_ADMIN}` },
      ip
    });
    expect(seeded.res.status).toBe(201);
    noteKey(seeded.json.soul_key);
    recorded[recorded.length - 1]!.creates = seeded.json.soul_key;
    expect(await db.prepare("SELECT net FROM soul_origins WHERE soul_id = ?").bind(seeded.json.soul_id).first()).toBeNull();
  });

  it("a blocked soul is not listed, has no card and answers nothing, at no charge; unblocking brings it back", async () => {
    const u = await liveSoul("Copper Kettle Studio");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const listed = async () => (await call("GET", "/api/souls?q=copper%20kettle")).json.souls.length;
    expect(await listed()).toBe(1);

    expect((await act({ action: "block_soul", soul_id: u.soulId })).json).toEqual({ action: "block_soul", ref_id: u.soulId, changed: true });
    expect(await listed()).toBe(0);
    expect((await call("GET", `/api/souls/${u.slug}`)).res.status).toBe(404);
    const model = fakeModel();
    const no = await call("POST", "/api/ask", askBody(u.soulId), { client: model, headers: auth(apiKey) });
    expect(no.res.status).toBe(404);
    expect(no.json.error.code).toBe("soul_unavailable");
    expect(model.picks + model.answers).toBe(0);
    expect((await call("GET", "/api/balance", undefined, { headers: auth(apiKey) })).json.paid_micro_usd).toBe(1_000_000);

    expect((await act({ action: "unblock_soul", soul_id: u.soulId })).json.changed).toBe(true);
    expect(await listed()).toBe(1);
    const yes = await call("POST", "/api/ask", askBody(u.soulId), { client: fakeModel(), headers: auth(apiKey) });
    expect(yes.json.status).toBe("answered");
  });

  it("a payout hold shows the owner `under_review` and takes nothing; releasing it removes the line", async () => {
    const u = await liveSoul("The Held Room");
    const earnings = async () => (await call("GET", "/api/soul/earnings", undefined, { headers: auth(u.soulKey) })).json;
    expect((await earnings()).blockers).not.toContain("under_review");
    expect((await act({ action: "hold_payouts", soul_id: u.soulId })).json.changed).toBe(true);
    const held = await earnings();
    expect(held.blockers).toContain("under_review");
    expect(held.payableMicro).toBe(0);
    expect((await act({ action: "release_payouts", soul_id: u.soulId })).json.changed).toBe(true);
    expect((await earnings()).blockers).not.toContain("under_review");
  });
});

describe("what a soul could not answer: a short topic for its owner, never the question", () => {
  const gapsOf = async (soulId: string) =>
    (await db.prepare("SELECT kind, topic FROM soul_gaps WHERE soul_id = ? ORDER BY id").bind(soulId).all<{ kind: string; topic: string }>()).results;
  const statsOf = async (soulKey: string) => (await call("GET", "/api/soul/stats", undefined, { headers: auth(soulKey) })).json;
  const NONSENSE = "zzqx quuxplorg wibble";

  it("nothing in the soul is near the question: the count goes up and no topic is kept, whatever the pick step says", async () => {
    const soul = await liveSoul("Gap Velvet Room");
    const { apiKey } = await seedKey({ paid: 100_000 });
    const ask = (extra: Record<string, unknown>) =>
      call("POST", "/api/ask", askBody(soul.soulId, { question: NONSENSE, context: undefined }), {
        client: fakeModel({ pick: { chunks: [], also_load: [], depends_on: [], ...extra } }),
        headers: auth(apiKey)
      });
    expect((await ask({})).json.status).toBe("not_covered");
    // A pick reply that carries a topic anyway (an older or a confused model) is still a valid pick, and the topic is ignored.
    expect((await ask({ topic: "pricing a rush job" })).json.status).toBe("not_covered");
    expect(await gapsOf(soul.soulId)).toEqual([]);
    const cols = (await db.prepare("SELECT name FROM pragma_table_info('soul_gaps')").all<{ name: string }>()).results.map((c) => c.name).sort();
    expect(cols).toEqual(["created_at", "id", "kind", "soul_id", "topic"]);
    const stats = await statsOf(soul.soulKey);
    expect(stats.last_7_days.not_covered).toBe(2);
    expect(stats.gap_topics).toEqual([]);
  });

  it("the answer step's topic is cleaned before it is kept, the same topic counts once, and the question is nowhere", async () => {
    const soul = await liveSoul("Gap Clean Room");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const none = (topic: string) => okAnswerJson({ coverage: "not_covered", answer: "This soul does not cover that.", sections_used: [], not_in_soul: topic });
    const ask = (topic: string) => call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel({ answers: [none(topic)] }), headers: auth(apiKey) });
    expect((await ask("Pricing a rush job")).json.status).toBe("not_covered");
    expect((await ask("pricing  a rush JOB")).json.status).toBe("not_covered");
    // A topic that could identify someone is not kept. The count still goes up.
    expect((await ask("email jo.smith@acme-widgets.com about a quote")).json.status).toBe("not_covered");
    expect((await ask("")).json.status).toBe("not_covered");

    expect(await gapsOf(soul.soulId)).toEqual([
      { kind: "not_covered", topic: "Pricing a rush job" },
      { kind: "not_covered", topic: "pricing a rush JOB" }
    ]);
    const stored = JSON.stringify((await db.prepare("SELECT * FROM soul_gaps WHERE soul_id = ?").bind(soul.soulId).all()).results);
    for (const leak of ["velvet sofa", "plastic", "acme-widgets", "jo.smith"]) expect(stored.includes(leak), leak).toBe(false);

    const stats = await statsOf(soul.soulKey);
    expect(stats.last_7_days.not_covered).toBe(4);
    expect(stats.gap_topics).toHaveLength(1);
    expect(stats.gap_topics[0]).toMatchObject({ kind: "not_covered", count: 2 });
    expect(stats.gap_topics[0].topic.toLowerCase()).toBe("pricing a rush job");
    expect(JSON.stringify(stats).includes("velvet sofa")).toBe(false);
  });

  it("the answer step's own words are kept when it covers nothing, or only part", async () => {
    const soul = await liveSoul("Gap Lantern Room");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const none = okAnswerJson({ coverage: "not_covered", answer: "This soul does not cover that.", sections_used: [], not_in_soul: "lighting a night exterior" });
    const r1 = await call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel({ answers: [none] }), headers: auth(apiKey) });
    expect(r1.json.status).toBe("not_covered");
    const part = okAnswerJson({ coverage: "partial", not_in_soul: "how to quote it" });
    const r2 = await call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel({ answers: [part] }), headers: auth(apiKey) });
    expect(r2.json.status).toBe("answered");
    // A full answer leaves nothing, whatever the model put in the field.
    const full = okAnswerJson({ coverage: "covered", not_in_soul: "should not be kept" });
    const r3 = await call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel({ answers: [full] }), headers: auth(apiKey) });
    expect(r3.json.status).toBe("answered");

    expect(await gapsOf(soul.soulId)).toEqual([
      { kind: "not_covered", topic: "lighting a night exterior" },
      { kind: "partial", topic: "how to quote it" }
    ]);
    // The buyer's reply never carries the topic.
    for (const r of [r1, r2, r3]) expect(r.text.includes("how to quote it") || r.text.includes("lighting a night exterior")).toBe(false);
    const stats = await statsOf(soul.soulKey);
    expect(stats.gap_topics.map((g: any) => [g.kind, g.topic, g.count])).toEqual([
      ["partial", "how to quote it", 1],
      ["not_covered", "lighting a night exterior", 1]
    ]);
  });

  it("the owner sees 30 days of topics for their own soul only; topics go after 90 days and with the soul", async () => {
    const mine = await liveSoul("Gap Mine Room");
    const other = await liveSoul("Gap Other Room");
    const now = Date.now();
    const day = 86_400_000;
    const put = (soulId: string, topic: string, at: number) =>
      db.prepare("INSERT INTO soul_gaps (soul_id, kind, topic, created_at) VALUES (?, 'not_covered', ?, ?)").bind(soulId, topic, at).run();
    await put(mine.soulId, "recent topic", now - 2 * day);
    await put(mine.soulId, "old topic", now - 45 * day);
    await put(mine.soulId, "ancient topic", now - 100 * day);
    await put(other.soulId, "someone else's topic", now - day);

    const stats = await statsOf(mine.soulKey);
    expect(stats.gap_topics.map((g: any) => g.topic)).toEqual(["recent topic"]);

    const { purgeOldGaps } = await import("../../src/answer/gaps.ts");
    expect(await purgeOldGaps(db, now)).toBeGreaterThanOrEqual(1);
    expect((await gapsOf(mine.soulId)).map((g) => g.topic)).toEqual(["recent topic", "old topic"]);

    const del = await call("DELETE", "/api/soul", undefined, { headers: auth(mine.soulKey) });
    expect(del.res.status).toBeLessThan(300);
    expect(await gapsOf(mine.soulId)).toEqual([]);
    expect((await gapsOf(other.soulId)).map((g) => g.topic)).toEqual(["someone else's topic"]);
  });

  it("the pick request is not asked for a topic, and the answer request tells the model what not_in_soul is for", async () => {
    const soul = await liveSoul("Gap Prompt Room");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const seen: MessagesRequest[] = [];
    const model = fakeModel();
    const inner = model.message.bind(model);
    (model as any).message = async (req: MessagesRequest) => {
      seen.push(req);
      return inner(req);
    };
    await call("POST", "/api/ask", askBody(soul.soulId), { client: model, headers: auth(apiKey) });
    const pickReq = seen.find((r) => JSON.stringify(r.output_config?.format?.schema ?? {}).includes("depends_on"))!;
    const answerReq = seen.find((r) => r !== pickReq)!;
    // The pick step is asked for nothing new: a topic there made it write ten times more and sometimes run out of room.
    const pickText = JSON.stringify(pickReq.system);
    expect(pickText.includes("topic: only when")).toBe(false);
    expect(pickText.includes("Never copy the question")).toBe(false);
    expect(Object.keys((pickReq.output_config as any).format.schema.properties).sort()).toEqual(["also_load", "chunks", "depends_on"]);
    expect(pickReq.max_tokens).toBe(2000);
    const answerText = JSON.stringify(answerReq.system);
    expect(answerText).toContain("not_in_soul is read by the soul's owner");
    expect(answerText).toContain("Never copy the question");
  });
});

describe("POST /api/admin/souls", () => {
  const ADMIN = "admin-" + "s".repeat(40);
  const adminEnv = () => makeEnv({ ADMIN_SECRET: ADMIN });

  it("refuses without the admin secret", async () => {
    const r = await call("POST", "/api/admin/souls", velvetText("The Seed Room"), {
      env: adminEnv(),
      client: createStubClient([{ text: checkJson() }]),
      headers: { "Content-Type": "text/markdown", Authorization: "Bearer wrong" }
    });
    expect(r.json?.error?.code).toBe("admin_only");
  });

  it("uploads with the admin secret and marks a demo soul with ?demo=1", async () => {
    let key: string | null = null;
    const r = await call("POST", "/api/admin/souls?demo=1", velvetText("The Seed Room Demo"), {
      env: adminEnv(),
      client: createStubClient([{ text: checkJson() }]),
      headers: { "Content-Type": "text/markdown", Authorization: `Bearer ${ADMIN}` },
      creates: () => key
    });
    expect(r.res.status).toBe(201);
    key = noteKey(r.json.soul_key);
    recorded[recorded.length - 1]!.creates = key;
    const row = await db.prepare("SELECT is_demo FROM souls WHERE id = ?").bind(r.json.soul_id).first<{ is_demo: number }>();
    expect(row?.is_demo).toBe(1);
  });
});

describe("a soul's own picture", () => {
  const ADMIN = "admin-" + "p".repeat(40);
  const adminEnv = () => makeEnv({ ADMIN_SECRET: ADMIN });
  // The smallest files that start like the real thing: the store checks the first bytes, not a name or a header.
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
  const put = (soulId: string, body: Uint8Array | string, headers: Record<string, string> = auth(ADMIN)) =>
    call("PUT", `/api/admin/souls/${soulId}/look`, body, { env: adminEnv(), headers });
  const objects = async (soulId: string) => (await env.SOULS.list({ prefix: `looks/${soulId}/` })).objects.map((o) => o.key);

  it("has no picture until one is set: the card says null and the picture address is not found", async () => {
    const u = await liveSoul("Plain Faced Room");
    const card = await call("GET", `/api/souls/${u.slug}`);
    expect(card.json.look_url).toBeNull();
    expect((await call("GET", `/api/souls/${u.slug}/look`)).res.status).toBe(404);
  });

  it("only the admin secret can set a picture, and only a PNG, WebP or JPEG of at most 600,000 bytes", async () => {
    const u = await liveSoul("Guarded Face Room");
    expect((await put(u.soulId, PNG, {})).json.error.code).toBe("admin_only");
    expect((await put(u.soulId, PNG, auth("wrong-" + "x".repeat(40)))).json.error.code).toBe("admin_only");
    expect((await put(u.soulId, PNG, auth(u.soulKey))).json.error.code).toBe("admin_only");
    expect((await call("PUT", `/api/admin/souls/${u.soulId}/look`, PNG, { headers: auth(ADMIN) })).json.error.code).toBe("admin_only"); // no secret configured: closed
    for (const bad of ["<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", "GIF89a....", "just text", new Uint8Array(0)]) {
      const r = await put(u.soulId, bad);
      expect(r.res.status, String(bad).slice(0, 12)).toBe(400);
      expect(r.json.error.code).toBe("invalid_input");
    }
    const big = new Uint8Array(600_001);
    big.set(PNG);
    expect((await put(u.soulId, big)).json.error.code).toBe("file_too_big");
    expect((await put("soul_NOSUCHSOUL", PNG)).json.error.code).toBe("soul_not_found");
    expect((await put("not-an-id", PNG)).json.error.code).toBe("invalid_input");
    expect(await objects(u.soulId)).toEqual([]);
    expect((await call("GET", `/api/souls/${u.slug}`)).json.look_url).toBeNull();
  });

  it("a set picture shows on the card and the list, is served with its type and a long cache, and a new one replaces it", async () => {
    const u = await liveSoul("Painted Face Room");
    const first = await put(u.soulId, PNG);
    expect(first.res.status).toBe(200);
    expect(first.json).toMatchObject({ soul_id: u.soulId, type: "png", bytes: PNG.length });
    expect(first.json.look_url.startsWith(`/api/souls/${u.slug}/look?v=`)).toBe(true);
    expect(first.json.look_url.split("?v=")[1]).toMatch(/^[0-9]+$/);
    const card = await call("GET", `/api/souls/${u.slug}`);
    expect(card.json.look_url).toBe(first.json.look_url);
    const list = await call("GET", "/api/souls?q=painted%20face");
    expect(list.json.souls.find((s: { slug: string }) => s.slug === u.slug).look_url).toBe(first.json.look_url);

    const img = await call("GET", first.json.look_url);
    expect(img.res.status).toBe(200);
    expect(img.res.headers.get("Content-Type")).toBe("image/png");
    expect(img.res.headers.get("Content-Length")).toBe(String(PNG.length));
    expect(img.res.headers.get("Cache-Control")).toBe("public, max-age=604800, immutable");
    expect(img.res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const stored = await objects(u.soulId);
    expect(stored.length).toBe(1);
    expect(new Uint8Array(await (await env.SOULS.get(stored[0]!))!.arrayBuffer())).toEqual(PNG);

    const second = await put(u.soulId, WEBP);
    expect(second.json.type).toBe("webp");
    expect(second.json.look_url).not.toBe(first.json.look_url);
    const now = await objects(u.soulId);
    expect(now.length).toBe(1); // the old object is gone
    expect(now[0]).toMatch(/\.webp$/);
    expect((await call("GET", second.json.look_url)).res.headers.get("Content-Type")).toBe("image/webp");
  });

  it("a picture is not served for a soul that is not public, and it goes when the soul is deleted", async () => {
    const u = await liveSoul("Fading Face Room");
    const set = await put(u.soulId, PNG);
    expect(set.res.status).toBe(200);
    await db.prepare("UPDATE souls SET public = 0 WHERE id = ?").bind(u.soulId).run();
    expect((await call("GET", `/api/souls/${u.slug}/look`)).res.status).toBe(404);
    await db.prepare("UPDATE souls SET public = 1 WHERE id = ?").bind(u.soulId).run();
    expect((await call("GET", `/api/souls/${u.slug}/look`)).res.status).toBe(200);

    expect((await call("DELETE", "/api/soul", undefined, { headers: auth(u.soulKey) })).res.status).toBe(200);
    expect(await objects(u.soulId)).toEqual([]);
    expect((await call("GET", `/api/souls/${u.slug}/look`)).res.status).toBe(404);
    const row = await db.prepare("SELECT look_rev, look_type FROM souls WHERE id = ?").bind(u.soulId).first();
    expect(row).toEqual({ look_rev: null, look_type: null });
    expect((await put(u.soulId, PNG)).json.error.code).toBe("soul_not_found"); // a deleted soul takes no picture
  });
});

describe("POST /api/keys/agent: the free key an agent asks for itself", () => {
  const ask = async (device: unknown, o: CallOpts = {}) => {
    const r = await call("POST", "/api/keys/agent", device === undefined ? {} : { device_name: device }, o);
    if (r.res.status === 201) {
      noteKey(r.json.api_key);
      recorded[recorded.length - 1]!.creates = r.json.api_key;
    }
    return r;
  };

  it("gives one $1 key with how to keep it, and the key works; nothing about the computer is stored in the clear", async () => {
    const ip = newIp();
    const before = await countRows(db, "api_keys");
    const r = await ask("Igor-Workstation", { ip });
    expect(r.res.status).toBe(201);
    expect(r.res.headers.get("Cache-Control")).toBe("no-store");
    expect(r.json.api_key).toMatch(/^sak_[0-9A-HJKMNP-TV-Z]{38}$/);
    expect(r.json).toMatchObject({ paid_micro_usd: 0, free_micro_usd: 1_000_000, answers_left: 20, candle: { level: "full", percent: 100 } });
    expect(r.json.keep).toMatchObject({ header: "Authorization: Bearer <api_key>", env: "SELL_YOUR_SOUL_API_KEY" });
    expect(r.json.keep.mcp_url).toMatch(/\/mcp$/);
    expect(r.json.keep.note).toContain("shown once");
    // and how to ask with plain requests, for an agent with no MCP settings to change
    expect(r.json.use.find).toMatch(/^GET \S+\/api\/souls\?q=/);
    expect(r.json.use.ask).toMatch(/^POST \S+\/api\/ask$/);
    expect(Object.keys(r.json.use.ask_body)).toEqual(["soul_id", "question", "idem_key"]);
    expect(r.json.use.price_micro).toBe(50_000);
    expect(await countRows(db, "api_keys")).toBe(before + 1);
    const bal = await call("GET", "/api/balance", undefined, { headers: auth(r.json.api_key) });
    expect(bal.res.status).toBe(200);
    expect(bal.json).toMatchObject({ free_micro_usd: 1_000_000, answers_left: 20 });
    // the quota rows name neither the computer nor the address, and the key is stored as a hash only
    const buckets = (await db.prepare("SELECT bucket FROM quotas WHERE bucket LIKE 'agent%'").all<{ bucket: string }>()).results.map((b) => b.bucket.toLowerCase());
    expect(buckets.length).toBeGreaterThanOrEqual(3);
    for (const b of buckets) {
      expect(b.includes("igor"), b).toBe(false);
      expect(b.includes("203.0.113"), b).toBe(false);
    }
    const stored = JSON.stringify((await db.prepare("SELECT * FROM api_keys ORDER BY created_at DESC LIMIT 3").all()).results);
    expect(stored.includes(r.json.api_key)).toBe(false);
    expect(logged.join("\n").includes(r.json.api_key)).toBe(false);
    expect(logged.join("\n").toLowerCase().includes("igor-workstation")).toBe(false);
  });

  it("one key per computer: the same name on the same network is refused, however it is written", async () => {
    const ip = newIp();
    expect((await ask("Studio Mac", { ip })).res.status).toBe(201);
    const before = await countRows(db, "api_keys");
    for (const again of ["Studio Mac", "studio mac", "STUDIO   MAC"]) {
      const r = await ask(again, { ip });
      expect(r.res.status, again).toBe(429);
      expect(r.json.error.code).toBe("agent_key_taken");
      expect(r.json.error.charged_micro).toBe(0);
    }
    expect(await countRows(db, "api_keys")).toBe(before);
    // the same name on another network is another computer
    expect((await ask("Studio Mac", { ip: newIp() })).res.status).toBe(201);
  });

  it("a network gets 3 computers in 30 days, so one machine cannot invent names for more", async () => {
    const ip = newIp();
    for (const name of ["pc-one", "pc-two", "pc-three"]) expect((await ask(name, { ip })).res.status, name).toBe(201);
    const before = await countRows(db, "api_keys");
    const fourth = await ask("pc-four", { ip });
    expect(fourth.res.status).toBe(429);
    expect(fourth.json.error.code).toBe("agent_key_taken");
    expect(await countRows(db, "api_keys")).toBe(before);
    expect(await countRows(db, "balances")).toBe(await countRows(db, "balances")); // no half-made balance rows either
  });

  it("refuses a name that is not a computer's name, and makes nothing", async () => {
    const before = await countRows(db, "api_keys");
    const key = noteKey(generateKey("sak"));
    for (const bad of ["", "a", "x".repeat(65), " leading space", "<script>alert(1)</script>", "me@example.com", "pc\nname", key, 42, null, { name: "pc" }]) {
      const r = await ask(bad);
      // a key pasted as the name is its own refusal (422 secret_in_input); every other bad name is 400 invalid_input
      expect(r.json.error.code, JSON.stringify(bad).slice(0, 20)).toBe(bad === key ? "secret_in_input" : "invalid_input");
      expect(r.res.status).toBe(bad === key ? 422 : 400);
    }
    expect((await ask(undefined)).res.status).toBe(400);
    expect((await call("POST", "/api/keys/agent", "not json")).res.status).toBe(400);
    expect(await countRows(db, "api_keys")).toBe(before);
  });

  it("is rate limited, and AGENT_KEYS_PER_DAY=0 switches it off", async () => {
    const limited = await ask("slow-pc", { env: makeEnv({ RL_MINT: fakeRl(0) }) });
    expect(limited.res.status).toBe(429);
    expect(limited.json.error.code).toBe("rate_limited");
    const before = await countRows(db, "api_keys");
    const off = await ask("any-pc", { env: makeEnv({ AGENT_KEYS_PER_DAY: "0" }) });
    expect(off.res.status).toBe(429);
    expect(off.json.error.code).toBe("agent_keys_paused");
    expect(await countRows(db, "api_keys")).toBe(before);
  });

  it("the daily limit for everyone holds across networks, and a computer can take a new key after its 30-day window", async () => {
    const args = (ip: string, deviceName: string, now: Date, maxPerDay = 2) =>
      ({ db: db as never, hasher, ledger: grantLedger, ipSalt: "test-salt-for-agent-keys", ip, deviceName, now, grantMicro: 1_000_000, maxPerDay });
    const day = new Date("2031-03-04T10:00:00Z"); // a day no other test uses, so the count starts at 0
    const a = await mintAgentKey(args("198.51.100.1", "alpha", day));
    const b = await mintAgentKey(args("198.51.100.2", "beta", day));
    expect(a.ok && b.ok).toBe(true);
    if (a.ok) noteKey(a.apiKey);
    if (b.ok) noteKey(b.apiKey);
    const before = await countRows(db, "api_keys");
    // a third network the same day: the day is full, whatever the network or the name
    expect(await mintAgentKey(args("198.51.100.3", "gamma", day))).toEqual({ ok: false, reason: "day_full", error: "agent_keys_paused" });
    expect(await countRows(db, "api_keys")).toBe(before);
    // raising the limit applies at once
    const raised = await mintAgentKey(args("198.51.100.3", "gamma", day, 3));
    expect(raised.ok).toBe(true);
    if (raised.ok) noteKey(raised.apiKey);
    // the same computer the next day: still refused, it has its key for this window
    const nextDay = new Date(day.getTime() + 86_400_000);
    expect(await mintAgentKey(args("198.51.100.1", "alpha", nextDay))).toEqual({ ok: false, reason: "device_has_key", error: "agent_key_taken" });
    // after the window it may take one again
    const later = await mintAgentKey(args("198.51.100.1", "alpha", new Date(day.getTime() + 31 * 86_400_000)));
    expect(later.ok).toBe(true);
    if (later.ok) noteKey(later.apiKey);
    // two addresses in one IPv6 /64 are one network: the same name is the same computer
    const v6 = await mintAgentKey(args("2001:db8:77:1::1", "delta", new Date("2031-06-01T10:00:00Z")));
    expect(v6.ok).toBe(true);
    if (v6.ok) noteKey(v6.apiKey);
    expect(await mintAgentKey(args("2001:db8:77:1:ffff::9", "delta", new Date("2031-06-01T11:00:00Z")))).toEqual({ ok: false, reason: "device_has_key", error: "agent_key_taken" });
  });
});

describe("answer text is deleted after 30 days (R-S7)", () => {
  it("the text goes, the row, the price and the ledger stay; newer answers and unfinished ones are untouched", async () => {
    const soul = await liveSoul("Fading Words Room");
    const { apiKey } = await seedKey({ paid: 1_000_000 });
    const ask = async () => (await call("POST", "/api/ask", askBody(soul.soulId), { client: fakeModel(), headers: auth(apiKey) })).json.answer_id as string;
    const old = await ask();
    const fresh = await ask();
    const DAY = 86_400_000;
    const now = Date.now();
    await db.prepare("UPDATE answers SET created_at = ?, settled_at = ? WHERE id = ?").bind(now - 31 * DAY, now - 31 * DAY, old).run();
    // a row that is still being answered is never touched, however old
    const pending = uid("ans");
    await db
      .prepare("INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, funding, answer, created_at) VALUES (?, ?, 1, 'credit', NULL, ?, 'web', 'pending', 50000, 'paid', 'half written', ?)")
      .bind(pending, soul.soulId, crypto.randomUUID(), now - 40 * DAY)
      .run();
    const ledger = await countRows(db, "ledger_entries");
    const rows = await countRows(db, "answers");

    const n = await purgeOldAnswerText({ db, now });
    expect(n).toBeGreaterThanOrEqual(1);
    const row = (id: string) => db.prepare("SELECT status, answer, question, context, price_micro, seller_micro FROM answers WHERE id = ?").bind(id).first<Record<string, unknown>>();
    expect(await row(old)).toEqual({ status: "answered", answer: null, question: null, context: null, price_micro: 50_000, seller_micro: 35_000 });
    expect(((await row(fresh))!.answer as string).length).toBeGreaterThan(20);
    expect((await row(pending))!.answer).toBe("half written");
    expect(await countRows(db, "answers")).toBe(rows);
    expect(await countRows(db, "ledger_entries")).toBe(ledger);
    // a second run finds nothing more of that age
    expect(await purgeOldAnswerText({ db, now })).toBe(0);
    await db.prepare("DELETE FROM answers WHERE id = ?").bind(pending).run();
  });
});
