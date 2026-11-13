// Task 1.3 / spike S4: D1 FTS5 against the 15 acceptance questions of docs/backend/CHUNKED-SOULS-FOUNDER.md section 6.
// The founder's arch-viz soul is read as data at test time from outside the repo and never copied in.
// The test prints chunk ids, titles and scores only. Findings go to docs/backend/spikes/S4-fts5.md.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSearchDocs, search as memorySearch } from "../../src/anthropic/search.ts";
import { parseSoul, type ParsedChunk } from "../../src/anthropic/soul-format.ts";
import { buildMatch, deleteIndexStatement, FtsChunkSearch, indexStatements, queryTokens } from "../../src/answer/fts.ts";

const db = env.DB;
const fts = new FtsChunkSearch(db);

// The path is relative to this file and is resolved by Vite at build time. A missing file gives an empty map.
type Glob = (pattern: string, options: { query: string; import: string }) => Record<string, () => Promise<string>>;
const files = (import.meta as unknown as { glob: Glob }).glob("../../../../../../Project/archvyz-blender/soul/archvyz/soul.md", {
  query: "?raw",
  import: "default"
});
const loader = Object.values(files)[0];

const QUESTIONS: [string, string[]][] = [
  ["my velvet sofa looks like plastic", ["look.materials-fabric-leather"]],
  ["what camera height for interior shots", ["look.camera-composition"]],
  ["Unreal or Blender for a two minute walkthrough animation", ["tool.unreal-when"]],
  ["how to model a herringbone floor", ["model.interior-elements"]],
  ["SketchUp model imports 100 times too big", ["tool.import-cleanup"]],
  ["V-Ray light include exclude in Blender", ["look.light-tricks"]],
  ["interior too dark, no sun patch through the window glass", ["look.light-interior"]],
  ["how high do I hang art above a sofa", ["look.styling-layout"]],
  ["chesterfield tufting with buttons", ["model.upholstery"]],
  ["Forest Pack equivalent in Blender", ["tool.max-to-blender"]],
  ["fingerprints and smudges on a mirror", ["look.materials-metal-glass", "look.materials-imperfections"]],
  ["Lumen flicker in an Unreal interior render", ["tool.unreal-lookdev-render"]],
  ["curtains with gathers and a tieback", ["model.soft-decor"]],
  ["railing end looks wrong where it meets the post", ["model.profiles-railings"]],
  ["colour scheme for a living room render", ["look.styling-dressing"]]
];
const SOURDOUGH = "how to bake sourdough bread";

let chunks: ParsedChunk[] = [];
let titles = new Map<string, string>();
const SOUL = "soul_fts_spike";

beforeAll(async () => {
  if (!loader) return;
  const parsed = parseSoul(await loader());
  chunks = parsed.chunks;
  titles = new Map(chunks.map((c) => [c.id, c.title]));
  // Fixture rows for the foreign keys: a soul, a version, and the chunk rows the FTS rows belong to.
  await db.batch([
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES ('seller:fts', 'seller', 0, 0)"),
    db.prepare(
      "INSERT INTO souls (id, slug, status, seller_balance_id, nonce, created_at, updated_at) VALUES (?, 'fts-spike', 'draft', 'seller:fts', 'abcdef012345', 0, 0)"
    ).bind(SOUL),
    db.prepare(
      "INSERT INTO soul_versions (soul_id, version, state, r2_key, bytes, chunk_count, est_tokens, sha256, chunk_hashes, created_at) VALUES (?, 1, 'draft', 'k', 1, 1, 1, 'h', '{}', 0)"
    ).bind(SOUL),
    ...indexStatements(db, SOUL, 1, chunks)
  ]);
});

