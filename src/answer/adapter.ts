// Reads one live soul version from D1 for the answer pipeline (task 1.13).
//
// What is loaded, and what is not:
//   - `about` (body) and the author's intake fields, once per ask.
//   - One index line per chunk: id, title, "Load when", links and the intake fields it depends on. No chunk body.
//   - `loadChunks(ids)` reads the bodies of the chunks the pick chose, and nothing else.
// The whole soul is never loaded into memory or into a prompt (R-A1, design 6.1).
//
// `depends_on` is not a column yet. The `Depends on:` line sits in the first lines of a chunk, so this file reads
// the first 600 characters of each body in SQL, takes that one line and drops the rest. When 1.11 stores it, the
// head read goes away (see the report).

import type { LoadedChunk } from "../anthropic/answer-chunks.ts";
import { buildIndexFromParsed, type ParsedLike } from "../anthropic/pick.ts";
import { META_CHUNKS, type IntakeField } from "../anthropic/soul-format.ts";

const HEAD_CHARS = 600;

export type StatusLabel = "Verified" | "Unverified" | "Demo soul";

export interface LiveSoul {
  soulId: string;
  slug: string;
  version: number;
  /** Display name: the soul's name, else its slug. */
  name: string;
  statusLabel: StatusLabel;
  /** 12 hex characters, fixed per soul version in use. Fences the soul text in prompts. */
  nonce: string;
  priceMicro: number;
  about: string;
  index: string;
  fields: IntakeField[];
  /** Pickable chunks without bodies: what `resolvePickParsed` needs. */
  chunks: ParsedLike[];
}

interface SoulRow {
  id: string;
  slug: string;
  name: string | null;
  status: string;
  verification: string;
  is_demo: number;
  price_micro: number;
  live_version: number | null;
  nonce: string;
  blocked_at: number | null;
  intake_json: string | null;
}

interface ChunkRow {
  chunk_id: string;
  title: string;
  load_when: string;
  links_out: string;
  head: string;
}

function parseList(text: string | null | undefined): string[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function parseFields(text: string | null | undefined): IntakeField[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter(
      (f): f is IntakeField =>
        !!f && typeof f.name === "string" && typeof f.question === "string" && Array.isArray(f.values) && typeof f.open === "boolean"
    );
  } catch {
    return [];
  }
}

/** The `Depends on:` line within the first lines of a chunk, as the parser reads it. */
export function dependsOnFromHead(head: string): string[] {
  for (const l of head.replace(/\r\n?/g, "\n").split("\n").slice(1, 9)) {
    if (l.startsWith("Depends on:")) return l.slice("Depends on:".length).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  return [];
}

export function statusLabelOf(s: { is_demo: number; verification: string }): StatusLabel {
  if (s.is_demo === 1) return "Demo soul";
  return s.verification === "verified" ? "Verified" : "Unverified";
}

/** The live version of a listed soul, or null when the soul is missing, not listed, blocked, or has no live version. */
export async function loadLiveSoul(db: D1Database, soulId: string): Promise<LiveSoul | null> {
  const s = await db
    .prepare(
      `SELECT s.id, s.slug, s.name, s.status, s.verification, s.is_demo, s.price_micro, s.live_version, s.nonce, s.blocked_at, v.intake_json
         FROM souls s LEFT JOIN soul_versions v ON v.soul_id = s.id AND v.version = s.live_version AND v.state = 'live'
        WHERE s.id = ?`
    )
    .bind(soulId)
    .first<SoulRow>();
  // A soul the founder blocked answers nothing (souls.blocked_at, set from the watch page).
  if (!s || s.status !== "listed" || s.live_version === null || s.intake_json === null || s.blocked_at !== null) return null;

  const about = await db
    .prepare("SELECT body FROM soul_chunks WHERE soul_id = ? AND version = ? AND chunk_id = 'about'")
    .bind(soulId, s.live_version)
    .first<{ body: string }>();
  if (!about || !about.body) return null;

  const rows = await db
    .prepare(
      `SELECT chunk_id, title, load_when, links_out, substr(body, 1, ${HEAD_CHARS}) AS head
         FROM soul_chunks WHERE soul_id = ? AND version = ? ORDER BY rid`
    )
    .bind(soulId, s.live_version)
    .all<ChunkRow>();
  const chunks: ParsedLike[] = rows.results
    .filter((r) => !META_CHUNKS.has(r.chunk_id))
    .map((r) => ({
      id: r.chunk_id,
      title: r.title,
      load_when: r.load_when,
      body: "",
      links_out: parseList(r.links_out),
      depends_on: dependsOnFromHead(r.head)
    }));
  if (chunks.length === 0) return null;

  return {
    soulId: s.id,
    slug: s.slug,
    version: s.live_version,
    name: s.name?.trim() || s.slug,
    statusLabel: statusLabelOf(s),
    nonce: s.nonce,
    priceMicro: s.price_micro,
    about: about.body,
    index: buildIndexFromParsed(chunks),
    fields: parseFields(s.intake_json),
    chunks
  };
}

/** Bodies of the chosen chunks of the live version, in the order asked. Unknown ids are skipped. Only called by the answer pipeline. */
export async function loadChunks(db: D1Database, soulId: string, version: number, ids: string[]): Promise<LoadedChunk[]> {
  const wanted = [...new Set(ids)].filter((id) => !META_CHUNKS.has(id)).slice(0, 8);
  if (wanted.length === 0) return [];
  const marks = wanted.map(() => "?").join(", ");
  const rows = await db
    .prepare(`SELECT chunk_id, title, body FROM soul_chunks WHERE soul_id = ? AND version = ? AND chunk_id IN (${marks}) AND body <> ''`)
    .bind(soulId, version, ...wanted)
    .all<{ chunk_id: string; title: string; body: string }>();
  const byId = new Map(rows.results.map((r) => [r.chunk_id, { id: r.chunk_id, title: r.title, text: r.body }]));
  return wanted.map((id) => byId.get(id)).filter((c): c is LoadedChunk => c !== undefined);
}
