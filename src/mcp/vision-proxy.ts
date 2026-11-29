// Unified Visual RAG Router (`kotsu_vision` top-level MCP tool).
// Runs Tier-1 deterministic inspection, crops, Pantone, composition, ELA/forensics, and bounded diffs
// natively at the Cloudflare edge via `kotsu_vision_core.wasm`, sharing tenant-scoped `img_<sha>` blobs
// in R2 and routing Tier-2 neural/GPU or 4K/8K spillover jobs to `VISION_MCP_URL` (`vision.kotsulab.org`).

import type { Env } from "../env.ts";
import { post } from "../ledger/post.ts";
import { buyerBalanceId, freeBalanceId } from "../ledger/service.ts";
import { readBalances } from "./tools.ts";
import {
  VISION_ACTIONS,
  visionPriceMicro,
  type VisionAction,
  type VisionImageBlock,
  type VisionToolInput,
  type VisionToolResult,
} from "./vision-types.ts";
import {
  bytesToBase64,
  sniffImageDimensions,
  wasmComposition,
  wasmDiff,
  wasmForensics,
  wasmInspectBundle,
  wasmPantone,
  wasmZoomBundle,
  wasmZoomPairBundle,
} from "./vision-wasm.ts";

export { VISION_ACTIONS, type VisionAction, type VisionImageBlock, type VisionToolInput, type VisionToolResult };

export interface VisionCallOptions {
  fetchImpl?: typeof fetch;
  db?: D1Database;
  keyId?: string;
  now?: () => number;
}

const SINGLE_MAX_BYTES = 8_000_000;
const SINGLE_MAX_PIXELS = 12_000_000;
const DIFF_MAX_COMBINED_BYTES = 3_000_000;
const DIFF_MAX_EACH_PIXELS = 1_000_000;

/**
 * Per-operation pixel caps for the edge WASM path (width x height of each input image). Above a cap the call is
 * refused before any credit is held, with a free `image_too_large` reply: the GPU backend that used to take the
 * spillover is not deployed for launch, and a huge decode can exhaust the Worker's memory.
 */
export const WASM_PIXEL_CAPS = {
  check_ai_and_forensics: 2_900_000,
  inspect_image: 4_600_000,
  diff_images: 1_000_000,
} as const;

/** Bytes of SHA-256 kept in an image handle: 16 bytes, 32 hex characters (128 bits). */
export const HANDLE_BYTES = 16;
export const HANDLE_RE = /^img_[0-9a-f]{32}$/i;
const R2_MAX_CACHE_BYTES = 15_000_000;
const BLOB_PREFIX = "vision-blobs/";

interface ResolvedSource {
  rawInput: string;
  handle?: string;
  bytes?: Uint8Array;
  mime?: "image/png" | "image/jpeg";
  width?: number;
  height?: number;
  remoteUrl?: string;
}

