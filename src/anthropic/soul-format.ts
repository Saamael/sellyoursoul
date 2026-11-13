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
  /** Intake field names this chunk's advice depends on, from an optional `Depends on:` line. */
  depends_on: string[];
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
  | "intake_bad_line"
  | "intake_duplicate_field"
  | "intake_too_many_fields"
  | "intake_no_fields"
  | "intake_unknown_field"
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

/** One thing the soul needs to know about the asker's setup, from the optional `## intake:` chunk. */
export interface IntakeField {
  name: string;
  /** The question to ask the person, in the author's words. */
  question: string;
  /** Allowed values or examples. Empty means free text. */
  values: string[];
  /** True when the list is examples (it includes "other") or empty; false when the list is closed. */
  open: boolean;
}

/** Chunks that are never searched, picked or loaded into an answer. */
export const META_CHUNKS = new Set(["about", "index", "intake"]);

export const INTAKE_LIMITS = { maxFields: 6, maxQuestion: 160, maxValues: 12, maxValue: 40 };
const FIELD_NAME = /^[a-z][a-z0-9_]{0,31}$/;

/**
 * Parse the body of an `intake` chunk. One line per field:
 *   - name | The question to ask | value one, value two, other
 * Prose lines that do not start with "- " are ignored. A bullet that does not parse is a problem with its line number.
 * `firstLine` is the 1-based line of the chunk heading.
 */
export function parseIntake(body: string, firstLine: number): { fields: IntakeField[]; problems: Problem[] } {
  const fields: IntakeField[] = [];
  const problems: Problem[] = [];
  const seen = new Set<string>();
  body.split("\n").forEach((raw, i) => {
    const line = firstLine + i;
    if (i === 0 || !raw.startsWith("- ")) return;
    const parts = raw.slice(2).split("|").map((p) => p.trim());
    const [name, question, valuesRaw = ""] = parts;
    const values = valuesRaw ? valuesRaw.split(",").map((v) => v.trim()).filter(Boolean) : [];
    if (
      parts.length < 2 ||
      parts.length > 3 ||
      !name ||
      !FIELD_NAME.test(name) ||
      !question ||
      question.length > INTAKE_LIMITS.maxQuestion ||
      values.length > INTAKE_LIMITS.maxValues ||
      values.some((v) => v.length > INTAKE_LIMITS.maxValue)
    ) {
      problems.push({ code: "intake_bad_line", line });
      return;
    }
    if (seen.has(name)) {
      problems.push({ code: "intake_duplicate_field", id: name, line });
      return;
    }
    seen.add(name);
    fields.push({ name, question, values, open: values.length === 0 || values.some((v) => v.toLowerCase() === "other") });
  });
  if (fields.length > INTAKE_LIMITS.maxFields) problems.push({ code: "intake_too_many_fields", line: firstLine, detail: { fields: fields.length, limit: INTAKE_LIMITS.maxFields } });
  if (fields.length === 0 && problems.length === 0) problems.push({ code: "intake_no_fields", line: firstLine });
  return { fields, problems };
}

export interface ParsedSoul {
  ok: boolean;
  title: string | null;
  /** The soul's intake fields, or null when it has no `intake` chunk. */
  intake: IntakeField[] | null;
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

function dependsOnOf(lines: string[]): string[] {
  for (const l of lines.slice(1, 9)) {
    if (l.startsWith("Depends on:")) return l.slice("Depends on:".length).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  return [];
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

  if (text.trim() === "") return { ok: false, title: null, intake: null, chunks: [], problems: [{ code: "empty" }], warnings, lineCount: 0 };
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
      depends_on: dependsOnOf(own),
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
    if (!META_CHUNKS.has(c.id) && !c.load_when) problems.push({ code: "missing_load_when", id: c.id, line: c.start_line });
    if (c.words > limits.maxChunkWords) problems.push({ code: "chunk_too_big", id: c.id, line: c.start_line, detail: { words: c.words, limit: limits.maxChunkWords } });
    else if (c.words > limits.warnChunkWords) warnings.push({ code: "chunk_too_big", id: c.id, line: c.start_line, detail: { words: c.words, limit: limits.warnChunkWords } });
  }

  let intake: IntakeField[] | null = null;
  const intakeChunk = chunks.find((c) => c.id === "intake");
  if (intakeChunk) {
    const r = parseIntake(intakeChunk.body, intakeChunk.start_line);
    intake = r.fields;
    problems.push(...r.problems);
    const names = new Set(r.fields.map((f) => f.name));
    for (const c of chunks) for (const n of c.depends_on) if (!names.has(n)) problems.push({ code: "intake_unknown_field", id: c.id, line: c.start_line });
  }

  return { ok: problems.length === 0, title, intake, chunks, problems, warnings, lineCount: lines.length };
}

/** Index text for a soul with no `index` chunk: titles and Load when lines, grouped by section, in file order. */
export function generateIndex(chunks: ParsedChunk[]): string {
  const bySection = new Map<string, ParsedChunk[]>();
  for (const c of chunks) {
    if (META_CHUNKS.has(c.id)) continue;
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
