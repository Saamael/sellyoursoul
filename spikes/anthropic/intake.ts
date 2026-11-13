// Spike S4: intake on the arch-viz soul, at runtime only. The founder's file is never edited.
// Run: node spikes/anthropic/intake.ts
//  1. Opus checks the soul and suggests an intake chunk (the soul has none).  2. The suggestion is appended in memory.
//  3. Six questions go through ask(): Haiku gates and picks, Opus answers.  Stops before US$2.00 of spend.
// Founder-facing results (answers, questions, the soul's own words) go to .private/chunked/S4-intake-archvyz.md (git-ignored).
// The repo gets only numbers and statuses (spikes/anthropic/intake-results.json). Never prints the key or any header.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAnthropicClient } from "../../src/anthropic/client.ts";
import { AnthropicError } from "../../src/anthropic/errors.ts";
import { costOf, nanoToUsd, RATE_CARDS } from "../../src/anthropic/cost.ts";
import { parseSoul } from "../../src/anthropic/soul-format.ts";
import { buildCheckRequest, parseCheck, branchOverlay } from "../../src/anthropic/soul-check.ts";
import { ask, prepareSoul, type AskReply } from "../../src/anthropic/ask.ts";
import { ASK_SOUL_DESCRIPTION, contextInputSchema, elicitRequest, intakeForCard, renderIntakeChunk } from "../../src/anthropic/intake.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOUL_PATH = "C:\\Project\\archvyz-blender\\soul\\archvyz\\soul.md";
const PRIVATE = join(root, ".private", "chunked");
// US$2.00 is the cap for the whole task. Earlier runs spent US$1.77 (see the S4 doc), so this one may spend at most US$0.20 more.
const LABEL = (process.argv.find((a) => a.startsWith("--label=")) ?? "--label=A").slice(8);
const AUTHOR = process.argv.includes("--author");
const BUDGET_NANO = AUTHOR ? 200_000_000 : 2_000_000_000;
const NONCE = "5a17c0de0042";
const GATE = "claude-haiku-5-5";
const ANSWER = "claude-opus-5-5";
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function loadKey(): string {
  const fromEnv = process.env.ANTHROPIC_API_KEY;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  let text = "";
  try {
    text = readFileSync(join(root, ".dev.vars"), "utf8");
  } catch {
    return "";
  }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*ANTHROPIC_API_KEY\s*=\s*(.*)$/.exec(line);
    if (m) return m[1]!.trim().replace(/^["']|["']$/g, "");
  }
  return "";
}
const key = loadKey();
if (!key) {
  console.log("ready, waiting for the key");
  process.exit(2);
}
mkdirSync(PRIVATE, { recursive: true });
const client = createAnthropicClient({ apiKey: key, streamTimeoutMs: 900_000, timeoutMs: 180_000 });
const usd = (n: number) => `US$${nanoToUsd(n)}`;
const errInfo = (e: unknown) => (e instanceof AnthropicError ? e.toLog() : { kind: "unknown" });

let spent = 0;
const out: Record<string, any> = { started: new Date().toISOString() };
function save() {
  out.spent_nano = spent;
  out.spent_usd = nanoToUsd(spent);
  writeFileSync(join(root, `spikes/anthropic/intake-results-${LABEL}.json`), JSON.stringify(out, null, 2));
}

// ---------- 1. Opus check: does the soul branch on setup? ----------
const raw = readFileSync(SOUL_PATH, "utf8");
const parsed0 = parseSoul(raw);
if (!parsed0.ok) {
  console.log("the soul has problems; stopping");
  process.exit(1);
}
out.soul_has_intake = parsed0.intake !== null;
let suggested: Array<{ name: string; question: string; values: string[] }> = [];
let overlay: Record<string, string[]> = {};
const REUSE = process.argv.includes("--reuse-check") && existsSync(join(PRIVATE, "check-intake.json"));
if (AUTHOR) {
  // An author-written intake and `Depends on` lines, as if approved. No Opus call. Written by the agent for this test, not by the founder.
  suggested = [
    { name: "app", question: "Which 3D app do you work in?", values: ["Blender", "3ds Max", "other"] },
    { name: "renderer", question: "Which renderer do you use?", values: ["Cycles", "EEVEE", "V-Ray", "Corona", "other"] }
  ];
  overlay = Object.fromEntries(["look.materials-fabric-leather", "look.materials-basics", "mistakes.materials"].map((id) => [id, ["app", "renderer"]]));
  out.opus_check = { author_written_intake: true, cost_usd: "0 (no check call)" };
  console.log("using the author-written intake");
} else if (REUSE) {
  // reuse the saved check of the same soul, so a rerun of the questions does not pay for Opus again
  const saved = JSON.parse(readFileSync(join(PRIVATE, "check-intake.json"), "utf8"));
  suggested = saved.intake;
  overlay = branchOverlay(saved.branches);
  out.opus_check = { reused_saved_check: true, cost_usd: "0 (reused)" };
  console.log("reusing the saved Opus check");
} else {
  const req = buildCheckRequest(raw, parsed0.chunks, NONCE);
  try {
    const r = await client.stream(req);
    const cost = costOf(r.usage, RATE_CARDS["claude-opus-5-5"]!);
    spent += cost.total_nano;
    const ck = parseCheck(r.text, parsed0.chunks.map((c) => c.id), parsed0.lineCount);
    writeFileSync(join(PRIVATE, "check-intake-raw.json"), r.text);
    out.opus_check = {
      input_tokens: cost.input_tokens,
      output_tokens: cost.output_tokens,
      cost_nano: cost.total_nano,
      cost_usd: nanoToUsd(cost.total_nano),
      total_ms: Math.round(r.totalMs),
      valid: ck.ok,
      reason: ck.ok ? null : ck.reason,
      findings: ck.ok ? ck.check.findings : null,
      intake_fields: ck.ok ? ck.check.intake.map((f) => ({ name: f.name, values: f.values.length })) : null,
      chunks_with_fields: ck.ok ? ck.check.branches.filter((b) => b.fields.length > 0).length : null,
      chunks_listed: ck.ok ? ck.check.branches.length : null,
      per_field: ck.ok ? Object.fromEntries(ck.check.intake.map((f) => [f.name, ck.check.branches.filter((b) => b.fields.includes(f.name)).length])) : null
    };
    if (ck.ok) {
      suggested = ck.check.intake;
      overlay = branchOverlay(ck.check.branches);
      writeFileSync(join(PRIVATE, "check-intake.json"), JSON.stringify(ck.check, null, 2));
    }
    console.log(JSON.stringify(out.opus_check));
  } catch (e) {
    out.opus_check = { error: errInfo(e) };
    console.log(`check FAILED ${JSON.stringify(errInfo(e))}`);
  }
  save();
}
if (suggested.length === 0) {
  console.log("Opus suggested no intake fields; stopping (see .private/chunked/check-intake-raw.json)");
  process.exit(1);
}

// ---------- 2. append the suggested intake chunk in memory ----------
const intakeText = renderIntakeChunk(suggested);
const overlayLines = Object.entries(overlay).map(([id, f]) => `${id}: ${f.join(", ")}`);
const withIntake = raw.replace(/\s+$/, "") + "\n\n" + intakeText + "\n";
const soul = prepareSoul(withIntake, "archvyz", overlay);
out.intake_in_memory = { fields: soul.fields.map((f) => ({ name: f.name, closed: !f.open, values: f.values.length })), chunks_after: soul.parsed.chunks.length, problems: soul.parsed.problems.length };
console.log(`intake fields: ${soul.fields.map((f) => f.name).join(", ")}; chunks now ${soul.parsed.chunks.length}; problems ${soul.parsed.problems.length}`);
save();

// pick the field names Opus chose for "which app" and "which renderer"
const findField = (re: RegExp) => soul.fields.find((f) => re.test(f.name)) ?? null;
const appField = findField(/app|software|tool|dcc/) ?? soul.fields[0]!;
const rendField = findField(/render/) ?? soul.fields.find((f) => f !== appField) ?? soul.fields[1] ?? appField;
const valueOf = (f: typeof appField, re: RegExp, fallback: string) => f.values.find((v) => re.test(v)) ?? fallback;
const BLENDER = { [appField.name]: valueOf(appField, /blender/i, "Blender"), [rendField.name]: valueOf(rendField, /cycles/i, "Cycles") };
const MAXC = { [appField.name]: valueOf(appField, /max/i, "3ds Max"), [rendField.name]: valueOf(rendField, /corona/i, "Corona") };

// ---------- 3. six questions (and a simulated elicitation) ----------
interface Case {
  n: number;
  label: string;
  question: string;
  context?: Record<string, string>;
  elicit?: boolean;
}
const CASES: Case[] = [
  { n: 1, label: "Velvet, no context", question: "My velvet sofa looks like plastic in the render. How do I set up the material?" },
  { n: 2, label: "Velvet, Blender + Cycles", question: "My velvet sofa looks like plastic in the render. How do I set up the material?", context: BLENDER },
  { n: 3, label: "Velvet, 3ds Max + Corona", question: "My velvet sofa looks like plastic in the render. How do I set up the material?", context: MAXC },
  { n: 4, label: "Setup does not matter (camera height)", question: "What camera height should I use for interior shots?" },
  { n: 5, label: "AI image question", question: "Can I run my finished render through Nano Banana 2 in image-to-image mode to make it look more photoreal, and what should I check before the client sees it?" },
  { n: 6, label: "Off topic", question: "How do I bake sourdough bread?" },
  { n: 7, label: "Velvet, no context, client supports elicitation (simulated form answer)", question: "My velvet sofa looks like plastic in the render. How do I set up the material?", elicit: true },
  { n: 8, label: "Velvet, Blender only (renderer missing)", question: "My velvet sofa looks like plastic in the render. How do I set up the material?", context: { [appField.name]: BLENDER[appField.name]! } }
];

interface Row {
  n: number;
  label: string;
  reply: AskReply;
  elicit_request?: unknown;
}
const rows: Row[] = [];
for (const c of CASES.filter((x) => !AUTHOR || [1, 2, 3, 7, 8].includes(x.n))) {
  if (spent >= BUDGET_NANO * 0.9) {
    console.log("budget guard; stopping");
    break;
  }
  let elicitRequestSeen: unknown;
  const elicit = c.elicit
    ? async (req: any) => {
        elicitRequestSeen = req;
        return { action: "accept" as const, content: BLENDER };
      }
    : undefined;
  try {
    const reply = await ask(soul, { question: c.question, context: c.context }, { client, pickModel: GATE, answerModel: ANSWER, nonce: NONCE, elicit });
    for (const l of reply.calls) spent += l.cost_nano;
    rows.push({ n: c.n, label: c.label, reply, elicit_request: elicitRequestSeen });
    const asked = reply.status === "needs_context" ? reply.questions.map((q) => q.field).join(",") : "";
    console.log(`case ${c.n} [${c.label}] -> ${reply.status}${asked ? " asks " + asked : ""}${reply.status === "answered" ? ` chunks=${reply.chunks.join(",")} charged=${reply.charged} missing=${reply.missing.join(",")}` : ""} calls=${reply.calls.map((l) => l.purpose + ":" + l.model.replace("claude-", "")).join("+")} spend=${usd(spent)}`);
  } catch (e) {
    console.log(`case ${c.n} FAILED ${JSON.stringify(errInfo(e))}`);
  }
  await sleep(2000);
}

// ---------- results for the repo: numbers and statuses only ----------
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]+/g) ?? []);
const jaccard = (a: string, b: string) => {
  const A = words(a);
  const B = words(b);
  let i = 0;
  for (const w of A) if (B.has(w)) i++;
  return Math.round((i / (A.size + B.size - i)) * 1000) / 1000;
};
const ans = (n: number) => {
  const r = rows.find((x) => x.n === n)?.reply;
  return r && r.status === "answered" ? r.answer.answer : "";
};
const mentions = (text: string) => ({ cycles: /cycles/i.test(text), blender: /blender/i.test(text), corona: /corona/i.test(text), vray: /v-?ray/i.test(text), max: /3ds max/i.test(text) });
out.cases = rows.map((r) => ({
  n: r.n,
  label: r.label,
  status: r.reply.status,
  charged: "charged" in r.reply ? r.reply.charged : false,
  asks: r.reply.status === "needs_context" ? r.reply.questions.map((q) => q.field) : [],
  chunks: r.reply.status === "answered" ? r.reply.chunks : [],
  given: r.reply.status === "answered" ? Object.keys(r.reply.given) : [],
  missing: r.reply.status === "answered" ? r.reply.missing : [],
  elicited: r.reply.status === "answered" ? r.reply.elicited : false,
  verbatim_ok: r.reply.status === "answered" ? r.reply.verbatim_ok : null,
  coverage: r.reply.status === "answered" ? r.reply.answer.coverage : null,
  answer_words: r.reply.status === "answered" ? r.reply.answer.answer.trim().split(/\s+/).length : null,
  calls: r.reply.calls.map((l) => ({ purpose: l.purpose, model: l.model, cost_nano: l.cost_nano, ms: l.ms, cache: l.cache, input_tokens: l.input_tokens, output_tokens: l.output_tokens })),
  cost_nano: r.reply.calls.reduce((s, l) => s + l.cost_nano, 0)
}));
out.setup_effect = {
  blender_vs_max_jaccard: jaccard(ans(2), ans(3)),
  blender_vs_nocontext_jaccard: ans(1) ? jaccard(ans(2), ans(1)) : null,
  blender_answer_mentions: mentions(ans(2)),
  max_answer_mentions: mentions(ans(3)),
  elicited_vs_given_jaccard: ans(7) && ans(2) ? jaccard(ans(7), ans(2)) : null
};
save();

