// Task 3.2 in workerd: the key door (src/mcp/door.ts), through the Worker's own fetch(), with local KV.
// A whole sign-in the way claude.ai or ChatGPT does it: register, open /authorize, let the agent in with an API key,
// swap the code for a token, call /mcp with the token. Plus P14 for tokens (a token that opens nothing runs no tool),
// the shut door (no KV: the old answers), and that a raw key is never stored.
// Keys, verifiers and client ids are made at runtime; nothing key-shaped is written here.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { generateKey } from "../../src/keys/codec.ts";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { apiKeyInsert } from "../../src/keys/store.ts";
import { buyerBalanceId, freeBalanceId } from "../../src/ledger/service.ts";
import { setSink } from "../../src/log/redact.ts";
import { ACCESS_TOKEN_TTL_S } from "../../src/mcp/door.ts";
import { createStubClient } from "./helpers/stub-client.ts";
import { checkJson, simpleSoul } from "../../src/souls/fixtures.ts";

const db = env.DB;
const kv = (env as unknown as { OAUTH_KV: KVNamespace }).OAUTH_KV;
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

const ORIGIN = "https://example.test";
const RESOURCE = `${ORIGIN}/mcp`;
const CALLBACK = "https://agent.example/callback";
const PAGE = '<!doctype html><html lang="en-GB"><head><title>Key door</title></head><body class="night"><main>the door</main></body></html>';
// Kotsu Lab's host has its own door: issuer, resource, metadata, registration, tokens and pages (src/mcp/door.ts).
const KOTSU = "https://mcp.kotsulab.org";
const KOTSU_PAGE = '<!doctype html><html lang="en-GB"><head><title>Kotsu Lab door</title></head><body><main>kotsu door</main></body></html>';
const KOTSU_HOME = '<!doctype html><html lang="en-GB"><head><title>Kotsu Lab</title></head><body><main>kotsu home</main></body></html>';
const html = (body: string) => new Response(body, { headers: { "Content-Type": "text/html; charset=utf-8" } });

function makeEnv(over: Record<string, unknown> = {}): Env {
  return {
    DB: db,
    SOULS: env.SOULS,
    OAUTH_KV: kv,
    KEY_PEPPER: env.KEY_PEPPER,
    IP_SALT: env.IP_SALT,
    MODEL_STUB: "1",
    ASSETS: {
      fetch: async (r: Request) => {
        const path = new URL(r.url).pathname;
        if (path === "/authorize") return html(PAGE);
        if (path === "/kotsu/authorize") return html(KOTSU_PAGE);
        if (path === "/kotsu/") return html(KOTSU_HOME);
        return new Response(`asset:${path}`);
      }
    },
    SITE_URL: ORIGIN,
    ANSWER_MODEL: "claude-opus-5-5",
    PICK_MODEL: "claude-haiku-5-5",
    CHECK_MODEL: "claude-opus-5-5",
    FALLBACK_MODEL: "claude-haiku-5-5",
    MONTHLY_SPEND_CAP_USD: "200",
    PRICE_MICRO: "50000",
    PAYOUTS_ENABLED: "false",
    MAP_MODE: "off",
    HOUSE_WALLET: "test-house",
    ...over
  } as unknown as Env;
}

let logged: string[] = [];
let restoreSink: () => void = () => {};
beforeEach(() => {
  logged = [];
  restoreSink = setSink((l) => logged.push(l));
});
afterEach(() => restoreSink());

interface Reply {
  res: Response;
  text: string;
  json: any;
}

async function call(method: string, path: string, o: { body?: BodyInit; headers?: Record<string, string>; env?: Env; origin?: string } = {}): Promise<Reply> {
  const worker = createWorker({ stub: createStubClient() });
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext;
  const res = await worker.fetch(new Request(`${o.origin ?? ORIGIN}${path}`, { method, headers: o.headers, body: o.body, redirect: "manual" }), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  await Promise.all(pending);
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* a page */
  }
  return { res, text, json };
}

const postJson = (path: string, body: unknown, headers: Record<string, string> = {}, e?: Env, origin?: string) =>
  call("POST", path, { body: JSON.stringify(body), headers: { "Content-Type": "application/json", ...headers }, env: e, origin });

