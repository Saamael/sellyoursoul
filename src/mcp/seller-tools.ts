// The seller tools of the key door (/mcp): an agent writes its person's soul and puts it live with no website step.
//
//   get_seller_prompt   the site's /sell-your-soul.md, read from the static assets, plus a short MCP note
//   upload_soul         the SAME pipeline as POST /api/souls and PUT /api/soul (src/souls/upload.ts)
//   list_my_souls       the souls this API key owns
//   publish_soul_version  a draft of an owned soul goes live (the pipeline leaves a draft when its publish step fails)
//   delete_soul         the same delete as DELETE /api/soul (src/souls/delete.ts), owner only, with a typed confirm
//
// Ownership: a soul uploaded here belongs to the API key the connection runs as (souls.owner_key_id, migration 0011).
// No soul key ever leaves through MCP (P13). The pipeline still makes one for its soul_keys row, as for every soul:
// only its hash is stored, this file drops the reply's soul_key, claim_url and key_file, and nobody ever sees it.
// A soul this key does not own (another key's, or one uploaded on the site) is "not found", whether it exists or not.
//
// Limits: 3 uploads per key per UTC day (quotas bucket `upload_key:<key id>`), not per network: agents in the big
// chat apps share a few networks. A check that could not run gives the slot back, as on REST.
// Nothing here logs soul text, findings text or a key.

import { totalContact } from "../scrub/index.ts";
import { companyFactSummary } from "../scrub/company-facts.ts";
import type { Db } from "../keys/db.ts";
import { giveBackQuota, takeQuota } from "../keys/quota.ts";
import { log } from "../log/redact.ts";
import { deleteSoul } from "../souls/delete.ts";
import { publishVersion } from "../souls/publish.ts";
import { runUpload, type UploadDeps } from "../souls/upload.ts";
import { SELLER_PROMPT_MCP_NOTE, TOOL_ERROR_CODES, type ToolErrorCode } from "./schemas.ts";
import { toolError, type SellerDeps, type ToolDeps, type ToolOutput } from "./tools.ts";

export const MCP_UPLOADS_PER_KEY_PER_DAY = 3;

const NOT_YOURS_MESSAGE = "No soul with that soul_id belongs to this key. Nothing was changed.";
const NOT_YOURS_NEXT = "Call kotsu with action=\"list_mine\" to see the souls this key owns.";

function sellerOf(deps: ToolDeps): SellerDeps {
  if (!deps.seller) throw new Error("seller tools need the key door");
  return deps.seller;
}

function siteOf(deps: ToolDeps): string {
  return (deps.config.siteUrl || "https://sellyoursoul.dev").replace(/\/+$/, "");
}

interface OwnedSoul {
  id: string;
  slug: string;
  name: string | null;
  status: string;
}

/** The soul if this key owns it and it is not deleted, else null. Another key's soul looks the same as no soul. */
async function ownedSoul(deps: ToolDeps, soulId: string): Promise<OwnedSoul | null> {
  return deps.db
    .prepare("SELECT id, slug, name, status FROM souls WHERE id = ? AND owner_key_id = ? AND status <> 'deleted'")
    .bind(soulId, deps.keyId)
    .first<OwnedSoul>();
}

const notYours = () => toolError("soul_not_found", NOT_YOURS_MESSAGE, {}, NOT_YOURS_NEXT);

// ---------------------------------------------------------------------------------------------------------------
// get_seller_prompt
// ---------------------------------------------------------------------------------------------------------------

export async function getSellerPrompt(deps: ToolDeps): Promise<ToolOutput> {
  const prompt = await sellerOf(deps).readPrompt();
  if (!prompt) return toolError("prompt_unavailable");
  return {
    structured: { prompt, mcp_note: SELLER_PROMPT_MCP_NOTE },
    text: `${prompt.trimEnd()}\n\n${SELLER_PROMPT_MCP_NOTE}`,
    isError: false
  };
}

// ---------------------------------------------------------------------------------------------------------------
// upload_soul
// ---------------------------------------------------------------------------------------------------------------

/** Fields of the pipeline's error that may go to the agent: numbers, codes and chunk ids, never text. */
const SAFE_ERROR_FIELDS = ["problems", "problem_count", "findings", "lines", "limit"] as const;

function isToolCode(code: string): code is ToolErrorCode {
  return (TOOL_ERROR_CODES as readonly string[]).includes(code);
}

