// Task 2.9 in workerd: POST /api/admin/demo-souls through the Worker's own fetch().
// The route is invisible without the secret (404, nothing written). A seed runs the full upload pipeline
// (stub model), sets is_demo = 1 and publishes, and drops the soul key: no key in the reply, a log line or the database.
// A re-seed is idempotent. A soul with a planted secret is still refused. The admin secret and keys are generated at runtime.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { containsKeyShaped } from "../../src/answer/guards.ts";
import { setSink } from "../../src/log/redact.ts";
import { checkJson, renderSoul, simpleSoul, words } from "../../src/souls/fixtures.ts";
import { ownApiKey } from "../../src/scrub/fixtures.ts";
import { createStubClient, type StubOutcome } from "./helpers/stub-client.ts";
import { countRows } from "./helpers/db.ts";

const db = env.DB;
const SECRET = `adm-${crypto.randomUUID()}-${crypto.randomUUID()}`;
const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 8);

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
  HOUSE_WALLET: "test-house",
  STRIPE_API_VERSION: "test"
};

function makeEnv(over: Record<string, unknown> = {}): Env {
  return {
    DB: db,
    SOULS: env.SOULS,
    KEY_PEPPER: env.KEY_PEPPER,
    IP_SALT: env.IP_SALT,
    MODEL_STUB: "1",
    ADMIN_SECRET: SECRET,
    ASSETS: { fetch: async () => new Response("asset") },
    // A limiter that always refuses: the admin route must not depend on any public limiter or quota.
    RL_IP: { limit: async () => ({ success: false }) },
    RL_KEY: { limit: async () => ({ success: false }) },
    RL_MINT: { limit: async () => ({ success: false }) },
    RL_UP: { limit: async () => ({ success: false }) },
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

interface Sent {
  status: number;
  text: string;
  json: any;
  calls: number;
}

async function seed(body: unknown, o: { auth?: string | null; script?: StubOutcome[]; env?: Env; ip?: string } = {}): Promise<Sent> {
  const client = createStubClient(o.script ?? [{ text: checkJson() }]);
  const worker = createWorker({ client, stub: client });
  const headers = new Headers({ "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "203.0.113.9" });
  const auth = o.auth === undefined ? `Bearer ${SECRET}` : o.auth;
  if (auth !== null) headers.set("Authorization", auth);
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext;
  const res = await worker.fetch(
    new Request("https://example.test/api/admin/demo-souls", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) }),
    o.env ?? makeEnv(),
    ctx
  );
  const text = await res.text();
  await Promise.all(pending);
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, text, json, calls: client.calls.length };
}

const TABLES = ["souls", "soul_keys", "soul_versions", "soul_chunks", "chunk_fts", "soul_fts", "model_calls"] as const;
async function snapshot(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of TABLES) out[t] = await countRows(db, t);
  out.r2 = (await env.SOULS.list()).objects.length;
  return out;
}

interface SoulRow {
  id: string;
  is_demo: number;
  status: string;
  public: number;
  is_test: number;
  live_version: number | null;
}
const soulBySlug = (slug: string) =>
  db.prepare("SELECT id, is_demo, status, public, is_test, live_version FROM souls WHERE slug = ?").bind(slug).first<SoulRow>();

