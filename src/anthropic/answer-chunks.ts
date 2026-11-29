// Answer step 2: answer from the about section and the chosen chunks only.
// Layout (doc 03 D6, adapted):
//   system[0] = preamble + about, in the soul fence           (1-hour cache breakpoint: the same for every question)
//   system[1] = the chosen chunks, in the soul fence          (no breakpoint by default: the set changes per question)
//   system[2] = the answering frame, which comes last         (small, so it is paid as plain input)
//   user      = question, context, earlier turns, a one-line reminder
// Soul text never comes after the rules and never goes into a tool definition.

import { ANSWER_SCHEMA } from "./schema.ts";
import {
  ANSWER_MODEL,
  MAX_TOKENS,
  escapeTags,
  fence,
  frame,
  preamble,
  userBlock,
  type BuildInput,
  type CacheControl,
  type MessagesRequest
} from "./prompt.ts";

export interface LoadedChunk {
  id: string;
  title: string;
  text: string;
}

export interface BuildChunkInput extends Omit<BuildInput, "soulText"> {
  aboutText: string;
  chunks: LoadedChunk[];
  /** Set to cache the chunk block too, for follow-up questions on the same chunks. Off by default. */
  cacheChunks?: "5m" | "1h" | false;
  /**
   * The lookup turn: other chunks of this soul, by id and title only (no bodies). When given, the model may
   * name up to 2 of them in `more_chunks`, and the server can load them and ask once more.
   */
  others?: { id: string; title: string }[];
}

/** The rule that goes with `others`. Kept in the frame; the titles themselves stay inside the soul fence. */
export const LOOKUP_RULE = `- After the loaded chunks, the soul lists its other chunks by title only. If the loaded chunks leave part of the
  question open and one of those titles clearly holds that part, put up to 2 of their ids in more_chunks and answer
  from what you have. The server may load them and ask you once more. Otherwise leave more_chunks empty.`;

export function renderOthers(others: { id: string; title: string }[]): string {
  if (!others.length) return "";
  return `=== other chunks in this soul, not loaded (titles only) ===\n${others
    .map((c) => `${c.id.replace(/[^a-z0-9._-]/gi, "")}: ${escapeTags(c.title).replace(/[\r\n]+/g, " ")}`)
    .join("\n")}`;
}

export const NOT_COVERED_SENTENCE = "Not covered in this soul. Ask me directly.";

/** The answering frame for chunks: same rules as `frame`, with chunk ids in place of section ids and the founder's not-covered sentence. */
export function chunkFrame(soulName: string): string {
  const base = frame(soulName)
    .replace(/- If the soul has nothing on the question[\s\S]*?and stop\.\n/, `- If the chunks have nothing on the question, set coverage "not_covered", set answer to exactly "${NOT_COVERED_SENTENCE}" and stop.\n`)
    .replace(/- Never quote more than one short line \(15 words\)/, "- Never quote more than one short sentence (at most 15 words)")
    .replace(/- sections_used:[\s\S]*$/, "")
    .trimEnd();
  return `${base}
- Answer only the question that was asked. Do not bring up tools, engines, renderers or options the asker did not mention,
  even when a chunk discusses them. Use a chunk only for what it says about the asker's own situation.
- Mention it when a fact is marked [CHECK]: say it is unconfirmed.
- sections_used: the id of every chunk you drew on, copied exactly from its "=== chunk <id>" line. Empty if none.
- The soul is shown as its about section and the chunks chosen for this question. If they cover only part of the question, set
  coverage "partial", answer the covered part from the chunks, and add concise general best practice for the silent remainder while explicitly labelling what comes from general practice rather than the soul.`;
}

export function renderChunks(chunks: LoadedChunk[]): string {
  return chunks
    .map((c) => `=== chunk ${c.id.replace(/[^a-z0-9._-]/gi, "")}: ${escapeTags(c.title).replace(/[\r\n]+/g, " ")} ===\n${escapeTags(c.text)}`)
    .join("\n\n");
}

export function buildChunkAnswerRequest(i: BuildChunkInput): MessagesRequest {
  const one: CacheControl = { type: "ephemeral", ttl: "1h" };
  const system: MessagesRequest["system"] = [
    { type: "text", text: `${preamble(i.nonce)}\n\n${fence(escapeTags(i.aboutText), i.nonce)}`, cache_control: one }
  ];
  const others = i.others && i.others.length ? renderOthers(i.others) : "";
  const inner = [i.chunks.length ? renderChunks(i.chunks) : "", others].filter(Boolean).join("\n\n");
  const body = inner ? fence(inner, i.nonce) : "";
  if (body) {
    system.push(i.cacheChunks ? { type: "text", text: body, cache_control: { type: "ephemeral", ttl: i.cacheChunks } } : { type: "text", text: body });
  }
  system.push({ type: "text", text: others ? `${chunkFrame(i.soulName)}\n${LOOKUP_RULE}` : chunkFrame(i.soulName) });
  const req: MessagesRequest = {
    model: i.model ?? ANSWER_MODEL,
    max_tokens: i.maxTokens ?? MAX_TOKENS,
    output_config: { effort: i.effort ?? "medium", format: { type: "json_schema", schema: ANSWER_SCHEMA } },
    system,
    messages: [{ role: "user", content: userBlock(i.question, i.context, i.earlierTurns) }]
  };
  if (i.stream) req.stream = true;
  return req;
}

/** Keep only the chunk ids that were really loaded. */
export function validChunkIds(used: string[], loaded: LoadedChunk[]): string[] {
  const ok = new Set(loaded.map((c) => c.id));
  return used.filter((u) => ok.has(u));
}
