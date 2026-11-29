// check_setup: Paper #1's findings as a free rule-file check (src/setup-check/check.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { checkAgentSetup, renderReport, MAX_RULE_BYTES, type SetupInput } from "./check.ts";
import { EVIDENCE, GUARD_SENTENCE, PAPER, SIZE_BLOCK, SIZE_SENTENCE } from "./evidence.ts";
import { foreignKeys, ownKey } from "../security/fixtures.ts";

function run(input: SetupInput) {
  const r = checkAgentSetup(input);
  assert.ok(r.ok, JSON.stringify(r));
  if (!r.ok) throw new Error("unreachable");
  return r.report;
}
const ids = (input: SetupInput) => run(input).findings.map((f) => f.id);

test("a rule file with no size rule is told to add the two-sentence block, with its evidence", () => {
  const rep = run({ rule_text: "# Project\n\nUse pnpm. Run the tests before you commit.\n" });
  const f = rep.findings.find((x) => x.id === "size_rule_missing");
  assert.ok(f);
  assert.equal(f.level, "change");
  assert.ok(f.advice.includes(SIZE_BLOCK));
  assert.deepEqual(f.evidence, [EVIDENCE.sizeBlockExternal, EVIDENCE.sizeBlockOnFullSetup, EVIDENCE.sizeBlockHarderTasks]);
  assert.equal(rep.size_block, `${SIZE_SENTENCE} ${GUARD_SENTENCE}`);
  assert.equal(rep.charged_micro, 0);
});

test("the size rule is recognised as tested, as one sentence, or in other words, with its line", () => {
  const asTested = run({ rule_text: `# Rules\n\n${SIZE_SENTENCE}\n${GUARD_SENTENCE}\n` });
  assert.deepEqual(asTested.findings.map((f) => [f.id, f.level, f.lines]), [["size_block_as_tested", "keep", [3, 4]]]);

  const one = run({ rule_text: `# Rules\n- ${SIZE_SENTENCE}\n` }).findings.find((f) => f.id === "size_rule_one_sentence");
  assert.ok(one && one.level === "consider" && one.lines[0] === 2 && one.advice.includes(GUARD_SENTENCE));

  for (const rule of ["Make the smallest complete change.", "Keep diffs small.", "Write as little code as possible.", "No speculative abstractions."]) {
    const other = run({ rule_text: rule }).findings.find((f) => f.id === "size_rule_other_wording");
    assert.ok(other, rule);
    assert.deepEqual(other.lines, [1]);
  }
});

test("\"size is measured\" wording is flagged with the readability evidence", () => {
  const rep = run({ rule_text: "Be brief.\nYour code's size is measured (tokens, comments excluded).\n" });
  const f = rep.findings.find((x) => x.id === "size_rule_measured_wording");
  assert.ok(f);
  assert.equal(f.level, "change");
  assert.deepEqual(f.lines, [2]);
  assert.deepEqual(f.evidence, [EVIDENCE.measuredWording]);
  assert.ok(!ids({ rule_text: "Your code's size is measured." }).includes("size_rule_missing"), "measured wording is its own finding");
});

test("effort: xhigh and max are flagged for everyday coding, kept as a question for long multi-file work", () => {
  assert.equal(run({ effort: "xhigh" }).findings[0]?.level, "change");
  assert.equal(run({ effort: "max", task: "short_coding" }).findings[0]?.id, "effort_xhigh");
  assert.equal(run({ effort: "xhigh", task: "long_multi_file" }).findings[0]?.level, "consider");
  for (const e of ["low", "medium", "high"] as const) assert.deepEqual(ids({ effort: e }), ["effort_ok"]);
  const x = run({ effort: "xhigh" }).findings[0]!;
  assert.deepEqual(x.evidence, [EVIDENCE.effortHigh, EVIDENCE.effortXhighBare]);
});

