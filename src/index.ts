// The Worker. Static pages come from the assets layer; this code runs first only for the paths the
// backend owns (wrangler.jsonc run_worker_first). Built routes live in src/api/. A backend path that
// is not built yet still answers 503 JSON, so nothing half-works.

import { sweepExpired } from './ledger/service.ts';
import { errorResponse } from './http/respond.ts';
import { log } from './log/redact.ts';
import type { Env } from './env.ts';
import { postAsk } from './api/ask.ts';
import { handleGoogleAuth } from './api/google-auth.ts';
import { balance, mintAgent, mintDemo, pool, type ApiDeps, type Handler } from './api/keys.ts';
import { adminPostSoul, adminPutLook, deleteSoulRoute, listSouls, postSoul, publish, putSoul, soulCard, soulLook } from './api/souls.ts';
import { handleMcp } from './mcp/handler.ts';
import { handleDoor, isKotsuHost } from './mcp/door.ts';
import { handleX402Mcp } from './mcp/x402-door.ts';
import { postX402Ask } from './api/x402.ts';
import { adminPayoutReport, adminRecordPayout, adminResolveTopup, adminSetTax, getEarnings, putPayoutMethod } from './api/earnings.ts';
import { adminStripePayoutRun, postStripePayoutMethod } from './api/payouts-stripe.ts';
import { captureTopup, claimTopup, confirmTopup, getTopupRoute, payTopup, paypalWebhook, postTopup, stripeWebhook } from './api/topups.ts';
import { stats } from './api/stats.ts';
import { postDemoSoul } from './api/admin.ts';
import { adminGiftKey } from './api/admin-gift.ts';
import { adminOverview } from './api/admin-overview.ts';
import { getSoulStats } from './api/soul-stats.ts';
import { adminWatch, adminWatchAct, adminWatchScan } from './api/admin-watch.ts';
import { purgeWatch, runWatch, SCAN_EVERY_MINUTES } from './watch/scan.ts';
import { site } from './api/site.ts';
import { containsKeyShaped } from './answer/guards.ts';
import { purgeOldAnswerText } from './answer/retention.ts';
import { purgeOldGaps } from './answer/gaps.ts';
import { looksPerDay, runLookJobs, type ImageShrinker } from './souls/look-jobs.ts';
import { parsePayments } from './payments/config.ts';
import { reconcileX402 } from './payments/x402-reconcile.ts';

export type { ApiDeps } from './api/keys.ts';

// Keep in step with scripts/_headers (static pages) and src/http/respond.ts (every JSON reply).
const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src https://challenges.cloudflare.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

const NOT_LIVE = {
  error: 'not_live',
  message: 'Answers are not live yet. Nothing was charged or saved. Try again soon.',
};

function notLive(): Response {
  return new Response(JSON.stringify(NOT_LIVE), {
    status: 503,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '3600',
      ...SECURITY_HEADERS,
    },
  });
}

/** One row per built REST route. The path may hold `:name` segments. */
export interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  handler: Handler;
}

export const ROUTES: readonly Route[] = [
  { method: 'POST', path: '/api/souls', handler: postSoul },
  { method: 'PUT', path: '/api/soul', handler: putSoul },
  { method: 'DELETE', path: '/api/soul', handler: deleteSoulRoute },
  { method: 'POST', path: '/api/soul/versions/:n/publish', handler: publish },
  { method: 'GET', path: '/api/souls', handler: listSouls },
  { method: 'GET', path: '/api/souls/:slug', handler: soulCard },
  { method: 'GET', path: '/api/pool', handler: pool },
  { method: 'POST', path: '/api/keys/demo', handler: mintDemo },
  { method: 'POST', path: '/api/keys/agent', handler: mintAgent },
  { method: 'GET', path: '/api/balance', handler: balance },
  { method: 'POST', path: '/api/ask', handler: postAsk },
  { method: 'POST', path: '/api/x402/ask', handler: postX402Ask },
  { method: 'POST', path: '/api/topups', handler: postTopup },
  { method: 'GET', path: '/api/topups/:id', handler: getTopupRoute },
  { method: 'POST', path: '/api/topups/:id/pay', handler: payTopup },
  { method: 'POST', path: '/api/topups/:id/claim', handler: claimTopup },
  { method: 'POST', path: '/api/topups/:id/confirm', handler: confirmTopup },
  { method: 'POST', path: '/api/webhooks/stripe', handler: stripeWebhook },
  { method: 'POST', path: '/api/topups/:id/capture', handler: captureTopup },
  { method: 'POST', path: '/api/webhooks/paypal', handler: paypalWebhook },
  { method: 'GET', path: '/api/soul/earnings', handler: getEarnings },
  { method: 'GET', path: '/api/soul/stats', handler: getSoulStats },
  { method: 'PUT', path: '/api/soul/payout-method', handler: putPayoutMethod },
  { method: 'POST', path: '/api/soul/payout-method/stripe', handler: postStripePayoutMethod },
  { method: 'POST', path: '/api/admin/souls', handler: adminPostSoul },
  { method: 'PUT', path: '/api/admin/souls/:soul_id/look', handler: adminPutLook },
  { method: 'GET', path: '/api/souls/:slug/look', handler: soulLook },
  { method: 'GET', path: '/api/admin/payouts/report', handler: adminPayoutReport },
  { method: 'POST', path: '/api/admin/payouts', handler: adminRecordPayout },
  { method: 'POST', path: '/api/admin/payouts/stripe-run', handler: adminStripePayoutRun },
  { method: 'PUT', path: '/api/admin/tax/:soul_id', handler: adminSetTax },
  { method: 'POST', path: '/api/admin/topups/:id/resolve', handler: adminResolveTopup },
  { method: 'GET', path: '/api/stats', handler: stats },
  { method: 'POST', path: '/api/admin/demo-souls', handler: postDemoSoul },
  { method: 'POST', path: '/api/admin/keys/gift', handler: adminGiftKey },
  { method: 'GET', path: '/api/admin/overview', handler: adminOverview },
  { method: 'GET', path: '/api/admin/watch', handler: adminWatch },
  { method: 'POST', path: '/api/admin/watch/scan', handler: adminWatchScan },
  { method: 'POST', path: '/api/admin/watch/act', handler: adminWatchAct },
  { method: 'GET', path: '/api/site', handler: site },
];