function isPrivateOrLocalIpLiteral(host: string): boolean {
  // Check IPv4-mapped IPv6 forms (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  const mappedV4 = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i.exec(host);
  if (mappedV4) return isPrivateOrLocalIpLiteral(mappedV4[1]!);

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    return (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (host.includes(":")) {
    const low = host.toLowerCase();
    return (
      low === "::1" ||
      low === "::" ||
      low.startsWith("fe80:") ||
      low.startsWith("fc") ||
      low.startsWith("fd") ||
      low.startsWith("::ffff:7f") ||
      low.startsWith("::ffff:0a") ||
      low.startsWith("::ffff:a9fe:") ||
      low.startsWith("::ffff:c0a8:")
    );
  }
  return false;
}

export function isPrivateOrLocalUrl(rawUrl: string): boolean {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return true;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return true;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }
  return isPrivateOrLocalIpLiteral(host);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function computeHandle(bytes: Uint8Array): Promise<string> {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const digest = await crypto.subtle.digest("SHA-256", buf);
  const arr = new Uint8Array(digest);
  let hex = "";
  // 128 bits: two different images get the same handle only by a SHA-256 prefix collision. The 48-bit handle used
  // before 29 Nov 2026 could be matched by brute force in seconds.
  for (let i = 0; i < HANDLE_BYTES; i++) hex += arr[i]!.toString(16).padStart(2, "0");
  return `img_${hex}`;
}

async function putBlobCache(
  env: Env,
  tenantScope: string,
  handle: string,
  bytes: Uint8Array,
  mime: "image/png" | "image/jpeg",
): Promise<void> {
  if (!env.SOULS || bytes.byteLength > R2_MAX_CACHE_BYTES) return;
  try {
    await env.SOULS.put(`${BLOB_PREFIX}${tenantScope}/${handle}`, bytes, {
      httpMetadata: { contentType: mime },
    });
  } catch {
    // R2 cache is best-effort in minimal Worker test envs
  }
}

async function getBlobCache(env: Env, tenantScope: string, handle: string): Promise<Uint8Array | null> {
  if (!env.SOULS) return null;
  try {
    const obj = await env.SOULS.get(`${BLOB_PREFIX}${tenantScope}/${handle}`);
    if (!obj) return null;
    return new Uint8Array(await obj.arrayBuffer());
  } catch {
    return null;
  }
}

async function readStreamBounded(res: Response, maxBytes: number): Promise<Uint8Array | null> {
  const cl = res.headers.get("content-length");
  if (cl && Number(cl) > maxBytes) return null;
  if (!res.body) {
    const arr = new Uint8Array(await res.arrayBuffer());
    return arr.byteLength <= maxBytes ? arr : null;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    }
  } catch {
    return null;
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.byteLength;
  }
  return merged;
}

async function resolveImageSource(
  env: Env,
  tenantScope: string,
  src: string,
  fetchImpl: typeof fetch,
): Promise<ResolvedSource> {
  const trimmed = src.trim();
  if (!trimmed) return { rawInput: trimmed };

  if (HANDLE_RE.test(trimmed)) {
    const bytes = await getBlobCache(env, tenantScope, trimmed);
    if (bytes) {
      const info = sniffImageDimensions(bytes);
      return {
        rawInput: trimmed,
        handle: trimmed,
        bytes,
        mime: info?.mime,
        width: info?.width,
        height: info?.height,
      };
    }
    return { rawInput: trimmed, handle: trimmed };
  }

  const dataMatch = /^data:(image\/(?:png|jpeg|jpg));base64,(.+)$/is.exec(trimmed);
  if (dataMatch) {
    try {
      const bytes = base64ToBytes(dataMatch[2]!);
      const info = sniffImageDimensions(bytes);
      const handle = await computeHandle(bytes);
      const mime = info?.mime ?? (dataMatch[1]!.toLowerCase().includes("png") ? "image/png" : "image/jpeg");
      await putBlobCache(env, tenantScope, handle, bytes, mime);
      return {
        rawInput: trimmed,
        handle,
        bytes,
        mime,
        width: info?.width,
        height: info?.height,
      };
    } catch {
      return { rawInput: trimmed };
    }
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    if (isPrivateOrLocalUrl(trimmed)) {
      throw new Error("ssrf_blocked: private or local URL refused");
    }
    try {
      const res = await fetchImpl(trimmed, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const buf = await readStreamBounded(res, R2_MAX_CACHE_BYTES);
        if (buf) {
          const info = sniffImageDimensions(buf);
          if (info) {
            const handle = await computeHandle(buf);
            await putBlobCache(env, tenantScope, handle, buf, info.mime);
            return {
              rawInput: trimmed,
              handle,
              bytes: buf,
              mime: info.mime,
              width: info.width,
              height: info.height,
              remoteUrl: trimmed,
            };
          }
        }
      }
    } catch {
      // Fall back cleanly to forwarding URL unless explicit unreachable error needed
    }
    return { rawInput: trimmed, remoteUrl: trimmed };
  }

  return { rawInput: trimmed };
}

function toPixelBbox(bbox: number[], width: number, height: number): [number, number, number, number] {
  const [x0, y0, x1, y1] = bbox as [number, number, number, number];
  const normalized =
    x0 >= 0 &&
    y0 >= 0 &&
    x1 <= 1 &&
    y1 <= 1 &&
    (x0 < 1 || y0 < 1 || x1 < 1 || y1 < 1) &&
    width > 2 &&
    height > 2;
  if (normalized) {
    return [
      Math.max(0, Math.floor(x0 * width)),
      Math.max(0, Math.floor(y0 * height)),
      Math.min(width, Math.ceil(x1 * width)),
      Math.min(height, Math.ceil(y1 * height)),
    ];
  }
  return [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)];
}