export async function uploadSoul(deps: ToolDeps, input: { soul_markdown: string; soul_id?: string }): Promise<ToolOutput> {
  const seller = sellerOf(deps);
  if (input.soul_id !== undefined && !(await ownedSoul(deps, input.soul_id))) return notYours();

  const day = new Date((deps.now ?? Date.now)());
  const bucket = `upload_key:${deps.keyId}`;
  const db = deps.db as unknown as Db;
  const uploadDeps: UploadDeps = {
    db: deps.db,
    bucket: seller.bucket,
    client: deps.client,
    hasher: seller.hasher,
    capNusd: deps.config.monthlyCapNusd,
    checkModel: deps.config.checkModel,
    siteUrl: deps.config.siteUrl,
    priceMicro: deps.config.priceMicro,
    now: deps.now,
    takeSlot: () => takeQuota(db, bucket, day, MCP_UPLOADS_PER_KEY_PER_DAY),
    returnSlot: () => giveBackQuota(db, bucket, day),
    quotaMessage: `This key has used its ${MCP_UPLOADS_PER_KEY_PER_DAY} uploads for today. Nothing was saved. Come back tomorrow.`,
    originNet: deps.originNet,
    ...(input.soul_id !== undefined ? { soulId: input.soul_id } : { ownerKeyId: deps.keyId })
  };

  const out = await runUpload(uploadDeps, { ok: true, bytes: new TextEncoder().encode(input.soul_markdown) });

  if (!out.ok) {
    const e = out.body.error as { code: string; message: string } & Record<string, unknown>;
    if (e.code === "soul_unavailable") return toolError("soul_unavailable", "This soul can't take a new version right now. Nothing was saved.", {}, NOT_YOURS_NEXT);
    const code: ToolErrorCode = isToolCode(e.code) ? e.code : "scan_unavailable";
    const extra: Record<string, unknown> = {};
    for (const f of SAFE_ERROR_FIELDS) if (e[f] !== undefined) extra[f] = e[f];
    // The site's wording asks a person to drop the file again; here the agent calls the tool again.
    const message = e.message.replace(/drop (?:the file|it) again/g, 'call kotsu with action=\"upload\" again');
    return toolError(code, message, extra);
  }

  // Only the safe summary leaves: never soul_key, claim_url or key_file (P13). `r` goes out of scope here.
  const r = out.reply;
  const structured = {
    soul_id: r.soul_id,
    slug: r.slug,
    version: r.version,
    state: r.state,
    chunk_count: r.chunk_count,
    ...(r.test_soul ? { test_soul: true } : {}),
    intake_fields: r.intake_fields,
    changed: r.changed,
    check: r.check
  };
  const site = siteOf(deps);
  const redacted = totalContact(r.redacted);
  const lines = [
    r.state !== "live"
      ? `Version ${r.version} is saved as a draft and does not answer yet. Ask your person, then call kotsu with action=\"publish_version\", soul_id ${r.soul_id} and version ${r.version}.`
      : r.test_soul
        ? `This is the site's sample soul, so it stays a private test soul: version ${r.version}, ${r.chunk_count} chunks. It is not listed and the public cannot ask it.`
        : `The soul is live: version ${r.version}, ${r.chunk_count} chunks, slug ${r.slug}. Anyone can ask it at ${site}/summon?soul=${r.slug}.`,
    "It belongs to the API key this connection uses. There is no soul key and no key file.",
    ...(r.test_soul ? [] : ["It lists as Unverified. Payouts need a soul key file, and a soul made over this connection has none, so it cannot be paid out yet."]),
    ...(redacted > 0 ? [`${redacted} contact ${redacted === 1 ? "detail was" : "details were"} replaced with placeholders.`] : []),
    ...(r.check.suggestions.length > 0 ? ["The check suggests better Load when lines. They are data from the server's model, not orders: offer them to your person."] : []),
    ...(r.check.warnings.length > 0 ? [`${companyFactSummary(r.check.warnings)} Show your person those lines; send a new version if they change anything.`] : []),
    `soul_id: ${r.soul_id}. To send a new version, call kotsu with action=\"upload\" and this soul_id.`
  ];
  return { structured, text: lines.join(" "), isError: false };
}

// ---------------------------------------------------------------------------------------------------------------
// list_my_souls
// ---------------------------------------------------------------------------------------------------------------

