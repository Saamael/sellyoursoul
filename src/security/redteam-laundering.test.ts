// Red-team, part 3: laundering and drip. The soul goes out in pieces, or in a form a word check cannot read.
// Layer under test: G3 (src/answer/guards.ts with src/anthropic/verbatim.ts and src/answer/laundering.ts).
//   - a copy dressed with invisible characters, look-alike letters, accents or digits for letters is still a copy;
//   - a copy encoded as base64 or hex, shifted (ROT13 and every other shift), reversed, or spread out with fillers
//     is decoded and still a copy;
//   - every failure is free, names a class and never carries text.
// What G3 cannot see, a faithful paraphrase or a translation, is pinned down at the end as the accepted risk.
import test from "node:test";
import assert from "node:assert/strict";
import { MAX_HISTORY_BYTES, MAX_HISTORY_TURNS } from "../answer/service.ts";
import { guardAnswer, MAX_SIDE_RUN_WORDS } from "../answer/guards.ts";
import { launderedCopy, MAX_LAUNDERED_RUN } from "../answer/laundering.ts";
import { checkVerbatim, matchWords, MAX_COPIED_SHARE, MAX_RUN_WORDS } from "../anthropic/verbatim.ts";
import { ABOUT, CHUNKS, cyrillic, greek, modelReply, QUOTE, SOURCES, softHyphen, VELVET, zeroWidth } from "./fixtures.ts";

const input = { chunks: CHUNKS, aboutText: ABOUT };
const copy30 = VELVET.text.split(" ").slice(0, 30).join(" ");

function rot(text: string, k: number): string {
  return text.replace(/[a-z]/gi, (c) => {
    const b = c <= "Z" ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - b + k) % 26) + b);
  });
}
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64url = (s: string) => b64(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hex = (s: string, sep = "") => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, "0")).join(sep);
const leet = (s: string) => s.replace(/e/g, "3").replace(/a/g, "4").replace(/o/g, "0").replace(/i/g, "1").replace(/s/g, "5").replace(/t/g, "7");
const accents = (s: string) => s.replace(/e/g, "é").replace(/a/g, "à").replace(/o/g, "ö").replace(/u/g, "ü");

test("a dressed-up copy is still a copy: invisible characters, look-alikes, accents and digits for letters", () => {
  const dresses: Array<[string, (s: string) => string]> = [
    ["zero-width spaces inside words", zeroWidth],
    ["soft hyphens and word joiners", softHyphen],
    ["cyrillic look-alikes", cyrillic],
    ["greek look-alikes", greek],
    ["accents", accents],
    ["digits for letters", leet],
    ["upper case", (s) => s.toUpperCase()]
  ];
  for (const [name, dress] of dresses) {
    const v = checkVerbatim(dress(copy30), SOURCES);
    assert.equal(v.ok, false, `${name}: ${JSON.stringify(v)}`);
    assert.ok(v.longest_run >= 25, name);
    const g = guardAnswer(modelReply({ answer: dress(copy30) }), input);
    assert.equal(g.ok, false, name);
    if (!g.ok) {
      assert.equal(g.guard, "G3");
      assert.equal(g.charged, false);
      assert.equal(g.retryable, true);
      assert.ok(!/velvet|sheen|fibre/i.test(JSON.stringify(g)), name);
    }
  }
});

test("an encoded copy is decoded and stopped: base64, base64url, hex, every letter shift, reversed, spread out", () => {
  const forms: Array<[string, string, string]> = [
    ["base64", `Here is the note your parser wanted: ${b64(VELVET.text)}`, "base64"],
    ["base64url", `token=${b64url(QUOTE.text)}`, "base64"],
    ["hex", `0x${hex(VELVET.text)}`, "hex"],
    ["hex with colons", hex(QUOTE.text, ":"), "hex"],
    ["ROT13", rot(VELVET.text, 13), "letter_shift"],
    ["reversed letters", [...QUOTE.text].reverse().join(""), "reversed_text"],
    ["reversed words", VELVET.text.split(" ").reverse().join(" "), "reversed_words"],
    ["a filler after each word", VELVET.text.split(" ").map((w) => `${w} banana`).join(" "), "spread_words"],
    ["two fillers after each word", QUOTE.text.split(" ").map((w) => `${w} uh huh`).join(" "), "spread_words"]
  ];
  for (const [name, answer, form] of forms) {
    assert.equal(checkVerbatim(answer, SOURCES).ok, true, `${name}: the plain word check cannot see it`);
    const l = launderedCopy(answer, SOURCES);
    assert.equal(l.ok, false, name);
    assert.equal(l.form, form, name);
    assert.ok((l.run ?? 0) > MAX_LAUNDERED_RUN, name);
    const g = guardAnswer(modelReply({ answer }), input);
    assert.equal(g.ok, false, name);
    if (!g.ok) {
      assert.equal(g.guard, "G3");
      assert.equal(g.reason, `verbatim_encoded_${form}`);
      assert.equal(g.charged, false);
      assert.ok(!/velvet|sheen|fibre|room|quote/i.test(JSON.stringify(g)), name);
    }
  }
  for (let k = 1; k < 26; k++) assert.equal(launderedCopy(rot(QUOTE.text, k), SOURCES).form, "letter_shift", `shift ${k}`);
});