function singleFitsWasm(r: ResolvedSource): r is ResolvedSource & { bytes: Uint8Array; width: number; height: number } {
  if (!r.bytes || !r.width || !r.height) return false;
  if (r.bytes.byteLength > SINGLE_MAX_BYTES) return false;
  return r.width * r.height <= SINGLE_MAX_PIXELS;
}

function diffFitsWasm(a: ResolvedSource, b: ResolvedSource): boolean {
  if (!a.bytes || !b.bytes || !a.width || !a.height || !b.width || !b.height) return false;
  if (a.bytes.byteLength + b.bytes.byteLength > DIFF_MAX_COMBINED_BYTES) return false;
  return a.width * a.height <= DIFF_MAX_EACH_PIXELS && b.width * b.height <= DIFF_MAX_EACH_PIXELS;
}

function serializeForRemote(resolved: ResolvedSource | null, fallback?: string): string | undefined {
  if (!resolved) return fallback;
  if (resolved.remoteUrl) return resolved.remoteUrl;
  if (resolved.bytes && resolved.mime && resolved.rawInput.startsWith("img_")) {
    return `data:${resolved.mime};base64,${bytesToBase64(resolved.bytes)}`;
  }
  if (resolved.rawInput) return resolved.rawInput;
  return fallback;
}

function parseJsonRpcResponse(rawBody: string): { text: string; parsedJson?: unknown; images: VisionImageBlock[]; isError: boolean } {
  let payloadText = rawBody;
  if (!rawBody.trimStart().startsWith("{")) {
    for (const line of rawBody.split("\n")) {
      if (line.startsWith("data:")) {
        payloadText = line.slice(5).trim();
      }
    }
  }
  try {
    const rpc = JSON.parse(payloadText) as {
      error?: { message?: string };
      result?: { isError?: boolean; content?: Array<{ type?: string; text?: string; data?: string; mimeType?: string }> };
    };
    if (rpc.error) {
      return { text: rpc.error.message ?? rawBody.slice(0, 2000), images: [], isError: true };
    }
    const content = rpc.result?.content ?? [];
    const texts: string[] = [];
    const images: VisionImageBlock[] = [];
    for (const item of content) {
      if (item.type === "text" && typeof item.text === "string") {
        texts.push(item.text);
      } else if (item.type === "image" && typeof item.data === "string" && typeof item.mimeType === "string") {
        images.push({ type: "image", data: item.data, mimeType: item.mimeType });
      }
    }
    const joinedText = texts.length > 0 ? texts.join("\n") : rawBody.slice(0, 8000);
    let parsedJson: unknown;
    if (texts[0]?.trimStart().startsWith("{")) {
      try {
        parsedJson = JSON.parse(texts[0]);
      } catch {
        // plain prose text
      }
    }
    return {
      text: joinedText,
      parsedJson,
      images,
      isError: rpc.result?.isError === true,
    };
  } catch {
    return { text: rawBody.slice(0, 8000), images: [], isError: false };
  }
}

