// The key door (task 3.2, design 8.5): OAuth 2.1 for agents that cannot send a key in a header, such as
// claude.ai, Claude Desktop and ChatGPT. Their connect step opens /authorize; the person picks an API key
// there and lets the agent in. From then on the agent sends an access token, and this file turns that token
// back into the id of the key the person chose.
//
// Built on @cloudflare/workers-oauth-provider (OAuthAuthorizationServer). It stores clients, grants and tokens
// in the KV namespace bound as OAUTH_KV: tokens and codes as hashes, props encrypted with the token.
//
// ---------------------------------------------------------------------------------------------------------------
// INTERFACE
//
//   doorIsOpen(env, url): boolean            the KV binding and a usable issuer are there. /api/site says so too.
//   mcpChallenge(env, url): string           the WWW-Authenticate value for a 401 at /mcp. Names the metadata when open.
//   doorKeyId(env, url, token)               access token -> the API key id it stands for, or null. Throws when KV fails.
//   handleDoor(request, env, ctx, path)      the door's own paths; null for any other path, or when the door is shut.
//
//   Each host on the allowlist has its own door, with itself as issuer and its own /mcp as the only resource:
//     - SITE_URL's host (sellyoursoul.dev in production): exactly as before, named "Sell Your Soul".
//     - KOTSU_ORIGIN (https://mcp.kotsulab.org): the same flow, named "Kotsu Lab", with its own page.
//   Any other host gets SITE_URL's door, as before. A token is bound to the resource it was issued for, so a token
//   from one host never opens the other: each door's server knows only its own resource.
//
//   Paths, on each door's own origin:
//     GET  /.well-known/oauth-protected-resource[/mcp]   which authorization server guards /mcp (RFC 9728)
//     GET  /.well-known/oauth-authorization-server       endpoints (RFC 8414)                      library
//     POST /oauth/register                               dynamic client registration (RFC 7591)    library
//     POST /oauth/token                                  code and refresh exchange, revocation     library
//     GET  /authorize                                    the static authorize.html, with the request's facts added
//     POST /oauth/approve                                { handle, decision } from that page; the key in Authorization
//
//   Rules:
//   - OAuth props hold { api_key_id } only. A raw key is never stored, logged or sent back. The key id is not
//     sent to the client either: codes and tokens carry a keyed hash of it as the grant's user id.
//   - No request, no decision: /oauth/approve needs the handle the page was given and the cookie that came
//     with it (the library binds the two), and an Origin that is the door's own host.
//   - A wrong key leaves the handle unused, so the person can try again on the same page.
//   - The page names the client and the host it sends the person back to; both come from the client and are
//     only ever set as text by the page (assets/js/authorize.js).
//   - Access tokens last 1 hour, refresh tokens 30 days and rotate on use (the library's defaults, stated here).
//   - Without OAUTH_KV the door is shut: its paths answer as they did before it was built, and /mcp takes keys only.
// ---------------------------------------------------------------------------------------------------------------

import { AuthorizationError, CimdFetchError, OAuthAuthorizationServer } from "@cloudflare/workers-oauth-provider";
import type { Env } from "../env.ts";
import { errorResponse, json, SECURITY_HEADERS } from "../http/respond.ts";
import { v } from "../http/index.ts";
import { parseBody } from "../http/validate.ts";
import type { Db } from "../keys/db.ts";
import { hasherFromEnv, hashIp, hashKey, type KeyHasher } from "../keys/hash.ts";
import { lookupApiKey } from "../keys/store.ts";
import { log } from "../log/redact.ts";
import { isFrozen } from "../payments/topups.ts";

/** What a grant carries. Never the key. */
export interface DoorProps {
  api_key_id: string;
}

export const ACCESS_TOKEN_TTL_S = 3600;
export const REFRESH_TOKEN_TTL_S = 30 * 24 * 3600;

const LOOPBACK_HOST = /^(127\.\d{1,3}\.\d{1,3}\.\d{1,3}|localhost|\[::1\])$/i;
const KEY_ID = /^key_[0-9A-Za-z]{1,40}$/;

