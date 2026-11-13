// Test helpers for the upload pipeline. Souls are built at runtime from plain words, so no secret-shaped
// text is ever written in a file (security.md). Used by src/souls/*.test.ts and test/worker/upload.test.ts.

const WORDS = (
  "light shadow window glass camera lens angle floor timber paint rough smooth warm cold frame depth edge colour tone " +
  "price quote client deadline review model scene render layout wall corner height width table chair lamp curtain " +
  "morning evening night soft hard simple clear careful steady slow quick plain narrow broad gentle sharp quiet"
).split(" ");

/** `n` plain words, picked by a seeded counter so a test run is repeatable. */
export function words(n: number, seed = 1): string {
  const out: string[] = [];
  let s = seed >>> 0 || 1;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    out.push(WORDS[s % WORDS.length]!);
  }
  return out.join(" ");
}

export interface GenChunk {
  id: string;
  title: string;
  loadWhen: string;
  body: string;
}

export interface SoulSpec {
  title?: string;
  about?: string;
  chunks: GenChunk[];
  /** Raw lines for an intake chunk, for example `- tool | Which tool? | Blender, other`. */
  intake?: string[];
}

export function renderSoul(spec: SoulSpec): string {
  const out: string[] = [];
  if (spec.title !== undefined) out.push(`# ${spec.title}`, "");
  out.push("## about: About this soul", "", spec.about ?? `I light small rooms. ${words(30, 7)}.`, "");
  if (spec.intake) out.push("## intake: What I need to know", "", ...spec.intake, "");
  for (const c of spec.chunks) out.push(`## ${c.id}: ${c.title}`, `Load when: ${c.loadWhen}`, "", c.body, "");
  return out.join("\n");
}

/** A valid soul with `n` content chunks, each with `bodyWords` words. Chunk ids are `topic.one`, `topic.two`, and so on. */
export function simpleSoul(n = 3, bodyWords = 60, seed = 1, title = "The Night Window"): string {
  const chunks: GenChunk[] = [];
  for (let i = 0; i < n; i++) {
    chunks.push({
      id: `topic.c${i}`,
      title: `Topic number ${i}`,
      loadWhen: `a question about ${words(4, seed + i)}`,
      body: words(bodyWords, seed * 31 + i)
    });
  }
  return renderSoul({ title, chunks });
}

export interface CheckOptions {
  findings?: Array<{ class: "injection" | "names" | "personal" | "secret"; line: number }>;
  overall?: number;
  thin_reason?: "none" | "generic" | "short" | "copied";
  tags?: string[];
  suggestions?: Array<{ id: string; kind: "load_when" | "split"; text: string }>;
}

/** The JSON a well-behaved check call returns (matches CHECK_SCHEMA). */
export function checkJson(o: CheckOptions = {}): string {
  return JSON.stringify({
    findings: o.findings ?? [],
    quality: { overall: o.overall ?? 7, thin_reason: o.thin_reason ?? "none", tags: o.tags ?? ["lighting", "rendering"] },
    suggestions: o.suggestions ?? [],
    intake: [],
    branches: []
  });
}
