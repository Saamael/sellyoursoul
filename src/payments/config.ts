// Payment settings, read from vars and secrets. Every rail is off unless its settings are complete, and the reason
// it is off is a short code a page or a log can show. No value is ever echoed (a secret in the wrong var stays unseen).
//
// Vars (wrangler.jsonc):
//   X402_NETWORK            base-sepolia (default) | base. Mainnet needs a real HOUSE_WALLET and a mainnet facilitator:
//                           CDP keys, or X402_FACILITATOR_URL set to a keyless one (e.g. PayAI).
//   HOUSE_WALLET            the LLC's public receiving address (0x...). Placeholder text means x402 and USDC are off.
//   X402_FREE_START         true (default) | false. On mainnet, a new wallet's first US$1 of answers is free (not settled).
//   X402_FACILITATOR_URL    optional override. Default: x402.org on testnet, Coinbase CDP on mainnet (needs its keys).
//   TOPUPS_ENABLED          true | false (default false).
//   TOPUP_METHODS           comma list from usdc_signed, usdc_transfer, stripe, paypal. Default: usdc_signed,usdc_transfer.
//   BASE_RPC_URL            JSON-RPC endpoint for the network, needed by usdc_transfer and payout checks.
//   TOPUP_TESTNET_OK        true only on preview: lets test USDC, and a Stripe test key, buy (preview-only) paid credit.
//                           Production never sets it.
//   PAYPAL_ENV              sandbox (default) | live.
//   PAYOUT_HOLD_DAYS        default 30. PAYOUT_MIN_MICRO default 10,000,000 (US$10).
//   PAYOUT_METHODS          comma list from usdc_base, stripe_connect. Default: usdc_base. stripe_connect is a bank
//                           payout through Stripe Connect, for sellers in the US; it needs STRIPE_SECRET_KEY, and a
//                           test key only works where TOPUP_TESTNET_OK is true.
//   PAYOUT_STRIPE_FEE_FIXED_MICRO, PAYOUT_STRIPE_FEE_BPS   what a bank payout costs the seller: a fixed part
//                           (default 2,250,000 = US$2.25) plus basis points of the payout (default 25 = 0.25%).
//                           It is Stripe's own price for the payout, passed on. Check Stripe's Connect pricing.
// Secrets:
//   CDP_API_KEY_ID, CDP_API_KEY_SECRET      Coinbase Developer Platform key, only for the CDP facilitator.
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET  Stripe secret (or restricted) key and the webhook endpoint's signing
//                                           secret. The key's own prefix says test or live; there is no mode var.
//   PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID
//   ADMIN_SECRET                             founder-only routes (payout report and recording).

import { isAddress, networkByName, type UsdcNetwork } from './chains.ts';

export const CDP_FACILITATOR_URL = 'https://api.cdp.coinbase.com/platform/v2/x402';
export const TESTNET_FACILITATOR_URL = 'https://x402.org/facilitator';

export type TopupMethod = 'usdc_signed' | 'usdc_transfer' | 'stripe' | 'paypal';
const ALL_METHODS: readonly TopupMethod[] = ['usdc_signed', 'usdc_transfer', 'stripe', 'paypal'];

/**
 * What a card buys: fixed packs, in whole cents. The credit a card top-up adds comes from this table (through the
 * top-up row made from it), never from an amount in a webhook.
 */
export const CARD_PACKS_CENTS: readonly number[] = [1000, 2000, 5000];

export interface PaymentsEnv {
  HOUSE_WALLET?: string;
  X402_NETWORK?: string;
  X402_FACILITATOR_URL?: string;
  X402_FREE_START?: string;
  TOPUPS_ENABLED?: string;
  TOPUP_METHODS?: string;
  TOPUP_TESTNET_OK?: string;
  BASE_RPC_URL?: string;
  PAYPAL_ENV?: string;
  PAYOUT_HOLD_DAYS?: string;
  PAYOUT_MIN_MICRO?: string;
  PAYOUTS_ENABLED?: string;
  PAYOUT_METHODS?: string;
  PAYOUT_STRIPE_FEE_FIXED_MICRO?: string;
  PAYOUT_STRIPE_FEE_BPS?: string;
  CDP_API_KEY_ID?: string;
  CDP_API_KEY_SECRET?: string;
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_WEBHOOK_ID?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  ADMIN_SECRET?: string;
}

export type Off<R extends string> = { on: false; reason: R };

export type X402Config =
  | {
      on: true;
      network: UsdcNetwork;
      payTo: `0x${string}`;
      facilitatorUrl: string;
      /** Mainnet free start for new wallets (X402_FREE_START, default on). */
      freeStart: boolean;
      /** Sent only to the CDP facilitator. Required for it on mainnet. */
      cdp: { keyId: string; secret: string } | null;
    }
  | Off<'no_wallet' | 'bad_network' | 'mainnet_needs_facilitator' | 'bad_facilitator_url'>;

