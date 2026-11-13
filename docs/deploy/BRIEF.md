# Deploy prep: brief

Status: for two helpers, 13 Nov. The lead reviews and commits.

The founder bought `sellyoursoul.dev` on Cloudflare and connected the Cloudflare MCP server (OAuth; he was told to pick read-only). He asked us to get everything ready to deploy, check the Cloudflare side, and list everything the live site needs.

Read first: `.kiro/steering/security.md`, `voice.md` and `product.md`; `docs/backend/01-architecture.md` (Worker layout, bindings, environments, secrets), `02-agents-and-payments.md` (MCP and OAuth paths) and `MERGE-NOTES.md`.

The backend is designed but not built. The pages are in `design/round-2/landing/`. Another agent is editing that folder now: read it, never edit it.

## Part A: Cloudflare check (read-only)

Use the Cloudflare MCP server. Make read calls only: no POST, PUT, PATCH or DELETE, no setting changes, no new scopes. If a read needs a scope the connection lacks, note it and go on. If the Cloudflare tools are missing, stop and say so.

1. Who is connected (`whoami`), and how many accounts. Write the account name, never its id.
2. The plan: Workers Free or Workers Paid, and any other paid products.
3. The zone `sellyoursoul.dev`: status, name servers, SSL/TLS mode, Always Use HTTPS, minimum TLS version, DNSSEC, and DNS records (count and types only). Any Workers routes or custom domains on it.
4. The account's `workers.dev` subdomain, and whether it is on.
5. What already exists, names and counts only: Workers, D1 databases, R2 buckets, KV namespaces, Vectorize indexes, Turnstile widgets and AI Gateways. Flag any name that clashes with ours (`sell-your-soul*`, `sys-*`).
6. From Cloudflare's docs (the MCP `docs` tool, or developers.cloudflare.com), the current limits and prices that decide Free or Paid for our design. Give the URL and the date for each.
   - Workers: CPU time per request and requests per day, on Free and on Paid. Static assets: file size and file count.
   - D1, R2, KV, Vectorize (is it on Free, and with what limits), Workers AI (`@cf/baai/bge-m3`, the daily free allowance), the rate-limit binding, cron triggers, Workers Logs and Traces, and Turnstile.
7. Verdict: do we need Workers Paid ($5 a month), and for what exactly? `MERGE-NOTES.md` §3 Q1 says it is "required because search runs on Vectorize". Say whether that reason still holds, and name any other reason, such as CPU time for the upload scan and the answer guards.

Output: `docs/deploy/CLOUDFLARE-CHECK.md`. Write no other file.

## Part B: deploy prep (repo only)

Nothing touches the Cloudflare account. No `wrangler login`, no deploy, no resource creation, no `secret put`, no DNS change, no push and no commit.

### Decided by the lead

