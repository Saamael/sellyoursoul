// Key routes (task 1.14) and the helpers every REST handler shares: the request context, the
// Authorization header, per-IP and per-key rate limits.
//
//   POST /api/keys/demo   Turnstile token (and, optionally, a device mark) in the body -> one free API key ($1,
//                         starter edition, candle). Refused on hosting and VPN networks, for a device mark that
//                         already had its keys, and over the daily ceiling for everyone (src/keys/mint.ts).
//   POST /api/keys/agent  a computer's name in the body -> the same free key, for an agent with no browser
//                         (one per computer, a few per network per 30 days, a daily limit for everyone).
//   GET  /api/balance     API key -> paid and free credit apart, candle, edition when there is one.
//   GET  /api/pool        free keys left (src/api/pool.ts), per-IP rate limit.
//
// A key is read from `Authorization: Bearer <key>` or from a POST body, never from a path or query.
// A key leaves this Worker once: in the reply that mints it. No error, log line or header holds one.

import type { AnthropicClient } from '../anthropic/client.ts';
import { parseConfig } from '../config.ts';
import type { Env } from '../env.ts';
import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody } from '../http/validate.ts';
import type { Db } from '../keys/db.ts';
import { candleLevel } from '../keys/edition.ts';
import { hasherFromEnv, hashIp, type KeyHasher } from '../keys/hash.ts';
import { BROWSER_KEYS_PER_DAY_DEFAULT, countRefusal, DEVICE_MARK_RE, mintDemoKey, refusalKindOf } from '../keys/mint.ts';
import { cfOf, deviceMarkRule, hostingBlockOn, isHostingNetwork } from '../keys/network-kind.ts';
import { AGENT_KEYS_PER_DAY_DEFAULT, DEVICE_NAME_RE, mintAgentKey } from '../keys/agent-mint.ts';
import { lookupApiKey } from '../keys/store.ts';
import { containsKeyShaped } from '../answer/guards.ts';
import { verifyTurnstile } from '../keys/turnstile.ts';
import { buyerBalanceId, freeBalanceId, grantLedger } from '../ledger/service.ts';
import { log } from '../log/redact.ts';
import { poolHandler } from './pool.ts';
import type { Facilitator } from '../payments/x402.ts';
import { isFrozen } from '../payments/topups.ts';

/** Seams for tests and local runs. In production none is set. */
export interface ApiDeps {
  /** Model client used instead of the real one. */
  client?: AnthropicClient;
  /** Used when `MODEL_STUB=1`. The stub lives under test/, so src/ never imports it. */
  stub?: AnthropicClient;
  /** Fetch used for the Turnstile siteverify call. */
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** x402 facilitator used instead of the HTTP one (tests). */
  facilitator?: Facilitator;
}

export interface Req {
  request: Request;
  env: Env;
  ctx: Pick<ExecutionContext, 'waitUntil'>;
  deps: ApiDeps;
  url: URL;
  params: Record<string, string>;
}

export type Handler = (r: Req) => Promise<Response>;

/** The free key: US$1 of free credit (R-Y1). */
export const DEMO_GRANT_MICRO = 1_000_000;

export const nowOf = (r: Req): number => (r.deps.now ?? Date.now)();

export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Real-IP') ?? 'local';
}

export function hasherOf(env: Env): KeyHasher {
  return hasherFromEnv(env);
}

export function dbOf(env: Env): Db {
  return env.DB as unknown as Db;
}

/** The key in `Authorization: Bearer <key>`, or null. Nothing else carries a key. */
export function bearerKey(request: Request): string | null {
  const m = /^Bearer ([^\s]{1,200})$/i.exec(request.headers.get('Authorization') ?? '');
  return m ? m[1]! : null;
}

/** Daily IP hash, the same one the quotas use. The raw IP goes nowhere else. */
export function ipKeyOf(r: Req): Promise<string> {
  return hashIp(r.env.IP_SALT ?? '', clientIp(r.request), new Date(nowOf(r)));
}

/** True when the limiter says stop. A missing binding or a limiter error never blocks (credit and quotas are the real limits). */
export async function overLimit(rl: RateLimit | undefined, key: string): Promise<boolean> {
  if (!rl) return false;
  try {
    return !(await rl.limit({ key })).success;
  } catch {
    return false;
  }
}

export type Auth = { ok: true; keyId: string; balanceId: string } | { ok: false; response: Response };