const WRONG_API_KEY = "We couldn’t find that API key. Nothing was charged or shared. Check it and paste it again.";

/** How a door names itself on its host: the metadata's resource_name, the 401's realm and the static page it serves. */
interface Brand {
  name: string;
  realm: string;
  page: string;
}

const SELL_YOUR_SOUL: Brand = { name: "Sell Your Soul", realm: "sell-your-soul", page: "/authorize" };
const KOTSU_LAB: Brand = { name: "Kotsu Lab", realm: "kotsu-lab", page: "/kotsu/authorize" };

/** Kotsu Lab's MCP host. Its door is its own: issuer, resource, metadata, registration, tokens and page. */
export const KOTSU_ORIGIN = "https://mcp.kotsulab.org";

/** True for a request to Kotsu Lab's host. */
export const isKotsuHost = (url: URL): boolean => url.origin === KOTSU_ORIGIN;

interface Door {
  issuer: string;
  resource: string;
  brand: Brand;
  server: OAuthAuthorizationServer<Env>;
}

// One server per issuer for the life of the isolate: one for SITE_URL and one for Kotsu Lab's host at most.
const doors = new Map<string, Door>();

/**
 * The issuer and how the door names itself. Kotsu Lab's host is its own issuer. Any other host gets SITE_URL, as before,
 * or the request's own origin on a loopback address (wrangler dev), where SITE_URL names production.
 */
function issuerOf(env: Env, url: URL): { issuer: string; brand: Brand } | null {
  if (isKotsuHost(url)) return { issuer: KOTSU_ORIGIN, brand: KOTSU_LAB };
  if (LOOPBACK_HOST.test(url.hostname)) return { issuer: url.origin, brand: SELL_YOUR_SOUL };
  const site = (env.SITE_URL ?? "").trim().replace(/\/+$/, "");
  try {
    const u = new URL(site);
    return u.protocol === "https:" && u.origin === site ? { issuer: site, brand: SELL_YOUR_SOUL } : null;
  } catch {
    return null;
  }
}

function doorOf(env: Env, url: URL): Door | null {
  if (!env.OAUTH_KV) return null;
  const at = issuerOf(env, url);
  if (!at) return null;
  const { issuer, brand } = at;
  let door = doors.get(issuer);
  if (!door) {
    const resource = `${issuer}/mcp`;
    door = {
      issuer,
      resource,
      brand,
      server: new OAuthAuthorizationServer<Env>({
        issuer,
        resources: [resource],
        clientRegistrationEndpoint: "/oauth/register",
        clientIdMetadataDocumentEnabled: true,
        accessTokenTTL: ACCESS_TOKEN_TTL_S,
        refreshTokenTTL: REFRESH_TOKEN_TTL_S,
        // The class of the failure only. A description could repeat what a client sent.
        onError: (e) => log("door.oauth_error", { code: e.code, status: e.status, reason: e.internal?.reason })
      })
    };
    doors.set(issuer, door);
  }
  return door;
}

export function doorIsOpen(env: Env, url: URL): boolean {
  return doorOf(env, url) !== null;
}

const metadataUrl = (door: Door): string => `${door.issuer}/.well-known/oauth-protected-resource/mcp`;

/** The challenge a 401 at /mcp carries. With the door open it names the metadata, so a client can find the door. */
export function mcpChallenge(env: Env, url: URL): string {
  const door = doorOf(env, url);
  if (door) return `Bearer realm="${door.brand.realm}", resource_metadata="${metadataUrl(door)}"`;
  return isKotsuHost(url) ? 'Bearer realm="kotsu-lab"' : 'Bearer realm="sell-your-soul"';
}

/**
 * The API key id an access token stands for, or null when the token opens nothing here: unknown, expired, revoked,
 * issued for another address, or for a key that is gone. Throws when storage fails, so the caller can answer 503.
 */
