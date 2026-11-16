// The founder's gift candles: one request mints a new key holding free credit, for an early expert to try the site.
//
//   POST /api/admin/keys/gift   Authorization: Bearer <ADMIN_SECRET>
//   body { amount_cents: 100..5000, per_soul_max: 5..100, idem_key: 8..64 of [A-Za-z0-9_-], note?: 1..80 chars, no "@" }
//
// Order, as on every founder route: the per-IP limiter, then the secret (adminOk), then the body.
// The credit is free credit (src/keys/gift.ts): it pays souls 0 and takes at most `per_soul_max` answers from one soul.
// The same idem_key a second time mints nothing and answers `gift_idem_used`: the first key was shown once and cannot
// be shown again. A pool that cannot cover the amount answers `gift_pool_short` with what the pool holds.
//
// The key is in the reply only: never in a log line. `note` is the founder's own label; it is echoed back so it sits
// next to the key in the founder's records, and it is not stored (there is no table for it). It may not hold "@",
// so an email address cannot end up in it.

import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { parseBody } from '../http/validate.ts';
import { parseConfig } from '../config.ts';
import { log } from '../log/redact.ts';
import { centsToMicro, GIFT_IDEM_RE, GIFT_MAX_CENTS, GIFT_MIN_CENTS, GIFT_PER_SOUL_MAX, GIFT_PER_SOUL_MIN, mintGiftKey } from '../keys/gift.ts';
import { adminOk } from './earnings.ts';
import { dbOf, hasherOf, ipKeyOf, nowOf, overLimit, type Req } from './keys.ts';

const BODY = v.object({
  amount_cents: v.integer(GIFT_MIN_CENTS, GIFT_MAX_CENTS),
  per_soul_max: v.integer(GIFT_PER_SOUL_MIN, GIFT_PER_SOUL_MAX),
  idem_key: v.string({ minBytes: 8, maxBytes: 64, pattern: GIFT_IDEM_RE }),
  note: v.optional(v.string({ minBytes: 1, maxBytes: 80, pattern: /^[^@\p{Cc}]+$/u })),
});

export async function adminGiftKey(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  if (!(await adminOk(r))) return errorResponse('admin_only');
  const body = await parseBody(r.request, 1024, BODY);
  if (!body.ok) return body.response;
  const { amount_cents: cents, per_soul_max: perSoulMax, idem_key: idemKey, note } = body.value;

  const res = await mintGiftKey({ db: dbOf(r.env), hasher: hasherOf(r.env), idemKey, amountMicro: centsToMicro(cents), perSoulMax, now: nowOf(r) });
  if (!res.ok) {
    if (res.reason === 'idem_used') return errorResponse('gift_idem_used');
    return errorResponse('gift_pool_short', { extra: { pool_micro: res.poolMicro } });
  }
  log('admin.gift_key', { amount_micro: res.amountMicro, per_soul_max: res.perSoulMax });
  const price = parseConfig(r.env).priceMicro;
  return json(
    {
      api_key: res.apiKey,
      key_id: res.keyId,
      amount_cents: cents,
      free_micro_usd: res.amountMicro,
      per_soul_max: res.perSoulMax,
      answers_left: Math.floor(res.amountMicro / price),
      ...(note !== undefined ? { note } : {}),
      message: 'Shown once. Free credit: answers from it pay the soul nothing, and this key takes at most per_soul_max free answers from one soul.',
    },
    201,
  );
}
