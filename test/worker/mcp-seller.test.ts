// The seller tools of /mcp in workerd with local D1 and R2 (src/mcp/seller-tools.ts): an agent gets the seller prompt,
// writes the soul and puts it live with no website step. The soul belongs to the API key the connection runs as.
// P13 (no soul key or API key in any reply or log), P19 (a refused upload stores nothing), P34 (schemas), P46 (no key minted).
// The model is the stub client with scripted check replies. Keys and secrets are generated at runtime.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import sampleSoul from "../../design/round-2/landing/assets/samples/test-soul.md?raw";
import type { AnthropicClient } from "../../src/anthropic/client.ts";
import type { Env } from "../../src/env.ts";
import { createWorker } from "../../src/index.ts";
import { generateKey, parseKey } from "../../src/keys/codec.ts";
import { hashKey } from "../../src/keys/hash.ts";
import { buyerBalanceId, freeBalanceId } from "../../src/ledger/service.ts";
import { setSink } from "../../src/log/redact.ts";
import { handleMcp } from "../../src/mcp/handler.ts";
import {
  DeleteSoulOutput,
  GetSellerPromptOutput,
  ListMySoulsOutput,
  PublishSoulVersionOutput,
  SELLER_PROMPT_MCP_NOTE,
  ToolError,
  UploadSoulOutput
} from "../../src/mcp/schemas.ts";
import { MCP_UPLOADS_PER_KEY_PER_DAY } from "../../src/mcp/seller-tools.ts";
import { SECRET_SAMPLES } from "../../src/scrub/fixtures.ts";
import { checkJson, simpleSoul } from "../../src/souls/fixtures.ts";
import sellerPrompt from "../../prompts/sell-your-soul.md?raw";
import { countRows } from "./helpers/db.ts";
import { createStubClient, type StubOutcome } from "./helpers/stub-client.ts";

const db = env.DB;
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const SITE = "https://sellyoursoul.dev";

function makeEnv(assets?: (r: Request) => Promise<Response>): Env {
  return {
    DB: db,
    SOULS: env.SOULS,
    // The static site: /sell-your-soul.md is the prompt file the site build copies.
    ASSETS: {
      fetch:
        assets ??
        (async (r: Request) =>
          new URL(r.url).pathname === "/sell-your-soul.md"
            ? new Response(sellerPrompt, { headers: { "Content-Type": "text/markdown; charset=utf-8" } })
            : new Response("not found", { status: 404 }))
    },
    KEY_PEPPER: env.KEY_PEPPER,
    IP_SALT: env.IP_SALT,
    MODEL_STUB: "1",
    SITE_URL: SITE,
    ANSWER_MODEL: "claude-opus-5-5",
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

// ---- keys -------------------------------------------------------------------------------------------------------------
interface TestKey {
  key: string;
  id: string;
}

async function seedKey(): Promise<TestKey> {
  const key = generateKey("sak");
  const parsed = parseKey(key);
  if (!parsed.ok) throw new Error("generated key does not parse");
  const id = uid("key");
  const now = Date.now();
  const hash = await hashKey({ pepper: env.KEY_PEPPER, version: 1 }, parsed.canonical);
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(id), now),
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(id), now),
    db.prepare("INSERT INTO api_keys (id, key_hash, hash_version, balance_id, kind, created_at) VALUES (?, ?, 1, ?, 'standard', ?)").bind(id, hash, buyerBalanceId(id), now)
  ]);
  return { key, id };
}

// ---- JSON-RPC over the handler ----------------------------------------------------------------------------------------
const passCheck = (): StubOutcome[] => [{ text: checkJson() }];
let seq = 0;

interface Reply {
  status: number;
  raw: string;
  rpc: any;
}