export async function doorKeyId(env: Env, url: URL, token: string): Promise<string | null> {
  const door = doorOf(env, url);
  if (!door) return null;
  const found = await door.server.validateToken<DoorProps>(door.resource, token, env);
  if (!found || found.audience !== door.resource) return null;
  const id = (found.props as Partial<DoorProps> | null | undefined)?.api_key_id;
  if (typeof id !== "string" || !KEY_ID.test(id)) return null;
  const row = await env.DB.prepare("SELECT id FROM api_keys WHERE id = ? AND revoked_at IS NULL").bind(id).first<{ id: string }>();
  return row ? id : null;
}

// ---------------------------------------------------------------------------------------------------------------
// The door's own paths
// ---------------------------------------------------------------------------------------------------------------

const isDoorPath = (path: string): boolean =>
  path === "/authorize" || path.startsWith("/oauth/") || path.startsWith("/.well-known/oauth-");

/** Null when the path is not the door's, or the door is shut (the caller keeps its old answer for those paths). */
export async function handleDoor(request: Request, env: Env, ctx: ExecutionContext, path: string): Promise<Response | null> {
  if (!isDoorPath(path)) return null;
  const url = new URL(request.url);
  const door = doorOf(env, url);
  if (!door) return null;

  if (path === "/authorize") {
    if (request.method !== "GET" && request.method !== "HEAD") return errorResponse("method_not_allowed", {}, { Allow: "GET" });
    return authorizePage(request, env, door, url);
  }
  if (path === "/oauth/approve") {
    if (request.method !== "POST") return errorResponse("method_not_allowed", {}, { Allow: "POST" });
    return approve(request, env, door);
  }
  if (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp") {
    if (request.method !== "GET" && request.method !== "HEAD") return errorResponse("method_not_allowed", {}, { Allow: "GET" });
    return json(
      { resource: door.resource, authorization_servers: [door.issuer], bearer_methods_supported: ["header"], resource_name: door.brand.name },
      200,
      { "Access-Control-Allow-Origin": "*" }
    );
  }
  // Discovery, registration, token and revocation are the library's.
  return door.server.fetch(request, env, ctx);
}

/** The door's static page from the assets layer (`/authorize`, or Kotsu Lab's). A redirect to its clean address is followed once. */
async function staticPage(env: Env, url: URL, door: Door): Promise<Response> {
  let res = await env.ASSETS.fetch(new Request(new URL(door.brand.page, url).toString()));
  if (res.status >= 300 && res.status < 400) {
    const to = res.headers.get("Location");
    if (to) res = await env.ASSETS.fetch(new Request(new URL(to, url).toString()));
  }
  return res;
}

type PageFacts =
  | { handle: string; client: string; domain: string | null; host: string; loopback: boolean }
  | { error: "bad_request" };