export interface PaymentsConfig {
  x402: X402Config;
  topups: {
    enabled: boolean;
    methods: TopupMethod[];
    rpcUrl: string | null;
    testnetOk: boolean;
    minMicro: number;
    maxMicro: number;
  };
  paypal:
    | { on: true; env: 'sandbox' | 'live'; clientId: string; clientSecret: string; webhookId: string | null }
    | Off<'not_configured' | 'bad_env'>;
  /** `live` is read from the key's prefix. Without a webhook secret refunds and disputes would go unseen, so it is off. */
  stripe: { on: true; live: boolean; secretKey: string; webhookSecret: string } | Off<'not_configured' | 'bad_key' | 'no_webhook_secret'>;
  payouts: { enabled: boolean; holdDays: number; minMicro: number; stripe: StripePayoutsConfig };
}

/** Bank payouts through Stripe Connect. Sellers can set them up as soon as this is on; money moves only when payouts are enabled. */
export type StripePayoutsConfig =
  | { on: true; live: boolean; secretKey: string; feeFixedMicro: number; feeBps: number; country: 'US' }
  | Off<'method_off' | 'not_configured' | 'bad_key' | 'test_key'>;

export type PayoutMethodKind = 'usdc_base' | 'stripe_connect';

/**
 * What a bank payout of `grossMicro` costs the seller, and what reaches their bank. The transfer is whole cents, so
 * the part of a cent that does not fit stays in the seller's balance: `takenMicro` is what leaves it.
 */
export function stripePayoutSplit(grossMicro: number, c: { feeFixedMicro: number; feeBps: number }): { feeMicro: number; transferCents: number; takenMicro: number } {
  const feeMicro = c.feeFixedMicro + Math.ceil((grossMicro * c.feeBps) / 10_000);
  const transferCents = Math.max(0, Math.floor((grossMicro - feeMicro) / 10_000));
  return { feeMicro, transferCents, takenMicro: transferCents > 0 ? transferCents * 10_000 + feeMicro : 0 };
}

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

function intOr(v: string | undefined, dflt: number, min: number, max: number): number {
  if (!nonEmpty(v) || !/^\d{1,12}$/.test(v)) return dflt;
  const n = Number(v);
  return n >= min && n <= max ? n : dflt;
}

function httpsUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function parseX402(env: PaymentsEnv): X402Config {
  const network = networkByName(nonEmpty(env.X402_NETWORK) ? env.X402_NETWORK.trim() : 'base-sepolia');
  if (!network) return { on: false, reason: 'bad_network' };
  // The zero address is a placeholder: USDC sent there is burned (security audit 2026-11-19).
  if (!isAddress(env.HOUSE_WALLET) || /^0x0{40}$/i.test(env.HOUSE_WALLET)) return { on: false, reason: 'no_wallet' };
  const keys = nonEmpty(env.CDP_API_KEY_ID) && nonEmpty(env.CDP_API_KEY_SECRET) ? { keyId: env.CDP_API_KEY_ID.trim(), secret: env.CDP_API_KEY_SECRET } : null;
  const url = nonEmpty(env.X402_FACILITATOR_URL) ? env.X402_FACILITATOR_URL.trim().replace(/\/+$/, '') : network.testnet ? TESTNET_FACILITATOR_URL : CDP_FACILITATOR_URL;
  if (!httpsUrl(url)) return { on: false, reason: 'bad_facilitator_url' };
  const isCdp = new URL(url).host === new URL(CDP_FACILITATOR_URL).host;
  // Mainnet never falls back to testnet: test money must never buy a real answer that pays a seller. It runs with
  // the CDP facilitator and its keys, or with a facilitator the founder named that needs none.
  if (!network.testnet) {
    if (isCdp && !keys) return { on: false, reason: 'mainnet_needs_facilitator' };
    if (url === TESTNET_FACILITATOR_URL) return { on: false, reason: 'mainnet_needs_facilitator' };
  }
  // The CDP key is only ever sent to CDP, never to another facilitator.
  return { on: true, network, payTo: env.HOUSE_WALLET, facilitatorUrl: url, cdp: isCdp ? keys : null, freeStart: env.X402_FREE_START !== 'false' };
}

