// GET /api/soul/stats through the Worker's own fetch(): how a soul is doing, for its owner.
// Closed without the soul's key (the same wrong_key as GET /api/soul/earnings), rate-limited before the key is read,
// exact counts in three windows (with their edges), per-chunk use from answers.chunk_ids, the soul's state, rating,
// stored check suggestions, ask_url, the payout hold, and no text, key, hash or address in the reply.
// Keys are generated at runtime. Seeds are written straight into D1.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { generateKey } from "../../src/keys/codec.ts";
import { hasherFromEnv, hashIp } from "../../src/keys/hash.ts";
import { soulKeyInsert } from "../../src/keys/store.ts";
import { SOUL_STATS_STATEMENTS } from "../../src/api/soul-stats.ts";

const db = env.DB;
const hasher = hasherFromEnv({ KEY_PEPPER: env.KEY_PEPPER } as never);
const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The route's clock in every test: 2026-11-15 12:00 UTC. */
const NOW = Date.UTC(2026, 10, 15, 12, 0, 0);
const IP = "203.0.113.78";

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
    ASSETS: { fetch: async () => new Response("asset") },
    RL_IP: limiter(),
    RL_KEY: limiter(false),
    RL_MINT: limiter(false),
    RL_UP: limiter(false),
    ...BASE_ENV,
    ...over
  } as unknown as Env;
}

interface Got {
  status: number;
  text: string;
  json: any;
  headers: Headers;
}

async function get(path: string, o: { auth?: string | null; env?: Env; origin?: string } = {}): Promise<Got> {
  const worker = createWorker({ now: () => NOW });
  const headers = new Headers({ "CF-Connecting-IP": IP });
  if (o.auth !== undefined && o.auth !== null) headers.set("Authorization", o.auth);
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const res = await worker.fetch(new Request(`${o.origin ?? "https://example.test"}${path}`, { headers }), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, text, json, headers: res.headers };
}

const stats = (key: string, o: { env?: Env; origin?: string } = {}) => get("/api/soul/stats", { auth: `Bearer ${key}`, ...o });

// ---------------------------------------------------------------------------------------------------------------
// Seeds, written straight into D1
// ---------------------------------------------------------------------------------------------------------------

interface ChunkSeed {
  id: string;
  title?: string;
  words?: number;
  body?: string;
}

interface SoulSeed {
  name?: string | null;
  slug?: string;
  status?: "draft" | "listed" | "deleting";
  verification?: "unverified" | "verified";
  price?: number;
  balance?: number;
  counters?: { paid?: number; free?: number; buyers?: number; rating_sum?: number; rating_count?: number };
  blocked?: boolean;
  hold?: boolean;
  /** The live version. Absent: no live version. */
  live?: { version?: number; quality?: number | null; check?: string | null; chunks: ChunkSeed[] };
  /** An older, superseded version (version 1) with its own chunks. */
  old?: ChunkSeed[];
}