/** Designed in design 7.1 but not built yet, on a path that a built route shares. They keep the 503. None today. */
const UNBUILT: ReadonlySet<string> = new Set<string>();

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/');
  const s = path.split('/');
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    const want = p[i]!;
    const got = s[i]!;
    if (want.startsWith(':')) {
      if (got === '') return null;
      try {
        params[want.slice(1)] = decodeURIComponent(got);
      } catch {
        return null;
      }
    } else if (want !== got) {
      return null;
    }
  }
  return params;
}

/** Adds the design's security headers to a reply that lacks them. The body is passed on as it is. */
function withSecurityHeaders(res: Response): Response {
  let missing = false;
  for (const k of Object.keys(SECURITY_HEADERS)) if (!res.headers.has(k)) missing = true;
  if (!missing) return res;
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!headers.has(k)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** True when Cloudflare's edge saw this request arrive over plain HTTP. Local dev and tests never set CF-Visitor. */
export function arrivedOverHttp(request: Request): boolean {
  const v = request.headers.get('CF-Visitor');
  return v !== null && /"scheme"\s*:\s*"http"/.test(v);
}

/** True for a write a browser sent on behalf of another site. Agents and servers send neither header and pass. */
export function crossSiteWrite(request: Request, siteUrl: string | undefined): boolean {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return false;
  const site = request.headers.get('Sec-Fetch-Site');
  if (site !== null) return site === 'cross-site' || site === 'same-site';
  const origin = request.headers.get('Origin');
  if (origin === null) return false;
  const own = new URL(request.url).origin;
  let configured = own;
  try {
    if (siteUrl) configured = new URL(siteUrl).origin;
  } catch {
    /* keep the request's own origin */
  }
  return origin !== own && origin !== configured;
}

async function route(request: Request, env: Env, ctx: ExecutionContext, deps: ApiDeps): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

  // A bearer key must never cross plain HTTP. Refuse, never redirect: a redirect lets the key travel first.
  if (arrivedOverHttp(request) && (path.startsWith('/api/') || path === '/mcp' || path.startsWith('/mcp/') || path.startsWith('/x402/') || path.startsWith('/oauth/') || path.startsWith('/auth/google/') || path === '/authorize')) {
    return errorResponse('https_required');
  }

  if (path.startsWith('/auth/google/')) {
    return handleGoogleAuth(request, env, deps, url, path);
  }

  // MCP (task 1.15). /x402/mcp is the x402 wallet door, routed on by the handler.
  if (path === '/mcp' || path.startsWith('/mcp/') || path === '/x402/mcp' || path.startsWith('/x402/mcp/')) {
    if (path === '/x402/mcp' || path.startsWith('/x402/mcp/')) return handleX402Mcp(request, env, ctx, deps);
    return handleMcp(request, env, ctx, {
      ...(deps.client ? { client: deps.client } : {}),
      ...(deps.now ? { now: deps.now } : {}),
      ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });
  }

  if (path.startsWith('/api/')) {
    // Another website must not make its visitors' browsers write here: uploads and free keys cost money (security audit 2026-11-19).
    if (crossSiteWrite(request, env.SITE_URL)) return errorResponse('cross_site');
    // A key never travels in a path or query (security.md). Refuse before anything reads it.
    let decoded = url.pathname + url.search;
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      /* keep the raw form */
    }
    if (containsKeyShaped(decoded)) return errorResponse('invalid_input', { extra: { field: '(url)' } });

    const allowed: string[] = [];
    for (const r of ROUTES) {
      const params = matchPath(r.path, path);
      if (!params) continue;
      if (r.method === request.method) return r.handler({ request, env, ctx, deps, url, params });
      allowed.push(r.method);
    }
    if (UNBUILT.has(`${request.method} ${path}`)) return notLive();
    if (allowed.length > 0) return errorResponse('method_not_allowed', {}, { Allow: allowed.join(', ') });
    return notLive();
  }

  // Kotsu Lab's MCP host shows its own plain page at its root (design/kotsu/), not the Sell Your Soul home. On every
  // other host "/" falls through to the assets below, as before.
  if (path === '/' && (request.method === 'GET' || request.method === 'HEAD') && isKotsuHost(url)) {
    return env.ASSETS.fetch(new Request(new URL('/kotsu/', url).toString(), { method: request.method }));
  }

  // The key door (task 3.2): /authorize, /oauth/* and the two discovery documents. Null when the path is not
  // the door's or the door is shut (no OAUTH_KV), and then the answers below are the ones from before it was built.
  const door = await handleDoor(request, env, ctx, path);
  if (door) return door;

  const backend =
    path.startsWith('/oauth/') || path.startsWith('/.well-known/oauth-');
  return backend ? notLive() : env.ASSETS.fetch(request);
}

