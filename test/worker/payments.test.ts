// The payments work (PAYMENTS.md) in workerd, through the Worker's own fetch():
//   A. x402 per answer, REST (/api/x402/ask) and MCP (/x402/mcp): paid only for billable answers, never twice
//   B. USDC top-ups: signed (EIP-3009 through the facilitator) and plain transfer (checked on a fake Base node)
//   C. PayPal top-ups: create, capture, webhook refund (clawback) and dispute (freeze)
//   C2. Stripe card top-ups: create, the signed webhook, replays, the buyer's return, refunds and disputes
//   D. Seller earnings, the 30-day hold, payout address wait, the founder's report and payout record
//   D2. Bank payouts through Stripe Connect: onboarding on Stripe's form, the founder's monthly run, the fee
// The facilitator, the Base node, PayPal and Stripe are fakes: no network. Addresses are made up; no key or secret is real.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import type { AnthropicClient, MessageResult } from "../../src/anthropic/client.ts";
import type { MessagesRequest } from "../../src/anthropic/prompt.ts";
import { generateKey } from "../../src/keys/codec.ts";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { apiKeyInsert } from "../../src/keys/store.ts";
import { buyerBalanceId, freeBalanceId } from "../../src/ledger/service.ts";
import { commit, postStatements } from "../../src/ledger/post.ts";
import { signPayload } from "../../src/payments/stripe.ts";
import { setSink } from "../../src/log/redact.ts";
import { resetPoolCache } from "../../src/api/pool.ts";
import { checkJson, renderSoul } from "../../src/souls/fixtures.ts";
import { NETWORKS } from "../../src/payments/chains.ts";
import { decodeHeader, encodeHeader, type Facilitator, type PaymentRequirements } from "../../src/payments/x402.ts";
import { TRANSFER_TOPIC } from "../../src/payments/onchain.ts";
import { createStubClient } from "./helpers/stub-client.ts";

const db = env.DB;
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const hex = (bytes: number) => `0x${[...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;

const HOUSE = "0x1111111111111111111111111111111111111111";
const SELLER_WALLET = "0x3333333333333333333333333333333333333333";
const ADMIN = "admin-" + "z".repeat(40);
const RPC = "https://rpc.example.test/node";
const DAY = 86_400_000;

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
  HOUSE_WALLET: HOUSE,
  ADMIN_SECRET: ADMIN
};
/** Mainnet x402 with (fake) CDP key names set; the facilitator itself is replaced by a fake. */
const MAINNET = { X402_NETWORK: "base", CDP_API_KEY_ID: "fake-key-id", CDP_API_KEY_SECRET: "fake-secret", X402_FREE_START: "false" };

function fakeRl(): RateLimit {
  return { async limit() { return { success: true }; } };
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
    ...BASE_ENV,
    ...MAINNET,
    ...over
  } as unknown as Env;
}

// ---------- fakes ----------

class FakeFacilitator implements Facilitator {
  verifies = 0;
  settles = 0;
  failSettle = false;
  pending = false;
  wires: unknown[] = [];
  async verify(payload: { payload: { authorization: { from: string } } }, _req?: unknown, v1?: unknown) {
    this.verifies++;
    this.wires.push(v1);
    return { isValid: true as const, payer: payload.payload.authorization.from };
  }
  async settle(payload: { payload: { authorization: { from: string } } }, req: PaymentRequirements, v1?: unknown) {
    this.settles++;
    this.wires.push(v1);
    if (this.failSettle) return { status: "failed" as const, errorReason: "insufficient_funds" };
    return { status: this.pending ? ("pending" as const) : ("settled" as const), transaction: hex(32), network: req.network, payer: payload.payload.authorization.from };
  }
}

interface Transfer { amount: number; to: string; from: string; blockTime?: number }
const chain = new Map<string, Transfer>();
const paypalState = { captures: 0, lastOrder: "" };
const pad = (a: string) => `0x${a.slice(2).toLowerCase().padStart(64, "0")}`;

// Stripe, faked. The key and the signing secret are made up here and joined at run time, so no file holds
// anything shaped like a real one.
const FAKE_STRIPE_KEY = ["sk", "test", "FAKEFAKEFAKEFAKE0000"].join("_");
const FAKE_WHSEC = ["whsec", "FAKEFAKEFAKEFAKE0000"].join("_");
const stripeState = { sessions: new Map<string, Record<string, unknown>>(), creates: 0, lastForm: null as URLSearchParams | null, lastHeaders: null as Headers | null };
// Stripe Connect, faked: connected accounts, onboarding links and transfers.
const connectState = {
  accounts: new Map<string, Record<string, any>>(),
  accountCreates: 0,
  lastAccountForm: null as URLSearchParams | null,
  lastLinkForm: null as URLSearchParams | null,
  transfers: [] as Record<string, any>[],
  transferCreates: 0,
  lastTransferHeaders: null as Headers | null,
  failTransfer: null as string | null,
  refusedKeys: new Map<string, string>()
};
/** The seller finishes Stripe's onboarding form: transfers are active and Stripe pays out to their bank. */
function connectFinish(accountId: string): void {
  Object.assign(connectState.accounts.get(accountId)!, { details_submitted: true, payouts_enabled: true, capabilities: { transfers: "active" } });
}
/** The buyer pays on Stripe's page: the session is complete and paid, and has a PaymentIntent. */
function stripePay(sessionId: string): Record<string, unknown> {
  const s = stripeState.sessions.get(sessionId)!;
  Object.assign(s, { status: "complete", payment_status: "paid", payment_intent: `pi_${crypto.randomUUID().replace(/-/g, "")}` });
  return s;
}

/** One fetch for everything outside: a Base node at RPC, and PayPal sandbox. */
const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url === RPC) {
    const { method, params } = JSON.parse(String(init?.body));
    let result: unknown = null;
    if (method === "eth_chainId") result = `0x${(8453).toString(16)}`;
    if (method === "eth_blockNumber") result = "0x100";
    if (method === "eth_getBlockByNumber") result = { timestamp: `0x${Math.floor((chain.get("__time") as unknown as number ?? Date.now()) / 1000).toString(16)}` };
    if (method === "eth_getTransactionReceipt") {
      const t = chain.get(params[0]);
      result = t
        ? { status: "0x1", blockNumber: "0xf0", logs: [{ address: NETWORKS.base.usdc, topics: [TRANSFER_TOPIC, pad(t.from), pad(t.to)], data: `0x${t.amount.toString(16)}` }] }
        : null;
    }
    return Response.json({ jsonrpc: "2.0", id: 1, result });
  }
  if (url.startsWith("https://api-m.sandbox.paypal.com")) {
    const path = new URL(url).pathname;
    if (path === "/v1/oauth2/token") return Response.json({ access_token: "fake-access", expires_in: 3600 });
    if (path === "/v2/checkout/orders") {
      const body = JSON.parse(String(init?.body));
      paypalState.lastOrder = `ORD${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
      (fakeFetch as unknown as { orders: Map<string, unknown> }).orders.set(paypalState.lastOrder, body.purchase_units[0]);
      return Response.json({ id: paypalState.lastOrder, status: "PAYER_ACTION_REQUIRED", links: [{ rel: "payer-action", href: `https://www.sandbox.paypal.com/checkoutnow?token=${paypalState.lastOrder}` }] }, { status: 201 });
    }
    const cap = /^\/v2\/checkout\/orders\/([A-Z0-9]+)\/capture$/.exec(path);
    if (cap) {
      paypalState.captures++;
      const unit = (fakeFetch as unknown as { orders: Map<string, any> }).orders.get(cap[1]!);
      return Response.json({ id: cap[1], status: "COMPLETED", purchase_units: [{ custom_id: unit.custom_id, payments: { captures: [{ id: `CAP${cap[1]!.slice(3)}`, status: "COMPLETED", custom_id: unit.custom_id, amount: unit.amount }] } }] }, { status: 201 });
    }
    if (path === "/v1/notifications/verify-webhook-signature") {
      const body = JSON.parse(String(init?.body));
      return Response.json({ verification_status: body.transmission_sig === "good-sig" ? "SUCCESS" : "FAILURE" });
    }
  }
  if (url.startsWith("https://api.stripe.com")) {
    const path = new URL(url).pathname;
    if (path === "/v1/checkout/sessions" && init?.method === "POST") {
      const form = new URLSearchParams(String(init.body));
      stripeState.creates++;
      stripeState.lastForm = form;
      stripeState.lastHeaders = new Headers(init.headers);
      const id = `cs_test_${crypto.randomUUID().replace(/-/g, "")}`;
      const session = {
        id,
        object: "checkout.session",
        status: "open",
        payment_status: "unpaid",
        amount_total: Number(form.get("line_items[0][price_data][unit_amount]")),
        currency: "usd",
        payment_intent: null,
        client_reference_id: form.get("client_reference_id"),
        metadata: { topup_id: form.get("metadata[topup_id]") },
        livemode: false,
        url: `https://checkout.stripe.com/c/pay/${id}`
      };
      stripeState.sessions.set(id, session);
      return Response.json(session);
    }
    const one = /^\/v1\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/.exec(path);
    if (one && stripeState.sessions.has(one[1]!)) return Response.json(stripeState.sessions.get(one[1]!));
    const u = new URL(url);
    if (path === "/v1/accounts" && init?.method === "POST") {
      const form = new URLSearchParams(String(init.body));
      connectState.accountCreates++;
      connectState.lastAccountForm = form;
      const id = `acct_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      const account = { id, object: "account", country: form.get("country"), details_submitted: false, payouts_enabled: false, capabilities: { transfers: "inactive" }, individual: { first_name: "NEVER", ssn_last_4: "0000" } };
      connectState.accounts.set(id, account);
      return Response.json(account);
    }
    const acct = /^\/v1\/accounts\/(acct_[A-Za-z0-9]+)$/.exec(path);
    if (acct && connectState.accounts.has(acct[1]!)) return Response.json(connectState.accounts.get(acct[1]!));
    if (path === "/v1/account_links" && init?.method === "POST") {
      const form = new URLSearchParams(String(init.body));
      connectState.lastLinkForm = form;
      return Response.json({ object: "account_link", url: `https://connect.stripe.com/setup/e/${form.get("account")}/${crypto.randomUUID().slice(0, 12)}` });
    }
    if (path === "/v1/transfers" && init?.method === "POST") {
      // As real Stripe does: the first answer for an Idempotency-Key is replayed for that key, a refusal included.
      const idem = new Headers(init.headers).get("Idempotency-Key") ?? "";
      const replay = connectState.refusedKeys.get(idem);
      if (replay) return Response.json({ error: { type: "invalid_request_error", code: replay, message: "replayed" } }, { status: 400, headers: { "Idempotent-Replayed": "true" } });
      if (connectState.failTransfer) {
        connectState.refusedKeys.set(idem, connectState.failTransfer);
        return Response.json({ error: { type: "invalid_request_error", code: connectState.failTransfer, message: "You have insufficient available funds." } }, { status: 400 });
      }
      const form = new URLSearchParams(String(init.body));
      connectState.transferCreates++;
      connectState.lastTransferHeaders = new Headers(init.headers);
      const transfer = { id: `tr_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`, object: "transfer", amount: Number(form.get("amount")), currency: form.get("currency"), destination: form.get("destination"), transfer_group: form.get("transfer_group"), reversed: false, livemode: false };
      connectState.transfers.push(transfer);
      return Response.json(transfer);
    }
    if (path === "/v1/transfers") {
      return Response.json({ object: "list", data: connectState.transfers.filter((t) => t.transfer_group === u.searchParams.get("transfer_group")), has_more: false });
    }
    return Response.json({ error: { type: "invalid_request_error" } }, { status: 404 });
  }
  return new Response("not found", { status: 404 });
}) as unknown as typeof fetch;
(fakeFetch as unknown as { orders: Map<string, unknown> }).orders = new Map();

// ---------- harness ----------

let logged: string[] = [];
let restore = () => {};
beforeEach(() => {
  logged = [];
  restore = setSink((l) => logged.push(l));
  resetPoolCache();
});
afterEach(() => restore());

interface CallOpts { env?: Env; client?: AnthropicClient; headers?: Record<string, string>; facilitator?: Facilitator; now?: number }

