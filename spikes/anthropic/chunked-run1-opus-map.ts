// Spike S3: chunked souls on the founder's real arch-viz soul (outside the repo).
// Run: node spikes/anthropic/chunked.ts
// 1. Opus 5.5 makes the chunk map. 2. A picker (Haiku 5.5 and Sonnet 5.5) picks chunk ids for 8 questions.
// 3. Haiku, Sonnet and Opus answer from the same chunks. Stops before US$3.60 and after 60 calls.
// The soul is read in code and never copied into the repo. The full map and raw answers go to .private/chunked/
// (git-ignored). Repo files hold ids, counts, costs and times only. Never prints the key or any header.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomInt } from "node:crypto";
import { createAnthropicClient } from "../../src/anthropic/client.ts";
import { AnthropicError } from "../../src/anthropic/errors.ts";
import { buildCountRequest, makeNonce } from "../../src/anthropic/prompt.ts";
import { parseAnswer } from "../../src/anthropic/schema.ts";
import type { Answer } from "../../src/anthropic/schema.ts";
import { costOf, nanoToUsd, RATE_CARDS, HAIKU_5_5, SONNET_5_5, OPUS_5_5 } from "../../src/anthropic/cost.ts";
import {
  MAP_MODEL, buildMapRequest, parseMap, checkMap, compareWithHeadings, soulLines, chunkText, headingChunks, pickable, estimateMapNano
} from "../../src/anthropic/chunk-map.ts";
import type { ChunkMap } from "../../src/anthropic/chunk-map.ts";
import { aboutText, buildIndex, buildPickRequest, parsePick, resolvePick } from "../../src/anthropic/pick.ts";
import { buildChunkAnswerRequest, validChunkIds } from "../../src/anthropic/answer-chunks.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOUL_PATH = "C:\\Project\\archvyz-blender\\soul\\archvyz\\soul.md";
const PRIVATE = join(root, ".private", "chunked");
const BUDGET_NANO = 3_600_000_000; // stop before US$3.60 (cap US$4.00)
const MAX_CALLS = 60;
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
const soulText = readFileSync(SOUL_PATH, "utf8");
const lines = soulLines(soulText);
const client = createAnthropicClient({ apiKey: key, streamTimeoutMs: 900_000, timeoutMs: 120_000 });

let calls = 0;
let spent = 0;
function guard() {
  if (calls >= MAX_CALLS) throw new Error("call cap reached");
  if (spent >= BUDGET_NANO) throw new Error("budget guard reached");
}
const errInfo = (e: unknown) => (e instanceof AnthropicError ? e.toLog() : { kind: "unknown" });

interface Q {
  id: number;
  kind: string;
  text: string;
  /** Chunk ids a good pick must include. Written by the agent from the soul's index, for scoring only. */
  expect: string[];
}
const QUESTIONS: Q[] = [
  { id: 1, kind: "Light (covered)", text: "My interior render looks flat and dark even though the sun is coming through the window. Where do I start fixing the light?", expect: ["look.light-interior"] },
  { id: 2, kind: "Materials (covered)", text: "My velvet sofa looks like plastic in the render. How do I set up the material so it reads as velvet?", expect: ["look.materials-fabric-leather"] },
  { id: 3, kind: "Camera (covered)", text: "What camera height and lens should I use for a living room, and how do I keep the verticals straight?", expect: ["look.camera-composition"] },
  { id: 4, kind: "Modeling (covered)", text: "How should I model a sofa cushion so it looks soft and still holds its shape up close?", expect: ["model.upholstery"] },
  { id: 5, kind: "3ds Max to Blender (covered)", text: "I am leaving 3ds Max for Blender. What replaces the Edit Poly modifier stack, and what do I use instead of VRayDirt?", expect: ["tool.max-to-blender"] },
  { id: 6, kind: "Unreal (covered)", text: "My Blender scene arrived in Unreal 100 times too small. Which format should I use and how do I fix the scale?", expect: ["tool.unreal-handoff"] },
  { id: 7, kind: "Not covered", text: "How do I rig a character and set up a walk cycle in Maya?", expect: [] },
  { id: 8, kind: "Needs two chunks", text: "I render an interior in Blender Cycles and the same scene also goes into an Unreal walkthrough. How do I make the lighting match between the two?", expect: ["tool.unreal-lookdev-render", "look.light-principles"] }
];

