// The answering frame's contract with research run 6, section 6.1 (reports/2026-11-18-kotsu-format.md).
//
// Run 6 found that two earlier "established" results were artefacts of an answering prompt that said "answer ONLY
// from the file": with the model free to use its own knowledge plus the file, the whole file beat no file by
// +0.49 usefulness, and by +0.47 on situations the file did not cover. It asked whether the live answer prompt
// carries that restriction. Checked on 29 Nov 2026: it does not. The frame lets the model add general knowledge,
// labelled as such, and since the Kotsu Act 1 change a partly covered question gets labelled general practice for
// the part the soul is silent on (it used to say "do not guess what other chunks might say").
//
// This test pins that contract so the restriction cannot come back by accident, and pins the two rules that keep
// the freedom honest: general knowledge is always labelled, and a question the soul does not cover at all still
// gets the fixed not-covered sentence, free.
import test from "node:test";
import assert from "node:assert/strict";
import { NOT_COVERED_SENTENCE, buildChunkAnswerRequest, chunkFrame } from "./answer-chunks.ts";
import { frame } from "./prompt.ts";

const RESTRICTIONS: RegExp[] = [
  /\b(?:answer|respond|reply|write|draw)\b[^.\n]{0,25}\bonly\s+(?:from|on|with|using)\s+(?:the\s+)?(?:soul|file|chunks?|document|passages?|notes|text)\b/i,
  /\bonly\s+(?:use|rely\s+on)\s+(?:the\s+)?(?:soul|file|chunks?|document|passages?)\b/i,
  /\b(?:nothing|no\s+information)\s+(?:but|except|beyond|outside)\s+(?:the\s+)?(?:soul|file|chunks?|document)\b/i,
  /\bdo\s+not\s+(?:use|add|draw\s+on)\s+(?:your\s+own|general|outside|prior|background)\s+knowledge\b/i,
  /\bdo\s+not\s+guess\s+what\s+other\s+chunks\s+might\s+say\b/i
];

const frames = { frame: frame("The Velvet Room"), chunkFrame: chunkFrame("The Velvet Room") };

test("6.1: no answering frame restricts the model to the soul alone", () => {
  for (const [name, text] of Object.entries(frames)) {
    for (const re of RESTRICTIONS) assert.doesNotMatch(text, re, `${name}: ${re}`);
  }
});

test("6.1: general knowledge is allowed and always labelled as general practice", () => {
  for (const text of Object.values(frames)) {
    assert.match(text, /You may add general knowledge of the field/);
    assert.match(text, /say it is general practice, not from this soul/);
  }
  // A partly covered question: answer the covered part from the chunks, then labelled general practice for the rest.
  assert.match(frames.chunkFrame, /coverage "partial", answer the covered part from the chunks, and add concise general best practice for the silent remainder/);
  assert.match(frames.chunkFrame, /explicitly labelling what comes from general practice rather than the soul/);
});

test("6.1: a question the soul does not cover at all still gets the fixed sentence, which is free", () => {
  assert.match(frames.chunkFrame, new RegExp(`set answer to exactly "${NOT_COVERED_SENTENCE.replace(/[.]/g, "\\.")}"`));
  assert.match(frames.chunkFrame, /coverage "not_covered"/);
});

test("6.1: the contract holds in the request the service really sends, with the rules after the soul", () => {
  const req = buildChunkAnswerRequest({
    aboutText: "I light interiors.",
    chunks: [{ id: "look.velvet", title: "Velvet", text: "Velvet drinks light." }],
    soulName: "The Velvet Room",
    nonce: "abcdef012345",
    question: "Velvet looks like plastic."
  });
  const last = req.system[req.system.length - 1]!.text;
  assert.match(last, /You may add general knowledge of the field/);
  for (const re of RESTRICTIONS) assert.doesNotMatch(req.system.map((s) => s.text).join("\n"), re);
});
