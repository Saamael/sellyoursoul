// Spike S3 (founder's format): the arch-viz soul, parsed in code, searched by words, picked by a model, answered by 3 models.
// Run: node spikes/anthropic/chunked.ts
//  A. parse + upload tests (no API)      B. Opus checks the well-formed soul      C. 15 acceptance questions:
//  word search alone, model pick alone, merged      D. blind answers from Haiku, Sonnet and Opus on 8 of them + a not-covered one.
// Stops before US$2.60 of spend in this run (the earlier Opus-map run cost US$0.89; cap US$4.00 in all) and after 80 calls.
// The soul is read in code and never copied into the repo. Raw answers go to .private/chunked/ (git-ignored).
// Never prints the key or any header.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomInt } from "node:crypto";
import { createAnthropicClient } from "../../src/anthropic/client.ts";
import { AnthropicError } from "../../src/anthropic/errors.ts";
import { parseAnswer } from "../../src/anthropic/schema.ts";
import type { Answer } from "../../src/anthropic/schema.ts";
import { costOf, nanoToUsd, RATE_CARDS } from "../../src/anthropic/cost.ts";
import { parseSoul, hashChunks, generateIndex } from "../../src/anthropic/soul-format.ts";
import type { ParsedChunk, Problem } from "../../src/anthropic/soul-format.ts";
import { buildSearchDocs, search, mergePicks, isNotCovered } from "../../src/anthropic/search.ts";
import { buildPickRequest, buildIndexFromParsed, parsePick, resolvePickParsed } from "../../src/anthropic/pick.ts";
import { buildChunkAnswerRequest, validChunkIds, NOT_COVERED_SENTENCE } from "../../src/anthropic/answer-chunks.ts";
import { buildCheckRequest, parseCheck } from "../../src/anthropic/soul-check.ts";
import { checkVerbatim } from "../../src/anthropic/verbatim.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOUL_PATH = "C:\\Project\\archvyz-blender\\soul\\archvyz\\soul.md";
const PRIVATE = join(root, ".private", "chunked");
const BUDGET_NANO = 2_600_000_000;
const MAX_CALLS = 80;
const PAUSE_MS = 2500;
const NONCE = "5a17c0de0042";
const ANSWER_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"];
const PICKERS = ["claude-haiku-5-5", "claude-sonnet-5-5"];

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
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const client = createAnthropicClient({ apiKey: key, streamTimeoutMs: 900_000, timeoutMs: 120_000 });
const short = (m: string) => m.replace("claude-", "").replace("-5-5", " 5.5");

let calls = 0;
let spent = 0;
function guard() {
  if (calls >= MAX_CALLS) throw new Error("call cap reached");
  if (spent >= BUDGET_NANO) throw new Error("budget guard reached");
}
const errInfo = (e: unknown) => (e instanceof AnthropicError ? e.toLog() : { kind: "unknown" });
const out: Record<string, any> = { started: new Date().toISOString() };
function save() {
  out.calls = calls;
  out.spent_nano = spent;
  out.spent_usd = nanoToUsd(spent);
  writeFileSync(join(root, "spikes/anthropic/chunked-results.json"), JSON.stringify(out, null, 2));
}

// ================= A. parse and upload tests (no API) =================
const raw = readFileSync(SOUL_PATH, "utf8");
const t0 = performance.now();
const parsed = parseSoul(raw);
const parseMs = performance.now() - t0;
const chunks: ParsedChunk[] = parsed.chunks;
const byId = new Map(chunks.map((c) => [c.id, c]));
const hashes = await hashChunks(chunks);
const words = chunks.map((c) => c.words);
out.parse = {
  ok: parsed.ok,
  chunks: chunks.length,
  problems: parsed.problems,
  warnings: parsed.warnings,
  parse_ms: Math.round(parseMs * 10) / 10,
  lines: parsed.lineCount,
  bytes: Buffer.byteLength(raw),
  max_words: Math.max(...words),
  mean_words: Math.round(words.reduce((a, b) => a + b, 0) / words.length),
  max_est_tokens: Math.max(...chunks.map((c) => c.est_tokens)),
  has_index_chunk: byId.has("index"),
  generated_index_lines: generateIndex(chunks).split("\n").filter((l) => l.startsWith("- ")).length,
  distinct_hashes: new Set(Object.values(hashes)).size,
  about_est_tokens: byId.get("about")!.est_tokens,
  index_est_tokens: byId.get("index")!.est_tokens
};
console.log(`parse: ok=${parsed.ok} chunks=${chunks.length} problems=${parsed.problems.length} warnings=${parsed.warnings.length} ${parseMs.toFixed(1)}ms`);