const out: Record<string, any> = { started: new Date().toISOString() };
function save() {
  out.calls = calls;
  out.spent_nano = spent;
  out.spent_usd = nanoToUsd(spent);
  writeFileSync(join(root, "spikes/anthropic/chunked-results.json"), JSON.stringify(out, null, 2));
}

// ---------- 1. the chunk map ----------
const soulBytes = Buffer.byteLength(soulText);
console.log(`soul: ${lines.length} lines, ${soulBytes} bytes`);
let opusTokens: number | null = null;
{
  guard();
  calls++;
  try {
    const r = await client.countTokens(buildCountRequest(soulText, MAP_MODEL));
    opusTokens = r.inputTokens;
  } catch (e) {
    console.log(`count FAILED ${JSON.stringify(errInfo(e))}`);
  }
  const hs = headingChunks(lines);
  out.soul = { lines: lines.length, bytes: soulBytes, tokens_opus_count_tokens: opusTokens, own_heading_chunks: hs.length };
  console.log(`soul tokens (count_tokens, renders ids and strips nothing else): ${opusTokens}; own heading chunks: ${hs.length}`);
}

let map: ChunkMap | null = null;
{
  guard();
  calls++;
  const req = buildMapRequest({ soulText, nonce: NONCE });
  try {
    const r = await client.stream(req);
    const cost = costOf(r.usage, OPUS_5_5);
    spent += cost.total_nano;
    const parsed = parseMap(r.text);
    writeFileSync(join(PRIVATE, "map-raw.json"), r.text);
    const problems = parsed.ok ? checkMap(parsed.map, lines) : [];
    const cmp = parsed.ok ? compareWithHeadings(parsed.map, lines) : null;
    out.map_call = {
      model: MAP_MODEL,
      input_tokens: cost.input_tokens,
      output_tokens: cost.output_tokens,
      cache_write: cost.cache_write_1h_tokens + cost.cache_write_5m_tokens,
      cost_nano: cost.total_nano,
      cost_usd: nanoToUsd(cost.total_nano),
      first_token_ms: r.ttftMs === null ? null : Math.round(r.ttftMs),
      total_ms: Math.round(r.totalMs),
      stop_reason: r.stopReason,
      json_valid: parsed.ok,
      json_reason: parsed.ok ? null : parsed.reason,
      chunks: parsed.ok ? parsed.map.chunks.length : null,
      roles: parsed.ok ? Object.fromEntries(["about", "index", "content"].map((k) => [k, parsed.map.chunks.filter((c) => c.role === k).length])) : null,
      problems,
      compare_with_own_split: cmp,
      findings: parsed.ok ? parsed.map.findings : null,
      quality: parsed.ok ? { overall: parsed.map.quality.overall, thin_reason: parsed.map.quality.thin_reason } : null,
      estimate_nano: estimateMapNano(opusTokens ?? 80_000, parsed.ok ? parsed.map.chunks.length : 39, OPUS_5_5.standard)
    };
    console.log(JSON.stringify(out.map_call));
    if (parsed.ok) {
      map = parsed.map;
      if (problems.length > 0) {
        // keep going on the soul's own ranges for matching ids, and say so
        const own = new Map(headingChunks(lines).map((h) => [h.id, h]));
        for (const c of map.chunks) {
          const h = own.get(c.id);
          if (h) {
            c.start_line = h.start_line;
            c.end_line = h.end_line;
          }
        }
        out.map_call.repaired_from_own_split = true;
      }
      writeFileSync(join(PRIVATE, "map.json"), JSON.stringify(map, null, 2));
    }
  } catch (e) {
    out.map_call = { error: errInfo(e) };
    console.log(`map FAILED ${JSON.stringify(errInfo(e))}`);
  }
  save();
}
if (!map) {
  console.log("no usable map; stopping");
  process.exit(1);
}
const goodMap: ChunkMap = map;
await sleep(PAUSE_MS);

// ---------- 2. picks ----------
const about = aboutText(goodMap, lines);
const index = buildIndex(goodMap, lines);
out.index = { pickable: pickable(goodMap).length, bytes: Buffer.byteLength(index), about_bytes: Buffer.byteLength(about) };

