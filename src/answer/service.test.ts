// Pure parts of task 1.13 (no D1): the cost line, the head read of `Depends on:`, and the interface constants.
// The pipeline itself runs against local D1 in workerd: see test/worker/answer.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { dependsOnFromHead, statusLabelOf } from "./adapter.ts";
import { costLine } from "./service.ts";
import { split } from "../ledger/split.ts";

test("cost line: 5 cents splits 3.5 and 1.5 and names the soul", () => {
  assert.deepEqual(costLine("paid", 50_000, "The Lightkeeper"), {
    charged_micro: 50_000,
    to_soul_micro: 35_000,
    to_house_micro: 15_000,
    display: "5¢: 3.5¢ to The Lightkeeper, 1.5¢ to the house"
  });
});

test("P43: a free taste never shows money to the soul or the house", () => {
  fc.assert(
    fc.property(fc.integer({ min: 20_000, max: 200_000 }), (price) => {
      const c = costLine("free", price, "Anyone");
      assert.equal(c.to_soul_micro, 0);
      assert.equal(c.to_house_micro, 0);
      assert.equal(c.charged_micro, price);
    })
  );
});

test("paid cost line: soul plus house equals the price for every price", () => {
  fc.assert(
    fc.property(fc.integer({ min: 20_000, max: 200_000 }), (price) => {
      const c = costLine("paid", price, "Anyone");
      assert.equal(c.to_soul_micro + c.to_house_micro, price);
      assert.deepEqual({ s: c.to_soul_micro, h: c.to_house_micro }, { s: split(price).seller, h: split(price).house });
    })
  );
});

test("a soul name cannot add markup to the cost line", () => {
  assert.ok(!costLine("paid", 50_000, "<b>Evil`\nname</b>").display.match(/[<>`\n]/));
});

test("dependsOnFromHead reads the line the parser reads, within the first lines only", () => {
  assert.deepEqual(dependsOnFromHead("## a.b: T\nLoad when: x\nDepends on: App, Renderer\n\nbody"), ["app", "renderer"]);
  assert.deepEqual(dependsOnFromHead("## a.b: T\nLoad when: x\n\nbody\nDepends on: app"), ["app"]);
  assert.deepEqual(dependsOnFromHead("## a.b: T\n" + "x\n".repeat(9) + "Depends on: app"), []);
  assert.deepEqual(dependsOnFromHead("## a.b: T\nLoad when: x\n"), []);
});

test("status label: demo wins over verified", () => {
  assert.equal(statusLabelOf({ is_demo: 1, verification: "verified" }), "Demo soul");
  assert.equal(statusLabelOf({ is_demo: 0, verification: "verified" }), "Verified");
  assert.equal(statusLabelOf({ is_demo: 0, verification: "unverified" }), "Unverified");
});
