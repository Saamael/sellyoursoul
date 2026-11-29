// check_setup: a coding agent's rule file and settings, read against Kotsu Lab's Paper #1 (src/setup-check/evidence.ts).
//
// Free, deterministic, no model call. It reads the rule file (CLAUDE.md, AGENTS.md, a Kiro steering file) as
// untrusted text and returns findings by id and line number. It never returns the file's text: a rule file is often
// committed and sometimes holds a token, so a line that looks like a key is reported by class and line only.
//
// What it checks, and why (each finding carries its evidence):
//   size rule       missing, or present in a form the paper did not support, or as tested
//   wording         "your code's size is measured" (no reliable gain, worse readability)
//   effort          xhigh or max on short coding work
//   tools           tool servers, skills and plugins the work does not use
//   rule file       very long rule files (read on every turn)
//   secrets         a key or token sitting in the rule file
// It does not judge anything the paper did not measure, and says so in `scope`.

import { findSecrets } from "../scrub/scan.ts";
import { EVIDENCE, GUARD_SENTENCE, PAPER, SIZE_BLOCK, SIZE_SENTENCE, type Evidence } from "./evidence.ts";

export const MAX_RULE_BYTES = 200_000;
/** Above either of these a rule file gets the "long rule file" finding. */
export const LONG_RULE_LINES = 300;
export const LONG_RULE_WORDS = 4_000;

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export type TaskKind = "short_coding" | "long_multi_file" | "tool_heavy" | "unknown";

export interface SetupInput {
  /** The agent's rule file: CLAUDE.md, AGENTS.md, a Kiro steering file. Untrusted text, never echoed. */
  rule_text?: string;
  /** The effort (reasoning) setting the agent runs at. */
  effort?: Effort;
  /** Tool (MCP) servers connected, and how many of them the usual work in this repo needs. */
  mcp_servers?: number;
  mcp_servers_used?: number;
  /** Skills and plugins loaded. */
  skills?: number;
  plugins?: number;
  /** What the work in this repo is like. Default "unknown". */
  task?: TaskKind;
}

export type FindingId =
  | "size_block_as_tested"
  | "size_rule_missing"
  | "size_rule_one_sentence"
  | "size_rule_other_wording"
  | "size_rule_measured_wording"
  | "effort_xhigh"
  | "effort_ok"
  | "unused_tools"
  | "long_rule_file"
  | "secret_in_rule_file";

export type Level = "change" | "consider" | "keep" | "warning";

export interface Finding {
  id: FindingId;
  level: Level;
  /** Lines of the rule file this finding is about. Never their text. */
  lines: number[];
  title: string;
  advice: string;
  evidence: Evidence[];
}

export interface SetupReport {
  findings: Finding[];
  /** The two-sentence block exactly as tested, ready to paste. */
  size_block: string;
  rule_file: { lines: number; words: number; est_tokens: number } | null;
  paper: typeof PAPER;
  charged_micro: 0;
}

export type CheckResult = { ok: true; report: SetupReport } | { ok: false; code: "invalid_input"; message: string };

// ---------------------------------------------------------------------------------------------------------------

/** Lower case, NFKC, every run of space one space: the form the patterns read. */
function plain(line: string): string {
  return line.normalize("NFKC").replace(/[\p{Cf}]/gu, "").toLowerCase().replace(/\s+/g, " ");
}