async function call(method: string, path: string, body?: unknown, o: CallOpts = {}): Promise<{ res: Response; text: string; json: any }> {
  const worker = createWorker({ client: o.client ?? fakeModel(), stub: createStubClient(), fetchImpl: fakeFetch, facilitator: o.facilitator, now: o.now === undefined ? undefined : () => o.now! });
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext;
  const headers = new Headers({ "CF-Connecting-IP": `198.51.100.${Math.floor(Math.random() * 250)}`, ...(o.headers ?? {}) });
  let payload: BodyInit | undefined;
  if (typeof body === "string") payload = body;
  else if (body !== undefined) {
    payload = JSON.stringify(body);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  }
  const res = await worker.fetch(new Request(`https://example.test${path}`, { method, headers, body: payload }), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  await Promise.all(pending);
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* csv */
  }
  return { res, text, json };
}

const bearer = (k: string) => ({ Authorization: `Bearer ${k}` });

function fakeModel(coverage: "covered" | "not_covered" = "covered"): AnthropicClient {
  const reply = (text: string): MessageResult => ({
    text,
    stopReason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 200 },
    message: {},
    requestId: "req_fake",
    attempts: 1,
    totalMs: 1,
    rateLimit: { requests_remaining: null, input_tokens_remaining: null, output_tokens_remaining: null, input_tokens_limit: null, output_tokens_limit: null }
  });
  return {
    async message(req: MessagesRequest) {
      if (JSON.stringify(req.output_config?.format?.schema ?? {}).includes("depends_on")) return reply(JSON.stringify({ chunks: ["look.velvet"], also_load: [], depends_on: [] }));
      return reply(
        JSON.stringify({
          refusal: "none",
          coverage,
          answer: coverage === "covered" ? "Give the cloth a fine fibre layer and let the sheen rise at grazing angles, then nudge roughness up a little." : "",
          sections_used: coverage === "covered" ? ["look.velvet"] : [],
          not_in_soul: ""
        })
      );
    },
    async stream(): Promise<never> { throw new Error("not used"); },
    async countTokens(): Promise<never> { throw new Error("not used"); }
  } as never;
}

const VELVET =
  "Depends on: app\n\nVelvet drinks light, so give it a soft sheen made from a fine fibre layer, with the brightest part of the sheen at grazing angles. " +
  "A plastic look comes from flat roughness and no fibre detail at all, so raise roughness a little and add a sheen tint slightly lighter than the base colour.";

async function liveSoul(): Promise<{ soulId: string; soulKey: string }> {
  const text = renderSoul({
    title: `Velvet ${uid("t")}`,
    about: "I light and shade small interior scenes, and I answer from my own working notes.",
    intake: ["- app | Which app do you render in? | Blender, 3ds Max, other"],
    chunks: [{ id: "look.velvet", title: "Velvet and cloth", loadWhen: "a question about velvet sheen cloth plastic", body: VELVET }]
  });
  const up = await call("POST", "/api/souls", text, { client: createStubClient([{ text: checkJson() }]), headers: { "Content-Type": "text/markdown" } });
  expect(up.res.status, up.text).toBe(201);
  const pub = await call("POST", `/api/soul/versions/${up.json.version}/publish`, undefined, { headers: bearer(up.json.soul_key) });
  expect(pub.res.status, pub.text).toBe(200);
  return { soulId: up.json.soul_id, soulKey: up.json.soul_key };
}

async function seedKey(): Promise<{ apiKey: string; keyId: string }> {
  const keyId = uid("key");
  const apiKey = generateKey("sak");
  const now = Date.now();
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(keyId), now),
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(keyId), now),
    (await apiKeyInsert(db as never, hasher, { keyId, balanceId: buyerBalanceId(keyId), kind: "standard", canonicalKey: apiKey, now })) as never
  ]);
  return { apiKey, keyId };
}

const amount = async (id: string) => (await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(id).first<{ amount: number }>())?.amount ?? 0;
const sellerOf = async (soulId: string) => amount((await db.prepare("SELECT seller_balance_id AS b FROM souls WHERE id = ?").bind(soulId).first<{ b: string }>())!.b);

/** A signed x402 payment for the first requirement (the signature is a placeholder: the fake facilitator accepts it). */
function sign(req: PaymentRequirements, payer = hex(20), nonce = hex(32), signature = `0x${"ab".repeat(65)}`) {
  const now = Math.floor(Date.now() / 1000);
  return {
    x402Version: 2,
    accepted: req,
    payload: { signature, authorization: { from: payer, to: req.payTo, value: req.amount, validAfter: String(now - 5), validBefore: String(now + 300), nonce } }
  };
}

/** The x402 v1 form of the same payment, as x402-fetch and x402-axios send it in X-PAYMENT. */
function signV1(req: PaymentRequirements, payer = hex(20), nonce = hex(32)) {
  const v2 = sign(req, payer, nonce);
  return { x402Version: 1, scheme: "exact", network: req.network === "eip155:8453" ? "base" : "base-sepolia", payload: v2.payload };
}

/** The v2 requirement from a 402's PAYMENT-REQUIRED header. */
const reqOf = (r: { res: Response }) => (decodeHeader(r.res.headers.get("PAYMENT-REQUIRED")) as { accepts: PaymentRequirements[] }).accepts[0]!;

const QUESTION = { question: "my velvet sofa looks like plastic", context: { app: "Blender" } };

// ---------------------------------------------------------------------------------------------------------------
// Migration
// ---------------------------------------------------------------------------------------------------------------

describe("migration 0004: payments tables", () => {
  it("takes the new posting kinds and the new external balances", async () => {
    for (const id of ["ext:usdc", "ext:paypal", "ext:payout", "ext:adjust"]) {
      expect((await db.prepare("SELECT kind FROM balances WHERE id = ?").bind(id).first<{ kind: string }>())?.kind).toBe("external");
    }
    for (const kind of ["x402_in", "x402_void", "payout", "payout_return", "adjust", "topup", "refund"]) {
      await db.prepare("INSERT INTO postings (id, kind, created_at) VALUES (?, ?, 0)").bind(uid("p"), kind).run();
    }
    await expect(db.prepare("INSERT INTO postings (id, kind, created_at) VALUES (?, 'stripe_magic', 0)").bind(uid("p")).run()).rejects.toThrow(/CHECK/);
  });

  it("never lets two open transfer top-ups ask for the same exact amount, and limits the freeze reason", async () => {
    const { keyId } = await seedKey();
    const row = (id: string) =>
      db.prepare("INSERT INTO credit_topups (id, api_key_id, method, network, amount_micro, expect_micro, status, created_at, expires_at) VALUES (?, ?, 'usdc_transfer', 'eip155:8453', 5000000, 5001234, 'open', 0, 1)").bind(id, keyId);
    await row(uid("top")).run();
    await expect(row(uid("top")).run()).rejects.toThrow(/UNIQUE/);
    await expect(db.prepare("UPDATE api_keys SET frozen_reason = 'bored' WHERE id = ?").bind(keyId).run()).rejects.toThrow(/CHECK/);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// A. x402 per answer
// ---------------------------------------------------------------------------------------------------------------

describe("x402 per answer: POST /api/x402/ask", () => {
  it("is 503 payments_off while the wallet is a placeholder, and on mainnet without CDP keys, and names the free path", async () => {
    const a = await call("POST", "/api/x402/ask", { soul_id: "x", ...QUESTION }, { env: makeEnv({ HOUSE_WALLET: "REPLACE_WITH_PUBLIC_HOUSE_ADDRESS" }) });
    expect(a.res.status).toBe(503);
    expect(a.json.error).toMatchObject({ code: "payments_off", reason: "no_wallet", charged_micro: 0 });
    // No "come back in an hour": nothing says when it opens. The way that works today is named instead.
    expect(a.res.headers.get("Retry-After")).toBeNull();
    expect(a.json.error.message).toContain("/api/keys/agent");
    expect(a.json.error.use_instead.free_key).toContain("POST https://example.test/api/keys/agent");
    expect(a.json.error.use_instead.docs).toBe("https://example.test/llms.txt");
    const b = await call("POST", "/api/x402/ask", { soul_id: "x", ...QUESTION }, { env: makeEnv({ CDP_API_KEY_SECRET: "" }) });
    expect(b.json.error.reason).toBe("mainnet_needs_facilitator");
  });

  it("without a payment: 402 with PAYMENT-REQUIRED for the soul's price in USDC on Base to the house wallet", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f });
    expect(r.res.status).toBe(402);
    const pr = decodeHeader(r.res.headers.get("PAYMENT-REQUIRED")) as any;
    expect(pr).toMatchObject({ x402Version: 2, resource: { url: "https://example.test/api/x402/ask" } });
    expect(pr.accepts[0]).toMatchObject({ scheme: "exact", network: "eip155:8453", amount: "50000", asset: NETWORKS.base.usdc, payTo: HOUSE });
    // The body is the same challenge for x402 v1 clients: maxAmountRequired, the network by name, the resource.
    expect(r.json).toMatchObject({ x402Version: 1, code: "payment_required", charged_micro: 0 });
    expect(typeof r.json.error).toBe("string");
    expect(r.json.error).toContain("0.050000 USDC on Base");
    expect(r.json.accepts).toEqual([
      {
        scheme: "exact",
        network: "base",
        maxAmountRequired: "50000",
        resource: "https://example.test/api/x402/ask",
        description: pr.resource.description,
        mimeType: "application/json",
        payTo: HOUSE,
        maxTimeoutSeconds: 300,
        asset: NETWORKS.base.usdc,
        extra: { name: "USD Coin", version: "2" }
      }
    ]);
    expect(f.verifies + f.settles).toBe(0);
  });

  it("a paid, covered answer settles once, pays the seller 70%, and a replay of the same payment returns it free", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const first = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f });
    const payment = encodeHeader(sign(reqOf(first)));
    const before = await sellerOf(soulId);
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": payment } });
    expect(r.res.status, r.text).toBe(200);
    expect(r.json).toMatchObject({ status: "answered", funding: "x402", cost: { charged_micro: 50_000, to_soul_micro: 35_000, to_house_micro: 15_000 } });
    expect(r.json.credit_left).toBeUndefined();
    const settlement = decodeHeader(r.res.headers.get("PAYMENT-RESPONSE")) as any;
    expect(settlement).toMatchObject({ success: true, network: "eip155:8453" });
    expect(await sellerOf(soulId)).toBe(before + 35_000);
    const ans = await db.prepare("SELECT payer, funding, status FROM answers WHERE id = ?").bind(r.json.answer_id).first();
    expect(ans).toMatchObject({ payer: "x402", status: "answered" });

    const again = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": payment } });
    expect(again.res.status).toBe(200);
    expect(again.json.answer_id).toBe(r.json.answer_id);
    expect(f.settles).toBe(1);
    expect(await sellerOf(soulId)).toBe(before + 35_000);
  });

  it("an x402 v1 client pays from the body's accepts with X-PAYMENT, settles once as v1, and gets X-PAYMENT-RESPONSE", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const first = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f });
    const v1req = first.json.accepts[0];
    // What a v1 client builds from the body alone: amount, address and network name.
    const payment = encodeHeader(signV1({ ...reqOf(first), amount: v1req.maxAmountRequired, payTo: v1req.payTo }));
    const before = await sellerOf(soulId);
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "X-PAYMENT": payment } });
    expect(r.res.status, r.text).toBe(200);
    expect(r.json).toMatchObject({ status: "answered", funding: "x402", cost: { charged_micro: 50_000 } });
    expect(decodeHeader(r.res.headers.get("X-PAYMENT-RESPONSE"))).toMatchObject({ success: true });
    expect(r.res.headers.get("X-PAYMENT-RESPONSE")).toBe(r.res.headers.get("PAYMENT-RESPONSE"));
    expect(f.settles).toBe(1);
    expect(f.wires).toHaveLength(2);
    for (const w of f.wires) expect(w).toMatchObject({ payload: { x402Version: 1, network: "base" }, requirements: { maxAmountRequired: "50000", network: "base", payTo: HOUSE } });
    expect(await sellerOf(soulId)).toBe(before + 35_000);

    const again = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "X-PAYMENT": payment } });
    expect(again.json.answer_id).toBe(r.json.answer_id);
    expect(f.settles).toBe(1);

    const wrongNet = encodeHeader({ ...signV1(reqOf(first)), network: "base-sepolia" });
    const w = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "X-PAYMENT": wrongNet } });
    expect(w.res.status).toBe(402);
    expect(w.json).toMatchObject({ code: "payment_invalid", reason: "invalid_network" });
  });

  it("free start: the day's ceiling for everyone holds whatever network or wallet asks; at 0 every wallet pays", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const e = makeEnv({ X402_FREE_START: "true", X402_FREE_STARTS_PER_DAY: "0" });
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { env: e, facilitator: f }));
    for (const ip of ["203.0.113.71", "203.0.113.72"]) {
      const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { env: e, facilitator: f, headers: { "CF-Connecting-IP": ip, "PAYMENT-SIGNATURE": encodeHeader(sign(req)) } });
      expect(r.res.status, r.text).toBe(200);
      expect(r.json.funding, ip).toBe("x402");
    }
    expect(f.settles).toBe(2);
  });

  it("free start: a new wallet's answers come from US$1 of free credit and are never settled; one free start per IP a day", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const e = makeEnv({ X402_FREE_START: "true" });
    const ip = { "CF-Connecting-IP": "203.0.113.41" };
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { env: e, facilitator: f, headers: ip }));
    const wallet = hex(20);
    const before = await sellerOf(soulId);
    const payment = encodeHeader(sign(req, wallet));
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { env: e, facilitator: f, headers: { ...ip, "PAYMENT-SIGNATURE": payment } });
    expect(r.res.status, r.text).toBe(200);
    expect(r.json).toMatchObject({ status: "answered", funding: "free", cost: { to_soul_micro: 0 } });
    expect(r.json.credit_left.free_micro_usd).toBe(950_000);
    expect(r.res.headers.get("PAYMENT-RESPONSE")).toBeNull();
    expect(f.verifies).toBe(1);
    expect(f.settles).toBe(0);
    expect(await sellerOf(soulId)).toBe(before);

    // The same payment again: the same free answer, still never settled.
    const again = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { env: e, facilitator: f, headers: { ...ip, "PAYMENT-SIGNATURE": payment } });
    expect(again.json.answer_id).toBe(r.json.answer_id);
    expect(f.settles).toBe(0);

    // The same wallet's next answer is free too; the grant is given once per wallet.
    const next = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION, question: "why does my glass look grey" }, { env: e, facilitator: f, headers: { ...ip, "PAYMENT-SIGNATURE": encodeHeader(sign(req, wallet)) } });
    expect(next.json).toMatchObject({ status: "answered", funding: "free" });
    expect(next.json.credit_left.free_micro_usd).toBe(900_000);

    // Another new wallet from the same IP on the same day pays: the day's free slot is taken.
    const other = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { env: e, facilitator: f, headers: { ...ip, "PAYMENT-SIGNATURE": encodeHeader(sign(req)) } });
    expect(other.json).toMatchObject({ status: "answered", funding: "x402" });
    expect(f.settles).toBe(1);
    expect(await sellerOf(soulId)).toBe(before + 35_000);
  });

  it("one signed payment asks one question: the same payment with another question is refused before any model call, and the first still works", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const payment = encodeHeader(sign(req));
    const before = await sellerOf(soulId);
    const answersNow = async () => (await db.prepare("SELECT COUNT(*) AS n FROM answers").first<{ n: number }>())!.n;
    // Sent together: the first question and four others on the same signature.
    const others = [1, 2, 3, 4].map((i) => ({ soul_id: soulId, question: `A different question number ${i} about lighting a dusk exterior?` }));
    const n0 = await answersNow();
    const [first, ...rest] = await Promise.all([
      call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": payment } }),
      ...others.map((body) => call("POST", "/api/x402/ask", body, { facilitator: f, headers: { "PAYMENT-SIGNATURE": payment } })),
    ]);
    const all = [first, ...rest];
    const ok = all.filter((r) => r.res.status === 200);
    const refused = all.filter((r) => r.res.status === 402);
    expect(ok.length, all.map((r) => r.text).join("\n")).toBe(1);
    expect(refused.length).toBe(4);
    for (const r of refused) expect(r.json.code).toBe("payment_invalid");
    expect(await answersNow()).toBe(n0 + 1);
    expect(f.settles).toBe(1);
    expect(await sellerOf(soulId)).toBe(before + 35_000);
    // The winner's own request, sent again, is still read back and never charged twice.
    const winner = all.indexOf(ok[0]!);
    const body = winner === 0 ? { soul_id: soulId, ...QUESTION } : others[winner - 1]!;
    const again = await call("POST", "/api/x402/ask", body, { facilitator: f, headers: { "PAYMENT-SIGNATURE": payment } });
    expect(again.res.status).toBe(200);
    expect(again.json.answer_id).toBe(ok[0]!.json.answer_id);
    expect(f.settles).toBe(1);
  });

  it("a not-covered answer is free: nothing is settled and the provisional credit is voided", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const before = await sellerOf(soulId);
    const voids = async () => (await db.prepare("SELECT COUNT(*) AS n FROM postings WHERE kind = 'x402_void'").first<{ n: number }>())!.n;
    const voidsBefore = await voids();
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, client: fakeModel("not_covered"), headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req)) } });
    expect(r.res.status, r.text).toBe(200);
    expect(r.json.status).toBe("not_covered");
    expect(r.json.cost.charged_micro).toBe(0);
    expect(r.res.headers.get("PAYMENT-RESPONSE")).toBeNull();
    expect(f.settles).toBe(0);
    expect(await sellerOf(soulId)).toBe(before);
    expect(await voids()).toBe(voidsBefore + 1);
  });

  it("a failed settlement holds the answer back, reverses the seller's share and marks the answer unpaid", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    f.failSettle = true;
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const before = await sellerOf(soulId);
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req)) } });
    expect(r.res.status).toBe(402);
    expect(r.json.code).toBe("payment_failed");
    expect(typeof r.json.error).toBe("string");
    expect(r.text).not.toContain("fibre layer");
    expect(await sellerOf(soulId)).toBe(before);
    const row = await db.prepare("SELECT status, answer FROM answers WHERE soul_id = ? ORDER BY created_at DESC LIMIT 1").bind(soulId).first<{ status: string; answer: string | null }>();
    expect(row).toMatchObject({ status: "unpaid", answer: null });
  });

  it("refuses a payment to another address or for another amount before the facilitator is asked", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const wrong = sign({ ...req, payTo: SELLER_WALLET });
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(wrong) } });
    expect(r.res.status).toBe(402);
    expect(r.json.code).toBe("payment_invalid");
    const cheap = sign({ ...req, amount: "1" });
    const s = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(cheap) } });
    expect(s.json.code).toBe("payment_invalid");
    expect(f.verifies).toBe(0);
  });

  it("on test USDC (Base Sepolia) an answer is a free taste: the seller earns nothing from test money", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const testnet = makeEnv({ X402_NETWORK: "base-sepolia", CDP_API_KEY_ID: "", CDP_API_KEY_SECRET: "" });
    const first = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, env: testnet });
    expect(reqOf(first)).toMatchObject({ network: "eip155:84532", asset: NETWORKS["base-sepolia"].usdc });
    expect(first.json.accepts[0]).toMatchObject({ network: "base-sepolia", maxAmountRequired: "50000" });
    const before = await sellerOf(soulId);
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, env: testnet, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(reqOf(first))) } });
    expect(r.res.status, r.text).toBe(200);
    expect(r.json.cost.to_soul_micro).toBe(0);
    expect(await sellerOf(soulId)).toBe(before);
    expect(f.settles).toBe(1);
  });
});

