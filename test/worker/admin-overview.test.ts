// GET /api/admin/overview through the Worker's own fetch(): the founder's overview of every soul.
// Closed without the right secret (missing, wrong, too short, none set: one and the same admin_only), rate-limited
// before the secret is read, read-only, no soul text, question, answer, key, key hash, IP hash or payout address in
// the reply, totals that match the database, paging that walks every soul once, and strict query checks.
// The admin secret and keys are generated at runtime. Seeds are written straight into D1.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { generateKey } from "../../src/keys/codec.ts";
import { hasherFromEnv, hashIp } from "../../src/keys/hash.ts";
import { apiKeyInsert, soulKeyInsert } from "../../src/keys/store.ts";
import { utcDay } from "../../src/keys/quota.ts";
import { setSink } from "../../src/log/redact.ts";
import { OVERVIEW_STATEMENTS } from "../../src/api/admin-overview.ts";
import { countRows } from "./helpers/db.ts";

const db = env.DB;
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
const SECRET = `adm-${crypto.randomUUID()}-${crypto.randomUUID()}`;
const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The route's clock in every test: 2026-11-15 12:00 UTC. */
const NOW = Date.UTC(2026, 10, 15, 12, 0, 0);
const IP = "203.0.113.77";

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

function limiter(pass = true): RateLimit & { keys: string[] } {
  const keys: string[] = [];
  return {
    keys,
    async limit({ key }) {
      keys.push(key);
      return { success: pass };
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
    ADMIN_SECRET: SECRET,
    ASSETS: { fetch: async () => new Response("asset") },
    RL_IP: limiter(),
    RL_KEY: limiter(false),
    RL_MINT: limiter(false),
    RL_UP: limiter(false),
    ...BASE_ENV,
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

interface Got {
  status: number;
  text: string;
  json: any;
  headers: Headers;
}

async function get(path: string, o: { auth?: string | null; env?: Env; method?: string } = {}): Promise<Got> {
  const worker = createWorker({ now: () => NOW });
  const headers = new Headers({ "CF-Connecting-IP": IP });
  const auth = o.auth === undefined ? `Bearer ${SECRET}` : o.auth;
  if (auth !== null) headers.set("Authorization", auth);
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const res = await worker.fetch(new Request(`https://example.test${path}`, { method: o.method ?? "GET", headers }), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, text, json, headers: res.headers };
}

// ---------------------------------------------------------------------------------------------------------------
// Seeds, written straight into D1
// ---------------------------------------------------------------------------------------------------------------

interface SoulSeed {
  name?: string | null;
  domain?: string | null;
  tags?: string;
  summary?: string | null;
  status: "draft" | "listed" | "deleting" | "deleted";
  public?: 0 | 1;
  is_demo?: 0 | 1;
  is_test?: 0 | 1;
  verification?: "unverified" | "verified";
  created_at: number;
  updated_at?: number;
  price?: number;
  balance?: number;
  counters?: { paid?: number; free?: number; buyers?: number; rating_sum?: number; rating_count?: number };
  live?: { bytes: number; quality: number | null; bodies: string[]; title?: string; loadWhen?: string; intake?: string; check?: string };
  look?: boolean;
}

async function seedSoul(s: SoulSeed): Promise<{ id: string; slug: string }> {
  const id = `soul_ov${uid()}`;
  const slug = `ov-${uid()}`;
  const bal = `seller:${id}`;
  const c = s.counters ?? {};
  const stmts: D1PreparedStatement[] = [
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', ?, ?)").bind(bal, s.balance ?? 0, s.created_at),
    db
      .prepare(
        `INSERT INTO souls (id, slug, name, domain, tags, summary, status, verification, is_demo, is_test, public, price_micro, live_version,
           seller_balance_id, nonce, paid_answers_count, free_tastes_count, paying_buyers, rating_sum, rating_count, look_rev, look_type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'abc123abc123', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        slug,
        s.name === undefined ? `Soul ${slug}` : s.name,
        s.domain === undefined ? "lighting" : s.domain,
        s.tags ?? "[]",
        s.summary ?? null,
        s.status,
        s.verification ?? "unverified",
        s.is_demo ?? 0,
        s.is_test ?? 0,
        s.public ?? 0,
        s.price ?? 50000,
        s.live ? 1 : null,
        bal,
        c.paid ?? 0,
        c.free ?? 0,
        c.buyers ?? 0,
        c.rating_sum ?? 0,
        c.rating_count ?? 0,
        s.look ? 3 : null,
        s.look ? "png" : null,
        s.created_at,
        s.updated_at ?? s.created_at
      )
  ];
  if (s.live) {
    const l = s.live;
    stmts.push(
      db
        .prepare(
          `INSERT INTO soul_versions (soul_id, version, state, r2_key, bytes, chunk_count, est_tokens, sha256, intake_json, chunk_hashes, check_json, quality_score, created_at, published_at)
           VALUES (?, 1, 'live', ?, ?, ?, 100, ?, ?, '{}', ?, ?, ?, ?)`
        )
        .bind(id, `souls/${id}/1.md`, l.bytes, l.bodies.length, "0".repeat(64), l.intake ?? "[]", l.check ?? null, l.quality, s.created_at, s.created_at)
    );
    l.bodies.forEach((body, i) =>
      stmts.push(
        db
          .prepare(
            `INSERT INTO soul_chunks (soul_id, version, chunk_id, section, title, load_when, applies_to, words, est_tokens, hash, start_line, end_line, body)
             VALUES (?, 1, ?, 'topic', ?, ?, '', 10, 20, ?, ?, ?, ?)`
          )
          .bind(id, `topic.c${i}`, l.title ?? `Topic ${i}`, l.loadWhen ?? "a question about light", `h${i}`, i * 10 + 1, i * 10 + 9, body)
      )
    );
  }
  await db.batch(stmts);
  return { id, slug };
}

interface AnswerSeed {
  status: "pending" | "answered" | "not_covered" | "needs_context" | "refused" | "withdrawn" | "failed" | "awaiting_settlement" | "unpaid";
  funding?: "paid" | "free" | "x402";
  at: number;
  question?: string;
  context?: string;
  answer?: string;
  keyId?: string;
}

async function seedAnswer(soulId: string, a: AnswerSeed): Promise<string> {
  const id = `ans_ov${uid()}`;
  const funding = a.funding ?? "paid";
  const answered = a.status === "answered";
  const seller = answered ? (funding === "free" ? 0 : 35000) : null;
  const house = answered ? (funding === "free" ? 0 : 15000) : null;
  await db
    .prepare(
      `INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, seller_micro, house_micro, funding,
         question, context, answer, created_at, settled_at)
       VALUES (?, ?, 1, ?, ?, ?, 'web', ?, 50000, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      soulId,
      funding === "x402" ? "x402" : "credit",
      a.keyId ?? null,
      crypto.randomUUID(),
      a.status,
      seller,
      house,
      funding,
      a.question ?? null,
      a.context ?? null,
      a.answer ?? null,
      a.at,
      a.status === "pending" ? null : a.at + 1000
    )
    .run();
  return id;
}

const one = async <T>(sql: string, ...binds: unknown[]): Promise<T> => (await db.prepare(sql).bind(...binds).first<T>())!;

/** Every table's row count, and the full content of the tables a stray write would most likely touch. */
async function snapshot(): Promise<Record<string, unknown>> {
  const names = (
    await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND substr(name, 1, 7) <> 'sqlite_' AND substr(name, 1, 4) <> '_cf_' ORDER BY name")
      .all<{ name: string }>()
  ).results.map((r) => r.name);
  const out: Record<string, unknown> = {};
  for (const t of names) out[`count:${t}`] = await countRows(db, t);
  for (const t of ["souls", "soul_versions", "balances", "postings", "ledger_entries", "answers", "ratings", "api_keys", "soul_keys", "quotas", "stats", "spend_months", "payout_methods"]) {
    out[`rows:${t}`] = (await db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()).results;
  }
  out.r2 = (await env.SOULS.list()).objects.length;
  return out;
}

const SOUL_KEYS = [
  "soul_id", "slug", "name", "domain", "tags", "status", "public", "is_demo", "is_test", "verification", "created_at", "updated_at",
  "live_version", "sections", "bytes", "quality_score", "price_micro", "paid_answers", "free_answers", "paying_buyers",
  "rating_average", "rating_count", "balance_micro", "lifetime_earned_micro", "last_answer_at",
  "not_covered_30d", "needs_context_30d", "refused_30d", "has_payout_address", "has_look"
].sort();
const OUTCOME_KEYS = ["answered_paid", "answered_free", "not_covered", "needs_context", "refused", "failed", "other"].sort();

const byId = (g: Got, id: string) => (g.json.souls as any[]).find((s) => s.soul_id === id);

// ---------------------------------------------------------------------------------------------------------------

describe("GET /api/admin/overview", () => {
  it("is closed without the right secret: one admin_only reply for every way in, no hint whether a secret is set", async () => {
    const SHORT = "s".repeat(31);
    const cases: Array<[string, Got]> = [
      ["no Authorization", await get("/api/admin/overview", { auth: null })],
      ["wrong secret", await get("/api/admin/overview", { auth: `Bearer ${SECRET}x` })],
      ["secret minus its last character", await get("/api/admin/overview", { auth: `Bearer ${SECRET.slice(0, -1)}` })],
      ["secret without Bearer", await get("/api/admin/overview", { auth: SECRET })],
      ["Basic scheme", await get("/api/admin/overview", { auth: `Basic ${SECRET}` })],
      ["empty bearer", await get("/api/admin/overview", { auth: "Bearer " })],
      ["31-character secret configured, sent exactly", await get("/api/admin/overview", { env: makeEnv({ ADMIN_SECRET: SHORT }), auth: `Bearer ${SHORT}` })],
      ["no secret configured", await get("/api/admin/overview", { env: makeEnv({ ADMIN_SECRET: undefined }) })],
      ["empty secret configured", await get("/api/admin/overview", { env: makeEnv({ ADMIN_SECRET: "" }), auth: "Bearer x" })],
      ["wrong secret with a query", await get("/api/admin/overview?limit=1", { auth: `Bearer ${SECRET}z` })]
    ];
    const first = cases[0]![1].text;
    for (const [name, r] of cases) {
      expect(r.status, name).toBe(401);
      expect(r.json?.error?.code, name).toBe("admin_only");
      expect(r.text, name).toBe(first);
      expect(r.headers.get("Cache-Control"), name).toBe("no-store");
      expect(r.text.includes(SECRET.slice(4, 20)), name).toBe(false);
      expect(r.json.souls, name).toBeUndefined();
    }
    // A secret of exactly 32 characters is long enough.
    const LONG = "b".repeat(32);
    const ok = await get("/api/admin/overview?limit=1", { env: makeEnv({ ADMIN_SECRET: LONG }), auth: `Bearer ${LONG}` });
    expect(ok.status).toBe(200);
    expect(logged.some((l) => l.includes(SECRET) || l.includes(LONG))).toBe(false);
  });

  it("runs the per-IP limiter before the secret, keyed by the IP hash, and answers rate_limited when it says stop", async () => {
    for (const auth of [`Bearer ${SECRET}`, `Bearer ${SECRET}x`, null]) {
      const rl = limiter(false);
      const r = await get("/api/admin/overview", { auth, env: makeEnv({ RL_IP: rl }) });
      expect(r.status).toBe(429);
      expect(r.json.error.code).toBe("rate_limited");
      expect(r.headers.get("Retry-After")).toBe("60");
      expect(r.headers.get("Cache-Control")).toBe("no-store");
      expect(rl.keys).toHaveLength(1);
      expect(rl.keys[0]).toBe(await hashIp(env.IP_SALT, IP, new Date(NOW)));
    }
    const rl = limiter(true);
    expect((await get("/api/admin/overview", { env: makeEnv({ RL_IP: rl }) })).status).toBe(200);
    expect(rl.keys).toHaveLength(1);
  });

  it("answers 200 with the documented shape, no-store and the security headers", async () => {
    await seedSoul({ status: "listed", public: 1, created_at: NOW - 5 * DAY, live: { bytes: 900, quality: 70, bodies: ["plain words"] } });
    const r = await get("/api/admin/overview");
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(r.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    for (const h of ["content-security-policy", "referrer-policy", "x-content-type-options", "permissions-policy", "cross-origin-opener-policy"]) {
      expect(r.headers.has(h), h).toBe(true);
    }
    expect(r.headers.has("Access-Control-Allow-Origin")).toBe(false);
    const j = r.json;
    expect(Object.keys(j).sort()).toEqual(["generated_at", "page", "souls", "totals"]);
    expect(j.generated_at).toBe(NOW);
    expect(Object.keys(j.totals).sort()).toEqual(["answers", "free_keys", "model_spend", "paid", "souls"]);
    expect(Object.keys(j.totals.souls).sort()).toEqual(["all", "by_status", "demo", "private", "public", "test"]);
    expect(Object.keys(j.totals.souls.by_status).sort()).toEqual(["deleted", "deleting", "draft", "listed"]);
    expect(Object.keys(j.totals.answers).sort()).toEqual(["last_24h", "last_7d"]);
    expect(Object.keys(j.totals.answers.last_24h).sort()).toEqual(OUTCOME_KEYS);
    expect(Object.keys(j.totals.answers.last_7d).sort()).toEqual(OUTCOME_KEYS);
    expect(Object.keys(j.totals.free_keys).sort()).toEqual(["given_out", "left"]);
    expect(Object.keys(j.totals.paid).sort()).toEqual(["free_answers", "paid_answers", "paid_to_souls_micro"]);
    expect(Object.keys(j.totals.model_spend).sort()).toEqual(["cap_nusd", "month", "reserved_nusd", "spent_nusd"]);
    expect(j.totals.model_spend.month).toBe("2026-11");
    expect(Object.keys(j.page).sort()).toEqual(["before", "limit", "next_before", "status"]);
    expect(j.page).toMatchObject({ limit: 50, status: null, before: null });
    expect(j.souls.length).toBeGreaterThan(0);
    expect(j.souls.length).toBeLessThanOrEqual(50);
    for (const s of j.souls) expect(Object.keys(s).sort()).toEqual(SOUL_KEYS);
    expect(OVERVIEW_STATEMENTS).toBe(2);
  });

  it("never sends soul text, a question, a context, an answer, a rating note, a key, a key hash, an IP hash or a payout address", async () => {
    const mark = (what: string) => `planted${what}${uid()}`;
    const P = {
      body: mark("body"),
      title: mark("title"),
      loadWhen: mark("loadwhen"),
      summary: mark("summary"),
      intake: mark("intake"),
      check: mark("check"),
      question: mark("question"),
      context: mark("context"),
      answer: mark("answer"),
      note: mark("note")
    };
    const soul = await seedSoul({
      name: "The Planted Room",
      summary: P.summary,
      status: "listed",
      public: 1,
      created_at: NOW - 2 * DAY,
      live: { bytes: 1234, quality: 77, bodies: [`${P.body} one`, `${P.body} two`], title: P.title, loadWhen: P.loadWhen, intake: JSON.stringify([{ name: P.intake }]), check: JSON.stringify({ summary: P.check }) }
    });
    // A real API key and a soul key, stored as hashes, as the mint and the upload store them.
    const apiKey = generateKey("sak");
    const keyId = `key_ov${uid()}`;
    await db.batch([
      db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(`buyer:${keyId}`, NOW),
      (await apiKeyInsert(db as never, hasher, { keyId, balanceId: `buyer:${keyId}`, kind: "standard", canonicalKey: apiKey, now: NOW })) as never
    ]);
    const soulKey = generateKey("ssk");
    await ((await soulKeyInsert(db as never, hasher, soul.id, soulKey, NOW)) as unknown as D1PreparedStatement).run();
    const apiHash = (await one<{ h: string }>("SELECT key_hash AS h FROM api_keys WHERE id = ?", keyId)).h;
    const soulHash = (await one<{ h: string }>("SELECT key_hash AS h FROM soul_keys WHERE soul_id = ?", soul.id)).h;
    // An answer with text, and a rating with a note.
    const ans = await seedAnswer(soul.id, { status: "answered", at: NOW - HOUR, keyId, question: P.question, context: JSON.stringify({ app: P.context }), answer: JSON.stringify({ text: P.answer }) });
    await db.prepare("INSERT INTO ratings (answer_id, score, note, created_at) VALUES (?, 5, ?, ?)").bind(ans, P.note, NOW).run();
    // The IP hash of a mint quota, and of this very request.
    const ipHash = await hashIp(env.IP_SALT, IP, new Date(NOW));
    await db.prepare("INSERT OR IGNORE INTO quotas (bucket, day, count, max) VALUES (?, ?, 1, 1)").bind(`mint:${ipHash}`, utcDay(new Date(NOW))).run();
    const address = "0x" + "ab12".repeat(10);
    await db.prepare("INSERT INTO payout_methods (soul_id, kind, address, active_from, created_at) VALUES (?, 'usdc_base', ?, ?, ?)").bind(soul.id, address, NOW, NOW).run();

    const edge = NOW - 2 * DAY + 1;
    for (const [path, holdsIt] of [
      [`/api/admin/overview?limit=200&before=${edge}`, true],
      [`/api/admin/overview?status=listed&before=${edge}&limit=5`, true],
      ["/api/admin/overview?limit=200", false]
    ] as const) {
      const r = await get(path);
      expect(r.status).toBe(200);
      if (holdsIt) {
        expect(byId(r, soul.id), path).toMatchObject({ name: "The Planted Room", sections: 2, bytes: 1234, quality_score: 77, has_payout_address: true });
      }
      const text = r.text.toLowerCase();
      for (const [what, v] of Object.entries(P)) expect(text.includes(v.toLowerCase()), what).toBe(false);
      for (const [what, v] of Object.entries({ apiKey, soulKey, apiHash, soulHash, ipHash, address, keyId, ans, secret: SECRET })) {
        expect(text.includes(v.toLowerCase()), what).toBe(false);
      }
      expect(text.includes("ab12ab12")).toBe(false);
      expect(/sak_|ssk_/.test(r.text)).toBe(false);
      // No field that could carry text, a key or an address.
      expect(/"(question|context|answer|summary|body|note|title|load_when|key_hash|api_key|soul_key|ip_hash|address|payout_address|seller_balance_id|nonce|r2_key)":/.test(r.text)).toBe(false);
    }
    expect(logged).toEqual([]);
  });

  it("totals match the database and move by exactly what was seeded; a soul's row counts its own answers", async () => {
    const MONTH = "2026-11";
    await db.prepare("INSERT OR IGNORE INTO spend_months (month, cap_nusd) VALUES (?, 200000000000)").bind(MONTH).run();
    const before = (await get("/api/admin/overview?limit=1")).json.totals;

    // Six souls: every status, public and private, a demo and a test soul.
    const at = NOW - 6 * DAY;
    await seedSoul({ status: "draft", tags: "{not json", created_at: at });
    await seedSoul({ status: "listed", public: 1, is_demo: 1, created_at: at + 1 });
    await seedSoul({ status: "listed", public: 1, is_test: 1, created_at: at + 2 });
    await seedSoul({ status: "deleting", created_at: at + 3 });
    await seedSoul({ status: "deleted", name: null, domain: null, created_at: at + 4 });
    const f = await seedSoul({
      name: "The Busy Room",
      domain: "interiors",
      tags: JSON.stringify(["velvet", "light"]),
      status: "listed",
      public: 1,
      verification: "verified",
      created_at: at + 5,
      updated_at: at + 50,
      price: 60000,
      balance: 105000,
      counters: { paid: 4, free: 1, buyers: 2, rating_sum: 9, rating_count: 2 },
      live: { bytes: 4321, quality: 82, bodies: ["a", "b", "c"] },
      look: true
    });
    await db.prepare("INSERT INTO payout_methods (soul_id, kind, address, active_from, created_at) VALUES (?, 'usdc_base', ?, ?, ?)").bind(f.id, "0x" + "cd34".repeat(10), NOW, NOW).run();

    // Answers by outcome and age. Ages are from created_at; 24 hours ago exactly is inside the day.
    const A = (status: AnswerSeed["status"], ago: number, funding: AnswerSeed["funding"] = "paid") => seedAnswer(f.id, { status, funding, at: NOW - ago });
    await A("answered", HOUR);
    await A("answered", 2 * HOUR, "x402");
    await A("answered", 3 * HOUR, "free");
    await A("not_covered", 4 * HOUR);
    await A("needs_context", 5 * HOUR);
    await A("refused", 6 * HOUR);
    await A("failed", 7 * HOUR);
    await A("pending", 8 * HOUR);
    await A("failed", DAY);
    await A("failed", DAY + 1);
    await A("answered", 3 * DAY);
    await A("not_covered", 3 * DAY);
    await A("refused", 10 * DAY);
    await A("not_covered", 40 * DAY);
    await A("answered", 40 * DAY);

    // One more free key given out (a grant posting), and a posting that is not a grant.
    await db.prepare("INSERT INTO postings (id, kind, answer_id, created_at) VALUES (?, 'grant', NULL, ?)").bind(`grant:key_ov${uid()}`, NOW).run();
    await db.prepare("INSERT INTO postings (id, kind, answer_id, created_at) VALUES (?, 'hold', NULL, ?)").bind(`hold:ans_ov${uid()}`, NOW).run();
    await db.prepare("UPDATE stats SET paid_answers = paid_answers + 2, free_tastes = free_tastes + 1, paid_to_souls_micro = paid_to_souls_micro + 70000 WHERE id = 1").run();
    await db.prepare("UPDATE spend_months SET spent_nusd = spent_nusd + 1234, reserved_nusd = reserved_nusd + 55 WHERE month = ?").bind(MONTH).run();

    // `before` just after the newest seed, so the six seeds open the page whatever else the database holds.
    const r = await get(`/api/admin/overview?limit=200&before=${at + 6}`);
    expect(r.status).toBe(200);
    expect(r.json.souls.slice(0, 6).map((x: any) => x.created_at)).toEqual([at + 5, at + 4, at + 3, at + 2, at + 1, at]);
    const t = r.json.totals;

    // Deltas: exactly the seeds.
    expect(t.souls.all - before.souls.all).toBe(6);
    expect({
      draft: t.souls.by_status.draft - before.souls.by_status.draft,
      listed: t.souls.by_status.listed - before.souls.by_status.listed,
      deleting: t.souls.by_status.deleting - before.souls.by_status.deleting,
      deleted: t.souls.by_status.deleted - before.souls.by_status.deleted
    }).toEqual({ draft: 1, listed: 3, deleting: 1, deleted: 1 });
    expect(t.souls.public - before.souls.public).toBe(3);
    expect(t.souls.private - before.souls.private).toBe(3);
    expect(t.souls.demo - before.souls.demo).toBe(1);
    expect(t.souls.test - before.souls.test).toBe(1);
    const delta = (w: "last_24h" | "last_7d") => Object.fromEntries(OUTCOME_KEYS.map((k) => [k, t.answers[w][k] - before.answers[w][k]]));
    expect(delta("last_24h")).toEqual({ answered_paid: 2, answered_free: 1, not_covered: 1, needs_context: 1, refused: 1, failed: 2, other: 1 });
    expect(delta("last_7d")).toEqual({ answered_paid: 3, answered_free: 1, not_covered: 2, needs_context: 1, refused: 1, failed: 3, other: 1 });
    expect(t.free_keys.given_out - before.free_keys.given_out).toBe(1);
    expect(t.paid.paid_answers - before.paid.paid_answers).toBe(2);
    expect(t.paid.free_answers - before.paid.free_answers).toBe(1);
    expect(t.paid.paid_to_souls_micro - before.paid.paid_to_souls_micro).toBe(70000);
    expect(t.model_spend.spent_nusd - before.model_spend.spent_nusd).toBe(1234);
    expect(t.model_spend.reserved_nusd - before.model_spend.reserved_nusd).toBe(55);

    // Absolute: the same numbers read straight from the tables.
    const s = await one<any>(
      "SELECT COUNT(*) AS n, SUM(status = 'draft') AS d, SUM(status = 'listed') AS l, SUM(status = 'deleting') AS g, SUM(status = 'deleted') AS x, SUM(public) AS p, SUM(is_demo) AS demo, SUM(is_test) AS test FROM souls"
    );
    expect(t.souls).toEqual({ all: s.n, by_status: { draft: s.d, listed: s.l, deleting: s.g, deleted: s.x }, public: s.p, private: s.n - s.p, demo: s.demo, test: s.test });
    const promo = (await one<{ a: number }>("SELECT amount AS a FROM balances WHERE id = 'promo'")).a;
    expect(t.free_keys.left).toBe(Math.floor(promo / 1_000_000));
    expect(t.free_keys.given_out).toBe((await one<{ n: number }>("SELECT COUNT(*) AS n FROM postings WHERE kind = 'grant'")).n);
    expect(t.paid).toEqual(await one("SELECT paid_answers, free_tastes AS free_answers, paid_to_souls_micro FROM stats WHERE id = 1"));
    expect(t.model_spend).toEqual({ month: MONTH, ...(await one<object>("SELECT spent_nusd, reserved_nusd, cap_nusd FROM spend_months WHERE month = ?", MONTH)) });
    const a24 = await one<{ n: number }>("SELECT COUNT(*) AS n FROM answers WHERE created_at >= ?", NOW - DAY);
    expect(Object.values(t.answers.last_24h as Record<string, number>).reduce((x, y) => x + y, 0)).toBe(a24.n);

    // The busy soul's own row.
    expect(byId(r, f.id)).toEqual({
      soul_id: f.id,
      slug: f.slug,
      name: "The Busy Room",
      domain: "interiors",
      tags: ["velvet", "light"],
      status: "listed",
      public: true,
      is_demo: false,
      is_test: false,
      verification: "verified",
      created_at: at + 5,
      updated_at: at + 50,
      live_version: 1,
      sections: 3,
      bytes: 4321,
      quality_score: 82,
      price_micro: 60000,
      paid_answers: 4,
      free_answers: 1,
      paying_buyers: 2,
      rating_average: 4.5,
      rating_count: 2,
      balance_micro: 105000,
      lifetime_earned_micro: 4 * 35000,
      last_answer_at: NOW - HOUR + 1000,
      not_covered_30d: 2,
      needs_context_30d: 1,
      refused_30d: 2,
      has_payout_address: true,
      has_look: true
    });
    // A draft has no live version; a broken tags column reads as no tags; no picture, no address.
    const draft = (r.json.souls as any[]).find((x) => x.created_at === at && x.status === "draft");
    expect(draft).toMatchObject({ live_version: null, sections: null, bytes: null, quality_score: null, tags: [], has_look: false, has_payout_address: false, rating_average: null, last_answer_at: null, lifetime_earned_micro: 0 });
  });

  it("shows a deleted soul as a tombstone: status deleted, no name, no live version, its balance and counts kept", async () => {
    const t = await seedSoul({
      name: null,
      domain: null,
      tags: "[]",
      status: "deleted",
      public: 0,
      created_at: NOW - 3 * DAY,
      updated_at: NOW - DAY,
      balance: 70000,
      counters: { paid: 2, buyers: 1 }
    });
    await seedAnswer(t.id, { status: "answered", at: NOW - 4 * DAY });
    await seedAnswer(t.id, { status: "refused", at: NOW - 4 * DAY });
    const edge = NOW - 3 * DAY + 1;
    for (const path of [`/api/admin/overview?limit=200&before=${edge}`, `/api/admin/overview?status=deleted&limit=200&before=${edge}`]) {
      const r = await get(path);
      expect(r.status).toBe(200);
      expect(byId(r, t.id), path).toMatchObject({
        status: "deleted",
        name: null,
        domain: null,
        tags: [],
        public: false,
        live_version: null,
        sections: null,
        bytes: null,
        quality_score: null,
        balance_micro: 70000,
        lifetime_earned_micro: 35000,
        paid_answers: 2,
        paying_buyers: 1,
        refused_30d: 1,
        updated_at: NOW - DAY
      });
    }
  });

  it("filters by status from the fixed list", async () => {
    const d = await seedSoul({ status: "draft", created_at: NOW - 2 * HOUR });
    const x = await seedSoul({ status: "deleted", name: null, created_at: NOW - 2 * HOUR + 1 });
    for (const status of ["draft", "listed", "deleting", "deleted"] as const) {
      const r = await get(`/api/admin/overview?status=${status}&limit=200`);
      expect(r.status).toBe(200);
      expect(r.json.page.status).toBe(status);
      for (const s of r.json.souls) expect(s.status).toBe(status);
      const n = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM souls WHERE status = ?", status)).n;
      expect(r.json.souls.length).toBe(Math.min(n, 200));
    }
    const edge = NOW - 2 * HOUR + 2;
    const drafts = await get(`/api/admin/overview?status=draft&limit=200&before=${edge}`);
    expect(byId(drafts, d.id)).toBeDefined();
    expect(byId(drafts, x.id)).toBeUndefined();
    expect(byId(await get(`/api/admin/overview?status=deleted&limit=200&before=${edge}`), x.id)).toBeDefined();
  });

  it("pages newest first: limit and before walk every soul exactly once, in the database's order, and the last page says so", async () => {
    const BASE = 9_000_000_000_000;
    const mine: string[] = [];
    for (let i = 1; i <= 5; i++) mine.push((await seedSoul({ status: "listed", created_at: BASE + i })).id);
    mine.reverse();

    const p1 = await get(`/api/admin/overview?limit=2&before=${BASE + 6}`);
    expect(p1.status).toBe(200);
    expect(p1.json.souls.map((s: any) => s.soul_id)).toEqual(mine.slice(0, 2));
    expect(p1.json.page).toEqual({ limit: 2, status: null, before: BASE + 6, next_before: BASE + 4 });
    const p2 = await get(`/api/admin/overview?limit=2&before=${p1.json.page.next_before}`);
    expect(p2.json.souls.map((s: any) => s.soul_id)).toEqual(mine.slice(2, 4));

    // The whole walk equals the database's own order, with no repeat and no gap, and ends with next_before null.
    const want = (
      await db.prepare("SELECT id FROM souls WHERE created_at < ? ORDER BY created_at DESC, id DESC").bind(BASE + 6).all<{ id: string }>()
    ).results.map((x) => x.id);
    const seen: string[] = [];
    let before: number | null = BASE + 6;
    for (let guard = 0; before !== null && guard < 1000; guard++) {
      const r = await get(`/api/admin/overview?limit=3&before=${before}`);
      expect(r.status).toBe(200);
      seen.push(...r.json.souls.map((s: any) => s.soul_id));
      before = r.json.page.next_before;
    }
    expect(before).toBeNull();
    expect(seen).toEqual(want);
    expect(new Set(seen).size).toBe(seen.length);

    // Before the oldest soul there is nothing, and no next page.
    const none = await get("/api/admin/overview?before=1");
    expect(none.json.souls).toEqual([]);
    expect(none.json.page.next_before).toBeNull();
  });

  it("never splits souls that share a created_at across two pages", async () => {
    const T = 8_000_000_000_000;
    const ties = new Set<string>();
    for (let i = 0; i < 3; i++) ties.add((await seedSoul({ status: "listed", created_at: T })).id);
    const older = await seedSoul({ status: "listed", created_at: T - 1 });
    const p1 = await get(`/api/admin/overview?limit=2&before=${T + 1}`);
    const ids: string[] = p1.json.souls.map((s: any) => s.soul_id);
    expect(ids.length).toBe(3);
    expect(new Set(ids)).toEqual(ties);
    expect(p1.json.page.next_before).toBe(T);
    const p2 = await get(`/api/admin/overview?limit=2&before=${T}`);
    const ids2: string[] = p2.json.souls.map((s: any) => s.soul_id);
    expect(ids2[0]).toBe(older.id);
    for (const id of ids2) expect(ties.has(id)).toBe(false);
  });

  it("refuses a bad limit, before or status, an unknown or repeated field, with invalid_input and nothing else", async () => {
    const bad: Array<[string, string]> = [
      ["limit=0", "limit"],
      ["limit=201", "limit"],
      ["limit=-1", "limit"],
      ["limit=1.5", "limit"],
      ["limit=abc", "limit"],
      ["limit=", "limit"],
      ["limit=050", "limit"],
      ["limit=%201", "limit"],
      ["limit=1e2", "limit"],
      ["before=abc", "before"],
      ["before=-5", "before"],
      ["before=0", "before"],
      ["before=", "before"],
      ["before=1e12", "before"],
      ["before=9007199254740992", "before"],
      ["before=12345678901234567", "before"],
      ["status=Listed", "status"],
      ["status=gone", "status"],
      ["status=", "status"],
      ["status=listed%27%20OR%201%3D1--", "status"],
      ["status=listed%00", "status"],
      ["limit=5&limit=6", "limit"],
      ["status=draft&status=listed", "status"],
      ["secret=x", "(query)"],
      ["Limit=5", "(query)"],
      ["limit=5&x=1", "(query)"]
    ];
    for (const [q, field] of bad) {
      const r = await get(`/api/admin/overview?${q}`);
      expect(r.status, q).toBe(400);
      expect(r.json.error.code, q).toBe("invalid_input");
      expect(r.json.error.field, q).toBe(field);
      expect(r.json.souls, q).toBeUndefined();
      expect(r.headers.get("Cache-Control"), q).toBe("no-store");
    }
    // The edges that are fine.
    for (const q of ["limit=1", "limit=200", "before=1", "before=9007199254740991", "status=deleting", "limit=7&before=99&status=draft", ""]) {
      expect((await get(`/api/admin/overview?${q}`)).status, q).toBe(200);
    }
    // Without the secret a bad query still answers admin_only: nothing is checked before the secret.
    expect((await get("/api/admin/overview?limit=0", { auth: null })).json.error.code).toBe("admin_only");
  });

  it("writes nothing: every table's rows and the R2 bucket are the same before and after", async () => {
    const s = await seedSoul({ status: "listed", public: 1, created_at: NOW - DAY, live: { bytes: 10, quality: 50, bodies: ["x"] }, look: true });
    await seedAnswer(s.id, { status: "answered", at: NOW - HOUR, question: "q", answer: "a" });
    const before = await snapshot();
    for (const path of ["/api/admin/overview", "/api/admin/overview?limit=1&status=listed", "/api/admin/overview?before=5&limit=200", "/api/admin/overview?limit=0"]) {
      await get(path);
    }
    await get("/api/admin/overview", { auth: null });
    await get("/api/admin/overview", { env: makeEnv({ RL_IP: limiter(false) }) });
    // Other methods on the path are refused by the router.
    for (const method of ["POST", "PUT", "DELETE"]) {
      const r = await get("/api/admin/overview", { method });
      expect(r.status, method).toBe(405);
      expect(r.headers.get("Allow"), method).toBe("GET");
    }
    expect(await snapshot()).toEqual(before);
  });
});
