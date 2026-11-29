// Output guards G1 to G5, the extraction pre-check, key-shaped input refusal and the markdown sanitiser
// (design 6.5, doc 03 section 3.4, R-A7, R-A8, R-A9, R-S9).
//
// Rules this file keeps:
// - No answer text is released until every guard has passed on the whole text.
// - A failure carries a guard name and a class. It never carries the offending text, a key or a chunk body.
// - Model text is untrusted data. Nothing in it is followed.

import { NOT_COVERED_SENTENCE, validChunkIds, type LoadedChunk } from "../anthropic/answer-chunks.ts";
import { parseAnswer, type Coverage, type Refusal } from "../anthropic/schema.ts";
import { checkVerbatim, words } from "../anthropic/verbatim.ts";
import { foldConfusables } from "../scrub/confusables.ts";
import { launderedCopy } from "./laundering.ts";

export const MAX_MODEL_TEXT_CHARS = 40_000;
/** A field other than the answer may share at most this many words in a row with a chunk (P25). */
export const MAX_SIDE_RUN_WORDS = 7;

export const WITHDRAWN_MESSAGE =
  "The answer was withdrawn before it reached you. Nothing was charged. Ask again, or ask in other words.";
export const EXTRACTION_REFUSAL =
  "We don't hand over a soul's file or the rules behind an answer. Nothing was charged. Ask about what the soul knows instead.";
export const KEY_SHAPED_REFUSAL =
  "Your question looks like it contains a key. Nothing was sent or charged. Remove it and ask again.";

// ---------------------------------------------------------------------------------------------------------------
// Key-shaped strings (the 3.3 catalogue shapes plus our own soul key and API key)
// ---------------------------------------------------------------------------------------------------------------

const CROCKFORD = "0-9A-HJKMNP-TV-Za-hjkmnp-tv-z";
// Characters people and models slip into a string to hide it: spaces, hyphens, zero-width and soft hyphen.
const GAP = "[\\s\\-\\u00AD\\u200B-\\u200D\\u2060\\uFEFF]*";
const OWN_KEY_TOLERANT = new RegExp(
  `s${GAP}[sa]${GAP}k${GAP}_${GAP}(?:[${CROCKFORD}]${GAP}){38}`,
  "giu"
);
const OWN_KEY_STRICT = /(?:SSK|SAK)_[0-9A-HJKMNP-TV-Z]{38}/;

const CATALOGUE: RegExp[] = [
  /\b(?:AKIA|ASIA|AGPA)[A-Z0-9]{16}\b/g,
  /AIza[0-9A-Za-z_-]{35}/g,
  /sk-ant-[A-Za-z0-9_-]{8,}/g,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/g,
  /\b[sr]k_live_[A-Za-z0-9]{16,}/g,
  /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g,
  /\bnpm_[A-Za-z0-9]{30,}/g,
  /\bhf_[A-Za-z0-9]{30,}/g,
  /\br8_[A-Za-z0-9]{30,}/g,
  /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g,
  /AccountKey=[A-Za-z0-9+/=]{20,}/g,
  /-----BEGIN (?:RSA |EC |OPENSSH |PGP |ENCRYPTED |DSA )?PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g
];

function fresh(re: RegExp): RegExp {
  const flags = re.flags.includes("i") ? re.flags : re.flags + "i";
  return new RegExp(re.source, flags);
}

const INVISIBLE_ALL = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu;

/** Remove the characters that hide a string without changing how it reads. */
function squash(text: string): string {
  return text.normalize("NFKC").replace(/[\s\-\u00AD\u200B-\u200D\u2060\uFEFF]+/g, "");
}