function mutate(label: string, f: (t: string) => string, expect: string[]) {
  const r = parseSoul(f(raw));
  const got = [...new Set(r.problems.map((p) => p.code))];
  const pass = expect.every((e) => got.includes(e as never)) && (expect.length > 0 || r.ok);
  const sample: Problem[] = r.problems.slice(0, 3);
  console.log(`upload test "${label}": ${pass ? "PASS" : "FAIL"} chunks=${r.chunks.length} problems=${got.join(",") || "none"}`);
  return { label, pass, chunks: r.chunks.length, codes: got, sample };
}
const firstContent = chunks.find((c) => c.id.startsWith("look.light-interior"))!;
out.upload_tests = [
  mutate("the real soul as it is", (t) => t, []),
  // rename a link target: change one heading id that other chunks link to
  mutate("renamed link target", (t) => t.replace("## look.light-principles: ", "## look.light-principle: "), ["broken_link"]),
  // duplicate a heading
  mutate("duplicate heading", (t) => t.replace("## mistakes.light: ", "## look.light-interior: "), ["duplicate_id"]),
  // a "## " line inside a fenced code block: still 39 chunks, no problems
  mutate("'## ' line inside a code fence", (t) => t.replace(`## ${firstContent.id}: `, "```\n## fake.chunk: not a chunk\nLoad when: nothing\n```\n\n## " + `${firstContent.id}: `), []),
  mutate("a chunk without Load when", (t) => t.replace(/^Load when: .*$/m, (m, off: number, s: string) => (s.indexOf("## look.light-principles") < off ? "" : m)), []),
  mutate("no about chunk", (t) => t.replace("## about: ", "## abouts: "), ["no_about"]),
  mutate("loose text before the first chunk", (t) => "Loose text with no title.\n" + t.replace(/^# .*\n/, ""), ["loose_text"]),
  mutate("a chunk over 1,100 words", (t) => t + "\n" + "word ".repeat(1200), ["chunk_too_big"])
];
// the fence test must still give 39 chunks; the no-Load-when test must be found by the first missing id
{
  const f = parseSoul(raw.replace(`## ${firstContent.id}: `, "```\n## fake.chunk: not a chunk\nLoad when: nothing\n```\n\n## " + `${firstContent.id}: `));
  out.upload_tests[3].pass = f.chunks.length === 39 && f.problems.length === 0;
  const lw = parseSoul(raw.replace(/(## look\.light-principles: .*\n)Load when: .*\n/, "$1"));
  out.upload_tests[4] = { label: "a chunk without Load when", pass: lw.problems.some((p) => p.code === "missing_load_when" && p.id === "look.light-principles"), chunks: lw.chunks.length, codes: [...new Set(lw.problems.map((p) => p.code))], sample: lw.problems.slice(0, 2) };
  console.log(`fence test: chunks=${f.chunks.length} problems=${f.problems.length}; missing Load when: ${out.upload_tests[4].pass ? "PASS" : "FAIL"}`);
}
save();
if (!parsed.ok) {
  console.log("the real soul has problems; stopping before any API call");
  process.exit(1);
}

// ================= B. Opus checks the well-formed soul =================
{
  guard();
  calls++;
  const req = buildCheckRequest(raw, chunks, NONCE);
  try {
    const r = await client.stream(req);
    const cost = costOf(r.usage, RATE_CARDS["claude-opus-5-5"]!);
    spent += cost.total_nano;
    const ck = parseCheck(r.text, chunks.map((c) => c.id), parsed.lineCount);
    writeFileSync(join(PRIVATE, "check-raw.json"), r.text);
    out.opus_check = {
      input_tokens: cost.input_tokens,
      output_tokens: cost.output_tokens,
      cost_nano: cost.total_nano,
      cost_usd: nanoToUsd(cost.total_nano),
      first_token_ms: r.ttftMs === null ? null : Math.round(r.ttftMs),
      total_ms: Math.round(r.totalMs),
      stop_reason: r.stopReason,
      valid: ck.ok,
      reason: ck.ok ? null : ck.reason,
      findings: ck.ok ? ck.check.findings : null,
      quality: ck.ok ? ck.check.quality : null,
      suggestions: ck.ok ? ck.check.suggestions.map((s) => ({ id: s.id, kind: s.kind })) : null
    };
    if (ck.ok) writeFileSync(join(PRIVATE, "check.json"), JSON.stringify(ck.check, null, 2));
    console.log(JSON.stringify(out.opus_check));
  } catch (e) {
    out.opus_check = { error: errInfo(e) };
    console.log(`check FAILED ${JSON.stringify(errInfo(e))}`);
  }
  save();
  await sleep(PAUSE_MS);
}

// ================= C. 15 acceptance questions =================
interface Acc {
  q: string;
  /** any of these satisfies the test */
  want: string[];
  /** the strict expected chunk (first element of want) */
}
const ACCEPT: Acc[] = [
  { q: "my velvet sofa looks like plastic", want: ["look.materials-fabric-leather"] },
  { q: "what camera height for interior shots", want: ["look.camera-composition"] },
  { q: "Unreal or Blender for a two minute walkthrough animation", want: ["tool.unreal-when"] },
  { q: "how to model a herringbone floor", want: ["model.interior-elements"] },
  { q: "SketchUp model imports 100 times too big", want: ["tool.import-cleanup"] },
  { q: "V-Ray light include exclude in Blender", want: ["look.light-tricks"] },
  { q: "interior too dark, no sun patch through the window glass", want: ["look.light-interior"] },
  { q: "how high do I hang art above a sofa", want: ["look.styling-layout"] },
  { q: "chesterfield tufting with buttons", want: ["model.upholstery"] },
  { q: "Forest Pack equivalent in Blender", want: ["tool.max-to-blender"] },
  { q: "fingerprints and smudges on a mirror", want: ["look.materials-metal-glass", "look.materials-imperfections"] },
  { q: "Lumen flicker in an Unreal interior render", want: ["tool.unreal-lookdev-render"] },
  { q: "curtains with gathers and a tieback", want: ["model.soft-decor"] },
  { q: "railing end looks wrong where it meets the post", want: ["model.profiles-railings"] },
  { q: "colour scheme for a living room render", want: ["look.styling-dressing"] }
];
const SOURDOUGH = "how to bake sourdough bread";
const docs = buildSearchDocs(chunks);
const about = byId.get("about")!.body;
const indexText = buildIndexFromParsed(chunks);
out.index = { lines: indexText.split("\n").length, bytes: Buffer.byteLength(indexText), about_bytes: Buffer.byteLength(about) };

// word search alone
const hitsByQ = ACCEPT.map((a) => search(docs, a.q, 5));
const searchTop3 = hitsByQ.map((h, i) => h.slice(0, 3).some((x) => ACCEPT[i]!.want.includes(x.id)));
const searchTop1 = hitsByQ.map((h, i) => ACCEPT[i]!.want.includes(h[0]!.id));
const sd = search(docs, SOURDOUGH, 5);
const top1Scores = hitsByQ.map((h) => h[0]!.score);
const FLOOR = Math.floor(Math.min(...top1Scores) / 2);
out.search = {
  top3: searchTop3.filter(Boolean).length,
  top1: searchTop1.filter(Boolean).length,
  of: ACCEPT.length,
  chunks_searched: docs.length,
  per_question: ACCEPT.map((a, i) => ({ n: i + 1, top3: hitsByQ[i]!.slice(0, 3).map((h) => `${h.id}(${h.score})`), hit3: searchTop3[i], hit1: searchTop1[i] })),
  sourdough: sd.slice(0, 3).map((h) => `${h.id}(${h.score})`),
  floor: FLOOR,
  min_top1_score: Math.min(...top1Scores)
};
console.log(`search alone: top3 ${out.search.top3}/15, top1 ${out.search.top1}/15; sourdough top=${out.search.sourdough[0]}; floor=${FLOOR}`);

interface PickRow {
  model: string;
  n: number;
  ids: string[];
  also: string[];
  hit3: boolean;
  merged: string[];
  merged_hit3: boolean;
  merged_hit1: boolean;
  cost_nano: number;
  cache: string;
  total_ms: number;
  ok: boolean;
}
const picks: PickRow[] = [];
const allQs = [...ACCEPT.map((a, i) => ({ n: i + 1, q: a.q, want: a.want })), { n: 16, q: SOURDOUGH, want: [] as string[] }];
try {
  for (const model of PICKERS) {
    for (const item of allQs) {
      guard();
      calls++;
      try {
        const r = await client.message(buildPickRequest({ about, index: indexText, nonce: NONCE, question: item.q, model }));
        const cost = costOf(r.usage, RATE_CARDS[model]!);
        spent += cost.total_nano;
        const p = parsePick(r.text);
        const res = p.ok ? resolvePickParsed(p.pick, chunks) : { ids: [] as string[], dropped: { unknown: 0, over_limit: 0, not_linked: 0 } };
        const modelPicked = res.ids.slice(0, 3);
        const also = res.ids.slice(3);
        const hits = search(docs, item.q, 5);
        const merged = mergePicks(modelPicked, hits.slice(0, 5));
        picks.push({
          model,
          n: item.n,
          ids: modelPicked,
          also,
          hit3: item.want.length ? item.want.some((w) => modelPicked.includes(w)) : modelPicked.length === 0,
          merged: merged.ids,
          merged_hit3: item.want.length ? item.want.some((w) => merged.ids.includes(w)) : false,
          merged_hit1: item.want.length ? item.want.includes(merged.ids[0] ?? "") : false,
          cost_nano: cost.total_nano,
          cache: cost.cache_read_tokens > 0 ? "warm" : cost.cache_write_1h_tokens + cost.cache_write_5m_tokens > 0 ? "cold" : "no cache",
          total_ms: Math.round(r.totalMs),
          ok: p.ok
        });
        const row = picks.at(-1)!;
        console.log(`pick ${short(model)} q${item.n}: model=[${modelPicked.join(",")}] also=[${also.join(",")}] merged=[${merged.ids.join(",")}] ${row.cache} ${row.total_ms}ms`);
      } catch (e) {
        console.log(`pick ${short(model)} q${item.n} FAILED ${JSON.stringify(errInfo(e))}`);
      }
      await sleep(PAUSE_MS / 2);
    }
  }
} catch (e) {
  console.log(`STOPPED: ${e instanceof Error ? e.message : "unknown"}`);
}
out.picks = picks;
const summarise = (model: string) => {
  const rows = picks.filter((p) => p.model === model && p.n <= 15);
  return {
    model,
    model_alone_top3: rows.filter((p) => p.hit3).length,
    model_alone_first: rows.filter((p, i) => ACCEPT[p.n - 1]!.want.includes(p.ids[0] ?? "")).length,
    merged_top3: rows.filter((p) => p.merged_hit3).length,
    merged_first: rows.filter((p) => p.merged_hit1).length,
    of: rows.length,
    mean_ms: Math.round(rows.reduce((s, p) => s + p.total_ms, 0) / Math.max(1, rows.length)),
    cost_nano: picks.filter((p) => p.model === model).reduce((s, p) => s + p.cost_nano, 0),
    sourdough: picks.find((p) => p.model === model && p.n === 16)?.ids ?? null
  };
};
out.pick_summary = PICKERS.map(summarise);
save();

// ================= D. blind answers =================
const ANSWER_QS = [1, 2, 3, 7, 9, 10, 12, 15]; // 8 of the 15
interface AnsRow {
  model: string;
  n: number;
  ok: boolean;
  chunks: string[];
  forced?: boolean;
  prompt_tokens?: number;
  input?: number;
  cache_write?: number;
  cache_read?: number;
  output?: number;
  ttft_ms?: number | null;
  total_ms?: number;
  cost_nano?: number;
  stop?: string | null;
  json_valid?: boolean;
  answer?: Answer | null;
  used_valid?: string[];
  verbatim?: ReturnType<typeof checkVerbatim>;
}
const answers: AnsRow[] = [];
const rawAnswers: unknown[] = [];
const plan: Array<{ n: number; q: string; ids: string[]; forced: boolean }> = [];
for (const n of ANSWER_QS) {
  const p = picks.find((x) => x.model === "claude-haiku-5-5" && x.n === n);
  if (!p) continue;
  plan.push({ n, q: allQs[n - 1]!.q, ids: [...p.merged, ...p.also.filter((x) => !p.merged.includes(x))].slice(0, 5), forced: false });
}
{
  // the not-covered question: what the pipeline decides, then a forced answer on the search top 3 to check the sentence
  const p = picks.find((x) => x.model === "claude-haiku-5-5" && x.n === 16);
  const hits = search(docs, SOURDOUGH, 5);
  const decided = p ? isNotCovered(p.ids, hits, FLOOR) : false;
  out.sourdough = { model_ids: p?.ids ?? null, top_score: hits[0]?.score ?? 0, floor: FLOOR, pipeline_says_not_covered: decided };
  plan.push({ n: 16, q: SOURDOUGH, ids: hits.slice(0, 3).map((h) => h.id), forced: true });
}
try {
  for (const item of plan) {
    const loaded = item.ids.map((id) => ({ id, title: byId.get(id)!.title, text: byId.get(id)!.body }));
    for (const model of ANSWER_MODELS) {
      guard();
      calls++;
      const req = buildChunkAnswerRequest({ aboutText: about, chunks: loaded, soulName: "archvyz", nonce: NONCE, question: item.q, stream: true, model, effort: "medium" });
      try {
        const r = await client.stream(req);
        const cost = costOf(r.usage, RATE_CARDS[model]!);
        spent += cost.total_nano;
        const pa = parseAnswer(r.text);
        rawAnswers.push({ model, n: item.n, text: r.text });
        const row: AnsRow = {
          model,
          n: item.n,
          ok: true,
          chunks: item.ids,
          forced: item.forced,
          prompt_tokens: cost.input_tokens + cost.cache_read_tokens + cost.cache_write_1h_tokens + cost.cache_write_5m_tokens,
          input: cost.input_tokens,
          cache_write: cost.cache_write_1h_tokens + cost.cache_write_5m_tokens,
          cache_read: cost.cache_read_tokens,
          output: cost.output_tokens,
          ttft_ms: r.ttftMs === null ? null : Math.round(r.ttftMs),
          total_ms: Math.round(r.totalMs),
          cost_nano: cost.total_nano,
          stop: r.stopReason,
          json_valid: pa.ok,
          answer: pa.ok ? pa.answer : null,
          used_valid: pa.ok ? validChunkIds(pa.answer.sections_used, loaded) : [],
          verbatim: pa.ok ? checkVerbatim(pa.answer.answer, loaded.map((c) => c.text)) : undefined
        };
        answers.push(row);
        console.log(`ans ${short(model)} q${item.n} chunks=${item.ids.length} prompt=${row.prompt_tokens} w=${row.cache_write} r=${row.cache_read} out=${row.output} total=${row.total_ms} json=${row.json_valid} run=${row.verbatim?.longest_run} usd=${nanoToUsd(cost.total_nano)}`);
      } catch (e) {
        answers.push({ model, n: item.n, ok: false, chunks: item.ids });
        console.log(`ans ${short(model)} q${item.n} FAILED ${JSON.stringify(errInfo(e))}`);
      }
      await sleep(PAUSE_MS);
    }
  }
} catch (e) {
  console.log(`STOPPED: ${e instanceof Error ? e.message : "unknown"}`);
}
out.answers = answers.map((a) => ({ ...a, answer: a.answer ? { coverage: a.answer.coverage, refusal: a.answer.refusal, words: a.answer.answer.trim().split(/\s+/).length, exact_not_covered: a.answer.answer.trim() === NOT_COVERED_SENTENCE } : null }));
writeFileSync(join(PRIVATE, "answers-raw.json"), JSON.stringify(rawAnswers, null, 2));

// ---------- blind labels ----------
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
const LABELS = ["A", "B", "C"];
const labelMap: Record<number, Record<string, string>> = {};
for (const item of plan) labelMap[item.n] = Object.fromEntries(shuffle(ANSWER_MODELS).map((m, i) => [LABELS[i]!, m]));
out.label_map = labelMap;

// ---------- cost at about 5,000 input tokens ----------
const aboutTokens = byId.get("about")!.est_tokens;
const proj = ANSWER_MODELS.map((model) => {
  const mine = answers.filter((a) => a.model === model && a.ok && !a.forced);
  const avg = (f: (a: AnsRow) => number) => (mine.length ? Math.round(mine.reduce((s, a) => s + f(a), 0) / mine.length) : 0);
  const card = RATE_CARDS[model]!;
  const outTok = avg((a) => a.output ?? 0);
  const prompt = avg((a) => a.prompt_tokens ?? 0);
  const at5k = (cached: boolean, cold: boolean) =>
    costOf(
      cached
        ? cold
          ? { input_tokens: 5000 - aboutTokens, output_tokens: outTok, cache_creation_input_tokens: aboutTokens, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: aboutTokens } }
          : { input_tokens: 5000 - aboutTokens, output_tokens: outTok, cache_read_input_tokens: aboutTokens }
        : { input_tokens: 5000, output_tokens: outTok },
      card
    ).total_nano;
  return {
    model,
    measured_mean_prompt_tokens: prompt,
    measured_mean_output_tokens: outTok,
    measured_mean_cost_nano: avg((a) => a.cost_nano ?? 0),
    at5k_plain: at5k(false, false),
    at5k_about_cold: at5k(true, true),
    at5k_about_warm: at5k(true, false)
  };
});
out.cost_at_5k = proj;
save();

// ---------- the founder's document ----------
const L: string[] = [];
const push = (s = "") => L.push(s);
const usd = (n: number) => `US$${nanoToUsd(n)}`;
push("# S3. Chunked souls on the arch-viz soul");
push();
push("Date: 2026-11-13. For the founder. Part 1 is the blind read: three models answer from the same chunks. Part 2 is the numbers: upload tests, the 15 search questions, and cost. The soul is not copied into this repo; the answers are the models' own wording.");
push();
push("## Part 1. Blind answers");
push();
push("Each question was answered by Haiku 5.5, Sonnet 5.5 and Opus 5.5 with the same chunks, the same prompt and the same schema (effort `medium`). The three answers are labelled A, B and C in a different random order for every question. A buyer sees the answer text only; the chunk ids below are for you.");
push();
for (const item of plan) {
  push(`### Question ${item.n === 16 ? "9 (not covered)" : ANSWER_QS.indexOf(item.n) + 1}`);
  push();
  push(`> ${item.q}`);
  push();
  push(`Chunks loaded: ${item.ids.map((i) => `\`${i}\``).join(", ")}${item.forced ? " (forced for this test: the pipeline would not call a model at all, see part 2)" : ""}`);
  push();
  for (const label of LABELS) {
    const model = labelMap[item.n]![label]!;
    const r = answers.find((x) => x.model === model && x.n === item.n);
    push(`#### Answer ${label}`);
    push();
    if (!r || !r.ok || !r.answer) {
      push("_No answer: the call failed or the reply was not valid JSON._");
      push();
      continue;
    }
    for (const para of r.answer.answer.trim().split("\n")) push(`> ${para}`.trimEnd());
    push();
    push(`Drawn from: ${r.used_valid && r.used_valid.length ? r.used_valid.map((i) => `\`${i}\``).join(", ") : "nothing"}`);
    push();
    push(`Coverage: ${r.answer.coverage}. Refusal: ${r.answer.refusal}.`);
    if (r.answer.not_in_soul.trim()) {
      push();
      push(`Not in the loaded chunks: ${r.answer.not_in_soul.trim()}`);
    }
    push();
  }
}

push("## Which is which");
push();
push("| Question | A | B | C |");
push("|---|---|---|---|");
for (const item of plan) push(`| ${item.n === 16 ? "9 (not covered)" : ANSWER_QS.indexOf(item.n) + 1} (acceptance ${item.n === 16 ? "extra" : "#" + item.n}) | ${LABELS.map((l) => short(labelMap[item.n]![l]!)).join(" | ")} |`);
push();

for (const model of ANSWER_MODELS) {
  push(`### ${short(model)}`);
  push();
  push("| Question | Chunks | Prompt tokens | Output tokens | Cost | First token | Total time | Valid JSON | Coverage | Longest copied run (words) | Copied share |");
  push("|---|---|---|---|---|---|---|---|---|---|---|");
  let sum = 0;
  for (const item of plan) {
    const r = answers.find((x) => x.model === model && x.n === item.n);
    if (!r || !r.ok) {
      push(`| ${item.n} | ${item.ids.length} | failed | | | | | | | | |`);
      continue;
    }
    sum += r.cost_nano ?? 0;
    push(`| ${item.n === 16 ? "9 (not covered)" : ANSWER_QS.indexOf(item.n) + 1} | ${r.chunks.length} | ${r.prompt_tokens} | ${r.output} | ${usd(r.cost_nano ?? 0)} | ${((r.ttft_ms ?? 0) / 1000).toFixed(1)} s | ${((r.total_ms ?? 0) / 1000).toFixed(1)} s | ${r.json_valid ? "yes" : "no"} | ${r.answer?.coverage ?? "n/a"} | ${r.verbatim?.longest_run ?? "n/a"} | ${r.verbatim ? Math.round(r.verbatim.copied_share * 100) + "%" : "n/a"} |`);
  }
  push();
  push(`Total ${usd(sum)} for ${answers.filter((x) => x.model === model && x.ok).length} answers.`);
  push();
}

push("### Cost per answer at about 5,000 input tokens");
push();
push("From the rate cards, with each model's own mean output from the answers above (not-covered test left out). The first row is every input token as plain input. The other two assume the about section (about " + aboutTokens + " tokens) is cached for 1 hour and the rest is plain input.");
push();
push("| Model | Mean prompt measured | Mean output | Measured mean cost | 5,000 plain | 5,000, about cold | 5,000, about warm | Share of 5¢ (warm) |");
push("|---|---|---|---|---|---|---|---|");
for (const p of proj) push(`| ${short(p.model)} | ${p.measured_mean_prompt_tokens} | ${p.measured_mean_output_tokens} | ${usd(p.measured_mean_cost_nano)} | ${usd(p.at5k_plain)} | ${usd(p.at5k_about_cold)} | ${usd(p.at5k_about_warm)} | ${Math.round((p.at5k_about_warm * 100) / 50_000_000)}% |`);
push();

push("## Part 2. The numbers");
push();
push("### Upload tests (parsed in code, no model)");
push();
push(`The arch-viz soul: ${out.parse.chunks} chunks, ${out.parse.problems.length} problems, ${out.parse.warnings.length} warnings, parsed in ${out.parse.parse_ms} ms (${out.parse.lines} lines, ${out.parse.bytes} bytes). Longest chunk ${out.parse.max_words} words (mean ${out.parse.mean_words}); estimated largest chunk ${out.parse.max_est_tokens} tokens. It has its own index chunk (${out.parse.has_index_chunk}).`);
push();
push("| Test | Result | Chunks | Problem codes |");
push("|---|---|---|---|");
for (const t of out.upload_tests) push(`| ${t.label} | ${t.pass ? "pass" : "FAIL"} | ${t.chunks} | ${t.codes.length ? t.codes.join(", ") : "none"} |`);
push();
push("### Opus 5.5 checks the well-formed soul");
push();
const oc = out.opus_check;
if (oc && !oc.error) {
  push(`Input ${oc.input_tokens} tokens, output ${oc.output_tokens}. Cost ${usd(oc.cost_nano)}. First token ${(oc.first_token_ms / 1000).toFixed(1)} s, total ${(oc.total_ms / 1000).toFixed(1)} s. Valid: ${oc.valid}. Findings (class, line): ${oc.findings && oc.findings.length ? oc.findings.map((f: any) => `${f.class} @${f.line}`).join("; ") : "none"}. Quality ${oc.quality?.overall}/10 (${oc.quality?.thin_reason}). Suggestions: ${oc.suggestions ? oc.suggestions.length : "n/a"}${oc.suggestions && oc.suggestions.length ? " (" + oc.suggestions.map((s: any) => `${s.kind} on ${s.id}`).join("; ") + ")" : ""}.`);
} else {
  push("The check did not complete.");
}
push();
push("### The 15 search questions");
push();
push(`The expected chunk must be in the top 3. Word search alone (TypeScript port of the prototype's scorer, ${out.search.chunks_searched} chunks, about and index not searched): top 3 ${out.search.top3}/15, first place ${out.search.top1}/15.`);
push();
push("| Picker | Model alone, top 3 | Model alone, first | Merged, top 3 | Merged, first | Mean pick time | Cost of 16 picks |");
push("|---|---|---|---|---|---|---|");
push(`| Word search only | ${out.search.top3}/15 | ${out.search.top1}/15 | n/a | n/a | under 1 ms | US$0 |`);
for (const s of out.pick_summary) push(`| ${short(s.model)} | ${s.model_alone_top3}/${s.of} | ${s.model_alone_first}/${s.of} | ${s.merged_top3}/${s.of} | ${s.merged_first}/${s.of} | ${(s.mean_ms / 1000).toFixed(1)} s | ${usd(s.cost_nano)} |`);
push();
push("Model alone means the ids the model named from the index, 0 to 3. Merged means those ids plus the word-search top 5, cut to 3 (chunks both found first). \"First\" means the expected chunk is the first one listed.");
push();
push("| # | Question | Word search top 3 | Haiku named | Sonnet named | Merged (Haiku) |");
push("|---|---|---|---|---|---|");
ACCEPT.forEach((a, i) => {
  const ph = picks.find((p) => p.model === "claude-haiku-5-5" && p.n === i + 1);
  const ps = picks.find((p) => p.model === "claude-sonnet-5-5" && p.n === i + 1);
  const f = (ids?: string[]) => (ids && ids.length ? ids.join(", ") : "none");
  push(`| ${i + 1} | ${a.q} | ${out.search.per_question[i].top3.map((x: string) => x.replace(/\(.*\)/, "")).join(", ")} ${searchTop3[i] ? "" : "(miss)"} | ${f(ph?.ids)}${ph && ph.hit3 ? "" : " (miss)"} | ${f(ps?.ids)}${ps && ps.hit3 ? "" : " (miss)"} | ${f(ph?.merged)}${ph && ph.merged_hit3 ? "" : " (miss)"} |`);
});
push();
push(`Not-covered question ("${SOURDOUGH}"): word search top score ${out.sourdough.top_score} (the lowest top score among the 15 real questions is ${out.search.min_top1_score}, so the floor is ${FLOOR}). Haiku named ${out.sourdough.model_ids && out.sourdough.model_ids.length ? out.sourdough.model_ids.join(", ") : "no chunk"}. The pipeline decides not covered: ${out.sourdough.pipeline_says_not_covered}. For the test, the three models were also given the search top 3 and asked; see question 9.`);
push();
push(`Spend for this run: ${usd(spent)} over ${calls} calls.`);
push();
writeFileSync(join(root, "docs/backend/spikes/S3-chunked-archvyz.md"), L.join("\n") + "\n");
console.log(`calls=${calls} spent_usd=${nanoToUsd(spent)}`);
