// Check a coding agent's rule file on this machine, with no server and no model call.
//
//   npm run setup:check -- CLAUDE.md --effort xhigh --mcp-servers 6 --mcp-servers-used 1 --skills 40 --task short_coding
//   node scripts/setup-check.ts AGENTS.md --json
//
// With no file named, it reads CLAUDE.md, then AGENTS.md, in this folder. The file's text is never printed.
import { existsSync, readFileSync } from "node:fs";
import { checkAgentSetup, renderReport, type Effort, type SetupInput, type TaskKind } from "../src/setup-check/check.ts";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i > -1 ? args[i + 1] : undefined;
};
const num = (name: string): number | undefined => {
  const v = flag(name);
  return v === undefined ? undefined : Number(v);
};
const takesValue = new Set(["--effort", "--mcp-servers", "--mcp-servers-used", "--skills", "--plugins", "--task"]);
const file = args.find((a, i) => !a.startsWith("--") && !takesValue.has(args[i - 1] ?? "")) ?? ["CLAUDE.md", "AGENTS.md"].find((f) => existsSync(f));

if (args.includes("--help")) {
  console.log("Usage: node scripts/setup-check.ts [rule file] [--effort low|medium|high|xhigh|max] [--mcp-servers N] [--mcp-servers-used N] [--skills N] [--plugins N] [--task short_coding|long_multi_file|tool_heavy] [--json]");
  process.exit(0);
}

const input: SetupInput = {
  rule_text: file ? readFileSync(file, "utf8") : undefined,
  effort: flag("--effort") as Effort | undefined,
  mcp_servers: num("--mcp-servers"),
  mcp_servers_used: num("--mcp-servers-used"),
  skills: num("--skills"),
  plugins: num("--plugins"),
  task: flag("--task") as TaskKind | undefined
};

const result = checkAgentSetup(input);
if (!result.ok) {
  console.error(result.message);
  process.exit(2);
}
if (args.includes("--json")) console.log(JSON.stringify(result.report, null, 2));
else console.log(`${file ? `File: ${file}\n` : "No rule file found or named: checking the settings only.\n"}${renderReport(result.report)}`);
process.exit(result.report.findings.some((f) => f.level === "warning") ? 1 : 0);
