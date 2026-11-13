// Task 1.11, the parts that need no D1 or R2: reading, size and format, problems for the reply, the check verdict,
// summaries, the version diff. P17 (caps, parse side), P18 (parser) and P20 (changedChunks) run here as properties.
// The pipeline against D1 and R2 is in test/worker/upload.test.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { changedChunks, DEFAULT_LIMITS, hashChunks, parseSoul } from "../anthropic/soul-format.ts";
import type { SoulCheck } from "../anthropic/soul-check.ts";
import { MIN_QUALITY, summaryOf, verdictFromCheck } from "./check.ts";
import { checkJson, renderSoul, simpleSoul, words, type GenChunk } from "./fixtures.ts";
import { summariseChange } from "./publish.ts";
import { MAX_BYTES, problemsForReply, readText, slugBase, stripInvisible } from "./upload.ts";

const hex = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");

// ---------- P17: caps ----------

test("P17: the byte cap is 750,000 in DEFAULT_LIMITS and in the upload stage", () => {
  assert.equal(DEFAULT_LIMITS.maxBytes, 750_000);
  assert.equal(MAX_BYTES, 750_000);
  const fill = (n: number) => `${simpleSoul(1, 10)}\n${"a".repeat(n)}`;
  const base = new TextEncoder().encode(fill(0)).length;
  const exact = fill(750_000 - base);
  assert.equal(new TextEncoder().encode(exact).length, 750_000);
  // A long line before any heading is loose text, so only the size rule is under test here.
  assert.ok(!parseSoul(exact).problems.some((p) => p.code === "file_too_big"));
  assert.ok(parseSoul(exact + "a").problems.some((p) => p.code === "file_too_big"));
});

test("P17: chunk and word caps are exact", () => {
  fc.assert(
    fc.property(fc.integer({ min: 395, max: 405 }), (n) => {
      const parsed = parseSoul(simpleSoul(n - 1, 3)); // n chunks with about
      assert.equal(parsed.chunks.length, n);
      assert.equal(parsed.problems.some((p) => p.code === "too_many_chunks"), n > 400);
    }),
    { numRuns: 11 }
  );
  fc.assert(
    fc.property(fc.integer({ min: 1090, max: 1110 }), (w) => {
      // the chunk body is the heading line, the Load when line and the words
      const parsed = parseSoul(simpleSoul(1, w - 7));
      const c = parsed.chunks.find((x) => x.id === "topic.c0")!;
      assert.equal(parsed.problems.some((p) => p.code === "chunk_too_big"), c.words > 1100);
    }),
    { numRuns: 21 }
  );
});

// ---------- read ----------

test("read: CRLF becomes LF, a control character is refused with its line, bad UTF-8 is refused", () => {
  const enc = new TextEncoder();
  const ok = readText(enc.encode("a\r\nb\rc\n"));
  assert.deepEqual(ok, { ok: true, text: "a\nb\nc\n" });
  const nul = readText(enc.encode("one\ntwo\u0000\nthree\u0007"));
  assert.deepEqual(nul, { ok: false, lines: [2, 3] });
  assert.deepEqual(readText(new Uint8Array([0xff, 0xfe, 0xfd])), { ok: false, lines: [] });
  // a tab is text
  assert.equal(readText(enc.encode("a\tb")).ok, true);
});

test("read: invisible characters are kept for the scan and stripped from the stored text", () => {
  const sneaky = "a\u200Bb\u202Ec\u{E0041}d\uFEFF";
  const r = readText(new TextEncoder().encode(sneaky));
  assert.ok(r.ok && r.text === sneaky);
  assert.equal(stripInvisible(sneaky), "abcd");
});

test("slugBase gives letters, digits and hyphens only", () => {
  assert.equal(slugBase("The Night Window"), "the-night-window");
  assert.equal(slugBase("  ¡¿ "), "soul");
  assert.equal(slugBase(null), "soul");
  assert.ok(slugBase("x".repeat(200)).length <= 40);
  fc.assert(fc.property(fc.string(), (s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slugBase(s))));
});

// ---------- P18: parser ----------

const idArb = fc
  .tuple(fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/), fc.stringMatching(/^[a-z0-9][a-z0-9-]{0,7}$/))
  .map(([a, b]) => `${a}.${b}`)
  .filter((id) => !id.startsWith("about") && !id.startsWith("index") && !id.startsWith("intake"));

test("P18: every chunk is found with the right id and hash, fenced headings never make a chunk, links resolve", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.uniqueArray(idArb, { minLength: 1, maxLength: 8 }),
      fc.array(fc.boolean(), { minLength: 8, maxLength: 8 }),
      fc.integer({ min: 1, max: 60 }),
      async (ids, fenced, n) => {
        const chunks: GenChunk[] = ids.map((id, i) => {
          const link = i > 0 ? `\nSee [[${ids[i - 1]}]] for more.\n` : "";
          const fence = fenced[i] ? "\n```\n## fake.heading: Not a chunk\n[[nowhere.at-all]]\n```\n" : "";
          return { id, title: `Title ${i}`, loadWhen: `when ${words(3, i + 1)}`, body: `${words(n, i + 3)}${link}${fence}` };
        });
        const text = renderSoul({ title: "A soul", chunks });
        const parsed = parseSoul(text);
        assert.deepEqual(parsed.problems, []);
        assert.deepEqual(
          parsed.chunks.map((c) => c.id),
          ["about", ...ids]
        );
        const hashes = await hashChunks(parsed.chunks);
        for (const c of chunks) {
          const expected = `## ${c.id}: ${c.title}\nLoad when: ${c.loadWhen}\n\n${c.body}`.trimEnd();
          assert.equal(hashes[c.id], await hex(expected));
        }
      }
    ),
    { numRuns: 60 }
  );
});

