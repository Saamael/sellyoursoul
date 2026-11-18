// GET /api/site: the public settings the pages need at run time, so one static build serves preview and
// production. Nothing here is secret: the Turnstile site key is public by design (it sits in every page that
// shows the widget). No key, hash, balance or buyer data.
//
//   { mcp_url, price_micro, turnstile_site_key, free_keys, device_mark, device_mark_ask, key_door, top_ups }
//
// `key_door` is true when agents that cannot send a key (claude.ai, Claude Desktop, ChatGPT) can connect through
// the key door. The Connect page shows those steps as working only then.
//
// `device_mark` says whether the page computes a device mark, without asking, when someone asks for a free key.
// `device_mark_ask` says the page must ask the visitor first, and send the mark only with device_consent on a yes.
// On a no the page asks for no key: the server would refuse it (candle_consent).
// They are never both true: `device_mark` stays false where the page must ask, so an older api.js that knows only
// `device_mark` never computes a mark there. Both depend on where the visitor is (src/keys/network-kind.ts,
// deviceMarkRule), so the reply is cached privately only.
//
// `top_ups` says which ways to add credit can run now (`usdc_signed`, `usdc_transfer`, `stripe`, USDC first), on
// which network, the limits, and whether it is test money. `state` is "live", "test mode" or "coming soon".
// `card_packs_cents` is there only when a card can be used: the fixed amounts a card buys.
//
// `free_keys` is false when the server cannot mint a free key (no Turnstile site key or secret), so a page
// can say so instead of showing a button that always fails.

import { parseConfig } from '../config.ts';
import { CARD_PACKS_CENTS, parsePayments, topUpsOpen, type TopupMethod, type TopUpsState } from '../payments/config.ts';
import { json } from '../http/respond.ts';
import type { Req } from './keys.ts';
import { cfOf, deviceMarkRule } from '../keys/network-kind.ts';
import { doorIsOpen } from '../mcp/door.ts';

const SITE_KEY_RE = /^[0-9A-Za-z_-]{1,100}$/;

export interface SiteBody {
  mcp_url: string;
  price_micro: number;
  turnstile_site_key: string | null;
  free_keys: boolean;
  device_mark: boolean;
  device_mark_ask: boolean;
  /** True when the key door is open, so claude.ai, Claude Desktop and ChatGPT can connect (src/mcp/door.ts). */
  key_door: boolean;
  top_ups: {
    state: TopUpsState;
    methods: TopupMethod[];
    network: { caip2: string; chain_id: number; label: string; testnet: boolean } | null;
    min_cents: number;
    max_cents: number;
    card_packs_cents?: number[];
  };
}

export function siteBody(env: Req['env'], origin: string, markRule: 'read' | 'ask' | 'off' = 'off', keyDoor = false): SiteBody {
  const cfg = parseConfig(env);
  const raw = (env.TURNSTILE_SITE_KEY ?? '').trim();
  const siteKey = SITE_KEY_RE.test(raw) ? raw : null;
  const base = cfg.siteUrl !== '' ? cfg.siteUrl : origin;
  return {
    mcp_url: `${base}/mcp`,
    price_micro: cfg.priceMicro,
    turnstile_site_key: siteKey,
    free_keys: siteKey !== null && Boolean(env.TURNSTILE_SECRET_KEY),
    device_mark: markRule === 'read',
    device_mark_ask: markRule === 'ask',
    key_door: keyDoor,
    top_ups: topUpsBody(env),
  };
}

export async function site(r: Req): Promise<Response> {
  const res = json(siteBody(r.env, r.url.origin, deviceMarkRule(r.env, cfOf(r.request)), doorIsOpen(r.env, r.url)));
  // Private: the reply depends on the visitor's country, so no shared cache may hand it to someone else.
  res.headers.set('Cache-Control', 'private, max-age=60');
  return res;
}

function topUpsBody(env: Req['env']): SiteBody['top_ups'] {
  const p = parsePayments(env);
  const open = topUpsOpen(p);
  const usdc = open.methods.some((m) => m === 'usdc_signed' || m === 'usdc_transfer');
  return {
    state: open.state,
    methods: open.methods,
    network: usdc && p.x402.on ? { caip2: p.x402.network.caip2, chain_id: p.x402.network.chainId, label: p.x402.network.label, testnet: p.x402.network.testnet } : null,
    min_cents: p.topups.minMicro / 10_000,
    max_cents: p.topups.maxMicro / 10_000,
    ...(open.methods.includes('stripe') ? { card_packs_cents: [...CARD_PACKS_CENTS] } : {}),
  };
}