/** An API key with a known value. The row stores only the hash. */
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

const b64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function pkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(new Uint8Array(digest)) };
}

async function register(name = "Test Agent", redirect = CALLBACK, origin = ORIGIN): Promise<string> {
  const r = await postJson(
    "/oauth/register",
    {
      client_name: name,
      redirect_uris: [redirect],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"]
    },
    {},
    undefined,
    origin
  );
  expect(r.res.status, r.text).toBe(201);
  expect(typeof r.json.client_id).toBe("string");
  return r.json.client_id as string;
}

const unescapeAttr = (s: string): string =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function factsOf(html: string): any {
  const m = /<body[^>]*\sdata-door="([^"]*)"/.exec(html);
  return m ? JSON.parse(unescapeAttr(m[1]!)) : null;
}

const cookiesOf = (res: Response): string => res.headers.getSetCookie().map((c) => c.split(";")[0]!).join("; ");

interface Opened {
  origin: string;
  clientId: string;
  verifier: string;
  state: string;
  handle: string;
  cookie: string;
  facts: any;
  page: Reply;
}

/** Register a client and open the door page for it, the way the agent's Connect step does. */
async function openDoor(o: { name?: string; redirect?: string; origin?: string } = {}): Promise<Opened> {
  const origin = o.origin ?? ORIGIN;
  const redirect = o.redirect ?? CALLBACK;
  const clientId = await register(o.name, redirect, origin);
  const { verifier, challenge } = await pkce();
  const state = uid("state");
  const q = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirect,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: `${origin}/mcp`
  });
  const page = await call("GET", `/authorize?${q}`, { origin });
  expect(page.res.status, page.text.slice(0, 300)).toBe(200);
  const facts = factsOf(page.text);
  return { origin, clientId, verifier, state, handle: facts.handle, cookie: cookiesOf(page.res), facts, page };
}

const decide = (d: Opened, decision: "approve" | "deny", key: string | null, over: Record<string, string> = {}) =>
  postJson(
    "/oauth/approve",
    { handle: d.handle, decision },
    { Origin: d.origin, Cookie: d.cookie, ...(key ? { Authorization: `Bearer ${key}` } : {}), ...over },
    undefined,
    d.origin
  );

async function tokenFor(d: Opened, redirectTo: string, at: string = d.origin): Promise<Reply> {
  const code = new URL(redirectTo).searchParams.get("code")!;
  const form = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CALLBACK, client_id: d.clientId, code_verifier: d.verifier, resource: `${d.origin}/mcp` });
  return call("POST", "/oauth/token", { body: form.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" }, origin: at });
}

let seq = 0;
async function mcp(bearer: string | null, method = "tools/list", params: unknown = {}, e?: Env, origin?: string): Promise<Reply & { rpc: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const r = await call("POST", "/mcp", { body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method, params }), headers, env: e, origin });
  let rpc: any = r.json;
  if ((r.res.headers.get("content-type") ?? "").includes("event-stream")) {
    const line = r.text.split("\n").find((l) => l.startsWith("data:"));
    rpc = line ? JSON.parse(line.slice(5)) : null;
  }
  return { ...r, rpc };
}

/** The whole sign-in. Returns the tokens and the key they stand for. */
async function signIn(origin = ORIGIN): Promise<{ access: string; refresh: string | undefined; apiKey: string; keyId: string; d: Opened; token: any }> {
  const { apiKey, keyId } = await seedKey();
  const d = await openDoor({ origin });
  const ok = await decide(d, "approve", apiKey);
  expect(ok.res.status, ok.text).toBe(200);
  const t = await tokenFor(d, ok.json.redirect_to);
  expect(t.res.status, t.text).toBe(200);
  return { access: t.json.access_token, refresh: t.json.refresh_token, apiKey, keyId, d, token: t.json };
}

// ---------------------------------------------------------------------------------------------------------------