export function parsePayments(env: PaymentsEnv): PaymentsConfig {
  const x402 = parseX402(env);
  const wanted = nonEmpty(env.TOPUP_METHODS) ? env.TOPUP_METHODS.split(',').map((s) => s.trim()) : ['usdc_signed', 'usdc_transfer'];
  const methods = ALL_METHODS.filter((m) => wanted.includes(m));
  const rpcUrl = nonEmpty(env.BASE_RPC_URL) && httpsUrl(env.BASE_RPC_URL.trim()) ? env.BASE_RPC_URL.trim() : null;

  let paypal: PaymentsConfig['paypal'];
  const ppEnv = nonEmpty(env.PAYPAL_ENV) ? env.PAYPAL_ENV.trim() : 'sandbox';
  if (ppEnv !== 'sandbox' && ppEnv !== 'live') paypal = { on: false, reason: 'bad_env' };
  else if (nonEmpty(env.PAYPAL_CLIENT_ID) && nonEmpty(env.PAYPAL_CLIENT_SECRET)) {
    paypal = { on: true, env: ppEnv, clientId: env.PAYPAL_CLIENT_ID.trim(), clientSecret: env.PAYPAL_CLIENT_SECRET, webhookId: nonEmpty(env.PAYPAL_WEBHOOK_ID) ? env.PAYPAL_WEBHOOK_ID.trim() : null };
  } else paypal = { on: false, reason: 'not_configured' };

  let stripe: PaymentsConfig['stripe'];
  const sk = nonEmpty(env.STRIPE_SECRET_KEY) ? env.STRIPE_SECRET_KEY.trim() : '';
  const mode = /^(?:sk|rk)_(test|live)_[A-Za-z0-9]{10,250}$/.exec(sk);
  if (sk === '') stripe = { on: false, reason: 'not_configured' };
  else if (!mode) stripe = { on: false, reason: 'bad_key' };
  else if (!nonEmpty(env.STRIPE_WEBHOOK_SECRET) || !/^whsec_[A-Za-z0-9+/=_-]{10,250}$/.test(env.STRIPE_WEBHOOK_SECRET.trim())) stripe = { on: false, reason: 'no_webhook_secret' };
  else stripe = { on: true, live: mode[1] === 'live', secretKey: sk, webhookSecret: env.STRIPE_WEBHOOK_SECRET.trim() };

  const payoutMethods = nonEmpty(env.PAYOUT_METHODS) ? env.PAYOUT_METHODS.split(',').map((s) => s.trim()) : ['usdc_base'];
  let stripePayouts: StripePayoutsConfig;
  if (!payoutMethods.includes('stripe_connect')) stripePayouts = { on: false, reason: 'method_off' };
  else if (sk === '') stripePayouts = { on: false, reason: 'not_configured' };
  else if (!mode) stripePayouts = { on: false, reason: 'bad_key' };
  // A test key must never "pay" a real seller balance, as test USDC must never buy real credit.
  else if (mode[1] !== 'live' && env.TOPUP_TESTNET_OK !== 'true') stripePayouts = { on: false, reason: 'test_key' };
  else {
    stripePayouts = {
      on: true,
      live: mode[1] === 'live',
      secretKey: sk,
      feeFixedMicro: intOr(env.PAYOUT_STRIPE_FEE_FIXED_MICRO, 2_250_000, 0, 100_000_000),
      feeBps: intOr(env.PAYOUT_STRIPE_FEE_BPS, 25, 0, 1_000),
      country: 'US',
    };
  }

  return {
    x402,
    topups: {
      enabled: env.TOPUPS_ENABLED === 'true',
      methods,
      rpcUrl,
      testnetOk: env.TOPUP_TESTNET_OK === 'true',
      minMicro: 10_000_000,
      maxMicro: 500_000_000,
    },
    paypal,
    stripe,
    payouts: {
      enabled: env.PAYOUTS_ENABLED === 'true',
      holdDays: intOr(env.PAYOUT_HOLD_DAYS, 30, 0, 180),
      minMicro: intOr(env.PAYOUT_MIN_MICRO, 10_000_000, 1_000_000, 1_000_000_000),
      stripe: stripePayouts,
    },
  };
}

/** Whether a top-up method can run now, and why not. */
export function methodStatus(cfg: PaymentsConfig, m: TopupMethod): { ok: true } | { ok: false; reason: string } {
  if (!cfg.topups.enabled) return { ok: false, reason: 'topups_off' };
  if (!cfg.topups.methods.includes(m)) return { ok: false, reason: 'method_off' };
  if (m === 'paypal') return cfg.paypal.on ? { ok: true } : { ok: false, reason: `paypal_${cfg.paypal.reason}` };
  if (m === 'stripe') {
    if (!cfg.stripe.on) return { ok: false, reason: `stripe_${cfg.stripe.reason}` };
    // A Stripe test key must never buy real credit in production, as for test USDC.
    if (!cfg.stripe.live && !cfg.topups.testnetOk) return { ok: false, reason: 'stripe_test_key' };
    return { ok: true };
  }
  if (!cfg.x402.on) return { ok: false, reason: `x402_${cfg.x402.reason}` };
  // Test USDC must never buy real credit in production.
  if (cfg.x402.network.testnet && !cfg.topups.testnetOk) return { ok: false, reason: 'testnet' };
  if (m === 'usdc_transfer' && !cfg.topups.rpcUrl) return { ok: false, reason: 'no_rpc_url' };
  return { ok: true };
}

export type TopUpsState = 'live' | 'test mode' | 'coming soon';

/** What pages and agents are told about top-ups: the methods that can run now, and whether they use test money. */
export function topUpsOpen(cfg: PaymentsConfig): { state: TopUpsState; methods: TopupMethod[] } {
  const methods = ALL_METHODS.filter((m) => methodStatus(cfg, m).ok);
  if (methods.length === 0) return { state: 'coming soon', methods: [] };
  const test = methods.every((m) =>
    m === 'paypal' ? cfg.paypal.on && cfg.paypal.env === 'sandbox' : m === 'stripe' ? cfg.stripe.on && !cfg.stripe.live : cfg.x402.on && cfg.x402.network.testnet,
  );
  return { state: test ? 'test mode' : 'live', methods };
}