test("tools: idle servers, skills and plugins are flagged, and nothing is said for tool-heavy work", () => {
  const sure = run({ mcp_servers: 6, mcp_servers_used: 1, skills: 40, plugins: 3 }).findings.find((f) => f.id === "unused_tools");
  assert.ok(sure && sure.level === "change" && /5 tool servers the work does not use, 43 skills and plugins/.test(sure.title));
  assert.deepEqual(sure.evidence, [EVIDENCE.slimSetup, EVIDENCE.fullSetupCost]);
  assert.equal(run({ mcp_servers: 4 }).findings.find((f) => f.id === "unused_tools")?.level, "consider");
  assert.equal(run({ mcp_servers: 4, task: "short_coding" }).findings.find((f) => f.id === "unused_tools")?.level, "change");
  assert.deepEqual(ids({ mcp_servers: 6, skills: 10, task: "tool_heavy" }), []);
  assert.deepEqual(ids({ mcp_servers: 2, mcp_servers_used: 2 }), []);
});

test("a long rule file is flagged with its size; a short one is not", () => {
  const long = Array.from({ length: 400 }, (_, i) => `- rule ${i}: do the thing`).join("\n");
  const f = run({ rule_text: long }).findings.find((x) => x.id === "long_rule_file");
  assert.ok(f && f.title.includes("400 lines"));
  assert.ok(!ids({ rule_text: "short\nfile" }).includes("long_rule_file"));
});

test("a key in the rule file is a warning by class and line, and no part of any key or line ever comes back", () => {
  const keys = [ownKey("sak"), ...foreignKeys().map((f) => f.key)];
  const text = ["# Rules", SIZE_SENTENCE, ...keys.map((k, i) => `token${i}: ${k}`)].join("\n");
  const r = run({ rule_text: text });
  const w = r.findings[0]!;
  assert.equal(w.id, "secret_in_rule_file");
  assert.equal(w.level, "warning");
  assert.deepEqual(w.lines, keys.map((_k, i) => i + 3));
  const out = JSON.stringify(r) + renderReport(r);
  for (const k of keys) assert.ok(!out.includes(k.slice(4, 14)), k.slice(0, 4));
  for (let i = 0; i < keys.length; i++) assert.ok(!out.includes(`token${i}:`));
});

test("the report never repeats the rule file's own text", () => {
  const marker = "Zebra-Quokka house rule about the staging bucket";
  const r = run({ rule_text: `# Rules\n${marker}\n`, effort: "xhigh", mcp_servers: 3, task: "short_coding" });
  assert.ok(!(JSON.stringify(r) + renderReport(r)).includes("Zebra-Quokka"));
});

test("findings come in a fixed order: warnings, changes, things to consider, things to keep", () => {
  const r = run({ rule_text: `${SIZE_SENTENCE}\nkey: ${ownKey()}\n`, effort: "high", mcp_servers: 5, mcp_servers_used: 0 });
  assert.deepEqual(r.findings.map((f) => f.level), ["warning", "change", "consider", "keep"]);
});

test("bad input is refused with a plain message, and nothing is charged", () => {
  for (const bad of [
    { rule_text: 42 },
    { effort: "turbo" },
    { mcp_servers: -1 },
    { skills: 1.5 },
    { task: "everything" },
    { rule_text: "x".repeat(MAX_RULE_BYTES + 1) }
  ]) {
    const r = checkAgentSetup(bad as unknown as SetupInput);
    assert.equal(r.ok, false, JSON.stringify(bad).slice(0, 40));
    if (!r.ok) assert.match(r.message, /Nothing was charged/);
  }
});

test("the paper is cited by its audited figures, not Draft 2's", () => {
  assert.match(PAPER.sessions, /^1,197 stored agent sessions \(1,194 scored\)/);
  assert.equal(PAPER.version, "Draft 3");
  assert.match(EVIDENCE.slimSetup.figures, /-57\.5%.*-1\.55 points.*-2\.08/);
  const text = renderReport(run({}));
  assert.match(text, /Scope: Best of the setups tested/);
  assert.match(text, /Not published or peer reviewed/);
  for (const e of Object.values(EVIDENCE)) for (const field of Object.values(e)) assert.ok(!/[—]/.test(field), "no em dash in evidence text");
});