// Security audit 2026-11-19: a settled nonce and its payer address are public on chain. Reusing them with a made-up
// signature must not skip the facilitator's check, credit a seller, return someone else's paid answer, or take a free start.
describe("x402: a reused nonce never stands in for a signature", () => {
  const SIG_A = `0x${"ab".repeat(65)}`;
  const SIG_B = `0x${"cd".repeat(65)}`;

  it("refuses the nonce from another address with a made-up signature: no seller credit, no settle, no model call", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const nonce = hex(32);
    const legit = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req, hex(20), nonce, SIG_A)) } });
    expect(legit.res.status, legit.text).toBe(200);
    const before = await sellerOf(soulId);
    const ext = await amount("ext:x402");
    const v0 = f.verifies, s0 = f.settles;
    for (let i = 0; i < 3; i++) {
      const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION, question: `my velvet sofa looks like plastic ${i}` }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req, hex(20), nonce, SIG_B)) } });
      expect(r.res.status).toBe(402);
      expect(r.json.code).toBe("payment_invalid");
      expect(r.json.answer).toBeUndefined();
    }
    expect(await sellerOf(soulId)).toBe(before);
    expect(await amount("ext:x402")).toBe(ext);
    expect(f.verifies - v0).toBe(0);
    expect(f.settles - s0).toBe(0);
  });

  it("refuses the payer's own address and nonce with a different signature: the paid answer stays the payer's", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const payer = hex(20);
    const nonce = hex(32);
    const legit = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req, payer, nonce, SIG_A)) } });
    expect(legit.res.status, legit.text).toBe(200);
    const copied = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req, payer, nonce, SIG_B)) } });
    expect(copied.res.status).toBe(402);
    expect(copied.json.answer).toBeUndefined();
    // The payer's own retry, byte for byte, still gets its one answer and is not charged twice.
    const s0 = f.settles;
    const retry = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req, payer, nonce, SIG_A)) } });
    expect(retry.res.status, retry.text).toBe(200);
    expect(retry.json.answer_id).toBe(legit.json.answer_id);
    expect(f.settles).toBe(s0);
  });

  it("refuses the exact settled payment copied from chain with another question: no paid answer is read back", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const payment = encodeHeader(sign(req, hex(20), hex(32), SIG_A));
    const legit = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": payment } });
    expect(legit.res.status, legit.text).toBe(200);
    const copied = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION, question: "what did they ask about velvet" }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": payment } });
    expect(copied.res.status).toBe(402);
    expect(copied.json.answer).toBeUndefined();
  });

  it("gives no free start to a reused nonce", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    const nonce = hex(32);
    await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f, headers: { "CF-Connecting-IP": "198.51.100.7", "PAYMENT-SIGNATURE": encodeHeader(sign(req, hex(20), nonce, SIG_A)) } });
    const v0 = f.verifies;
    const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { env: makeEnv({ X402_FREE_START: "true" }), facilitator: f, headers: { "CF-Connecting-IP": "198.51.100.8", "PAYMENT-SIGNATURE": encodeHeader(sign(req, hex(20), nonce, SIG_B)) } });
    expect(r.res.status).toBe(402);
    expect(r.json.answer).toBeUndefined();
    expect(f.verifies).toBe(v0);
  });
});