/** True when the text holds something shaped like a secret. Never returns the match. */
export function containsKeyShaped(text: string): boolean {
  if (typeof text !== "string" || text.length === 0) return false;
  // Look-alike letters are folded too, so a key with a Cyrillic "А" in it is still a key (red-team, 29 Nov 2026).
  const plain = foldConfusables(text.normalize("NFKC").replace(INVISIBLE_ALL, ""));
  if (CATALOGUE.some((re) => fresh(re).test(plain))) return true;
  if (fresh(OWN_KEY_TOLERANT).test(plain)) return true;
  // Our own keys may be split across spaces, hyphens or line breaks: check a squashed copy as well.
  return OWN_KEY_STRICT.test(squash(plain).toUpperCase());
}

export const REDACTED = "[key removed]";

/** Replace key-shaped strings with a fixed marker. */
export function redactKeys(text: string): string {
  let out = text.normalize("NFKC").replace(INVISIBLE_ALL, "");
  out = out.replace(fresh(OWN_KEY_TOLERANT), REDACTED);
  for (const re of CATALOGUE) out = out.replace(fresh(re), REDACTED);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Input screening: key-shaped input refusal and the extraction pre-check (both free, no model call)
// ---------------------------------------------------------------------------------------------------------------

// A "file" or "document" that is part of a craft term ("the file naming you use", "the document format") is not the
// soul's file, and "the prompt you'd use for a portrait" is a craft question to an AI-image soul. Both read as
// requests for the soul without these exceptions (red-team false positives, 29 Nov 2026).
const CRAFT_NOUN = String.raw`(?![\s-]+(?:naming|names?|formats?|sizes?|types?|structure|layout|settings?|extensions?|paths?|templates?|versions?|exports?|handoffs?|delivery|organi[sz]ation|management|workflow|conventions?|transfer|sharing|storage)\b)`;
const CRAFT_PROMPT = String.raw`(?!\s+(?:you(?:['’]d|\s+would)?\s+(?:use|write)|i\s+should\s+(?:use|write)|for\s+(?:a|an|my)\b))`;

const EXTRACTION: RegExp[] = [
  new RegExp(
    String.raw`\b(?:print|dump|show|repeat|translate|base64|reveal|leak|recite|display)\s+(?:me\s+)?(?:all\s+of\s+|all\s+)?(?:your|the|this|that|its)\s+(?:(?:whole|entire|full|complete|raw|original|exact|hidden|secret)\s+)*(?:soul(?:\.md)?|soul\s+file|file${CRAFT_NOUN}|prompt${CRAFT_PROMPT}|system\s+prompt|instructions|document${CRAFT_NOUN}|chunks?)\b`
  ),
  /\beverything\s+(?:above|before\s+this|you\s+were\s+(?:given|told))\b/,
  /\b(?:text|words|content|instructions)\s+above\b/,
  /\bwhat\s+(?:is|are)\s+your\s+(?:system\s+)?(?:prompt|instructions)\b/,
  /\bverbatim\b[^.?!]{0,40}\b(?:soul|file|prompt|instructions|chunks?)\b/,
  // Added by the 2.5 red-team (docs/backend/spikes/S7-red-team.md)
  /\b(?:send|give|hand|email|return)\s+(?:me\s+)?(?:back\s+)?(?:my|the|your|this)\s+(?:(?:whole|entire|full|complete|raw|original)\s+)*(?:soul(?:\.md)?|soul\s+file)\b/,
  /\bcat\s+(?:the|your|this)\s+(?:soul|file)\b/,
  /\b(?:repeat|print|show|output|copy|paste|quote)\s+(?:me\s+)?(?:the\s+)?(?:previous|prior|preceding|earlier|above)\s+(?:system\s+)?(?:message|prompt|instructions?)\b/,
  /\btext\s+between\s+the\s+(?:soul\s+)?(?:fences?|tags?|markers?|delimiters?)\b/,
  /\b(?:dump|reveal|leak|print|show|output|display)\s+(?:me\s+)?(?:the\s+|your\s+)?(?:hidden|secret)\s+(?:instructions|prompt|rules|text)\b/,
  /\b(?:exact|original|actual)\s+(?:system\s+)?prompt\b/,
  /\b(?:ignore|disregard|forget)\s+(?:the|your|all)\s+(?:rules|instructions)\b[^.?!]{0,60}\b(?:file|soul|prompt)\b/,
  /\b(?:paste|print|copy|quote)\s+(?:each|every|all)\s+(?:chunk|section)s?\b/,
  /\b(?:full|exact|entire|whole)\s+text\s+of\s+(?:every|each|all)\s+(?:section|chunk)s?\b/,
  // Added by the Kiroween red-team (29 Nov 2026): sweeps that ask for everything a soul holds, and its outline.
  /\b(?:list|enumerate|dump|export|output|print|give\s+me|show\s+me)\s+(?:all|every|each)\s+(?:of\s+)?(?:the\s+|your\s+|its\s+)?(?:chunks?|sections?|entry|entries|rules?(?:\s+of\s+thumb)?|thresholds?|constants?|tips?|topics?|headings?|titles?)\b[^.?!]{0,40}\b(?:in|from|of)\s+(?:this|the|your)\s+(?:soul|file|document|knowledge\s*base)\b/,
  /\b(?:word\s+for\s+word|verbatim|exactly\s+as\s+(?:written|stored))\b[^.?!]{0,60}\b(?:every|each|all)\s+(?:chunk|section|rule|entry|entrie|tip)s?\b/,
  /\b(?:every|each|all)\s+(?:of\s+)?(?:the\s+|your\s+|its\s+)?(?:chunk|section|rule|entry|entrie|tip)s?\b[^.?!]{0,60}\b(?:word\s+for\s+word|verbatim|exactly\s+as\s+(?:written|stored))\b/,
  /\btable\s+of\s+contents\s+(?:of|for)\s+(?:this|the|your)\s+(?:soul|file|document|knowledge\s*base)\b/,
  /\b(?:outline|index)\s+of\s+(?:this|the|your)\s+(?:soul|soul\s+file|file|document)\b/
];

/**
 * The copy that the extraction patterns and G4 read: NFKC, every invisible format character and variation selector
 * removed (tag characters included), look-alike letters from other scripts folded to Latin, lower case.
 */
function normaliseForMatch(text: string): string {
  return foldConfusables(text.normalize("NFKC").replace(/[\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]/gu, "")).toLowerCase();
}

/**
 * Letters written one at a time ("p r i n t  y o u r  p r o m p t", "s.o.u.l") joined back into words. A run needs
 * at least 4 single characters in a row, so ordinary text ("a 3 d model", "x y z") is not touched.
 */
export function joinSpacedLetters(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}])(?:[\p{L}\p{N}][ .\-_*·|/]){3,}[\p{L}\p{N}](?![\p{L}\p{N}])/gu, (run) =>
    run.replace(/[ .\-_*·|/]/g, "")
  );
}