/** The page with the request's facts in one attribute on <body>. Text from the client stays text: the page sets it with textContent. */
function withFacts(page: Response, facts: PageFacts, extra: Headers | null, status: number): Response {
  const headers = new Headers(extra ?? undefined);
  headers.delete("Location");
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  for (const [k, val] of Object.entries(SECURITY_HEADERS)) headers.set(k, val);
  const rewritten = new HTMLRewriter()
    .on("body", {
      element(el) {
        el.setAttribute("data-door", JSON.stringify(facts));
      }
    })
    .transform(new Response(page.body, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  return new Response(rewritten.body, { status, headers });
}

// Control characters become spaces (the class \p{Cc}), then the text is cut to a length the page can show.
const clip = (s: string, max: number): string => s.replace(/\p{Cc}/gu, " ").trim().slice(0, max);

async function authorizePage(request: Request, env: Env, door: Door, url: URL): Promise<Response> {
  const page = await staticPage(env, url, door);
  if (!page.ok) return errorResponse("server_error");
  // Opened by hand, or by the site check: no request to decide on. The page says so itself.
  if (!url.searchParams.has("client_id")) return page;

  const oauth = door.server.getOAuthApi(env);
  try {
    const authRequest = await oauth.parseAuthRequest(request);
    const details = await oauth.describeConsent(authRequest);
    const consent = await oauth.beginConsent(authRequest);
    return withFacts(
      page,
      {
        handle: consent.handle,
        client: clip(details.clientName, 60),
        domain: details.clientDomain ? clip(details.clientDomain, 120) : null,
        host: clip(details.redirectHost, 120),
        loopback: details.redirectIsLoopback
      },
      consent.headers,
      200
    );
  } catch (e) {
    // Only a request whose client and redirect address were checked may be sent back to the client.
    if (e instanceof AuthorizationError && e.redirectTo) return Response.redirect(e.redirectTo, 302);
    if (e instanceof AuthorizationError || e instanceof CimdFetchError) {
      log("door.bad_request", { class: e.name });
      return withFacts(page, { error: "bad_request" }, null, 400);
    }
    throw e;
  }
}

const APPROVE_BODY = v.object({
  handle: v.string({ minBytes: 1, maxBytes: 1024 }),
  decision: v.oneOf("approve", "deny")
});

function bearerOf(request: Request): string | null {
  const m = /^Bearer ([^\s]{1,200})$/i.exec(request.headers.get("Authorization") ?? "");
  return m ? m[1]! : null;
}

/** The redirect as JSON, so the page can go there itself, with the cookies the library wants set. */
function sendBack(redirectTo: string, from: Headers): Response {
  const res = json({ redirect_to: redirectTo });
  for (const c of from.getSetCookie()) res.headers.append("Set-Cookie", c);
  return res;
}

async function approve(request: Request, env: Env, door: Door): Promise<Response> {
  // The page is on this door's own host. A form or script on another site, or on the other door's host, never gets this far.
  if (request.headers.get("Origin") !== door.issuer) return errorResponse("invalid_input", { extra: { field: "(origin)" } });

  if (env.RL_IP?.limit) {
    const ip = request.headers.get("CF-Connecting-IP") ?? request.headers.get("X-Real-IP") ?? "local";
    // A limiter that cannot run never blocks: the handle and its cookie are the real guard.
    const ok = await hashIp(env.IP_SALT ?? "", ip, new Date())
      .then((h) => env.RL_IP.limit({ key: `door:${h}` }))
      .then((r) => r.success, () => true);
    if (!ok) return errorResponse("rate_limited");
  }

  const body = await parseBody(request, 4096, APPROVE_BODY);
  if (!body.ok) return body.response;
  const { handle, decision } = body.value;
  const oauth = door.server.getOAuthApi(env);

  try {
    if (decision === "deny") {
      const denied = await oauth.denyConsent(request, handle);
      return sendBack(denied.redirectTo, denied.headers);
    }

    // The key first: a wrong key must not use up the handle.
    const key = bearerOf(request);
    const db = env.DB as unknown as Db;
    const hasher = hasherFromEnv(env);
    const found = key ? await lookupApiKey(db, hasher, key) : ({ found: false } as const);
    if (!found.found) return errorResponse("wrong_key", { message: WRONG_API_KEY });
    if (await isFrozen(db as never, found.keyId)) return errorResponse("key_frozen");

    const approved = await oauth.approveConsent(request, handle, { scope: [] });
    const props: DoorProps = { api_key_id: found.keyId };
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request,
      userId: await grantUserId(hasher, found.keyId),
      metadata: {},
      scope: [],
      props
    });
    log("door.let_in", { loopback: LOOPBACK_HOST.test(safeHost(redirectTo)) });
    return sendBack(redirectTo, approved.headers);
  } catch (e) {
    if (e instanceof AuthorizationError) return errorResponse("door_expired");
    throw e;
  }
}

/**
 * The grant's user id. The library writes it into every code and token it hands the client, so it is a keyed hash
 * of the key id, never the id itself. The same key always gives the same value, so letting the same agent in again
 * replaces its old grant.
 */
async function grantUserId(hasher: KeyHasher, keyId: string): Promise<string> {
  const digest = await hashKey(hasher, "door-user/" + keyId);
  return "u_" + digest.slice(0, 32);
}

function safeHost(u: string): string {
  try {
    return new URL(u).hostname;
  } catch {
    return "";
  }
}
