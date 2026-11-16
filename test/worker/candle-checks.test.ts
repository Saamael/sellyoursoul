// The three checks on the free browser key (POST /api/keys/demo): the device mark, no keys on hosting and VPN
// networks, and a daily ceiling for everyone. Plus what the farming watch reads: key_origins rows on both doors and
// the refused:<kind> counters. Through the Worker's own fetch(), with a fake Turnstile siteverify and a fake request.cf.
// Each test pins its own far-off day (deps.now), so the daily buckets start at 0 whatever other tests did.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { DEVICE_MARK_MAX_DESKTOP, DEVICE_MARK_MAX_PHONE } from "../../src/keys/mint.ts";
import { originMark, originNet } from "../../src/keys/origin.ts";
import { utcDay } from "../../src/keys/quota.ts";
import { hasherFromEnv } from "../../src/keys/hash.ts";
import { lookupApiKey } from "../../src/keys/store.ts";
import { countRows } from "./helpers/db.ts";

const db = env.DB;
const PASS_SECRET = "1x" + "0".repeat(31) + "AA";
const FAIL_SECRET = "2x" + "0".repeat(31) + "AA";

const noLimit: RateLimit = { limit: async () => ({ success: true }) };
function makeEnv(over: Record<string, unknown> = {}): Env {
  return {
    DB: db, SOULS: env.SOULS, KEY_PEPPER: env.KEY_PEPPER, IP_SALT: env.IP_SALT, MODEL_STUB: "1",
    ASSETS: { fetch: async () => new Response("asset") },
    RL_IP: noLimit, RL_KEY: noLimit, RL_MINT: noLimit, RL_UP: noLimit,
    TURNSTILE_SECRET_KEY: PASS_SECRET, TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
    SITE_URL: "https://example.test", ANSWER_MODEL: "claude-opus-5-5", PICK_MODEL: "claude-haiku-5-5", CHECK_MODEL: "claude-opus-5-5",
    FALLBACK_MODEL: "claude-haiku-5-5", MONTHLY_SPEND_CAP_USD: "200", PRICE_MICRO: "50000", PAYOUTS_ENABLED: "false", MAP_MODE: "off", HOUSE_WALLET: "test-house",
    ...over
  } as unknown as Env;
}
const fakeSiteverify: typeof fetch = async (_url, init) => {
  const form = (init as RequestInit).body as FormData;
  return Response.json({ success: form.get("secret") === PASS_SECRET && String(form.get("response") ?? "") !== "" });
};

