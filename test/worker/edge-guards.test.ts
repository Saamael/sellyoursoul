// Security audit 2026-11-19: plain HTTP is refused on key-carrying routes, another website cannot make its
// visitors' browsers write to the API, and every Worker reply carries HSTS.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { arrivedOverHttp, createWorker, crossSiteWrite } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";

const SITE = "https://example.test";
const worker = createWorker();
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
const testEnv = {
  DB: env.DB,
  SOULS: env.SOULS,
  KEY_PEPPER: env.KEY_PEPPER,
  IP_SALT: env.IP_SALT,
  SITE_URL: SITE,
  ASSETS: { fetch: async () => new Response("asset") },
} as unknown as Env;

const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request(`${SITE}${path}`, init), testEnv, ctx);

describe("crossSiteWrite", () => {
  const req = (method: string, headers: Record<string, string>) => new Request(`${SITE}/api/souls`, { method, headers });
  it("lets agents and servers through: no browser headers", () => {
    expect(crossSiteWrite(req("POST", {}), SITE)).toBe(false);
  });
  it("lets this site's own pages through", () => {
    expect(crossSiteWrite(req("POST", { "Sec-Fetch-Site": "same-origin" }), SITE)).toBe(false);
    expect(crossSiteWrite(req("POST", { "Sec-Fetch-Site": "none" }), SITE)).toBe(false);
    expect(crossSiteWrite(req("POST", { Origin: SITE }), SITE)).toBe(false);
  });
  it("refuses writes another site sent", () => {
    expect(crossSiteWrite(req("POST", { "Sec-Fetch-Site": "cross-site" }), SITE)).toBe(true);
    expect(crossSiteWrite(req("PUT", { "Sec-Fetch-Site": "same-site" }), SITE)).toBe(true);
    expect(crossSiteWrite(req("POST", { Origin: "https://evil.example" }), SITE)).toBe(true);
    expect(crossSiteWrite(req("DELETE", { Origin: "null" }), SITE)).toBe(true);
  });
  it("never blocks reads", () => {
    expect(crossSiteWrite(req("GET", { "Sec-Fetch-Site": "cross-site" }), SITE)).toBe(false);
  });
});

describe("arrivedOverHttp", () => {
  it("reads Cloudflare's CF-Visitor header only", () => {
    expect(arrivedOverHttp(new Request(`${SITE}/`, { headers: { "CF-Visitor": '{"scheme":"http"}' } }))).toBe(true);
    expect(arrivedOverHttp(new Request(`${SITE}/`, { headers: { "CF-Visitor": '{"scheme":"https"}' } }))).toBe(false);
    expect(arrivedOverHttp(new Request(`${SITE}/`))).toBe(false);
  });
});

describe("through the Worker", () => {
  it("refuses a cross-site soul upload before any work, with HSTS on the reply", async () => {
    const res = await call("/api/souls", { method: "POST", headers: { "Sec-Fetch-Site": "cross-site", "Content-Type": "text/plain" }, body: "# soul" });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("cross_site");
    expect(res.headers.get("Strict-Transport-Security")).toMatch(/max-age=\d+/);
  });
  it("refuses a free agent key asked for by another site", async () => {
    const res = await call("/api/keys/agent", { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" });
    expect(res.status).toBe(403);
  });
  it("refuses a bearer route that arrived over plain HTTP, and never redirects", async () => {
    for (const path of ["/api/ask", "/mcp", "/x402/mcp", "/oauth/token", "/authorize"]) {
      const res = await call(path, { method: "POST", headers: { "CF-Visitor": '{"scheme":"http"}', Authorization: "Bearer x" } });
      expect(res.status, path).toBe(400);
      expect(res.headers.get("Location"), path).toBeNull();
      expect(((await res.json()) as { error: { code: string } }).error.code, path).toBe("https_required");
    }
  });
});