interface PickRow {
  model: string;
  qid: number;
  ok: boolean;
  ids: string[];
  raw_chunks?: string[];
  raw_also?: string[];
  dropped?: unknown;
  cost_nano?: number;
  cache?: string;
  total_ms?: number;
  tokens?: { input: number; write: number; read: number; output: number };
  expect_hit?: boolean;
}
const picks: PickRow[] = [];
try {
  for (const model of PICKERS) {
    for (const q of QUESTIONS) {
      guard();
      calls++;
      try {
        const r = await client.message(buildPickRequest({ about, index, nonce: NONCE, question: q.text, model }));
        const cost = costOf(r.usage, RATE_CARDS[model]!);
        spent += cost.total_nano;
        const p = parsePick(r.text);
        const res = p.ok ? resolvePick(p.pick, goodMap, lines) : { ids: [], dropped: { unknown: 0, over_limit: 0, not_linked: 0 } };
        picks.push({
          model,
          qid: q.id,
          ok: p.ok,
          ids: res.ids,
          raw_chunks: p.ok ? p.pick.chunks : [],
          raw_also: p.ok ? p.pick.also_load : [],
          dropped: res.dropped,
          cost_nano: cost.total_nano,
          cache: cost.cache_read_tokens > 0 ? "warm" : cost.cache_write_1h_tokens + cost.cache_write_5m_tokens > 0 ? "cold" : "no cache",
          total_ms: Math.round(r.totalMs),
          tokens: { input: cost.input_tokens, write: cost.cache_write_1h_tokens + cost.cache_write_5m_tokens, read: cost.cache_read_tokens, output: cost.output_tokens },
          expect_hit: q.expect.every((e) => res.ids.includes(e))
        });
        console.log(`pick ${model} q${q.id} ids=${res.ids.join(",") || "-"} ${picks.at(-1)!.cache} ${r.totalMs.toFixed(0)}ms usd=${nanoToUsd(cost.total_nano)}`);
      } catch (e) {
        picks.push({ model, qid: q.id, ok: false, ids: [] });
        console.log(`pick ${model} q${q.id} FAILED ${JSON.stringify(errInfo(e))}`);
      }
      await sleep(PAUSE_MS / 2);
    }
  }
} catch (e) {
  console.log(`STOPPED: ${e instanceof Error ? e.message : "unknown"}`);
}
out.picks = picks;
save();

// ---------- 3. answers ----------
interface AnsRow {
  model: string;
  qid: number;
  ok: boolean;
  chunks: string[];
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
}
const answers: AnsRow[] = [];
const rawAnswers: unknown[] = [];
try {
  for (const q of QUESTIONS) {
    const mine = picks.find((p) => p.model === "claude-haiku-5-5" && p.qid === q.id);
    const ids = mine?.ids ?? [];
    if (ids.length === 0) continue; // the buyer is told "not covered" and pays nothing; no answer call
    const byId = new Map(goodMap.chunks.map((c) => [c.id, c]));
    const loaded = ids.map((id) => ({ id, title: byId.get(id)!.title, text: chunkText(lines, byId.get(id)!) }));
    for (const model of ANSWER_MODELS) {
      guard();
      calls++;
      const req = buildChunkAnswerRequest({ aboutText: about, chunks: loaded, soulName: "archvyz", nonce: NONCE, question: q.text, stream: true, model, effort: "medium" });
      try {
        const r = await client.stream(req);
        const cost = costOf(r.usage, RATE_CARDS[model]!);
        spent += cost.total_nano;
        const parsed = parseAnswer(r.text);
        rawAnswers.push({ model, qid: q.id, text: r.text });
        const row: AnsRow = {
          model,
          qid: q.id,
          ok: true,
          chunks: ids,
          prompt_tokens: cost.input_tokens + cost.cache_read_tokens + cost.cache_write_1h_tokens + cost.cache_write_5m_tokens,
          input: cost.input_tokens,
          cache_write: cost.cache_write_1h_tokens + cost.cache_write_5m_tokens,
          cache_read: cost.cache_read_tokens,
          output: cost.output_tokens,
          ttft_ms: r.ttftMs === null ? null : Math.round(r.ttftMs),
          total_ms: Math.round(r.totalMs),
          cost_nano: cost.total_nano,
          stop: r.stopReason,
          json_valid: parsed.ok,
          answer: parsed.ok ? parsed.answer : null,
          used_valid: parsed.ok ? validChunkIds(parsed.answer.sections_used, loaded) : []
        };
        answers.push(row);
        console.log(`ans ${model} q${q.id} chunks=${ids.length} prompt=${row.prompt_tokens} w=${row.cache_write} r=${row.cache_read} out=${row.output} ttft=${row.ttft_ms} total=${row.total_ms} json=${row.json_valid} usd=${nanoToUsd(cost.total_nano)}`);
      } catch (e) {
        answers.push({ model, qid: q.id, ok: false, chunks: ids });
        console.log(`ans ${model} q${q.id} FAILED ${JSON.stringify(errInfo(e))}`);
      }
      await sleep(PAUSE_MS);
    }
  }
} catch (e) {
  console.log(`STOPPED: ${e instanceof Error ? e.message : "unknown"}`);
}
out.answers = answers.map((a) => ({ ...a, answer: undefined }));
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
for (const q of QUESTIONS) labelMap[q.id] = Object.fromEntries(shuffle(ANSWER_MODELS).map((m, i) => [LABELS[i]!, m]));
out.label_map = labelMap;

