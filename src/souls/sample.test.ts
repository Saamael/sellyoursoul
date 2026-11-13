import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isSampleSoul, normaliseForHash, SAMPLE_SOUL_HASH, soulTextHash } from "./sample.ts";

const file = join(import.meta.dirname, "..", "..", "design", "round-2", "landing", "assets", "samples", "test-soul.md");

test("SAMPLE_SOUL_HASH matches the sample soul file", async () => {
  const actual = await soulTextHash(readFileSync(file, "utf8"));
  assert.equal(SAMPLE_SOUL_HASH, actual, `sample file changed; set SAMPLE_SOUL_HASH to ${actual}`);
});

test("the hash ignores line endings, invisible characters and trailing space, and nothing else", async () => {
  const text = readFileSync(file, "utf8");
  assert.ok(await isSampleSoul(text.replace(/\n/g, "\r\n")));
  assert.ok(await isSampleSoul(text + "\n\n  "));
  assert.ok(await isSampleSoul(text.replace("The Night", "The\u200b Night")));
  assert.equal(await isSampleSoul(text.replace("The Night", "The Day")), false);
  assert.equal(normaliseForHash("a \r\nb\t\n"), "a\nb");
});
