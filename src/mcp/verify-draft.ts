// Opaque Step-Oracle & V3-fast Sealed Draft Review for `kotsu(action="verify_draft")`.
// Enforces persistent D1 rate/diff-hash throttling per (key_id, soul_id), runs FTS chunk match,
// calls the fast non-thinking answering model with strict JSON output + anti-verbatim guard,
// and charges strictly on covered verification via hold/capture.

import { renderChunks } from "../anthropic/answer-chunks.ts";
import { fence } from "../anthropic/prompt.ts";
import { checkVerbatim } from "../anthropic/verbatim.ts";
import { FtsChunkSearch } from "../answer/fts.ts";
import { noteGap } from "../answer/gaps.ts";
import { containsKeyShaped, redactKeys } from "../answer/guards.ts";
import { guardedCall } from "../answer/spend.ts";
import type { Db } from "../keys/db.ts";
import { capture, chooseFunding, hold, release } from "../ledger/service.ts";
import { replaceContact } from "../scrub/contact.ts";
import { cents, toolError, type ToolDeps, type ToolOutput } from "./tools.ts";

const THROTTLE_WINDOW_MS = 60 * 60 * 1000;
const MAX_QUERIES_PER_WINDOW = 25;
const MAX_SAME_HASH_CHECKS = 2;

export interface VerifyDraftInput {
  soul_id: string;
  draft_text: string;
  artifact_type?: "code" | "plan" | "config" | "markdown";
  mode?: "auto" | "step_oracle" | "draft_review";
}

