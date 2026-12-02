// Soul routes (task 1.14): upload, new version, publish, list and card.
//
//   POST /api/souls                         upload a soul (NDJSON when asked), quotas only
//   PUT  /api/soul                          new draft version of the soul the key opens
//   POST /api/soul/versions/:n/publish      make a draft live (soul key)
//   POST /api/admin/souls[?demo=1]          founder seeding: same pipeline, no daily quota (Bearer ADMIN_SECRET)
//   GET  /api/souls?q=&limit=               search by question (soul_fts, 20 at most); with no q, the list (100 at most)
//   GET  /api/souls/:slug                   the card
//
// Lists and cards show `paying_buyers`, never an answer count (R-Y13). Only listed, public, non-test souls
// appear. No route returns soul text: chunk titles are not even listed here.

import { FtsChunkSearch, queryTokens } from '../answer/fts.ts';
import { adminOk } from './earnings.ts';
import { statusLabelOf } from '../answer/adapter.ts';
import type { Suggestion } from '../answer/service.ts';
import { createModelClient } from '../anthropic/client-factory.ts';
import { contextInputSchema, intakeForCard } from '../anthropic/intake.ts';
import type { IntakeField } from '../anthropic/soul-format.ts';
import { ConfigError, parseConfig, requireSecrets } from '../config.ts';
import { errorResponse, json } from '../http/respond.ts';
import { containsKeyShaped } from '../answer/guards.ts';
import { lookupSoulKey } from '../keys/store.ts';
import { log } from '../log/redact.ts';
import { publishWithKey } from '../souls/publish.ts';
import { deleteWithKey } from '../souls/delete.ts';
import { LOOK_CONTENT_TYPE, LOOK_MAX_BYTES, lookUrl, readLook, storeLook } from '../souls/look.ts';
import { findSouls, isWeakMatch, ratingOf } from '../mcp/tools.ts';
import { originNet } from '../keys/origin.ts';
import { handleUpload, uploadSlot, uploadSlotBack, type UploadDeps } from '../souls/upload.ts';
import { bearerKey, clientIp, dbOf, hasherOf, nowOf, overLimit, ipKeyOf, type Req } from './keys.ts';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const MAX_Q_CHARS = 100;
// The plain list shows everyone on the all-souls page; a search by question is ranked, so it stays short.
const MAX_LIST = 100;
const MAX_SEARCH = 20;
const DEFAULT_LIST = 10;
const MAX_TOKENS = 5;

// ---------- upload and new version ----------

function uploadDeps(r: Req, soulId?: string): UploadDeps {
  requireSecrets(r.env, ['KEY_PEPPER', 'IP_SALT']);
  const cfg = parseConfig(r.env);
  const client = r.deps.client ?? createModelClient(r.env, { stub: r.deps.stub });
  const now = new Date(nowOf(r));
  return {
    db: r.env.DB,
    bucket: r.env.SOULS,
    client,
    hasher: hasherOf(r.env),
    capNusd: cfg.monthlyCapNusd,
    checkModel: cfg.checkModel,
    siteUrl: cfg.siteUrl,
    priceMicro: cfg.priceMicro,
    now: r.deps.now,
    takeSlot: uploadSlot(r.env.DB, r.env.IP_SALT ?? '', clientIp(r.request), now),
    returnSlot: uploadSlotBack(r.env.DB, r.env.IP_SALT ?? '', clientIp(r.request), now),
    ...(soulId ? { soulId } : {}),
  };
}

export async function postSoul(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_UP, await ipKeyOf(r))) return errorResponse('rate_limited');
  let deps: UploadDeps;
  try {
    deps = uploadDeps(r);
  } catch (e) {
    // A set-up failure: names the class and, for a ConfigError, the setting names (never a value).
    log('upload.setup_failed', { error: e instanceof Error ? e.name : 'unknown', settings: e instanceof ConfigError ? e.names : null });
    return errorResponse('scan_unavailable');
  }
  return handleUpload(r.request, { ...deps, originNet: await originNet(r.env.IP_SALT ?? '', clientIp(r.request)).catch(() => undefined) });
}

/**
 * Founder seeding: the same scan and pipeline as POST /api/souls, without the per-network daily quota, for
 * loading demo souls and the founder's own souls (scripts/seed-souls.mjs). Bearer ADMIN_SECRET.
 * `?demo=1` labels the soul "Demo soul". The soul key comes back once, as for any upload.
 */
