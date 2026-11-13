// Publish (design 5.5): the owner confirms a draft and it becomes the one live version.
// One batch: the old live version is superseded (its chunk_fts rows and chunk bodies are cleared), the draft
// goes live, the soul row is updated and soul_fts is rewritten. A second publish of a live version does nothing.
// The owner sees which chunks changed by id, from hashes only. No text leaves this file.

import { changedChunks, META_CHUNKS } from "../anthropic/soul-format.ts";
import { makeNonce } from "../anthropic/prompt.ts";
import type { Db } from "../keys/db.ts";
import type { KeyHasher } from "../keys/hash.ts";
import { lookupSoulKey } from "../keys/store.ts";

export interface ChangedSummary {
  added: string[];
  removed: string[];
  changed: string[];
  same: number;
}

export type PublishResult =
  | { ok: true; version: number; state: "live"; already: boolean; changed: ChangedSummary | null }
  | { ok: false; reason: "not_found" | "superseded" | "unavailable" | "wrong_key" };

/** `changedChunks` plus the number of chunks that did not change. */
export function summariseChange(before: Record<string, string>, after: Record<string, string>): ChangedSummary {
  const c = changedChunks(before, after);
  const same = Object.keys(after).filter((k) => k in before && before[k] === after[k]).length;
  return { ...c, same };
}

function parseHashes(text: string | null | undefined): Record<string, string> {
  if (!text) return {};
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

interface StoredMeta {
  name?: string | null;
  domain?: string | null;
  tags?: string[];
  summary?: string;
}

function parseMeta(text: string | null | undefined): StoredMeta {
  if (!text) return {};
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === "object" ? (v as StoredMeta) : {};
  } catch {
    return {};
  }
}

/** Publish one version of a soul. The caller has already shown that the request holds the soul's key. */
export async function publishVersion(db: D1Database, soulId: string, version: number, now: number = Date.now()): Promise<PublishResult> {
  const soul = await db
    .prepare("SELECT status, live_version, name, domain FROM souls WHERE id = ?")
    .bind(soulId)
    .first<{ status: string; live_version: number | null; name: string | null; domain: string | null }>();
  if (!soul) return { ok: false, reason: "not_found" };
  if (soul.status !== "draft" && soul.status !== "listed") return { ok: false, reason: "unavailable" };

  const ver = await db
    .prepare("SELECT state, chunk_hashes, check_json FROM soul_versions WHERE soul_id = ? AND version = ?")
    .bind(soulId, version)
    .first<{ state: string; chunk_hashes: string; check_json: string | null }>();
  if (!ver) return { ok: false, reason: "not_found" };
  if (ver.state === "live") return { ok: true, version, state: "live", already: true, changed: null };
  if (ver.state !== "draft") return { ok: false, reason: "superseded" };

  const before =
    soul.live_version === null
      ? {}
      : parseHashes(
          (
            await db
              .prepare("SELECT chunk_hashes FROM soul_versions WHERE soul_id = ? AND version = ?")
              .bind(soulId, soul.live_version)
              .first<{ chunk_hashes: string }>()
          )?.chunk_hashes
        );
  const after = parseHashes(ver.chunk_hashes);
  const meta = parseMeta(ver.check_json);

  const rows = await db
    .prepare("SELECT chunk_id, load_when FROM soul_chunks WHERE soul_id = ? AND version = ? ORDER BY rid")
    .bind(soulId, version)
    .all<{ chunk_id: string; load_when: string }>();
  const loadWhens = rows.results
    .filter((r) => !META_CHUNKS.has(r.chunk_id) && r.load_when)
    .map((r) => r.load_when)
    .join("\n");

  const name = meta.name ?? soul.name;
  const domain = meta.domain ?? soul.domain;
  const tags = Array.isArray(meta.tags) ? meta.tags : [];
  const summary = typeof meta.summary === "string" && meta.summary ? meta.summary : null;
  const superseded = "SELECT version FROM soul_versions WHERE soul_id = ?1 AND state = 'superseded'";

  await db.batch([
    db.prepare("UPDATE soul_versions SET state = 'superseded' WHERE soul_id = ?1 AND state = 'live' AND version <> ?2").bind(soulId, version),
    db.prepare(`DELETE FROM chunk_fts WHERE soul_id = ?1 AND version IN (${superseded})`).bind(soulId),
    db.prepare(`UPDATE soul_chunks SET body = '' WHERE soul_id = ?1 AND version IN (${superseded})`).bind(soulId),
    db.prepare("UPDATE soul_versions SET state = 'live', published_at = ?3 WHERE soul_id = ?1 AND version = ?2 AND state = 'draft'").bind(soulId, version, now),
    db
      .prepare(
        // Q6 (MERGE-NOTES): a passed upload lists publicly as Unverified; a test soul never does.
        `UPDATE souls SET live_version = ?2, status = 'listed', public = CASE WHEN is_test = 1 THEN 0 ELSE 1 END,
           nonce = ?3, name = ?4, domain = ?5, tags = ?6,
           summary = COALESCE(?7, summary), updated_at = ?8 WHERE id = ?1 AND status IN ('draft', 'listed')`
      )
      .bind(soulId, version, makeNonce(), name, domain, JSON.stringify(tags), summary, now),
    db.prepare("DELETE FROM soul_fts WHERE soul_id = ?").bind(soulId),
    db
      .prepare("INSERT INTO soul_fts (name, domain, tags, summary, load_whens, soul_id) SELECT ?2, ?3, ?4, COALESCE(summary, ''), ?5, id FROM souls WHERE id = ?1")
      .bind(soulId, name ?? "", domain ?? "", tags.join(" "), loadWhens)
  ]);

  return { ok: true, version, state: "live", already: false, changed: summariseChange(before, after) };
}

/** The owner's confirm: the soul key in `Authorization` picks the soul, the path picks the version. */
export async function publishWithKey(db: D1Database, hasher: KeyHasher, soulKey: string, version: number, now: number = Date.now()): Promise<PublishResult> {
  const found = await lookupSoulKey(db as unknown as Db, hasher, soulKey);
  if (!found.found) return { ok: false, reason: "wrong_key" };
  return publishVersion(db, found.soulId, version, now);
}
