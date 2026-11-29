// kotsu_vision hardening (29 Nov 2026): 128-bit image handles, and per-operation pixel caps on the edge WASM path
// (forensics 2.9 MP, inspect 4.6 MP, diff 1.0 MP per image). An image over its cap is refused before any credit
// is held: free, no decode, no remote call.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../../src/env.ts";
import { post } from "../../src/ledger/post.ts";
import { buyerBalanceId, freeBalanceId } from "../../src/ledger/service.ts";
import { HANDLE_RE, WASM_PIXEL_CAPS, kotsuVisionTool } from "../../src/mcp/vision-proxy.ts";

const db = env.DB;
const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const visionEnv = { DB: db, SOULS: env.SOULS, VISION_MCP_URL: "https://vision.invalid/mcp" } as unknown as Env;

/** A PNG header that claims `width` x `height`. The cap reads the header, so no pixel data is needed. */
function pngClaiming(width: number, height: number, salt = 0): string {
  const b = new Uint8Array(33 + 12);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const v = new DataView(b.buffer);
  v.setUint32(16, width, false);
  v.setUint32(20, height, false);
  b.set([8, 2, 0, 0, 0], 24);
  b[40] = salt; // makes two headers with the same size into different images
  return `data:image/png;base64,${btoa(String.fromCharCode(...b))}`;
}

async function fundedKey(paid = 1_000_000): Promise<string> {
  const keyId = uid("key");
  const now = Date.now();
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(keyId), now),
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(keyId), now)
  ]);
  const r = await post({ db: db as never, id: uid("topup"), kind: "topup", entries: [{ balanceId: "ext:stripe", amount: -paid }, { balanceId: buyerBalanceId(keyId), amount: paid }], now });
  expect(r.ok).toBe(true);
  return keyId;
}
const balance = async (keyId: string) => (await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(buyerBalanceId(keyId)).first<{ amount: number }>())?.amount;

/** A fetch that fails the test if the remote backend is called. */
const noRemote = (async () => {
  throw new Error("the remote vision backend must not be called");
}) as unknown as typeof fetch;

describe("kotsu_vision image handles", () => {
  it("are 128 bits: img_ plus the first 32 hex characters of the image's SHA-256", async () => {
    const image = pngClaiming(32, 32);
    const r = await kotsuVisionTool(visionEnv, { action: "register_image", image } as never, { fetchImpl: noRemote, keyId: uid("key") });
    const handle = (r.structured as { image_handle: string }).image_handle;
    expect(handle).toMatch(HANDLE_RE);
    expect(handle).toMatch(/^img_[0-9a-f]{32}$/);
    const bytes = Uint8Array.from(atob(image.split(",")[1]!), (c) => c.charCodeAt(0));
    const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
    expect(handle).toBe(`img_${sha.slice(0, 32)}`);
  });

  it("an old 48-bit handle is not read as a handle any more", () => {
    expect(HANDLE_RE.test("img_0123456789ab")).toBe(false);
  });
});

describe("kotsu_vision pixel caps", () => {
  it("the caps are 2.9 MP for forensics, 4.6 MP for inspect and 1.0 MP per image for diff", () => {
    expect(WASM_PIXEL_CAPS).toEqual({ check_ai_and_forensics: 2_900_000, inspect_image: 4_600_000, diff_images: 1_000_000 });
  });

  const overCap: Array<[string, Record<string, unknown>]> = [
    ["check_ai_and_forensics", { image: pngClaiming(1800, 1700) }], // 3.06 MP
    ["inspect_image", { image: pngClaiming(2200, 2200) }], // 4.84 MP
    ["diff_images", { image_a: pngClaiming(1001, 1000), image_b: pngClaiming(800, 800) }], // first image over 1.0 MP
    ["diff_images", { image_a: pngClaiming(800, 800), image_b: pngClaiming(1001, 1000) }] // second image over
  ];
  for (const [action, args] of overCap) {
    it(`${action}: an image over the cap is refused free, before any hold or remote call`, async () => {
      const keyId = await fundedKey();
      const before = await balance(keyId);
      const r = await kotsuVisionTool(visionEnv, { action, ...args } as never, { fetchImpl: noRemote, db: db as never, keyId });
      expect(r.isError).toBe(true);
      expect(r.structured).toMatchObject({ status: "image_too_large", action, charged_micro: 0 });
      expect(r.text).toMatch(/Nothing was charged/);
      expect(await balance(keyId)).toBe(before);
      const holds = await db.prepare("SELECT COUNT(*) AS n FROM ledger_entries WHERE posting_id LIKE 'hold:vis_%' AND balance_id = ?").bind(buyerBalanceId(keyId)).first<{ n: number }>();
      expect(holds?.n ?? 0).toBe(0);
    });
  }

  it("images at or under the cap are not refused for size", async () => {
    const atCap: Array<[string, Record<string, unknown>]> = [
      ["check_ai_and_forensics", { image: pngClaiming(1700, 1700) }], // 2.89 MP
      ["inspect_image", { image: pngClaiming(2000, 2300) }], // 4.6 MP exactly
      ["diff_images", { image_a: pngClaiming(1000, 1000, 1), image_b: pngClaiming(1000, 1000, 2) }] // 1.0 MP each
    ];
    for (const [action, args] of atCap) {
      const remote = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
      const r = await kotsuVisionTool(visionEnv, { action, ...args } as never, { fetchImpl: remote, keyId: uid("key") });
      expect((r.structured as { status: string }).status, action).not.toBe("image_too_large");
    }
  });

  it("other actions keep the general limit, and neural forensics is not capped here", async () => {
    const remote = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    const big = pngClaiming(2200, 2200);
    for (const args of [{ action: "analyze_composition", image: big }, { action: "check_ai_and_forensics", image: big, use_neural_detector: true }]) {
      const r = await kotsuVisionTool(visionEnv, args as never, { fetchImpl: remote, keyId: uid("key") });
      expect((r.structured as { status: string }).status).not.toBe("image_too_large");
    }
  });
});
