// Stripe Checkout over fetch, no SDK (PAYMENTS.md, flow C). Only what card top-ups need:
//   create a Checkout Session (Stripe's own hosted page, cards only) -> the buyer pays there -> a signed webhook
//   and the buyer's return both end in the same credit. No card data ever reaches this server.
// Written against Stripe's API docs as read on 18 Nov 2026 and pinned to that API version.
// A webhook is believed only when its Stripe-Signature checks out; an unverified event changes nothing.

export const STRIPE_API = 'https://api.stripe.com';
export const STRIPE_VERSION = '2026-10-28.endive';
/** The only host a buyer is ever sent to for a card payment. The page checks it again (pay.js). */
export const STRIPE_CHECKOUT_ORIGIN = 'https://checkout.stripe.com';
/** Stripe's own default: a webhook signed more than five minutes ago is refused. */
export const SIGNATURE_TOLERANCE_S = 300;

export interface StripeOptions {
  secretKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export class StripeError extends Error {
  readonly status: number;
  constructor(what: string, status: number) {
    super(`stripe ${what} failed (${status})`);
    this.name = 'StripeError';
    this.status = status;
  }
}

/** Whole cents from micro-USD. Stripe takes the smallest currency unit. */
export const centsOf = (micro: number): number => Math.round(micro / 10_000);

/** What we read from a Checkout Session, from the API or from a webhook's data.object. Null when it is not one. */
export interface SessionView {
  id: string;
  /** 'open' | 'complete' | 'expired' */
  status: string;
  /** 'paid' | 'unpaid' | 'no_payment_required' */
  paymentStatus: string;
  amountTotalCents: number | null;
  currency: string | null;
  paymentIntent: string | null;
  topupId: string | null;
  livemode: boolean;
  url: string | null;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
/** An id that Stripe sends bare, or as an expanded object with an id. */
const idOf = (v: unknown): string | null => str(v) ?? (typeof v === 'object' && v !== null ? str((v as { id?: unknown }).id) : null);

export function sessionView(o: unknown): SessionView | null {
  if (typeof o !== 'object' || o === null) return null;
  const s = o as Record<string, unknown>;
  if (s.object !== 'checkout.session' || typeof s.id !== 'string' || !/^cs_[A-Za-z0-9_]{8,250}$/.test(s.id)) return null;
  const meta = (typeof s.metadata === 'object' && s.metadata !== null ? s.metadata : {}) as Record<string, unknown>;
  return {
    id: s.id,
    status: str(s.status) ?? '',
    paymentStatus: str(s.payment_status) ?? '',
    amountTotalCents: Number.isSafeInteger(s.amount_total) ? (s.amount_total as number) : null,
    currency: str(s.currency),
    paymentIntent: idOf(s.payment_intent),
    topupId: str(s.client_reference_id) ?? str(meta.topup_id),
    livemode: s.livemode === true,
    url: str(s.url),
  };
}

export class Stripe {
  private readonly o: StripeOptions;
  constructor(o: StripeOptions) {
    this.o = o;
  }

  private async call(method: 'GET' | 'POST', path: string, form?: URLSearchParams, idempotencyKey?: string): Promise<{ status: number; json: Record<string, unknown> }> {
    const f = this.o.fetchImpl ?? fetch;
    const headers: Record<string, string> = { Authorization: `Basic ${btoa(`${this.o.secretKey}:`)}`, 'Stripe-Version': STRIPE_VERSION };
    if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    const res = await f(STRIPE_API + path, { method, headers, body: form?.toString(), signal: AbortSignal.timeout(this.o.timeoutMs ?? 10_000) });
    let json: Record<string, unknown> = {};
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      /* empty body */
    }
    return { status: res.status, json };
  }

  /**
   * One Checkout Session for one top-up: one line, cards only, on Stripe's hosted page. The top-up id is the
   * idempotency key, the client_reference_id and the metadata on both the session and its payment, so a refund or a
   * dispute can be traced back.
   */
  async createSession(a: { topupId: string; amountMicro: number; name: string; successUrl: string; cancelUrl: string; expiresAtS: number }): Promise<{ sessionId: string; url: string; livemode: boolean }> {
    const form = new URLSearchParams({
      mode: 'payment',
      'allowed_payment_method_types[0]': 'card',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(centsOf(a.amountMicro)),
      'line_items[0][price_data][product_data][name]': a.name,
      client_reference_id: a.topupId,
      'metadata[topup_id]': a.topupId,
      'payment_intent_data[metadata][topup_id]': a.topupId,
      success_url: a.successUrl,
      cancel_url: a.cancelUrl,
      expires_at: String(a.expiresAtS),
    });
    const r = await this.call('POST', '/v1/checkout/sessions', form, `create-${a.topupId}`);
    if (r.status !== 200) throw new StripeError('create session', r.status);
    const s = sessionView(r.json);
    if (!s || !s.url || !isCheckoutUrl(s.url)) throw new StripeError('create session', 502);
    return { sessionId: s.id, url: s.url, livemode: s.livemode };
  }

  async retrieveSession(sessionId: string): Promise<SessionView | null> {
    if (!/^cs_[A-Za-z0-9_]{8,250}$/.test(sessionId)) return null;
    const r = await this.call('GET', `/v1/checkout/sessions/${sessionId}`);
    if (r.status !== 200) throw new StripeError('retrieve session', r.status);
    return sessionView(r.json);
  }
}

export function isCheckoutUrl(url: string): boolean {
  try {
    return new URL(url).origin === STRIPE_CHECKOUT_ORIGIN;
  } catch {
    return false;
  }
}

// ---------- webhook signature ----------

const hexOf = (buf: ArrayBuffer): string => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Same length and same characters, without stopping at the first difference. */
function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hexOf(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

export type SignatureCheck = { ok: true } | { ok: false; reason: 'no_header' | 'malformed' | 'no_match' | 'too_old' };

/**
 * Stripe's manual check (docs.stripe.com/webhooks, "Verify manually"): the header holds `t=<seconds>` and one or
 * more `v1=<hex>`; the signed text is `<t>.<raw body>`, HMAC-SHA256 with the endpoint's signing secret. Any matching
 * v1 is enough (two are sent while a secret is being rolled). Every other entry (v0, secret, destination, payload)
 * is ignored: they are not signed. `rawBody` must be the bytes as received, never re-serialised JSON.
 */
export async function verifySignature(rawBody: string, header: string | null, secret: string, nowS: number, toleranceS = SIGNATURE_TOLERANCE_S): Promise<SignatureCheck> {
  if (!header) return { ok: false, reason: 'no_header' };
  let t: string | null = null;
  const v1: string[] = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const val = part.slice(i + 1).trim();
    if (k === 't') t = val;
    else if (k === 'v1' && v1.length < 8) v1.push(val);
  }
  if (t === null || !/^\d{1,12}$/.test(t) || v1.length === 0) return { ok: false, reason: 'malformed' };
  const expected = await hmacSha256Hex(secret, `${t}.${rawBody}`);
  let match = false;
  for (const sig of v1) if (sameString(sig, expected)) match = true;
  if (!match) return { ok: false, reason: 'no_match' };
  if (Math.abs(nowS - Number(t)) > toleranceS) return { ok: false, reason: 'too_old' };
  return { ok: true };
}

/** A Stripe-Signature header for a body, as Stripe would send it. Tests and local tools only. */
export async function signPayload(rawBody: string, secret: string, tS: number): Promise<string> {
  return `t=${tS},v1=${await hmacSha256Hex(secret, `${tS}.${rawBody}`)}`;
}