const SIZE_FIRST = /shortest correct solution|every line you add must be needed/;
const SIZE_GUARD = /keep what the task (?:text )?asks for/;
const SIZE_OTHER =
  /\b(?:smallest|minimal|minimum|fewest|least)\s+(?:complete\s+|possible\s+|correct\s+)?(?:change|diff|patch|code|lines?|edit|solution|implementation)s?\b|\bwrite\s+(?:as\s+)?(?:little|less)\s+code\b|\bno\s+(?:extra|unnecessary|unneeded|speculative)\s+(?:code|lines|abstractions?|features?)\b|\bdo(?:n['’]t| not)\s+(?:add|write)\s+(?:extra|unnecessary|unneeded)\s+(?:code|lines)\b|\bkeep\s+(?:the\s+)?(?:diff|change|patch|code)s?\s+(?:small|minimal|short)\b/;
const MEASURED = /\b(?:size|length)\s+is\s+(?:measured|counted|scored|tracked)\b|\btokens?,?\s+comments?\s+excluded\b|\b(?:measured|scored|graded)\s+(?:by|on)\s+(?:its\s+|the\s+|your\s+)?(?:size|length|token\s+count)\b/;

function linesMatching(lines: string[], re: RegExp): number[] {
  const out: number[] = [];
  lines.forEach((l, i) => {
    if (re.test(l)) out.push(i + 1);
  });
  return out;
}

function nonNegInt(v: unknown): number | undefined | null {
  if (v === undefined) return undefined;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 10_000 ? v : null;
}

/** Read a rule file and settings against the paper. Never throws; bad input gives `invalid_input`. */
export function checkAgentSetup(input: SetupInput): CheckResult {
  const bad = (message: string): CheckResult => ({ ok: false, code: "invalid_input", message });
  if (input === null || typeof input !== "object") return bad("Send an object with rule_text and the settings. Nothing was charged.");
  const text = input.rule_text;
  if (text !== undefined && typeof text !== "string") return bad("rule_text must be text. Nothing was charged.");
  if (typeof text === "string" && new TextEncoder().encode(text).length > MAX_RULE_BYTES) {
    return bad(`The rule file is over ${MAX_RULE_BYTES.toLocaleString("en-US")} bytes. Nothing was charged. Send the file that the agent reads, not a whole folder.`);
  }
  const effort = input.effort;
  if (effort !== undefined && !["low", "medium", "high", "xhigh", "max"].includes(effort)) return bad("effort must be low, medium, high, xhigh or max. Nothing was charged.");
  const task: TaskKind = input.task ?? "unknown";
  if (!["short_coding", "long_multi_file", "tool_heavy", "unknown"].includes(task)) return bad("task must be short_coding, long_multi_file, tool_heavy or unknown. Nothing was charged.");
  const servers = nonNegInt(input.mcp_servers);
  const used = nonNegInt(input.mcp_servers_used);
  const skills = nonNegInt(input.skills);
  const plugins = nonNegInt(input.plugins);
  if (servers === null || used === null || skills === null || plugins === null) return bad("Counts must be whole numbers from 0 to 10,000. Nothing was charged.");

  const findings: Finding[] = [];
  let ruleFile: SetupReport["rule_file"] = null;

  if (typeof text === "string") {
    const raw = text.replace(/\r\n?/g, "\n").split("\n");
    const lines = raw.map(plain);
    const words = (text.match(/\S+/g) ?? []).length;
    ruleFile = { lines: raw.length, words, est_tokens: Math.ceil(words * 1.35) };

    // 1. A key or token in the rule file: class and line only.
    const secrets = findSecrets(text);
    if (secrets.length > 0) {
      const at = [...new Set(secrets.map((f) => f.line))].sort((a, b) => a - b);
      findings.push({
        id: "secret_in_rule_file",
        level: "warning",
        lines: at,
        title: "A line looks like a key or token",
        advice: `Line${at.length > 1 ? "s" : ""} ${at.join(", ")} look like a secret (${[...new Set(secrets.map((f) => f.class))].join(", ")}). Every session reads the rule file and it is often committed. Move the value to an environment variable, and replace the key where you got it if it was real.`,
        evidence: []
      });
    }

    // 2. The size rule.
    const first = linesMatching(lines, SIZE_FIRST);
    const guard = linesMatching(lines, SIZE_GUARD);
    const other = linesMatching(lines, SIZE_OTHER);
    const measured = linesMatching(lines, MEASURED);
    if (first.length > 0 && guard.length > 0) {
      findings.push({
        id: "size_block_as_tested",
        level: "keep",
        lines: [...new Set([...first, ...guard])].sort((a, b) => a - b),
        title: "The two-sentence size block, as tested",
        advice: "Keep it. For the next ten tasks, check for half-done two-part requests and for missing tests: those were the losses the paper saw.",
        evidence: [EVIDENCE.sizeBlockExternal, EVIDENCE.sizeBlockOnFullSetup, EVIDENCE.sizeBlockHarderTasks]
      });
    } else if (first.length > 0) {
      findings.push({
        id: "size_rule_one_sentence",
        level: "consider",
        lines: first,
        title: "The size sentence without its guard",
        advice: `The first sentence alone cuts the most code, and once cut code a task needed. Add the guard sentence after it: "${GUARD_SENTENCE}"`,
        evidence: [EVIDENCE.oneSentenceOnly, EVIDENCE.sizeBlockExternal]
      });
    } else if (other.length > 0) {
      findings.push({
        id: "size_rule_other_wording",
        level: "consider",
        lines: other,
        title: "A brevity rule in untested words",
        advice: `Your rule asks for less code in other words. The wording with evidence is the two-sentence block: "${SIZE_BLOCK}"`,
        evidence: [EVIDENCE.sizeBlockExternal, EVIDENCE.sizeBlockOnFullSetup]
      });
    } else if (measured.length === 0) {
      findings.push({
        id: "size_rule_missing",
        level: "change",
        lines: [],
        title: "No size rule",
        advice: `Coding agents write more code than a task needs. Add the two-sentence block to the rule file: "${SIZE_BLOCK}"`,
        evidence: [EVIDENCE.sizeBlockExternal, EVIDENCE.sizeBlockOnFullSetup, EVIDENCE.sizeBlockHarderTasks]
      });
    }
    if (measured.length > 0) {
      findings.push({
        id: "size_rule_measured_wording",
        level: "change",
        lines: measured,
        title: "\"Size is measured\" wording",
        advice: `Telling the agent its size is measured did not beat the direct sentence and made code harder to read. Use the direct wording: "${SIZE_SENTENCE}" If readability matters more than the smallest diff, ask for clean, readable code instead.`,
        evidence: [EVIDENCE.measuredWording]
      });
    }

    // 3. A very long rule file.
    if (raw.length > LONG_RULE_LINES || words > LONG_RULE_WORDS) {
      findings.push({
        id: "long_rule_file",
        level: "consider",
        lines: [],
        title: `A long rule file: ${raw.length} lines, about ${ruleFile.est_tokens.toLocaleString("en-US")} tokens`,
        advice: "The agent reads the whole file on every turn. Keep the lines that change what it does, move reference material into docs it can open when needed, and measure one task with and without the file.",
        evidence: [EVIDENCE.longRuleFile]
      });
    }
  }

  // 4. Effort.
  if (effort === "xhigh" || effort === "max") {
    const hard = task === "long_multi_file";
    findings.push({
      id: "effort_xhigh",
      level: hard ? "consider" : "change",
      lines: [],
      title: `Effort ${effort}${effort === "max" ? " (not tested; xhigh already showed no gain)" : ""}`,
      advice: hard
        ? "For long multi-file work the paper has no evidence either way. Try high on your next few tasks and keep xhigh only where high leaves work half done."
        : "Set effort to high, or medium, for everyday coding in this repo. Keep xhigh for the rare hard multi-file problem.",
      evidence: [EVIDENCE.effortHigh, EVIDENCE.effortXhighBare]
    });
  } else if (effort !== undefined) {
    findings.push({
      id: "effort_ok",
      level: "keep",
      lines: [],
      title: `Effort ${effort}`,
      advice: "Keep it. Lower effort cost less with no measured loss on short coding tasks.",
      evidence: [EVIDENCE.effortHigh]
    });
  }

  // 5. Tool servers, skills and plugins the work does not use.
  const idleServers = servers === undefined ? 0 : Math.max(0, servers - (used ?? 0));
  const loaded = (skills ?? 0) + (plugins ?? 0);
  if (task !== "tool_heavy" && (idleServers > 0 || loaded > 0)) {
    // Sure only when the caller said how many servers the work uses, or that the work is short coding.
    const sure = used !== undefined || task === "short_coding";
    const parts = [
      idleServers > 0 ? `${idleServers} tool server${idleServers === 1 ? "" : "s"}${sure ? " the work does not use" : ""}` : "",
      loaded > 0 ? `${loaded} skill${loaded === 1 ? "" : "s"} and plugin${loaded === 1 ? "" : "s"}` : ""
    ].filter(Boolean);
    findings.push({
      id: "unused_tools",
      level: sure ? "change" : "consider",
      lines: [],
      title: `${sure ? "Unused tools loaded" : "Tools loaded"}: ${parts.join(", ")}`,
      advice: "Turn off the tool servers, skills and plugins this repo's coding work does not call, per project rather than globally. Check it in the client you really use: the paper measured the command line, not the desktop app.",
      evidence: [EVIDENCE.slimSetup, EVIDENCE.fullSetupCost]
    });
  }

  const order: Record<Level, number> = { warning: 0, change: 1, consider: 2, keep: 3 };
  findings.sort((a, b) => order[a.level] - order[b.level]);
  return { ok: true, report: { findings, size_block: SIZE_BLOCK, rule_file: ruleFile, paper: PAPER, charged_micro: 0 } };
}

/** The report as plain text for a person or an agent. Never holds the rule file's text. */
export function renderReport(report: SetupReport): string {
  const out: string[] = [];
  const counts = (["warning", "change", "consider", "keep"] as Level[]).map((l) => `${report.findings.filter((f) => f.level === l).length} ${l}`);
  out.push(`Agent setup check against ${report.paper.author}'s Paper #1 (${report.paper.version}, ${report.paper.date}): ${counts.join(", ")}.`);
  if (report.rule_file) out.push(`Rule file: ${report.rule_file.lines} lines, ${report.rule_file.words} words, about ${report.rule_file.est_tokens} tokens.`);
  for (const f of report.findings) {
    out.push("");
    out.push(`[${f.level}] ${f.title}${f.lines.length ? ` (line${f.lines.length > 1 ? "s" : ""} ${f.lines.join(", ")})` : ""}`);
    out.push(`  ${f.advice}`);
    for (const e of f.evidence) out.push(`  Evidence: ${e.claim} ${e.figures} Bed: ${e.bed} (${e.ref})`);
  }
  out.push("");
  out.push(`Scope: ${report.paper.scope} ${report.paper.status}`);
  out.push("Free: no model was called and nothing was charged.");
  return out.join("\n");
}
