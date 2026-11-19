// POST /api/x402/ask: one answer for one x402 payment, no API key (PAYMENTS.md, flow A).
//
//   No payment header -> 402. The PAYMENT-REQUIRED header holds the x402 v2 challenge (base64 JSON); the body holds
//                        the same terms as an x402 v1 challenge ({ x402Version: 1, error: string, accepts }), plus
//                        `code`, `reason`, `message` and `charged_micro`. v2 clients read the header, v1 clients the
//                        body, so both kinds of standard client can pay with no person.
//   A valid payment   -> in PAYMENT-SIGNATURE (v2) or X-PAYMENT (v1). The answer service runs; a billable answer is
//                        settled and returned with PAYMENT-RESPONSE and X-PAYMENT-RESPONSE. Not covered, needs
//                        context and refused are returned free, unsettled.
//   Payments off      -> 503 payments_off, with the free path an agent can take instead (`use_instead`).
// Body: { soul_id, question (3..2000 bytes), context? }. The payment nonce is the retry key: sending the same signed
// payment again returns the same answer and never charges twice.

import { FtsChunkSearch } from '../answer/fts.ts';
import { askSoul, type AskSoulDeps } from '../answer/service.ts';
import { createModelClient } from '../anthropic/client-factory.ts';
import { parseConfig } from '../config.ts';
import type { Env } from '../env.ts';
import { errorBody, isErrorCode } from '../http/errors.ts';
import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody, type Schema } from '../http/validate.ts';
import { parsePayments } from '../payments/config.ts';
import { networkByCaip2, usdcString } from '../payments/chains.ts';
import {
  decodeHeader,
  encodeHeader,
  H_REQUIRED,
  H_RESPONSE,
  H_SIGNATURE,
  H_V1_PAYMENT,
  H_V1_RESPONSE,
  HttpFacilitator,
  paymentRequiredV1,
  type PaymentRequired,
} from '../payments/x402.ts';
import { payAndAsk, type X402AskDeps } from '../payments/x402-answer.ts';
import { clientIp, DEMO_GRANT_MICRO, ipKeyOf, overLimit, type ApiDeps, type Req } from './keys.ts';
import { DEMO_KEYS_PER_IP_PER_DAY } from '../keys/mint.ts';
import { suggestSoul } from './souls.ts';

export const MAX_X402_BODY_BYTES = 16_000;

const plainObject: Schema<Record<string, unknown>> = (value, path) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? { ok: true, value: value as Record<string, unknown> } : { ok: false, field: path };

const BODY = v.object({
  soul_id: v.string({ minBytes: 1, maxBytes: 64, pattern: /^[A-Za-z0-9_-]+$/ }),
  question: v.string({ minBytes: 3, maxBytes: 2000 }),
  context: v.optional(plainObject),
});


/** Everything payAndAsk needs except the ask itself. Null when x402 is off (the reason is returned instead). */
const X402_FREE_STARTS_PER_DAY_DEFAULT = 25;

/** X402_FREE_STARTS_PER_DAY: a whole number from 0 to 10,000 (0 switches free starts off). Anything else reads as the default. */
export function x402FreeStartsPerDay(env: Env): number {
  const raw = (env.X402_FREE_STARTS_PER_DAY ?? '').trim();
  return /^\d{1,5}$/.test(raw) && Number(raw) <= 10_000 ? Number(raw) : X402_FREE_STARTS_PER_DAY_DEFAULT;
}

export function x402Setup(env: Env, deps: ApiDeps, ip?: string): { ok: true; base: Omit<X402AskDeps, 'ask'> } | { ok: false; reason: string } {
  const cfg = parsePayments(env);
  if (!cfg.x402.on) return { ok: false, reason: cfg.x402.reason };
  if (!env.KEY_PEPPER) return { ok: false, reason: 'no_pepper' };
  const facilitator = deps.facilitator ?? new HttpFacilitator({ url: cfg.x402.facilitatorUrl, cdp: cfg.x402.cdp, fetchImpl: deps.fetchImpl });
  return {
    ok: true,
    base: {
      db: env.DB,
      facilitator,
      network: cfg.x402.network,
      payTo: cfg.x402.payTo,
      pepper: env.KEY_PEPPER,
      now: () => (deps.now ?? Date.now)(),
      freeStart: cfg.x402.freeStart && ip !== undefined ? { grantMicro: DEMO_GRANT_MICRO, ipSalt: env.IP_SALT ?? '', ip, maxPerDay: DEMO_KEYS_PER_IP_PER_DAY, maxAllPerDay: x402FreeStartsPerDay(env) } : undefined,
    },
  };
}