// ---------- cost lines ----------
const wholeTokens = opusTokens ?? 80_214;
const short = (m: string) => m.replace("claude-", "").replace("-5-5", " 5.5");
const proj = ANSWER_MODELS.map((model) => {
  const mine = answers.filter((a) => a.model === model && a.ok);
  const avg = (f: (a: AnsRow) => number) => (mine.length ? Math.round(mine.reduce((s, a) => s + f(a), 0) / mine.length) : 0);
  const prompt = avg((a) => a.prompt_tokens ?? 0);
  const outTok = avg((a) => a.output ?? 0);
  const card = RATE_CARDS[model]!;
  const about_tokens = Math.round(Buffer.byteLength(about) / 2.48) + 120;
  const frameTokens = 650;
  const qTokens = 60;
  // with chunks: about cached, the chunk block and frame are plain input
  const chunkIn = Math.max(0, prompt - about_tokens - qTokens) + qTokens;
  const withCold = costOf({ input_tokens: chunkIn, output_tokens: outTok, cache_creation_input_tokens: about_tokens, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: about_tokens } }, card);
  const withWarm = costOf({ input_tokens: chunkIn, output_tokens: outTok, cache_read_input_tokens: about_tokens }, card);
  // whole soul: the soul plus the frame is cached; the question is plain input
  const whole = wholeTokens + frameTokens;
  const wholeCold = costOf({ input_tokens: qTokens, output_tokens: outTok, cache_creation_input_tokens: whole, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: whole } }, card);
  const wholeWarm = costOf({ input_tokens: qTokens, output_tokens: outTok, cache_read_input_tokens: whole }, card);
  return { model, avg_prompt_tokens: prompt, avg_output_tokens: outTok, with_chunks_cold: withCold.total_nano, with_chunks_warm: withWarm.total_nano, whole_cold: wholeCold.total_nano, whole_warm: wholeWarm.total_nano };
});
out.projection = proj;
save();

// ---------- the founder's document ----------
const L: string[] = [];
const push = (s = "") => L.push(s);
const usd = (n: number) => `US$${nanoToUsd(n)}`;
const mc = out.map_call;

push("# S3. Chunked souls on the arch-viz soul: which model answers best?");
push();
push("Date: 2026-11-13. For the founder. Read the answers first; the key to who wrote what is at the end.");
push();
push("Setup: your arch-viz soul, split into chunks by Opus 5.5 on upload. For each question a picker chose the chunk ids, and then three models answered from the same chunks with the same prompt, schema and effort `medium`. The three answers to a question are labelled A, B and C, in a different random order each time. The soul is not copied into this repo; the answers below are the models' own wording.");
push();
push(`The map: ${mc?.chunks ?? "n/a"} chunks, made in ${mc?.total_ms ? (mc.total_ms / 1000).toFixed(0) : "n/a"} s for ${mc?.cost_usd ? "US$" + mc.cost_usd : "n/a"} (details in the tables at the end).`);
push();

