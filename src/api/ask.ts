// POST /api/ask (design 7.2). Resolves the API key, applies the rate limits, then calls the same
// service that MCP `ask_soul` calls (src/answer/service.ts). Every reply is checked by the service's
// guards before it gets here; this file adds none of its own text.
//
// Body: { soul_id, question (3..2000 bytes), context?, idem_key (8..64 printable), history? (last 2, 4,000 bytes) }.
// The web page sends a fresh UUID for `idem_key` on each ask.

import { FtsChunkSearch } from '../answer/fts.ts';
import { askSoul } from '../answer/service.ts';
import { createModelClient } from '../anthropic/client-factory.ts';
import { parseConfig } from '../config.ts';
import { errorBody, isErrorCode } from '../http/errors.ts';
import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody, type Schema } from '../http/validate.ts';
import { originNet } from '../keys/origin.ts';
import { authApiKey, clientIp, nowOf, overLimit, ipKeyOf, type Req } from './keys.ts';
import { suggestSoul } from './souls.ts';

export const MAX_ASK_BODY_BYTES = 16_000;

/** A plain JSON object. The service checks its keys and values against the soul's intake fields. */
const plainObject: Schema<Record<string, unknown>> = (value, path) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? { ok: true, value: value as Record<string, unknown> }
    : { ok: false, field: path };

const ASK_BODY = v.object({
  soul_id: v.string({ minBytes: 1, maxBytes: 64, pattern: /^[A-Za-z0-9_-]+$/ }),
  question: v.string({ minBytes: 3, maxBytes: 2000 }),
  context: v.optional(plainObject),
  idem_key: v.string({ minBytes: 8, maxBytes: 64, pattern: /^[\x21-\x7e]+$/ }),
  history: v.optional(v.array(v.object({ q: v.string({ maxBytes: 2000 }), a: v.string({ maxBytes: 4000 }) }), 2)),
});

/** The asker's scrambled network for the farming watch, or undefined when the salt is not set. */
export async function askerNet(r: Pick<Req, 'env' | 'request'>): Promise<string | undefined> {
  try {
    return await originNet(r.env.IP_SALT ?? '', clientIp(r.request));
  } catch {
    return undefined;
  }
}

export async function postAsk(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const auth = await authApiKey(r);
  if (!auth.ok) return auth.response;
  if (await overLimit(r.env.RL_KEY, auth.keyId)) return errorResponse('rate_limited');
  const body = await parseBody(r.request, MAX_ASK_BODY_BYTES, ASK_BODY);
  if (!body.ok) return body.response;
  const cfg = parseConfig(r.env);

  let client;
  try {
    client = r.deps.client ?? createModelClient(r.env, { stub: r.deps.stub });
  } catch {
    return errorResponse('answer_failed');
  }
  const search = new FtsChunkSearch(r.env.DB);
  const result = await askSoul(
    {
      db: r.env.DB,
      client,
      search,
      pickModel: cfg.pickModel,
      answerModel: cfg.answerModel,
      fallbackModel: cfg.fallbackModel,
      capNusd: cfg.monthlyCapNusd,
      waitUntil: (p) => r.ctx.waitUntil(p),
      suggest: (question, exclude) => suggestSoul(r.env.DB, search, question, exclude),
      now: () => nowOf(r),
      originNet: await askerNet(r),
    },
    {
      keyId: auth.keyId,
      soulId: body.value.soul_id,
      question: body.value.question,
      context: body.value.context,
      idemKey: body.value.idem_key,
      channel: 'web',
      history: body.value.history,
    },
  );
  if (result.ok) return json(result.reply);
  const e = result.error;
  const code = isErrorCode(e.code) ? e.code : 'answer_failed';
  return json(errorBody(code, { message: e.message }), e.http);
}
