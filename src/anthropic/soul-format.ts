// The author format, parsed and checked in code (no model call).
// A chunk starts at a line "## <id>: <Title>". "Load when:" is required. [[id]] links are checked.
// Rejects, listing every problem by code, chunk id and line number, never by soul text.
// Written from the behaviour of the author's reference tools, not copied from them.

export const ID_PATTERN = /^[a-z0-9.\-]+$/;
const HEADING = /^## ([a-z0-9.\-]+): (.+)$/;

export interface ParsedChunk {
  id: string;
  title: string;
  /** The part of the id before the first dot. */
  section: string;
  /** Raw text after "Load when:", or "" when missing. */
  load_when: string;
  applies_to: string;
  /** 1-based, inclusive. A chunk runs from its heading to the line before the next heading. */
  start_line: number;
  end_line: number;
  /** Heading line included. Server-side only: never returned to a buyer. */
  body: string;
  links_out: string[];
  links_in: string[];
  words: number;
  /** An estimate from bytes. The live token count comes from count_tokens. */
  est_tokens: number;
}

export type ProblemCode =
  | "empty"
  | "duplicate_id"
  | "broken_link"
  | "missing_load_when"
  | "chunk_too_big"
  | "loose_text"
  | "bad_heading"
  | "no_about"
  | "too_many_chunks"
  | "file_too_big";

export interface Problem {
  code: ProblemCode;
  /** Chunk id (or the missing link target for broken_link). Ids come from the author's headings. */
  id?: string;
  line?: number;
  /** Numbers only (word counts and limits), never text. */
  detail?: Record<string, number>;
}

export interface Limits {
  /** Reject above this many words in one chunk. The author's builder fails above 1,100. */
  maxChunkWords: number;
  /** Warn above this many words. */
  warnChunkWords: number;
  maxChunks: number;
  maxBytes: number;
}

export const DEFAULT_LIMITS: Limits = { maxChunkWords: 1100, warnChunkWords: 1000, maxChunks: 400, maxBytes: 1_500_000 };

export interface ParsedSoul {
  ok: boolean;
  title: string | null;
  chunks: ParsedChunk[];
  problems: Problem[];
  warnings: Problem[];
  lineCount: number;
}