for (const q of QUESTIONS) {
  push(`## Question ${q.id}. ${q.kind}`);
  push();
  push(`> ${q.text}`);
  push();
  const ph = picks.find((p) => p.model === "claude-haiku-5-5" && p.qid === q.id);
  const ps = picks.find((p) => p.model === "claude-sonnet-5-5" && p.qid === q.id);
  push(`Chunks picked (Haiku picker): ${ph && ph.ids.length ? ph.ids.map((i) => `\`${i}\``).join(", ") : "none"}`);
  push();
  if (ps && ph && ps.ids.join() !== ph.ids.join()) {
    push(`Sonnet picker chose: ${ps.ids.length ? ps.ids.map((i) => `\`${i}\``).join(", ") : "none"}`);
    push();
  }
  if (!ph || ph.ids.length === 0) {
    push("No chunk fits, so no model is called. The buyer sees \"Not covered in this soul\" with no charge, and the soul's own about section says what it refuses.");
    push();
    continue;
  }
  for (const label of LABELS) {
    const model = labelMap[q.id]![label]!;
    const r = answers.find((x) => x.model === model && x.qid === q.id);
    push(`### Answer ${label}`);
    push();
    if (!r || !r.ok || !r.answer) {
      push("_No answer: the call failed or the reply was not valid JSON._");
      push();
      continue;
    }
    const a = r.answer;
    for (const para of a.answer.trim().split("\n")) push(`> ${para}`.trimEnd());
    push();
    push(`Drawn from: ${r.used_valid && r.used_valid.length ? r.used_valid.map((i) => `\`${i}\``).join(", ") : "nothing in the chunks"}`);
    push();
    push(`Coverage: ${a.coverage}. Refusal: ${a.refusal}.`);
    if (a.not_in_soul.trim()) {
      push();
      push(`Not in the loaded chunks: ${a.not_in_soul.trim()}`);
    }
    push();
  }
}

push("## Which is which");
push();
push("| Question | A | B | C |");
push("|---|---|---|---|");
for (const q of QUESTIONS) {
  const ph = picks.find((p) => p.model === "claude-haiku-5-5" && p.qid === q.id);
  if (!ph || ph.ids.length === 0) push(`| ${q.id} | no call | no call | no call |`);
  else push(`| ${q.id} | ${LABELS.map((l) => short(labelMap[q.id]![l]!)).join(" | ")} |`);
}
push();

push("### The chunk map (Opus 5.5)");
push();
if (mc && !mc.error) {
  push("| Item | Value |");
  push("|---|---|");
  push(`| Soul | ${out.soul.lines} lines, ${out.soul.bytes} bytes, ${out.soul.tokens_opus_count_tokens} tokens (count_tokens) |`);
  push(`| Input / output tokens | ${mc.input_tokens} / ${mc.output_tokens} |`);
  push(`| Cost | ${usd(mc.cost_nano)} (my estimate before the call: ${usd(mc.estimate_nano)}) |`);
  push(`| First token / total time | ${(mc.first_token_ms / 1000).toFixed(1)} s / ${(mc.total_ms / 1000).toFixed(1)} s |`);
  push(`| Valid JSON / stop reason | ${mc.json_valid ? "yes" : "no"} / ${mc.stop_reason} |`);
  push(`| Chunks | ${mc.chunks} (about ${mc.roles?.about}, index ${mc.roles?.index}, content ${mc.roles?.content}) |`);
  push(`| Kept the soul's own ${mc.compare_with_own_split?.own} chunks | ${mc.compare_with_own_split?.kept} kept, ${mc.compare_with_own_split?.sameRange} with identical line ranges, missing: ${mc.compare_with_own_split?.missing?.length ? mc.compare_with_own_split.missing.join(", ") : "none"}, extra: ${mc.compare_with_own_split?.extra?.length ? mc.compare_with_own_split.extra.join(", ") : "none"} |`);
  push(`| Code checks (ranges, ids, links) | ${mc.problems.length === 0 ? "all passed" : mc.problems.length + " problems: " + JSON.stringify(mc.problems.slice(0, 12))}${mc.repaired_from_own_split ? " (the rest of the run used the soul's own ranges)" : ""} |`);
  push(`| Judge findings (class, line) | ${mc.findings && mc.findings.length ? mc.findings.map((f: any) => `${f.class} @${f.line}`).join("; ") : "none"} |`);
  push(`| Quality | ${mc.quality?.overall}/10, thin reason: ${mc.quality?.thin_reason} |`);
  push();
}

