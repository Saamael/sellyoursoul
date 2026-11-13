// Pure tests for the FTS5 query builder and the memory fallback. The D1 side runs in test/worker/fts.test.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMatch, chunkHead, MemoryChunkSearch, queryTokens } from "./fts.ts";
import type { ParsedChunk } from "../anthropic/soul-format.ts";

function chunk(id: string, title: string, load_when: string, body: string): ParsedChunk {
  return {
    id, title, section: id.split(".")[0] ?? id, load_when, applies_to: "", depends_on: [], start_line: 1, end_line: 2,
    body, links_out: [], links_in: [], words: body.split(/\s+/).length, est_tokens: 10
  };
}

describe("buildMatch", () => {
  it("quotes every token and joins them with OR", () => {
    assert.equal(buildMatch("Velvet sofa looks like plastic"), '"velvet" OR "sofa" OR "plastic"');
  });
  it("never lets FTS5 syntax through", () => {
    const m = buildMatch('NEAR(a b) "x" OR body:secret * -foo ^bar AND NOT') ?? "";
    assert.ok(/^("[\p{L}\p{N}]+"( OR )?)+$/u.test(m), m);
    assert.ok(!m.includes("*") && !m.includes(":") && !m.includes("("));
  });
  it("returns null for stop words and punctuation only", () => {
    assert.equal(buildMatch("how do I the"), null);
    assert.equal(buildMatch('"" ** :: --'), null);
    assert.equal(buildMatch(""), null);
  });
  it("caps the number of tokens and drops overlong ones", () => {
    const q = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ") + " " + "x".repeat(200);
    const t = queryTokens(q);
    assert.equal(t.length, 24);
    assert.ok(t.every((w) => w.length <= 40));
  });
  it("lower-cases and splits hyphens", () => {
    assert.deepEqual(queryTokens("V-Ray INCLUDE"), ["v", "ray", "include"]);
  });
});

describe("chunkHead", () => {
  it("joins id words, title and load_when in lower case", () => {
    assert.equal(chunkHead({ id: "look.light-interior", title: "Interior Light", load_when: "Dark room" }), "look light interior interior light dark room");
  });
});

describe("MemoryChunkSearch", () => {
  const chunks = [
    chunk("look.fabric", "Fabric", "velvet sofa looks like plastic", "Add fuzz to velvet."),
    chunk("model.floor", "Floors", "herringbone floor", "Model each plank.")
  ];
  it("ranks the matching chunk first and keeps versions apart", async () => {
    const s = new MemoryChunkSearch();
    s.add("soul_a", 1, chunks);
    const hits = await s.search("soul_a", 1, "how to model a herringbone floor", 3);
    assert.equal(hits[0]?.id, "model.floor");
    assert.deepEqual(await s.search("soul_a", 2, "herringbone", 3), []);
    assert.deepEqual(await s.search("soul_b", 1, "herringbone", 3), []);
  });
});