export function normalise(text: string): string {
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

const FENCE = /^\s*(```|~~~)/;

export function wordCount(text: string): number {
  return (text.match(/\S+/g) ?? []).length;
}

export function linkTargets(line: string): string[] {
  return [...line.matchAll(/\[\[([^\]\n]{1,80})\]\]/g)].map((m) => m[1]!.trim());
}

function loadWhenOf(lines: string[]): string {
  // within the first few lines after the heading, like the author's builder
  for (const l of lines.slice(1, 6)) if (l.startsWith("Load when:")) return l.slice("Load when:".length).trim();
  return "";
}

function appliesToOf(lines: string[]): string {
  for (const l of lines.slice(1, 8)) if (l.startsWith("Applies to:")) return l.slice("Applies to:".length).trim();
  return "";
}

/** Split at "## " lines outside code fences, build chunks, check everything, and return every problem found. */
export function parseSoul(raw: string, limits: Limits = DEFAULT_LIMITS): ParsedSoul {
  const text = normalise(raw);
  const bytes = new TextEncoder().encode(text).length;
  const lines = text.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const problems: Problem[] = [];
  const warnings: Problem[] = [];

  if (text.trim() === "") return { ok: false, title: null, chunks: [], problems: [{ code: "empty" }], warnings, lineCount: 0 };
  if (bytes > limits.maxBytes) problems.push({ code: "file_too_big", detail: { bytes, limit: limits.maxBytes } });

  const heads: Array<{ id: string; title: string; line: number }> = [];
  let inFence = false;
  let title: string | null = null;
  let seenHeading = false;
  lines.forEach((l, i) => {
    const n = i + 1;
    if (FENCE.test(l)) {
      inFence = !inFence;
    }
    if (inFence) {
      if (!seenHeading && !FENCE.test(l) && l.trim()) problems.push({ code: "loose_text", line: n });
      return;
    }
    const m = HEADING.exec(l);
    if (m) {
      seenHeading = true;
      heads.push({ id: m[1]!, title: m[2]!.trim(), line: n });
    } else if (l.startsWith("## ")) {
      seenHeading = true;
      problems.push({ code: "bad_heading", line: n });
      heads.push({ id: "", title: "", line: n }); // keeps the line ranges right
    } else if (!seenHeading && l.trim()) {
      // before the first chunk: a "# title" line and intro text are allowed, once a title exists
      if (title === null && /^# /.test(l)) title = l.slice(2).trim();
      else if (title === null) problems.push({ code: "loose_text", line: n });
    }
  });

  const chunks: ParsedChunk[] = [];
  heads.forEach((h, i) => {
    const end = i + 1 < heads.length ? heads[i + 1]!.line - 1 : lines.length;
    if (!h.id) return;
    const body = lines.slice(h.line - 1, end).join("\n").replace(/\s+$/, "");
    const own = lines.slice(h.line - 1, end);
    chunks.push({
      id: h.id,
      title: h.title,
      section: h.id.split(".")[0]!,
      load_when: loadWhenOf(own),
      applies_to: appliesToOf(own),
      start_line: h.line,
      end_line: end,
      body,
      links_out: [],
      links_in: [],
      words: wordCount(body),
      est_tokens: Math.ceil(new TextEncoder().encode(body).length / 2.4)
    });
  });

  if (chunks.length > limits.maxChunks) problems.push({ code: "too_many_chunks", detail: { chunks: chunks.length, limit: limits.maxChunks } });

  const seen = new Set<string>();
  for (const c of chunks) {
    if (seen.has(c.id)) problems.push({ code: "duplicate_id", id: c.id, line: c.start_line });
    seen.add(c.id);
  }
  if (!seen.has("about")) problems.push({ code: "no_about" });

  // links, outside code fences
  const byId = new Map(chunks.map((c) => [c.id, c]));
  for (const c of chunks) {
    let fence = false;
    const own = lines.slice(c.start_line - 1, c.end_line);
    own.forEach((l, k) => {
      if (FENCE.test(l)) {
        fence = !fence;
        return;
      }
      if (fence) return;
      for (const t of linkTargets(l)) {
        if (!c.links_out.includes(t)) c.links_out.push(t);
        if (!seen.has(t)) problems.push({ code: "broken_link", id: t.slice(0, 60), line: c.start_line + k });
      }
    });
  }
  for (const c of chunks) for (const t of c.links_out) byId.get(t)?.links_in.push(c.id);

  for (const c of chunks) {
    if (c.id !== "about" && c.id !== "index" && !c.load_when) problems.push({ code: "missing_load_when", id: c.id, line: c.start_line });
    if (c.words > limits.maxChunkWords) problems.push({ code: "chunk_too_big", id: c.id, line: c.start_line, detail: { words: c.words, limit: limits.maxChunkWords } });
    else if (c.words > limits.warnChunkWords) warnings.push({ code: "chunk_too_big", id: c.id, line: c.start_line, detail: { words: c.words, limit: limits.warnChunkWords } });
  }

  return { ok: problems.length === 0, title, chunks, problems, warnings, lineCount: lines.length };
}

/** Index text for a soul with no `index` chunk: titles and Load when lines, grouped by section, in file order. */
export function generateIndex(chunks: ParsedChunk[]): string {
  const bySection = new Map<string, ParsedChunk[]>();
  for (const c of chunks) {
    if (c.id === "about" || c.id === "index") continue;
    if (!bySection.has(c.section)) bySection.set(c.section, []);
    bySection.get(c.section)!.push(c);
  }
  const out: string[] = [];
  for (const [section, rows] of bySection) {
    out.push(`**${section}**`);
    for (const c of rows) out.push(`- [[${c.id}]] ${c.title}: ${c.load_when}`);
    out.push("");
  }
  return out.join("\n").trimEnd();
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalise(text)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Hash per chunk, so a new version can show the author which chunks changed. */
export async function hashChunks(chunks: ParsedChunk[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const c of chunks) out[c.id] = await sha256Hex(c.body);
  return out;
}

export function changedChunks(before: Record<string, string>, after: Record<string, string>) {
  const added = Object.keys(after).filter((k) => !(k in before));
  const removed = Object.keys(before).filter((k) => !(k in after));
  const changed = Object.keys(after).filter((k) => k in before && before[k] !== after[k]);
  return { added, removed, changed };
}