describe("x402 per answer: MCP at /x402/mcp", () => {
  const rpc = (method: string, params: unknown = {}) => ({ jsonrpc: "2.0", id: 7, method, params });
  const accept = { Accept: "application/json, text/event-stream" };

  it("lists kotsu and kotsu_vision with no API key; kotsu ask without payment returns PaymentRequired as a tool error", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const init = await call("POST", "/x402/mcp", rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }), { facilitator: f, headers: accept });
    expect(init.json.result.instructions).toContain("x402");
    const list = await call("POST", "/x402/mcp", rpc("tools/list"), { facilitator: f, headers: accept });
    expect(list.json.result.tools.map((t: { name: string }) => t.name)).toEqual(["kotsu", "kotsu_vision"]);
    const r = await call("POST", "/x402/mcp", rpc("tools/call", { name: "kotsu", arguments: { action: "ask", soul_id: soulId, ...QUESTION } }), { facilitator: f, headers: accept });
    expect(r.json.result.isError).toBe(true);
    expect(r.json.result.structuredContent).toMatchObject({ x402Version: 2, accepts: [{ amount: "50000", payTo: HOUSE }] });
    expect(JSON.parse(r.json.result.content[0].text).x402Version).toBe(2);
  });

  it("kotsu ask with _meta x402/payment answers and returns the settlement in _meta x402/payment-response", async () => {
    const { soulId } = await liveSoul();
    const f = new FakeFacilitator();
    const call1 = await call("POST", "/x402/mcp", rpc("tools/call", { name: "kotsu", arguments: { action: "ask", soul_id: soulId, ...QUESTION } }), { facilitator: f, headers: accept });
    const req = call1.json.result.structuredContent.accepts[0];
    const r = await call("POST", "/x402/mcp", rpc("tools/call", { name: "kotsu", arguments: { action: "ask", soul_id: soulId, ...QUESTION }, _meta: { "x402/payment": sign(req) } }), { facilitator: f, headers: accept });
    expect(r.json.result.isError).toBeUndefined();
    expect(r.json.result.structuredContent).toMatchObject({ status: "answered", cost: { rail: "x402", charged_micro: 50_000 } });
    expect(r.json.result._meta["x402/payment-response"]).toMatchObject({ success: true, network: "eip155:8453" });
    expect(f.settles).toBe(1);
  });

  it("while wallet payments are off it still connects: search works, kotsu ask says payments_off and names the free path", async () => {
    const { soulId } = await liveSoul();
    const off = makeEnv({ HOUSE_WALLET: "REPLACE_WITH_PUBLIC_HOUSE_ADDRESS" });
    const init = await call("POST", "/x402/mcp", rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }), { env: off, headers: accept });
    expect(init.res.status).toBe(200);
    expect(init.json.result.instructions).toContain("switched off");
    expect(init.json.result.instructions).toContain("/api/keys/agent");
    const list = await call("POST", "/x402/mcp", rpc("tools/list"), { env: off, headers: accept });
    expect(list.json.result.tools.map((t: { name: string }) => t.name)).toEqual(["kotsu", "kotsu_vision"]);
    const search = await call("POST", "/x402/mcp", rpc("tools/call", { name: "kotsu", arguments: { action: "search", question: QUESTION.question } }), { env: off, headers: accept });
    expect(search.json.result.isError).toBeUndefined();
    const r = await call("POST", "/x402/mcp", rpc("tools/call", { name: "kotsu", arguments: { action: "ask", soul_id: soulId, ...QUESTION } }), { env: off, headers: accept });
    expect(r.json.result.isError).toBe(true);
    expect(r.json.result.structuredContent.error).toMatchObject({ code: "payments_off", reason: "no_wallet", charged_micro: 0 });
    expect(r.json.result.structuredContent.error.use_instead.free_key).toContain("/api/keys/agent");
    expect(r.json.result.content[0].text).toContain("/api/keys/agent");
  });

  it("a notification gets 202 and no body; an unknown method is a JSON-RPC error", async () => {
    const f = new FakeFacilitator();
    const n = await call("POST", "/x402/mcp", { jsonrpc: "2.0", method: "notifications/initialized" }, { facilitator: f, headers: accept });
    expect(n.res.status).toBe(202);
    const u = await call("POST", "/x402/mcp", rpc("resources/list"), { facilitator: f, headers: accept });
    expect(u.json.error.code).toBe(-32601);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// B. USDC top-ups
// ---------------------------------------------------------------------------------------------------------------

const TOPUPS = { TOPUPS_ENABLED: "true", TOPUP_METHODS: "usdc_signed,usdc_transfer,paypal", BASE_RPC_URL: RPC };

describe("USDC top-ups", () => {
  it("are off unless switched on, and test USDC never buys credit unless the environment allows it", async () => {
    const { apiKey } = await seedKey();
    const off = await call("POST", "/api/topups", { method: "usdc_signed", amount_cents: 1000 }, { headers: bearer(apiKey) });
    expect(off.json.error).toMatchObject({ code: "payments_off", reason: "topups_off" });
    const testnet = makeEnv({ ...TOPUPS, X402_NETWORK: "base-sepolia" });
    const t = await call("POST", "/api/topups", { method: "usdc_signed", amount_cents: 1000 }, { env: testnet, headers: bearer(apiKey) });
    expect(t.json.error.reason).toBe("testnet");
    const small = await call("POST", "/api/topups", { method: "usdc_signed", amount_cents: 100 }, { env: makeEnv(TOPUPS), headers: bearer(apiKey) });
    expect(small.json.error).toMatchObject({ code: "invalid_input", field: "amount_cents", min_cents: 1000 });
  });

  it("GET /api/site tells the pages which ways to add credit are open, USDC first, and whether it is test money", async () => {
    const live = await call("GET", "/api/site", undefined, { env: makeEnv({ ...TOPUPS, PAYPAL_CLIENT_ID: "c", PAYPAL_CLIENT_SECRET: "s", PAYPAL_ENV: "live" }) });
    expect(live.json.top_ups).toEqual({ state: "live", methods: ["usdc_signed", "usdc_transfer", "paypal"], network: { caip2: "eip155:8453", chain_id: 8453, label: "Base", testnet: false }, min_cents: 1000, max_cents: 50000 });
    const test = await call("GET", "/api/site", undefined, { env: makeEnv({ ...TOPUPS, X402_NETWORK: "base-sepolia", TOPUP_TESTNET_OK: "true" }) });
    expect(test.json.top_ups).toMatchObject({ state: "test mode", methods: ["usdc_signed", "usdc_transfer"], network: { testnet: true } });
  });

  it("signed: the wallet signs the exact amount, the facilitator settles it, and the key is credited once", async () => {
    const { apiKey, keyId } = await seedKey();
    const e = makeEnv(TOPUPS);
    const f = new FakeFacilitator();
    const t = await call("POST", "/api/topups", { method: "usdc_signed", amount_cents: 1000 }, { env: e, headers: bearer(apiKey) });
    expect(t.res.status, t.text).toBe(201);
    const req = t.json.payment_required.accepts[0];
    expect(req).toMatchObject({ amount: "10000000", payTo: HOUSE, network: "eip155:8453" });
    const payment = encodeHeader(sign(req));
    const p = await call("POST", `/api/topups/${t.json.topup_id}/pay`, undefined, { env: e, facilitator: f, headers: { ...bearer(apiKey), "PAYMENT-SIGNATURE": payment } });
    expect(p.res.status, p.text).toBe(200);
    expect(p.json).toMatchObject({ status: "paid", credited_micro: 10_000_000 });
    expect(p.res.headers.get("PAYMENT-RESPONSE")).not.toBeNull();
    expect(await amount(buyerBalanceId(keyId))).toBe(10_000_000);
    const candle = await db.prepare("SELECT candle_ref_micro AS c FROM api_keys WHERE id = ?").bind(keyId).first<{ c: number }>();
    expect(candle?.c).toBe(10_000_000);
    const again = await call("POST", `/api/topups/${t.json.topup_id}/pay`, undefined, { env: e, facilitator: f, headers: { ...bearer(apiKey), "PAYMENT-SIGNATURE": payment } });
    expect(again.json.status).toBe("paid");
    expect(f.settles).toBe(1);
    expect(await amount(buyerBalanceId(keyId))).toBe(10_000_000);
  });

  it("signed: another key cannot see or pay someone else's top-up", async () => {
    const a = await seedKey();
    const b = await seedKey();
    const e = makeEnv(TOPUPS);
    const t = await call("POST", "/api/topups", { method: "usdc_signed", amount_cents: 1000 }, { env: e, headers: bearer(a.apiKey) });
    const r = await call("GET", `/api/topups/${t.json.topup_id}`, undefined, { env: e, headers: bearer(b.apiKey) });
    expect(r.res.status).toBe(404);
    expect(r.json.error.code).toBe("topup_not_found");
  });

  it("transfer: the exact amount with its unique tail is credited; the same hash cannot be claimed twice", async () => {
    const { apiKey, keyId } = await seedKey();
    const e = makeEnv(TOPUPS);
    const t = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 2000 }, { env: e, headers: bearer(apiKey) });
    expect(t.res.status, t.text).toBe(201);
    const send = t.json.send;
    expect(send).toMatchObject({ to: HOUSE, asset: NETWORKS.base.usdc, network: "eip155:8453" });
    const exact = Number(send.amount_base_units);
    expect(exact).toBeGreaterThan(20_000_000);
    expect(exact).toBeLessThan(20_010_000);
    expect(send.amount_usdc).toMatch(/^20\.00\d{4}$/);

    const tx = hex(32);
    chain.set(tx, { amount: exact, to: HOUSE, from: hex(20) });
    const c = await call("POST", `/api/topups/${t.json.topup_id}/claim`, { tx_hash: tx }, { env: e, headers: bearer(apiKey) });
    expect(c.res.status, c.text).toBe(200);
    expect(c.json).toMatchObject({ status: "paid", credited_micro: exact, tx_hash: tx });
    expect(await amount(buyerBalanceId(keyId))).toBe(exact);

    const other = await seedKey();
    const t2 = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 2000 }, { env: e, headers: bearer(other.apiKey) });
    const steal = await call("POST", `/api/topups/${t2.json.topup_id}/claim`, { tx_hash: tx }, { env: e, headers: bearer(other.apiKey) });
    expect(steal.res.status).toBe(409);
    expect(steal.json.error.reason).toBe("tx_already_claimed");
  });

  const topupRowOf = (id: string) => db.prepare("SELECT status, tx_hash, paid_micro, credited_micro, note, expect_micro, expires_at FROM credit_topups WHERE id = ?").bind(id).first<any>();

  it("transfer: a wrong amount is refused and writes nothing; the exact amount paid late goes to review, and the founder credits it by hand", async () => {
    const { apiKey, keyId } = await seedKey();
    const e = makeEnv(TOPUPS);
    const t0 = Date.now();
    const t = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 1000 }, { env: e, headers: bearer(apiKey), now: t0 });
    const wrong = hex(32);
    chain.set(wrong, { amount: 10_000_000, to: HOUSE, from: hex(20) });
    const c = await call("POST", `/api/topups/${t.json.topup_id}/claim`, { tx_hash: wrong }, { env: e, headers: bearer(apiKey) });
    expect(c.res.status).toBe(409);
    expect(c.json.error).toMatchObject({ code: "transfer_not_found", reason: "amount_mismatch" });
    expect(await topupRowOf(t.json.topup_id)).toMatchObject({ status: "open", tx_hash: null, paid_micro: 0 });
    expect(await amount(buyerBalanceId(keyId))).toBe(0);

    // The exact amount, sent an hour after the top-up closed: the tail still says whose it is.
    const exact = Number(t.json.send.amount_base_units);
    const late = hex(32);
    chain.set(late, { amount: exact, to: HOUSE, from: hex(20) });
    chain.set("__time", (t0 + 25 * 60 * 60_000) as never);
    try {
      // Any new top-up marks the old one expired.
      await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 1500 }, { env: e, headers: bearer(apiKey), now: t0 + 25 * 60 * 60_000 });
      expect((await topupRowOf(t.json.topup_id)).status).toBe("expired");
      const r = await call("POST", `/api/topups/${t.json.topup_id}/claim`, { tx_hash: late }, { env: e, headers: bearer(apiKey), now: t0 + 26 * 60 * 60_000 });
      expect(r.res.status, r.text).toBe(202);
      expect(r.json).toMatchObject({ status: "review", review: "late", tx_hash: late });
    } finally {
      chain.delete("__time");
    }
    expect(await amount(buyerBalanceId(keyId))).toBe(0);

    const denied = await call("POST", `/api/admin/topups/${t.json.topup_id}/resolve`, { action: "credit", amount_micro: exact }, { env: e, headers: bearer("wrong") });
    expect(denied.res.status).toBe(401);
    const ok = await call("POST", `/api/admin/topups/${t.json.topup_id}/resolve`, { action: "credit", amount_micro: exact }, { env: e, headers: bearer(ADMIN) });
    expect(ok.res.status, ok.text).toBe(200);
    expect(ok.json).toMatchObject({ status: "paid", credited_micro: exact });
    expect(await amount(buyerBalanceId(keyId))).toBe(exact);
  });

  it("transfer: a stranger cannot take another buyer's transfer onto their own top-up, open or expired; the buyer still claims it", async () => {
    const e = makeEnv(TOPUPS);
    const t0 = Date.now();
    const attacker = await seedKey();
    const victim = await seedKey();
    // The attacker keeps one top-up open and lets another expire; amounts differ from the victim's, so neither matches.
    const stale = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 1000 }, { env: e, headers: bearer(attacker.apiKey), now: t0 });
    const later = t0 + 25 * 60 * 60_000;
    const v = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 2000 }, { env: e, headers: bearer(victim.apiKey), now: later });
    const open = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 3000 }, { env: e, headers: bearer(attacker.apiKey), now: later });
    expect((await topupRowOf(stale.json.topup_id)).status).toBe("expired");

    const exact = Number(v.json.send.amount_base_units);
    const tx = hex(32);
    chain.set(tx, { amount: exact, to: HOUSE, from: hex(20) });
    chain.set("__time", (later + 60_000) as never);
    try {
      for (const id of [stale.json.topup_id, open.json.topup_id]) {
        const steal = await call("POST", `/api/topups/${id}/claim`, { tx_hash: tx }, { env: e, headers: bearer(attacker.apiKey), now: later + 120_000 });
        expect(steal.res.status, steal.text).toBe(409);
        expect(steal.json.error).toMatchObject({ code: "transfer_not_found", reason: "amount_mismatch" });
        expect(await topupRowOf(id)).toMatchObject({ tx_hash: null, paid_micro: 0, credited_micro: 0 });
      }
      const mine = await call("POST", `/api/topups/${v.json.topup_id}/claim`, { tx_hash: tx }, { env: e, headers: bearer(victim.apiKey), now: later + 180_000 });
      expect(mine.res.status, mine.text).toBe(200);
      expect(mine.json).toMatchObject({ status: "paid", credited_micro: exact, tx_hash: tx });
      const again = await call("POST", `/api/topups/${v.json.topup_id}/claim`, { tx_hash: tx }, { env: e, headers: bearer(victim.apiKey), now: later + 240_000 });
      expect(again.res.status).toBe(200);
    } finally {
      chain.delete("__time");
    }
    expect(await amount(buyerBalanceId(victim.keyId))).toBe(exact);
    expect(await amount(buyerBalanceId(attacker.keyId))).toBe(0);
  });

  it("transfer: an expired top-up whose amount was handed out again cannot claim the new buyer's transfer, nor one long past its grace", async () => {
    const e = makeEnv(TOPUPS);
    const t0 = Date.now();
    const attacker = await seedKey();
    const victim = await seedKey();
    const stale = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 1000 }, { env: e, headers: bearer(attacker.apiKey), now: t0 });
    const lone = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 4000 }, { env: e, headers: bearer(attacker.apiKey), now: t0 });
    const later = t0 + 25 * 60 * 60_000;
    const v = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 1000 }, { env: e, headers: bearer(victim.apiKey), now: later });
    // The same tail handed out again: allowed, since only open top-ups must differ.
    const same = (await topupRowOf(stale.json.topup_id)).expect_micro;
    await db.prepare("UPDATE credit_topups SET expect_micro = ? WHERE id = ?").bind(same, v.json.topup_id).run();

    const tx = hex(32);
    chain.set(tx, { amount: same, to: HOUSE, from: hex(20) });
    chain.set("__time", (later + 60_000) as never);
    try {
      const steal = await call("POST", `/api/topups/${stale.json.topup_id}/claim`, { tx_hash: tx }, { env: e, headers: bearer(attacker.apiKey), now: later + 120_000 });
      expect(steal.res.status, steal.text).toBe(409);
      expect(steal.json.error).toMatchObject({ code: "transfer_not_found", reason: "too_late" });
      expect(await topupRowOf(stale.json.topup_id)).toMatchObject({ status: "expired", tx_hash: null, paid_micro: 0 });
      const mine = await call("POST", `/api/topups/${v.json.topup_id}/claim`, { tx_hash: tx }, { env: e, headers: bearer(victim.apiKey), now: later + 180_000 });
      expect(mine.res.status, mine.text).toBe(200);
      expect(mine.json).toMatchObject({ status: "paid", credited_micro: same });

      // Past the grace, even with nobody newer on that amount, an expired top-up claims nothing.
      const loneRow = await topupRowOf(lone.json.topup_id);
      expect(loneRow.status).toBe("expired");
      const old = hex(32);
      chain.set(old, { amount: loneRow.expect_micro, to: HOUSE, from: hex(20) });
      chain.set("__time", (loneRow.expires_at + 25 * 60 * 60_000) as never);
      const tooLate = await call("POST", `/api/topups/${lone.json.topup_id}/claim`, { tx_hash: old }, { env: e, headers: bearer(attacker.apiKey), now: loneRow.expires_at + 26 * 60 * 60_000 });
      expect(tooLate.res.status, tooLate.text).toBe(409);
      expect(tooLate.json.error).toMatchObject({ code: "transfer_not_found", reason: "too_late" });
    } finally {
      chain.delete("__time");
    }
    expect(await amount(buyerBalanceId(attacker.keyId))).toBe(0);
  });

  it("transfer: an unknown hash (wrong network or not sent yet) is transfer_not_found and changes nothing", async () => {
    const { apiKey } = await seedKey();
    const e = makeEnv(TOPUPS);
    const t = await call("POST", "/api/topups", { method: "usdc_transfer", amount_cents: 1000 }, { env: e, headers: bearer(apiKey) });
    const c = await call("POST", `/api/topups/${t.json.topup_id}/claim`, { tx_hash: hex(32) }, { env: e, headers: bearer(apiKey) });
    expect(c.res.status).toBe(409);
    expect(c.json.error).toMatchObject({ code: "transfer_not_found", reason: "not_found", charged_micro: 0 });
  });
});