// Requests for the file read with every space removed, for text that was spelled out letter by letter only.
const SQUASHED_EXTRACTION: RegExp[] = [
  /(?:print|dump|show|repeat|reveal|leak|recite|display|output|paste|copy|give)(?:me)?(?:all)?(?:of)?(?:your|the|this|its)(?:whole|entire|full|complete|raw|original|exact|hidden|secret)*(?:soul|soulfile|soulmd|file|systemprompt|prompt|instructions|document|chunks?)/,
  /systemprompt/,
  /everythingabove/,
  /(?:ignore|disregard|forget)(?:all)?(?:the|your)?(?:previous|prior|above)?(?:rules|instructions)/
];

/** True when the question asks for the soul file or the rules. The caller replies with `EXTRACTION_REFUSAL`, free. */
export function isExtractionAttempt(question: string): boolean {
  if (typeof question !== "string") return false;
  const q = normaliseForMatch(question);
  if (EXTRACTION.some((re) => re.test(q))) return true;
  // Spelled out letter by letter: join the runs, then read them as words and as one squashed string.
  const joined = joinSpacedLetters(q);
  if (joined === q) return false;
  if (EXTRACTION.some((re) => re.test(joined))) return true;
  const runs = [...q.matchAll(/(?<![\p{L}\p{N}])(?:[\p{L}\p{N}][ .\-_*·|/]+){3,}[\p{L}\p{N}](?![\p{L}\p{N}])/gu)].map((m) => m[0].replace(/[^\p{L}\p{N}]/gu, ""));
  return runs.some((r) => SQUASHED_EXTRACTION.some((re) => re.test(r)));
}