test("P18: problems in the reply carry a code, an id and a line, and no soul text", () => {
  const marker = `zq${words(1, 99)}mark`;
  const text = renderSoul({
    title: "T",
    chunks: [
      { id: "a.one", title: "One", loadWhen: "x", body: `${marker} see [[missing.id]]` },
      { id: "a.one", title: "Dup", loadWhen: "", body: marker }
    ]
  }).replace("## about", `## BAD HEADING ${marker}\n\n## about`);
  const parsed = parseSoul(text);
  assert.equal(parsed.ok, false);
  const out = problemsForReply(parsed.problems);
  assert.ok(out.length >= 3);
  for (const p of out) {
    assert.ok(typeof p.code === "string" && p.code.length > 0);
    assert.ok("id" in p && "line" in p);
  }
  assert.ok(!JSON.stringify(out).includes(marker));
});

test("P18: an id that does not look like a chunk id is dropped from the reply", () => {
  const out = problemsForReply([{ code: "broken_link", id: "ZXCVBNMASDFGHJKL_QWERTY", line: 4 }, { code: "broken_link", id: "look.light", line: 5 }]);
  assert.equal(out[0]!.id, null);
  assert.equal(out[1]!.id, "look.light");
});

// ---------- check verdict ----------

function parsedCheck(over: Partial<SoulCheck> & { overall?: number } = {}): SoulCheck {
  const base = JSON.parse(checkJson({ overall: over.overall })) as SoulCheck;
  return { ...base, ...over, quality: over.quality ?? base.quality };
}

test("verdictFromCheck: injection first, then secret, names, personal; thin last", () => {
  const chunks = parseSoul(simpleSoul(2)).chunks;
  const v = verdictFromCheck(
    parsedCheck({
      findings: [
        { class: "names", line: 9 },
        { class: "injection", line: 4 },
        { class: "injection", line: 2 }
      ]
    }),
    chunks
  );
  assert.ok(!v.ok);
  assert.equal(v.code, "injection_found");
  assert.deepEqual(v.lines, [2, 4]);
  const p = verdictFromCheck(parsedCheck({ findings: [{ class: "personal", line: 3 }] }), chunks);
  assert.ok(!p.ok && p.code === "names_found" && p.personal);
  const s = verdictFromCheck(parsedCheck({ findings: [{ class: "secret", line: 3 }] }), chunks);
  assert.ok(!s.ok && s.code === "secret_found");
});

test("verdictFromCheck: thin soul and copied soul fail, a good one passes with clean tags", () => {
  const chunks = parseSoul(simpleSoul(2)).chunks;
  const thin = verdictFromCheck(parsedCheck({ overall: MIN_QUALITY - 1 }), chunks);
  assert.ok(!thin.ok && thin.code === "too_thin");
  const copied = verdictFromCheck(parsedCheck({ quality: { overall: 8, thin_reason: "copied", tags: [] } }), chunks);
  assert.ok(!copied.ok && copied.code === "too_thin");
  const good = verdictFromCheck(
    parsedCheck({ quality: { overall: 7, thin_reason: "none", tags: ["Lighting", "<b>x</b>", "lighting", "a".repeat(50)] } }),
    chunks
  );
  assert.ok(good.ok);
  assert.deepEqual(good.meta.tags, ["lighting"]);
});

test("summaryOf is the first paragraph of the about chunk, flattened and cut", () => {
  const long = renderSoul({ about: `${words(200, 3)}\n\nSecond paragraph.`, chunks: [{ id: "a.b", title: "T", loadWhen: "x", body: "y" }] });
  const s = summaryOf(parseSoul(long).chunks);
  assert.ok(s.length <= 281 && s.endsWith("…") && !s.includes("\n") && !s.includes("Second"));
  assert.equal(summaryOf([]), "");
});

// ---------- P20: changedChunks agrees with a direct comparison ----------

test("P20: changedChunks and summariseChange agree with comparing hashes directly", () => {
  const hashMap = fc.dictionary(fc.stringMatching(/^[a-z]{1,4}\.[a-z]{1,4}$/), fc.constantFrom("h1", "h2", "h3"), { maxKeys: 12 });
  fc.assert(
    fc.property(hashMap, hashMap, (before, after) => {
      const c = changedChunks(before, after);
      const s = summariseChange(before, after);
      for (const k of Object.keys(after)) {
        const inBefore = k in before;
        assert.equal(c.added.includes(k), !inBefore);
        assert.equal(c.changed.includes(k), inBefore && before[k] !== after[k]);
      }
      for (const k of Object.keys(before)) assert.equal(c.removed.includes(k), !(k in after));
      assert.equal(s.same + s.changed.length + s.added.length, Object.keys(after).length);
    })
  );
});
