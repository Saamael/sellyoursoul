// Upload stage 6 (design 5.2): one Opus check of a soul that already parsed, scanned and was cleaned.
// The model reads untrusted text. Its reply is parsed by parseCheck (line numbers clamped, unknown ids dropped),
// and only classes and line numbers leave this file. A quote is never returned. The call goes through
// guardedCall, so it reserves its worst case against the monthly cap first; there is no cheaper fallback.

import type { AnthropicClient } from "../anthropic/client.ts";
import { makeNonce } from "../anthropic/prompt.ts";
import { buildCheckRequest, parseCheck, type SoulCheck } from "../anthropic/soul-check.ts";
import { META_CHUNKS, type ParsedChunk } from "../anthropic/soul-format.ts";
import { guardedCall, type SpendDeps } from "../answer/spend.ts";
import { AnthropicError } from "../anthropic/errors.ts";
import { log } from "../log/redact.ts";

export const CHECK_MAX_TOKENS = 10_000;
/** Quality below this reads as general advice anyone could find (design 5.2, `too_thin`). */
export const MIN_QUALITY = 3;
const SUMMARY_MAX = 280;
const TAG_RE = /^[a-z0-9][a-z0-9 -]{0,29}$/;

export type CheckFailCode = "names_found" | "injection_found" | "secret_found" | "too_thin" | "scan_unavailable";

/** What the check keeps about a version. Stored as `check_json` (no findings text, no quotes). */
export interface CheckMeta {
  quality: number;
  thin_reason: SoulCheck["quality"]["thin_reason"];
  tags: string[];
  /** From the seller's own about chunk, not from the model. */
  summary: string;
  suggestions: SoulCheck["suggestions"];
  intake: SoulCheck["intake"];
  branches: SoulCheck["branches"];
}

export interface CheckFinding {
  class: string;
  line: number;
}

export type CheckVerdict =
  | { ok: true; meta: CheckMeta; costNano: number }
  | { ok: false; code: CheckFailCode; lines: number[]; findings: CheckFinding[]; personal: boolean };

export interface CheckDeps {
  client: AnthropicClient;
  spend: SpendDeps;
  model: string;
}

/** The about chunk's first paragraph, flattened to one line. Author text; model text never lands here. */
export function summaryOf(chunks: ParsedChunk[]): string {
  const about = chunks.find((c) => c.id === "about");
  if (!about) return "";
  const paras = about.body
    .split("\n")
    .slice(1)
    .join("\n")
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split("\n")
        .filter((l) => !/^(Load when|Applies to|Depends on):/.test(l))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);
  const first = paras[0] ?? "";
  if (first.length <= SUMMARY_MAX) return first;
  const cut = first.slice(0, SUMMARY_MAX);
  const at = cut.lastIndexOf(" ");
  return `${(at > 120 ? cut.slice(0, at) : cut).trimEnd()}…`;
}

function cleanTags(tags: string[]): string[] {
  const out: string[] = [];
  for (const t of tags) {
    const v = t.toLowerCase().trim();
    if (TAG_RE.test(v) && !out.includes(v)) out.push(v);
  }
  return out.slice(0, 6);
}

/** Model words shown to the owner: one line, no control characters, no tags or links. */
function plainLine(text: string, max: number): string {
  return text
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>`]/g, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Order in which a finding class decides the failure code. */
const PRIORITY = ["injection", "secret", "names", "personal"] as const;

export function verdictFromCheck(check: SoulCheck, chunks: ParsedChunk[]): CheckVerdict {
  const findings: CheckFinding[] = check.findings.map((f) => ({ class: f.class, line: f.line }));
  for (const cls of PRIORITY) {
    const hit = findings.filter((f) => f.class === cls);
    if (hit.length === 0) continue;
    const lines = [...new Set(hit.map((f) => f.line))].sort((a, b) => a - b);
    const code: CheckFailCode = cls === "injection" ? "injection_found" : cls === "secret" ? "secret_found" : "names_found";
    return { ok: false, code, lines, findings, personal: cls === "personal" };
  }
  if (check.quality.overall < MIN_QUALITY || check.quality.thin_reason === "copied") {
    return { ok: false, code: "too_thin", lines: [], findings, personal: false };
  }
  return {
    ok: true,
    costNano: 0,
    meta: {
      quality: check.quality.overall,
      thin_reason: check.quality.thin_reason,
      tags: cleanTags(check.quality.tags),
      summary: summaryOf(chunks),
      suggestions: check.suggestions.map((s) => ({ id: s.id, kind: s.kind, text: plainLine(s.text, 400) })),
      intake: check.intake,
      branches: check.branches
    }
  };
}

const UNAVAILABLE: CheckVerdict = { ok: false, code: "scan_unavailable", lines: [], findings: [], personal: false };

/** Run the check. Every failure of the call itself (cap, error, bad JSON, cut-off reply) is `scan_unavailable`. */
export async function runCheck(d: CheckDeps, refId: string, text: string, chunks: ParsedChunk[], lineCount: number, intakeFields: string[]): Promise<CheckVerdict> {
  const request = buildCheckRequest(text, chunks, makeNonce(), d.model);
  const promptBytes = new TextEncoder().encode(JSON.stringify([request.system, request.messages])).length;
  const result = await guardedCall(
    d.spend,
    "check",
    refId,
    // bytes / 2 never falls below the real token count, so the reservation never falls below the real cost.
    { model: d.model, inputTokensUpperBound: Math.ceil(promptBytes / 2), maxTokens: request.max_tokens },
    null,
    async () => {
      const started = Date.now();
      const r = await d.client.stream(request);
      return { value: r.text, usage: r.usage, firstTokenMs: r.ttftMs, latencyMs: Date.now() - started, stopReason: r.stopReason };
    }
  );
  if (!result.ok) {
    // Why the scan could not finish, as classes and a status only: never the soul text or the API's message.
    const e = result.reason === "error" ? result.error : null;
    log("check.unavailable", {
      reason: result.reason,
      kind: e instanceof AnthropicError ? e.kind : e instanceof Error ? e.name : null,
      status: e instanceof AnthropicError ? e.status : null
    });
    return UNAVAILABLE;
  }
  const parsed = parseCheck(result.value, chunks.map((c) => c.id), lineCount, intakeFields);
  if (!parsed.ok) {
    log("check.unavailable", { reason: "unreadable_reply" });
    return UNAVAILABLE;
  }
  const verdict = verdictFromCheck(parsed.check, chunks);
  return verdict.ok ? { ...verdict, costNano: result.costNano } : verdict;
}

/** Chunk ids that are searched and answered from, for callers that need to skip the meta chunks. */
export function contentChunks(chunks: ParsedChunk[]): ParsedChunk[] {
  return chunks.filter((c) => !META_CHUNKS.has(c.id));
}
