// A picture for every new public soul, made on the server (migration 0009). Before this, scripts/soul-look.mjs made
// each picture by hand; the Leonardo calls here are the ones that script was run with on 15 Nov 2026.
//
// The minute cron calls runLookJobs. Each call does a little and returns: it never waits for Leonardo.
//   1. Souls that are public, live, not blocked, not a demo or test soul and have no picture get a `queued` row.
//   2. At most STEPS_PER_RUN rows that are due move one step:
//        queued      upload the house ghost as the reference, start the drawing              -> generating
//        generating  read the result; when it is ready, start the background removal         -> cutting
//        cutting     read the result; when it is ready, download, shrink to a small WebP,
//                    and keep it as the soul's look (src/souls/look.ts)                       -> done
//      A step that fails goes back to `queued` for a later try, and to `failed` after MAX_ATTEMPTS.
//
// Money: each picture is one drawing and one background removal at Leonardo. LOOKS_PER_DAY (default 20) is the
// most that can be started in one UTC day, for everyone. With no LEONARDO_API_KEY nothing here runs at all.
//
// What leaves: `topic`, a few words built from the soul's own tags, inside a fixed prompt. Never the soul's text,
// its name, its owner or a key. What comes back is checked as an image by its first bytes before it is kept.
// The Leonardo key goes only to cloud.leonardo.ai, in the Authorization header. It is never logged.

import type { Db } from '../keys/db.ts';
import { takeQuota } from '../keys/quota.ts';
import { log } from '../log/redact.ts';
import { LOOK_MAX_BYTES, lookTypeOf, storeLook } from './look.ts';

export const LEONARDO_API = 'https://cloud.leonardo.ai/api/rest';
export const LOOK_MODEL = 'flux-pro-2.0';
export const LOOKS_PER_DAY_DEFAULT = 20;
export const STEPS_PER_RUN = 2;
export const ENQUEUE_PER_RUN = 3;
export const MAX_ATTEMPTS = 3;
/** A drawing or a cut-out that is not ready after this long counts as failed. */
export const STEP_TIMEOUT_MS = 10 * 60_000;
/** A failed step is tried again after this long. */
export const RETRY_AFTER_MS = 10 * 60_000;
/** How soon a waiting row is looked at again. */
export const POLL_AFTER_MS = 20_000;
/** A row that is being worked on is left alone for this long, so two cron runs never work on the same row. */
export const CLAIM_MS = 120_000;
export const DOWNLOAD_MAX_BYTES = 12_000_000;
export const LOOK_WIDTH = 640;
export const REFERENCE_PATH = '/assets/img/ghost-eyes.webp';

export type LookJobState = 'queued' | 'generating' | 'cutting' | 'done' | 'failed';

/** The fixed prompt of scripts/soul-look.mjs. `topic` is the only part that comes from a soul. */
export function lookPrompt(topic: string): string {
  return [
    'The same character as in the reference image: a small ghost made of soft white needle-felted wool, with simple black bead eyes, pink felt cheeks and a small smile, in the same proportions, with the same fuzzy felt texture and soft studio light.',
    `Keep the ghost exactly as it is and change only what it wears and the one object it holds, so that it reads at a glance as an expert in: ${topic}.`,
    'The outfit and the object are made of felt and stitched thread too. One character, whole body, centred, facing the viewer, on a plain flat pale background. No text, no letters, no logo, no watermark, no second character.',
  ].join(' ');
}

