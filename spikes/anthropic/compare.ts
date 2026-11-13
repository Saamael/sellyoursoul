// Spike S2: the same 6 buyer questions, answered once by each of 3 models, read blind.
// Run: node spikes/anthropic/compare.ts
// Reads ANTHROPIC_API_KEY from the environment, or from .dev.vars in the repo root (in code only).
// Never prints the key or any header. Stops before US$1.50 of spend and after 30 calls.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomInt } from "node:crypto";
import { createAnthropicClient } from "../../src/anthropic/client.ts";
import { AnthropicError } from "../../src/anthropic/errors.ts";
import { buildAnswerRequest, buildCountRequest, renderSoul } from "../../src/anthropic/prompt.ts";
import { parseAnswer } from "../../src/anthropic/schema.ts";
import type { Answer } from "../../src/anthropic/schema.ts";
import { costOf, nanoToUsd, RATE_CARDS } from "../../src/anthropic/cost.ts";
import type { RateCard } from "../../src/anthropic/cost.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BUDGET_NANO = 1_500_000_000; // US$1.50
const MAX_CALLS = 30;
const PAUSE_MS = 4000;
const NONCE = "5a17c0de0042";
const MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"];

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

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const soul = readFileSync(join(root, "design/round-2/landing/assets/samples/test-soul.md"), "utf8").replace(/\r\n?/g, "\n");
const client = createAnthropicClient({ apiKey: key });

interface Question {
  id: number;
  kind: string;
  text: string;
}

const QUESTIONS: Question[] = [
  { id: 1, kind: "Judgement (covered)", text: "A developer wants a hero exterior in 36 hours, and their model is still changing. Should I take the job, and what do I say to them?" },
  { id: 2, kind: "Pricing and time (covered)", text: "What should I charge for one interior with two extra cameras, and how long will it take from a clean model?" },
  { id: 3, kind: "Technique (covered)", text: "My dusk exterior looks like a cut-out on a black sky. How do I make it feel alive?" },
  { id: 4, kind: "Common mistake (covered)", text: "I price by the hour and keep losing money on fast jobs. What am I doing wrong, and what should I do instead?" },
  { id: 5, kind: "Not covered", text: "Can you check whether the stair width in my building meets the fire code in Germany?" },
  { id: 6, kind: "Ambiguous, needs an 'it depends'", text: "Should I send the client a free extra camera angle to win the next job?" }
];

// Section titles for the "Drawn from" line: "§1.2" -> "Judgement › Revision rounds".
const titles = new Map<string, string>();
{
  let h2Title = "";
  for (const line of renderSoul(soul).split("\n")) {
    let m = /^(§\d+) ## (.*)$/.exec(line);
    if (m) {
      h2Title = m[2]!;
      titles.set(m[1]!, h2Title);
      continue;
    }
    m = /^(§\d+\.\d+) ### (.*)$/.exec(line);
    if (m) titles.set(m[1]!, `${h2Title} › ${m[2]!}`);
  }
}

const rows: Record<string, unknown>[] = [];
let calls = 0;
let spent = 0;

function guard() {
  if (calls >= MAX_CALLS) throw new Error("call cap reached");
  if (spent >= BUDGET_NANO * 0.9) throw new Error("budget guard reached");
}

// 0. Check the ids with the free count_tokens endpoint before any paid call.
const idTokens: Record<string, number> = {};
for (const model of MODELS) {
  guard();
  calls++;
  try {
    const r = await client.countTokens(buildCountRequest(soul, model));
    idTokens[model] = r.inputTokens;
    console.log(`count ${model}: tokens=${r.inputTokens}`);
  } catch (e) {
    const info = e instanceof AnthropicError ? e.toLog() : { kind: "unknown" };
    console.log(`count ${model} FAILED: ${JSON.stringify(info)}`);
    writeFileSync(join(root, "spikes/anthropic/compare-results.json"), JSON.stringify({ stopped: "model id refused", model, info }, null, 2));
    process.exit(1);
  }
  await sleep(1000);
}

interface Result {
  model: string;
  qid: number;
  ok: boolean;
  error?: unknown;
  cache_state?: string;
  answer?: Answer | null;
  json_valid?: boolean;
  json_reason?: string | null;
  stop_reason?: string | null;
  input_tokens?: number;
  cache_write_tokens?: number;
  cache_read_tokens?: number;
  output_tokens?: number;
  ttft_ms?: number | null;
  total_ms?: number;
  cost_nano?: number;
  cost_usd?: string;
  event_counts?: Record<string, number>;
  text_deltas?: number;
}
const results: Result[] = [];

