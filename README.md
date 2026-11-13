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

Dev dependencies only. Nothing ships to the browser or the Worker.

- **Wrangler** (4.162.0, Cloudflare): runs the Worker locally, builds the bundle and deploys it.
- **Playwright**: takes the design screenshots (`npm run shoot`) and runs the site check (`npm run site:check`).
