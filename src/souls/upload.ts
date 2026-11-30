// Upload pipeline (design 5.2): read, size, format, secrets, injection, check, commit.
// Stages run in order and stop at the first failure. A failure stores nothing: no R2 object, no soul, key,
// version, chunk or search row. The reply names a class and a line number and never repeats soul text or a match.
// A key appears in the success reply only. Nothing here logs soul text, findings text or keys.

import { hashChunks, ID_PATTERN, parseSoul, type ParsedSoul, type Problem } from "../anthropic/soul-format.ts";
import { makeNonce } from "../anthropic/prompt.ts";
import type { AnthropicClient } from "../anthropic/client.ts";
import type { SpendDeps } from "../answer/spend.ts";
import { errorBody, ERRORS, lineList, messages, type ErrorBody, type ErrorCode } from "../http/errors.ts";
import { ndjsonResponse, type Emit } from "../http/ndjson.ts";
import { json } from "../http/respond.ts";
import { ALPHABET, generateKey, newHandle } from "../keys/codec.ts";
import { hashIp, type KeyHasher } from "../keys/hash.ts";
import { giveBackQuota, takeQuota } from "../keys/quota.ts";
import type { Db } from "../keys/db.ts";
import { log } from "../log/redact.ts";
import { replaceContact, scan, totalContact, type ContactCounts, type ScanResult } from "../scrub/index.ts";
import { INVISIBLE_RE } from "../scrub/normalise.ts";
import { companyFactWarnings, type CompanyFactWarning } from "../scrub/company-facts.ts";
import { runCheck, type CheckMeta } from "./check.ts";
import { commitVersion, liveHashes } from "./store.ts";
import { publishVersion, summariseChange, type ChangedSummary } from "./publish.ts";
import { isSampleSoul } from "./sample.ts";

export const MAX_BYTES = 750_000;
export const UPLOADS_PER_IP_PER_DAY = 3;
const MAX_PROBLEMS_SHOWN = 50;

export type StageId = "read" | "size" | "format" | "secrets" | "injection" | "check" | "commit";
export const STAGES: readonly StageId[] = ["read", "size", "format", "secrets", "injection", "check", "commit"];

export interface UploadDeps {
  db: D1Database;
  bucket: R2Bucket;
  client: AnthropicClient;
  hasher: KeyHasher;
  /** Monthly spend cap in nano-USD (Config.monthlyCapNusd). */
  capNusd: number;
  checkModel: string;
  siteUrl?: string;
  priceMicro?: number;
  now?: () => number;
  /** Set when a new version is added to an existing soul (PUT /api/soul). The route has checked the soul key. */
  soulId?: string;
  /** Called once before the paid check. Return false when the daily upload quota is full. */
  takeSlot?: () => Promise<boolean>;
  /** Gives the slot back. Called when the check could not run or could not be read: that is our failure, not the uploader's. */
  returnSlot?: () => Promise<void>;
  /** Founder seeding (POST /api/admin/souls?demo=1): the soul is labelled "Demo soul". */
  markDemo?: boolean;
  /** The uploader's scrambled network (src/keys/origin.ts), kept beside a NEW soul for the farming watch. Not set on founder uploads. */
  originNet?: string;
  /** False keeps a passing upload as a draft (the admin demo route renames the soul before it publishes). Default: live at once. */
  publish?: boolean;
  /** The API key that owns a NEW soul (the MCP upload tool). Stored in the commit batch as souls.owner_key_id. */
  ownerKeyId?: string;
  /** The refusal when `takeSlot` says no. Default: the per-network wording of the REST upload. */
  quotaMessage?: string;
}

/** Error body for the reply. `not_text` is not in the shared table yet, so it is built here. */
export type UploadErrorBody = ErrorBody | { error: { code: "not_text"; message: string; charged_micro: 0 } & Record<string, unknown> };

export type UploadOutcome =
  | { ok: true; reply: UploadReply }
  | { ok: false; status: number; body: UploadErrorBody };

export interface UploadReply {
  soul_id: string;
  slug: string;
  /** Null when a new version is added to an existing soul: the key is never shown a second time. */
  soul_key: string | null;
  claim_url: string | null;
  key_file: { name: string; content: string } | null;
  version: number;
  /** "live" when the version was published with the upload; "draft" only if that last step failed. */
  state: "live" | "draft";
  chunk_count: number;
  /** True for the site's provided sample soul: a private test soul that never lists (Q6). */
  test_soul?: boolean;
  changed: ChangedSummary;
  intake_fields: string[];
  redacted: ContactCounts;
  check: {
    quality: number;
    tags: string[];
    summary: string;
    suggestions: Array<{ chunk_id: string; load_when: string; note: string }>;
    intake_suggestions: CheckMeta["intake"];
    findings: [];
    /**
     * Lines that may hold a client's or employer's fact in plain words (src/scrub/company-facts.ts). A warning for
     * the seller to look at, by class and line: it never blocks the upload and never carries the text.
     */
    warnings: CompanyFactWarning[];
  };
  next: string;
}

