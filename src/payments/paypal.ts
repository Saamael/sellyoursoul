// PayPal Orders v2 over fetch, no SDK (PAYMENTS.md, flow C). Only what top-ups need:
//   token -> create order (intent CAPTURE, custom_id = top-up id) -> buyer approves on PayPal -> capture.
// Webhooks are checked with PayPal's own verify-webhook-signature call; an unverified event changes nothing.

export const PAYPAL_API = { sandbox: 'https://api-m.sandbox.paypal.com', live: 'https://api-m.paypal.com' } as const;

export interface PayPalOptions {
  env: 'sandbox' | 'live';
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export class PayPalError extends Error {
  readonly status: number;
  constructor(what: string, status: number) {
    super(`paypal ${what} failed (${status})`);
    this.name = 'PayPalError';
    this.status = status;
  }
}

/** "10.00" from 10_000_000 micro-USD. PayPal takes whole cents. */
export function centsString(micro: number): string {
  const cents = Math.round(micro / 10_000);
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

/** Micro-USD from a PayPal amount string, or null when it is not a plain decimal. */
export function microFromValue(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, frac = ''] = value.split('.');
  return Number(whole) * 1_000_000 + Number(frac.padEnd(2, '0')) * 10_000;
}

export type CaptureResult =
  | { ok: true; captureId: string; amountMicro: number; customId: string | null }
  | { ok: false; reason: 'declined' | 'not_approved' | 'wrong_currency' | 'error' };

export class PayPal {
  private readonly o: PayPalOptions;
  private token: { value: string; until: number } | null = null;
  constructor(o: PayPalOptions) {
    this.o = o;
  }

  private get base(): string {
    return PAYPAL_API[this.o.env];
  }

  private async fetch(path: string, init: RequestInit): Promise<Response> {
    const f = this.o.fetchImpl ?? fetch;
    return f(this.base + path, { ...init, signal: AbortSignal.timeout(this.o.timeoutMs ?? 10_000) });
  }

  async accessToken(): Promise<string> {
    if (this.token && this.token.until > Date.now()) return this.token.value;
    const res = await this.fetch('/v1/oauth2/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`${this.o.clientId}:${this.o.clientSecret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) throw new PayPalError('token', res.status);
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new PayPalError('token', 502);
    this.token = { value: body.access_token, until: Date.now() + Math.max(60, (body.expires_in ?? 300) - 60) * 1000 };
    return body.access_token;
  }

  private async call(path: string, method: 'POST' | 'GET', body: unknown, requestId?: string): Promise<{ status: number; json: Record<string, unknown> }> {
    const headers: Record<string, string> = { Authorization: `Bearer ${await this.accessToken()}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
    if (requestId) headers['PayPal-Request-Id'] = requestId;
    const res = await this.fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    let json: Record<string, unknown> = {};
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      /* empty body */
    }
    return { status: res.status, json };
  }

  /** One order for one top-up. The top-up id is the idempotency key and the custom_id. */
  async createOrder(a: { topupId: string; amountMicro: number; returnUrl: string; cancelUrl: string }): Promise<{ orderId: string; approveUrl: string }> {
    const r = await this.call(
      '/v2/checkout/orders',
      'POST',
      {
        intent: 'CAPTURE',
        purchase_units: [
          { reference_id: a.topupId, custom_id: a.topupId, description: 'Sell Your Soul answer credit', amount: { currency_code: 'USD', value: centsString(a.amountMicro) } },
        ],
        payment_source: {
          paypal: {
            experience_context: { brand_name: 'Sell Your Soul', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW', return_url: a.returnUrl, cancel_url: a.cancelUrl },
          },
        },
      },
      `create-${a.topupId}`,
    );
    if (r.status !== 200 && r.status !== 201) throw new PayPalError('create order', r.status);
    const links = (r.json.links as { rel?: string; href?: string }[] | undefined) ?? [];
    const approve = links.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
    if (typeof r.json.id !== 'string' || !approve || !approve.startsWith('https://')) throw new PayPalError('create order', 502);
    return { orderId: r.json.id, approveUrl: approve };
  }

  async captureOrder(orderId: string, topupId: string): Promise<CaptureResult> {
    if (!/^[A-Z0-9]{8,32}$/.test(orderId)) return { ok: false, reason: 'error' };
    const r = await this.call(`/v2/checkout/orders/${orderId}/capture`, 'POST', {}, `capture-${topupId}`);
    if (r.status === 422) {
      const issue = ((r.json.details as { issue?: string }[] | undefined) ?? [])[0]?.issue ?? '';
      return { ok: false, reason: issue === 'ORDER_NOT_APPROVED' ? 'not_approved' : 'declined' };
    }
    if (r.status !== 200 && r.status !== 201) return { ok: false, reason: 'error' };
    return captureFromOrder(r.json);
  }

  /** PayPal's own check of a webhook. False on any doubt. */
  async verifyWebhook(headers: Headers, event: unknown, webhookId: string): Promise<boolean> {
    const h = (n: string) => headers.get(n) ?? '';
    const certUrl = h('paypal-cert-url');
    if (!h('paypal-transmission-id') || !h('paypal-transmission-sig') || !certUrl) return false;
    const r = await this.call('/v1/notifications/verify-webhook-signature', 'POST', {
      auth_algo: h('paypal-auth-algo'),
      cert_url: certUrl,
      transmission_id: h('paypal-transmission-id'),
      transmission_sig: h('paypal-transmission-sig'),
      transmission_time: h('paypal-transmission-time'),
      webhook_id: webhookId,
      webhook_event: event,
    });
    return r.status === 200 && r.json.verification_status === 'SUCCESS';
  }
}

/** The completed capture inside an order body. */
export function captureFromOrder(order: Record<string, unknown>): CaptureResult {
  const unit = ((order.purchase_units as Record<string, unknown>[] | undefined) ?? [])[0];
  const cap = (((unit?.payments as Record<string, unknown> | undefined)?.captures as Record<string, unknown>[] | undefined) ?? [])[0];
  if (!cap || cap.status !== 'COMPLETED') return { ok: false, reason: cap?.status === 'DECLINED' ? 'declined' : 'error' };
  const amount = cap.amount as { currency_code?: string; value?: string } | undefined;
  if (amount?.currency_code !== 'USD') return { ok: false, reason: 'wrong_currency' };
  const micro = microFromValue(amount.value);
  if (micro === null || typeof cap.id !== 'string') return { ok: false, reason: 'error' };
  const customId = typeof cap.custom_id === 'string' ? cap.custom_id : typeof unit?.custom_id === 'string' ? (unit.custom_id as string) : null;
  return { ok: true, captureId: cap.id, amountMicro: micro, customId };
}

/** The capture id a refund or reversal points at (its "up" link), or null. */
export function captureIdOfRefund(resource: Record<string, unknown>): string | null {
  const links = (resource.links as { rel?: string; href?: string }[] | undefined) ?? [];
  const up = links.find((l) => l.rel === 'up')?.href ?? '';
  const m = /\/v2\/payments\/captures\/([A-Z0-9]{8,32})$/.exec(up);
  return m ? m[1]! : null;
}