/** The answer service for a shadow key, the way POST /api/ask runs it. */
export function askRunner(
  env: Env,
  deps: ApiDeps,
  waitUntil: (p: Promise<unknown>) => void,
  q: { soulId: string; question: string; context?: Record<string, unknown>; channel: 'web' | 'mcp' },
): X402AskDeps['ask'] {
  return async ({ keyId, idemKey, newId }) => {
    const cfg = parseConfig(env);
    const client = deps.client ?? createModelClient(env, { stub: deps.stub });
    const search = new FtsChunkSearch(env.DB);
    const askDeps: AskSoulDeps = {
      db: env.DB,
      client,
      search,
      pickModel: cfg.pickModel,
      answerModel: cfg.answerModel,
      fallbackModel: cfg.fallbackModel,
      capNusd: cfg.monthlyCapNusd,
      waitUntil,
      suggest: (question, exclude) => suggestSoul(env.DB, search, question, exclude),
      now: deps.now,
      newId,
    };
    return askSoul(askDeps, { keyId, soulId: q.soulId, question: q.question, context: q.context, idemKey, channel: q.channel });
  };
}

/** The free path an agent can take while wallet payments are off. The same words serve REST and MCP. */
export function useInstead(site: string) {
  return {
    free_key: `POST ${site}/api/keys/agent with {"device_name": "<name of this computer>"}: one free key, worth 20 answers`,
    ask: `POST ${site}/api/ask with Authorization: Bearer <api_key> and {"soul_id", "question", "idem_key"}`,
    mcp: `${site}/mcp with Authorization: Bearer <api_key>`,
    docs: `${site}/llms.txt`,
  };
}

export const PAYMENTS_OFF_MESSAGE =
  'Paying with a wallet is switched off on this site right now, and no date is set. Nothing was charged. ' +
  'Take a free API key instead: POST /api/keys/agent with {"device_name": "<name of this computer>"}, then ask with POST /api/ask. ' +
  'The steps are in use_instead and at /llms.txt.';

/** What the 402 says in words: the price, the network, and how a client pays it. */
function challengeMessage(code: 'payment_required' | 'payment_invalid' | 'payment_failed', required: PaymentRequired): string {
  const req = required.accepts[0];
  const network = req ? networkByCaip2(req.network) : null;
  const price = req && network ? `${usdcString(Number(req.amount))} USDC on ${network.label} (${network.caip2})` : 'the amount in accepts';
  const how =
    'An x402 client pays by itself: it signs the payment and sends the same request again with it in PAYMENT-SIGNATURE ' +
    '(x402 v2, terms in the PAYMENT-REQUIRED header) or X-PAYMENT (x402 v1, terms in accepts below).';
  switch (code) {
    case 'payment_required':
      return `This answer costs ${price}, paid only if the soul answers. Nothing was charged. ${how}`;
    case 'payment_invalid':
      return `That payment did not check out (${required.error}). Nothing was charged. Sign a new payment for ${price} to the payTo address. ${how}`;
    case 'payment_failed':
      return `The payment didn’t go through (${required.error}), so the answer was held back. Nothing was charged. Check the wallet holds ${price}, then sign a new payment.`;
  }
}

export async function postX402Ask(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const setup = x402Setup(r.env, r.deps, clientIp(r.request));
  if (!setup.ok) {
    const site = parseConfig(r.env).siteUrl || r.url.origin;
    return errorResponse('payments_off', { message: PAYMENTS_OFF_MESSAGE, extra: { reason: setup.reason, use_instead: useInstead(site) } });
  }
  const body = await parseBody(r.request, MAX_X402_BODY_BYTES, BODY);
  if (!body.ok) return body.response;

  // v2 sends PAYMENT-SIGNATURE, v1 sends X-PAYMENT. Both are base64 JSON; checkPayload reads the version inside.
  const header = r.request.headers.get(H_SIGNATURE) ?? r.request.headers.get(H_V1_PAYMENT);
  const payment = header === null ? null : decodeHeader(header) ?? { malformed: true };
  const result = await payAndAsk(
    { ...setup.base, ask: askRunner(r.env, r.deps, (p) => r.ctx.waitUntil(p), { soulId: body.value.soul_id, question: body.value.question, context: body.value.context, channel: 'web' }) },
    {
      soulId: body.value.soul_id,
      question: body.value.question,
      payment,
      resource: { url: `${parseConfig(r.env).siteUrl}/api/x402/ask`, description: 'One answer from an expert soul on Sell Your Soul', mimeType: 'application/json' },
    },
  );

  switch (result.kind) {
    case 'payment_required': {
      const message = challengeMessage(result.code, result.required);
      // The body is the v1 challenge, so `error` is a string here, not the usual error object.
      const v1 = paymentRequiredV1(result.required, message);
      return json(
        { ...v1, code: result.code, reason: result.required.error, message, charged_micro: 0 },
        402,
        { [H_REQUIRED]: encodeHeader(result.required) },
      );
    }
    case 'error': {
      const code = isErrorCode(result.code) ? result.code : 'answer_failed';
      return json(errorBody(code, { message: result.message }), result.http);
    }
    case 'reply': {
      const headers: Record<string, string> = {};
      if (result.settlement) {
        headers[H_RESPONSE] = encodeHeader(result.settlement);
        headers[H_V1_RESPONSE] = headers[H_RESPONSE];
      }
      return json(result.reply, 200, headers);
    }
  }
}