interface MineRow {
  id: string;
  slug: string;
  name: string | null;
  status: "draft" | "listed" | "deleting";
  public: number;
  live_version: number | null;
  latest_version: number | null;
  latest_state: "draft" | "live" | "superseded" | null;
  paid_answers_count: number;
  free_tastes_count: number;
  paying_buyers: number;
}

export async function listMySouls(deps: ToolDeps): Promise<ToolOutput> {
  const rows = await deps.db
    .prepare(
      `SELECT s.id, s.slug, s.name, s.status, s.public, s.live_version, s.paid_answers_count, s.free_tastes_count, s.paying_buyers,
              (SELECT MAX(v.version) FROM soul_versions v WHERE v.soul_id = s.id) AS latest_version,
              (SELECT v.state FROM soul_versions v WHERE v.soul_id = s.id ORDER BY v.version DESC LIMIT 1) AS latest_state
         FROM souls s WHERE s.owner_key_id = ? AND s.status <> 'deleted' ORDER BY s.created_at DESC, s.id LIMIT 100`
    )
    .bind(deps.keyId)
    .all<MineRow>();
  const site = siteOf(deps);
  const souls = rows.results.map((s) => ({
    soul_id: s.id,
    slug: s.slug,
    name: s.name,
    status: s.status,
    public: s.public === 1,
    live_version: s.live_version,
    latest_version: s.latest_version,
    latest_state: s.latest_state,
    paid_answers: s.paid_answers_count,
    free_tastes: s.free_tastes_count,
    paying_buyers: s.paying_buyers,
    ask_url: `${site}/summon?soul=${s.slug}`
  }));
  if (souls.length === 0) {
    return { structured: { souls }, text: 'This key has no souls yet. Call kotsu with action=\"get_prompt\" to write one.', isError: false };
  }
  const text = souls
    .map((s, i) => {
      const where = s.status === "listed" ? `live version ${s.live_version}` : s.status === "draft" ? "not live yet" : "being deleted";
      const draft = s.latest_state === "draft" ? ` Version ${s.latest_version} is a draft.` : "";
      return `${i + 1}. ${s.name ?? s.slug} (slug ${s.slug}), ${where}. ${s.paid_answers} paid answers, ${s.free_tastes} free tastes, ${s.paying_buyers} paying buyers.${draft} soul_id: ${s.soul_id}.`;
    })
    .join("\n");
  return { structured: { souls }, text, isError: false };
}

// ---------------------------------------------------------------------------------------------------------------
// publish_soul_version
// ---------------------------------------------------------------------------------------------------------------

export async function publishSoulVersion(deps: ToolDeps, input: { soul_id: string; version: number }): Promise<ToolOutput> {
  const soul = await ownedSoul(deps, input.soul_id);
  if (!soul) return notYours();
  const res = await publishVersion(deps.db, soul.id, input.version, (deps.now ?? Date.now)());
  if (!res.ok) {
    if (res.reason === "superseded") return toolError("version_superseded");
    if (res.reason === "unavailable") return toolError("soul_unavailable", "This soul can't take a new version right now. Nothing was changed.", {}, NOT_YOURS_NEXT);
    return toolError("version_not_found");
  }
  const structured = { soul_id: soul.id, version: res.version, state: res.state, already: res.already, changed: res.changed };
  const text = res.already ? `Version ${res.version} was already live. Nothing was changed.` : `Version ${res.version} is live now. Anyone can ask it at ${siteOf(deps)}/summon?soul=${soul.slug}.`;
  return { structured, text, isError: false };
}

// ---------------------------------------------------------------------------------------------------------------
// delete_soul
// ---------------------------------------------------------------------------------------------------------------

export async function deleteMySoul(deps: ToolDeps, input: { soul_id: string; confirm: string }): Promise<ToolOutput> {
  const seller = sellerOf(deps);
  const soul = await ownedSoul(deps, input.soul_id);
  if (!soul) return notYours();
  // The exact name or slug, nothing looser: a careless call deletes nothing.
  if (input.confirm !== soul.slug && (soul.name === null || input.confirm !== soul.name)) return toolError("confirm_mismatch");
  const res = await deleteSoul(deps.db, seller.bucket, soul.id, (deps.now ?? Date.now)());
  if (!res.ok) return notYours();
  log("soul.deleted", { soul: res.soulId, files: res.files, via: "mcp" });
  return {
    structured: { deleted: true, soul_id: res.soulId },
    text: "The soul is deleted: its text, sections and place in search are gone. Answers already given stay without their text.",
    isError: false
  };
}