export async function adminPostSoul(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  if (!(await adminOk(r))) return errorResponse('admin_only');
  let deps: UploadDeps;
  try {
    deps = uploadDeps(r);
  } catch {
    return errorResponse('scan_unavailable');
  }
  const { takeSlot: _quota, ...rest } = deps;
  return handleUpload(r.request, { ...rest, markDemo: r.url.searchParams.get('demo') === '1' });
}

export async function putSoul(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_UP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const key = bearerKey(r.request);
  if (!key) return errorResponse('wrong_key');
  const found = await lookupSoulKey(dbOf(r.env), hasherOf(r.env), key);
  if (!found.found) return errorResponse('wrong_key');
  let deps: UploadDeps;
  try {
    deps = uploadDeps(r, found.soulId);
  } catch {
    return errorResponse('scan_unavailable');
  }
  return handleUpload(r.request, deps);
}

// ---------- a soul's own picture ----------

/** GET /api/souls/:slug/look: the picture of a listed soul. The address carries the revision, so it caches for a week. */
export async function soulLook(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const slug = r.params.slug ?? '';
  if (!SLUG_RE.test(slug)) return errorResponse('soul_not_found');
  const look = await readLook(r.env.DB, r.env.SOULS, slug);
  if (!look) return errorResponse('soul_not_found');
  return new Response(look.body, {
    status: 200,
    headers: {
      'Content-Type': LOOK_CONTENT_TYPE[look.type],
      'Content-Length': String(look.size),
      'Cache-Control': 'public, max-age=604800, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** PUT /api/admin/souls/:soul_id/look (admin secret): the body is a PNG, WebP or JPEG of at most 600,000 bytes. */
export async function adminPutLook(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_UP, await ipKeyOf(r))) return errorResponse('rate_limited');
  if (!(await adminOk(r))) return errorResponse('admin_only');
  const soulId = r.params.soul_id ?? '';
  if (!/^soul_[0-9A-Z]{6,20}$/.test(soulId)) return errorResponse('invalid_input', { extra: { field: 'soul_id' } });
  const declared = Number(r.request.headers.get('Content-Length') ?? '0');
  if (declared > LOOK_MAX_BYTES) return errorResponse('file_too_big');
  const bytes = new Uint8Array(await r.request.arrayBuffer());
  const res = await storeLook(r.env.DB, r.env.SOULS, soulId, bytes, nowOf(r));
  if (!res.ok) {
    if (res.reason === 'too_big') return errorResponse('file_too_big');
    if (res.reason === 'not_found') return errorResponse('soul_not_found');
    return errorResponse('invalid_input', { extra: { field: 'body' } });
  }
  log('soul.look_set', { soul: soulId, bytes: bytes.length, type: res.type });
  return json({ soul_id: soulId, look_url: lookUrl(res.slug, res.rev), type: res.type, bytes: bytes.length });
}

// ---------- delete ----------

/** DELETE /api/soul (design 5.6): the soul key removes the soul, its file, its sections and its place in search. */
export async function deleteSoulRoute(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const key = bearerKey(r.request);
  if (!key) return errorResponse('wrong_key');
  const res = await deleteWithKey(r.env.DB, r.env.SOULS, hasherOf(r.env), key, nowOf(r));
  if (!res.ok) return errorResponse('wrong_key');
  log('soul.deleted', { soul: res.soulId, files: res.files });
  return json({ deleted: true, soul_id: res.soulId });
}

// ---------- publish ----------

export async function publish(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const n = r.params.n ?? '';
  if (!/^[1-9]\d{0,5}$/.test(n)) return errorResponse('invalid_input', { extra: { field: 'version' } });
  const key = bearerKey(r.request);
  if (!key) return errorResponse('wrong_key');
  const res = await publishWithKey(r.env.DB, hasherOf(r.env), key, Number(n), nowOf(r));
  if (res.ok) {
    return json({ version: res.version, state: res.state, already: res.already, changed: res.changed });
  }
  switch (res.reason) {
    case 'wrong_key':
      return errorResponse('wrong_key');
    case 'superseded':
      return errorResponse('version_superseded');
    case 'unavailable':
      return errorResponse('soul_not_open');
    default:
      return errorResponse('not_found');
  }
}

// ---------- list and card ----------

interface SoulRow {
  id: string;
  slug: string;
  name: string | null;
  domain: string | null;
  tags: string;
  verification: string;
  is_demo: number;
  price_micro: number;
  paying_buyers: number;
  rating_sum: number;
  rating_count: number;
  look_rev: number | null;
}

function tagsOf(text: string): string[] {
  try {
    const v = JSON.parse(text) as unknown;
    return Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}

/** Public fields of a soul. No summary, no answer count, no text from the soul. */
function publicSoul(s: SoulRow) {
  return {
    soul_id: s.id,
    slug: s.slug,
    name: s.name ?? s.slug,
    domain: s.domain,
    tags: tagsOf(s.tags),
    status_label: statusLabelOf(s),
    price_micro: s.price_micro,
    // The same rule as search: shown once 3 buyers have rated, averaged per buyer. rating_count is buyers who rated.
    rating: ratingOf(s),
    rating_count: s.rating_count,
    paying_buyers: s.paying_buyers,
    // The soul's own picture, or null: pages then show the house ghost.
    look_url: s.look_rev !== null && s.look_rev !== undefined ? lookUrl(s.slug, s.look_rev) : null,
  };
}

const PUBLIC_COLUMNS =
  's.id, s.slug, s.name, s.domain, s.tags, s.verification, s.is_demo, s.price_micro, s.paying_buyers, s.rating_sum, s.rating_count, s.look_rev';
// A soul the founder blocked (souls.blocked_at) is not listed and has no card.
const PUBLIC_WHERE = "s.status = 'listed' AND s.public = 1 AND s.is_test = 0 AND s.live_version IS NOT NULL AND s.blocked_at IS NULL";
const TEXT_COLUMNS = "(lower(coalesce(s.name, '')) || ' ' || lower(coalesce(s.domain, '')) || ' ' || lower(s.tags))";

export async function listSouls(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  if (containsKeyShaped(decodeSafe(r.url.search))) return errorResponse('invalid_input', { extra: { field: 'q' } });
  const q = r.url.searchParams.get('q') ?? '';
  if (q.length > MAX_Q_CHARS) return errorResponse('invalid_input', { extra: { field: 'q' } });
  const limitRaw = r.url.searchParams.get('limit');
  let limit = DEFAULT_LIST;
  if (limitRaw !== null) {
    if (!/^\d{1,3}$/.test(limitRaw) || Number(limitRaw) < 1 || Number(limitRaw) > MAX_LIST) {
      return errorResponse('invalid_input', { extra: { field: 'limit' } });
    }
    limit = Number(limitRaw);
  }
  const tokens = q.trim() === '' ? [] : queryTokens(q).slice(0, MAX_TOKENS);
  if (q.trim() !== '' && tokens.length === 0) return json({ souls: [], note: NO_FIT });
  // A question or a problem: the same word search as MCP search_souls (chunk and soul FTS, best match first),
  // with the slug added so a page can link to each soul. An empty q lists souls by paying buyers.
  if (q.trim() !== '') return json(await searchByQuestion(r.env.DB, q, Math.min(limit, MAX_SEARCH)));

  // Fixed SQL fragments only; every word goes in through bind().
  const match = tokens.map((_, i) => `${TEXT_COLUMNS} LIKE ?${i + 2}`).join(' AND ');
  const sql =
    `SELECT ${PUBLIC_COLUMNS} FROM souls s WHERE ${PUBLIC_WHERE}${match ? ` AND ${match}` : ''} ` +
    'ORDER BY s.paying_buyers DESC, lower(coalesce(s.name, s.slug)) ASC LIMIT ?1';
  const rows = await r.env.DB.prepare(sql)
    .bind(limit, ...tokens.map((t) => `%${t}%`))
    .all<SoulRow>();
  const souls = rows.results.map(publicSoul);
  return json(souls.length > 0 ? { souls } : { souls, note: NO_FIT });
}

const NO_FIT = 'No soul fits this well. A web search may be enough.';
const WEAK_FIT = 'No soul clearly fits this. These are loose word matches; asking is free when a soul does not cover the question.';

async function searchByQuestion(db: D1Database, q: string, limit: number) {
  const found = await findSouls(db, q, limit);
  if (found.length === 0) return { souls: [], note: NO_FIT };
  const rows = await db
    .prepare(`SELECT id, slug, look_rev FROM souls WHERE id IN (${found.map(() => '?').join(', ')})`)
    .bind(...found.map((f) => f.soul_id))
    .all<{ id: string; slug: string; look_rev: number | null }>();
  const slugOf = new Map(rows.results.map((x) => [x.id, x.slug]));
  const lookOf = new Map(rows.results.map((x) => [x.id, x.look_rev]));
  const souls = found
    .filter((f) => slugOf.has(f.soul_id))
    .map((f) => ({
      soul_id: f.soul_id,
      slug: slugOf.get(f.soul_id)!,
      name: f.name,
      domain: f.domain,
      tags: f.tags,
      status_label: f.status_label,
      price_micro: f.price.micro_usd,
      rating: f.rating,
      rating_count: f.rating_count,
      paying_buyers: f.paying_buyers,
      look_url: typeof lookOf.get(f.soul_id) === 'number' ? lookUrl(slugOf.get(f.soul_id)!, lookOf.get(f.soul_id)!) : null,
      match: f.match,
      reason: f.reason,
    }));
  if (souls.length > 0) return isWeakMatch(found) ? { souls, note: WEAK_FIT } : { souls };
  return { souls, note: NO_FIT };
}

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function fieldsOf(text: string | null): IntakeField[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter(
      (f): f is IntakeField =>
        !!f && typeof f.name === 'string' && typeof f.question === 'string' && Array.isArray(f.values) && typeof f.open === 'boolean',
    );
  } catch {
    return [];
  }
}

export async function soulCard(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  const slug = r.params.slug ?? '';
  if (!SLUG_RE.test(slug)) return errorResponse('soul_not_found');
  const row = await r.env.DB.prepare(
    `SELECT ${PUBLIC_COLUMNS}, v.intake_json AS intake_json FROM souls s ` +
      'JOIN soul_versions v ON v.soul_id = s.id AND v.version = s.live_version ' +
      `WHERE s.slug = ?1 AND ${PUBLIC_WHERE} AND v.state = 'live'`,
  )
    .bind(slug)
    .first<SoulRow & { intake_json: string | null }>();
  if (!row) return errorResponse('soul_not_found');
  const fields = fieldsOf(row.intake_json);
  return json({
    ...publicSoul(row),
    intake: intakeForCard(fields),
    context_schema: contextInputSchema(fields),
    // Seeded for demo souls by the seed script (task 2.x). A buyer-written soul has none yet.
    suggested_questions: [] as string[],
  });
}

// ---------- the suggestion of a not-covered reply ----------

/**
 * Another soul that may cover the question: a name, domain and tag match, then the best chunk of that soul.
 * The reason is the author's own chunk title. A failure here never fails the ask (the service catches it).
 */
export async function suggestSoul(db: D1Database, search: FtsChunkSearch, question: string, excludeSoulId: string): Promise<Suggestion | undefined> {
  const tokens = queryTokens(question).slice(0, 8);
  if (tokens.length === 0) return undefined;
  const need = Math.min(2, tokens.length);
  const any = tokens.map((_, i) => `${TEXT_COLUMNS} LIKE ?${i + 3}`).join(' OR ');
  const rows = await db
    .prepare(
      `SELECT s.id AS id, s.name AS name, s.slug AS slug, s.live_version AS version FROM souls s ` +
        `WHERE ${PUBLIC_WHERE} AND s.id <> ?1 AND (${any}) ORDER BY s.paying_buyers DESC, s.id LIMIT ?2`,
    )
    .bind(excludeSoulId, 5, ...tokens.map((t) => `%${t}%`))
    .all<{ id: string; name: string | null; slug: string; version: number }>();
  for (const s of rows.results) {
    const hit = (await search.search(s.id, s.version, question, 1))[0];
    if (!hit) continue;
    // Offered only when at least two words of the question (one, for a one-word question) are in its chunk titles or
    // Load when lines. A body match, or one shared word, is not enough: a sourdough question once got the furniture
    // maker on "beginner" alone (30 Nov 2026).
    let inHeads = 0;
    for (const t of tokens) if ((await search.headScore(s.id, s.version, t)) > 0 && ++inHeads >= need) break;
    if (inHeads < need) continue;
    const t = await db
      .prepare('SELECT title FROM soul_chunks WHERE soul_id = ? AND version = ? AND chunk_id = ?')
      .bind(s.id, s.version, hit.id)
      .first<{ title: string }>();
    if (!t) continue;
    return { soul_id: s.id, slug: s.slug, name: s.name ?? s.slug, reason: `notes on ${t.title}` };
  }
  log('suggest_none', { tokens: tokens.length });
  return undefined;
}