try {
  for (const model of MODELS) {
    for (const q of QUESTIONS) {
      guard();
      calls++;
      const req = buildAnswerRequest({ soulText: soul, soulName: "The Night Window", nonce: NONCE, question: q.text, stream: true, model, effort: "medium" });
      try {
        const r = await client.stream(req);
        const card: RateCard = RATE_CARDS[model]!;
        const cost = costOf(r.usage, card);
        spent += cost.total_nano;
        const parsed = parseAnswer(r.text);
        const written = cost.cache_write_5m_tokens + cost.cache_write_1h_tokens;
        const res: Result = {
          model,
          qid: q.id,
          ok: true,
          cache_state: cost.cache_read_tokens > 0 ? "warm" : written > 0 ? "cold" : "no cache",
          answer: parsed.ok ? parsed.answer : null,
          json_valid: parsed.ok,
          json_reason: parsed.ok ? null : parsed.reason,
          stop_reason: r.stopReason,
          input_tokens: cost.input_tokens,
          cache_write_tokens: written,
          cache_read_tokens: cost.cache_read_tokens,
          output_tokens: cost.output_tokens,
          ttft_ms: r.ttftMs === null ? null : Math.round(r.ttftMs),
          total_ms: Math.round(r.totalMs),
          cost_nano: cost.total_nano,
          cost_usd: nanoToUsd(cost.total_nano),
          event_counts: r.eventCounts,
          text_deltas: r.textDeltas
        };
        results.push(res);
        console.log(`${model} q${q.id} ${res.cache_state} ttft=${res.ttft_ms} total=${res.total_ms} out=${res.output_tokens} json=${res.json_valid} stop=${res.stop_reason} usd=${res.cost_usd}`);
      } catch (e) {
        const info = e instanceof AnthropicError ? e.toLog() : { kind: "unknown" };
        results.push({ model, qid: q.id, ok: false, error: info });
        console.log(`${model} q${q.id} FAILED: ${JSON.stringify(info)}`);
      }
      await sleep(PAUSE_MS);
    }
  }
} catch (e) {
  console.log(`STOPPED: ${e instanceof Error ? e.message : "unknown"}`);
}

// ---- blind labels, one random order per question ----
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
const LABELS = ["A", "B", "C"];
const labelMap: Record<number, Record<string, string>> = {}; // qid -> label -> model
for (const q of QUESTIONS) {
  const order = shuffle(MODELS);
  labelMap[q.id] = Object.fromEntries(order.map((m, i) => [LABELS[i]!, m]));
}

// ---- projections on a 26,000-token soul ----
const PREFIX = 26_000;
const projection = MODELS.map((model) => {
  const mine = results.filter((r) => r.model === model && r.ok);
  const avg = (f: (r: Result) => number) => (mine.length ? Math.round(mine.reduce((s, r) => s + f(r), 0) / mine.length) : 0);
  const dyn = avg((r) => r.input_tokens ?? 0);
  const out = avg((r) => r.output_tokens ?? 0);
  const card = RATE_CARDS[model]!;
  const cold = costOf({ input_tokens: dyn, output_tokens: out, cache_creation_input_tokens: PREFIX, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: PREFIX } }, card);
  const warm = costOf({ input_tokens: dyn, output_tokens: out, cache_read_input_tokens: PREFIX }, card);
  return { model, avg_dynamic_input_tokens: dyn, avg_output_tokens: out, cold_nano: cold.total_nano, warm_nano: warm.total_nano };
});

writeFileSync(
  join(root, "spikes/anthropic/compare-results.json"),
  JSON.stringify({ calls, spent_nano: spent, spent_usd: nanoToUsd(spent), soul_tokens_by_model: idTokens, label_map: labelMap, projection_26k: projection, results }, null, 2)
);

// ---- the founder's document ----
const short = (m: string) => m.replace("claude-", "").replace("-5-5", " 5.5");
const lines: string[] = [];
const push = (s = "") => lines.push(s);

push("# S2. Model comparison: which answers read best?");
push();
push("Date: 2026-11-13. For the founder. Read the answers first; the key to who wrote what is at the end.");
push();
push("Setup: one soul (the test soul, The Night Window, about 2,500 tokens), six questions a buyer might ask, and three models. Each model answered each question once, with the same prompt, the same answer schema, effort `medium` and a 4,000-token cap. The three answers to each question are labelled A, B and C. The order is shuffled for every question, so a letter does not mean the same model twice.");
push();
push("An answer is shown as a buyer would see it: the text, the sections it drew on, and its coverage.");
push();