- **Wrangler 4**, pinned to an exact version as a local devDependency. Not the `cf` CLI: it is in beta, and our docs and `security.md` use Wrangler. The installed `cf-cli` skill suggests `cf` for new projects; we choose Wrangler on purpose.
- **One Worker**, `sell-your-soul`, configured in `wrangler.jsonc` at the repo root. `compatibility_date` 2026-11-13, `nodejs_compat`, and Workers Logs and Traces on. Read the skills first: `C:\Users\turch\.kiro\skills\workers-best-practices\SKILL.md` and `C:\Users\turch\.kiro\skills\wrangler\SKILL.md`.
- **Static site.** A build script copies the public pages and their assets from `design/round-2/landing/` into `dist/site/`, which is git-ignored. Public: `index`, `summon`, `key`, `drop`, `connect`, `authorize`, `404` and `assets/`. Not public: `system.html` with its own `system.css` and `system.js`, `shots/`, `tools/`, every `.md` except `assets/samples/test-soul.md`, and anything else. Report the file count, the total size and the largest file against the static-asset limits.
- **The seller prompt.** The build also copies `prompts/sell-your-soul.md` to `/sell-your-soul.md`, served as UTF-8 text with a short cache. Agents will fetch it. Another helper is writing it now; if it is missing, the build warns and goes on.
- `/drop` and `/key` must work without `.html`: the seller prompt and the claim link use them.
- `404.html` serves missing paths, with status 404.
- **The Worker runs first** only for the paths it will own: `/api/*`, `/mcp`, `/x402/mcp`, and the OAuth endpoints in doc 02 §3. Take the exact paths from doc 02. The key door page stays static.
- **Until the backend exists**, those paths answer with JSON, status 503 and `Cache-Control: no-store`. Suggested copy, to check against `voice.md`: "Answers are not live yet. Nothing was charged or saved. Try again soon."
- **Headers.** The pages get them from a `_headers` file, and Worker replies get them from code: a strict CSP, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, a tight `Permissions-Policy` and `Cross-Origin-Opener-Policy: same-origin`. The pages use `style` attributes, so `style-src` may need `'unsafe-inline'`. Scripts need only `'self'`. Turnstile's origin is added later, with the backend.
- **Environments.** Production is the top level, on the custom domain `sellyoursoul.dev` only. `env.preview` is on `workers.dev` only. Leave `www` out, and note a Redirect Rule for it in DEPLOY.md.
- **No resource bindings yet.** No D1, R2, KV, Vectorize, AI, rate-limit or cron bindings: the stub does not use them, and a binding without an id can make Wrangler create resources on deploy. In DEPLOY.md, list the planned bindings per environment (from doc 01 §3 and doc 02), with the commands that create them, for when the backend lands.
- **Secrets.** `.dev.vars.example` lists the names with empty values: `ANTHROPIC_API_KEY`, `KEY_PEPPER`, `IP_SALT` and `TURNSTILE_SECRET_KEY`. `.dev.vars` stays git-ignored. DEPLOY.md shows `npx wrangler secret put <NAME>`, where the founder pastes the value in his own terminal. For `KEY_PEPPER` and `IP_SALT`, give a PowerShell line that makes a random value and pipes it into `wrangler secret put` without printing it. Check that it prints nothing.
- **Scripts** in `package.json`: `site:build`, `dev` (`wrangler dev` on 127.0.0.1, port 8787), `deploy:check` (build, then `wrangler deploy --dry-run` for both environments), `deploy:preview` and `deploy`. Never run the last two.
- **README.md**, new and short: one line on what it is, how to run it locally, and a "Dependencies" list with Playwright and Wrangler and why each is there (hackathon rule). No licence line yet; the founder has not chosen one.
- Add `dist/` to `.gitignore`.

### Checks

1. `npm run site:build`. List what was copied.
2. `npm run deploy:check` passes for both environments.
3. `npm run dev`, then a Playwright check against it:
   - every public page loads with status 200 and all its fonts, with 0 console errors, 0 CSP violations and 0 failed requests;
   - a missing path serves `404.html` with status 404;
   - `/api/x` and `/mcp` answer 503 JSON with `no-store` and the headers;
   - `system.html` and `shots/` answer 404;
   - `/drop`, `/key` and, if it exists, `/sell-your-soul.md` answer 200;
   - `key.html#…` keeps its fragment.

   If a page fails inside a design file, rerun once, because the other agent may be mid-edit. Then report it rather than fix it.
4. Scan every new file: no key-shaped strings (`security.md`).

### Output

The files above, plus `docs/deploy/DEPLOY.md`:
- A checklist of everything the live site needs, Cloudflare or not: item, state, who does it, cost. Include the Anthropic API key and its monthly limit, the 2 test wallets, Turnstile, the public GitHub repo and its licence, and `/.kiro` committed.
- The founder's first deploy, step by step: `npx wrangler login`, `npm run deploy:preview`, check it, `npm run deploy`. Then rollback (`wrangler rollback`), and what it does not undo.
- The planned bindings and secrets per environment, and the risks.

Report the files changed and the check results. Do not commit.
