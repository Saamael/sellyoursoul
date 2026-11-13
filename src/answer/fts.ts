// Chunk search for answers. One interface, two implementations:
//   - FtsChunkSearch: D1 FTS5 over `chunk_fts` (design section 3), ranked by bm25 with the head 3x over the body.
//   - MemoryChunkSearch: the in-process scorer in src/anthropic/search.ts, kept as the fallback (design section 3 notes).
// Neither returns chunk bodies. A hit is a chunk id and a score. Higher score is better in both.
// Question text is untrusted: it only ever reaches SQL as a bound parameter, and only as quoted tokens.

import { buildSearchDocs, search as memorySearch, type SearchDoc } from "../anthropic/search.ts";
import { META_CHUNKS, type ParsedChunk } from "../anthropic/soul-format.ts";

export interface ChunkHit {
  id: string;
  /** Higher is better. FTS5 hits use -bm25(); memory hits use the search.ts score. The two scales differ. */
  score: number;
}

export interface ChunkSearch {
  search(soulId: string, version: number, question: string, k: number): Promise<ChunkHit[]>;
}

// Words that carry no topic. The same list as src/anthropic/search.ts.
const STOP = new Set(
  ("a an the and or of to in on for with is are be how do does i my me what which when why it its this that as at by from into vs " +
    "your you should can get use using looks look like too").split(" ")
);

/** Longest query kept: a question is at most a few hundred characters, and FTS5 has no use for more. */
export const MAX_QUERY_TOKENS = 24;
const MAX_TOKEN_LENGTH = 40;

/** Lower-case words of letters and digits. Hyphens split words, as in src/anthropic/search.ts. Diacritics stay. */
export function queryTokens(text: string): string[] {
  const words = text.toLowerCase().replace(/-/g, " ").match(/[\p{L}\p{N}]+/gu) ?? [];
  const out: string[] = [];
  for (const w of words) {
    if (STOP.has(w) || w.length > MAX_TOKEN_LENGTH || out.includes(w)) continue;
    out.push(w);
    if (out.length >= MAX_QUERY_TOKENS) break;
  }
  return out;
}

/**
 * A safe FTS5 MATCH string: every token is a double-quoted string joined with OR, so no FTS5 operator,
 * column filter or NEAR can come from the question. Returns null when nothing searchable is left.
 */
export function buildMatch(question: string): string | null {
  const tokens = queryTokens(question);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"`).join(" OR ");
}

/** The searchable head of a chunk: id words, title and "Load when", lower-cased. */
export function chunkHead(chunk: Pick<ParsedChunk, "id" | "title" | "load_when">): string {
  return `${chunk.id.replace(/[.\-]/g, " ")} ${chunk.title} ${chunk.load_when}`.toLowerCase();
}

/** The searchable body of a chunk, lower-cased. */
export function chunkBody(chunk: Pick<ParsedChunk, "body">): string {
  return chunk.body.toLowerCase();
}

/**
 * Statements that put a version's chunks into `chunk_fts`. Run them in the same `db.batch()` as the chunk rows.
 * `about`, `index` and `intake` are never searched, so they get no row.
 */
export function indexStatements(db: D1Database, soulId: string, version: number, chunks: ParsedChunk[]): D1PreparedStatement[] {
  return chunks
    .filter((c) => !META_CHUNKS.has(c.id))
    .map((c) =>
      db
        .prepare("INSERT INTO chunk_fts (head, body, soul_id, version, chunk_id) VALUES (?, ?, ?, ?, ?)")
        .bind(chunkHead(c), chunkBody(c), soulId, version, c.id)
    );
}

/** Statement that removes a version's rows from `chunk_fts` (publish of a newer version, or delete). */
export function deleteIndexStatement(db: D1Database, soulId: string, version?: number): D1PreparedStatement {
  return version === undefined
    ? db.prepare("DELETE FROM chunk_fts WHERE soul_id = ?").bind(soulId)
    : db.prepare("DELETE FROM chunk_fts WHERE soul_id = ? AND version = ?").bind(soulId, version);
}

export class FtsChunkSearch implements ChunkSearch {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  /**
   * The best head-only match: id words, title and "Load when" only. 0 means no query word appears in any head.
   * This is the not-covered signal. The full score (head plus body) cannot serve as a floor, because body words
   * such as "bake" or "bread" give an off-topic question a score close to a real one (see S4).
   */
  async headScore(soulId: string, version: number, question: string): Promise<number> {
    const match = buildMatch(question);
    if (match === null) return 0;
    const row = await this.db
      .prepare(
        "SELECT -bm25(chunk_fts, 1.0, 0.0, 0.0, 0.0, 0.0) AS score FROM chunk_fts " +
          "WHERE chunk_fts MATCH ? AND soul_id = ? AND version = ? ORDER BY score DESC LIMIT 1"
      )
      .bind(`head : (${match})`, soulId, version)
      .first<{ score: number }>();
    return row?.score ?? 0;
  }

  async search(soulId: string, version: number, question: string, k: number): Promise<ChunkHit[]> {
    const match = buildMatch(question);
    if (match === null || k < 1) return [];
    const limit = Math.min(Math.floor(k), 20);
    // bm25() takes one weight per column, in table order: head, body, then the 3 UNINDEXED columns (ignored).
    // Lower bm25 is better, so order ascending, and report the negated value so that higher is better.
    // Equal scores fall back to the later id first, the same tie-break as src/anthropic/search.ts.
    const rows = await this.db
      .prepare(
        "SELECT chunk_id AS id, -bm25(chunk_fts, 3.0, 1.0, 0.0, 0.0, 0.0) AS score FROM chunk_fts " +
          "WHERE chunk_fts MATCH ? AND soul_id = ? AND version = ? ORDER BY score DESC, chunk_id DESC LIMIT ?"
      )
      .bind(match, soulId, version, limit)
      .all<ChunkHit>();
    return rows.results.map((r) => ({ id: r.id, score: r.score }));
  }
}

/** The fallback: score in process over search documents built from the version's chunks. */
export class MemoryChunkSearch implements ChunkSearch {
  private readonly docs: Map<string, SearchDoc[]> = new Map();

  add(soulId: string, version: number, chunks: ParsedChunk[]): void {
    this.docs.set(`${soulId}:${version}`, buildSearchDocs(chunks));
  }

  async search(soulId: string, version: number, question: string, k: number): Promise<ChunkHit[]> {
    const docs = this.docs.get(`${soulId}:${version}`);
    if (!docs || k < 1) return [];
    return memorySearch(docs, question, Math.min(Math.floor(k), 20)).filter((h) => h.score > 0);
  }
}
