// GET /api/site: the public settings the pages need at run time, so one static build serves preview and
// production. Nothing here is secret: the Turnstile site key is public by design (it sits in every page that
// shows the widget). No key, hash, balance or buyer data.
//
//   { mcp_url, price_micro, turnstile_site_key, free_keys }
//
// `free_keys` is false when the server cannot mint a free key (no Turnstile site key or secret), so a page
// can say so instead of showing a button that always fails.

import { parseConfig } from '../config.ts';
import { json } from '../http/respond.ts';
import type { Req } from './keys.ts';

const SITE_KEY_RE = /^[0-9A-Za-z_-]{1,100}$/;

export interface SiteBody {
  mcp_url: string;
  price_micro: number;
  turnstile_site_key: string | null;
  free_keys: boolean;
}

export function siteBody(env: Req['env'], origin: string): SiteBody {
  const cfg = parseConfig(env);
  const raw = (env.TURNSTILE_SITE_KEY ?? '').trim();
  const siteKey = SITE_KEY_RE.test(raw) ? raw : null;
  const base = cfg.siteUrl !== '' ? cfg.siteUrl : origin;
  return {
    mcp_url: `${base}/mcp`,
    price_micro: cfg.priceMicro,
    turnstile_site_key: siteKey,
    free_keys: siteKey !== null && Boolean(env.TURNSTILE_SECRET_KEY),
  };
}

export async function site(r: Req): Promise<Response> {
  const res = json(siteBody(r.env, r.url.origin));
  res.headers.set('Cache-Control', 'public, max-age=60');
  return res;
}