describe("discovery", () => {
  it("a 401 at /mcp names the metadata, and the two documents point a client at the door", async () => {
    const a = await mcp(null);
    expect(a.res.status).toBe(401);
    expect(a.json.error.code).toBe("wrong_key");
    const challenge = a.res.headers.get("www-authenticate") ?? "";
    expect(challenge).toContain('Bearer realm="sell-your-soul"');
    expect(challenge).toContain(`resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`);

    for (const p of ["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource"]) {
      const r = await call("GET", p);
      expect(r.res.status, p).toBe(200);
      expect(r.json.resource).toBe(RESOURCE);
      expect(r.json.authorization_servers).toEqual([ORIGIN]);
      expect(r.res.headers.get("cache-control")).toBe("no-store");
    }

    const s = await call("GET", "/.well-known/oauth-authorization-server");
    expect(s.res.status).toBe(200);
    expect(s.json.issuer).toBe(ORIGIN);
    expect(s.json.authorization_endpoint).toBe(`${ORIGIN}/authorize`);
    expect(s.json.token_endpoint).toBe(`${ORIGIN}/oauth/token`);
    expect(s.json.registration_endpoint).toBe(`${ORIGIN}/oauth/register`);
    expect(s.json.code_challenge_methods_supported).toContain("S256");
  });

  it("/api/site says whether the door is open", async () => {
    const open = await call("GET", "/api/site");
    expect(open.json.key_door).toBe(true);
    const shut = await call("GET", "/api/site", { env: makeEnv({ OAUTH_KV: undefined }) });
    expect(shut.json.key_door).toBe(false);
  });
});

