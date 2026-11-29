// The Kiro hooks in .kiro/hooks/ (task 3.7, R-K2): valid v1 files, real triggers and action types, commands that name
// npm scripts which exist, matchers that compile and hit the paths they are for, and no secret in any hook.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { findSecrets } from "../scrub/index.ts";

const root = path.resolve(import.meta.dirname, "../..");
const dir = path.join(root, ".kiro/hooks");
const scripts = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).scripts as Record<string, string>;
const TRIGGERS = new Set(["SessionStart", "Stop", "UserPromptSubmit", "PreTaskExec", "PostTaskExec", "PreToolUse", "PostToolUse", "PostFileCreate", "PostFileSave", "PostFileDelete"]);

interface Hook { name: string; trigger: string; matcher?: string; action: { type: string; command?: string; prompt?: string } }
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const hooks: Hook[] = files.flatMap((f) => {
  const j = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
  assert.equal(j.version, "v1", f);
  assert.ok(Array.isArray(j.hooks) && j.hooks.length > 0, f);
  return j.hooks as Hook[];
});
const byName = (n: string) => {
  const h = hooks.find((x) => x.name === n);
  assert.ok(h, `missing hook ${n}`);
  return h;
};
const hits = (h: Hook, p: string) => new RegExp(h.matcher ?? "").test(p);

test("kiro hooks: every hook has a real trigger, an action of a real type and a compiling matcher", () => {
  assert.ok(hooks.length >= 4);
  for (const h of hooks) {
    assert.ok(h.name && TRIGGERS.has(h.trigger), h.name);
    assert.ok(h.action.type === "command" ? !!h.action.command : h.action.type === "agent" && !!h.action.prompt, h.name);
    if (h.matcher) new RegExp(h.matcher);
  }
});

test("kiro hooks: commands only run npm scripts that exist", () => {
  for (const h of hooks.filter((x) => x.action.type === "command")) {
    for (const m of h.action.command!.matchAll(/npm run ([\w:-]+)/g)) assert.ok(scripts[m[1]!], `${h.name}: npm run ${m[1]}`);
  }
});

test("kiro hooks: each R-K2 / 3.7 hook fires on the paths it is for, and not elsewhere", () => {
  const prop = byName("property-tests-on-money-and-safety-code");
  for (const p of ["src/ledger/post.ts", "src/keys/codec.ts", "src/rank/score.ts", "src/scrub/scan.ts", "src/souls/upload.ts", "src/answer/service.ts", "src/payments/stripe.ts", "src/payments/x402.ts", "src/api/x402.ts", "src/api/payouts-stripe.ts", "src/anthropic/soul-format.ts"]) assert.ok(hits(prop, p), p);
  assert.ok(!hits(prop, "design/round-2/landing/index.html"));
  const page = byName("page-change-screenshot-and-copy-check");
  assert.ok(hits(page, "design/round-2/landing/connect.html") && hits(page, "design/round-2/landing/assets/js/summon.js"));
  assert.ok(!hits(page, "src/answer/service.ts"));
  const spec = byName("spec-change-task-drift-check");
  assert.ok(hits(spec, ".kiro/specs/sell-your-soul/requirements.md") && hits(spec, ".kiro/specs/sell-your-soul/tasks.md"));
  const marker = byName("fail-on-leftover-buyer-key-marker");
  assert.ok(hits(marker, "design/round-2/landing/key.html") && hits(marker, "scripts/build-site.mjs"));
});

test("kiro hooks: no secret or key-shaped string in any hook file", () => {
  for (const f of files) {
    const text = readFileSync(path.join(dir, f), "utf8");
    assert.equal(findSecrets(text).length, 0, f);
  }
});