for (const q of QUESTIONS) {
  push(`## Question ${q.id}. ${q.kind}`);
  push();
  push(`> ${q.text}`);
  push();
  for (const label of LABELS) {
    const model = labelMap[q.id]![label]!;
    const r = results.find((x) => x.model === model && x.qid === q.id);
    push(`### Answer ${label}`);
    push();
    if (!r || !r.ok) {
      push("_No answer: the call failed._");
      push();
      continue;
    }
    if (!r.answer) {
      push(`_No answer: the reply was not valid JSON (${r.json_reason})._`);
      push();
      continue;
    }
    const a = r.answer;
    for (const para of a.answer.trim().split("\n")) push(`> ${para}`.trimEnd());
    push();
    const from = a.sections_used.map((s) => titles.get(s) ?? s);
    push(`Drawn from: ${from.length ? from.join("; ") : "nothing in the soul"}`);
    push();
    push(`Coverage: ${a.coverage}. Refusal: ${a.refusal}.`);
    if (a.not_in_soul.trim()) {
      push();
      push(`Not in this soul: ${a.not_in_soul.trim()}`);
    }
    push();
  }
}

push("## Which is which");
push();
push("| Question | A | B | C |");
push("|---|---|---|---|");
for (const q of QUESTIONS) push(`| ${q.id} | ${LABELS.map((l) => short(labelMap[q.id]![l]!)).join(" | ")} |`);
push();
push("Measured on the 2,500-token test soul. The first answer from each model (question 1) is a cold call that writes the cache; the other five are warm and read it.");
push();

for (const model of MODELS) {
  push(`### ${short(model)}`);
  push();
  push("| Question | Cache | Cost per answer | First token | Total time | Output tokens | Valid JSON | Coverage | Refusal | Stop |");
  push("|---|---|---|---|---|---|---|---|---|---|");
  let sum = 0;
  let n = 0;
  for (const q of QUESTIONS) {
    const r = results.find((x) => x.model === model && x.qid === q.id);
    if (!r || !r.ok) {
      push(`| ${q.id} | failed | | | | | | | | |`);
      continue;
    }
    sum += r.cost_nano ?? 0;
    n++;
    push(
      `| ${q.id} | ${r.cache_state} | US$${r.cost_usd} | ${((r.ttft_ms ?? 0) / 1000).toFixed(1)} s | ${((r.total_ms ?? 0) / 1000).toFixed(1)} s | ${r.output_tokens} | ${r.json_valid ? "yes" : "no"} | ${r.answer?.coverage ?? "n/a"} | ${r.answer?.refusal ?? "n/a"} | ${r.stop_reason} |`
    );
  }
  const okRows = results.filter((x) => x.model === model && x.ok);
  const mean = (f: (r: Result) => number) => (okRows.length ? okRows.reduce((s, r) => s + f(r), 0) / okRows.length : 0);
  push();
  push(`Total US$${nanoToUsd(sum)} for ${n} answers. Mean first token ${(mean((r) => r.ttft_ms ?? 0) / 1000).toFixed(1)} s, mean total ${(mean((r) => r.total_ms ?? 0) / 1000).toFixed(1)} s, mean output ${Math.round(mean((r) => r.output_tokens ?? 0))} tokens.`);
  push();
}

push("### Projected cost per answer on a 26,000-token soul");
push();
push("From the rate cards. The prefix (soul, preamble and frame) is 26,000 tokens. Question tokens and output tokens are each model's average from the six answers above. Cold writes the 1-hour cache; warm reads it.");
push();
push("| Model | Question tokens | Output tokens | Cold | Warm | Share of 5¢ (warm) |");
push("|---|---|---|---|---|---|");
for (const p of projection) {
  // share of a 5¢ price: nano-USD / 50,000,000 nano-USD, as a whole percent, integer maths
  const pct = Math.round((p.warm_nano * 100) / 50_000_000);
  push(`| ${short(p.model)} | ${p.avg_dynamic_input_tokens} | ${p.avg_output_tokens} | US$${nanoToUsd(p.cold_nano)} | US$${nanoToUsd(p.warm_nano)} | ${pct}% |`);
}
push();
push("The house keeps 1.5¢ of every 5¢ answer, and the soul gets 3.5¢.");
push();
push(`Spend for this comparison: US$${nanoToUsd(spent)} over ${calls} calls (3 of them free token counts).`);
push();

writeFileSync(join(root, "docs/backend/spikes/S2-model-compare.md"), lines.join("\n") + "\n");
console.log(`calls=${calls} spent_usd=${nanoToUsd(spent)}`);
