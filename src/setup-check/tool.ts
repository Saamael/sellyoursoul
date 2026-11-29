// `kotsu(action="check_setup")` on /mcp and /x402/mcp: the Paper #1 check as a free MCP action.
// No model call, no charge, no key needed on the wallet door. The rule file is never echoed (src/setup-check/check.ts).
import { toolError, type ToolOutput } from "../mcp/tools.ts";
import { checkAgentSetup, renderReport, type SetupInput } from "./check.ts";

export function setupCheckTool(input: SetupInput): ToolOutput {
  const r = checkAgentSetup(input);
  if (!r.ok) return toolError("invalid_input", r.message);
  return { structured: { ...r.report }, text: renderReport(r.report), isError: false };
}
