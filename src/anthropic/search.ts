// Word search over a soul's chunks. No embeddings, no vector index.
// Id, title and "Load when" count 3x over the body (the same weighting as D1 FTS5 bm25 column weights).
// This pure TypeScript scorer is for the spike and for tests. In the Worker the same ranking comes from D1 FTS5:
//   CREATE VIRTUAL TABLE chunk_fts USING fts5(id_title_when, body, tokenize = 'unicode61');
//   SELECT chunk_id FROM chunk_fts WHERE chunk_fts MATCH ? AND soul_version = ? ORDER BY bm25(chunk_fts, 3.0, 1.0) LIMIT 5;
// bm25() returns lower numbers for better matches, so order ascending. Lower-case the query first.

import type { ParsedChunk } from "./soul-format.ts";

const STOP = new Set(
  ("a an the and or of to in on for with is are be how do does i my me what which when why it its this that as at by from into vs " +
    "your you should can get use using looks look like too").split(" ")
);

export function tokens(s: string): string[] {
  return s.toLowerCase().replace(/-/g, " ").match(/[a-z0-9]+/g) ?? [];
}

export interface SearchDoc {
  id: string;
  hi: string[];
  lo: string[];
}

/** One document per chunk, except `about` and `index`, which are always loaded and never searched. */
export function buildSearchDocs(chunks: ParsedChunk[]): SearchDoc[] {
  return chunks
    .filter((c) => c.id !== "about" && c.id !== "index")
    .map((c) => ({
      id: c.id,
      hi: tokens(`${c.id.replace(/\./g, " ")} ${c.title} ${c.load_when}`),
      lo: tokens(c.body)
    }));
}

function count(list: string[], w: string): number {
  let n = 0;
  for (const x of list) if (x === w) n++;
  return n;
}

export interface Hit {
  id: string;
  score: number;
}

export function search(docs: SearchDoc[], query: string, k = 3): Hit[] {
  const n = docs.length;
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set([...d.hi, ...d.lo])) df.set(w, (df.get(w) ?? 0) + 1);
  const words = [...new Set(tokens(query))].filter((w) => !STOP.has(w));
  const scored = docs.map((d) => {
    let s = 0;
    for (const w of words) {
      const idf = Math.log(1 + n / ((df.get(w) ?? 0) + 0.5));
      s += idf * (3 * Math.min(count(d.hi, w), 3) + 0.5 * Math.min(count(d.lo, w), 5));
    }
    return { id: d.id, score: Math.round(s * 10) / 10 };
  });
  // best score first; equal scores by id, later ids first (the same order as the author's prototype)
  scored.sort((a, b) => b.score - a.score || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  return scored.slice(0, k);
}

export const MAX_PICKED = 3;
export const MAX_LINKED = 2;

export interface Merged {
  ids: string[];
  /** Where each id came from. */
  source: Record<string, "both" | "model" | "search">;
}

/**
 * Merge the model's ids with the word-search ids, up to `max`.
 * Order: chunks both found, then the model's and the search's own picks in turn.
 */
export function mergePicks(modelIds: string[], searchHits: Hit[], max: number = MAX_PICKED): Merged {
  const s = searchHits.map((h) => h.id);
  const both = s.filter((id) => modelIds.includes(id));
  const modelOnly = modelIds.filter((id) => !s.includes(id));
  const searchOnly = s.filter((id) => !modelIds.includes(id));
  const ids: string[] = [];
  const source: Merged["source"] = {};
  const add = (id: string | undefined, how: "both" | "model" | "search") => {
    if (id && !ids.includes(id) && ids.length < max) {
      ids.push(id);
      source[id] = how;
    }
  };
  for (const id of both) add(id, "both");
  for (let i = 0; ids.length < max && (i < modelOnly.length || i < searchOnly.length); i++) {
    add(modelOnly[i], "model");
    add(searchOnly[i], "search");
  }
  return { ids, source };
}

/**
 * Not covered: the model named no chunk and the best word-search score is under the floor.
 * The floor is a number calibrated on the acceptance questions (see the S3 doc).
 */
export function isNotCovered(modelIds: string[], searchHits: Hit[], floor: number): boolean {
  return modelIds.length === 0 && (searchHits[0]?.score ?? 0) < floor;
}
