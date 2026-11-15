// POST /api/x402/ask: one answer for one x402 payment, no API key (PAYMENTS.md, flow A).
//
//   No PAYMENT-SIGNATURE header -> 402, PAYMENT-REQUIRED header (base64 JSON) and the same object in the body.
//   A valid payment            -> the answer service runs; a billable answer is settled and returned with
//                                 PAYMENT-RESPONSE. Not covered, needs context and refused are returned free, unsettled.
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
import { decodeHeader, encodeHeader, H_REQUIRED, H_RESPONSE, H_SIGNATURE, HttpFacilitator } from '../payments/x402.ts';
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
      freeStart: cfg.x402.freeStart && ip !== undefined ? { grantMicro: DEMO_GRANT_MICRO, ipSalt: env.IP_SALT ?? '', ip, maxPerDay: DEMO_KEYS_PER_IP_PER_DAY } : undefined,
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

export async function postX402Ask(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const setup = x402Setup(r.env, r.deps, clientIp(r.request));
  if (!setup.ok) return errorResponse('payments_off', { extra: { reason: setup.reason } }, { 'Retry-After': '3600' });
  const body = await parseBody(r.request, MAX_X402_BODY_BYTES, BODY);
  if (!body.ok) return body.response;

  const header = r.request.headers.get(H_SIGNATURE);
  const payment = header === null ? null : decodeHeader(header) ?? { malformed: true };
  const result = await payAndAsk(
    { ...setup.base, ask: askRunner(r.env, r.deps, (p) => r.ctx.waitUntil(p), { soulId: body.value.soul_id, question: body.value.question, context: body.value.context, channel: 'web' }) },
    {
      soulId: body.value.soul_id,
      payment,
      resource: { url: `${parseConfig(r.env).siteUrl}/api/x402/ask`, description: 'One answer from an expert soul on Sell Your Soul', mimeType: 'application/json' },
    },
  );

  switch (result.kind) {
    case 'payment_required': {
      const b = errorBody(result.code, { extra: { reason: result.required.error } });
      return json({ ...result.required, ...b }, 402, { [H_REQUIRED]: encodeHeader(result.required) });
    }
    case 'error': {
      const code = isErrorCode(result.code) ? result.code : 'answer_failed';
      return json(errorBody(code, { message: result.message }), result.http);
    }
    case 'reply': {
      const headers: Record<string, string> = {};
      if (result.settlement) headers[H_RESPONSE] = encodeHeader(result.settlement);
      return json(result.reply, 200, headers);
    }
  }
}
