// Admin route (task 2.9): load a Demo soul into the deployed database.
//
//   POST /api/admin/demo-souls   Authorization: Bearer <ADMIN_SECRET>   body { slug, text }
//
// The route is invisible: no ADMIN_SECRET set, or a wrong or missing one, answers 404 and writes nothing.
// A seed runs the same upload pipeline as a public upload (read, size, format, secrets, injection, the Opus
// check, commit) with no guard skipped. It differs in 3 ways only: no per-IP slot is taken, the soul gets the
// slug from the request with is_demo = 1, and the version is published at once. The soul key the pipeline makes
// is dropped inside this function (its row is deleted too), so nobody holds it and no reply or log carries it.
// One soul per call. Calling again with the same slug adds a new version, or answers "unchanged" when the
// stored text of the live version is the same.

import { sha256Hex } from '../anthropic/soul-format.ts';
import { createModelClient } from '../anthropic/client-factory.ts';
import { parseConfig, requireSecrets } from '../config.ts';
import { errorResponse, json } from '../http/respond.ts';
import { v } from '../http/index.ts';
import { readJsonBody } from '../http/validate.ts';
import { log } from '../log/redact.ts';
import { replaceContact } from '../scrub/index.ts';
import { publishVersion } from '../souls/publish.ts';
import { MAX_BYTES, readText, runUpload, stripInvisible, type UploadDeps } from '../souls/upload.ts';
import { hasherOf, ipKeyOf, nowOf, overLimit, type Req } from './keys.ts';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
// The JSON form of a text of MAX_BYTES can be larger (escapes). The text itself is capped by the pipeline.
const MAX_BODY_BYTES = MAX_BYTES * 6 + 1024;

const enc = new TextEncoder();

/** Compares two strings without an early exit on the first different byte: both are hashed to 32 bytes first. */
export async function secretMatches(given: string, wanted: string): Promise<boolean> {
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(given)), crypto.subtle.digest('SHA-256', enc.encode(wanted))]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

async function authorised(r: Req): Promise<boolean> {
  const wanted = r.env.ADMIN_SECRET;
  const m = /^Bearer (\S{1,512})$/i.exec(r.request.headers.get('Authorization') ?? '');
  if (!wanted || wanted.length < 32) {
    // Do the same work as a real check so timing does not show whether a secret is set.
    await secretMatches(m?.[1] ?? '', 'unset');
    return false;
  }
  return m !== null && (await secretMatches(m[1]!, wanted));
}

const hidden = (): Response => errorResponse('not_found');

const BODY = v.object({
  slug: v.string({ minBytes: 1, maxBytes: 80, pattern: SLUG_RE }),
  text: v.string({ minBytes: 1, maxBytes: MAX_BYTES * 4 }),
});

/** The text the pipeline would store, so the hash can be compared with the live version's sha256. */
async function storedHash(text: string): Promise<string | null> {
  const read = readText(enc.encode(text));
  if (!read.ok) return null;
  return sha256Hex(replaceContact(stripInvisible(read.text)).text);
}

function uploadDeps(r: Req, soulId?: string): UploadDeps {
  requireSecrets(r.env, ['KEY_PEPPER', 'IP_SALT']);
  const cfg = parseConfig(r.env);
  return {
    db: r.env.DB,
    bucket: r.env.SOULS,
    client: r.deps.client ?? createModelClient(r.env, { stub: r.deps.stub }),
    hasher: hasherOf(r.env),
    capNusd: cfg.monthlyCapNusd,
    checkModel: cfg.checkModel,
    siteUrl: cfg.siteUrl,
    priceMicro: cfg.priceMicro,
    now: r.deps.now,
    // No takeSlot: the per-IP daily limit is for the public route. Every other stage still runs.
    ...(soulId ? { soulId } : {}),
  };
}

interface Existing {
  id: string;
  is_demo: number;
  live_version: number | null;
}

export async function postDemoSoul(r: Req): Promise<Response> {
  if (await overLimit(r.env.RL_IP, await ipKeyOf(r))) return errorResponse('rate_limited');
  if (!(await authorised(r))) return hidden();

  const parsed = await readJsonBody(r.request, MAX_BODY_BYTES);
  if (!parsed.ok) return errorResponse('invalid_input', { extra: { field: '(body)' } });
  const checked = BODY(parsed.value, '');
  if (!checked.ok) return errorResponse('invalid_input', { extra: { field: checked.field || '(body)' } });
  const { slug, text } = checked.value;

  let deps: UploadDeps;
  try {
    deps = uploadDeps(r);
  } catch {
    return errorResponse('scan_unavailable');
  }
  const db = r.env.DB;
  const now = nowOf(r);

  const existing = await db.prepare('SELECT id, is_demo, live_version FROM souls WHERE slug = ?').bind(slug).first<Existing>();
  // A slug held by a soul that is not a Demo soul is never touched from here.
  if (existing && existing.is_demo !== 1) return errorResponse('soul_unavailable');

  if (existing && existing.live_version !== null) {
    const live = await db
      .prepare('SELECT sha256, chunk_count FROM soul_versions WHERE soul_id = ? AND version = ?')
      .bind(existing.id, existing.live_version)
      .first<{ sha256: string; chunk_count: number }>();
    const hash = await storedHash(text);
    if (live && hash !== null && live.sha256 === hash) {
      return json({
        slug,
        soul_id: existing.id,
        result: 'unchanged',
        status: 'listed',
        status_label: 'Demo soul',
        version: existing.live_version,
        chunk_count: live.chunk_count,
      });
    }
  }

  // publish: false, so the soul is not live for a moment under a random slug with a working key; it is
  // published below, once it has its demo slug and the key row is gone.
  const out = await runUpload(
    { ...(existing ? uploadDeps(r, existing.id) : deps), publish: false },
    { ok: true, bytes: enc.encode(text) },
  );
  if (!out.ok) return json(out.body, out.status);
  const reply = out.reply;

  if (!existing) {
    // Slug and demo flag first, then drop the soul key: the hash row goes, so no key can ever open this soul.
    await db.batch([
      db.prepare('UPDATE souls SET slug = ?, is_demo = 1 WHERE id = ?').bind(slug, reply.soul_id),
      db.prepare('DELETE FROM soul_keys WHERE soul_id = ?').bind(reply.soul_id),
    ]);
  }

  const pub = await publishVersion(db, reply.soul_id, reply.version, now);
  if (!pub.ok) return errorResponse('scan_unavailable');

  log('admin.demo_soul', {
    soul: reply.soul_id,
    slug,
    version: reply.version,
    chunks: reply.chunk_count,
    result: existing ? 'updated' : 'created',
  });
  // Built field by field: the pipeline reply (which holds the soul key) is never passed on.
  return json(
    {
      slug,
      soul_id: reply.soul_id,
      result: existing ? 'updated' : 'created',
      status: 'listed',
      status_label: 'Demo soul',
      version: reply.version,
      chunk_count: reply.chunk_count,
    },
    existing ? 200 : 201,
  );
}