interface Opts { env?: Env; ip?: string; cf?: Record<string, unknown>; now: Date }
async function call(method: string, path: string, body: unknown, o: Opts): Promise<{ res: Response; json: any; text: string }> {
  const worker = createWorker({ fetchImpl: fakeSiteverify, now: () => o.now.getTime() });
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const headers = new Headers({ "CF-Connecting-IP": o.ip ?? newIp() });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const init: RequestInit & { cf?: unknown } = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  if (o.cf) init.cf = o.cf;
  const res = await worker.fetch(new Request(`https://example.test${path}`, init), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { res, json, text };
}

const newIp = () => `198.51.100.${Math.floor(Math.random() * 250) + 1}-${crypto.randomUUID()}`;
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
/**
 * A day no other test uses, so `browserday` and the refused counters start at 0. It is 12 hours into a 30-day
 * device-mark window, and each call takes a window of its own: a test that adds a few days stays inside its window.
 * (A random day could sit just before a window's end, and "the same mark 5 days later" then fell into the next
 * window and was allowed: the test failed about one run in six.)
 */
const MARK_WINDOW_MS = 30 * 86_400_000;
const firstWindow = Math.floor(Date.UTC(2041, 0, 1) / MARK_WINDOW_MS) + Math.floor(Math.random() * 400);
let dayN = 0;
const freshDay = () => new Date((firstWindow + (++dayN) * 2) * MARK_WINDOW_MS + 12 * 3_600_000);

const mint = (o: Opts & { mark?: string; token?: string }) =>
  call("POST", "/api/keys/demo", { turnstile_token: o.token ?? "tok", ...(o.mark ? { device_mark: o.mark } : {}) }, o);

async function refused(kind: string, now: Date): Promise<number> {
  const row = await db.prepare("SELECT count FROM quotas WHERE bucket = ? AND day = ?").bind(`refused:${kind}`, utcDay(now)).first<{ count: number }>();
  return row?.count ?? 0;
}
async function snapshot() {
  const promo = await db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>();
  return {
    keys: await countRows(db, "api_keys"),
    balances: await countRows(db, "balances"),
    postings: await countRows(db, "postings"),
    grants: (await db.prepare("SELECT COUNT(*) AS n FROM postings WHERE kind = 'grant'").first<{ n: number }>())!.n,
    origins: await countRows(db, "key_origins"),
    promo: promo?.amount
  };
}
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
async function originOf(apiKeyReply: any): Promise<{ door: string; net: string; mark: string | null; asn: number | null } | null> {
  const found = await lookupApiKey(db as never, hasher, apiKeyReply.api_key);
  if (!found.found) throw new Error("the minted key opens nothing");
  return db.prepare("SELECT door, net, mark, asn FROM key_origins WHERE key_id = ?").bind(found.keyId).first();
}

describe("check 1: the device mark", () => {
  it("a desktop mark gets DEVICE_MARK_MAX_DESKTOP keys in 30 days, then candle_device, and nothing is made", async () => {
    const now = freshDay();
    const mark = `d:${hex()}`;
    for (let i = 0; i < DEVICE_MARK_MAX_DESKTOP; i++) expect((await mint({ now, mark })).res.status, `key ${i + 1}`).toBe(201);
    const before = await snapshot();
    const counted = await refused("mark", now);
    // a new network (a VPN, another Wi-Fi) and a new day do not help
    const r = await mint({ now: new Date(now.getTime() + 5 * 86_400_000), mark });
    expect(r.res.status).toBe(429);
    expect(r.json.error.code).toBe("candle_device");
    expect(r.json.error.charged_micro).toBe(0);
    expect(r.text.includes("sak_")).toBe(false);
    expect(await snapshot()).toEqual(before);
    expect(await refused("mark", new Date(now.getTime() + 5 * 86_400_000))).toBe(1);
    expect(await refused("mark", now)).toBe(counted);
  });

  it("a phone mark gets DEVICE_MARK_MAX_PHONE keys", async () => {
    const now = freshDay();
    const mark = `m:${hex()}`;
    for (let i = 0; i < DEVICE_MARK_MAX_PHONE; i++) expect((await mint({ now, mark })).res.status, `key ${i + 1}`).toBe(201);
    expect((await mint({ now, mark })).json.error.code).toBe("candle_device");
  });

  it("a browser key writes a key_origins row with door browser, the scrambled network and mark, and the ASN", async () => {
    const now = freshDay();
    const ip = "192.0.2.77";
    const mark = `d:${hex()}`;
    const r = await mint({ now, ip, mark, cf: { asn: 3320, asOrganization: "Deutsche Telekom AG", country: "US" } });
    expect(r.res.status).toBe(201);
    expect(await originOf(r.json)).toEqual({ door: "browser", net: await originNet(env.IP_SALT, ip), mark: await originMark(env.IP_SALT, mark), asn: 3320 });
    // the raw mark is stored nowhere
    const all = JSON.stringify((await db.prepare("SELECT * FROM quotas WHERE bucket LIKE 'mark:%'").all()).results) +
      JSON.stringify((await db.prepare("SELECT * FROM key_origins").all()).results);
    expect(all.includes(mark.slice(2))).toBe(false);
  });

  it("a page with an old api.js sends no mark and still gets its key (mark NULL)", async () => {
    const r = await mint({ now: freshDay() });
    expect(r.res.status).toBe(201);
    expect((await originOf(r.json))?.mark).toBeNull();
  });

  it("DEVICE_MARK=off ignores a sent mark: no limit and no mark stored", async () => {
    const now = freshDay();
    const mark = `d:${hex()}`;
    const e = makeEnv({ DEVICE_MARK: "off" });
    for (let i = 0; i < DEVICE_MARK_MAX_DESKTOP + 1; i++) {
      const r = await mint({ now, mark, env: e });
      expect(r.res.status, `key ${i + 1}`).toBe(201);
      expect((await originOf(r.json))?.mark).toBeNull();
    }
  });

  it("a mark from an EU visitor is not used under the default (they are not asked for one)", async () => {
    const now = freshDay();
    const mark = `d:${hex()}`;
    for (let i = 0; i < DEVICE_MARK_MAX_DESKTOP + 1; i++) {
      const r = await mint({ now, mark, cf: { country: "FR", isEUCountry: "1" } });
      expect(r.res.status, `key ${i + 1}`).toBe(201);
      expect((await originOf(r.json))?.mark).toBeNull();
    }
  });

  it("a mark not in the expected shape is refused as invalid_input, and makes nothing", async () => {
    const before = await snapshot();
    for (const bad of ["d:" + "a".repeat(63), "x:" + hex(), "d:" + hex().toUpperCase(), 7]) {
      const r = await call("POST", "/api/keys/demo", { turnstile_token: "tok", device_mark: bad }, { now: freshDay() });
      expect(r.res.status).toBe(400);
      expect(r.json.error.code).toBe("invalid_input");
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe("check 2: no free browser keys on hosting and VPN networks", () => {
  it("a hosting ASN or a VPN organisation is refused with candle_vpn, nothing is made, and refused:hosting goes up", async () => {
    const now = freshDay();
    const before = await snapshot();
    for (const cf of [{ asn: 16509, asOrganization: "Amazon.com, Inc." }, { asn: 64512, asOrganization: "Example VPN Services" }]) {
      const r = await mint({ now, cf });
      expect(r.res.status).toBe(403);
      expect(r.json.error.code).toBe("candle_vpn");
      expect(r.text.includes("sak_")).toBe(false);
    }
    expect(await snapshot()).toEqual(before);
    expect(await refused("hosting", now)).toBe(2);
  });

  it("a home network is allowed, and CANDLE_HOSTING_BLOCK=off lets a hosting network through", async () => {
    const now = freshDay();
    expect((await mint({ now, cf: { asn: 7922, asOrganization: "Comcast Cable Communications, LLC" } })).res.status).toBe(201);
    const r = await mint({ now, cf: { asn: 14061, asOrganization: "DigitalOcean, LLC" }, env: makeEnv({ CANDLE_HOSTING_BLOCK: "off" }) });
    expect(r.res.status).toBe(201);
    expect((await originOf(r.json))?.asn).toBe(14061);
  });

  it("Turnstile runs first: a failed check on a hosting network says turnstile_failed and counts nothing", async () => {
    const now = freshDay();
    const r = await mint({ now, cf: { asn: 16509 }, env: makeEnv({ TURNSTILE_SECRET_KEY: FAIL_SECRET }) });
    expect(r.res.status).toBe(400);
    expect(r.json.error.code).toBe("turnstile_failed");
    expect(await refused("hosting", now)).toBe(0);
  });

  it("the agent door is not refused on a hosting ASN, and writes a key_origins row with door agent and no mark", async () => {
    const now = freshDay();
    const ip = "192.0.2.201";
    const r = await call("POST", "/api/keys/agent", { device_name: `cloud-box-${crypto.randomUUID().slice(0, 8)}` }, { now, ip, cf: { asn: 16509, asOrganization: "Amazon.com, Inc." } });
    expect(r.res.status).toBe(201);
    expect(await originOf(r.json)).toEqual({ door: "agent", net: await originNet(env.IP_SALT, ip), mark: null, asn: 16509 });
  });
});

describe("check 3: a daily ceiling for free browser keys", () => {
  it("BROWSER_KEYS_PER_DAY keys a day for everyone, then candles_paused; nothing is made and refused:day goes up", async () => {
    const now = freshDay();
    const e = makeEnv({ BROWSER_KEYS_PER_DAY: "2" });
    expect((await mint({ now, env: e })).res.status).toBe(201);
    expect((await mint({ now, env: e })).res.status).toBe(201);
    const before = await snapshot();
    const r = await mint({ now, env: e });
    expect(r.res.status).toBe(429);
    expect(r.json.error.code).toBe("candles_paused");
    expect(await snapshot()).toEqual(before);
    expect(await refused("day", now)).toBe(1);
    const total = await db.prepare("SELECT count FROM quotas WHERE bucket = 'browserday' AND day = ?").bind(utcDay(now)).first<{ count: number }>();
    expect(total?.count).toBe(2);
    // the next UTC day opens again
    expect((await mint({ now: new Date(now.getTime() + 86_400_000), env: e })).res.status).toBe(201);
  });

  it("BROWSER_KEYS_PER_DAY=0 switches free browser keys off", async () => {
    const before = await snapshot();
    const r = await mint({ now: freshDay(), env: makeEnv({ BROWSER_KEYS_PER_DAY: "0" }) });
    expect(r.json.error.code).toBe("candles_paused");
    expect(await snapshot()).toEqual(before);
  });
});

describe("the existing 1-per-network limit", () => {
  it("is counted as refused:network", async () => {
    const now = freshDay();
    const ip = newIp();
    expect((await mint({ now, ip })).res.status).toBe(201);
    const r = await mint({ now, ip });
    expect(r.json.error.code).toBe("quota_full");
    expect(await refused("network", now)).toBe(1);
  });
});

describe("GET /api/site device_mark", () => {
  const site = (cf?: Record<string, unknown>, e?: Env) => call("GET", "/api/site", undefined, { now: new Date(), cf, env: e });
  it("is true in the US and false in the EU, the UK and Switzerland under the default, and the reply is cached privately", async () => {
    const us = await site({ country: "US", isEUCountry: "0" });
    expect(us.json.device_mark).toBe(true);
    expect(us.res.headers.get("Cache-Control")).toBe("private, max-age=60");
    expect((await site({ country: "DE", isEUCountry: "1" })).json.device_mark).toBe(false);
    expect((await site({ country: "GB" })).json.device_mark).toBe(false);
    expect((await site({ country: "CH" })).json.device_mark).toBe(false);
    expect((await site({ country: "US" }, makeEnv({ DEVICE_MARK: "off" }))).json.device_mark).toBe(false);
    expect((await site({ country: "DE", isEUCountry: "1" }, makeEnv({ DEVICE_MARK: "all" }))).json.device_mark).toBe(true);
  });

  it("device_mark_ask: true only where the page must ask; device_mark stays false there", async () => {
    const ask = makeEnv({ DEVICE_MARK: "ask_eu" });
    for (const cf of [{ country: "DE", isEUCountry: "1" }, { country: "GB" }, { country: "CH" }, { country: "NO" }]) {
      const r = await site(cf, ask);
      expect([r.json.device_mark, r.json.device_mark_ask], cf.country).toEqual([false, true]);
      expect(r.res.headers.get("Cache-Control")).toBe("private, max-age=60");
    }
    for (const cf of [{ country: "US", isEUCountry: "0" }, undefined]) {
      const r = await site(cf, ask);
      expect([r.json.device_mark, r.json.device_mark_ask]).toEqual([true, false]);
    }
    const nonEu = await site({ country: "DE", isEUCountry: "1" }, makeEnv({ DEVICE_MARK: "non_eu" }));
    expect([nonEu.json.device_mark, nonEu.json.device_mark_ask]).toEqual([false, false]);
    const off = await site({ country: "DE", isEUCountry: "1" }, makeEnv({ DEVICE_MARK: "off" }));
    expect([off.json.device_mark, off.json.device_mark_ask]).toEqual([false, false]);
  });
});

describe("DEVICE_MARK=ask_eu: in the consent countries a free key needs a yes and the mark", () => {
  const ask = () => makeEnv({ DEVICE_MARK: "ask_eu" });
  const EU = { country: "FR", isEUCountry: "1" };
  const mintWith = (o: Opts & { mark?: string; consent?: unknown }) =>
    call("POST", "/api/keys/demo", {
      turnstile_token: "tok",
      ...(o.mark ? { device_mark: o.mark } : {}),
      ...(o.consent !== undefined ? { device_consent: o.consent } : {}),
    }, o);

  it("a yes (device_consent: true) with a mark stores the mark, and the per-mark limit applies to later mints", async () => {
    const now = freshDay();
    const mark = `d:${hex()}`;
    const e = ask();
    for (let i = 0; i < DEVICE_MARK_MAX_DESKTOP; i++) {
      const r = await mintWith({ now, mark, consent: true, cf: EU, env: e });
      expect(r.res.status, `key ${i + 1}`).toBe(201);
      expect((await originOf(r.json))?.mark).toBe(await originMark(env.IP_SALT, mark));
    }
    const before = await snapshot();
    const r = await mintWith({ now: new Date(now.getTime() + 86_400_000), mark, consent: true, cf: { country: "GB" }, env: e });
    expect(r.res.status).toBe(429);
    expect(r.json.error.code).toBe("candle_device");
    expect(await snapshot()).toEqual(before);
  });

  it("no yes, no free key: a mark without the flag, device_consent: false, a yes without a mark and a bare request are all candle_consent, and nothing is made", async () => {
    const now = freshDay();
    const mark = `d:${hex()}`;
    const e = ask();
    const before = await snapshot();
    const tries: { mark?: string; consent?: unknown; cf: Record<string, unknown> }[] = [
      { mark, cf: EU },
      { mark, consent: false, cf: EU },
      { consent: true, cf: EU },
      { consent: false, cf: { country: "GB" } },
      { cf: { country: "CH" } },
    ];
    for (const t of tries) {
      const r = await mintWith({ now, ...t, env: e });
      expect(r.res.status, JSON.stringify(t)).toBe(403);
      expect(r.json.error.code).toBe("candle_consent");
    }
    expect(await snapshot()).toEqual(before);
    // The same mark, never used above, still has its full allowance once the yes comes with it.
    expect((await mintWith({ now, mark, consent: true, cf: EU, env: e })).res.status).toBe(201);
  });

  it("device_consent that is not a boolean is invalid_input, and makes nothing", async () => {
    const before = await snapshot();
    for (const bad of ["true", 1, null]) {
      const r = await mintWith({ now: freshDay(), mark: `d:${hex()}`, consent: bad, cf: EU, env: ask() });
      expect(r.res.status).toBe(400);
      expect(r.json.error.code).toBe("invalid_input");
    }
    expect(await snapshot()).toEqual(before);
  });

  it("non_eu in a consent country ignores the consent flag: mark NULL", async () => {
    const now = freshDay();
    const mark = `d:${hex()}`;
    for (const e of [makeEnv({ DEVICE_MARK: "non_eu" }), makeEnv()]) {
      for (let i = 0; i < DEVICE_MARK_MAX_DESKTOP + 1; i++) {
        const r = await mintWith({ now, mark, consent: true, cf: EU, env: e });
        expect(r.res.status, `key ${i + 1}`).toBe(201);
        expect((await originOf(r.json))?.mark).toBeNull();
      }
    }
  });

  it("outside the consent countries nothing changed: a mark without device_consent is stored and limited", async () => {
    const now = freshDay();
    const mark = `d:${hex()}`;
    const e = ask();
    for (let i = 0; i < DEVICE_MARK_MAX_DESKTOP; i++) {
      const r = await mintWith({ now, mark, cf: { country: "US", isEUCountry: "0" }, env: e });
      expect(r.res.status, `key ${i + 1}`).toBe(201);
      expect((await originOf(r.json))?.mark).toBe(await originMark(env.IP_SALT, mark));
    }
    expect((await mintWith({ now, mark, cf: { country: "US" }, env: e })).json.error.code).toBe("candle_device");
  });
});