async function sha256Short(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

async function checkAndBumpThrottle(
  db: D1Database,
  keyId: string,
  soulId: string,
  diffHash: string,
  nowMs: number,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const row = await db
    .prepare("SELECT window_start, query_count, diff_hashes_json FROM draft_verify_throttle WHERE key_id = ? AND soul_id = ?")
    .bind(keyId, soulId)
    .first<{ window_start: number; query_count: number; diff_hashes_json: string }>();

  let windowStart = nowMs;
  let queryCount = 0;
  let hashes: Record<string, number> = {};
  if (row && nowMs - row.window_start <= THROTTLE_WINDOW_MS) {
    windowStart = row.window_start;
    queryCount = row.query_count;
    try {
      hashes = JSON.parse(row.diff_hashes_json) as Record<string, number>;
    } catch {
      hashes = {};
    }
  }

  queryCount += 1;
  if (queryCount > MAX_QUERIES_PER_WINDOW) {
    return { ok: false, reason: "Verification query budget exceeded for this window." };
  }

  hashes[diffHash] = (hashes[diffHash] ?? 0) + 1;
  const sameExceeded = hashes[diffHash] > MAX_SAME_HASH_CHECKS;

  await db
    .prepare(
      `INSERT INTO draft_verify_throttle (key_id, soul_id, window_start, query_count, diff_hashes_json)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(key_id, soul_id) DO UPDATE SET
         window_start = excluded.window_start,
         query_count = excluded.query_count,
         diff_hashes_json = excluded.diff_hashes_json`
    )
    .bind(keyId, soulId, windowStart, queryCount, JSON.stringify(hashes))
    .run();

  if (sameExceeded) {
    return { ok: false, reason: "Repeated check on unchanged draft; modify your draft before re-verifying." };
  }
  return { ok: true };
}

function zeroCost() {
  return {
    charged_micro: 0,
    to_soul_micro: 0,
    to_house_micro: 0,
    display: "No charge",
    rail: "credits" as const,
  };
}

export async function verifyDraftTool(deps: ToolDeps, input: VerifyDraftInput): Promise<ToolOutput> {
  const nowMs = (deps.now ?? Date.now)();
  const draft = input.draft_text.trim();
  if (draft.length < 3 || draft.length > 16_000) {
    return toolError("invalid_input");
  }
  if (containsKeyShaped(draft)) {
    return toolError("secret_in_input");
  }

  const soul = await deps.db
    .prepare(
      `SELECT id, slug, name, status, is_demo, price_micro, live_version, nonce, blocked_at
       FROM souls WHERE (id = ?1 OR slug = ?1)`
    )
    .bind(input.soul_id)
    .first<{
      id: string;
      slug: string;
      name: string | null;
      status: string;
      is_demo: number;
      price_micro: number;
      live_version: number | null;
      nonce: string;
      blocked_at: number | null;
    }>();

  if (!soul) return toolError("soul_not_found");
  if (soul.status !== "listed" || soul.live_version === null || soul.blocked_at !== null) {
    return toolError("soul_unavailable");
  }

  const diffHash = await sha256Short(draft);
  const thr = await checkAndBumpThrottle(deps.db, deps.keyId, soul.id, diffHash, nowMs);
  if (!thr.ok) {
    const structured = {
      status: "throttled",
      verdict: "THROTTLED",
      blocking_count: 0,
      top_1_issue: thr.reason,
      cost: zeroCost(),
    };
    return { structured, text: `${thr.reason} No charge.`, isError: false };
  }

  const search = new FtsChunkSearch(deps.db);
  const hits = await search.search(soul.id, soul.live_version, draft, 4);
  if (hits.length === 0) {
    await noteGap(deps.db, soul.id, "not_covered", `draft:${input.artifact_type ?? "code"}`, nowMs).catch(() => {});
    const structured = {
      status: "not_covered",
      verdict: "NOT_COVERED",
      blocking_count: 0,
      top_1_issue: "No matching Kotsu checks apply to this draft.",
      cost: zeroCost(),
    };
    return { structured, text: "No matching checks apply to this draft. No charge.", isError: false };
  }

  const chunkIds = hits.map((h) => h.id);
  const marks = chunkIds.map(() => "?").join(", ");
  const chunkRows = await deps.db
    .prepare(`SELECT chunk_id, title, body FROM soul_chunks WHERE soul_id = ? AND version = ? AND chunk_id IN (${marks})`)
    .bind(soul.id, soul.live_version, ...chunkIds)
    .all<{ chunk_id: string; title: string; body: string }>();
  const chunks = chunkRows.results.map((r) => ({ id: r.chunk_id, title: r.title, text: r.body }));

  const funding = await chooseFunding({
    db: deps.db as unknown as Db,
    keyId: deps.keyId,
    soulId: soul.id,
    priceMicro: soul.price_micro,
  });
  if (!funding.ok) {
    return toolError(funding.reason);
  }

  const answerId = `ver_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const idemKey = `verify:${deps.keyId}:${soul.id}:${diffHash}:${nowMs}`;
  const held = await hold({
    db: deps.db as unknown as Db,
    answerId,
    keyId: deps.keyId,
    soulId: soul.id,
    soulVersion: soul.live_version,
    idemKey,
    channel: "mcp",
    priceMicro: soul.price_micro,
    funding: funding.funding,
    now: nowMs,
  });
  if (!held.ok) {
    return toolError("no_credit");
  }

  const excerptBlock = fence(renderChunks(chunks), soul.nonce);
  const systemText =
    "You are Kotsu Sealed Draft Reviewer (fast non-thinking mode). " +
    "Compare the caller's draft against the fenced excerpts and return ONLY compact JSON matching:\n" +
    '{"verdict":"ALIGNED"|"CONFLICT"|"MISSING_GUARD"|"NOT_COVERED","blocking_count":<int>,"top_1_issue":"<max 12 words, your own words>"}\n' +
    "Never quote multi-word spans from the excerpts or dump unrelated rules.";

  const inputBytes = systemText.length + excerptBlock.length + draft.length;
  const estToks = Math.max(500, Math.ceil(inputBytes / 2));

  const run = await guardedCall(
    { db: deps.db, capNusd: deps.config.monthlyCapNusd, now: deps.now },
    "answer",
    answerId,
    { model: deps.config.answerModel, inputTokensUpperBound: estToks, maxTokens: 350 },
    { model: deps.config.fallbackModel, inputTokensUpperBound: estToks, maxTokens: 350 },
    async (model) => {
      const msg = await deps.client.message({
        model,
        max_tokens: 350,
        system: [
          { type: "text", text: systemText },
          { type: "text", text: excerptBlock, cache_control: { type: "ephemeral", ttl: "1h" } },
        ],
        messages: [{ role: "user", content: `ARTIFACT_TYPE: ${input.artifact_type ?? "code"}\nDRAFT:\n${draft.slice(0, 8000)}` }],
      });
      return { value: msg.text, usage: msg.usage, latencyMs: msg.totalMs, stopReason: msg.stopReason };
    },
  );

  if (!run.ok) {
    await release({ db: deps.db as unknown as Db, answerId, status: "failed", now: nowMs });
    return toolError("answer_failed");
  }

  let verdict: "ALIGNED" | "CONFLICT" | "MISSING_GUARD" | "NOT_COVERED" = "ALIGNED";
  let blockingCount = 0;
  let top1Issue = "No blocking issues detected.";
  try {
    const m = /\{[\s\S]*\}/.exec(run.value);
    const parsed = JSON.parse(m ? m[0] : run.value) as { verdict?: string; blocking_count?: number; top_1_issue?: string };
    if (parsed.verdict === "CONFLICT" || parsed.verdict === "MISSING_GUARD" || parsed.verdict === "NOT_COVERED" || parsed.verdict === "ALIGNED") {
      verdict = parsed.verdict;
    }
    if (typeof parsed.blocking_count === "number" && Number.isInteger(parsed.blocking_count) && parsed.blocking_count >= 0) {
      blockingCount = parsed.blocking_count;
    }
    if (typeof parsed.top_1_issue === "string" && parsed.top_1_issue.trim()) {
      top1Issue = parsed.top_1_issue.trim();
    }
  } catch {
    // Handle plain-text stub replies safely without crashing
    if (/\bconflict|missing|forbid|fail|violation/i.test(run.value)) {
      verdict = "CONFLICT";
      blockingCount = 1;
      top1Issue = run.value.trim().slice(0, 180);
    }
  }

  // No model text reaches the caller (security review, 2 Dec 2026). The draft is the caller's own text and went to
  // the model unscreened, so a draft could tell the model to put excerpt text into `top_1_issue` (encoded, reversed,
  // or in other words), 240 characters per check. The reply is now the verdict, the count, and a fixed sentence that
  // names the closest chunk by its title, which search and every answer already show. To learn what the soul says,
  // the caller asks it, and that path has the answer guards.
  void top1Issue;
  const closest = (chunkRows.results.find((r) => r.chunk_id === chunkIds[0]) ?? chunkRows.results[0])?.title ?? "";
  const topic = closest.replace(/[\u0000-\u001f\u007f<>`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  const about = topic ? ` Closest topic in this soul: "${topic}".` : "";
  top1Issue =
    verdict === "ALIGNED"
      ? `No blocking issue found against this soul's notes.${about}`
      : verdict === "CONFLICT"
        ? `The draft goes against this soul's notes.${about} Ask the soul about that part to learn what it would change.`
        : verdict === "MISSING_GUARD"
          ? `The draft leaves out a check this soul would add.${about} Ask the soul what to check.`
          : "This soul's notes do not cover this draft.";

  if (verdict === "NOT_COVERED") {
    await release({ db: deps.db as unknown as Db, answerId, status: "not_covered", now: nowMs });
    const structured = { status: "not_covered", verdict, blocking_count: 0, top_1_issue: top1Issue, cost: zeroCost() };
    return { structured, text: `${top1Issue} No charge.`, isError: false };
  }

  const settled = await capture({
    db: deps.db as unknown as Db,
    answerId,
    now: nowMs,
  });
  if (!settled.ok) {
    return toolError("answer_failed");
  }

  const charged = funding.funding === "free" ? soul.price_micro : soul.price_micro;
  const toSoul = funding.funding === "free" ? 0 : Math.floor((soul.price_micro * 7) / 10);
  const toHouse = funding.funding === "free" ? 0 : charged - toSoul;
  const cost = {
    charged_micro: charged,
    to_soul_micro: toSoul,
    to_house_micro: toHouse,
    display: funding.funding === "free" ? `${cents(charged)} from free credit` : `${cents(charged)} charged`,
    rail: "credits" as const,
  };
  const status = verdict === "ALIGNED" ? "pass" : "fail";
  const structured = { status, verdict, blocking_count: blockingCount, top_1_issue: top1Issue, cost };
  return {
    structured,
    text: `Draft review: ${verdict} (${blockingCount} blocking). ${top1Issue} (${cost.display}).`,
    isError: false,
  };
}