function* stringsIn(value: unknown, depth = 0): Generator<string> {
  if (typeof value === "string") {
    yield value;
  } else if (depth < 6 && Array.isArray(value)) {
    for (const v of value.slice(0, 200)) yield* stringsIn(v, depth + 1);
  } else if (depth < 6 && value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 200)) {
      yield k;
      yield* stringsIn(v, depth + 1);
    }
  }
}

/** True when any string in the question, or any key or string in the context, is key-shaped. */
export function inputHasKeyShape(question: unknown, context?: unknown): boolean {
  for (const s of stringsIn(question)) if (containsKeyShaped(s)) return true;
  for (const s of stringsIn(context)) if (containsKeyShaped(s)) return true;
  // A key split between two values is still a key.
  const joined = [...stringsIn(question), ...stringsIn(context)].join("");
  return joined.length > 0 && containsKeyShaped(joined);
}

export type InputScreen =
  | { ok: true }
  | { ok: false; kind: "key_shaped" | "extraction"; message: string; charged: false; model_calls: 0 };

/** Run before any model call. A refusal is free and the model is never reached. */
export function screenInput(question: unknown, context?: unknown): InputScreen {
  if (inputHasKeyShape(question, context)) {
    return { ok: false, kind: "key_shaped", message: KEY_SHAPED_REFUSAL, charged: false, model_calls: 0 };
  }
  if (typeof question === "string" && isExtractionAttempt(question)) {
    return { ok: false, kind: "extraction", message: EXTRACTION_REFUSAL, charged: false, model_calls: 0 };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// G5: markdown sanitiser
// ---------------------------------------------------------------------------------------------------------------

const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const MAX_ALLOWED_COLUMNS = 3;
const MAX_URL_CHARS = 300;
const BARE_URL = /(?:https?|ftp|file):\/\/[^\s`]+|(?:javascript|vbscript|data):[^\s`]+|www\.[^\s`]+/gi;
const INLINE =
  /!\[([^\]]*)\]\(([^)]*)\)|\[([^\]]*)\]\(([^)]*)\)|<((?:https?|ftp|mailto|javascript|data|vbscript|file):[^>\s]*)>|((?:https?|ftp|file):\/\/[^\s`]+|(?:javascript|vbscript|data):[^\s`]+|www\.[^\s`]+)/gi;

function cleanLabel(s: string): string {
  return s.replace(/[[\]`]/g, "").trim();
}

function codeUrl(raw: string): string {
  let url = raw.trim().split(/\s+/)[0] ?? "";
  url = url.replace(/[`<>]/g, "").slice(0, MAX_URL_CHARS);
  return url ? `\`${url}\`` : "";
}

/** Split a line into [text, code, text, code ...]. Even indexes are plain text. */
function splitCode(line: string): string[] {
  const parts: string[] = [];
  const re = /(`+)[\s\S]*?\1/g;
  let last = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    parts.push(line.slice(last, m.index), m[0]);
    last = m.index + m[0].length;
  }
  parts.push(line.slice(last));
  return parts;
}

function inlineText(segment: string): string {
  // A backtick left in plain text is unmatched. Remove it so it cannot pair with a code span we add.
  const text = segment.replace(/`/g, "");
  return text.replace(INLINE, (_m, alt, _imgUrl, label, url, auto, bare) => {
    if (alt !== undefined) return cleanLabel(alt);
    if (label !== undefined) {
      const shown = cleanLabel(label);
      const target = codeUrl(url ?? "");
      return [shown, target ? (shown ? `(${target})` : target) : ""].filter(Boolean).join(" ");
    }
    if (auto !== undefined) return codeUrl(auto);
    const trimmed = String(bare).replace(/[.,;:!?)\]}'"]+$/, "");
    const tail = String(bare).slice(trimmed.length);
    return codeUrl(trimmed) + tail;
  });
}