/** Resolve the API key in the Authorization header. Any failure is the same `wrong_key`. */
export async function authApiKey(r: Req): Promise<Auth> {
  const key = bearerKey(r.request);
  if (!key) return { ok: false, response: errorResponse('wrong_key') };
  const found = await lookupApiKey(dbOf(r.env), hasherOf(r.env), key);
  if (!found.found) return { ok: false, response: errorResponse('wrong_key') };
  // A key on hold after a payment dispute or a refund it already spent runs nothing (PAYMENTS.md, refunds).
  if (await isFrozen(dbOf(r.env), found.keyId)) return { ok: false, response: errorResponse('key_frozen') };
  return { ok: true, keyId: found.keyId, balanceId: found.balanceId };
}

// ---------- POST /api/keys/demo ----------

// `device_mark` stays optional: a page with an older api.js sends the token alone, and must keep working.
// `device_consent` is true when the visitor said yes to the question the page asks where the rule is "ask".
// There, a key is made only with that yes and a mark: no check, no free key (`candle_consent`).
const MINT_BODY = v.object({
  turnstile_token: v.string({ minBytes: 1, maxBytes: 2048 }),
  device_mark: v.optional(v.string({ minBytes: 66, maxBytes: 66, pattern: DEVICE_MARK_RE })),
  device_consent: v.optional(v.boolean()),
});

/** BROWSER_KEYS_PER_DAY: a whole number from 0 to 10,000. Anything else reads as the default. */
export function browserKeysPerDay(env: Env): number {
  const raw = (env.BROWSER_KEYS_PER_DAY ?? '').trim();
  return /^\d{1,5}$/.test(raw) && Number(raw) <= 10_000 ? Number(raw) : BROWSER_KEYS_PER_DAY_DEFAULT;
}

export async function mintDemo(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_MINT, await ipKeyOf(r))) return errorResponse('rate_limited');
  const body = await parseBody(r.request, 4096, MINT_BODY);
  if (!body.ok) return body.response;
  const cfg = parseConfig(r.env);

  // Turnstile first. Without a verified token nothing is written (P46). No secret configured fails closed.
  const verified = await verifyTurnstile(r.env.TURNSTILE_SECRET_KEY ?? '', body.value.turnstile_token, clientIp(r.request), r.deps.fetchImpl);
  if (!verified) return errorResponse('turnstile_failed');

  // Only after Turnstile, so a script cannot probe which networks are refused without passing it.
  const net = cfOf(r.request);
  const now = new Date(nowOf(r));
  if (hostingBlockOn(r.env) && isHostingNetwork(net.asn, net.org)) {
    await countRefusal(dbOf(r.env), 'hosting', now);
    return errorResponse('candle_vpn');
  }
  // A mark is used where the page reads one without asking, or where it must ask and the visitor said yes
  // (device_consent: true). Under "ask" the check is the condition of the free key: without the yes and the mark
  // nothing is made, and a mark sent without the yes is dropped unread. key_origins.mark on a key made under
  // "ask" is the record of that yes. Under "off" a mark is dropped unread.
  const rule = deviceMarkRule(r.env, net);
  if (rule === 'ask' && !(body.value.device_consent === true && body.value.device_mark)) return errorResponse('candle_consent');
  const deviceMark = rule === 'off' ? null : (body.value.device_mark ?? null);

  const res = await mintDemoKey({
    db: dbOf(r.env),
    hasher: hasherOf(r.env),
    ledger: grantLedger,
    ipSalt: r.env.IP_SALT ?? '',
    ip: clientIp(r.request),
    now,
    grantMicro: DEMO_GRANT_MICRO,
    edition: true,
    deviceMark,
    asn: net.asn,
    maxBrowserPerDay: browserKeysPerDay(r.env),
  });
  if (!res.ok) {
    const kind = refusalKindOf(res.error);
    if (kind) await countRefusal(dbOf(r.env), kind, now);
    return errorResponse(res.error);
  }
  log('key_minted', { kind: 'demo' });
  return json(
    {
      api_key: res.apiKey,
      edition: res.edition,
      candle: candleLevel(DEMO_GRANT_MICRO, DEMO_GRANT_MICRO),
      paid_micro_usd: 0,
      free_micro_usd: DEMO_GRANT_MICRO,
      answers_left: Math.floor(DEMO_GRANT_MICRO / cfg.priceMicro),
    },
    201,
  );
}

// ---------- POST /api/keys/agent ----------

const AGENT_BODY = v.object({ device_name: v.string({ minBytes: 2, maxBytes: 256, pattern: DEVICE_NAME_RE }) });

