// Does the gate give the same decision every time? Re-runs only the Haiku gate (no answers) 8 times per case.
// Needs .private/chunked/check-intake.json from spikes/anthropic/intake.ts. Reads the soul in code; prints decisions only.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAnthropicClient } from "../../src/anthropic/client.ts";
import { costOf, nanoToUsd, RATE_CARDS } from "../../src/anthropic/cost.ts";
import { prepareSoul } from "../../src/anthropic/ask.ts";
import { renderIntakeChunk, buildGatedPickRequest, parseGatedPick, neededFields, validateContext, inferFromQuestion } from "../../src/anthropic/intake.ts";
import { branchOverlay } from "../../src/anthropic/soul-check.ts";
import { resolvePickParsed } from "../../src/anthropic/pick.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let key = process.env.ANTHROPIC_API_KEY?.trim() ?? "";
if (!key) {
  for (const line of readFileSync(join(root, ".dev.vars"), "utf8").split(/\r?\n/)) {
    const m = /^\s*ANTHROPIC_API_KEY\s*=\s*(.*)$/.exec(line);
    if (m) key = m[1]!.trim().replace(/^["']|["']$/g, "");
  }
}
if (!key) {
  console.log("ready, waiting for the key");
  process.exit(2);
}
// --author: the hand-written intake and Depends on lines used in run C (no saved Opus check needed)
const AUTHOR = process.argv.includes("--author");
const check = AUTHOR
  ? {
      intake: [
        { name: "app", question: "Which 3D app do you work in?", values: ["Blender", "3ds Max", "other"] },
        { name: "renderer", question: "Which renderer do you use?", values: ["Cycles", "EEVEE", "V-Ray", "Corona", "other"] }
      ],
      branches: ["look.materials-fabric-leather", "look.materials-basics", "mistakes.materials"].map((id) => ({ id, fields: ["app", "renderer"] }))
    }
  : JSON.parse(readFileSync(join(root, ".private/chunked/check-intake.json"), "utf8"));
const raw = readFileSync("C:\\Project\\archvyz-blender\\soul\\archvyz\\soul.md", "utf8");
const soul = prepareSoul(raw.replace(/\s+$/, "") + "\n\n" + renderIntakeChunk(check.intake) + "\n", "archvyz", branchOverlay(check.branches));
const client = createAnthropicClient({ apiKey: key });
const REPEATS = 8;
const velvet = "My velvet sofa looks like plastic in the render. How do I set up the material?";
const app = soul.fields.find((f) => /app/.test(f.name))!.name;
const rend = soul.fields.find((f) => /render/.test(f.name))!.name;
const CASES = [
  { label: "velvet, no context", q: velvet, ctx: undefined, expect: "needs_context" },
  { label: "velvet, Blender + Cycles", q: velvet, ctx: { [app]: "Blender", [rend]: "Cycles" }, expect: "answer" },
  { label: "velvet, Blender only", q: velvet, ctx: { [app]: "Blender" }, expect: "needs_context" },
  { label: "velvet, setup in the question", q: "My velvet sofa looks like plastic in Blender with Cycles. How do I set up the material?", ctx: undefined, expect: "answer" },
  { label: "camera height, no context", q: "What camera height should I use for interior shots?", ctx: undefined, expect: "answer" },
  { label: "AI image, no context", q: "Can I run my finished render through Nano Banana 2 in image-to-image mode to make it look more photoreal, and what should I check before the client sees it?", ctx: undefined, expect: "open" },
  { label: "herringbone floor, no context", q: "how to model a herringbone floor", ctx: undefined, expect: "open" }
];
let spent = 0;
const out: any[] = [];
for (const c of CASES) {
  const tally: Record<string, number> = {};
  const picks: Record<string, number> = {};
  for (let i = 0; i < REPEATS; i++) {
    const given = inferFromQuestion(c.q, soul.fields, validateContext(c.ctx, soul.fields).given).given;
    const r = await client.message(buildGatedPickRequest({ about: soul.about, index: soul.index, fields: soul.fields, nonce: "5a17c0de0042", question: c.q, given, model: "claude-haiku-5-5" }));
    spent += costOf(r.usage, RATE_CARDS["claude-haiku-5-5"]!).total_nano;
    const gp = parseGatedPick(r.text);
    let decision = "bad_json";
    if (gp.ok) {
      const ids = resolvePickParsed({ chunks: gp.pick.chunks, also_load: gp.pick.also_load }, soul.parsed.chunks).ids;
      const need = ids.length ? neededFields(gp.pick.depends_on, soul.fields, given) : [];
      decision = ids.length === 0 ? "no_chunk" : need.length ? "needs:" + need.join("+") : "answer";
      const key1 = ids.slice(0, 3).join("+") || "none";
      picks[key1] = (picks[key1] ?? 0) + 1;
    }
    tally[decision] = (tally[decision] ?? 0) + 1;
  }
  out.push({ case: c.label, expect: c.expect, decisions: tally, picks });
  console.log(`${c.label}: ${JSON.stringify(tally)}`);
}
console.log(`spent ${nanoToUsd(spent)} for ${REPEATS * CASES.length} gate calls`);
writeFileSync(join(root, AUTHOR ? "spikes/anthropic/intake-stability-results-author.json" : "spikes/anthropic/intake-stability-results.json"), JSON.stringify({ repeats: REPEATS, spent_nano: spent, cases: out.map((o) => ({ case: o.case, expect: o.expect, decisions: o.decisions, distinct_picks: Object.keys(o.picks).length })) }, null, 2));