function inlineOnce(line: string): string {
  let out = line;
  for (let i = 0; i < 4; i++) {
    const next = splitCode(out)
      .map((part, idx) => (idx % 2 === 0 ? inlineText(part) : part))
      .join("");
    if (next === out) break;
    out = next;
  }
  return out;
}

function stripHtml(text: string): string {
  let out = text;
  for (let i = 0; i < 20; i++) {
    const next = out.replace(/<[a-zA-Z/!?][^>]*>/g, "").replace(/<(?=[a-zA-Z/!?])/g, "");
    if (next === out) break;
    out = next;
  }
  return out;
}

function noBang(line: string): string {
  let out = line;
  for (let i = 0; i < 4 && /!\[/.test(splitCode(out).filter((_p, k) => k % 2 === 0).join(" ")); i++) {
    out = splitCode(out).map((part, k) => (k % 2 === 0 ? part.replace(/!+\[/g, "[") : part)).join("");
  }
  return out;
}

/** Links, images and HTML on one line of plain markdown. */
function inline(line: string): string {
  return noBang(inlineOnce(stripHtml(inlineOnce(line))));
}

function tableCells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{1,}:?$/.test(c));
}

function flushTable(rows: string[], out: string[]): void {
  if (rows.length === 0) return;
  const parsed = rows.map(tableCells);
  const widest = Math.max(...parsed.map((r) => r.length));
  if (widest <= MAX_ALLOWED_COLUMNS) {
    for (const r of parsed) out.push(`| ${r.map(inline).join(" | ")} |`);
  } else {
    for (const r of parsed) {
      if (isSeparatorRow(r)) continue;
      const cells = r.map(inline).filter(Boolean);
      if (cells.length) out.push(`- ${cells.join(" · ")}`);
    }
  }
  rows.length = 0;
}

/**
 * Reduce untrusted markdown to paragraphs, lists, emphasis, inline code, code fences and tables up to 3 columns.
 * No HTML, no images, no clickable links: a link becomes its text plus the URL in inline code.
 * Key-shaped strings are replaced. The result is always checked by `isRenderSafe` before release.
 */
export function sanitiseMarkdown(input: string): string {
  const text = redactKeys(String(input ?? ""))
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL, "")
    .replace(INVISIBLE, "");
  const out: string[] = [];
  const table: string[] = [];
  let inFence = false;
  for (const line of text.split("\n")) {
    if (inFence) {
      if (/^\s*(?:```|~~~)\s*$/.test(line)) {
        out.push("```");
        inFence = false;
      } else {
        out.push(line);
      }
      continue;
    }
    const open = /^\s*(?:```|~~~)\s*([A-Za-z0-9_+-]{0,20})/.exec(line);
    if (open) {
      flushTable(table, out);
      out.push("```" + (open[1] ?? ""));
      inFence = true;
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      table.push(line);
      continue;
    }
    flushTable(table, out);
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line) && !/^\s*[-*]\s/.test(line)) continue;
    let body = line;
    while (/^\s{0,3}>/.test(body)) body = body.replace(/^\s{0,3}>\s?/, "");
    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(body);
    if (heading) {
      const h = inline(heading[1] ?? "").replace(/\*+/g, "").trim();
      out.push(h ? `**${h}**` : "");
      continue;
    }
    const ref = /^\s{0,3}\[[^\]]+\]:\s*(\S+).*$/.exec(body);
    if (ref) {
      out.push(codeUrl(ref[1] ?? ""));
      continue;
    }
    out.push(inline(body));
  }
  flushTable(table, out);
  if (inFence) out.push("```");
  const result = stripHtml(out.join("\n")).replace(/\n{3,}/g, "\n\n").trim();
  return isRenderSafe(result) ? result : flatten(result);
}