async function call(method: string, params: unknown, key: string, o: { client?: AnthropicClient; env?: Env } = {}): Promise<Reply> {
  const request = new Request(`${SITE}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method, params })
  });
  const pending: Promise<unknown>[] = [];
  const res = await handleMcp(request, o.env ?? makeEnv(), { waitUntil: (p) => void pending.push(p) }, { client: o.client ?? createStubClient() });
  const raw = await res.text();
  await Promise.allSettled(pending);
  let rpc: any = null;
  try {
    const line = (res.headers.get("content-type") ?? "").includes("event-stream") ? raw.split("\n").find((l) => l.startsWith("data:"))!.slice(5) : raw;
    rpc = JSON.parse(line);
  } catch {
    /* not JSON-RPC */
  }
  return { status: res.status, raw, rpc };
}

interface ToolReply extends Reply {
  sc: any;
  text: string;
  isError: boolean;
}

const LEGACY_SELLER_ACTION: Record<string, string> = {
  get_seller_prompt: "get_prompt",
  upload_soul: "upload",
  list_my_souls: "list_mine",
  publish_soul_version: "publish_version",
  delete_soul: "delete",
};

async function tool(name: string, args: unknown, key: string, o: { client?: AnthropicClient; env?: Env } = {}): Promise<ToolReply> {
  const action = LEGACY_SELLER_ACTION[name];
  const params = action
    ? { name: "kotsu", arguments: { action, ...(typeof args === "object" && args !== null ? args : {}) } }
    : { name, arguments: args };
  const r = await call("tools/call", params, key, o);
  expect(r.status, r.raw.slice(0, 300)).toBe(200);
  const result = r.rpc?.result;
  expect(result, r.raw.slice(0, 300)).toBeTruthy();
  return { ...r, sc: result.structuredContent, text: result.content.map((c: { text: string }) => c.text).join("\n"), isError: result.isError === true };
}

const upload = (key: string, soul: string, soulId?: string, script: StubOutcome[] = passCheck()) =>
  tool("upload_soul", { soul_markdown: soul, ...(soulId ? { soul_id: soulId } : {}) }, key, { client: createStubClient(script) });

// ---- guards -----------------------------------------------------------------------------------------------------------
/** Every 8-character window of the key's random part and the whole key, in any case. */
function leaks(text: string, keys: string[]): number {
  const lower = text.toLowerCase();
  let n = 0;
  for (const k of keys) {
    const forms = new Set([k, encodeURIComponent(k)]);
    for (let i = 4; i + 8 <= k.length; i++) forms.add(k.slice(i, i + 8));
    for (const f of forms) if (lower.includes(f.toLowerCase())) n++;
  }
  return n;
}

/** What upload_soul must never say: a soul key in any form, or the three fields that carry one. */
function assertNoSoulKey(raw: string): void {
  expect(raw).not.toMatch(/ssk_[0-9a-z]{8,}/i);
  expect(raw).not.toContain("[redacted]"); // the handler's last guard never had to step in
  for (const f of ["soul_key", "claim_url", "key_file", ".soulkey"]) expect(raw, f).not.toContain(f);
}

let logged: string[] = [];
let restoreSink: () => void = () => {};
beforeEach(() => {
  logged = [];
  restoreSink = setSink((line) => logged.push(line));
});
afterEach(() => restoreSink());

const TABLES = ["souls", "soul_keys", "soul_versions", "soul_chunks", "chunk_fts", "soul_fts", "api_keys"] as const;
async function snapshot(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of TABLES) out[t] = await countRows(db, t);
  out.r2 = (await env.SOULS.list()).objects.length;
  return out;
}

async function soulRow(id: string) {
  return db
    .prepare("SELECT id, slug, name, status, public, is_test, is_demo, verification, price_micro, live_version, owner_key_id FROM souls WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
}

// ---------------------------------------------------------------------------------------------------------------------

describe("the seller actions are exposed via unified kotsu on /mcp", () => {
  it("lists kotsu and kotsu_vision with output schemas and annotations; the server instructions point at kotsu action=get_prompt", async () => {
    const k = await seedKey();
    const r = await call("tools/list", {}, k.key);
    const by = Object.fromEntries((r.rpc.result.tools as any[]).map((t) => [t.name, t]));
    expect(Object.keys(by).sort()).toEqual(["kotsu", "kotsu_vision"]);
    for (const name of ["kotsu", "kotsu_vision"]) {
      expect(by[name], name).toBeTruthy();
      expect(by[name].outputSchema.type, name).toBe("object");
    }
    expect(by.kotsu.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, openWorldHint: false });
    expect(by.kotsu_vision.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: true });
    expect(by.kotsu.inputSchema.required).toEqual(["action"]);

    const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }, k.key);
    expect(init.rpc.result.instructions).toMatch(/^Kotsu & Sell Your Soul lets you consult human experts/);
    expect(init.rpc.result.instructions).toContain('call `kotsu` with action="get_prompt" first');
  });
});

describe("get_seller_prompt", () => {
  it("returns the site's own /sell-your-soul.md and the MCP note", async () => {
    const k = await seedKey();
    const r = await tool("get_seller_prompt", {}, k.key);
    expect(r.isError).toBe(false);
    const out = GetSellerPromptOutput.parse(r.sc);
    expect(out.prompt).toBe(sellerPrompt);
    expect(out.mcp_note).toBe(SELLER_PROMPT_MCP_NOTE);
    expect(r.text.startsWith("# Sell your soul")).toBe(true);
    expect(r.text.endsWith(SELLER_PROMPT_MCP_NOTE)).toBe(true);
    expect(leaks(r.raw, [k.key])).toBe(0);
  });

  it("says so, with a coded error, when the site cannot serve the prompt", async () => {
    const k = await seedKey();
    const r = await tool("get_seller_prompt", {}, k.key, { env: makeEnv(async () => new Response("gone", { status: 404 })) });
    expect(r.isError).toBe(true);
    expect(ToolError.parse(r.sc).error).toMatchObject({ code: "prompt_unavailable", charged_micro: 0 });
  });
});

describe("upload_soul: the same pipeline as POST /api/souls", () => {
  it("puts a passing soul live, owned by the calling key, and the reply holds only the safe summary", async () => {
    const k = await seedKey();
    const before = await snapshot();
    const r = await upload(k.key, simpleSoul(3, 80, 11, "Mcp Window"));
    expect(r.isError, r.text).toBe(false);
    const out = UploadSoulOutput.parse(r.sc);
    expect(Object.keys(r.sc).sort()).toEqual(["changed", "check", "chunk_count", "intake_fields", "slug", "soul_id", "state", "version"]);
    expect(out).toMatchObject({ state: "live", version: 1, chunk_count: 4 });
    expect(out.slug).toMatch(/^mcp-window-[0-9a-z]{4}$/);
    expect(r.text).toContain(`${SITE}/summon?soul=${out.slug}`);
    expect(r.text).toContain("belongs to the API key this connection uses");

    expect(await soulRow(out.soul_id)).toMatchObject({ status: "listed", public: 1, is_test: 0, live_version: 1, owner_key_id: k.id });
    // The pipeline's soul_keys row is there, as for every soul; its key was never shown to anyone.
    expect(await db.prepare("SELECT COUNT(*) AS n FROM soul_keys WHERE soul_id = ?").bind(out.soul_id).first()).toEqual({ n: 1 });
    const after = await snapshot();
    expect(after.api_keys).toBe(before.api_keys); // P46: no API key minted
    expect(after.souls).toBe(before.souls + 1);

    assertNoSoulKey(r.raw);
    expect(leaks(r.raw, [k.key])).toBe(0);
    expect(logged.join("\n")).not.toMatch(/ssk_[0-9a-z]{8,}/i);
    expect(leaks(logged.join("\n"), [k.key])).toBe(0);
  });

  it("the site's sample soul stays private, and the reply says so instead of giving a public link", async () => {
    const k = await seedKey();
    const r = await upload(k.key, sampleSoul);
    expect(r.isError, r.text).toBe(false);
    const out = UploadSoulOutput.parse(r.sc);
    expect(out.test_soul).toBe(true);
    expect(r.text).toContain("private test soul");
    expect(r.text).not.toContain("/summon?soul=");
    expect(r.text).not.toContain("Anyone can ask it");
    expect(await soulRow(out.soul_id)).toMatchObject({ public: 0, is_test: 1 });
  });

  it("the soul it makes looks like a REST upload of the same file, apart from its owner", async () => {
    const k = await seedKey();
    const text = simpleSoul(3, 80, 12, "Twin Window");
    const viaMcp = UploadSoulOutput.parse((await upload(k.key, text)).sc);

    const worker = createWorker({ stub: createStubClient(passCheck()) });
    const rest = await worker.fetch(
      new Request(`${SITE}/api/souls`, { method: "POST", headers: { "Content-Type": "text/markdown; charset=utf-8", "CF-Connecting-IP": `10.9.${Math.floor(Math.random() * 250)}.7` }, body: text }),
      makeEnv(),
      { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
    );
    expect(rest.status).toBe(201);
    const viaRest = (await rest.json()) as { soul_id: string; state: string; version: number; chunk_count: number };
    expect(viaRest).toMatchObject({ state: viaMcp.state, version: viaMcp.version, chunk_count: viaMcp.chunk_count });

    const strip = (row: Record<string, unknown> | null) => {
      const { id: _i, slug: _s, owner_key_id: _o, ...rest } = row ?? {};
      return rest;
    };
    const a = await soulRow(viaMcp.soul_id);
    const b = await soulRow(viaRest.soul_id);
    expect(strip(a)).toEqual(strip(b));
    expect(a?.owner_key_id).toBe(k.id);
    expect(b?.owner_key_id).toBeNull();
    const shape = async (id: string) =>
      db
        .prepare(
          "SELECT v.state, v.chunk_count, (SELECT COUNT(*) FROM chunk_fts f WHERE f.soul_id = v.soul_id) AS fts, (SELECT COUNT(*) FROM soul_fts f WHERE f.soul_id = v.soul_id) AS soul_fts FROM soul_versions v WHERE v.soul_id = ?"
        )
        .bind(id)
        .all();
    expect((await shape(viaMcp.soul_id)).results).toEqual((await shape(viaRest.soul_id)).results);
  });

  it("refuses a format problem with codes and line numbers, and stores nothing", async () => {
    const k = await seedKey();
    const before = await snapshot();
    const bad = `${simpleSoul(3, 80, 13, "Broken Window")}\nSee [[nowhere.chunk]] for more.\n`;
    const r = await upload(k.key, bad, undefined, []); // no check call may happen
    expect(r.isError).toBe(true);
    const e = ToolError.parse(r.sc).error;
    expect(e).toMatchObject({ code: "format_problems", charged_micro: 0 });
    expect(e.problems!.length).toBeGreaterThan(0);
    expect(e.problems!.every((p) => typeof p.code === "string" && (p.line === null || Number.isInteger(p.line)))).toBe(true);
    expect(e.message).toContain("Nothing was saved");
    expect(e.message).toContain('call kotsu with action="upload" again');
    expect(r.raw).not.toContain("for more");
    expect(await snapshot()).toEqual(before);
  });

  it("refuses a secret by class and line, never repeats it, and stores nothing", async () => {
    const k = await seedKey();
    const secret = SECRET_SAMPLES.find((s) => s.name === "github")!.make();
    const lines = simpleSoul(3, 80, 14, "Leaky Window").split("\n");
    const at = lines.findIndex((l) => l.startsWith("## topic.c1"));
    lines.splice(at + 3, 0, `My deploy token is ${secret} for the night jobs.`);
    const before = await snapshot();
    const r = await upload(k.key, lines.join("\n"), undefined, []);
    expect(r.isError).toBe(true);
    const e = ToolError.parse(r.sc).error;
    expect(e.code).toBe("secret_found");
    expect(e.findings).toContainEqual({ class: "api_key", line: at + 4 });
    expect(e.findings!.every((f) => f.line === at + 4)).toBe(true);
    expect(leaks(r.raw, [secret])).toBe(0);
    expect(leaks(logged.join("\n"), [secret])).toBe(0);
    expect(await snapshot()).toEqual(before);
  });

  it("3 uploads per key per UTC day: the 4th is refused, another key still uploads, and the per-network REST count is untouched", async () => {
    const k = await seedKey();
    const restRows = async () => (await db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(count), 0) AS c FROM quotas WHERE bucket LIKE 'upload:%'").first())!;
    const restBefore = await restRows();
    for (let i = 0; i < MCP_UPLOADS_PER_KEY_PER_DAY; i++) {
      const r = await upload(k.key, simpleSoul(3, 80, 20 + i, `Quota Window ${i}`));
      expect(r.isError, r.text).toBe(false);
    }
    const before = await snapshot();
    const fourth = await upload(k.key, simpleSoul(3, 80, 30, "Quota Window Four"), undefined, []);
    expect(fourth.isError).toBe(true);
    expect(ToolError.parse(fourth.sc).error).toMatchObject({ code: "quota_full", charged_micro: 0, message: "This key has used its 3 uploads for today. Nothing was saved. Come back tomorrow." });
    expect(await snapshot()).toEqual(before);

    const other = await seedKey();
    expect((await upload(other.key, simpleSoul(3, 80, 31, "Quota Window Other"))).isError).toBe(false);
    expect(await restRows()).toEqual(restBefore);
    const mine = await db.prepare("SELECT count FROM quotas WHERE bucket = ?").bind(`upload_key:${k.id}`).first<{ count: number }>();
    expect(mine?.count).toBe(MCP_UPLOADS_PER_KEY_PER_DAY);
  });

  it("a check that could not run gives the day's slot back", async () => {
    const k = await seedKey();
    const r = await upload(k.key, simpleSoul(3, 80, 40, "Flaky Window"), undefined, [{ error: "overloaded" }, { error: "overloaded" }, { error: "overloaded" }, { error: "overloaded" }]);
    expect(r.isError).toBe(true);
    expect(ToolError.parse(r.sc).error.code).toBe("scan_unavailable");
    const row = await db.prepare("SELECT count FROM quotas WHERE bucket = ?").bind(`upload_key:${k.id}`).first<{ count: number }>();
    expect(row?.count ?? 0).toBe(0);
  });
});

describe("the owner: new version, list, publish, delete", () => {
  it("a new version works for the owner and is refused, as not found, for another key and for a soul uploaded over REST", async () => {
    const owner = await seedKey();
    const stranger = await seedKey();
    const first = UploadSoulOutput.parse((await upload(owner.key, simpleSoul(3, 80, 50, "Owned Window"))).sc);

    const v2 = await upload(owner.key, simpleSoul(4, 80, 50, "Owned Window"), first.soul_id);
    expect(v2.isError, v2.text).toBe(false);
    const out = UploadSoulOutput.parse(v2.sc);
    expect(out).toMatchObject({ soul_id: first.soul_id, slug: first.slug, version: 2, state: "live" });
    expect(out.changed.added).toEqual(["topic.c3"]);
    assertNoSoulKey(v2.raw);
    expect(await soulRow(first.soul_id)).toMatchObject({ live_version: 2, owner_key_id: owner.id });

    const before = await snapshot();
    const theirs = await upload(stranger.key, simpleSoul(3, 80, 51, "Owned Window"), first.soul_id, []);
    expect(theirs.isError).toBe(true);
    expect(ToolError.parse(theirs.sc).error.code).toBe("soul_not_found");

    // A soul uploaded over REST has no owner key: nobody can reach it through MCP, and the reply is the same as for no soul.
    const worker = createWorker({ stub: createStubClient(passCheck()) });
    const rest = await worker.fetch(
      new Request(`${SITE}/api/souls`, { method: "POST", headers: { "Content-Type": "text/markdown; charset=utf-8", "CF-Connecting-IP": "10.8.1.9" }, body: simpleSoul(3, 80, 52, "Rest Window") }),
      makeEnv(),
      { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
    );
    const restId = ((await rest.json()) as { soul_id: string }).soul_id;
    const mid = await snapshot();
    const onRest = await upload(owner.key, simpleSoul(3, 80, 53, "Rest Window"), restId, []);
    const onNothing = await upload(owner.key, simpleSoul(3, 80, 53, "Rest Window"), "soul_DOESNOTEXIST", []);
    expect(ToolError.parse(onRest.sc).error).toEqual(ToolError.parse(onNothing.sc).error);
    expect(ToolError.parse(onRest.sc).error.code).toBe("soul_not_found");
    expect(await snapshot()).toEqual(mid);
    expect(before.souls + 1).toBe(mid.souls);
    expect(await soulRow(restId)).toMatchObject({ live_version: 1 });
  });

  it("list_my_souls shows only the caller's souls, with paid answers and free tastes apart", async () => {
    const a = await seedKey();
    const b = await seedKey();
    const s1 = UploadSoulOutput.parse((await upload(a.key, simpleSoul(3, 80, 60, "List Window"))).sc);
    const s2 = UploadSoulOutput.parse((await upload(b.key, simpleSoul(3, 80, 61, "Other List Window"))).sc);
    await db.prepare("UPDATE souls SET paid_answers_count = 7, free_tastes_count = 4, paying_buyers = 3 WHERE id = ?").bind(s1.soul_id).run();

    const r = await tool("list_my_souls", {}, a.key);
    const out = ListMySoulsOutput.parse(r.sc);
    expect(out.souls.map((s) => s.soul_id)).toEqual([s1.soul_id]);
    expect(out.souls[0]).toMatchObject({
      slug: s1.slug,
      name: "List Window",
      status: "listed",
      public: true,
      live_version: 1,
      latest_version: 1,
      latest_state: "live",
      paid_answers: 7,
      free_tastes: 4,
      paying_buyers: 3,
      ask_url: `${SITE}/summon?soul=${s1.slug}`
    });
    expect(r.text).toContain("7 paid answers, 4 free tastes");
    // Paid answers and free tastes are shown apart, never added up (7 + 4 = 11). The random soul_id and slug are taken
    // out first, since either can hold "11" by chance.
    expect(r.text.replaceAll(s1.soul_id, "").replaceAll(s1.slug, "")).not.toContain("11");
    expect(ListMySoulsOutput.parse((await tool("list_my_souls", {}, b.key)).sc).souls.map((s) => s.soul_id)).toEqual([s2.soul_id]);
    const none = await seedKey();
    expect(ListMySoulsOutput.parse((await tool("list_my_souls", {}, none.key)).sc).souls).toEqual([]);
  });

  it("publish_soul_version makes the owner's draft live, once; others get not found", async () => {
    const owner = await seedKey();
    const stranger = await seedKey();
    const s = UploadSoulOutput.parse((await upload(owner.key, simpleSoul(3, 80, 70, "Draft Window"))).sc);
    // The state the pipeline leaves when its publish step fails: the version stays a draft and the soul is not listed.
    await db.batch([
      db.prepare("UPDATE soul_versions SET state = 'draft', published_at = NULL WHERE soul_id = ? AND version = 1").bind(s.soul_id),
      db.prepare("UPDATE souls SET status = 'draft', public = 0, live_version = NULL WHERE id = ?").bind(s.soul_id)
    ]);
    const listed = ListMySoulsOutput.parse((await tool("list_my_souls", {}, owner.key)).sc).souls[0]!;
    expect(listed).toMatchObject({ status: "draft", latest_state: "draft", live_version: null });

    const no = await tool("publish_soul_version", { soul_id: s.soul_id, version: 1 }, stranger.key);
    expect(ToolError.parse(no.sc).error.code).toBe("soul_not_found");
    expect(await soulRow(s.soul_id)).toMatchObject({ status: "draft" });

    const missing = await tool("publish_soul_version", { soul_id: s.soul_id, version: 9 }, owner.key);
    expect(ToolError.parse(missing.sc).error.code).toBe("version_not_found");

    const ok = await tool("publish_soul_version", { soul_id: s.soul_id, version: 1 }, owner.key);
    expect(PublishSoulVersionOutput.parse(ok.sc)).toMatchObject({ soul_id: s.soul_id, version: 1, state: "live", already: false });
    expect(await soulRow(s.soul_id)).toMatchObject({ status: "listed", public: 1, live_version: 1 });
    const again = await tool("publish_soul_version", { soul_id: s.soul_id, version: 1 }, owner.key);
    expect(PublishSoulVersionOutput.parse(again.sc).already).toBe(true);
  });

  it("delete_soul needs the exact name or slug and works only for the owner", async () => {
    const owner = await seedKey();
    const stranger = await seedKey();
    const s = UploadSoulOutput.parse((await upload(owner.key, simpleSoul(3, 80, 80, "Doomed Window"))).sc);
    const files = async () => (await env.SOULS.list({ prefix: `souls/${s.soul_id}/` })).objects.length;
    expect(await files()).toBe(1);

    for (const confirm of ["doomed window", "Doomed", "Doomed Window ", s.soul_id, "yes"]) {
      const r = await tool("delete_soul", { soul_id: s.soul_id, confirm }, owner.key);
      expect(ToolError.parse(r.sc).error, confirm).toMatchObject({ code: "confirm_mismatch", charged_micro: 0 });
    }
    const theirs = await tool("delete_soul", { soul_id: s.soul_id, confirm: "Doomed Window" }, stranger.key);
    expect(ToolError.parse(theirs.sc).error.code).toBe("soul_not_found");
    expect(await soulRow(s.soul_id)).toMatchObject({ status: "listed" });
    expect(await files()).toBe(1);

    const done = await tool("delete_soul", { soul_id: s.soul_id, confirm: "Doomed Window" }, owner.key);
    expect(DeleteSoulOutput.parse(done.sc)).toEqual({ deleted: true, soul_id: s.soul_id });
    expect(await soulRow(s.soul_id)).toMatchObject({ status: "deleted", public: 0, live_version: null, name: null });
    expect(await files()).toBe(0);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM soul_keys WHERE soul_id = ?").bind(s.soul_id).first()).toEqual({ n: 0 });
    expect(ListMySoulsOutput.parse((await tool("list_my_souls", {}, owner.key)).sc).souls).toEqual([]);
    const twice = await tool("delete_soul", { soul_id: s.soul_id, confirm: s.slug }, owner.key);
    expect(ToolError.parse(twice.sc).error.code).toBe("soul_not_found");

    // The slug works as the confirm too.
    const t = UploadSoulOutput.parse((await upload(owner.key, simpleSoul(3, 80, 81, "Second Doomed"))).sc);
    expect((await tool("delete_soul", { soul_id: t.soul_id, confirm: t.slug }, owner.key)).isError).toBe(false);
  });

  it("no reply of any seller tool, success or error, holds a soul key or the bearer key", async () => {
    const k = await seedKey();
    const s = await upload(k.key, simpleSoul(3, 80, 90, "Quiet Window"));
    const id = UploadSoulOutput.parse(s.sc).soul_id;
    const replies = [
      s,
      await upload(k.key, simpleSoul(3, 80, 91, "Quiet Window"), id),
      await tool("list_my_souls", {}, k.key),
      await tool("publish_soul_version", { soul_id: id, version: 2 }, k.key),
      await tool("delete_soul", { soul_id: id, confirm: "nope" }, k.key),
      await upload(k.key, "no headings at all", undefined, [])
    ];
    for (const r of replies) {
      assertNoSoulKey(r.raw);
      expect(leaks(r.raw, [k.key])).toBe(0);
    }
    expect(ToolError.parse(replies[5]!.sc).error.code).toBe("not_in_format");
    expect(logged.join("\n")).not.toMatch(/ssk_[0-9a-z]{8,}/i);
    expect(leaks(logged.join("\n"), [k.key])).toBe(0);
  });
});