/** A few plain words from a soul's tags and domain: letters, digits and simple marks only, at most 160 characters. Empty when there is nothing usable. */
export function topicOf(tagsJson: unknown, domain: unknown): string {
  let tags: string[] = [];
  if (typeof tagsJson === 'string') {
    try {
      const v: unknown = JSON.parse(tagsJson);
      if (Array.isArray(v)) tags = v.filter((t): t is string => typeof t === 'string');
    } catch {
      tags = [];
    }
  }
  const words = [...tags.slice(0, 5), ...(typeof domain === 'string' && tags.length < 2 ? [domain] : [])]
    .map((t) => t.replace(/[-_]+/g, ' '))
    .join(', ');
  const plain = words.replace(/[^\p{L}\p{N} ,.&+']+/gu, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/,(?:\s*,)+/g, ',').trim();
  return Array.from(plain).slice(0, 160).join('').trim();
}

/** LOOKS_PER_DAY: a whole number from 0 to 1,000. Anything else reads as the default. 0 switches pictures off. */
export function looksPerDay(env: { LOOKS_PER_DAY?: string }): number {
  const raw = (env.LOOKS_PER_DAY ?? '').trim();
  return /^\d{1,4}$/.test(raw) && Number(raw) <= 1000 ? Number(raw) : LOOKS_PER_DAY_DEFAULT;
}

/** The part of Cloudflare's Images binding this file uses, so a test can stand in for it. */
export interface ImageShrinker {
  input(stream: ReadableStream<Uint8Array>): {
    transform(t: { width: number }): { output(o: { format: 'image/webp'; quality: number }): Promise<{ response(): Response }> };
  };
}

export interface LookJobDeps {
  db: D1Database;
  bucket: R2Bucket;
  /** The site's own static files: the house ghost is read from here as the reference image. */
  assets: { fetch(request: Request): Promise<Response> };
  /** Cloudflare Images. Without it a picture is kept only if it is already small enough. */
  images?: ImageShrinker;
  apiKey: string;
  perDay: number;
  now: number;
  fetchImpl?: typeof fetch;
}

export interface LookRunResult {
  queued: number;
  stepped: number;
  done: number;
  failed: number;
}

interface JobRow {
  soul_id: string;
  state: LookJobState;
  topic: string;
  gen_id: string | null;
  cut_id: string | null;
  attempts: number;
  updated_at: number;
}

class StepError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

// ---------- Leonardo ----------

/** Every value `pick` returns for an object found anywhere in a reply. Leonardo's result shape is not in its docs. */
function findAll<T>(obj: unknown, pick: (o: Record<string, unknown>) => T | undefined, out: T[] = [], depth = 0): T[] {
  if (depth > 8) return out;
  if (Array.isArray(obj)) for (const v of obj) findAll(v, pick, out, depth + 1);
  else if (obj && typeof obj === 'object') {
    const got = pick(obj as Record<string, unknown>);
    if (got !== undefined) out.push(got);
    for (const v of Object.values(obj)) findAll(v, pick, out, depth + 1);
  }
  return out;
}

async function leonardo(d: LookJobDeps, method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await (d.fetchImpl ?? fetch)(`${LEONARDO_API}${path}`, {
      method,
      headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${d.apiKey}` },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new StepError('leonardo_unreachable');
  }
  if (!res.ok) throw new StepError(`leonardo_${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new StepError('leonardo_not_json');
  }
}

async function startGeneration(d: LookJobDeps, body: unknown): Promise<string> {
  const reply = await leonardo(d, 'POST', '/v2/generations', body);
  const id = findAll(reply, (o) => (typeof o.generationId === 'string' ? o.generationId : undefined))[0];
  if (!id || !/^[A-Za-z0-9-]{8,80}$/.test(id)) throw new StepError('leonardo_no_id');
  return id;
}

interface Made {
  status: 'waiting' | 'failed' | 'ready';
  images: { url: string; id: string | null }[];
}

async function readGeneration(d: LookJobDeps, id: string): Promise<Made> {
  const reply = await leonardo(d, 'GET', `/v1/generations/${encodeURIComponent(id)}`);
  const status = String(findAll(reply, (o) => (typeof o.status === 'string' ? o.status : undefined))[0] ?? '').toUpperCase();
  const images = findAll(reply, (o) => (typeof o.url === 'string' && /^https:\/\//.test(o.url) ? { url: o.url, id: typeof o.id === 'string' ? o.id : null } : undefined));
  if (/FAIL|ERROR|REJECT/.test(status)) return { status: 'failed', images: [] };
  if (images.length > 0 && (status === '' || /COMPLETE|SUCCE|DONE|FINISH/.test(status))) return { status: 'ready', images };
  return { status: 'waiting', images: [] };
}

/** The house ghost, uploaded to Leonardo as the reference for one drawing. Returns Leonardo's id for it. */
async function uploadReference(d: LookJobDeps): Promise<string> {
  const ref = await d.assets.fetch(new Request(`https://assets.invalid${REFERENCE_PATH}`));
  if (!ref.ok) throw new StepError('no_reference_image');
  const bytes = new Uint8Array(await ref.arrayBuffer());
  if (lookTypeOf(bytes) !== 'webp') throw new StepError('no_reference_image');
  const init = (await leonardo(d, 'POST', '/v1/init-image', { extension: 'webp' })) as { uploadInitImage?: { id?: unknown; url?: unknown; fields?: unknown } };
  const u = init?.uploadInitImage;
  if (!u || typeof u.id !== 'string' || typeof u.url !== 'string' || !/^https:\/\//.test(u.url) || typeof u.fields !== 'string') throw new StepError('leonardo_no_upload');
  let fields: Record<string, unknown>;
  try {
    fields = JSON.parse(u.fields) as Record<string, unknown>;
  } catch {
    throw new StepError('leonardo_no_upload');
  }
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  form.append('file', new Blob([bytes]), 'ghost.webp');
  let up: Response;
  try {
    // No Authorization header here: this address is a one-time upload address, as Leonardo's docs say.
    up = await (d.fetchImpl ?? fetch)(u.url, { method: 'POST', body: form, signal: AbortSignal.timeout(25_000) });
  } catch {
    throw new StepError('upload_unreachable');
  }
  if (up.status !== 204 && !up.ok) throw new StepError(`upload_${up.status}`);
  return u.id;
}

async function download(d: LookJobDeps, url: string): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await (d.fetchImpl ?? fetch)(url, { signal: AbortSignal.timeout(25_000) });
  } catch {
    throw new StepError('download_unreachable');
  }
  if (!res.ok) throw new StepError(`download_${res.status}`);
  if (Number(res.headers.get('content-length') ?? '0') > DOWNLOAD_MAX_BYTES) throw new StepError('download_too_big');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > DOWNLOAD_MAX_BYTES) throw new StepError('download_too_big');
  if (!lookTypeOf(bytes)) throw new StepError('not_an_image');
  return bytes;
}

/** A WebP at most LOOK_WIDTH wide and LOOK_MAX_BYTES big. Without the Images binding, the bytes as they are when they already fit. */
async function shrink(d: LookJobDeps, bytes: Uint8Array): Promise<Uint8Array> {
  if (!d.images) {
    if (bytes.length <= LOOK_MAX_BYTES) return bytes;
    throw new StepError('too_big_no_shrinker');
  }
  for (const quality of [86, 70, 50]) {
    let out: Uint8Array;
    try {
      const stream = new Blob([bytes]).stream() as ReadableStream<Uint8Array>;
      const done = await d.images.input(stream).transform({ width: LOOK_WIDTH }).output({ format: 'image/webp', quality });
      out = new Uint8Array(await done.response().arrayBuffer());
    } catch {
      throw new StepError('shrink_failed');
    }
    if (lookTypeOf(out) !== 'webp') throw new StepError('shrink_failed');
    if (out.length <= LOOK_MAX_BYTES) return out;
  }
  throw new StepError('too_big');
}

// ---------- the rows ----------

async function setState(d: LookJobDeps, soulId: string, state: LookJobState, fields: { gen_id?: string | null; cut_id?: string | null; error?: string | null; attempts?: number; next_at?: number }): Promise<void> {
  await d.db
    .prepare(
      'UPDATE soul_look_jobs SET state = ?2, gen_id = COALESCE(?3, gen_id), cut_id = COALESCE(?4, cut_id), error = ?5, attempts = COALESCE(?6, attempts), updated_at = ?7, next_at = ?8 WHERE soul_id = ?1',
    )
    .bind(soulId, state, fields.gen_id ?? null, fields.cut_id ?? null, fields.error ?? null, fields.attempts ?? null, d.now, fields.next_at ?? d.now)
    .run();
}

/** A failed step: back to queued for a later try, or failed for good after MAX_ATTEMPTS. */
async function stepFailed(d: LookJobDeps, job: JobRow, code: string): Promise<'retry' | 'failed'> {
  const attempts = job.attempts + 1;
  const final = attempts >= MAX_ATTEMPTS;
  await d.db
    .prepare('UPDATE soul_look_jobs SET state = ?2, gen_id = NULL, cut_id = NULL, error = ?3, attempts = ?4, updated_at = ?5, next_at = ?6 WHERE soul_id = ?1')
    .bind(job.soul_id, final ? 'failed' : 'queued', code.slice(0, 40), attempts, d.now, d.now + RETRY_AFTER_MS)
    .run();
  log('look.step_failed', { soul: job.soul_id, state: job.state, error: code.slice(0, 40), attempts, final });
  return final ? 'failed' : 'retry';
}

/** True when the soul can still take a generated picture: listed, public, not blocked, and with none yet. */
async function stillWanted(d: LookJobDeps, soulId: string): Promise<boolean> {
  const row = await d.db
    .prepare("SELECT 1 AS ok FROM souls WHERE id = ? AND status = 'listed' AND public = 1 AND is_test = 0 AND is_demo = 0 AND blocked_at IS NULL AND live_version IS NOT NULL AND look_rev IS NULL")
    .bind(soulId)
    .first<{ ok: number }>();
  return row !== null;
}

async function step(d: LookJobDeps, job: JobRow): Promise<'waiting' | 'moved' | 'done'> {
  if (!(await stillWanted(d, job.soul_id))) {
    // Deleted, blocked, made private, or the founder gave it a picture by hand in the meantime.
    await setState(d, job.soul_id, 'done', { error: 'not_needed' });
    return 'done';
  }
  if (job.state === 'queued') {
    if (!(await takeQuota(d.db as unknown as Db, 'lookday', new Date(d.now), d.perDay))) {
      // The day's pictures are used up: look again after the next UTC midnight.
      const tomorrow = Math.floor(d.now / 86_400_000) * 86_400_000 + 86_400_000;
      await setState(d, job.soul_id, 'queued', { error: 'daily_ceiling', next_at: tomorrow });
      return 'waiting';
    }
    const refId = await uploadReference(d);
    const genId = await startGeneration(d, {
      model: LOOK_MODEL,
      parameters: { width: 1024, height: 1024, prompt: lookPrompt(job.topic), quantity: 1, guidances: { image_reference: [{ image: { id: refId, type: 'UPLOADED' } }] } },
      public: false,
    });
    await setState(d, job.soul_id, 'generating', { gen_id: genId, next_at: d.now + POLL_AFTER_MS });
    return 'moved';
  }
  const timedOut = d.now - job.updated_at > STEP_TIMEOUT_MS;
  if (job.state === 'generating') {
    if (!job.gen_id) throw new StepError('no_generation_id');
    const made = await readGeneration(d, job.gen_id);
    if (made.status === 'failed') throw new StepError('generation_failed');
    if (made.status === 'waiting') {
      if (timedOut) throw new StepError('generation_timeout');
      await d.db.prepare('UPDATE soul_look_jobs SET next_at = ?2 WHERE soul_id = ?1').bind(job.soul_id, d.now + POLL_AFTER_MS).run();
      return 'waiting';
    }
    const imageId = made.images[0]?.id;
    if (!imageId) throw new StepError('no_image_id');
    const cutId = await startGeneration(d, {
      model: 'remove-bg',
      parameters: { size: 'auto', type: 'auto', format: 'png', guidances: { image_reference: [{ image: { id: imageId, type: 'GENERATED' } }] } },
      public: false,
    });
    await setState(d, job.soul_id, 'cutting', { cut_id: cutId, next_at: d.now + POLL_AFTER_MS });
    return 'moved';
  }
  if (job.state === 'cutting') {
    if (!job.cut_id) throw new StepError('no_cut_id');
    const cut = await readGeneration(d, job.cut_id);
    if (cut.status === 'failed') throw new StepError('cut_failed');
    if (cut.status === 'waiting') {
      if (timedOut) throw new StepError('cut_timeout');
      await d.db.prepare('UPDATE soul_look_jobs SET next_at = ?2 WHERE soul_id = ?1').bind(job.soul_id, d.now + POLL_AFTER_MS).run();
      return 'waiting';
    }
    const small = await shrink(d, await download(d, cut.images[0]!.url));
    // Once more, right before keeping it: a picture set by hand a moment ago is never replaced.
    if (!(await stillWanted(d, job.soul_id))) {
      await setState(d, job.soul_id, 'done', { error: 'not_needed' });
      return 'done';
    }
    const stored = await storeLook(d.db, d.bucket, job.soul_id, small, d.now);
    if (!stored.ok) throw new StepError(`store_${stored.reason}`);
    await setState(d, job.soul_id, 'done', { error: null });
    log('look.made', { soul: job.soul_id, bytes: small.length });
    return 'done';
  }
  return 'waiting';
}

/** One cron run: queue souls that need a picture, then move a few due rows one step each. Never throws. */
export async function runLookJobs(d: LookJobDeps): Promise<LookRunResult> {
  const out: LookRunResult = { queued: 0, stepped: 0, done: 0, failed: 0 };
  if (!d.apiKey || d.perDay < 1) return out;

  // A failed row gets one more round a day later, up to twice the usual tries in all.
  await d.db
    .prepare("UPDATE soul_look_jobs SET state = 'queued', next_at = ?1, updated_at = ?1 WHERE state = 'failed' AND updated_at < ?2 AND attempts < ?3")
    .bind(d.now, d.now - 86_400_000, MAX_ATTEMPTS * 2)
    .run();

  const need = await d.db
    .prepare(
      `SELECT s.id, s.tags, s.domain FROM souls s
       WHERE s.status = 'listed' AND s.public = 1 AND s.is_test = 0 AND s.is_demo = 0 AND s.blocked_at IS NULL
         AND s.live_version IS NOT NULL AND s.look_rev IS NULL
         AND NOT EXISTS (SELECT 1 FROM soul_look_jobs j WHERE j.soul_id = s.id)
       ORDER BY s.created_at LIMIT ?1`,
    )
    .bind(ENQUEUE_PER_RUN)
    .all<{ id: string; tags: string | null; domain: string | null }>();
  for (const s of need.results ?? []) {
    const topic = topicOf(s.tags, s.domain);
    // A soul with no usable words gets a row too, so it is not looked at again every minute.
    const res = await d.db
      .prepare('INSERT INTO soul_look_jobs (soul_id, state, topic, attempts, error, created_at, updated_at, next_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?) ON CONFLICT (soul_id) DO NOTHING')
      .bind(s.id, topic ? 'queued' : 'failed', topic || 'none', topic ? null : 'no_topic', d.now, d.now, d.now)
      .run();
    if ((res.meta?.changes ?? 0) > 0 && topic) out.queued++;
  }

  const due = await d.db
    .prepare("SELECT soul_id, state, topic, gen_id, cut_id, attempts, updated_at FROM soul_look_jobs WHERE state IN ('queued', 'generating', 'cutting') AND next_at <= ?1 ORDER BY next_at, created_at, rowid LIMIT ?2")
    .bind(d.now, STEPS_PER_RUN)
    .all<JobRow>();
  for (const job of due.results ?? []) {
    // Claim the row first, so a second cron run that overlaps this one leaves it alone.
    const claim = await d.db
      .prepare('UPDATE soul_look_jobs SET next_at = ?3 WHERE soul_id = ?1 AND state = ?2 AND next_at <= ?4')
      .bind(job.soul_id, job.state, d.now + CLAIM_MS, d.now)
      .run();
    if ((claim.meta?.changes ?? 0) === 0) continue;
    out.stepped++;
    try {
      if ((await step(d, job)) === 'done') out.done++;
    } catch (e) {
      const code = e instanceof StepError ? e.code : 'unexpected';
      if ((await stepFailed(d, job, code).catch(() => 'retry' as const)) === 'failed') out.failed++;
    }
  }
  return out;
}