// ---------------------------------------------------------------------------------------------------------------
// C. PayPal
// ---------------------------------------------------------------------------------------------------------------

describe("PayPal top-ups", () => {
  const PP = { ...TOPUPS, PAYPAL_CLIENT_ID: "fake-client", PAYPAL_CLIENT_SECRET: "fake-secret", PAYPAL_WEBHOOK_ID: "WH-FAKE" };
  const hook = (event: unknown, sig = "good-sig") =>
    call("POST", "/api/webhooks/paypal", event, {
      env: makeEnv(PP),
      headers: { "paypal-transmission-id": "t1", "paypal-transmission-sig": sig, "paypal-cert-url": "https://api.sandbox.paypal.com/cert", "paypal-auth-algo": "SHA256withRSA", "paypal-transmission-time": new Date().toISOString() }
    });

  it("create returns PayPal's approve link; capture credits the key once", async () => {
    const { apiKey, keyId } = await seedKey();
    const e = makeEnv(PP);
    const t = await call("POST", "/api/topups", { method: "paypal", amount_cents: 1500 }, { env: e, headers: bearer(apiKey) });
    expect(t.res.status, t.text).toBe(201);
    expect(t.json.approve_url).toMatch(/^https:\/\/www\.sandbox\.paypal\.com\//);
    const unit = (fakeFetch as unknown as { orders: Map<string, any> }).orders.get(paypalState.lastOrder);
    expect(unit.custom_id).toBe(t.json.topup_id);
    const c = await call("POST", `/api/topups/${t.json.topup_id}/capture`, undefined, { env: e, headers: bearer(apiKey) });
    expect(c.res.status, c.text).toBe(200);
    expect(c.json).toMatchObject({ status: "paid", credited_micro: 15_000_000 });
    const again = await call("POST", `/api/topups/${t.json.topup_id}/capture`, undefined, { env: e, headers: bearer(apiKey) });
    expect(again.json.status).toBe("paid");
    expect(await amount(buyerBalanceId(keyId))).toBe(15_000_000);
  });

  it("an unverified webhook changes nothing; a refund takes back unspent credit once, a dispute freezes the key", async () => {
    const { apiKey, keyId } = await seedKey();
    const e = makeEnv(PP);
    const t = await call("POST", "/api/topups", { method: "paypal", amount_cents: 1000 }, { env: e, headers: bearer(apiKey) });
    await call("POST", `/api/topups/${t.json.topup_id}/capture`, undefined, { env: e, headers: bearer(apiKey) });
    const cap = (await db.prepare("SELECT capture_ref FROM credit_topups WHERE id = ?").bind(t.json.topup_id).first<{ capture_ref: string }>())!.capture_ref;
    const refund = { id: uid("WH"), event_type: "PAYMENT.CAPTURE.REFUNDED", resource: { id: "REF12345678", amount: { currency_code: "USD", value: "4.00" }, links: [{ rel: "up", href: `https://api.sandbox.paypal.com/v2/payments/captures/${cap}` }] } };

    const forged = await hook(refund, "bad-sig");
    expect(forged.res.status).toBe(401);
    expect(await amount(buyerBalanceId(keyId))).toBe(10_000_000);

    expect((await hook(refund)).res.status).toBe(200);
    expect((await hook(refund)).res.status).toBe(200);
    expect(await amount(buyerBalanceId(keyId))).toBe(6_000_000);

    const dispute = { id: uid("WH"), event_type: "CUSTOMER.DISPUTE.CREATED", resource: { disputed_transactions: [{ seller_transaction_id: cap }] } };
    expect((await hook(dispute)).res.status).toBe(200);
    const bal = await call("GET", "/api/balance", undefined, { env: e, headers: bearer(apiKey) });
    expect(bal.res.status).toBe(403);
    expect(bal.json.error.code).toBe("key_frozen");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// C2. Stripe: card top-ups on Stripe's hosted Checkout page
// ---------------------------------------------------------------------------------------------------------------

describe("Stripe card top-ups", () => {
  const SK = { TOPUPS_ENABLED: "true", TOPUP_METHODS: "stripe", TOPUP_TESTNET_OK: "true", STRIPE_SECRET_KEY: FAKE_STRIPE_KEY, STRIPE_WEBHOOK_SECRET: FAKE_WHSEC };
  const evt = (type: string, object: unknown, over: Record<string, unknown> = {}) => ({ id: uid("evt"), object: "event", type, livemode: false, data: { object }, ...over });
  /** A webhook as Stripe signs it: the header covers the exact bytes sent. */
  const hook = async (event: unknown, o: { secret?: string; ageS?: number; header?: string | null } = {}) => {
    const raw = JSON.stringify(event);
    const header = o.header === undefined ? await signPayload(raw, o.secret ?? FAKE_WHSEC, Math.floor(Date.now() / 1000) - (o.ageS ?? 0)) : o.header;
    return call("POST", "/api/webhooks/stripe", raw, { env: makeEnv(SK), headers: { "Content-Type": "application/json", ...(header === null ? {} : { "Stripe-Signature": header }) } });
  };
  const topupRow = (id: string) => db.prepare("SELECT status, provider_ref, capture_ref, credited_micro, refunded_micro, note FROM credit_topups WHERE id = ?").bind(id).first<{ status: string; provider_ref: string; capture_ref: string | null; credited_micro: number; refunded_micro: number; note: string | null }>();
  const postings = async (id: string) => (await db.prepare("SELECT COUNT(*) AS n FROM postings WHERE id = ?").bind(id).first<{ n: number }>())!.n;
  const frozen = async (apiKey: string) => (await call("GET", "/api/balance", undefined, { env: makeEnv(SK), headers: bearer(apiKey) })).res.status === 403;

  /** A top-up that Stripe has taken the money for, and the session and payment ids Stripe gave it. */
  async function paidTopup(cents = 1000) {
    const k = await seedKey();
    const t = await call("POST", "/api/topups", { method: "stripe", amount_cents: cents }, { env: makeEnv(SK), headers: bearer(k.apiKey) });
    expect(t.res.status, t.text).toBe(201);
    const id: string = t.json.topup_id;
    const session = stripePay((await topupRow(id))!.provider_ref);
    return { ...k, id, session, pi: session.payment_intent as string };
  }
  async function credited(cents = 1000) {
    const p = await paidTopup(cents);
    expect((await hook(evt("checkout.session.completed", p.session))).res.status).toBe(200);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(cents * 10_000);
    return p;
  }

  it("migration 0012: a top-up row can say stripe, and still nothing unknown", async () => {
    const { keyId } = await seedKey();
    const row = (method: string) => db.prepare("INSERT INTO credit_topups (id, api_key_id, method, amount_micro, status, created_at, expires_at) VALUES (?, ?, ?, 10000000, 'open', 0, 1)").bind(uid("top"), keyId, method);
    await row("stripe").run();
    await expect(row("magic").run()).rejects.toThrow(/CHECK/);
    expect((await db.prepare("SELECT kind FROM balances WHERE id = 'ext:stripe'").first<{ kind: string }>())?.kind).toBe("external");
    const idx = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'credit_topups' AND name IN ('credit_topups_key', 'credit_topups_open_amount')").all();
    expect(idx.results.length).toBe(2);
  });

  it("is off without its key or its webhook secret, a test key buys nothing in production, and a card buys only a pack", async () => {
    const { apiKey } = await seedKey();
    const post = (over: Record<string, unknown>, cents = 1000) => call("POST", "/api/topups", { method: "stripe", amount_cents: cents }, { env: makeEnv({ ...SK, ...over }), headers: bearer(apiKey) });
    expect((await post({ STRIPE_SECRET_KEY: "" })).json.error).toMatchObject({ code: "payments_off", reason: "stripe_not_configured" });
    expect((await post({ STRIPE_SECRET_KEY: "not-a-key" })).json.error.reason).toBe("stripe_bad_key");
    expect((await post({ STRIPE_WEBHOOK_SECRET: "" })).json.error.reason).toBe("stripe_no_webhook_secret");
    expect((await post({ TOPUP_TESTNET_OK: "false" })).json.error.reason).toBe("stripe_test_key");
    expect((await post({ TOPUP_METHODS: "usdc_signed,usdc_transfer" })).json.error.reason).toBe("method_off");
    const before = stripeState.creates;
    const odd = await post({}, 1500);
    expect(odd.json.error).toMatchObject({ code: "invalid_input", field: "amount_cents", packs_cents: [1000, 2000, 5000] });
    expect(stripeState.creates).toBe(before);

    const site = await call("GET", "/api/site", undefined, { env: makeEnv(SK) });
    expect(site.json.top_ups).toMatchObject({ state: "test mode", methods: ["stripe"], network: null, card_packs_cents: [1000, 2000, 5000] });
    const live = await call("GET", "/api/site", undefined, { env: makeEnv({ ...SK, TOPUP_TESTNET_OK: "false", STRIPE_SECRET_KEY: FAKE_STRIPE_KEY.replace("test", "live") }) });
    expect(live.json.top_ups).toMatchObject({ state: "live", methods: ["stripe"] });
    const hookOff = await call("POST", "/api/webhooks/stripe", "{}", { env: makeEnv({ ...SK, STRIPE_SECRET_KEY: "" }) });
    expect(hookOff.json.error.code).toBe("payments_off");
  });

  it("create opens one cards-only session on Stripe's page for the pack; no card data and no Stripe key come back", async () => {
    const { apiKey, keyId } = await seedKey();
    const e = makeEnv(SK);
    const t = await call("POST", "/api/topups", { method: "stripe", amount_cents: 2000 }, { env: e, headers: bearer(apiKey) });
    expect(t.res.status, t.text).toBe(201);
    expect(t.json).toMatchObject({ method: "stripe", status: "open", amount_micro: 20_000_000 });
    expect(t.json.checkout_url).toMatch(/^https:\/\/checkout\.stripe\.com\//);
    expect(t.text).not.toContain(FAKE_STRIPE_KEY);

    const f = stripeState.lastForm!;
    expect(Object.fromEntries(f)).toMatchObject({
      mode: "payment",
      "allowed_payment_method_types[0]": "card",
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": "2000",
      "line_items[0][price_data][product_data][name]": "Sell Your Soul credit: 400 answers",
      client_reference_id: t.json.topup_id,
      "metadata[topup_id]": t.json.topup_id,
      "payment_intent_data[metadata][topup_id]": t.json.topup_id,
      success_url: `https://example.test/topup?topup=${t.json.topup_id}&card=return`,
      cancel_url: `https://example.test/topup?topup=${t.json.topup_id}&card=cancel`
    });
    // Stripe wants at least 30 minutes before a session expires; ours lasts as long as the top-up.
    expect(Number(f.get("expires_at")) - Math.floor(Date.now() / 1000)).toBeGreaterThan(31 * 60);
    expect(stripeState.lastHeaders!.get("Idempotency-Key")).toBe(`create-${t.json.topup_id}`);
    expect(stripeState.lastHeaders!.get("Stripe-Version")).toBe("2026-10-28.endive");
    expect(stripeState.lastHeaders!.get("Authorization")).toBe(`Basic ${btoa(`${FAKE_STRIPE_KEY}:`)}`);
    expect((await topupRow(t.json.topup_id))!.provider_ref).toMatch(/^cs_test_/);

    // Nothing is paid yet: coming back to the site credits nothing, and neither does another key.
    const early = await call("POST", `/api/topups/${t.json.topup_id}/confirm`, undefined, { env: e, headers: bearer(apiKey) });
    expect(early.res.status).toBe(502);
    expect(early.json.error.code).toBe("topup_failed");
    const other = await seedKey();
    expect((await call("POST", `/api/topups/${t.json.topup_id}/confirm`, undefined, { env: e, headers: bearer(other.apiKey) })).res.status).toBe(404);
    expect(await amount(buyerBalanceId(keyId))).toBe(0);
  });

  it("only a webhook Stripe signed is believed: no header, a wrong secret, a changed body and an old signature all change nothing", async () => {
    const p = await paidTopup();
    const event = evt("checkout.session.completed", p.session);
    expect((await hook(event, { header: null })).res.status).toBe(401);
    expect((await hook(event, { secret: "whsec_someone_elses_secret_0000" })).res.status).toBe(401);
    expect((await hook(event, { ageS: 600 })).res.status).toBe(401);
    // A real signature for another body does not cover this one.
    const otherSig = await signPayload(JSON.stringify(evt("checkout.session.completed", { ...p.session, amount_total: 1 })), FAKE_WHSEC, Math.floor(Date.now() / 1000));
    expect((await hook(event, { header: otherSig })).res.status).toBe(401);
    // The unsigned v0 entry Stripe adds in a sandbox is never a signature.
    const good = await signPayload(JSON.stringify(event), FAKE_WHSEC, Math.floor(Date.now() / 1000));
    expect((await hook(event, { header: good.replace("v1=", "v0=") })).res.status).toBe(401);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(0);
    expect((await topupRow(p.id))!.status).toBe("open");
    expect(logged.join("\n")).toContain("stripe.webhook_unverified");
  });

  it("the signed webhook credits the key exactly once: a replay, a second event for the same session and the buyer's return add nothing", async () => {
    const p = await paidTopup(2000);
    const ext = await amount("ext:stripe");
    const event = evt("checkout.session.completed", p.session);
    expect((await hook(event)).res.status).toBe(200);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(20_000_000);
    expect(await topupRow(p.id)).toMatchObject({ status: "paid", credited_micro: 20_000_000, capture_ref: p.pi });
    const candle = await db.prepare("SELECT candle_ref_micro AS c FROM api_keys WHERE id = ?").bind(p.keyId).first<{ c: number }>();
    expect(candle?.c).toBe(20_000_000);

    expect((await hook(event)).res.status).toBe(200);                                             // the same event again
    expect((await hook(evt("checkout.session.completed", p.session))).res.status).toBe(200);        // a new event id, same session
    expect((await hook(evt("checkout.session.async_payment_succeeded", p.session))).res.status).toBe(200);
    const back = await call("POST", `/api/topups/${p.id}/confirm`, undefined, { env: makeEnv(SK), headers: bearer(p.apiKey) });
    expect(back.res.status, back.text).toBe(200);
    expect(back.json).toMatchObject({ status: "paid", credited_micro: 20_000_000 });

    expect(await amount(buyerBalanceId(p.keyId))).toBe(20_000_000);
    expect(await amount("ext:stripe")).toBe(ext - 20_000_000);
    expect(await postings(`topup:${p.id}`)).toBe(1);
  });

  it("the buyer's return credits when the webhook is late, and the late webhook adds nothing", async () => {
    const p = await paidTopup(5000);
    const back = await call("POST", `/api/topups/${p.id}/confirm`, undefined, { env: makeEnv(SK), headers: bearer(p.apiKey) });
    expect(back.res.status, back.text).toBe(200);
    expect(back.json).toMatchObject({ status: "paid", credited_micro: 50_000_000 });
    expect((await hook(evt("checkout.session.completed", p.session))).res.status).toBe(200);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(50_000_000);
    expect(await postings(`topup:${p.id}`)).toBe(1);
  });

  it("never credits from the webhook's own numbers: another amount goes to review, another session, an unpaid one and a live event are ignored", async () => {
    const wrong = await paidTopup();
    expect((await hook(evt("checkout.session.completed", { ...wrong.session, amount_total: 100 }))).res.status).toBe(200);
    expect(await topupRow(wrong.id)).toMatchObject({ status: "review", note: "underpaid", credited_micro: 0 });
    expect(await amount(buyerBalanceId(wrong.keyId))).toBe(0);

    // A session that is not the one this top-up opened, even though it names the top-up.
    const a = await paidTopup();
    expect((await hook(evt("checkout.session.completed", { ...a.session, id: "cs_test_someoneelses000000" }))).res.status).toBe(200);
    expect((await hook(evt("checkout.session.completed", { ...a.session, payment_status: "unpaid" }))).res.status).toBe(200);
    expect((await hook(evt("checkout.session.completed", { ...a.session, livemode: true }, { livemode: true }))).res.status).toBe(200);
    expect((await hook(evt("some.other.event", { id: "x" }))).res.status).toBe(200);
    expect(await amount(buyerBalanceId(a.keyId))).toBe(0);
    expect((await topupRow(a.id))!.status).toBe("open");

    // An unpaid session that Stripe expired closes the top-up.
    expect((await hook(evt("checkout.session.expired", { ...a.session, status: "expired", payment_status: "unpaid" }))).res.status).toBe(200);
    expect((await topupRow(a.id))!.status).toBe("expired");
  });

  it("a refund takes back unspent credit once, however Stripe tells us; a refund of spent credit freezes the key", async () => {
    const p = await credited(1000);
    const ext = await amount("ext:stripe");
    const refund = (id: string, cents: number, status = "succeeded") => ({ id, object: "refund", amount: cents, currency: "usd", payment_intent: p.pi, status });

    // Not final yet, or for a payment we don't know: nothing moves.
    expect((await hook(evt("refund.created", refund("re_pending0000001", 400, "pending")))).res.status).toBe(200);
    expect((await hook(evt("refund.created", { ...refund("re_stranger000001", 400), payment_intent: "pi_notours00000001" }))).res.status).toBe(200);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(10_000_000);

    const first = evt("refund.created", refund("re_first000000001", 400));
    expect((await hook(first)).res.status).toBe(200);
    expect((await hook(first)).res.status).toBe(200);                                                        // the same event again
    expect((await hook(evt("refund.updated", refund("re_first000000001", 400)))).res.status).toBe(200);      // the same refund, another event
    expect(await amount(buyerBalanceId(p.keyId))).toBe(6_000_000);
    expect(await amount("ext:stripe")).toBe(ext + 4_000_000);
    expect(await topupRow(p.id)).toMatchObject({ status: "paid", refunded_micro: 4_000_000 });
    expect(await frozen(p.apiKey)).toBe(false);

    // The buyer spends 5 of the 6 dollars left, then the rest of the payment is refunded: 1 dollar comes back, 5 are short.
    const spent = await commit(db as never, postStatements({ db: db as never, id: uid("adjust"), kind: "adjust", entries: [{ balanceId: buyerBalanceId(p.keyId), amount: -5_000_000 }, { balanceId: "ext:adjust", amount: 5_000_000 }], now: Date.now() }));
    expect(spent.ok).toBe(true);
    expect((await hook(evt("refund.created", refund("re_second00000001", 600)))).res.status).toBe(200);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(0);
    expect(await topupRow(p.id)).toMatchObject({ status: "refunded", refunded_micro: 10_000_000 });
    const key = await db.prepare("SELECT frozen_reason AS r FROM api_keys WHERE id = ?").bind(p.keyId).first<{ r: string | null }>();
    expect(key?.r).toBe("refund");
    expect(await frozen(p.apiKey)).toBe(true);
  });

  it("a refund of credit that is all spent is still counted once when Stripe sends it twice", async () => {
    const p = await credited(1000);
    const spent = await commit(db as never, postStatements({ db: db as never, id: uid("adjust"), kind: "adjust", entries: [{ balanceId: buyerBalanceId(p.keyId), amount: -10_000_000 }, { balanceId: "ext:adjust", amount: 10_000_000 }], now: Date.now() }));
    expect(spent.ok).toBe(true);
    const refund = { id: "re_allspent000001", object: "refund", amount: 400, currency: "usd", payment_intent: p.pi, status: "succeeded" };
    expect((await hook(evt("refund.created", refund))).res.status).toBe(200);
    expect((await hook(evt("refund.updated", refund))).res.status).toBe(200);
    expect(await topupRow(p.id)).toMatchObject({ status: "paid", refunded_micro: 4_000_000 });
    expect(await amount(buyerBalanceId(p.keyId))).toBe(0);
    expect(await frozen(p.apiKey)).toBe(true);
  });

  it("a dispute freezes the key when it opens; won, the key works again with its credit; lost, the credit is taken back once", async () => {
    const p = await credited(1000);
    const dispute = (id: string, status: string) => ({ id, object: "dispute", amount: 1000, currency: "usd", payment_intent: p.pi, status });

    expect((await hook(evt("charge.dispute.created", dispute("dp_one0000000001", "needs_response")))).res.status).toBe(200);
    expect((await topupRow(p.id))!.status).toBe("disputed");
    expect(await frozen(p.apiKey)).toBe(true);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(10_000_000);          // frozen, not taken

    expect((await hook(evt("charge.dispute.closed", dispute("dp_one0000000001", "won")))).res.status).toBe(200);
    expect((await topupRow(p.id))!.status).toBe("paid");
    expect(await frozen(p.apiKey)).toBe(false);
    expect(await amount(buyerBalanceId(p.keyId))).toBe(10_000_000);

    // A late copy of the "opened" event for a dispute that already closed does not freeze the key again.
    expect((await hook(evt("charge.dispute.created", dispute("dp_one0000000001", "needs_response")))).res.status).toBe(200);
    expect(await frozen(p.apiKey)).toBe(false);

    expect((await hook(evt("charge.dispute.created", dispute("dp_two0000000001", "needs_response")))).res.status).toBe(200);
    expect((await hook(evt("charge.dispute.closed", dispute("dp_two0000000001", "lost")))).res.status).toBe(200);
    expect((await hook(evt("charge.dispute.closed", dispute("dp_two0000000001", "lost")))).res.status).toBe(200);   // a new event id, the same dispute
    expect(await amount(buyerBalanceId(p.keyId))).toBe(0);
    expect(await topupRow(p.id)).toMatchObject({ status: "refunded", refunded_micro: 10_000_000 });
    expect(await frozen(p.apiKey)).toBe(true);
    expect(await postings(`refund:${p.id}:dp_two0000000001`)).toBe(1);
  });

  it("a freeze made for another reason is not lifted by a won dispute", async () => {
    const p = await credited(1000);
    await db.prepare("UPDATE api_keys SET frozen_at = 1, frozen_reason = 'fraud' WHERE id = ?").bind(p.keyId).run();
    const d = { id: "dp_three00000001", object: "dispute", amount: 1000, currency: "usd", payment_intent: p.pi, status: "needs_response" };
    expect((await hook(evt("charge.dispute.created", d))).res.status).toBe(200);
    expect((await hook(evt("charge.dispute.closed", { ...d, status: "won" }))).res.status).toBe(200);
    expect(await frozen(p.apiKey)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// D. Seller earnings and payouts
// ---------------------------------------------------------------------------------------------------------------

describe("seller earnings and payouts", () => {
  it("earnings show the 30-day hold; a payout needs an address past its wait, a tax form and a matching onchain transfer", async () => {
    const { soulId, soulKey } = await liveSoul();
    const f = new FakeFacilitator();
    await db.prepare("UPDATE souls SET price_micro = 200000 WHERE id = ?").bind(soulId).run();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION }, { facilitator: f }));
    for (let i = 0; i < 8; i++) {
      const r = await call("POST", "/api/x402/ask", { soul_id: soulId, ...QUESTION, question: `${QUESTION.question} ${i}` }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req)) } });
      expect(r.json.status, r.text).toBe("answered");
    }
    const e = makeEnv({ PAYOUTS_ENABLED: "true", PAYOUT_MIN_MICRO: "1000000", BASE_RPC_URL: RPC });
    const now = await call("GET", "/api/soul/earnings", undefined, { env: e, headers: bearer(soulKey) });
    expect(now.res.status, now.text).toBe(200);
    expect(now.json).toMatchObject({ balance_micro: 1_120_000, held_micro: 1_120_000, availableMicro: 0 });
    expect(now.json.blockers).toEqual(expect.arrayContaining(["nothing_available", "no_payout_address", "no_tax_form"]));

    const set = await call("PUT", "/api/soul/payout-method", { address: SELLER_WALLET }, { env: e, headers: bearer(soulKey) });
    expect(set.res.status, set.text).toBe(200);
    expect(set.json.active_from).toBeGreaterThan(Date.now() + 6 * DAY);
    const house = await call("PUT", "/api/soul/payout-method", { address: HOUSE }, { env: e, headers: bearer(soulKey) });
    expect(house.res.status).toBe(400);
    expect((await call("PUT", `/api/admin/tax/${soulId}`, { form: "w8ben", status: "received" }, { env: e, headers: bearer(ADMIN) })).res.status).toBe(200);

    const later = Date.now() + 31 * DAY;
    const report = await call("GET", "/api/admin/payouts/report", undefined, { env: e, headers: bearer(ADMIN), now: later });
    const mine = report.json.souls.find((s: { soul_id: string }) => s.soul_id === soulId);
    expect(mine).toMatchObject({ availableMicro: 1_120_000, payableMicro: 1_120_000, blockers: [], payout_address: SELLER_WALLET, tax_form: "w8ben" });
    const csv = await call("GET", "/api/admin/payouts/report?format=csv", undefined, { env: e, headers: bearer(ADMIN), now: later });
    expect(csv.res.headers.get("content-type")).toMatch(/text\/csv/);
    expect(csv.text).toContain(soulId);
    expect((await call("GET", "/api/admin/payouts/report", undefined, { env: e })).res.status).toBe(401);

    const tx = hex(32);
    chain.set(tx, { amount: 1_120_000, to: SELLER_WALLET, from: HOUSE });
    const bad = await call("POST", "/api/admin/payouts", { soul_id: soulId, amount_micro: 1_200_000, tx_hash: tx }, { env: e, headers: bearer(ADMIN), now: later });
    expect(bad.json.error.reason).toBe("more_than_available");
    const pay = await call("POST", "/api/admin/payouts", { soul_id: soulId, amount_micro: 1_120_000, tx_hash: tx }, { env: e, headers: bearer(ADMIN), now: later });
    expect(pay.res.status, pay.text).toBe(201);
    expect(await sellerOf(soulId)).toBe(0);
    const twice = await call("POST", "/api/admin/payouts", { soul_id: soulId, amount_micro: 1_120_000, tx_hash: tx }, { env: e, headers: bearer(ADMIN), now: later });
    expect(twice.res.status).not.toBe(201);
    const after = await call("GET", "/api/soul/earnings", undefined, { env: e, headers: bearer(soulKey), now: later });
    expect(after.json).toMatchObject({ balance_micro: 0, paid_out_micro: 1_120_000, lifetime_micro: 1_120_000 });
  });

  it("refuses a payout to an address still in its 7-day wait", async () => {
    const { soulId, soulKey } = await liveSoul();
    const e = makeEnv({ PAYOUTS_ENABLED: "true", BASE_RPC_URL: RPC });
    await call("PUT", "/api/soul/payout-method", { address: SELLER_WALLET }, { env: e, headers: bearer(soulKey) });
    const r = await call("POST", "/api/admin/payouts", { soul_id: soulId, amount_micro: 1, tx_hash: hex(32) }, { env: e, headers: bearer(ADMIN) });
    expect(r.json.error.reason).toBe("no_active_address");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// D2. Bank payouts through Stripe Connect (US sellers; the seller pays Stripe's fee; the founder approves the run)
// ---------------------------------------------------------------------------------------------------------------

describe("bank payouts through Stripe Connect", () => {
  // A small fee so a test soul's earnings (US$1.12) leave something to send: 25 cents plus 0.25%.
  const BANK = { PAYOUTS_ENABLED: "true", PAYOUT_MIN_MICRO: "1000000", PAYOUT_METHODS: "usdc_base,stripe_connect", STRIPE_SECRET_KEY: FAKE_STRIPE_KEY, TOPUP_TESTNET_OK: "true", PAYOUT_STRIPE_FEE_FIXED_MICRO: "250000", PAYOUT_STRIPE_FEE_BPS: "25" };
  const e = () => makeEnv(BANK);
  const later = () => Date.now() + 31 * DAY;
  const run = (body: unknown, o: { now?: number; env?: Env } = {}) => call("POST", "/api/admin/payouts/stripe-run", body, { env: o.env ?? e(), headers: bearer(ADMIN), now: o.now ?? later() });
  const methodRow = (soulId: string) => db.prepare("SELECT kind, address, active_from FROM payout_methods WHERE soul_id = ?").bind(soulId).first<{ kind: string; address: string | null; active_from: number }>();
  const accountOf = async (soulId: string) => (await db.prepare("SELECT account_id FROM stripe_accounts WHERE soul_id = ?").bind(soulId).first<{ account_id: string }>())!.account_id;
  const payoutsOf = async (soulId: string) => (await db.prepare("SELECT amount_micro, fee_micro, method, network, address, tx_hash, status, period FROM payouts WHERE soul_id = ?").bind(soulId).all()).results as any[];

  /** A live soul that has earned US$1.12 from eight paid answers. */
  async function earningSoul() {
    const s = await liveSoul();
    const f = new FakeFacilitator();
    await db.prepare("UPDATE souls SET price_micro = 200000 WHERE id = ?").bind(s.soulId).run();
    const req = reqOf(await call("POST", "/api/x402/ask", { soul_id: s.soulId, ...QUESTION }, { facilitator: f }));
    for (let i = 0; i < 8; i++) {
      const r = await call("POST", "/api/x402/ask", { soul_id: s.soulId, ...QUESTION, question: `${QUESTION.question} ${i}` }, { facilitator: f, headers: { "PAYMENT-SIGNATURE": encodeHeader(sign(req)) } });
      expect(r.json.status, r.text).toBe("answered");
    }
    expect(await sellerOf(s.soulId)).toBe(1_120_000);
    return s;
  }
  /** The seller chooses bank payouts and finishes Stripe's form: Stripe now says the account can be paid. */
  async function onboarded(s: { soulId: string; soulKey: string }) {
    const r = await call("POST", "/api/soul/payout-method/stripe", undefined, { env: e(), headers: bearer(s.soulKey) });
    expect(r.res.status, r.text).toBe(200);
    const account = await accountOf(s.soulId);
    connectFinish(account);
    return account;
  }

  it("migration 0013: a payout method can be a Stripe account with no address, and a soul gets one bank payout a month", async () => {
    const { soulId } = await liveSoul();
    const ins = (kind: string, address: string | null) => db.prepare("INSERT OR REPLACE INTO payout_methods (soul_id, kind, address, active_from, created_at) VALUES (?, ?, ?, 0, 0)").bind(soulId, kind, address);
    await ins("stripe_connect", null).run();
    await expect(ins("stripe_connect", SELLER_WALLET).run()).rejects.toThrow(/CHECK/);
    await expect(ins("usdc_base", null).run()).rejects.toThrow(/CHECK/);
    await expect(ins("paypal", null).run()).rejects.toThrow(/CHECK/);
    await ins("usdc_base", SELLER_WALLET).run();
    const pay = (id: string, method: string) => db.prepare("INSERT INTO payouts (id, soul_id, amount_micro, address, network, status, tx_hash, period, created_at, method, fee_micro) VALUES (?, ?, 1, 'x', 'stripe', 'sent', ?, '2026-11', 0, ?, 0)").bind(id, soulId, id, method);
    await pay(uid("pay"), "stripe_connect").run();
    await expect(pay(uid("pay"), "stripe_connect").run()).rejects.toThrow(/UNIQUE/);
    await pay(uid("pay"), "usdc_base").run();
    await db.prepare("DELETE FROM payouts WHERE soul_id = ?").bind(soulId).run();
  });

  it("is off unless the method is switched on, and a Stripe test key pays nobody in production", async () => {
    const { soulKey } = await liveSoul();
    const post = (over: Record<string, unknown>) => call("POST", "/api/soul/payout-method/stripe", undefined, { env: makeEnv({ ...BANK, ...over }), headers: bearer(soulKey) });
    const before = connectState.accountCreates;
    expect((await post({ PAYOUT_METHODS: "usdc_base" })).json.error).toMatchObject({ code: "payments_off", reason: "bank_payouts_method_off" });
    expect((await post({ STRIPE_SECRET_KEY: "" })).json.error.reason).toBe("bank_payouts_not_configured");
    expect((await post({ STRIPE_SECRET_KEY: "nope" })).json.error.reason).toBe("bank_payouts_bad_key");
    expect((await post({ TOPUP_TESTNET_OK: "false" })).json.error.reason).toBe("bank_payouts_test_key");
    expect(connectState.accountCreates).toBe(before);
    const off = await call("GET", "/api/soul/earnings", undefined, { env: makeEnv({ ...BANK, PAYOUT_METHODS: "usdc_base" }), headers: bearer(soulKey) });
    expect(off.json.bank_payouts).toMatchObject({ open: false, status: "none" });
    expect((await call("POST", "/api/soul/payout-method/stripe", undefined, { env: e(), headers: bearer("ssk_wrong") })).res.status).toBe(401);
    expect((await call("POST", "/api/admin/payouts/stripe-run", {}, { env: e() })).res.status).toBe(401);
    expect((await run({}, { env: makeEnv({ ...BANK, PAYOUTS_ENABLED: "false" }) })).json.error.code).toBe("payouts_not_live");
    expect((await run({}, { env: makeEnv({ ...BANK, PAYOUT_METHODS: "usdc_base" }) })).json.error.reason).toBe("bank_payouts_method_off");
  });

  it("the seller is sent to Stripe's own form; we keep an account id and 'ready or not', and no tax form is asked for", async () => {
    const s = await liveSoul();
    const creates = connectState.accountCreates;
    const r = await call("POST", "/api/soul/payout-method/stripe", undefined, { env: e(), headers: bearer(s.soulKey) });
    expect(r.res.status, r.text).toBe(200);
    expect(r.json).toMatchObject({ payout_method: "stripe_connect", changed: true, fee_fixed_micro: 250_000, fee_bps: 25 });
    expect(r.json.onboarding_url).toMatch(/^https:\/\/connect\.stripe\.com\//);
    expect(r.json.active_from).toBeGreaterThan(Date.now() + 6 * DAY);
    expect(r.text).not.toContain(FAKE_STRIPE_KEY);
    expect(connectState.accountCreates).toBe(creates + 1);
    expect(Object.fromEntries(connectState.lastAccountForm!)).toMatchObject({
      "controller[fees][payer]": "application",
      "controller[losses][payments]": "application",
      "controller[stripe_dashboard][type]": "express",
      country: "US",
      "capabilities[transfers][requested]": "true",
      "metadata[soul_id]": s.soulId
    });
    expect(Object.fromEntries(connectState.lastLinkForm!)).toMatchObject({ type: "account_onboarding", return_url: "https://example.test/key?stripe=return", refresh_url: "https://example.test/key?stripe=refresh" });
    expect(await methodRow(s.soulId)).toMatchObject({ kind: "stripe_connect", address: null });

    // Pressing the button again gives a fresh link for the same account, and does not restart the 7-day wait.
    const again = await call("POST", "/api/soul/payout-method/stripe", undefined, { env: e(), headers: bearer(s.soulKey) });
    expect(again.json).toMatchObject({ changed: false, active_from: r.json.active_from });
    expect(connectState.accountCreates).toBe(creates + 1);

    const pending = await call("GET", "/api/soul/earnings", undefined, { env: e(), headers: bearer(s.soulKey) });
    expect(pending.json).toMatchObject({ payout_method: "stripe_connect", payout_address: null, bank_payouts: { open: true, status: "pending", country: "US" } });
    expect(pending.json.blockers).toEqual(expect.arrayContaining(["stripe_not_ready", "address_waiting"]));
    expect(pending.json.blockers).not.toContain("no_tax_form");
    expect(pending.json.blockers).not.toContain("no_payout_address");
    expect(pending.json.schedule).toMatch(/bank account through Stripe/);
    expect(pending.text).not.toMatch(/acct_/);                       // the account id is not the seller's to see

    // The seller finishes on Stripe and comes back: the next look asks Stripe and says "ready".
    connectFinish(await accountOf(s.soulId));
    const ready = await call("GET", "/api/soul/earnings", undefined, { env: e(), headers: bearer(s.soulKey), now: Date.now() + 61_000 });
    expect(ready.json.bank_payouts.status).toBe("ready");
    expect(ready.json.blockers).not.toContain("stripe_not_ready");
  });

  it("the monthly run: a dry run moves nothing; the real run sends one transfer, takes the fee from the seller and books it once", async () => {
    const s = await earningSoul();
    const account = await onboarded(s);
    const t = later();
    const [ext, house, made] = [await amount("ext:payout"), await amount("house"), connectState.transferCreates];

    // 1.12 earned. Fee 0.25 + 0.25% of 1.12 = 0.2528. 0.8672 is left: 86 whole cents go out, 0.0072 stays with the seller.
    const dry = await run({ soul_id: s.soulId }, { now: t });
    expect(dry.res.status, dry.text).toBe(200);
    expect(dry.json).toMatchObject({ dry_run: true, would_send: { count: 1, transfer_micro: 860_000, fee_micro: 252_800 } });
    expect(dry.json.lines[0]).toMatchObject({ soul_id: s.soulId, status: "would_send", taken_micro: 1_112_800 });
    expect(connectState.transferCreates).toBe(made);
    expect(await sellerOf(s.soulId)).toBe(1_120_000);

    const real = await run({ dry_run: false, soul_id: s.soulId }, { now: t });
    expect(real.res.status, real.text).toBe(200);
    expect(real.json.sent).toMatchObject({ count: 1, transfer_micro: 860_000, fee_micro: 252_800 });
    const line = real.json.lines[0];
    expect(line).toMatchObject({ status: "sent", taken_micro: 1_112_800, transfer_micro: 860_000, fee_micro: 252_800 });
    expect(line.transfer_id).toMatch(/^tr_/);
    expect(connectState.transferCreates).toBe(made + 1);
    const sent = connectState.transfers.find((x) => x.id === line.transfer_id)!;
    expect(sent).toMatchObject({ amount: 86, currency: "usd", destination: account });
    expect(connectState.lastTransferHeaders!.get("Idempotency-Key")).toBe(`transfer-${sent.transfer_group}-0`);

    expect(await sellerOf(s.soulId)).toBe(7_200);
    expect(await amount("ext:payout")).toBe(ext + 860_000);
    expect(await amount("house")).toBe(house + 252_800);
    expect(await payoutsOf(s.soulId)).toEqual([expect.objectContaining({ amount_micro: 1_112_800, fee_micro: 252_800, method: "stripe_connect", network: "stripe", address: account, tx_hash: line.transfer_id, status: "sent" })]);

    // Again in the same month: nothing more leaves, at Stripe or in the ledger.
    const again = await run({ dry_run: false, soul_id: s.soulId }, { now: t });
    expect(again.json.sent.count).toBe(0);
    expect(connectState.transferCreates).toBe(made + 1);
    expect(await sellerOf(s.soulId)).toBe(7_200);

    const mine = await call("GET", "/api/soul/earnings", undefined, { env: e(), headers: bearer(s.soulKey), now: t });
    expect(mine.json).toMatchObject({ balance_micro: 7_200, paid_out_micro: 1_112_800, lifetime_micro: 1_120_000 });

    // More becomes payable in the same month: it waits for next month, because Stripe bills each paid account monthly.
    const more = await commit(db as never, postStatements({ db: db as never, id: uid("adjust"), kind: "adjust", entries: [{ balanceId: `seller:${s.soulId}`, amount: 2_000_000 }, { balanceId: "ext:adjust", amount: -2_000_000 }], now: Date.now() }));
    expect(more.ok).toBe(true);
    const sameMonth = await run({ dry_run: false, soul_id: s.soulId }, { now: t });
    expect(sameMonth.json.lines[0]).toMatchObject({ status: "already_paid_this_month", transfer_id: line.transfer_id });
    expect(connectState.transferCreates).toBe(made + 1);
    expect(await sellerOf(s.soulId)).toBe(2_007_200);
    await commit(db as never, postStatements({ db: db as never, id: uid("adjust"), kind: "adjust", entries: [{ balanceId: `seller:${s.soulId}`, amount: -2_000_000 }, { balanceId: "ext:adjust", amount: 2_000_000 }], now: Date.now() }));
    const report = await call("GET", "/api/admin/payouts/report", undefined, { env: e(), headers: bearer(ADMIN), now: t });
    const row = report.json.souls.find((x: { soul_id: string }) => x.soul_id === s.soulId);
    expect(row).toMatchObject({ payout_method: "stripe_connect", stripe_account: account, stripe_ready: true });
    expect(row.flags).not.toContain("ledger_mismatch_check");
  });

  it("nothing is sent before the hold and the 7-day wait pass, while Stripe is not ready, on a hold, or when the fee would leave nothing", async () => {
    const s = await earningSoul();
    const made = connectState.transferCreates;
    await call("POST", "/api/soul/payout-method/stripe", undefined, { env: e(), headers: bearer(s.soulKey) });
    const account = await accountOf(s.soulId);

    // Stripe has not finished with the seller: asked at run time, not ready, nothing sent.
    const notReady = await run({ dry_run: false, soul_id: s.soulId });
    expect(notReady.json.lines).toEqual([]);
    connectFinish(account);

    // Inside the 30-day hold nothing is available; inside the 7-day wait the method cannot be paid.
    expect((await run({ dry_run: false, soul_id: s.soulId }, { now: Date.now() + DAY })).json.lines).toEqual([]);

    // The founder's hold.
    await db.prepare("UPDATE souls SET payout_hold_at = 1 WHERE id = ?").bind(s.soulId).run();
    expect((await run({ dry_run: false, soul_id: s.soulId })).json.lines).toEqual([]);
    await db.prepare("UPDATE souls SET payout_hold_at = NULL WHERE id = ?").bind(s.soulId).run();

    // With the real default fee (US$2.25 + 0.25%) a US$1.12 payout would leave nothing: it is not sent.
    const dear = await run({ dry_run: false, soul_id: s.soulId }, { env: makeEnv({ ...BANK, PAYOUT_STRIPE_FEE_FIXED_MICRO: "", PAYOUT_STRIPE_FEE_BPS: "" }) });
    expect(dear.json.lines[0]).toMatchObject({ status: "fee_leaves_nothing", taken_micro: 0, transfer_micro: 0 });

    // Stripe switches the account off after we recorded "ready": the run asks again and sends nothing.
    connectState.accounts.get(account)!.payouts_enabled = false;
    const off = await run({ dry_run: false, soul_id: s.soulId });
    expect(off.json.lines[0].status).toBe("stripe_not_ready");

    expect(connectState.transferCreates).toBe(made);
    expect(await sellerOf(s.soulId)).toBe(1_120_000);
    expect(await payoutsOf(s.soulId)).toEqual([]);
  });

  it("when our Stripe balance is short nothing is booked, and a transfer that was made but not booked is found and booked, never sent twice", async () => {
    const s = await earningSoul();
    const account = await onboarded(s);
    const t = later();
    const made = connectState.transferCreates;

    connectState.failTransfer = "balance_insufficient";
    const short = await run({ dry_run: false, soul_id: s.soulId }, { now: t });
    connectState.failTransfer = null;
    expect(short.json).toMatchObject({ stopped: "balance_insufficient", sent: { count: 0 } });
    expect(short.json.lines[0]).toMatchObject({ status: "stripe_error", reason: "balance_insufficient" });
    expect(await sellerOf(s.soulId)).toBe(1_120_000);
    expect(await payoutsOf(s.soulId)).toEqual([]);

    // The balance is topped up and the run is tried again. Stripe replays a refusal for a key it has seen, so the
    // retry must go out under a new key, or the soul could not be paid for a day.
    const retry = await run({ dry_run: false, soul_id: s.soulId }, { now: t });
    expect(retry.json.lines[0]).toMatchObject({ status: "sent", transfer_micro: 860_000 });
    expect(connectState.transferCreates).toBe(made + 1);
    expect(connectState.lastTransferHeaders!.get("Idempotency-Key")).toMatch(/-1$/);
    expect(await sellerOf(s.soulId)).toBe(7_200);

    // Another soul: the transfer exists at Stripe (an earlier run died before booking it). The run books that one.
    const s2 = await earningSoul();
    const account2 = await onboarded(s2);
    const period = new Date(t).toISOString().slice(0, 7);
    connectState.transfers.push({ id: "tr_madebefore0000001", object: "transfer", amount: 86, currency: "usd", destination: account2, transfer_group: `payout_${s2.soulId}_${period}`, reversed: false, livemode: false });
    const booked = await run({ dry_run: false, soul_id: s2.soulId }, { now: t });
    expect(booked.json.lines[0]).toMatchObject({ status: "sent", transfer_id: "tr_madebefore0000001", transfer_micro: 860_000 });
    expect(connectState.transferCreates).toBe(made + 1);
    expect(await sellerOf(s2.soulId)).toBe(7_200);
    void account;
  });

  it("the run without a soul id pays every seller who is due, and a seller can switch back to USDC", async () => {
    const a = await earningSoul();
    const accountA = await onboarded(a);
    const t = later();
    const all = await run({ dry_run: false }, { now: t });
    expect(all.res.status, all.text).toBe(200);
    expect(all.json.lines.find((l: { soul_id: string }) => l.soul_id === a.soulId)).toMatchObject({ status: "sent" });
    expect((await payoutsOf(a.soulId))[0]).toMatchObject({ address: accountA });

    const back = await call("PUT", "/api/soul/payout-method", { address: SELLER_WALLET }, { env: e(), headers: bearer(a.soulKey) });
    expect(back.res.status, back.text).toBe(200);
    expect(back.json).toMatchObject({ changed: true });
    expect(await methodRow(a.soulId)).toMatchObject({ kind: "usdc_base", address: SELLER_WALLET });
    const mine = await call("GET", "/api/soul/earnings", undefined, { env: e(), headers: bearer(a.soulKey) });
    expect(mine.json).toMatchObject({ payout_method: "usdc_base", bank_payouts: { status: "none" } });
    expect(mine.json.blockers).toContain("no_tax_form");
  });
});

it("no reply or log line in this file carries a payer address in full", () => {
  for (const l of logged) expect(l).not.toMatch(/0x[0-9a-f]{40}/i);
});
