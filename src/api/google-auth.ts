// Google OAuth 2.0 / OIDC login routes for Kotsu Act 1 & Sell Your Soul shared backend:
//   GET  /auth/google/login     -> CSRF state in OAUTH_KV + redirect to Google OAuth consent
//   GET  /auth/google/callback  -> exchange code, upsert google_identities, grant one-time $5 (5,000,000 micro-USD)
//   POST /auth/google/mock      -> dev/test-only mock login when KOTSU_ALLOW_DEV_GOOGLE_MOCK=1

import { parseConfig } from "../config.ts";
import type { Env } from "../env.ts";
import { errorResponse, json } from "../http/respond.ts";
import { generateKey, newHandle } from "../keys/codec.ts";
import type { Db } from "../keys/db.ts";
import { hasherFromEnv } from "../keys/hash.ts";
import { apiKeyInsert, lookupApiKey } from "../keys/store.ts";
import { buyerBalanceId, freeBalanceId, giftStatements } from "../ledger/service.ts";
import { bearerKey, type ApiDeps } from "./keys.ts";

export const GOOGLE_STARTER_CREDIT_MICRO = 5_000_000; // US$5.00
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const STATE_TTL_S = 600;

interface GoogleIdentityProfile {
  google_sub: string;
  email: string;
  display_name: string;
}

