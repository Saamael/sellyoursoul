// Smoke test for the harness itself: D1 and R2 exist, fast-check runs, the stub client follows its script.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { createStubClient } from "./stub-client.ts";
import type { MessagesRequest } from "../../../src/anthropic/prompt.ts";

const req = { model: "m", max_tokens: 10, system: [], messages: [] } as MessagesRequest;

describe("harness", () => {
  it("has local D1 and R2", async () => {
    const row = await env.DB.prepare("SELECT 1 AS one").first<{ one: number }>();
    expect(row?.one).toBe(1);
    await env.SOULS.put("probe", "x");
    expect(await (await env.SOULS.get("probe"))?.text()).toBe("x");
    expect(env.MODEL_STUB).toBe("1");
  });

  it("runs property tests", () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) => a + b === b + a));
  });

  it("plays scripted outcomes in order, then refuses", async () => {
    const stub = createStubClient([
      { text: "one", usage: { input_tokens: 5, output_tokens: 6 } },
      { error: "overloaded", status: 529 }
    ]);
    const first = await stub.message(req);
    expect(first.text).toBe("one");
    expect(first.usage.output_tokens).toBe(6);
    await expect(stub.stream(req)).rejects.toMatchObject({ kind: "overloaded" });
    await expect(stub.message(req)).rejects.toThrow(/no outcome scripted/);
    expect(stub.calls.map((c) => c.method)).toEqual(["message", "stream", "message"]);
  });
});
