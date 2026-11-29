// Google sign-in stores no email address and no display name (security.md, decided 29 Nov 2026): only
// HMAC-SHA-256(EMAIL_PEPPER, lower-cased email) as `hmac1:<hex>`, or nothing when EMAIL_PEPPER is not set.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { emailDigest, upsertGoogleIdentityAndGrant } from "../../src/api/google-auth.ts";
import type { Env } from "../../src/env.ts";

const db = env.DB;
const PEPPER = "email-pepper-for-tests-only";
const withPepper = { DB: db, KEY_PEPPER: env.KEY_PEPPER, EMAIL_PEPPER: PEPPER } as unknown as Env;
const noPepper = { DB: db, KEY_PEPPER: env.KEY_PEPPER } as unknown as Env;

async function hmacHex(key: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const row = (sub: string) => db.prepare("SELECT * FROM google_identities WHERE google_sub = ?").bind(sub).first<Record<string, unknown>>();

describe("Google sign-in keeps no email", () => {
  it("stores the HMAC of the normalised email and no display name", async () => {
    const sub = `sub_${crypto.randomUUID()}`;
    const res = await upsertGoogleIdentityAndGrant({ db: db as never, env: withPepper, profile: { google_sub: sub, email: "  Dana.Founder@Example.ORG ", display_name: "Dana Founder" }, nowMs: Date.now() });
    const r = await row(sub);
    expect(r?.email).toBe(`hmac1:${await hmacHex(PEPPER, "dana.founder@example.org")}`);
    expect(r?.display_name).toBe("");
    const stored = JSON.stringify(r);
    for (const leak of ["@", "dana", "Dana", "example"]) expect(stored.includes(leak), leak).toBe(false);
    expect(res.key_id).toBe(r?.api_key_id);
  });

  it("a second sign-in finds the same identity by google_sub and still stores no address", async () => {
    const sub = `sub_${crypto.randomUUID()}`;
    const first = await upsertGoogleIdentityAndGrant({ db: db as never, env: withPepper, profile: { google_sub: sub, email: "a@example.org", display_name: "A" }, nowMs: Date.now() });
    const again = await upsertGoogleIdentityAndGrant({ db: db as never, env: withPepper, profile: { google_sub: sub, email: "A@Example.org", display_name: "A" }, nowMs: Date.now() });
    expect(again.key_id).toBe(first.key_id);
    expect(again.starter_credit_granted).toBe(false);
    expect(String((await row(sub))?.email)).toMatch(/^hmac1:[0-9a-f]{64}$/);
  });

  it("without EMAIL_PEPPER nothing about the email is stored, and sign-in still works", async () => {
    const sub = `sub_${crypto.randomUUID()}`;
    const res = await upsertGoogleIdentityAndGrant({ db: db as never, env: noPepper, profile: { google_sub: sub, email: "b@example.org", display_name: "B" }, nowMs: Date.now() });
    expect((await row(sub))?.email).toBe("");
    expect(res.key_id).toMatch(/^key_/);
    expect(await emailDigest(noPepper, "b@example.org")).toBe("");
  });
});
