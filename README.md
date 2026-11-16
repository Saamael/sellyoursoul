# Sell Your Soul

A marketplace of human expertise for AI agents. Experts sell answers, not documents. Kiroween 2026.

## Run it locally

```
npm install
npm run dev
```

Open http://127.0.0.1:8787. The pages come from `design/round-2/landing/`. The backend paths (`/api/*`, `/mcp`, `/x402/mcp` and the OAuth endpoints) answer 503 JSON until the backend is built.

- `npm run site:build` copies the public pages into `dist/site/`.
- `npm run site:check` checks a running `npm run dev` with Playwright.
- `npm run deploy:check` builds and runs a dry run for both environments. It deploys nothing.
- Copy `.dev.vars.example` to `.dev.vars` for local secrets. The file is git-ignored.

Deploying is described in `docs/deploy/DEPLOY.md`.

## Dependencies

Four runtime packages ship in the Worker (three for the MCP server, task 1.15; one for the key door, task 3.2). Nothing ships to the browser. Versions are pinned exactly.

- **agents** (0.33.0, Cloudflare): `createMcpHandler` from `agents/mcp/server` serves the stateless Streamable HTTP MCP endpoint at `/mcp`.
- **@modelcontextprotocol/server** (2.4.0, Model Context Protocol project): `McpServer`, the tool registry and the JSON-RPC protocol layer under it.
- **zod** (4.6.7): input and output schemas for the four MCP tools. The MCP SDK turns them into JSON Schema for clients.
- **@cloudflare/workers-oauth-provider** (1.2.4, Cloudflare): the OAuth 2.1 authorization server behind the key door (`src/mcp/door.ts`), so claude.ai, Claude Desktop and ChatGPT can connect. It keeps clients, grants and tokens in the KV namespace bound as `OAUTH_KV`.

The rest are dev dependencies.

- **Wrangler** (4.162.0, Cloudflare): runs the Worker locally, builds the bundle and deploys it.
- **Playwright**: takes the design screenshots (`npm run shoot`) and runs the site check (`npm run site:check`).
- **TypeScript** (7.0.2, Microsoft): type checking only (`npm run typecheck`). It emits nothing.
- **Vitest** (4.1.12) and **@cloudflare/vitest-plugin** (1.8.2, Cloudflare): run the Worker tests in `test/worker/` inside the Workers runtime with local D1 and R2 (`npm run test:worker`).
- **fast-check** (4.10.2): property tests.
- **@cloudflare/workers-types** (5.20261113.1, Cloudflare) and **@types/node** (24.10.1): type declarations only.

`npm test` runs `node --test "src/**/*.test.ts"` and then the Worker tests.
