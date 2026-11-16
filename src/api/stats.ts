// GET /api/stats (design 7.1): the two honest figures, paid answers and free tastes, never added
// together, and nothing ranked by them. Cached 5 seconds. No question, answer or key data.

import { errorResponse, json } from '../http/respond.ts';
import { ipKeyOf, overLimit, type Req } from './keys.ts';

export const STATS_CACHE_SECONDS = 5;

interface StatsRow {
  paid_answers: number;
  free_tastes: number;
  paid_to_souls_micro: number;
}

export async function stats(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const db = r.env.DB;
  const [row, bound, last] = await Promise.all([
    db.prepare('SELECT paid_answers, free_tastes, paid_to_souls_micro FROM stats WHERE id = 1').first<StatsRow>(),
    db
      .prepare("SELECT COUNT(*) AS n FROM souls WHERE status = 'listed' AND public = 1 AND is_test = 0 AND live_version IS NOT NULL AND blocked_at IS NULL")
      .first<{ n: number }>(),
    db
      .prepare(
        "SELECT s.name AS name, s.slug AS slug, a.settled_at AS at FROM answers a JOIN souls s ON s.id = a.soul_id " +
          "WHERE a.status = 'answered' AND s.public = 1 AND s.is_test = 0 ORDER BY a.settled_at DESC LIMIT 1",
      )
      .first<{ name: string | null; slug: string; at: number | null }>(),
  ]);
  const res = json({
    souls_bound: bound?.n ?? 0,
    paid_answers: row?.paid_answers ?? 0,
    free_tastes: row?.free_tastes ?? 0,
    paid_to_souls_micro: row?.paid_to_souls_micro ?? 0,
    last_answer: last && last.at !== null ? { soul_name: last.name ?? last.slug, at: last.at } : null,
  });
  res.headers.set('Cache-Control', `public, max-age=${STATS_CACHE_SECONDS}`);
  return res;
}