// ---------- body ----------

export type UploadBody = { ok: true; bytes: Uint8Array } | { ok: false; bytes: number | null };

/** Reads at most MAX_BYTES + 1 bytes. Content-Length is checked first, then the stream is counted. */
export async function readUploadBody(request: Request): Promise<UploadBody> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) return { ok: false, bytes: declared };
  if (!request.body) return { ok: true, bytes: new Uint8Array(0) };
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      return { ok: false, bytes: null };
    }
    parts.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.byteLength;
  }
  return { ok: true, bytes: all };
}

// ---------- helpers ----------

const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/** Linefeed-only text, plus the lines that hold a control character. Invisible characters stay: the scan counts them. */
export function readText(bytes: Uint8Array): { ok: true; text: string } | { ok: false; lines: number[] } {
  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { ok: false, lines: [] };
  }
  const text = decoded.replace(/\r\n?/g, "\n");
  const lines: number[] = [];
  text.split("\n").forEach((l, i) => {
    if (CONTROL_RE.test(l)) lines.push(i + 1);
  });
  return lines.length > 0 ? { ok: false, lines } : { ok: true, text };
}

export function stripInvisible(text: string): string {
  return text.replace(INVISIBLE_RE, "");
}

/** A url-safe slug base from the soul's title. Letters and digits only. */
export function slugBase(title: string | null): string {
  const base = (title ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return base || "soul";
}

function slugSuffix(): string {
  const b = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(b, (x) => ALPHABET[x % 32]!.toLowerCase()).join("");
}

function fail(code: ErrorCode, opts: { message?: string; extra?: Record<string, unknown> } = {}): UploadOutcome {
  return { ok: false, status: ERRORS[code].status, body: errorBody(code, opts) };
}

function failNotText(lines: number[]): UploadOutcome {
  const where = lines.length > 0 ? ` (${lineList(lines.slice(0, 5))} has a control character)` : "";
  return {
    ok: false,
    status: 422,
    body: {
      error: {
        code: "not_text",
        message: `This file isn’t plain text${where}. Nothing was saved. Save it as UTF-8 text and drop it again.`,
        charged_micro: 0,
        ...(lines.length > 0 ? { lines: lines.slice(0, 20) } : {})
      }
    }
  };
}

interface ProblemOut {
  code: string;
  id: string | null;
  line: number | null;
  detail?: Record<string, number>;
}

/** Problems for the reply: code, chunk id and line, plus numbers. An id is kept only if it has the shape of a chunk id. */
export function problemsForReply(problems: Problem[]): ProblemOut[] {
  return problems.slice(0, MAX_PROBLEMS_SHOWN).map((p) => {
    const idOk = typeof p.id === "string" && p.id.length <= 60 && ID_PATTERN.test(p.id);
    const out: ProblemOut = { code: p.code, id: idOk ? (p.id as string) : p.code === "no_about" ? "about" : null, line: p.line ?? null };
    if (p.detail) out.detail = p.detail;
    return out;
  });
}

function scanFail(sc: ScanResult): UploadOutcome | null {
  const pick = (code: "secret_found" | "injection_found" | "hidden_text") => sc.findings.filter((f) => f.code === code);
  const secrets = pick("secret_found");
  const findings = (list: typeof secrets) => list.map((f) => ({ class: f.class, line: f.line }));
  const lines = (list: typeof secrets) => [...new Set(list.map((f) => f.line))].sort((a, b) => a - b);
  if (secrets.length > 0) return fail("secret_found", { message: messages.secretFound(lines(secrets)), extra: { findings: findings(secrets) } });
  const inj = pick("injection_found");
  if (inj.length > 0) return fail("injection_found", { message: messages.injectionFound(lines(inj)), extra: { findings: findings(inj) } });
  const hid = pick("hidden_text");
  if (hid.length > 0) return fail("hidden_text", { message: messages.hiddenText(lines(hid)), extra: { findings: findings(hid) } });
  return null;
}

function keyFileContent(soulId: string, soulKey: string, siteUrl: string, now: number): string {
  return [
    "# Sell Your Soul: soul key",
    "# This file is the only proof that this soul is yours. Anyone who holds it can replace or delete the soul.",
    "# We store only a hash of it. Lose it and we can’t reset it.",
    `soul_id: ${soulId}`,
    `soul_key: ${soulKey}`,
    `open: ${siteUrl}/key`,
    `created: ${new Date(now).toISOString().replace(/\.\d+Z$/, "Z")}`,
    ""
  ].join("\n");
}

/** Counts of findings by class, for the check stage message. */
function countOf(findings: Array<{ class: string; line: number }>, classes: string[]): number {
  return new Set(findings.filter((f) => classes.includes(f.class)).map((f) => f.line)).size || 1;
}

// ---------- the pipeline ----------

export async function runUpload(deps: UploadDeps, body: UploadBody, emit: Emit = () => undefined): Promise<UploadOutcome> {
  const now = deps.now ?? Date.now;
  const stage = (id: StageId, state: "running" | "passed" | "failed", extra: Record<string, unknown> = {}) =>
    emit({ type: "stage", stage: id, state, ...extra });
  const stop = (id: StageId, out: UploadOutcome): UploadOutcome => {
    stage(id, "failed", out.ok ? {} : { code: (out.body.error as { code: string }).code });
    return out;
  };

  // 1 read
  stage("read", "running");
  let text = "";
  if (body.ok) {
    const r = readText(body.bytes);
    if (!r.ok) return stop("read", failNotText(r.lines));
    text = r.text;
  }
  stage("read", "passed");

  // 2 size
  stage("size", "running");
  if (!body.ok) {
    const message = body.bytes !== null ? messages.fileTooBig(body.bytes, MAX_BYTES) : `This soul is over ${MAX_BYTES.toLocaleString("en-US")} bytes. The limit is ${MAX_BYTES.toLocaleString("en-US")}. Nothing was saved. Trim it and drop it again.`;
    return stop("size", fail("file_too_big", { message, extra: { limit: MAX_BYTES } }));
  }
  if (body.bytes.length > MAX_BYTES) return stop("size", fail("file_too_big", { message: messages.fileTooBig(body.bytes.length, MAX_BYTES), extra: { limit: MAX_BYTES } }));
  stage("size", "passed", { bytes: body.bytes.length });

  // 3 format
  stage("format", "running");
  const stripped = stripInvisible(text);
  const first: ParsedSoul = parseSoul(stripped);
  const sc = scan(text);
  if (!first.ok) {
    // Soul text can hold a secret anywhere, including in a heading. A secret is reported before a format problem.
    if (sc.verdict === "secret_found") return stop("format", scanFail(sc) as UploadOutcome);
    const noHeadings = first.chunks.length === 0 && !first.problems.some((p) => p.code === "bad_heading");
    if (noHeadings) return stop("format", fail("not_in_format", { extra: { prompt_url: "/sell-your-soul.md" } }));
    const example = first.problems.find((p) => p.id && p.line && ID_PATTERN.test(p.id) && p.id.length <= 60);
    return stop(
      "format",
      fail("format_problems", {
        message: messages.formatProblems(first.problems.length, example ? { id: example.id as string, line: example.line as number } : undefined),
        extra: { problems: problemsForReply(first.problems), problem_count: first.problems.length }
      })
    );
  }
  stage("format", "passed", { chunks: first.chunks.length });

  // 4 secrets: a key or token fails the upload. Contact data is replaced by placeholders and counted.
  stage("secrets", "running");
  const secretFail = sc.findings.some((f) => f.code === "secret_found") ? scanFail({ verdict: "secret_found", findings: sc.findings.filter((f) => f.code === "secret_found") }) : null;
  if (secretFail) return stop("secrets", secretFail);
  const contact = replaceContact(stripped);
  const stored = contact.text;
  const bytes = new TextEncoder().encode(stored).length;
  if (bytes > MAX_BYTES) return stop("secrets", fail("file_too_big", { message: messages.fileTooBig(bytes, MAX_BYTES), extra: { limit: MAX_BYTES } }));
  stage("secrets", "passed", { redacted: totalContact(contact.counts) });

  // 5 injection and hidden text, then one more scan of the text that will be stored
  stage("injection", "running");
  const injFail = scanFail({ verdict: sc.verdict, findings: sc.findings.filter((f) => f.code !== "secret_found") });
  if (injFail) return stop("injection", injFail);
  const rescan = scan(stored);
  const rescanFail = rescan.verdict === "clean" ? null : scanFail(rescan);
  if (rescanFail) return stop("injection", rescanFail);
  const parsed = parseSoul(stored);
  if (!parsed.ok) {
    return stop("injection", fail("format_problems", { message: messages.formatProblems(parsed.problems.length), extra: { problems: problemsForReply(parsed.problems), problem_count: parsed.problems.length } }));
  }
  stage("injection", "passed");

  // The soul id is a public handle. A new version of an existing soul keeps its id.
  const soulId = deps.soulId ?? newHandle("soul");
  if (deps.soulId) {
    const row = await deps.db.prepare("SELECT status FROM souls WHERE id = ?").bind(deps.soulId).first<{ status: string }>();
    if (!row || (row.status !== "draft" && row.status !== "listed")) return stop("check", fail("soul_unavailable"));
  }

  // 6 check (the only paid stage)
  stage("check", "running");
  if (deps.takeSlot && !(await deps.takeSlot())) {
    return stop(
      "check",
      fail("quota_full", { message: deps.quotaMessage ?? `This network has used its ${UPLOADS_PER_IP_PER_DAY} uploads for today. Nothing was saved. Come back tomorrow.` })
    );
  }
  const spend: SpendDeps = { db: deps.db, capNusd: deps.capNusd, now: deps.now };
  const verdict = await runCheck({ client: deps.client, spend, model: deps.checkModel }, soulId, stored, parsed.chunks, parsed.lineCount, (parsed.intake ?? []).map((f) => f.name));
  if (!verdict.ok) {
    const lines = verdict.lines;
    const findings = verdict.findings.map((f) => ({ class: f.class, line: f.line }));
    switch (verdict.code) {
      case "injection_found":
        return stop("check", fail("injection_found", { message: messages.injectionFound(lines), extra: { findings } }));
      case "secret_found":
        return stop("check", fail("secret_found", { message: messages.secretFound(lines), extra: { findings } }));
      case "names_found": {
        const n = countOf(verdict.findings, verdict.personal ? ["personal"] : ["names"]);
        const message = verdict.personal
          ? `We found what look like personal details on ${lineList(lines)}. Nothing was saved. Replace them with placeholders such as [email] and drop the file again.`
          : messages.namesFound(lines, n);
        return stop("check", fail("names_found", { message, extra: { findings } }));
      }
      case "too_thin":
        return stop("check", fail("too_thin"));
      default:
        // The check did not give a verdict (model error, timeout, spend cap, unreadable reply). The file was
        // not judged, so the day's slot goes back; a failed give-back must not hide the real error.
        if (deps.takeSlot && deps.returnSlot) await deps.returnSlot().catch(() => {});
        return stop("check", fail("scan_unavailable"));
    }
  }
  stage("check", "passed", { quality: verdict.meta.quality });

  // 7 commit
  stage("commit", "running");
  const hashes = await hashChunks(parsed.chunks);
  const before = deps.soulId ? await liveHashes(deps.db, soulId) : {};
  const title = parsed.title ? stripInvisible(parsed.title).slice(0, 80) : null;
  const meta = { name: title, domain: verdict.meta.tags[0] ?? null };
  const soulKey = deps.soulId ? null : generateKey("ssk");
  const base = slugBase(title);
  const created = now();
  const done = await commitVersion({
    db: deps.db,
    bucket: deps.bucket,
    hasher: deps.hasher,
    now: created,
    soulId,
    first: soulKey
      ? {
          slug: `${base}-${slugSuffix()}`,
          slugRetries: [`${base}-${slugSuffix()}`, `${base}-${slugSuffix()}`],
          soulKey,
          nonce: makeNonce(),
          priceMicro: deps.priceMicro,
          ...(deps.ownerKeyId ? { ownerKeyId: deps.ownerKeyId } : {})
        }
      : undefined,
    text: stored,
    bytes,
    chunks: parsed.chunks,
    hashes,
    intake: parsed.intake,
    check: verdict.meta,
    meta
  });
  if (!done.ok) return stop("commit", fail("scan_unavailable"));
  // Q6: the provided sample soul stays a private test soul (publish sets public = 0 when is_test = 1).
  const sample = await isSampleSoul(stripped);
  if (sample) await deps.db.prepare("UPDATE souls SET is_test = 1 WHERE id = ?").bind(soulId).run();
  if (deps.markDemo) await deps.db.prepare("UPDATE souls SET is_demo = 1 WHERE id = ?").bind(soulId).run();
  // Where a new soul came from, for the farming watch. A side record: a failure here never fails the upload.
  if (deps.originNet && soulKey) {
    await deps.db
      .prepare("INSERT INTO soul_origins (soul_id, net, created_at) VALUES (?, ?, ?) ON CONFLICT (soul_id) DO NOTHING")
      .bind(soulId, deps.originNet, created)
      .run()
      .catch(() => undefined);
  }
  // A passing upload is live at once: there is no separate confirm step (founder's decision, 15 Nov 2026).
  // The owner replaces or deletes it later with the soul key. Publishing is its own batch, after the commit
  // batch and after is_test is set (a test soul must never list publicly). If it fails, the upload stands as
  // a draft, the key is still returned, and POST /api/soul/versions/:n/publish finishes the job.
  let state: "live" | "draft" = "draft";
  if (deps.publish !== false) {
    try {
      const pub = await publishVersion(deps.db, soulId, done.version, created);
      if (pub.ok) state = "live";
      else log("upload.publish_failed", { soul: soulId, reason: pub.reason });
    } catch (e) {
      log("upload.publish_failed", { soul: soulId, reason: e instanceof Error ? e.name : "unknown" });
    }
  }
  stage("commit", "passed");

  const site = (deps.siteUrl ?? "").replace(/\/+$/, "");
  const slug = done.slug ?? (await soulSlug(deps.db, soulId));
  log("upload.done", { soul: soulId, version: done.version, chunks: parsed.chunks.length, bytes, redacted: totalContact(contact.counts), cost_nusd: verdict.costNano });
  const reply: UploadReply = {
    soul_id: soulId,
    slug,
    soul_key: soulKey,
    claim_url: soulKey ? `${site}/key#${soulKey}` : null,
    key_file: soulKey ? { name: `${slug}.soulkey`, content: keyFileContent(soulId, soulKey, site, created) } : null,
    version: done.version,
    state,
    chunk_count: parsed.chunks.length,
    ...(sample ? { test_soul: true } : {}),
    changed: summariseChange(before, hashes),
    intake_fields: (parsed.intake ?? []).map((f) => f.name),
    redacted: contact.counts,
    check: {
      quality: verdict.meta.quality,
      tags: verdict.meta.tags,
      summary: verdict.meta.summary,
      suggestions: verdict.meta.suggestions.map((s) => ({ chunk_id: s.id, load_when: s.kind === "load_when" ? s.text : "", note: s.kind === "split" ? s.text : "" })),
      intake_suggestions: verdict.meta.intake,
      findings: [],
      warnings: companyFactWarnings(stored)
    },
    next:
      state === "live"
        ? "This version is live. Keep the soul key: it is the only way to replace or delete this soul."
        : "This version is saved as a draft. Confirm it with your soul key to make it live."
  };
  return { ok: true, reply };
}

async function soulSlug(db: D1Database, soulId: string): Promise<string> {
  const row = await db.prepare("SELECT slug FROM souls WHERE id = ?").bind(soulId).first<{ slug: string }>();
  return row?.slug ?? soulId;
}

/** One quota slot per upload, per IP hash per day. The hash is HMAC(IP_SALT, ip + UTC date); the IP is never stored. */
export function uploadSlot(db: D1Database, ipSalt: string, ip: string, now: Date = new Date()): () => Promise<boolean> {
  return async () => takeQuota(db as unknown as Db, `upload:${await hashIp(ipSalt, ip, now)}`, now, UPLOADS_PER_IP_PER_DAY);
}

/** The matching give-back for `uploadSlot`, for an upload whose check we could not run. */
export function uploadSlotBack(db: D1Database, ipSalt: string, ip: string, now: Date = new Date()): () => Promise<void> {
  return async () => giveBackQuota(db as unknown as Db, `upload:${await hashIp(ipSalt, ip, now)}`, now);
}

/** The HTTP shape: NDJSON for a client that asks for it, one JSON reply for everyone else. */
export async function handleUpload(request: Request, deps: UploadDeps): Promise<Response> {
  const body = await readUploadBody(request);
  const wantsStream = (request.headers.get("accept") ?? "").includes("application/x-ndjson");
  if (wantsStream) {
    return ndjsonResponse(async (emit) => {
      const out = await runUpload(deps, body, emit);
      if (out.ok) emit({ type: "done", ...out.reply });
      else emit({ type: "error", ...out.body });
    });
  }
  const out = await runUpload(deps, body);
  return out.ok ? json(out.reply, 201) : json(out.body, out.status);
}