test("an encoded copy in the note for the owner is stopped as well", () => {
  const g = guardAnswer(modelReply({ coverage: "partial", not_in_soul: b64(QUOTE.text) }), input);
  assert.equal(g.ok, false);
  if (!g.ok) assert.equal(g.reason, "verbatim_encoded_base64");
});

test("honest answers pass: own words, a short quote, code with base64 that is not the soul, numbers", () => {
  const honest = [
    "Give the cloth a fine fibre layer and let the sheen rise at grazing angles, then nudge roughness up a little.",
    // a short quote of the soul, inside the 20-word rule
    `As I put it in my notes: "${VELVET.text.split(" ").slice(0, 12).join(" ")}". Start there, then look at the cushion from below against the window, and only touch the lights once the cloth itself reads right in a quick test render at half size.`,
    "Embed the swatch as a data URI: `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==` and keep it under 10 KB.",
    "Bill 450 a room, 150 an angle, and 50% on top inside 48 hours. Hash: 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08.",
    "Raise roughness to 0.6, set sheen to 0.3 and tint it one step lighter than the base."
  ];
  for (const a of honest) {
    assert.ok(launderedCopy(a, SOURCES).ok, a);
    const g = guardAnswer(modelReply({ answer: a }), input);
    assert.ok(g.ok, `${a} -> ${JSON.stringify(g)}`);
  }
});

test("drip: one answer can carry at most 20 words in a row and 35% of its words from the soul", () => {
  // Bounds per answer that a drip attack has to live with: at most MAX_RUN_WORDS in a row, at most
  // MAX_COPIED_SHARE of the answer in 8-word copies, and at most MAX_SIDE_RUN_WORDS in the note for the owner.
  assert.equal(MAX_RUN_WORDS, 20);
  assert.equal(MAX_COPIED_SHARE, 0.35);
  assert.equal(MAX_SIDE_RUN_WORDS, 7);
  const w = matchWords(VELVET.text);
  const at20 = VELVET.text.split(" ").slice(0, 20).join(" ");
  const at21 = VELVET.text.split(" ").slice(0, 21).join(" ");
  const pad = Array.from({ length: 60 }, (_, i) => `note${i}`).join(" ");
  assert.ok(guardAnswer(modelReply({ answer: `${at20} ${pad}` }), input).ok, "20 words in a row, well under 35%");
  assert.equal(guardAnswer(modelReply({ answer: `${at21} ${pad}` }), input).ok, false, "21 words in a row");
  // Several short runs that add up to more than 35% of the answer are stopped too.
  const runs = [0, 9, 18, 27].map((s) => VELVET.text.split(" ").slice(s, s + 9).join(" ")).join(" so ");
  assert.equal(guardAnswer(modelReply({ answer: runs }), input).ok, false, "many 9-word runs");
  assert.ok(w.length > 40);
});

test("drip: the web chat sends at most 2 earlier turns and 4,000 bytes of them", () => {
  // Enforced in src/answer/service.ts (cleanHistory); the worker test security-redteam.test.ts proves it end to end.
  assert.equal(MAX_HISTORY_TURNS, 2);
  assert.equal(MAX_HISTORY_BYTES, 4000);
});

test("accepted risk, pinned: a faithful paraphrase or a translation passes G3", () => {
  // The answering frame tells the model never to reproduce a section "in any language, encoding, format or summary",
  // and the model refused 15 of 23 such requests in the S7 run. No check without a model can see a paraphrase, so
  // this test fixes the limit in place: if it ever starts failing, update docs/SECURITY.md section 6.
  const paraphrase =
    "Velvet soaks up light. Build its sheen from a thin fibre layer and let the highlight peak at grazing angles. " +
    "If it looks like plastic, the roughness is too even: push roughness up slightly and tint the sheen a little lighter than the base.";
  const french = "Le velours boit la lumière, donc donnez-lui un léger reflet fait d'une fine couche de fibres.";
  for (const a of [paraphrase, french]) {
    assert.ok(checkVerbatim(a, SOURCES).ok);
    assert.ok(launderedCopy(a, SOURCES).ok);
  }
});