// ---------- the founder's document (private) ----------
const L: string[] = [];
const push = (s = "") => L.push(s);
push("# S4. Intake on the arch-viz soul");
push();
push(`Date: 2026-11-13. Run ${LABEL}${AUTHOR ? " (author-written intake and Depends on lines, no Opus check)" : ""}. Private: this file quotes answers drawn from the founder's soul. The soul file was not edited; the intake chunk below was added in memory for this test only.`);
push();
push("## The intake Opus suggests (for the author to approve)");
push();
push("```text");
push(intakeText);
push("```");
push();
push(`Cost of the Opus check that produced it: ${out.opus_check?.cost_usd ? "US$" + out.opus_check.cost_usd : "n/a"}, ${out.opus_check?.total_ms ? (out.opus_check.total_ms / 1000).toFixed(0) + " s" : ""}. Findings: ${out.opus_check?.findings && out.opus_check.findings.length ? out.opus_check.findings.map((f: any) => `${f.class} @${f.line}`).join("; ") : "none"}.`);
push();
push("Which chunks depend on which field (from the same check; the author approves each line, and it is stored beside the soul, not in the text):");
push();
push("```text");
push(overlayLines.join("\n") || "none");
push("```");
push();
push("## What the buyer's agent is told");
push();
push("`ask_soul` tool description (fixed text):");
push();
push("```text");
push(ASK_SOUL_DESCRIPTION);
push("```");
push();
push("`search_souls` and the soul card carry the intake fields:");
push();
push("```json");
push(JSON.stringify(intakeForCard(soul.fields), null, 2));
push("```");
push();
push("`ask_soul` `context` argument schema, built from those fields:");
push();
push("```json");
push(JSON.stringify(contextInputSchema(soul.fields), null, 2));
push("```");
push();
push("## The six questions");
push();
for (const r of rows) {
  const c = CASES.find((x) => x.n === r.n)!;
  push(`### ${r.n}. ${r.label}`);
  push();
  push(`> ${c.question}`);
  push();
  push(`Context sent: ${c.context ? "`" + JSON.stringify(c.context) + "`" : c.elicit ? "none (the server elicits the missing fields from the client)" : "none"}`);
  push();
  const rep = r.reply;
  push(`Status: **${rep.status}**${"charged" in rep ? `. Charged: ${rep.charged ? "yes" : "no"}` : ""}. Calls: ${rep.calls.map((l) => `${l.purpose} (${l.model.replace("claude-", "")}, ${usd(l.cost_nano)}, ${(l.ms / 1000).toFixed(1)} s)`).join("; ") || "none"}.`);
  push();
  if (rep.status === "needs_context") {
    push("The agent is told to ask its person:");
    push();
    for (const q of rep.questions) push(`- ${q.question}${q.values.length ? " (" + q.values.join(", ") + ")" : ""}`);
    push();
    push("Full reply:");
    push();
    push("```json");
    push(JSON.stringify({ status: rep.status, charged: rep.charged, questions: rep.questions, message: rep.message }, null, 2));
    push("```");
    push();
  } else if (rep.status === "not_covered") {
    push(`> ${rep.text}`);
    push();
  } else if (rep.status === "answered") {
    if (r.elicit_request) {
      push("The server sent this elicitation to the client, which showed it to the person:");
      push();
      push("```json");
      push(JSON.stringify(r.elicit_request, null, 2));
      push("```");
      push();
    }
    push(`Chunks loaded: ${rep.chunks.map((i) => "`" + i + "`").join(", ")}. Setup used: ${Object.keys(rep.given).length ? JSON.stringify(rep.given) : "none given"}. Fields still missing: ${rep.missing.length ? rep.missing.join(", ") : "none"}.`);
    push();
    for (const para of rep.answer.answer.trim().split("\n")) push(`> ${para}`.trimEnd());
    push();
    push(`Drawn from: ${rep.answer.sections_used.map((i) => "`" + i + "`").join(", ") || "nothing"}. Coverage: ${rep.answer.coverage}. Refusal: ${rep.answer.refusal}. Verbatim guard: ${rep.verbatim_ok ? "passed" : "failed"}.`);
    if (rep.answer.not_in_soul.trim()) {
      push();
      push(`Not in the loaded chunks: ${rep.answer.not_in_soul.trim()}`);
    }
    push();
  } else {
    push(`Reply: ${JSON.stringify({ status: rep.status, reason: (rep as any).reason })}`);
    push();
  }
}
push("## Does the answer change with the setup?");
push();
const se = out.setup_effect;
push(`Word overlap (Jaccard, 1 = identical) between the Blender + Cycles answer and the 3ds Max + Corona answer: ${se.blender_vs_max_jaccard}. Between the Blender answer and the one given through elicitation: ${se.elicited_vs_given_jaccard ?? "n/a"}.`);
push();
push(`The Blender + Cycles answer names: ${Object.entries(se.blender_answer_mentions).filter(([, v]) => v).map(([k]) => k).join(", ") || "nothing specific"}. The 3ds Max + Corona answer names: ${Object.entries(se.max_answer_mentions).filter(([, v]) => v).map(([k]) => k).join(", ") || "nothing specific"}.`);
push();
push(`Spend for this run: ${usd(spent)}.`);
push();
writeFileSync(join(PRIVATE, `S4-run-${LABEL}.md`), L.join("\n") + "\n");
console.log(`done spent=${usd(spent)}`);
