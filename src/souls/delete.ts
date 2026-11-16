// Delete (design 5.6): the owner removes a soul with its soul key.
//
// Order, so that a failure half way never leaves a soul that can still be asked:
//   1. status = 'deleting', public = 0   search and ask refuse it from this moment
//   2. its chunk_fts and soul_fts rows go
//   3. every R2 object under souls/<soul_id>/ and looks/<soul_id>/ goes
//   4. one batch: soul_keys, soul_chunks and soul_versions go; the content columns on `souls` are cleared;
//      question, context and answer are nulled on its answers; status = 'deleted'
//
// What stays: the `souls` row as a tombstone (answers and the seller balance point to it, and the slug is
// never handed out again), every answers row without its text, and every ledger row. The soul key goes with
// the soul, so nothing can open it afterwards: an unpaid balance stays in the ledger but can no longer be
// claimed with a key. The owner page says so before the owner confirms.
//
// A run that stops after step 1 leaves the soul in 'deleting'. Calling again with the same key finishes it:
// the key row is only removed in step 4.

import type { Db } from "../keys/db.ts";
import type { KeyHasher } from "../keys/hash.ts";
import { lookupSoulKey } from "../keys/store.ts";
import { deleteIndexStatement } from "../answer/fts.ts";

export type DeleteResult = { ok: true; soulId: string; files: number } | { ok: false; reason: "wrong_key" | "not_found" };

/** R2 keys under one prefix, removed in pages. Returns how many objects went. */
async function removeFiles(bucket: R2Bucket, prefix: string): Promise<number> {
  let removed = 0;
  let cursor: string | undefined;
  for (let page = 0; page < 50; page++) {
    const list = await bucket.list({ prefix, limit: 500, ...(cursor ? { cursor } : {}) });
    const keys = list.objects.map((o) => o.key);
    if (keys.length > 0) {
      await bucket.delete(keys);
      removed += keys.length;
    }
    if (!list.truncated) break;
    cursor = list.cursor;
  }
  return removed;
}

/** Delete one soul. The caller has already shown that the request holds the soul's key. */
export async function deleteSoul(db: D1Database, bucket: R2Bucket, soulId: string, now: number = Date.now()): Promise<DeleteResult> {
  const soul = await db.prepare("SELECT status FROM souls WHERE id = ?").bind(soulId).first<{ status: string }>();
  if (!soul) return { ok: false, reason: "not_found" };

  if (soul.status !== "deleted") {
    await db.prepare("UPDATE souls SET status = 'deleting', public = 0, updated_at = ?2 WHERE id = ?1 AND status IN ('draft', 'listed', 'deleting')").bind(soulId, now).run();
  }
  await db.batch([deleteIndexStatement(db, soulId), db.prepare("DELETE FROM soul_fts WHERE soul_id = ?").bind(soulId)]);
  // the soul's file versions, then its picture
  const files = (await removeFiles(bucket, `souls/${soulId}/`)) + (await removeFiles(bucket, `looks/${soulId}/`));
  await db.batch([
    db.prepare("DELETE FROM soul_keys WHERE soul_id = ?").bind(soulId),
    db.prepare("DELETE FROM soul_chunks WHERE soul_id = ?").bind(soulId),
    db.prepare("DELETE FROM soul_versions WHERE soul_id = ?").bind(soulId),
    // The topics of what this soul could not answer go with it (src/answer/gaps.ts).
    db.prepare("DELETE FROM soul_gaps WHERE soul_id = ?").bind(soulId),
    db.prepare("UPDATE answers SET question = NULL, context = NULL, answer = NULL WHERE soul_id = ?").bind(soulId),
    db
      .prepare("UPDATE souls SET status = 'deleted', public = 0, live_version = NULL, name = NULL, domain = NULL, tags = '[]', summary = NULL, look_rev = NULL, look_type = NULL, updated_at = ?2 WHERE id = ?1")
      .bind(soulId, now)
  ]);
  return { ok: true, soulId, files };
}

/** The owner's delete: the soul key in `Authorization` picks the soul. */
export async function deleteWithKey(db: D1Database, bucket: R2Bucket, hasher: KeyHasher, soulKey: string, now: number = Date.now()): Promise<DeleteResult> {
  const found = await lookupSoulKey(db as unknown as Db, hasher, soulKey);
  if (!found.found) return { ok: false, reason: "wrong_key" };
  return deleteSoul(db, bucket, found.soulId, now);
}