/** AGENT_KEYS_PER_DAY: a whole number from 0 to 10,000. Anything else reads as the default. */
export function agentKeysPerDay(env: Env): number {
  const raw = (env.AGENT_KEYS_PER_DAY ?? '').trim();
  return /^\d{1,5}$/.test(raw) && Number(raw) <= 10_000 ? Number(raw) : AGENT_KEYS_PER_DAY_DEFAULT;
}

/**
 * The free key an agent asks for itself. There is no browser check here, so the limits in src/keys/agent-mint.ts
 * carry the weight: one key per computer and a few per network per 30 days, and a daily limit for everyone.
 * The reply is the only place the key appears, as with the browser's key.
 */
export async function mintAgent(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_MINT, await ipKeyOf(r))) return errorResponse('rate_limited');
  const body = await parseBody(r.request, 1024, AGENT_BODY);
  if (!body.ok) return body.response;
  // A key pasted where the computer's name goes is refused before anything reads it further.
  if (containsKeyShaped(body.value.device_name)) return errorResponse('secret_in_input');
  const cfg = parseConfig(r.env);
  const res = await mintAgentKey({
    db: dbOf(r.env),
    hasher: hasherOf(r.env),
    ledger: grantLedger,
    ipSalt: r.env.IP_SALT ?? '',
    ip: clientIp(r.request),
    deviceName: body.value.device_name,
    now: new Date(nowOf(r)),
    grantMicro: DEMO_GRANT_MICRO,
    maxPerDay: agentKeysPerDay(r.env),
    asn: cfOf(r.request).asn,
  });
  if (!res.ok) return errorResponse(res.error);
  log('key_minted', { kind: 'agent' });
  const site = cfg.siteUrl !== '' ? cfg.siteUrl : r.url.origin;
  return json(
    {
      api_key: res.apiKey,
      edition: res.edition,
      candle: candleLevel(DEMO_GRANT_MICRO, DEMO_GRANT_MICRO),
      paid_micro_usd: 0,
      free_micro_usd: DEMO_GRANT_MICRO,
      answers_left: Math.floor(DEMO_GRANT_MICRO / cfg.priceMicro),
      // How to keep it: the key is shown once, and this computer gets no second one for 30 days.
      keep: {
        mcp_url: `${site}/mcp`,
        header: 'Authorization: Bearer <api_key>',
        env: 'SELL_YOUR_SOUL_API_KEY',
        note: 'Save this key now, in an environment variable or your MCP settings on this computer, where only its owner can read it. It is shown once. Do not print it in a chat or commit it to a repository. Anyone who holds it can spend its credit.',
      },
      // How to use it straight away, with no MCP server to add and no person: two plain requests.
      use: {
        find: `GET ${site}/api/souls?q=<your question>&limit=3`,
        ask: `POST ${site}/api/ask`,
        ask_body: { soul_id: '<soul_id from find>', question: '<your question>', idem_key: '<8 to 64 characters, new for each question>' },
        price_micro: cfg.priceMicro,
        note: 'Send the key as Authorization: Bearer <api_key>. The price comes off the key when the soul answers. Nothing is charged when it cannot cover the question.',
      },
    },
    201,
  );
}

// ---------- GET /api/balance ----------

interface BalanceRow {
  paid: number | null;
  free: number | null;
  edition: number | null;
  candle_ref_micro: number;
}

export async function balance(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const auth = await authApiKey(r);
  if (!auth.ok) return auth.response;
  if (await overLimit(r.env.RL_KEY, auth.keyId)) return errorResponse('rate_limited');
  const cfg = parseConfig(r.env);
  const row = await r.env.DB.prepare(
    'SELECT (SELECT amount FROM balances WHERE id = ?1) AS paid, (SELECT amount FROM balances WHERE id = ?2) AS free, ' +
      'k.edition AS edition, k.candle_ref_micro AS candle_ref_micro FROM api_keys k WHERE k.id = ?3',
  )
    .bind(buyerBalanceId(auth.keyId), freeBalanceId(auth.keyId), auth.keyId)
    .first<BalanceRow>();
  if (!row) return errorResponse('wrong_key');
  const paid = row.paid ?? 0;
  const free = row.free ?? 0;
  return json({
    paid_micro_usd: paid,
    free_micro_usd: free,
    answers_left: Math.floor((paid + free) / cfg.priceMicro),
    price_micro: cfg.priceMicro,
    candle: candleLevel(paid + free, row.candle_ref_micro),
    ...(row.edition !== null ? { edition: row.edition } : {}),
  });
}

// ---------- GET /api/pool ----------

export async function pool(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  return poolHandler(dbOf(r.env), nowOf(r));
}