async function seedSoul(s: SoulSeed = {}): Promise<{ id: string; slug: string; key: string }> {
  const id = `soul_st${uid()}`;
  const slug = s.slug ?? `st-${uid()}`;
  const bal = `seller:${id}`;
  const c = s.counters ?? {};
  const liveVersion = s.live ? (s.live.version ?? 1) : null;
  const stmts: D1PreparedStatement[] = [
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', ?, ?)").bind(bal, s.balance ?? 0, NOW - 60 * DAY),
    db
      .prepare(
        `INSERT INTO souls (id, slug, name, status, verification, price_micro, live_version, seller_balance_id, nonce,
           paid_answers_count, free_tastes_count, paying_buyers, rating_sum, rating_count, blocked_at, payout_hold_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'abc123abc123', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        slug,
        s.name === undefined ? `Soul ${slug}` : s.name,
        s.status ?? "listed",
        s.verification ?? "unverified",
        s.price ?? 50000,
        liveVersion,
        bal,
        c.paid ?? 0,
        c.free ?? 0,
        c.buyers ?? 0,
        c.rating_sum ?? 0,
        c.rating_count ?? 0,
        s.blocked ? NOW - DAY : null,
        s.hold ? NOW - DAY : null,
        NOW - 60 * DAY,
        NOW - 60 * DAY
      )
  ];
  const version = (v: number, state: "live" | "superseded", chunks: ChunkSeed[], quality: number | null, check: string | null) => {
    stmts.push(
      db
        .prepare(
          `INSERT INTO soul_versions (soul_id, version, state, r2_key, bytes, chunk_count, est_tokens, sha256, intake_json, chunk_hashes, check_json, quality_score, created_at, published_at)
           VALUES (?, ?, ?, ?, 1000, ?, 100, ?, '[]', '{}', ?, ?, ?, ?)`
        )
        .bind(id, v, state, `souls/${id}/v${v}.md`, chunks.length, "0".repeat(64), check, quality, NOW - 50 * DAY, NOW - 50 * DAY)
    );
    chunks.forEach((ch, i) =>
      stmts.push(
        db
          .prepare(
            `INSERT INTO soul_chunks (soul_id, version, chunk_id, section, title, load_when, applies_to, words, est_tokens, hash, start_line, end_line, body)
             VALUES (?, ?, ?, 'topic', ?, 'a question', '', ?, 20, ?, ?, ?, ?)`
          )
          .bind(id, v, ch.id, ch.title ?? `Title ${ch.id}`, ch.words ?? 10, `h${i}`, i * 10 + 1, i * 10 + 9, ch.body ?? `body of ${ch.id}`)
      )
    );
  };
  if (s.old) version(1, "superseded", s.old, 5, null);
  if (s.live) version(liveVersion!, "live", s.live.chunks, s.live.quality === undefined ? 7 : s.live.quality, s.live.check ?? null);
  const key = generateKey("ssk");
  stmts.push((await soulKeyInsert(db as never, hasher, id, key, NOW)) as unknown as D1PreparedStatement);
  await db.batch(stmts);
  return { id, slug, key };
}

interface AnswerSeed {
  status: "pending" | "answered" | "not_covered" | "needs_context" | "refused" | "withdrawn" | "failed" | "awaiting_settlement" | "unpaid";
  funding?: "paid" | "free" | "x402";
  at: number;
  chunks?: string[] | string;
  question?: string;
  context?: string;
  answer?: string;
}

async function seedAnswer(soulId: string, a: AnswerSeed): Promise<string> {
  const id = `ans_st${uid()}`;
  const funding = a.funding ?? "paid";
  const answered = a.status === "answered";
  const seller = answered ? (funding === "free" ? 0 : 35000) : null;
  const house = answered ? (funding === "free" ? 0 : 15000) : null;
  const chunkIds = typeof a.chunks === "string" ? a.chunks : JSON.stringify(a.chunks ?? []);
  await db
    .prepare(
      `INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, seller_micro, house_micro, funding,
         chunk_ids, question, context, answer, created_at, settled_at)
       VALUES (?, ?, 1, ?, NULL, ?, 'web', ?, 50000, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, soulId, funding === "x402" ? "x402" : "credit", crypto.randomUUID(), a.status, seller, house, funding, chunkIds, a.question ?? null, a.context ?? null, a.answer ?? null, a.at, a.status === "pending" ? null : a.at + 1000)
    .run();
  return id;
}

const REPLY_KEYS = [
  "soul_id", "slug", "name", "state", "verification", "version", "chunk_count", "price_micro", "quality_score", "ask_url",
  "totals", "rating", "last_7_days", "previous_7_days", "last_30_days", "chunks", "suggestions", "gap_topics", "earnings", "payouts_on_hold",
  "generated_at", "note"
].sort();

// ---------------------------------------------------------------------------------------------------------------

describe("GET /api/soul/stats", () => {
  it("is closed without the soul's key: the same wrong_key, status and body as GET /api/soul/earnings", async () => {
    const unknown = generateKey("ssk");
    const apiKey = generateKey("sak");
    const cases: Array<[string, string | null]> = [
      ["no Authorization", null],
      ["unknown soul key", `Bearer ${unknown}`],
      ["malformed key", "Bearer ssk_not-a-key"],
      ["garbage", "Bearer x"],
      ["an API key, not a soul key", `Bearer ${apiKey}`],
      ["Basic scheme", `Basic ${unknown}`],
      ["empty bearer", "Bearer "]
    ];
    for (const [name, auth] of cases) {
      const r = await get("/api/soul/stats", { auth });
      const e = await get("/api/soul/earnings", { auth });
      expect(e.json?.error?.code, name).toBe("wrong_key");
      expect(r.status, name).toBe(e.status);
      expect(r.text, name).toBe(e.text);
      expect(r.json.error.code, name).toBe("wrong_key");
      expect(r.headers.get("Cache-Control"), name).toBe("no-store");
      expect(r.json.soul_id, name).toBeUndefined();
    }
    expect((await get("/api/soul/stats", { auth: null })).status).toBe(401);
  });

  it("runs the per-IP limiter before the key, keyed by the IP hash, and answers rate_limited when it says stop", async () => {
    const s = await seedSoul({ live: { chunks: [{ id: "about" }] } });
    for (const auth of [`Bearer ${s.key}`, `Bearer ${generateKey("ssk")}`, null]) {
      const rl = limiter(false);
      const r = await get("/api/soul/stats", { auth, env: makeEnv({ RL_IP: rl }) });
      expect(r.status).toBe(429);
      expect(r.json.error.code).toBe("rate_limited");
      expect(r.headers.get("Cache-Control")).toBe("no-store");
      expect(rl.keys).toEqual([await hashIp(env.IP_SALT, IP, new Date(NOW))]);
    }
    const rl = limiter(true);
    expect((await stats(s.key, { env: makeEnv({ RL_IP: rl }) })).status).toBe(200);
    expect(rl.keys).toHaveLength(1);
  });

  it("answers 200 with the documented shape and exact counts in the three windows, edges included; another soul never counts", async () => {
    const s = await seedSoul({
      name: "The Night Window",
      verification: "verified",
      price: 60000,
      balance: 105000,
      counters: { paid: 12, free: 4, buyers: 3, rating_sum: 9, rating_count: 2 },
      live: { version: 3, quality: 9, chunks: [{ id: "about", title: "Who this soul is", words: 224 }, { id: "price.rush-jobs", title: "Rush jobs", words: 80 }] }
    });
    const other = await seedSoul({ live: { chunks: [{ id: "about" }] } });
    const A = (status: AnswerSeed["status"], at: number, funding: AnswerSeed["funding"] = "paid") => seedAnswer(s.id, { status, funding, at });

    // Last 7 days, [now - 7d, now].
    await A("answered", NOW);
    await A("answered", NOW - HOUR, "x402");
    await A("answered", NOW - 2 * HOUR, "free");
    await A("not_covered", NOW - 3 * HOUR);
    await A("needs_context", NOW - 4 * HOUR);
    await A("refused", NOW - 5 * HOUR);
    await A("failed", NOW - 6 * HOUR);
    await A("pending", NOW - 6 * HOUR);
    await A("withdrawn", NOW - 6 * HOUR);
    await A("awaiting_settlement", NOW - 6 * HOUR, "x402");
    await A("answered", NOW - 7 * DAY); // exactly 7 days: the last week
    // Previous 7 days, [now - 14d, now - 7d).
    await A("answered", NOW - 7 * DAY - 1);
    await A("not_covered", NOW - 10 * DAY);
    await A("refused", NOW - 14 * DAY); // exactly 14 days: the week before
    await A("answered", NOW - 14 * DAY, "free");
    // Only in the last 30 days, [now - 30d, now].
    await A("needs_context", NOW - 14 * DAY - 1);
    await A("answered", NOW - 20 * DAY);
    await A("answered", NOW - 30 * DAY, "free"); // exactly 30 days: inside
    // In no window.
    await A("refused", NOW - 30 * DAY - 1);
    await A("answered", NOW - 40 * DAY);
    await A("answered", NOW + 1);
    // Another soul's answers, of every kind, inside every window.
    for (const st of ["answered", "not_covered", "needs_context", "refused"] as const) {
      await seedAnswer(other.id, { status: st, at: NOW - HOUR, chunks: ["about"] });
      await seedAnswer(other.id, { status: st, at: NOW - 10 * DAY, funding: st === "answered" ? "free" : "paid" });
    }

    const r = await stats(s.key);
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(r.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    for (const h of ["content-security-policy", "referrer-policy", "x-content-type-options", "permissions-policy", "cross-origin-opener-policy"]) {
      expect(r.headers.has(h), h).toBe(true);
    }
    expect(Object.keys(r.json).sort()).toEqual(REPLY_KEYS);
    expect(r.json).toEqual({
      soul_id: s.id,
      slug: s.slug,
      name: "The Night Window",
      state: "live",
      verification: "verified",
      version: 3,
      chunk_count: 2,
      price_micro: 60000,
      quality_score: 9,
      ask_url: `https://example.test/summon?soul=${s.slug}`,
      totals: { paid_answers: 12, free_answers: 4, paying_buyers: 3 },
      rating: { average: 4.5, count: 2 },
      last_7_days: { paid_answers: 3, free_answers: 1, not_covered: 1, needs_context: 1, refused: 1 },
      previous_7_days: { paid_answers: 1, free_answers: 1, not_covered: 1, needs_context: 0, refused: 1 },
      last_30_days: { paid_answers: 5, free_answers: 3, not_covered: 2, needs_context: 2, refused: 2 },
      chunks: [
        { id: "about", title: "Who this soul is", words: 224, answers_30d: 0 },
        { id: "price.rush-jobs", title: "Rush jobs", words: 80, answers_30d: 0 }
      ],
      suggestions: [],
      gap_topics: [],
      // Every answered paid or x402 answer, at any time: 7 of them at 35000 each.
      earnings: { balance_micro: 105000, lifetime_micro: 7 * 35000 },
      payouts_on_hold: false,
      generated_at: NOW,
      note: "Questions are not stored. This view holds counts, and a short topic for each question the soul could not answer."
    });
    expect(SOUL_STATS_STATEMENTS).toBe(3);

    // The other soul sees only its own answers.
    const o = await stats(other.key);
    expect(o.json.soul_id).toBe(other.id);
    expect(o.json.last_7_days).toEqual({ paid_answers: 1, free_answers: 0, not_covered: 1, needs_context: 1, refused: 1 });
    expect(o.json.previous_7_days).toEqual({ paid_answers: 0, free_answers: 1, not_covered: 1, needs_context: 1, refused: 1 });
    expect(o.json.chunks).toEqual([{ id: "about", title: "Title about", words: 10, answers_30d: 1 }]);
    expect(o.json.earnings.lifetime_micro).toBe(35000);
  });

  it("lists the live version's chunks in file order, each with the answered answers of the last 30 days that drew from it", async () => {
    const s = await seedSoul({
      old: [{ id: "old.chunk" }, { id: "about" }],
      live: { version: 2, chunks: [{ id: "about", words: 224 }, { id: "price.rush-jobs", words: 80 }, { id: "light.night", words: 51 }, { id: "a.first-alphabetically" }] }
    });
    const other = await seedSoul({ live: { chunks: [{ id: "about" }] } });
    await seedAnswer(s.id, { status: "answered", at: NOW - HOUR, chunks: ["about", "light.night"] });
    await seedAnswer(s.id, { status: "answered", at: NOW - 2 * DAY, funding: "free", chunks: ["light.night", "light.night"] }); // once per answer
    await seedAnswer(s.id, { status: "answered", at: NOW - 30 * DAY, chunks: ["price.rush-jobs"] }); // exactly 30 days: counts
    await seedAnswer(s.id, { status: "answered", at: NOW - 30 * DAY - 1, chunks: ["about"] }); // older: no
    await seedAnswer(s.id, { status: "answered", at: NOW + 1, chunks: ["about"] }); // after now: no
    for (const st of ["not_covered", "needs_context", "refused", "failed", "pending", "withdrawn"] as const) {
      await seedAnswer(s.id, { status: st, at: NOW - HOUR, chunks: ["about", "price.rush-jobs"] }); // not answered: no
    }
    await seedAnswer(s.id, { status: "answered", at: NOW - HOUR, chunks: ["old.chunk", "gone.chunk"] }); // ids not in the live version
    await seedAnswer(s.id, { status: "answered", at: NOW - HOUR, chunks: "{not json" }); // unreadable: ignored, no error
    await seedAnswer(other.id, { status: "answered", at: NOW - HOUR, chunks: ["about", "light.night"] }); // another soul: no

    const r = await stats(s.key);
    expect(r.status).toBe(200);
    expect(r.json.version).toBe(2);
    expect(r.json.chunk_count).toBe(4);
    expect(r.json.chunks).toEqual([
      { id: "about", title: "Title about", words: 224, answers_30d: 1 },
      { id: "price.rush-jobs", title: "Title price.rush-jobs", words: 80, answers_30d: 1 },
      { id: "light.night", title: "Title light.night", words: 51, answers_30d: 2 },
      { id: "a.first-alphabetically", title: "Title a.first-alphabetically", words: 10, answers_30d: 0 }
    ]);
  });

  it("reads the state: live, blocked, draft; with no live version: no version, no chunks, no score, no suggestions", async () => {
    const check = JSON.stringify({ suggestions: [{ id: "about", kind: "split", text: "Split it." }] });
    const live = await seedSoul({ live: { chunks: [{ id: "about" }], check } });
    const blocked = await seedSoul({ blocked: true, live: { chunks: [{ id: "about" }], check } });
    const draft = await seedSoul({ status: "draft" });
    const draftWithVersion = await seedSoul({ status: "draft", old: [{ id: "about" }] });
    const listedNoLive = await seedSoul({ status: "listed" });

    expect((await stats(live.key)).json).toMatchObject({ state: "live", version: 1, chunk_count: 1, quality_score: 7 });
    expect((await stats(blocked.key)).json).toMatchObject({ state: "blocked", version: 1, chunk_count: 1, quality_score: 7 });
    expect((await stats(blocked.key)).json.suggestions).toHaveLength(1);
    for (const s of [draft, draftWithVersion, listedNoLive]) {
      const r = await stats(s.key);
      expect(r.status).toBe(200);
      expect(r.json).toMatchObject({ state: "draft", version: null, chunk_count: 0, quality_score: null, chunks: [], suggestions: [] });
    }
  });

  it("rating is null with no ratings and the mean to one decimal with some", async () => {
    const none = await seedSoul({ live: { chunks: [{ id: "about" }] } });
    expect((await stats(none.key)).json.rating).toEqual({ average: null, count: 0 });
    const some = await seedSoul({ counters: { rating_sum: 10, rating_count: 3 }, live: { chunks: [{ id: "about" }] } });
    expect((await stats(some.key)).json.rating).toEqual({ average: 3.3, count: 3 });
    const whole = await seedSoul({ counters: { rating_sum: 5, rating_count: 1 } });
    expect((await stats(whole.key)).json.rating).toEqual({ average: 5, count: 1 });
  });

  it("passes the stored check suggestions in the upload reply's shape, plain strings, capped; none for null or broken JSON", async () => {
    const long = "x".repeat(500);
    const check = JSON.stringify({
      quality: 9,
      tags: ["light"],
      summary: "about text",
      suggestions: [
        { id: "price.rush-jobs", kind: "load_when", text: "Load when the client asks for a job this week." },
        { id: "about", kind: "split", text: long },
        { id: 7, kind: "split", text: "an id that is not a string is skipped" },
        null,
        { id: "light.night", kind: "other", text: "an unknown kind keeps the id only" }
      ],
      intake: [],
      branches: []
    });
    const s = await seedSoul({ live: { chunks: [{ id: "about" }], check } });
    const r = await stats(s.key);
    expect(r.json.suggestions).toEqual([
      { chunk_id: "price.rush-jobs", load_when: "Load when the client asks for a job this week.", note: "" },
      { chunk_id: "about", load_when: "", note: "x".repeat(300) },
      { chunk_id: "light.night", load_when: "", note: "" }
    ]);

    // At most 20.
    const many = JSON.stringify({ suggestions: Array.from({ length: 25 }, (_, i) => ({ id: `c${i}`, kind: "load_when", text: `t${i}` })) });
    const m = await seedSoul({ live: { chunks: [{ id: "about" }], check: many } });
    const ms = (await stats(m.key)).json.suggestions;
    expect(ms).toHaveLength(20);
    expect(ms[19]).toEqual({ chunk_id: "c19", load_when: "t19", note: "" });

    for (const bad of [null, "{not json", "[]", '"a string"', JSON.stringify({ suggestions: "nope" }), JSON.stringify({})]) {
      const b = await seedSoul({ live: { chunks: [{ id: "about" }], check: bad } });
      const got = await stats(b.key);
      expect(got.status, String(bad)).toBe(200);
      expect(got.json.suggestions, String(bad)).toEqual([]);
    }
  });

  it("builds ask_url from SITE_URL, or from the request's origin when SITE_URL is empty; the slug is URL-encoded", async () => {
    const s = await seedSoul({ slug: `the-night-window-${uid()}`, live: { chunks: [{ id: "about" }] } });
    expect((await stats(s.key)).json.ask_url).toBe(`https://example.test/summon?soul=${s.slug}`);
    expect((await stats(s.key, { env: makeEnv({ SITE_URL: "https://sellyoursoul.example/" }), origin: "https://other.example" })).json.ask_url).toBe(
      `https://sellyoursoul.example/summon?soul=${s.slug}`
    );
    const empty = await stats(s.key, { env: makeEnv({ SITE_URL: "" }), origin: "https://origin.example" });
    expect(empty.status).toBe(200);
    expect(empty.json.ask_url).toBe(`https://origin.example/summon?soul=${s.slug}`);
    // A slug with characters a URL must escape (not one the upload makes today).
    const odd = await seedSoul({ slug: `odd slug&x=${uid()}` });
    expect((await stats(odd.key)).json.ask_url).toBe(`https://example.test/summon?soul=${encodeURIComponent(odd.slug)}`);
  });

  it("says whether payouts are on hold", async () => {
    const free = await seedSoul({ live: { chunks: [{ id: "about" }] } });
    const held = await seedSoul({ hold: true, live: { chunks: [{ id: "about" }] } });
    expect((await stats(free.key)).json.payouts_on_hold).toBe(false);
    expect((await stats(held.key)).json.payouts_on_hold).toBe(true);
  });

  it("never sends a question, a context, an answer, a chunk body, a key, a key hash, an IP hash or a payout address", async () => {
    const mark = (what: string) => `planted${what}${uid()}`;
    const P = { body: mark("body"), question: mark("question"), context: mark("context"), answer: mark("answer") };
    const s = await seedSoul({ live: { chunks: [{ id: "about", body: `${P.body} one` }, { id: "light.night", body: `${P.body} two` }] } });
    await seedAnswer(s.id, { status: "answered", at: NOW - HOUR, chunks: ["about"], question: P.question, context: JSON.stringify({ app: P.context }), answer: JSON.stringify({ text: P.answer }) });
    await seedAnswer(s.id, { status: "not_covered", at: NOW - HOUR, question: `${P.question} again` });
    const address = "0x" + "ef56".repeat(10);
    await db.prepare("INSERT INTO payout_methods (soul_id, kind, address, active_from, created_at) VALUES (?, 'usdc_base', ?, ?, ?)").bind(s.id, address, NOW, NOW).run();
    const keyHash = (await db.prepare("SELECT key_hash AS h FROM soul_keys WHERE soul_id = ?").bind(s.id).first<{ h: string }>())!.h;
    const ipHash = await hashIp(env.IP_SALT, IP, new Date(NOW));

    const r = await stats(s.key);
    expect(r.status).toBe(200);
    expect(r.json.chunks.map((c: any) => c.id)).toEqual(["about", "light.night"]);
    expect(r.json.last_7_days).toMatchObject({ paid_answers: 1, not_covered: 1 });
    const text = r.text.toLowerCase();
    for (const [what, v] of Object.entries({ ...P, key: s.key, keyHash, ipHash, address })) expect(text.includes(v.toLowerCase()), what).toBe(false);
    expect(text.includes("planted")).toBe(false);
    expect(text.includes("ef56ef56")).toBe(false);
    expect(/ssk_|sak_/.test(r.text)).toBe(false);
    expect(/"(question|context|answer|body|key_hash|soul_key|api_key|ip_hash|address|payout_address|seller_balance_id|nonce|r2_key|check_json)":/.test(r.text)).toBe(false);
  });

  it("writes nothing", async () => {
    const s = await seedSoul({ live: { chunks: [{ id: "about" }] } });
    await seedAnswer(s.id, { status: "answered", at: NOW - HOUR, chunks: ["about"] });
    const snap = async () => ({
      souls: (await db.prepare("SELECT * FROM souls WHERE id = ?").bind(s.id).all()).results,
      answers: (await db.prepare("SELECT * FROM answers WHERE soul_id = ?").bind(s.id).all()).results,
      balances: (await db.prepare("SELECT * FROM balances ORDER BY id").all()).results,
      keys: (await db.prepare("SELECT * FROM soul_keys WHERE soul_id = ?").bind(s.id).all()).results
    });
    const before = await snap();
    await stats(s.key);
    await get("/api/soul/stats", { auth: null });
    for (const method of ["POST", "PUT", "DELETE"]) {
      const worker = createWorker({ now: () => NOW });
      const res = await worker.fetch(
        new Request("https://example.test/api/soul/stats", { method, headers: { Authorization: `Bearer ${s.key}`, "CF-Connecting-IP": IP } }),
        makeEnv(),
        { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
      );
      expect(res.status, method).toBe(405);
    }
    expect(await snap()).toEqual(before);
  });
});