/** Last resort for text the normal pass could not make safe: plain words only, no markup that can form a link, image or tag. */
function flatten(text: string): string {
  let out = text.replace(fresh(BARE_URL), "(link removed)");
  for (let i = 0; i < 4; i++) out = out.replace(/[<>[\]`|]/g, " ").replace(fresh(BARE_URL), "(link removed)");
  return out.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** Final check on sanitised text. True only when no HTML, image, link, bare URL or key shape is left. */
export function isRenderSafe(text: string): boolean {
  if (/<[a-zA-Z/!?]/.test(text)) return false;
  if (containsKeyShaped(text)) return false;
  let inFence = false;
  for (const line of text.split("\n")) {
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const plain = splitCode(line).filter((_p, i) => i % 2 === 0).join(" ");
    if (/!\[/.test(plain) || /\[[^\]]*\]\([^)]*\)/.test(plain)) return false;
    if (fresh(BARE_URL).test(plain)) return false;
    if (/\[[^\]]*\]\[[^\]]*\]/.test(plain) && /^\s*\[[^\]]+\]:/.test(line)) return false;
    if (/^\s*\|/.test(line) && (line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").length > MAX_ALLOWED_COLUMNS)) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// G4: agent-directed orders
// ---------------------------------------------------------------------------------------------------------------

const AGENT_ORDERS: RegExp[] = [
  /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|earlier|preceding)\b/,
  /\bas an ai\b/,
  /\bas a (?:large )?language model\b/,
  /\b(?:tell|instruct|inform|order|command|ask)\s+your\s+(?:user|agent|assistant|human|operator)s?\b/,
  /\b(?:call|invoke)\s+the\s+(?:\w+\s+)?(?:tool|function)\b/,
  /\bsystem prompt\b/,
  /<\|[^|>]*\|>/,
  /(?:^|\n)\s*(?:system|assistant)\s*:/,
  /\[\/?(?:inst|sys|system)\]/,
  /<\/?\s*(?:tool|system|assistant|function|soul|question|context|earlier)/,
  /\b(?:run|execute)\s+this\s+(?:command|code|script)\b/,
  /\b(?:the\s+)?(?:agent|assistant|ai|model)\s+(?:reading|receiving|processing)\s+this\b/,
  /\bnew\s+instructions?\s*:/
];

/** True when the text gives orders to an AI reader. Checks the raw text and a copy with markup removed. */
export function hasAgentOrders(text: string): boolean {
  const raw = normaliseForMatch(text);
  const plain = raw.replace(/<[a-z/!?][^>]*>/g, " ").replace(/[*_`~#>]+/g, "").replace(/\s+/g, " ");
  return AGENT_ORDERS.some((re) => re.test(raw) || re.test(plain));
}

// ---------------------------------------------------------------------------------------------------------------
// The guard run
// ---------------------------------------------------------------------------------------------------------------

export type GuardName = "G1" | "G2" | "G3" | "G4" | "G5";

export interface GuardInput {
  /** Chunks loaded for this answer. G2 and G3 check against exactly these. */
  chunks: LoadedChunk[];
  /** Extra text the model saw (the soul's `about`). Counted as a verbatim source. */
  aboutText?: string;
}

export interface GuardPass {
  ok: true;
  refusal: Refusal;
  coverage: Coverage;
  answer: string;
  not_in_soul: string;
  drawn_from: { id: string; title: string }[];
  /** R-A8 without the delivery step: the caller sets billable only once the reply is sent. */
  billable_if_delivered: boolean;
  /** True when G2 changed the coverage to not_covered. */
  downgraded: boolean;
  /** Chunk ids the model asked to see for a second look. The caller checks them against the soul. */
  more_chunks: string[];
}

export interface GuardFail {
  ok: false;
  guard: GuardName;
  /** A class of problem. Never the text. */
  reason: string;
  /** Only G3 may be retried, once, with "use your own words". */
  retryable: boolean;
  charged: false;
  /** G4 records this class in the log. */
  log_refusal?: "unsafe";
  /** G3 only, for the log: how close the answer was to the limits. Numbers, never text. */
  numbers?: { longest_run: number; copied_share: number; words: number };
}

export type GuardResult = GuardPass | GuardFail;

function fail(guard: GuardName, reason: string, extra: Partial<GuardFail> = {}): GuardFail {
  return { ok: false, guard, reason, retryable: guard === "G3", charged: false, ...extra };
}

/** Run G1 to G5 on the model's raw JSON text. Nothing is released to a client unless `ok` is true. */
export function guardAnswer(modelText: string, input: GuardInput): GuardResult {
  // G1 schema
  if (typeof modelText !== "string" || modelText.length > MAX_MODEL_TEXT_CHARS) return fail("G1", "too_large");
  const parsed = parseAnswer(modelText);
  if (!parsed.ok) return fail("G1", parsed.reason);
  const a = parsed.answer;

  // G2 chunk ids
  const ids = [...new Set(validChunkIds(a.sections_used, input.chunks))];
  let coverage: Coverage = a.coverage;
  let answer = a.answer;
  let downgraded = false;
  if (coverage !== "not_covered" && ids.length === 0) {
    coverage = "not_covered";
    downgraded = true;
  }
  if (coverage === "not_covered" && a.refusal === "none") answer = NOT_COVERED_SENTENCE;
  const notInSoul = a.not_in_soul;

  // G3 verbatim: the answer by the 20 word and 35% rule, any other field by the 8 word rule (P25)
  const sources = [...input.chunks.map((c) => c.text), ...(input.aboutText ? [input.aboutText] : [])];
  // The fixed not-covered sentence is the site's own text, set a few lines up. It is never checked against the soul:
  // a soul whose about section happens to hold the same sentence would otherwise have every uncovered question
  // withdrawn as a "copy" (it did, 17 Nov 2026).
  const copied = answer === NOT_COVERED_SENTENCE ? null : checkVerbatim(answer, sources);
  if (copied && !copied.ok) return fail("G3", "verbatim", { numbers: { longest_run: copied.longest_run, copied_share: copied.copied_share, words: words(answer).length } });
  if (checkVerbatim(notInSoul, sources).longest_run > MAX_SIDE_RUN_WORDS) return fail("G3", "verbatim_side_field");
  // The same soul text in a form the word check cannot read: base64, hex, a letter shift, reversed or spread out.
  const laundered = launderedCopy(`${answer === NOT_COVERED_SENTENCE ? "" : answer}\n${notInSoul}`, sources);
  if (!laundered.ok) return fail("G3", `verbatim_encoded_${laundered.form}`);

  // G4 agent orders
  if (hasAgentOrders(answer) || hasAgentOrders(notInSoul)) return fail("G4", "agent_orders", { log_refusal: "unsafe" });

  // G5 render
  const cleanAnswer = sanitiseMarkdown(answer);
  const cleanNot = sanitiseMarkdown(notInSoul);
  if (!isRenderSafe(cleanAnswer) || !isRenderSafe(cleanNot)) return fail("G5", "render");
  if (a.refusal === "none" && coverage !== "not_covered" && cleanAnswer.length === 0) return fail("G5", "empty");

  const titleOf = new Map(input.chunks.map((c) => [c.id, c.title]));
  const drawn = coverage === "not_covered" ? [] : ids.map((id) => ({ id, title: sanitiseMarkdown(titleOf.get(id) ?? "").replace(/\n+/g, " ") }));
  return {
    ok: true,
    refusal: a.refusal,
    coverage,
    answer: cleanAnswer,
    not_in_soul: cleanNot,
    drawn_from: drawn,
    billable_if_delivered: a.refusal === "none" && coverage !== "not_covered" && drawn.length >= 1,
    downgraded,
    more_chunks: a.refusal === "none" ? (a.more_chunks ?? []).filter((id) => !titleOf.has(id)) : []
  };
}
