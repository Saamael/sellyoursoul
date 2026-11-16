// A soul's own picture (its "look"): one image per soul, shown where the house ghost would be.
//
// Where the image comes from is not this file's business: a founder upload, or a generated picture, both
// arrive as bytes. The image is checked by its first bytes (never by a file name or a header), kept in R2 at
// looks/<soul_id>/<rev>.<type>, and the soul row holds only the revision and the type. The public address
// carries the revision, so a new picture is a new address and the old one can be cached for a long time.

export const LOOK_MAX_BYTES = 600_000;
export type LookType = "png" | "webp" | "jpeg";

export const LOOK_CONTENT_TYPE: Record<LookType, string> = { png: "image/png", webp: "image/webp", jpeg: "image/jpeg" };

/** PNG, WebP or JPEG by magic bytes; null for anything else (SVG and GIF included: an SVG can carry script). */
export function lookTypeOf(b: Uint8Array): LookType | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  return null;
}

export const lookKey = (soulId: string, rev: number, type: LookType): string => `looks/${soulId}/${rev}.${type}`;
export const lookUrl = (slug: string, rev: number): string => `/api/souls/${slug}/look?v=${rev}`;

export type StoreLookResult =
  | { ok: true; rev: number; type: LookType; slug: string }
  | { ok: false; reason: "not_found" | "too_big" | "not_an_image" };

/** Keep `bytes` as the soul's look. The previous picture's object is removed after the row points at the new one. */
export async function storeLook(db: D1Database, bucket: R2Bucket, soulId: string, bytes: Uint8Array, now: number = Date.now()): Promise<StoreLookResult> {
  if (bytes.length > LOOK_MAX_BYTES) return { ok: false, reason: "too_big" };
  const type = lookTypeOf(bytes);
  if (!type) return { ok: false, reason: "not_an_image" };
  const soul = await db
    .prepare("SELECT slug, look_rev, look_type FROM souls WHERE id = ? AND status IN ('draft', 'listed')")
    .bind(soulId)
    .first<{ slug: string; look_rev: number | null; look_type: LookType | null }>();
  if (!soul) return { ok: false, reason: "not_found" };

  const rev = soul.look_rev !== null && soul.look_rev >= now ? soul.look_rev + 1 : now;
  await bucket.put(lookKey(soulId, rev, type), bytes, { httpMetadata: { contentType: LOOK_CONTENT_TYPE[type] } });
  await db.prepare("UPDATE souls SET look_rev = ?2, look_type = ?3, updated_at = ?4 WHERE id = ?1").bind(soulId, rev, type, now).run();
  if (soul.look_rev !== null && soul.look_type !== null) await bucket.delete(lookKey(soulId, soul.look_rev, soul.look_type)).catch(() => {});
  return { ok: true, rev, type, slug: soul.slug };
}

/** The look of a listed, public soul, by slug. Null when the soul is not public or has no picture. */
export async function readLook(db: D1Database, bucket: R2Bucket, slug: string): Promise<{ body: ReadableStream; type: LookType; size: number } | null> {
  const row = await db
    .prepare("SELECT id, look_rev, look_type FROM souls WHERE slug = ? AND status = 'listed' AND public = 1 AND is_test = 0 AND live_version IS NOT NULL AND look_rev IS NOT NULL AND blocked_at IS NULL")
    .bind(slug)
    .first<{ id: string; look_rev: number; look_type: LookType | null }>();
  if (!row || !row.look_type) return null;
  const obj = await bucket.get(lookKey(row.id, row.look_rev, row.look_type));
  if (!obj) return null;
  return { body: obj.body, type: row.look_type, size: obj.size };
}