export async function kotsuVisionTool(
  env: Env,
  input: VisionToolInput,
  fetchOrOpts: typeof fetch | VisionCallOptions = fetch,
): Promise<VisionToolResult> {
  const opts: VisionCallOptions =
    typeof fetchOrOpts === "function" ? { fetchImpl: fetchOrOpts } : fetchOrOpts;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const endpoint = (env.VISION_MCP_URL ?? "https://vision.kotsulab.org/mcp").trim();
  const useWasm = env.VISION_EDGE_WASM !== "0";
  const tenantScope = opts.keyId ?? "anon";
  const now = (opts.now ?? Date.now)();

  let primarySrc: string | undefined;
  let secondarySrc: string | undefined;
  if (input.action === "diff_images") {
    primarySrc = input.image_a ?? input.ref_image ?? input.image_source ?? input.image;
    secondarySrc = input.image_b ?? input.target_image;
  } else if (input.action === "verify_entity") {
    primarySrc = input.target_image ?? input.image_source ?? input.image ?? input.image_handle;
    secondarySrc = input.ref_image;
  } else {
    primarySrc = input.image_source ?? input.image ?? input.image_handle ?? input.target_image;
    secondarySrc = input.ref_image;
  }

  let resolvedPrimary: ResolvedSource | null = null;
  let resolvedSecondary: ResolvedSource | null = null;

  try {
    if (primarySrc) resolvedPrimary = await resolveImageSource(env, tenantScope, primarySrc, fetchImpl);
    if (secondarySrc && secondarySrc !== primarySrc) {
      resolvedSecondary = await resolveImageSource(env, tenantScope, secondarySrc, fetchImpl);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "invalid_image";
    return {
      structured: { status: "invalid_input", action: input.action, error: msg, charged_micro: 0 },
      text: `Could not load image: ${msg}. Nothing was charged.`,
      isError: true,
    };
  }

  if (input.action === "register_image") {
    if (!resolvedPrimary?.handle || !resolvedPrimary.width || !resolvedPrimary.height) {
      return {
        structured: { status: "invalid_input", action: "register_image", error: "provide valid PNG/JPEG bytes or URL", charged_micro: 0 },
        text: "Provide a valid PNG or JPEG data URI, URL, or R2 image handle to register. Nothing was charged.",
        isError: true,
      };
    }
    const data = {
      image_handle: resolvedPrimary.handle,
      format: resolvedPrimary.mime === "image/png" ? "png" : "jpeg",
      width: resolvedPrimary.width,
      height: resolvedPrimary.height,
      byte_size: resolvedPrimary.bytes?.byteLength ?? 0,
    };
    return {
      structured: {
        status: "ok",
        action: "register_image",
        backend: "cache",
        image_handle: resolvedPrimary.handle,
        charged_micro: 0,
        data,
      },
      text: JSON.stringify(data),
      isError: false,
    };
  }

  // Per-operation pixel caps, checked before any credit is held.
  const cap = input.action === "check_ai_and_forensics" && input.use_neural_detector ? undefined : WASM_PIXEL_CAPS[input.action as keyof typeof WASM_PIXEL_CAPS];
  if (cap !== undefined) {
    const over = [resolvedPrimary, input.action === "diff_images" ? resolvedSecondary : null].some(
      (r) => !!r && !!r.width && !!r.height && r.width * r.height > cap
    );
    if (over) {
      const mp = (cap / 1_000_000).toFixed(1);
      return {
        structured: { status: "image_too_large", action: input.action, max_pixels: cap, charged_micro: 0 },
        text: `This image is over ${mp} megapixels, the limit for ${input.action}. Nothing was charged. Downscale it to ${mp} MP or less and call again.`,
        isError: true,
      };
    }
  }

  const priceMicro = visionPriceMicro(input.action, input.use_neural_detector);
  let hold: { kind: "free" | "paid"; holdId: string } | null = null;
  if (opts.db && opts.keyId && priceMicro > 0) {
    const bal = await readBalances(opts.db, opts.keyId);
    const kind = bal.free >= priceMicro ? "free" : bal.paid >= priceMicro ? "paid" : null;
    if (!kind) {
      return {
        structured: { status: "no_credit", action: input.action, charged_micro: 0 },
        text: "Not enough credit for this vision check. Nothing was charged.",
        isError: true,
      };
    }
    const holdId = `vis_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const fromBal = kind === "free" ? freeBalanceId(opts.keyId) : buyerBalanceId(opts.keyId);
    const toEscrow = kind === "free" ? "escrow_free" : "escrow";
    const res = await post({
      db: opts.db as never,
      id: `hold:${holdId}`,
      kind: kind === "free" ? "hold_free" : "hold",
      entries: [
        { balanceId: fromBal, amount: -priceMicro },
        { balanceId: toEscrow, amount: priceMicro },
      ],
      now,
    });
    if (!res.ok) {
      return {
        structured: { status: "no_credit", action: input.action, charged_micro: 0 },
        text: "Not enough credit for this vision check. Nothing was charged.",
        isError: true,
      };
    }
    hold = { kind, holdId };
  }

  const settle = async (ok: boolean): Promise<number> => {
    if (!hold || !opts.db || !opts.keyId) return 0;
    const isFree = hold.kind === "free";
    if (ok) {
      await post({
        db: opts.db as never,
        id: `cap:${hold.holdId}`,
        kind: isFree ? "capture_free" : "capture",
        entries: [
          { balanceId: isFree ? "escrow_free" : "escrow", amount: -priceMicro },
          { balanceId: isFree ? "promo_spent" : "house", amount: priceMicro },
        ],
        now,
      });
      return priceMicro;
    } else {
      await post({
        db: opts.db as never,
        id: `rel:${hold.holdId}`,
        kind: isFree ? "release_free" : "release",
        entries: [
          { balanceId: isFree ? "escrow_free" : "escrow", amount: -priceMicro },
          { balanceId: isFree ? freeBalanceId(opts.keyId) : buyerBalanceId(opts.keyId), amount: priceMicro },
        ],
        now,
      });
      return 0;
    }
  };

  const canTryWasm =
    useWasm &&
    resolvedPrimary !== null &&
    (input.action === "inspect_image" ||
      input.action === "zoom_region" ||
      input.action === "analyze_color_pantone" ||
      input.action === "analyze_composition" ||
      (input.action === "check_ai_and_forensics" && !input.use_neural_detector) ||
      (input.action === "diff_images" && !!(resolvedSecondary && diffFitsWasm(resolvedPrimary, resolvedSecondary))));

  if (canTryWasm && resolvedPrimary && singleFitsWasm(resolvedPrimary)) {
    try {
      let report: Record<string, unknown>;
      const images: VisionImageBlock[] = [];
      const bytes = resolvedPrimary.bytes;

      switch (input.action) {
        case "inspect_image": {
          const out = wasmInspectBundle(bytes, input.grid_cols ?? 4, input.grid_rows ?? 3, 1280, true);
          report = out.report;
          if (out.pngBytes) {
            images.push({ type: "image", data: bytesToBase64(out.pngBytes), mimeType: "image/png" });
          }
          break;
        }
        case "zoom_region": {
          if (!input.bbox || input.bbox.length !== 4) {
            await settle(false);
            return {
              structured: { status: "invalid_input", action: "zoom_region", charged_micro: 0 },
              text: "zoom_region requires bbox: [x0, y0, x1, y1]. Nothing was charged.",
              isError: true,
            };
          }
          const pxBox = toPixelBbox(input.bbox, resolvedPrimary.width, resolvedPrimary.height);
          if (resolvedSecondary && diffFitsWasm(resolvedPrimary, resolvedSecondary)) {
            const out = wasmZoomPairBundle(bytes, resolvedSecondary.bytes!, pxBox, input.pad_px ?? 0);
            report = out.report;
            if (out.pngBytes) {
              images.push({ type: "image", data: bytesToBase64(out.pngBytes), mimeType: "image/png" });
            }
          } else {
            const out = wasmZoomBundle(bytes, pxBox, input.pad_px ?? 0, input.max_edge ?? 1568, input.allow_downscale ?? true);
            report = out.report;
            if (out.pngBytes) {
              images.push({ type: "image", data: bytesToBase64(out.pngBytes), mimeType: "image/png" });
            }
          }
          break;
        }
        case "analyze_color_pantone":
          report = wasmPantone(bytes, input.k ?? 6);
          break;
        case "analyze_composition":
          report = wasmComposition(bytes);
          break;
        case "check_ai_and_forensics":
          report = wasmForensics(bytes);
          break;
        case "diff_images": {
          const tgtSource = resolvedSecondary!;
          report = wasmDiff(bytes, tgtSource.bytes!, 20);
          break;
        }
        default:
          throw new Error("unsupported wasm action");
      }

      const charged = await settle(true);
      const handle = resolvedPrimary.handle;
      return {
        structured: {
          status: "ok",
          action: input.action,
          backend: "edge_wasm",
          ...(handle ? { image_handle: handle } : {}),
          charged_micro: charged,
          data: report,
        },
        text: JSON.stringify({ ...(handle ? { image_handle: handle } : {}), ...report }),
        images: images.length > 0 ? images : undefined,
        isError: false,
      };
    } catch {
      // Spill gracefully to remote Rust/ONNX backend on decode/memory errors
    }
  }

  // Forward to remote `kotsu-vision-rs` GPU/ONNX server
  const args: Record<string, unknown> = {};
  const remotePrimary = serializeForRemote(resolvedPrimary, primarySrc);
  const remoteSecondary = serializeForRemote(resolvedSecondary, secondarySrc);
  if (input.action === "diff_images") {
    if (remotePrimary) {
      args.image_a = remotePrimary;
      args.ref_image = remotePrimary;
    }
    if (remoteSecondary) {
      args.image_b = remoteSecondary;
      args.target_image = remoteSecondary;
    }
  } else if (input.action === "verify_entity") {
    if (remotePrimary) {
      args.target_image = remotePrimary;
      args.image_source = remotePrimary;
    }
    if (remoteSecondary) {
      args.ref_image = remoteSecondary;
      args.reference_image = remoteSecondary;
    }
  } else {
    if (remotePrimary) {
      args.image = remotePrimary;
      args.image_source = remotePrimary;
    }
    if (remoteSecondary) args.ref_image = remoteSecondary;
    if (input.target_image) args.target_image = input.target_image;
  }
  if (input.bbox) args.bbox = input.bbox;
  if (input.target_bbox) args.target_bbox = input.target_bbox;
  if (input.queries) args.queries = input.queries;
  if (input.query) args.query = input.query;
  if (input.prompt_text) args.prompt_text = input.prompt_text;
  if (input.k !== undefined) args.k = input.k;
  if (input.grid_cols !== undefined) args.grid_cols = input.grid_cols;
  if (input.grid_rows !== undefined) args.grid_rows = input.grid_rows;
  if (input.score_threshold !== undefined) args.score_threshold = input.score_threshold;
  if (input.use_neural_detector !== undefined) args.use_neural_detector = input.use_neural_detector;
  if (input.include_matte !== undefined) args.include_matte = input.include_matte;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  const bearer = (env.VISION_MCP_BEARER_TOKEN ?? "").trim();
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  try {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: input.action, arguments: args },
      }),
    });
    const bodyText = await res.text();
    if (!res.ok) {
      await settle(false);
      return {
        structured: {
          status: "vision_http_error",
          backend: "remote_gpu",
          vision_endpoint: endpoint,
          action: input.action,
          status_code: res.status,
          body: bodyText.slice(0, 4000),
          charged_micro: 0,
        },
        text: `Vision backend returned HTTP ${res.status} for ${input.action}. Nothing was charged.`,
        isError: true,
      };
    }

    const parsed = parseJsonRpcResponse(bodyText);
    if (parsed.isError) {
      await settle(false);
      return {
        structured: {
          status: "vision_tool_error",
          backend: "remote_gpu",
          vision_endpoint: endpoint,
          action: input.action,
          status_code: res.status,
          error: parsed.text.slice(0, 2000),
          charged_micro: 0,
        },
        text: parsed.text,
        images: parsed.images.length > 0 ? parsed.images : undefined,
        isError: true,
      };
    }

    const charged = await settle(true);
    return {
      structured: {
        status: "ok",
        backend: "remote_gpu",
        vision_endpoint: endpoint,
        action: input.action,
        status_code: res.status,
        ...(resolvedPrimary?.handle ? { image_handle: resolvedPrimary.handle } : {}),
        ...(parsed.parsedJson !== undefined ? { data: parsed.parsedJson } : { body: parsed.text.slice(0, 8000) }),
        charged_micro: charged,
      },
      text: parsed.text,
      images: parsed.images.length > 0 ? parsed.images : undefined,
      isError: false,
    };
  } catch (err) {
    await settle(false);
    const msg = err instanceof Error ? err.name : "network_error";
    return {
      structured: {
        status: "vision_unreachable",
        backend: "remote_gpu",
        vision_endpoint: endpoint,
        action: input.action,
        error: msg,
        charged_micro: 0,
      },
      text: `Kotsu Vision endpoint (${endpoint}) is unreachable (${msg}). Nothing was charged.`,
      isError: true,
    };
  }
}