push("### The pickers");
push();
push("| Picker | Right chunks (of 8) | Mean time | Cost for 8 picks | Cold pick | Warm pick (mean) |");
push("|---|---|---|---|---|---|");
for (const model of PICKERS) {
  const rows = picks.filter((p) => p.model === model);
  const hit = rows.filter((p) => p.expect_hit).length;
  const mean = rows.length ? rows.reduce((s, p) => s + (p.total_ms ?? 0), 0) / rows.length : 0;
  const total = rows.reduce((s, p) => s + (p.cost_nano ?? 0), 0);
  const cold = rows.find((p) => p.cache === "cold");
  const warm = rows.filter((p) => p.cache === "warm");
  const warmMean = warm.length ? warm.reduce((s, p) => s + (p.cost_nano ?? 0), 0) / warm.length : 0;
  push(`| ${short(model)} | ${hit} | ${(mean / 1000).toFixed(1)} s | ${usd(total)} | ${cold ? usd(cold.cost_nano ?? 0) : "n/a"} | ${usd(Math.round(warmMean))} |`);
}
push();
push(`"Right" means the picked ids include every chunk I named as needed for the question, from the soul's index. Prompt prefix for the picker: about section (${out.index.about_bytes} bytes) plus ${out.index.pickable} index lines (${out.index.bytes} bytes).`);
push();

for (const model of ANSWER_MODELS) {
  push(`### ${short(model)}`);
  push();
  push("| Question | Chunks loaded | Prompt tokens | Cache write / read | Output tokens | Cost per answer | First token | Total time | Valid JSON | Coverage | Refusal |");
  push("|---|---|---|---|---|---|---|---|---|---|---|");
  let sum = 0;
  for (const q of QUESTIONS) {
    const r = answers.find((x) => x.model === model && x.qid === q.id);
    if (!r) {
      push(`| ${q.id} | 0 (no call) | | | | ${usd(0)} | | | | | |`);
      continue;
    }
    if (!r.ok) {
      push(`| ${q.id} | ${r.chunks.length} | failed | | | | | | | | |`);
      continue;
    }
    sum += r.cost_nano ?? 0;
    push(`| ${q.id} | ${r.chunks.length} | ${r.prompt_tokens} | ${r.cache_write} / ${r.cache_read} | ${r.output} | ${usd(r.cost_nano ?? 0)} | ${((r.ttft_ms ?? 0) / 1000).toFixed(1)} s | ${((r.total_ms ?? 0) / 1000).toFixed(1)} s | ${r.json_valid ? "yes" : "no"} | ${r.answer?.coverage ?? "n/a"} | ${r.answer?.refusal ?? "n/a"} |`);
  }
  push();
  push(`Total ${usd(sum)} for ${answers.filter((x) => x.model === model && x.ok).length} answers.`);
  push();
}

push("### Cost per answer: chunks against the whole soul");
push();
push(`From the rate cards, with each model's average prompt and output from the answers above. With chunks: the about section is cached, the chosen chunks and the frame are plain input. Whole soul: ${wholeTokens} tokens plus the frame, cached for 1 hour. Cold writes the cache; warm reads it. The pick step is not included (see the picker table).`);
push();
push("| Model | Avg prompt (chunks) | Avg output | Chunks, cold | Chunks, warm | Whole soul, cold | Whole soul, warm |");
push("|---|---|---|---|---|---|---|");
for (const p of proj) push(`| ${short(p.model)} | ${p.avg_prompt_tokens} | ${p.avg_output_tokens} | ${usd(p.with_chunks_cold)} | ${usd(p.with_chunks_warm)} | ${usd(p.whole_cold)} | ${usd(p.whole_warm)} |`);
push();
push(`Spend for this run: ${usd(spent)} over ${calls} calls (1 of them a free token count).`);
push();
writeFileSync(join(root, "docs/backend/spikes/S3-chunked-archvyz.md"), L.join("\n") + "\n");
console.log(`calls=${calls} spent_usd=${nanoToUsd(spent)}`);