describe("POST /api/admin/demo-souls", () => {
  it("answers 404 and writes nothing without a valid secret, whatever the body", async () => {
    const slug = `nope-${uid()}`;
    const body = { slug, text: simpleSoul(3, 60, 3) };
    const before = await snapshot();
    const cases: Array<[string, Sent]> = [
      ["missing header", await seed(body, { auth: null })],
      ["wrong secret", await seed(body, { auth: `Bearer ${SECRET}x` })],
      ["prefix of the secret", await seed(body, { auth: `Bearer ${SECRET.slice(0, 10)}` })],
      ["not a bearer", await seed(body, { auth: SECRET })],
      ["secret unset", await seed(body, { env: makeEnv({ ADMIN_SECRET: undefined }) })],
      ["secret empty", await seed(body, { env: makeEnv({ ADMIN_SECRET: "" }), auth: "Bearer x" })],
      ["bad body, no secret", await seed("not json", { auth: null })]
    ];
    for (const [name, r] of cases) {
      expect(r.status, name).toBe(404);
      expect(r.json?.error?.code, name).toBe("not_found");
      expect(r.calls, name).toBe(0);
      expect(r.text.includes(SECRET), name).toBe(false);
    }
    expect(await soulBySlug(slug)).toBeNull();
    expect(await snapshot()).toEqual(before);
  });

  it("seeds a Demo soul: is_demo 1, listed, public, live, no soul key anywhere", async () => {
    const slug = `demo-${uid()}`;
    const r = await seed({ slug, text: simpleSoul(4, 70, 5, "The Night Window") });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ slug, result: "created", status: "listed", status_label: "Demo soul", version: 1, chunk_count: 5 });

    const row = (await soulBySlug(slug))!;
    expect(row).toMatchObject({ is_demo: 1, status: "listed", public: 1, is_test: 0, live_version: 1 });
    const v = await db.prepare("SELECT state FROM soul_versions WHERE soul_id = ? AND version = 1").bind(row.id).first<{ state: string }>();
    expect(v?.state).toBe("live");
    // The key is gone: no key row, no key-shaped text or key field in the reply or any log line.
    expect((await db.prepare("SELECT COUNT(*) AS n FROM soul_keys WHERE soul_id = ?").bind(row.id).first<{ n: number }>())!.n).toBe(0);
    const everything = r.text + "\n" + logged.join("\n");
    expect(containsKeyShaped(everything)).toBe(false);
    expect(/ssk_|sak_|soul_key|claim_url|key_file/i.test(everything)).toBe(false);
    expect(everything.includes(SECRET)).toBe(false);
    expect(logged.some((l) => l.includes("admin.demo_soul"))).toBe(true);

    // The public card and list show it as a Demo soul.
    const card = await (async () => {
      const client = createStubClient();
      const res = await createWorker({ client, stub: client }).fetch(
        new Request(`https://example.test/api/souls/${slug}`, { headers: { "CF-Connecting-IP": "203.0.113.9" } }),
        makeEnv({ RL_IP: { limit: async () => ({ success: true }) } }),
        { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
      );
      return { status: res.status, body: (await res.json()) as any };
    })();
    expect(card.status).toBe(200);
    expect(card.body.status_label).toBe("Demo soul");
  });

  it("is not held back by the public upload limits (4 seeds from one IP, limiters refusing)", async () => {
    for (let i = 0; i < 4; i++) {
      const r = await seed({ slug: `many-${uid()}`, text: simpleSoul(3, 60, 20 + i, `Soul ${i} ${words(2, i)}`) }, { ip: "198.51.100.7" });
      expect(r.status).toBe(201);
    }
  });

  it("is idempotent by slug: same text answers unchanged, new text adds version 2 and publishes it", async () => {
    const slug = `idem-${uid()}`;
    const first = simpleSoul(3, 60, 11);
    const a = await seed({ slug, text: first });
    expect(a.json.result).toBe("created");
    const id = a.json.soul_id;

    const before = await snapshot();
    const same = await seed({ slug, text: first }, { script: [] });
    expect(same.status).toBe(200);
    expect(same.json).toMatchObject({ slug, soul_id: id, result: "unchanged", version: 1, chunk_count: 4 });
    expect(same.calls).toBe(0);
    expect(await snapshot()).toEqual(before);

    const b = await seed({ slug, text: simpleSoul(4, 60, 12) });
    expect(b.status).toBe(200);
    expect(b.json).toMatchObject({ slug, soul_id: id, result: "updated", version: 2, chunk_count: 5 });
    const row = (await soulBySlug(slug))!;
    expect(row).toMatchObject({ is_demo: 1, live_version: 2, status: "listed", public: 1 });
    expect(await countRows(db, "souls")).toBe(before.souls);
    const states = await db.prepare("SELECT version, state FROM soul_versions WHERE soul_id = ? ORDER BY version").bind(id).all<{ version: number; state: string }>();
    expect(states.results).toEqual([
      { version: 1, state: "superseded" },
      { version: 2, state: "live" }
    ]);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM soul_keys WHERE soul_id = ?").bind(id).first<{ n: number }>())!.n).toBe(0);
    expect(containsKeyShaped(b.text + logged.join("\n"))).toBe(false);
  });

  it("never takes over a slug that belongs to a public soul", async () => {
    const slug = `owned-${uid()}`;
    const id = `soul_${uid()}`;
    await db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', 0, 1)").bind(`seller:${id}`).run();
    await db
      .prepare("INSERT INTO souls (id, slug, status, seller_balance_id, nonce, created_at, updated_at) VALUES (?, ?, 'draft', ?, 'abc123abc123', 1, 1)")
      .bind(id, slug, `seller:${id}`)
      .run();
    const before = await snapshot();
    const r = await seed({ slug, text: simpleSoul(3, 60, 31) });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.calls).toBe(0);
    expect(await snapshot()).toEqual(before);
    expect((await soulBySlug(slug))!.is_demo).toBe(0);
  });

  it("still refuses a soul with a planted secret: right code, nothing stored, no model call, secret not echoed", async () => {
    const slug = `secret-${uid()}`;
    const planted = ownApiKey();
    const text = renderSoul({
      title: "Leaky",
      chunks: [{ id: "topic.c0", title: "Topic", loadWhen: "a question about light", body: `${words(10, 2)} ${planted} ${words(10, 3)}` }]
    });
    const before = await snapshot();
    const r = await seed({ slug, text });
    expect(r.status).toBe(422);
    expect(r.json.error.code).toBe("secret_found");
    expect(r.calls).toBe(0);
    expect(await soulBySlug(slug)).toBeNull();
    expect(await snapshot()).toEqual(before);
    for (let i = 0; i + 8 <= planted.length; i++) {
      const piece = planted.slice(i, i + 8);
      expect(r.text.includes(piece)).toBe(false);
      expect(logged.join("\n").includes(piece)).toBe(false);
    }
  });

  it("still runs the Opus check: an injection finding from the check stores nothing", async () => {
    const slug = `inj-${uid()}`;
    const before = await snapshot();
    const r = await seed({ slug, text: simpleSoul(3, 60, 41) }, { script: [{ text: checkJson({ findings: [{ class: "injection", line: 5 }] }) }] });
    expect(r.status).toBe(422);
    expect(r.json.error.code).toBe("injection_found");
    expect(r.calls).toBe(1);
    expect(await soulBySlug(slug)).toBeNull();
    const after = await snapshot();
    // The spend of the check is recorded; nothing of the soul is.
    expect({ ...after, model_calls: 0 }).toEqual({ ...before, model_calls: 0 });
  });

  it("rejects a bad slug or body with invalid_input and writes nothing", async () => {
    const before = await snapshot();
    for (const body of [{ slug: "Bad Slug", text: simpleSoul() }, { slug: "ok-slug" }, { text: simpleSoul() }, "[]"]) {
      const r = await seed(body);
      expect(r.status).toBe(400);
    }
    expect(await snapshot()).toEqual(before);
  });
});