describe.skipIf(!loader)("S4 FTS5 on the arch-viz soul", () => {
  it("indexes every searchable chunk", async () => {
    const n = await db.prepare("SELECT COUNT(*) AS n FROM chunk_fts WHERE soul_id = ?").bind(SOUL).first<{ n: number }>();
    expect(n?.n).toBe(chunks.filter((c) => !["about", "index", "intake"].includes(c.id)).length);
  });

  it("puts the expected chunk in the top 3 for the 15 acceptance questions", async () => {
    const docs = buildSearchDocs(chunks);
    const rows: unknown[] = [];
    let ftsTop3 = 0, ftsTop1 = 0, memTop3 = 0, memTop1 = 0;
    let lowest = Infinity;
    for (const [q, expected] of QUESTIONS) {
      const f = await fts.search(SOUL, 1, q, 5);
      const m = memorySearch(docs, q, 5);
      const fi = f.findIndex((h) => expected.includes(h.id));
      const mi = m.findIndex((h) => expected.includes(h.id));
      if (fi >= 0 && fi < 3) ftsTop3++;
      if (fi === 0) ftsTop1++;
      if (mi >= 0 && mi < 3) memTop3++;
      if (mi === 0) memTop1++;
      lowest = Math.min(lowest, f[0]?.score ?? 0);
      rows.push({
        q,
        expected: expected[0],
        ftsRank: fi + 1,
        memRank: mi + 1,
        fts: f.slice(0, 3).map((h) => `${h.id}=${h.score.toFixed(2)}`),
        mem: m.slice(0, 3).map((h) => `${h.id}=${h.score}`)
      });
    }
    const sd = await fts.search(SOUL, 1, SOURDOUGH, 3);
    console.log("S4-RESULT " + JSON.stringify({ rows, ftsTop3, ftsTop1, memTop3, memTop1, lowestTop: lowest, sourdough: sd, sourdoughMem: memorySearch(docs, SOURDOUGH, 3) }));
    expect(ftsTop3).toBeGreaterThanOrEqual(14);
  });

  it("headScore separates the sourdough question from every real question", async () => {
    const real = await Promise.all(QUESTIONS.map(([q]) => fts.headScore(SOUL, 1, q)));
    const sd = await fts.headScore(SOUL, 1, SOURDOUGH);
    console.log("S4-HEAD " + JSON.stringify({ lowestReal: Math.min(...real), sourdough: sd }));
    expect(sd).toBe(0);
    expect(Math.min(...real)).toBeGreaterThan(1);
  });

  it("explores signals for a not-covered floor", async () => {
    const probe = async (q: string) => {
      const m = buildMatch(q) ?? '""';
      const head = await db
        .prepare("SELECT chunk_id AS id, -bm25(chunk_fts, 1.0, 0.0, 0.0, 0.0, 0.0) AS s FROM chunk_fts WHERE chunk_fts MATCH ? AND soul_id = ? AND version = 1 ORDER BY s DESC LIMIT 1")
        .bind(`head : (${m})`, SOUL)
        .first<{ id: string; s: number }>();
      const words = queryTokens(q);
      // how many query words appear in any chunk's head (the soul's own vocabulary for what it covers)
      let inHead = 0;
      for (const w of words) {
        const r = await db.prepare("SELECT 1 AS x FROM chunk_fts WHERE chunk_fts MATCH ? AND soul_id = ? LIMIT 1").bind(`head : "${w}"`, SOUL).first();
        if (r) inHead++;
      }
      return { q, words: words.length, headTop: head?.s ?? 0, headWords: inHead };
    };
    const real = [];
    for (const [q] of QUESTIONS) real.push(await probe(q));
    const sd = await probe(SOURDOUGH);
    console.log("S4-FLOOR " + JSON.stringify({ real: real.map((r) => [r.words, +r.headTop.toFixed(2), r.headWords]), sd: [sd.words, +sd.headTop.toFixed(2), sd.headWords] }));
    expect(sd.headTop).toBeLessThan(Math.min(...real.map((r) => r.headTop)));
  });

  it("treats FTS5 syntax in a question as plain words", async () => {
    for (const q of ['NEAR(a b) "x', "body:secret OR *", "^ - AND NOT (", "'; DROP TABLE chunk_fts; --"]) {
      await expect(fts.search(SOUL, 1, q, 3)).resolves.toBeDefined();
    }
    expect(await fts.search(SOUL, 1, "the of and", 3)).toEqual([]);
  });

  it("keeps souls and versions apart, and deletes by soul", async () => {
    expect(await fts.search(SOUL, 2, "herringbone floor", 3)).toEqual([]);
    expect(await fts.search("soul_other", 1, "herringbone floor", 3)).toEqual([]);
    await db.batch([deleteIndexStatement(db, SOUL, 1)]);
    expect(await fts.search(SOUL, 1, "herringbone floor", 3)).toEqual([]);
    expect(titles.size).toBeGreaterThan(0);
  });
});

describe("FTS5 on D1 without the founder's file", () => {
  it("ranks a head match above a body match and lower-cases at index time", async () => {
    const small = [
      { id: "a.one", title: "Velvet Sofa", load_when: "velvet looks like plastic", body: "## a.one: Velvet Sofa\nAdd fuzz." },
      { id: "a.two", title: "Floors", load_when: "herringbone", body: "## a.two: Floors\nA velvet mention in the body only." }
    ] as ParsedChunk[];
    await db.batch([
      db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES ('seller:tiny', 'seller', 0, 0)"),
      db.prepare("INSERT INTO souls (id, slug, status, seller_balance_id, nonce, created_at, updated_at) VALUES ('soul_tiny', 'tiny', 'draft', 'seller:tiny', 'abcdef012345', 0, 0)"),
      ...indexStatements(db, "soul_tiny", 1, small)
    ]);
    const hits = await fts.search("soul_tiny", 1, "VELVET Sofa", 5);
    expect(hits.map((h) => h.id)).toEqual(["a.one", "a.two"]);
    expect(hits[0]!.score).toBeGreaterThan(hits[1]!.score);
  });
});