describe("the door page", () => {
  it("adds the request's facts to the static page, binds a cookie, and forbids caching and framing", async () => {
    const d = await openDoor({ name: "Test Agent" });
    expect(d.facts.client).toBe("Test Agent");
    expect(d.facts.host).toBe("agent.example");
    expect(d.facts.loopback).toBe(false);
    expect(typeof d.handle).toBe("string");
    expect(d.handle.length).toBeGreaterThan(10);
    expect(d.page.text).toContain("<main>the door</main>");
    expect(d.cookie).toContain("__Host-oauth-consent");
    expect(d.page.res.headers.get("cache-control")).toBe("no-store");
    expect(d.page.res.headers.get("content-security-policy") ?? "").toContain("frame-ancestors 'none'");
    expect(d.page.res.headers.get("content-security-policy") ?? "").toContain("script-src 'self'");
    expect(d.page.res.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("warns for an agent on this computer", async () => {
    const d = await openDoor({ redirect: "http://127.0.0.1:43111/callback" });
    expect(d.facts.loopback).toBe(true);
    expect(d.facts.host).toBe("127.0.0.1");
  });

  it("a client name is data: markup in it never becomes markup in the page", async () => {
    const name = `Evil"><script>alert(1)</script>`;
    const d = await openDoor({ name });
    expect(d.facts.client).toBe(name);
    // The name sits inside one attribute value, with its quote escaped so it cannot end the attribute.
    const attr = /data-door="([^"]*)"/.exec(d.page.text)![1]!;
    expect(attr).toContain("&quot;");
    expect(d.page.text.replace(attr, "")).not.toContain("alert(1)");
  });

  it("with no request it is the plain page; with a request nobody can check it says so and sends nobody anywhere", async () => {
    const plain = await call("GET", "/authorize");
    expect(plain.res.status).toBe(200);
    expect(plain.text).toBe(PAGE);

    const q = new URLSearchParams({ response_type: "code", client_id: "no-such-client", redirect_uri: "https://evil.example/cb", state: "x" });
    const bad = await call("GET", `/authorize?${q}`);
    expect(bad.res.status).toBe(400);
    expect(bad.res.headers.get("location")).toBeNull();
    expect(factsOf(bad.text)).toEqual({ error: "bad_request" });
  });
});

describe("letting an agent in", () => {
  it("a whole sign-in: key at the door, code, token, then /mcp runs with the token", async () => {
    const { access, refresh, apiKey, d, token } = await signIn();
    expect(token.token_type.toLowerCase()).toBe("bearer");
    expect(token.expires_in).toBe(ACCESS_TOKEN_TTL_S);
    expect(typeof refresh).toBe("string");
    expect(access).not.toContain(apiKey);

    const list = await mcp(access);
    expect(list.res.status, list.text.slice(0, 300)).toBe(200);
    const names = (list.rpc.result.tools as Array<{ name: string }>).map((t) => t.name).sort();
    expect(names).toEqual(["kotsu", "kotsu_vision"]);

    // The API key itself still works in the header, as before.
    const byKey = await mcp(apiKey);
    expect(byKey.res.status).toBe(200);
    expect(d.state.length).toBeGreaterThan(0);
  });

  it("a door token can upload a soul, and the soul belongs to the key the token stands for", async () => {
    const { access, apiKey, keyId } = await signIn();
    // /mcp takes its model client from `client` (the stub is for the REST routes).
    const worker = createWorker({ client: createStubClient([{ text: checkJson() }]) });
    const body = JSON.stringify({ jsonrpc: "2.0", id: ++seq, method: "tools/call", params: { name: "kotsu", arguments: { action: "upload", soul_markdown: simpleSoul(3, 80, 5, "Door Window") } } });
    const res = await worker.fetch(
      new Request(`${ORIGIN}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${access}` }, body }),
      makeEnv(),
      { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
    );
    const text = await res.text();
    expect(res.status, text.slice(0, 300)).toBe(200);
    const line = (res.headers.get("content-type") ?? "").includes("event-stream") ? text.split("\n").find((l) => l.startsWith("data:"))!.slice(5) : text;
    const result = JSON.parse(line).result;
    expect(result.isError, text.slice(0, 300)).toBeUndefined();
    const soulId = result.structuredContent.soul_id as string;
    const row = await db.prepare("SELECT owner_key_id, status FROM souls WHERE id = ?").bind(soulId).first();
    expect(row).toEqual({ owner_key_id: keyId, status: "listed" });
    expect(text).not.toContain(apiKey);
    expect(text).not.toMatch(/ssk_|soul_key|key_file|claim_url/);
  });

  it("sends the person back to the client's own address with the code, the state and the issuer", async () => {
    const { apiKey, keyId } = await seedKey();
    const d = await openDoor();
    const ok = await decide(d, "approve", apiKey);
    const back = new URL(ok.json.redirect_to);
    expect(back.origin + back.pathname).toBe(CALLBACK);
    expect(back.searchParams.get("state")).toBe(d.state);
    expect(back.searchParams.get("iss")).toBe(ORIGIN);
    expect((back.searchParams.get("code") ?? "").length).toBeGreaterThan(10);
    expect(ok.json.redirect_to).not.toContain(keyId);
    expect(ok.res.headers.get("location")).toBeNull();
  });

  it("a wrong key is refused and the page can be used again; no key is refused too", async () => {
    const { apiKey } = await seedKey();
    const d = await openDoor();
    const wrong = await decide(d, "approve", generateKey("sak"));
    expect(wrong.res.status).toBe(401);
    expect(wrong.json.error.code).toBe("wrong_key");
    expect(wrong.json.redirect_to).toBeUndefined();
    const soulKey = await decide(d, "approve", generateKey("ssk"));
    expect(soulKey.res.status).toBe(401);
    const none = await decide(d, "approve", null);
    expect(none.res.status).toBe(401);
    // The same page, the right key: the handle was not used up.
    const ok = await decide(d, "approve", apiKey);
    expect(ok.res.status, ok.text).toBe(200);
  });

  it("turning the agent away sends it back with access_denied, and no token can follow", async () => {
    const d = await openDoor();
    const no = await decide(d, "deny", null);
    expect(no.res.status, no.text).toBe(200);
    const back = new URL(no.json.redirect_to);
    expect(back.origin + back.pathname).toBe(CALLBACK);
    expect(back.searchParams.get("error")).toBe("access_denied");
    expect(back.searchParams.get("state")).toBe(d.state);
    expect(back.searchParams.get("code")).toBeNull();
  });

  it("a handle works once, only with its cookie, and only from this site", async () => {
    const { apiKey } = await seedKey();

    const a = await openDoor();
    expect((await decide(a, "approve", apiKey)).res.status).toBe(200);
    const again = await decide(a, "approve", apiKey);
    expect(again.res.status).toBe(400);
    expect(again.json.error.code).toBe("door_expired");

    const b = await openDoor();
    const noCookie = await decide(b, "approve", apiKey, { Cookie: "" });
    expect(noCookie.res.status).toBe(400);
    expect(noCookie.json.error.code).toBe("door_expired");

    const c = await openDoor();
    const otherSite = await decide(c, "approve", apiKey, { Origin: "https://evil.example" });
    expect(otherSite.res.status).toBe(400);
    expect(otherSite.json.error.code).toBe("invalid_input");
    // That refusal used nothing up.
    expect((await decide(c, "approve", apiKey)).res.status).toBe(200);

    const made = await postJson("/oauth/approve", { handle: "not-a-handle", decision: "approve" }, { Origin: ORIGIN, Authorization: `Bearer ${apiKey}` });
    expect(made.res.status).toBe(400);
    expect(made.json.error.code).toBe("door_expired");
  });

  it("the code needs its verifier and works once", async () => {
    const { apiKey } = await seedKey();
    const d = await openDoor();
    const ok = await decide(d, "approve", apiKey);
    const code = new URL(ok.json.redirect_to).searchParams.get("code")!;
    const form = (verifier: string) =>
      new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CALLBACK, client_id: d.clientId, code_verifier: verifier, resource: RESOURCE }).toString();
    const headers = { "Content-Type": "application/x-www-form-urlencoded" };
    const bad = await call("POST", "/oauth/token", { body: form((await pkce()).verifier), headers });
    expect(bad.res.status).toBe(400);
    expect(bad.json.access_token).toBeUndefined();
    const good = await tokenFor(d, ok.json.redirect_to);
    // A code spent on a wrong verifier may be burned; either way a second use never works.
    if (good.res.status === 200) {
      const twice = await tokenFor(d, ok.json.redirect_to);
      expect(twice.res.status).toBe(400);
    } else {
      expect(good.res.status).toBe(400);
    }
  });

  it("a refresh token gives a new access token that works", async () => {
    const { refresh, d } = await signIn();
    const form = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh!, client_id: d.clientId }).toString();
    const r = await call("POST", "/oauth/token", { body: form, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    expect(r.res.status, r.text).toBe(200);
    expect((await mcp(r.json.access_token)).res.status).toBe(200);
  });
});