interface GoogleUpsertResult {
  google_sub: string;
  email: string;
  key_id: string;
  starter_credit_granted: boolean;
  free_micro_usd: number;
  api_key?: string;
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function redirectUriOf(env: Env, url: URL): string {
  const base = (env.SITE_URL || url.origin).trim().replace(/\/+$/, "");
  return `${base}/auth/google/callback`;
}

/**
 * What is stored for a Google email: HMAC-SHA-256(EMAIL_PEPPER, lower-cased email) as `hmac1:<hex>`, the same rule
 * security.md sets for a paying buyer's email. The address itself is never stored. Without EMAIL_PEPPER nothing is
 * stored (an empty string): the identity is found by `google_sub`, never by email, so sign-in still works.
 */
export async function emailDigest(env: Env, email: string): Promise<string> {
  const pepper = (env.EMAIL_PEPPER ?? "").trim();
  if (!pepper) return "";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(email.trim().toLowerCase())));
  return `hmac1:${[...mac].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function upsertGoogleIdentityAndGrant(args: {
  db: Db;
  env: Env;
  profile: GoogleIdentityProfile;
  attachKeyId?: string | null;
  nowMs: number;
}): Promise<GoogleUpsertResult> {
  const { db, env, profile, attachKeyId, nowMs } = args;
  const sub = profile.google_sub.trim();
  const email = profile.email.trim().toLowerCase();
  // Stored instead of the address and the name: the digest, and no display name (personal data is never stored as found).
  const storedEmail = await emailDigest(env, email);
  const storedName = "";

  const existing = await db
    .prepare("SELECT google_sub, api_key_id, starter_credit_granted FROM google_identities WHERE google_sub = ?")
    .bind(sub)
    .first<{ google_sub: string; api_key_id: string; starter_credit_granted: number }>();

  if (existing) {
    await db
      .prepare("UPDATE google_identities SET email = ?, display_name = ?, updated_at = ? WHERE google_sub = ?")
      .bind(storedEmail, storedName, nowMs, sub)
      .run();
    const freeBal = await db
      .prepare("SELECT amount FROM balances WHERE id = ?")
      .bind(freeBalanceId(existing.api_key_id))
      .first<{ amount: number }>();
    return {
      google_sub: sub,
      email,
      key_id: existing.api_key_id,
      starter_credit_granted: false,
      free_micro_usd: freeBal?.amount ?? 0,
    };
  }

  let keyId = attachKeyId ?? "";
  let mintedApiKey: string | undefined;
  const setupStmts = [];

  if (!keyId) {
    keyId = newHandle("key");
    mintedApiKey = generateKey("sak");
    const hasher = hasherFromEnv(env);
    setupStmts.push(
      db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(buyerBalanceId(keyId), nowMs),
      db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId(keyId), nowMs),
      await apiKeyInsert(db, hasher, { keyId, balanceId: buyerBalanceId(keyId), kind: "standard", canonicalKey: mintedApiKey, now: nowMs }),
    );
  }

  // Idempotent one-time $5.00 credit keyed to `gift:gcredit:<sub>`.
  // Fails cleanly on duplicate google_sub OR depleted promo pool without leaving partial rows.
  let creditGranted = false;
  try {
    await db.batch([
      ...setupStmts,
      ...giftStatements({
        db,
        idemKey: `gcredit:${sub}`,
        keyId,
        amountMicro: GOOGLE_STARTER_CREDIT_MICRO,
        now: nowMs,
      }),
      db
        .prepare(
          `INSERT INTO google_identities (google_sub, email, display_name, api_key_id, starter_credit_granted, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?)`
        )
        .bind(sub, storedEmail, storedName, keyId, nowMs, nowMs),
    ]);
    creditGranted = true;
  } catch {
    // Promo pool empty or race: still bind Google identity cleanly if it doesn't exist yet
    const race = await db
      .prepare("SELECT api_key_id FROM google_identities WHERE google_sub = ?")
      .bind(sub)
      .first<{ api_key_id: string }>();
    if (race) {
      keyId = race.api_key_id;
      mintedApiKey = undefined;
    } else {
      await db.batch([
        ...setupStmts,
        db
          .prepare(
            `INSERT INTO google_identities (google_sub, email, display_name, api_key_id, starter_credit_granted, created_at, updated_at)
             VALUES (?, ?, ?, ?, 0, ?, ?)`
          )
          .bind(sub, storedEmail, storedName, keyId, nowMs, nowMs),
      ]);
    }
  }

  const freeBal = await db
    .prepare("SELECT amount FROM balances WHERE id = ?")
    .bind(freeBalanceId(keyId))
    .first<{ amount: number }>();

  return {
    google_sub: sub,
    email,
    key_id: keyId,
    starter_credit_granted: creditGranted,
    free_micro_usd: freeBal?.amount ?? 0,
    ...(mintedApiKey ? { api_key: mintedApiKey } : {}),
  };
}

export async function handleGoogleAuth(
  request: Request,
  env: Env,
  deps: ApiDeps,
  url: URL,
  path: string,
): Promise<Response> {
  const db = env.DB as unknown as Db;
  const nowMs = (deps.now ?? Date.now)();

  if (path === "/auth/google/login" && request.method === "GET") {
    const cid = (env.GOOGLE_CLIENT_ID ?? "").trim();
    const csec = (env.GOOGLE_CLIENT_SECRET ?? "").trim();
    if (!cid || !csec) {
      return json(
        { error: { code: "google_not_configured", message: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google Sign-In." } },
        503,
      );
    }
    if (!env.OAUTH_KV) {
      return json({ error: { code: "not_live", message: "OAUTH_KV binding required for Google OAuth state." } }, 503);
    }

    let attachKeyId: string | null = null;
    const rawKey = bearerKey(request);
    if (rawKey) {
      const found = await lookupApiKey(db, hasherFromEnv(env), rawKey);
      if (found.found) attachKeyId = found.keyId;
    }

    const state = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    await env.OAUTH_KV.put(`google_state:${state}`, JSON.stringify({ attachKeyId, createdAt: nowMs }), {
      expirationTtl: STATE_TTL_S,
    });

    const params = new URLSearchParams({
      client_id: cid,
      redirect_uri: redirectUriOf(env, url),
      response_type: "code",
      scope: "openid email profile",
      state,
      access_type: "online",
      prompt: "select_account",
    });
    return Response.redirect(`${GOOGLE_AUTH_URL}?${params.toString()}`, 302);
  }

  if (path === "/auth/google/callback" && request.method === "GET") {
    const state = url.searchParams.get("state") ?? "";
    const code = url.searchParams.get("code") ?? "";
    if (!state || !code || !env.OAUTH_KV) {
      return new Response("<h3>Invalid or expired Google OAuth callback.</h3>", {
        status: 400,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    const rawState = await env.OAUTH_KV.get(`google_state:${state}`);
    await env.OAUTH_KV.delete(`google_state:${state}`);
    if (!rawState) {
      return new Response("<h3>Expired or unknown OAuth state.</h3>", {
        status: 400,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    const parsedState = JSON.parse(rawState) as { attachKeyId?: string | null };

    const fetcher = deps.fetchImpl ?? fetch;
    const tokRes = await fetcher(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: (env.GOOGLE_CLIENT_ID ?? "").trim(),
        client_secret: (env.GOOGLE_CLIENT_SECRET ?? "").trim(),
        redirect_uri: redirectUriOf(env, url),
        grant_type: "authorization_code",
      }),
    });
    if (!tokRes.ok) {
      return new Response("<h3>Google token exchange failed.</h3>", {
        status: 502,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    const tokJson = (await tokRes.json()) as { access_token?: string };
    if (!tokJson.access_token) {
      return new Response("<h3>Missing Google access token.</h3>", {
        status: 502,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    const uiRes = await fetcher(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokJson.access_token}` },
    });
    if (!uiRes.ok) {
      return new Response("<h3>Failed to read Google user profile.</h3>", {
        status: 502,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    const ui = (await uiRes.json()) as { sub: string; email?: string; name?: string };
    parseConfig(env); // Ensure config is valid

    const res = await upsertGoogleIdentityAndGrant({
      db,
      env,
      profile: {
        google_sub: String(ui.sub),
        email: String(ui.email ?? ""),
        display_name: String(ui.name ?? ui.email ?? "Kotsu Builder"),
      },
      attachKeyId: parsedState.attachKeyId ?? null,
      nowMs,
    });

    const keyHtml = res.api_key
      ? `<p><strong>Your API Key (shown once):</strong> <code>${escapeHtml(res.api_key)}</code></p>`
      : `<p>Linked to your existing API key <code>${escapeHtml(res.key_id)}</code>.</p>`;
    const creditMsg = res.starter_credit_granted
      ? "$5.00 starter MCP credit granted!"
      : "Google account already claimed starter credit.";

    const html = `<!doctype html><html><body style="font-family:sans-serif;max-width:560px;margin:48px auto">
<h2>Google Verified — Kotsu Lab / Sell Your Soul</h2>
<p>Signed in as <strong>${escapeHtml(res.email)}</strong>. ${escapeHtml(creditMsg)}</p>
<p>Free MCP balance: <strong>$${(res.free_micro_usd / 1_000_000).toFixed(2)}</strong></p>
${keyHtml}
<p><a href="/">Return to site</a></p>
</body></html>`;
    return new Response(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  if (path === "/auth/google/mock" && request.method === "POST") {
    if ((env.KOTSU_ALLOW_DEV_GOOGLE_MOCK ?? "").trim() !== "1") {
      return json({ error: { code: "forbidden", message: "Dev Google mock is disabled." } }, 403);
    }
    let body: { google_sub?: string; email?: string; display_name?: string };
    try {
      body = (await request.json()) as { google_sub?: string; email?: string; display_name?: string };
    } catch {
      return errorResponse("invalid_input");
    }
    if (!body?.email || typeof body.email !== "string") {
      return errorResponse("invalid_input");
    }
    let attachKeyId: string | null = null;
    const rawKey = bearerKey(request);
    if (rawKey) {
      const found = await lookupApiKey(db, hasherFromEnv(env), rawKey);
      if (found.found) attachKeyId = found.keyId;
    }

    const res = await upsertGoogleIdentityAndGrant({
      db,
      env,
      profile: {
        google_sub: String(body.google_sub ?? `mock_${body.email}`),
        email: body.email,
        display_name: String(body.display_name ?? body.email.split("@")[0]),
      },
      attachKeyId,
      nowMs,
    });
    return json(res, 200);
  }

  return json({ error: { code: "not_found", message: "Unknown Google auth path." } }, 404);
}