export function createWorker(deps: ApiDeps = {}) {
  return {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      try {
        return withSecurityHeaders(await route(request, env, ctx, deps));
      } catch (e) {
        // The class of the failure only. A message could hold request text.
        log('api_error', { class: e instanceof Error ? e.name : 'unknown' });
        return errorResponse('server_error');
      }
    },

    /** Every minute: release holds that passed their time, and move soul pictures a step. Every 10 minutes: the farming watch. Hourly: the purges. */
    async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
      if (controller.cron !== '* * * * *') return;
      ctx.waitUntil(
        sweepExpired({ db: env.DB, now: Date.now() })
          .then((n) => {
            if (n > 0) log('sweep_expired', { released: n });
          })
          .catch((e: unknown) => log('sweep_failed', { class: e instanceof Error ? e.name : 'unknown' })),
      );
      // Every minute, when Leonardo's key is set: souls that need a picture move one step (src/souls/look-jobs.ts).
      if (env.LEONARDO_API_KEY) {
        ctx.waitUntil(
          runLookJobs({
            db: env.DB,
            bucket: env.SOULS,
            assets: env.ASSETS,
            images: env.IMAGES as unknown as ImageShrinker | undefined,
            apiKey: env.LEONARDO_API_KEY,
            perDay: looksPerDay(env),
            now: Date.now(),
            fetchImpl: deps.fetchImpl,
          })
            .then((r) => {
              if (r.queued > 0 || r.done > 0 || r.failed > 0) log('look.run', { queued: r.queued, done: r.done, failed: r.failed });
            })
            .catch((e: unknown) => log('look.run_failed', { class: e instanceof Error ? e.name : 'unknown' })),
        );
      }
      const minute = new Date(controller.scheduledTime).getUTCMinutes();
      // Every 10 minutes: the farming watch reads the recent answers, opens alerts, holds payouts where paid
      // answers are involved, and emails the founder (src/watch/).
      if (minute % SCAN_EVERY_MINUTES === 0) {
        ctx.waitUntil(
          runWatch({ db: env.DB, now: Date.now(), env })
            .then((r) => {
              if (r.opened > 0 || r.payouts_held > 0) log('watch.scan', { opened: r.opened, held: r.payouts_held, notify: r.notify });
            })
            .catch((e: unknown) => log('watch.scan_failed', { class: e instanceof Error ? e.name : 'unknown' })),
        );
      }
      // Every 10 minutes, at minute 5 so it never shares a run with the watch: x402 settlements left 'settling' or
      // 'pending' are closed, and a capture whose payment never landed is reversed (src/payments/x402-reconcile.ts).
      if (minute % 10 === 5) {
        const pay = parsePayments(env);
        const rpc = pay.x402.on && pay.topups.rpcUrl ? { url: pay.topups.rpcUrl, payTo: pay.x402.payTo } : null;
        ctx.waitUntil(
          reconcileX402({ db: env.DB, now: Date.now(), rpc, fetchImpl: deps.fetchImpl })
            .then((r) => {
              if (r.stuck + r.stuckTopups + r.settled + r.failed + r.retried > 0) log('x402.reconcile', { ...r });
            })
            .catch((e: unknown) => log('x402.reconcile_run_failed', { class: e instanceof Error ? e.name : 'unknown' })),
        );
      }
      // Once an hour: answer text older than 30 days is deleted (R-S7). The rows, the costs and the ledger stay.
      // The watch's origin rows older than 90 days go at the same time.
      if (minute === 0) {
        ctx.waitUntil(purgeWatch(env.DB, Date.now()).catch((e: unknown) => log('watch.purge_failed', { class: e instanceof Error ? e.name : 'unknown' })));
        // Topics of uncovered questions older than 90 days go too (src/answer/gaps.ts).
        ctx.waitUntil(purgeOldGaps(env.DB, Date.now()).catch((e: unknown) => log('gaps.purge_failed', { class: e instanceof Error ? e.name : 'unknown' })));
        ctx.waitUntil(
          purgeOldAnswerText({ db: env.DB, now: Date.now() })
            .then((n) => {
              if (n > 0) log('answer_text_purged', { rows: n });
            })
            .catch((e: unknown) => log('purge_failed', { class: e instanceof Error ? e.name : 'unknown' })),
        );
      }
    },
  };
}

export default createWorker();