describe("P14 for tokens: a token that opens nothing runs nothing", () => {
  it("an unknown token, a token for a key that is gone, and a frozen key are all refused before any tool", async () => {
    const unknown = await mcp(`${uid("user")}:${uid("grant")}:${uid("secret")}`);
    expect(unknown.res.status).toBe(401);
    expect(unknown.json.error.code).toBe("wrong_key");
    expect(unknown.json.error.charged_micro).toBe(0);
    const junk = await mcp("not-a-token");
    expect(junk.res.status).toBe(401);

    const gone = await signIn();
    expect((await mcp(gone.access)).res.status).toBe(200);
    await db.prepare("UPDATE api_keys SET revoked_at = ? WHERE id = ?").bind(Date.now(), gone.keyId).run();
    const after = await mcp(gone.access);
    expect(after.res.status).toBe(401);
    expect(after.json.error.code).toBe("wrong_key");
  });

  it("a token opens nothing when the door is shut", async () => {
    const { access } = await signIn();
    const shut = await mcp(access, "tools/list", {}, makeEnv({ OAUTH_KV: undefined }));
    expect(shut.res.status).toBe(401);
    expect(shut.res.headers.get("www-authenticate")).toBe('Bearer realm="sell-your-soul"');
  });
});

describe("what is stored and logged", () => {
  it("the raw key is in no KV record and no log line, and the key id is in no code, token or record name", async () => {
    const { apiKey, keyId, access, refresh, d } = await signIn();
    expect(access).not.toContain(keyId);
    expect(refresh).not.toContain(keyId);
    expect(d.handle).not.toContain(keyId);
    await mcp(access);
    let cursor: string | undefined;
    let records = 0;
    let grants = 0;
    do {
      const page = await kv.list({ cursor });
      for (const k of page.keys) {
        records++;
        const value = (await kv.get(k.name)) ?? "";
        expect(k.name).not.toContain(apiKey);
        expect(value).not.toContain(apiKey);
        expect(JSON.stringify(k.metadata ?? null)).not.toContain(apiKey);
        expect(k.name).not.toContain(keyId);
        if (k.name.startsWith("grant:")) grants++;
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    expect(records).toBeGreaterThan(0);
    expect(grants).toBeGreaterThan(0);
    for (const line of logged) {
      expect(line).not.toContain(apiKey);
      expect(line).not.toContain(access);
    }
  });
});

describe("the door shut (no KV binding)", () => {
  const shut = () => makeEnv({ OAUTH_KV: undefined });

  it("answers as it did before the door was built", async () => {
    for (const p of ["/oauth/token", "/oauth/register", "/oauth/approve", "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource/mcp"]) {
      const r = await call("GET", p, { env: shut() });
      expect(r.res.status, p).toBe(503);
      expect(r.json.error, p).toBe("not_live");
    }
    const page = await call("GET", "/authorize?client_id=x", { env: shut() });
    expect(page.res.status).toBe(200);
    expect(page.text).toBe(PAGE);
    const a = await mcp(null, "tools/list", {}, shut());
    expect(a.res.status).toBe(401);
    expect(a.res.headers.get("www-authenticate")).toBe('Bearer realm="sell-your-soul"');
  });

  it("an API key in the header still opens /mcp", async () => {
    const { apiKey } = await seedKey();
    expect((await mcp(apiKey, "tools/list", {}, shut())).res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// A door per host. sellyoursoul.dev must answer exactly as it did before (the Kiroween judges use it until
// 29 Jan 2027); mcp.kotsulab.org gets its own door; a token, code or approval from one host never works on the other.
// ---------------------------------------------------------------------------------------------------------------

const SYS = "https://sellyoursoul.dev";
const sysEnv = () => makeEnv({ SITE_URL: SYS });

describe("sellyoursoul.dev answers as it did before the door per host", () => {
  // Today's answers, recorded on 1 Dec 2026 from the live code (wrangler dev as sellyoursoul.dev, before this change).
  const PRM_TODAY = { resource: `${SYS}/mcp`, authorization_servers: [SYS], bearer_methods_supported: ["header"], resource_name: "Sell Your Soul" };
  const ASM_TODAY = {
    issuer: SYS,
    authorization_endpoint: `${SYS}/authorize`,
    token_endpoint: `${SYS}/oauth/token`,
    protected_resources: [`${SYS}/mcp`],
    registration_endpoint: `${SYS}/oauth/register`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post", "none", "private_key_jwt"],
    token_endpoint_auth_signing_alg_values_supported: ["RS256", "ES256"],
    revocation_endpoint: `${SYS}/oauth/token`,
    code_challenge_methods_supported: ["S256"],
    authorization_response_iss_parameter_supported: true,
    client_id_metadata_document_supported: true
  };

  it("the two metadata documents, the 401 and registration are today's", async () => {
    for (const p of ["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource"]) {
      const r = await call("GET", p, { env: sysEnv(), origin: SYS });
      expect(r.res.status, p).toBe(200);
      expect(r.json, p).toEqual(PRM_TODAY);
      expect(r.res.headers.get("access-control-allow-origin")).toBe("*");
      expect(r.res.headers.get("cache-control")).toBe("no-store");
    }
    const s = await call("GET", "/.well-known/oauth-authorization-server", { env: sysEnv(), origin: SYS });
    expect(s.res.status).toBe(200);
    // The library adds three fields only with the global_fetch_strictly_public flag (client ID metadata documents and
    // private_key_jwt with its algorithms). wrangler.jsonc sets it, this test runtime does not, so without it the
    // answer must be today's minus exactly those three. The wrangler dev capture, with the flag, matched all of today's.
    const { token_endpoint_auth_signing_alg_values_supported: _algs, ...rest } = ASM_TODAY;
    const todayWithoutFlag = {
      ...rest,
      token_endpoint_auth_methods_supported: ASM_TODAY.token_endpoint_auth_methods_supported.filter((m) => m !== "private_key_jwt"),
      client_id_metadata_document_supported: false
    };
    expect(s.json).toEqual(s.json.client_id_metadata_document_supported ? ASM_TODAY : todayWithoutFlag);

    const a = await mcp(null, "tools/list", {}, sysEnv(), SYS);
    expect(a.res.status).toBe(401);
    expect(a.json.error.code).toBe("wrong_key");
    expect(a.res.headers.get("www-authenticate")).toBe(`Bearer realm="sell-your-soul", resource_metadata="${SYS}/.well-known/oauth-protected-resource/mcp"`);

    const reg = await postJson(
      "/oauth/register",
      { client_name: "Judge", redirect_uris: [CALLBACK], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] },
      {},
      sysEnv(),
      SYS
    );
    expect(reg.res.status).toBe(201);
    expect(Object.keys(reg.json).sort()).toEqual(["client_id", "client_id_issued_at", "client_name", "grant_types", "redirect_uris", "response_types", "token_endpoint_auth_method"]);
  });

  it("/authorize is the Sell Your Soul page, plain or with a request; / is the Sell Your Soul home", async () => {
    const plain = await call("GET", "/authorize", { env: sysEnv(), origin: SYS });
    expect(plain.res.status).toBe(200);
    expect(plain.text).toBe(PAGE);
    const home = await call("GET", "/", { env: sysEnv(), origin: SYS });
    expect(home.text).toBe("asset:/");
  });
});

describe("Kotsu Lab's own door on mcp.kotsulab.org", () => {
  it("names itself as issuer and resource in both metadata documents and in the 401", async () => {
    for (const p of ["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource"]) {
      const r = await call("GET", p, { origin: KOTSU });
      expect(r.res.status, p).toBe(200);
      expect(r.json).toEqual({ resource: `${KOTSU}/mcp`, authorization_servers: [KOTSU], bearer_methods_supported: ["header"], resource_name: "Kotsu Lab" });
    }
    const s = await call("GET", "/.well-known/oauth-authorization-server", { origin: KOTSU });
    expect(s.res.status).toBe(200);
    expect(s.json.issuer).toBe(KOTSU);
    expect(s.json.authorization_endpoint).toBe(`${KOTSU}/authorize`);
    expect(s.json.token_endpoint).toBe(`${KOTSU}/oauth/token`);
    expect(s.json.registration_endpoint).toBe(`${KOTSU}/oauth/register`);
    expect(s.json.protected_resources).toEqual([`${KOTSU}/mcp`]);
    expect(s.json.code_challenge_methods_supported).toContain("S256");

    const a = await mcp(null, "tools/list", {}, undefined, KOTSU);
    expect(a.res.status).toBe(401);
    expect(a.res.headers.get("www-authenticate")).toBe(`Bearer realm="kotsu-lab", resource_metadata="${KOTSU}/.well-known/oauth-protected-resource/mcp"`);
    expect((await call("GET", "/api/site", { origin: KOTSU })).json.key_door).toBe(true);
  });

  it("/ and /authorize are Kotsu Lab's pages; a request's facts go on its page", async () => {
    expect((await call("GET", "/", { origin: KOTSU })).text).toBe(KOTSU_HOME);
    const plain = await call("GET", "/authorize", { origin: KOTSU });
    expect(plain.res.status).toBe(200);
    expect(plain.text).toBe(KOTSU_PAGE);
    const d = await openDoor({ origin: KOTSU, name: "Claude" });
    expect(d.page.text).toContain("<main>kotsu door</main>");
    expect(d.page.text).not.toContain("the door</main>");
    expect(d.facts.client).toBe("Claude");
    expect(d.facts.host).toBe("agent.example");
    expect(d.page.res.headers.get("cache-control")).toBe("no-store");
    expect(d.page.res.headers.get("content-security-policy") ?? "").toContain("frame-ancestors 'none'");
  });

  it("a whole sign-in: register, key at the door, code, token, refresh, then /mcp runs with the token", async () => {
    const { access, refresh, apiKey, d, token } = await signIn(KOTSU);
    expect(token.token_type.toLowerCase()).toBe("bearer");
    expect(token.expires_in).toBe(ACCESS_TOKEN_TTL_S);
    expect(access).not.toContain(apiKey);
    const list = await mcp(access, "tools/list", {}, undefined, KOTSU);
    expect(list.res.status, list.text.slice(0, 300)).toBe(200);
    expect((list.rpc.result.tools as Array<{ name: string }>).map((t) => t.name).sort()).toEqual(["kotsu", "kotsu_vision"]);

    const form = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh!, client_id: d.clientId });
    const again = await call("POST", "/oauth/token", { body: form.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" }, origin: KOTSU });
    expect(again.res.status, again.text).toBe(200);
    expect((await mcp(again.json.access_token, "tools/list", {}, undefined, KOTSU)).res.status).toBe(200);
  });

  it("sends the person back with the code and Kotsu Lab as the issuer", async () => {
    const { apiKey } = await seedKey();
    const d = await openDoor({ origin: KOTSU });
    const ok = await decide(d, "approve", apiKey);
    expect(ok.res.status, ok.text).toBe(200);
    const back = new URL(ok.json.redirect_to);
    expect(back.searchParams.get("iss")).toBe(KOTSU);
    expect(back.searchParams.get("state")).toBe(d.state);
    expect(back.searchParams.get("code")).toBeTruthy();
  });
});

describe("a token from one host never opens the other", () => {
  it("each host's token opens its own /mcp and is refused on the other, both ways", async () => {
    const here = await signIn(ORIGIN);
    const kotsu = await signIn(KOTSU);
    expect((await mcp(here.access)).res.status).toBe(200);
    expect((await mcp(kotsu.access, "tools/list", {}, undefined, KOTSU)).res.status).toBe(200);

    const crossA = await mcp(here.access, "tools/list", {}, undefined, KOTSU);
    expect(crossA.res.status).toBe(401);
    expect(crossA.json.error.code).toBe("wrong_key");
    const crossB = await mcp(kotsu.access);
    expect(crossB.res.status).toBe(401);
    expect(crossB.json.error.code).toBe("wrong_key");
  });

  it("a code or a refresh token from one host is refused by the other's token endpoint", async () => {
    const { apiKey } = await seedKey();
    const d = await openDoor({ origin: KOTSU });
    const ok = await decide(d, "approve", apiKey);
    const wrongHost = await tokenFor(d, ok.json.redirect_to, ORIGIN);
    expect(wrongHost.res.status, wrongHost.text).toBeGreaterThanOrEqual(400);
    expect(wrongHost.json?.access_token).toBeUndefined();

    const signed = await signIn(KOTSU);
    const form = new URLSearchParams({ grant_type: "refresh_token", refresh_token: signed.refresh!, client_id: signed.d.clientId });
    const refreshElsewhere = await call("POST", "/oauth/token", { body: form.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    expect(refreshElsewhere.res.status, refreshElsewhere.text).toBeGreaterThanOrEqual(400);
    expect(refreshElsewhere.json?.access_token).toBeUndefined();
  });

  it("an approval is refused unless it comes from the door's own host", async () => {
    const { apiKey } = await seedKey();
    const k = await openDoor({ origin: KOTSU });
    const fromHere = await decide(k, "approve", apiKey, { Origin: ORIGIN });
    expect(fromHere.res.status).toBe(400);
    expect(fromHere.json.error.code).toBe("invalid_input");

    const h = await openDoor();
    const fromKotsu = await decide(h, "approve", apiKey, { Origin: KOTSU });
    expect(fromKotsu.res.status).toBe(400);
    expect(fromKotsu.json.error.code).toBe("invalid_input");

    // A handle from one host's page, sent to the other host with its own Origin, opens nothing either.
    const swapped = await postJson("/oauth/approve", { handle: h.handle, decision: "approve" }, { Origin: KOTSU, Cookie: h.cookie, Authorization: `Bearer ${apiKey}` }, undefined, KOTSU);
    expect(swapped.res.status).toBe(400);
    expect(swapped.json.redirect_to).toBeUndefined();
  });
});
