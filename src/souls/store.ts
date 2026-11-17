// Upload stage 7 (design 5.2): R2 first, then one D1 batch with the soul and key rows (first upload only),
// the version row (`draft`), the chunk rows and the FTS rows. If the batch fails the R2 object is deleted,
// so a failed commit leaves nothing behind. Soul text goes to R2 and D1 only; nothing here logs or returns it.

import { indexStatements } from "../answer/fts.ts";
import { sha256Hex, type IntakeField, type ParsedChunk } from "../anthropic/soul-format.ts";
import type { Db } from "../keys/db.ts";
import type { KeyHasher } from "../keys/hash.ts";
import { soulKeyInsert } from "../keys/store.ts";
import type { CheckMeta } from "./check.ts";

export const DEFAULT_PRICE_MICRO = 50_000;

export interface VersionMeta {
  /** Soul name from the `# ` title line, or null. Author text. */
  name: string | null;
  /** First model tag, or null. */
  domain: string | null;
}

export interface FirstUpload {
  slug: string;
  /** Candidates tried in order when a slug is taken. */
  slugRetries: string[];
  /** Canonical soul key. Only its hash is stored. */
  soulKey: string;
  nonce: string;
  priceMicro?: number;
  /** The API key that owns the soul (an upload through MCP, migration 0011). Absent for a site or REST upload. */
  ownerKeyId?: string;
}

export interface CommitInput {
  db: D1Database;
  bucket: R2Bucket;
  hasher: KeyHasher;
  now: number;
  soulId: string;
  /** Present for the first upload of a soul. Absent when a new version is added to an existing soul. */
  first?: FirstUpload;
  /** Stored text: scrubbed and normalised. */
  text: string;
  bytes: number;
  chunks: ParsedChunk[];
  hashes: Record<string, string>;
  intake: IntakeField[] | null;
  check: CheckMeta;
  meta: VersionMeta;
}

export type CommitResult =
  | { ok: true; version: number; slug: string | null; sha256: string }
  | { ok: false; reason: "storage" | "conflict" };

export function r2KeyFor(soulId: string, version: number): string {
  return `souls/${soulId}/v${version}.md`;
}

function isSlugTaken(e: unknown): boolean {
  return e instanceof Error && /UNIQUE constraint failed: souls\.slug/i.test(e.message);
}

function isVersionTaken(e: unknown): boolean {
  return e instanceof Error && /UNIQUE constraint failed: soul_versions/i.test(e.message);
}

/** The next free version number for a soul. */
export async function nextVersion(db: D1Database, soulId: string): Promise<number> {
  const row = await db.prepare("SELECT COALESCE(MAX(version), 0) + 1 AS n FROM soul_versions WHERE soul_id = ?").bind(soulId).first<{ n: number }>();
  return row?.n ?? 1;
}

/** Chunk hashes of the live version, or {} when the soul has none yet. Hashes only, no text. */
export async function liveHashes(db: D1Database, soulId: string): Promise<Record<string, string>> {
  const row = await db
    .prepare(
      "SELECT v.chunk_hashes AS h FROM soul_versions v JOIN souls s ON s.id = v.soul_id AND s.live_version = v.version WHERE v.soul_id = ?"
    )
    .bind(soulId)
    .first<{ h: string }>();
  if (!row) return {};
  try {
    return JSON.parse(row.h) as Record<string, string>;
  } catch {
    return {};
  }
}

async function versionStatements(
  i: CommitInput,
  version: number,
  r2Key: string,
  sha256: string,
  slug: string | null
): Promise<D1PreparedStatement[]> {
  const { db } = i;
  const out: D1PreparedStatement[] = [];
  if (i.first && slug) {
    out.push(db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', 0, ?)").bind(`seller:${i.soulId}`, i.now));
    out.push(
      db
        .prepare(
          `INSERT INTO souls (id, slug, name, domain, tags, summary, status, price_micro, seller_balance_id, nonce, created_at, updated_at, owner_key_id)
           VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          i.soulId,
          slug,
          i.meta.name,
          i.meta.domain,
          JSON.stringify(i.check.tags),
          i.check.summary || null,
          i.first.priceMicro ?? DEFAULT_PRICE_MICRO,
          `seller:${i.soulId}`,
          i.first.nonce,
          i.now,
          i.now,
          i.first.ownerKeyId ?? null
        )
    );
    out.push((await soulKeyInsert(db as unknown as Db, i.hasher, i.soulId, i.first.soulKey, i.now)) as unknown as D1PreparedStatement);
  } else {
    out.push(db.prepare("UPDATE souls SET updated_at = ? WHERE id = ?").bind(i.now, i.soulId));
  }
  const estTokens = i.chunks.reduce((n, c) => n + c.est_tokens, 0);
  out.push(
    db
      .prepare(
        `INSERT INTO soul_versions (soul_id, version, state, r2_key, bytes, chunk_count, est_tokens, sha256, intake_json, chunk_hashes, check_json, quality_score, created_at)
         VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        i.soulId,
        version,
        r2Key,
        i.bytes,
        i.chunks.length,
        estTokens,
        sha256,
        JSON.stringify(i.intake ?? []),
        JSON.stringify(i.hashes),
        JSON.stringify({ ...i.check, name: i.meta.name, domain: i.meta.domain }),
        i.check.quality,
        i.now
      )
  );
  for (const c of i.chunks) {
    out.push(
      db
        .prepare(
          `INSERT INTO soul_chunks (soul_id, version, chunk_id, section, title, load_when, applies_to, links_out, words, est_tokens, hash, start_line, end_line, body)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          i.soulId,
          version,
          c.id,
          c.section,
          c.title,
          c.load_when,
          c.applies_to,
          JSON.stringify(c.links_out),
          c.words,
          c.est_tokens,
          i.hashes[c.id] ?? "",
          c.start_line,
          c.end_line,
          c.body
        )
    );
  }
  out.push(...indexStatements(db, i.soulId, version, i.chunks));
  return out;
}

/**
 * R2 put, then one D1 batch. A failed batch deletes the object again, so nothing is left behind.
 * The version is taken from the table for an existing soul; two uploads at once get two numbers.
 */
export async function commitVersion(i: CommitInput): Promise<CommitResult> {
  const sha256 = await sha256Hex(i.text);
  const slugs = i.first ? [i.first.slug, ...i.first.slugRetries] : [null];

  for (let attempt = 0; attempt < 3; attempt++) {
    const version = i.first ? 1 : (await nextVersion(i.db, i.soulId)) + attempt;
    const r2Key = r2KeyFor(i.soulId, version);
    let put: R2Object | null;
    try {
      // Never overwrite an object that is already there (a concurrent upload of the same version).
      put = await i.bucket.put(r2Key, i.text, { customMetadata: { sha256 }, onlyIf: { etagDoesNotMatch: "*" } });
    } catch {
      return { ok: false, reason: "storage" };
    }
    if (put === null) {
      if (i.first) return { ok: false, reason: "conflict" };
      continue;
    }

    for (const slug of slugs) {
      try {
        await i.db.batch(await versionStatements(i, version, r2Key, sha256, slug));
        return { ok: true, version, slug, sha256 };
      } catch (e) {
        if (i.first && isSlugTaken(e)) continue;
        await i.bucket.delete(r2Key).catch(() => undefined);
        if (!i.first && isVersionTaken(e)) break;
        return { ok: false, reason: "storage" };
      }
    }
    await i.bucket.delete(r2Key).catch(() => undefined);
    if (i.first) return { ok: false, reason: "storage" };
  }
  return { ok: false, reason: "conflict" };
}
