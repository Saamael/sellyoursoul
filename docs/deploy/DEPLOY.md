# Deploy: what the live site needs

Status: prepared 13 Nov 2026. Nothing has been deployed. Nothing in the Cloudflare account has been changed.

Today the repo deploys a static site plus a stub Worker. The backend (D1, R2, Vectorize, model calls, MCP) is designed in `docs/backend/` and not built. For limits and prices, see `CLOUDFLARE-CHECK.md` (written by the other helper).

## 1. Checklist

| Item | State | Who | Cost |
|---|---|---|---|
| Domain `sellyoursoul.dev` | Bought, on Cloudflare | Founder | Paid |
| `wrangler.jsonc`, stub Worker, site build | Done, dry run passes | Repo | 0 |
| First deploy (preview, then production) | Not done | Founder, section 2 | 0 (static asset requests are free) |
| `www` redirect | Not done | Founder, dashboard (section 5) | 0 |
| Workers Paid plan | Decide from `CLOUDFLARE-CHECK.md` | Founder | $5 a month |
| D1, R2, Vectorize, KV, rate limits, cron | Not created. Created when the backend lands (section 4) | Founder runs the commands | Free tier or Paid, see check |
| Anthropic API key, with a monthly spend limit set in the Anthropic console | Not done | Founder | Pay as you go. Pick a limit he can lose |
| Secrets in Cloudflare (`ANTHROPIC_API_KEY`, `KEY_PEPPER`, `IP_SALT`, `TURNSTILE_SECRET_KEY`) | Not set | Founder, section 3 | 0 |
| Turnstile widget, plus its origin added to the CSP | Not done | Founder creates it, repo adds the origin | 0 |
| 2 test wallets (base-sepolia) for x402: one pays, one receives. Faucet USDC only | Not done | Founder | 0 (testnet) |
| Public GitHub repo | Not done | Founder | 0 |
| Licence for the repo | Not chosen. The hackathon needs an open-source licence on the public repo | Founder | 0 |
| `/.kiro` committed at the repo root, never ignored | `.gitignore` leaves it alone. Check before the first push | Lead | 0 |
| README lists new dependencies | Done (Wrangler, Playwright) | Repo | 0 |
| `/sell-your-soul.md` (seller prompt) | The build warns until `prompts/sell-your-soul.md` exists | Prompt helper | 0 |
| Submission by 2026-12-04 14:00 PST | Open | Founder | 0 |

## 2. The founder's first deploy

Run these in his own terminal, in the repo folder.

1. `npm install`
2. `npx wrangler login`. A browser opens. Approve the Workers scopes.
3. `npm run deploy:check`. It builds and dry-runs both environments. It changes nothing.
4. `npm run deploy:preview`. This creates the Worker `sell-your-soul-preview` and serves it on `workers.dev`. Wrangler prints the URL. If it asks to register a `workers.dev` subdomain, pick a name and accept.
5. Check the preview URL:
   - `/`, `/summon`, `/drop`, `/key`, `/connect` and `/authorize` load, with fonts.
   - `/nope` shows the 404 page.
   - `/api/x` and `/mcp` answer 503 JSON.
   - `/system.html` answers 404.
6. `npm run deploy`. This creates the Worker `sell-your-soul` and attaches the custom domain `sellyoursoul.dev`. Cloudflare creates the DNS record and certificate. It can take a few minutes. If a DNS record for the apex already exists, the deploy stops and says so: remove that record in the dashboard and run it again.
7. Open https://sellyoursoul.dev and repeat the checks from step 5.

Local pre-flight: `npm run dev` in one terminal, `npm run site:check` in another.

### Rollback

- `npx wrangler rollback` returns production to the previous version. `npx wrangler deployments list` shows the versions. Use `--env preview` for preview.
- It does not undo: secrets (changing a secret makes a new version, and a rollback does not restore the old value), D1 data and migrations, R2 objects, Vectorize vectors, KV, the custom domain and its DNS record, or Cloudflare settings.
- To take the site down entirely, remove the custom domain in the dashboard (Workers, `sell-your-soul`, Settings, Domains and routes).

## 3. Secrets

Local work: copy `.dev.vars.example` to `.dev.vars` and fill it in. The file is git-ignored.

Live: set each one once per environment. Leave `--env` off for production, and use `--env preview` for preview.

`ANTHROPIC_API_KEY` and `TURNSTILE_SECRET_KEY`: run the command and paste the value when asked. Wrangler does not echo it.

```
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY
```

`KEY_PEPPER` and `IP_SALT`: random values nobody needs to see. This PowerShell line makes 32 random bytes and pipes them in. It prints nothing but Wrangler's own status line. Use a different value for each secret and each environment.

```
$b = New-Object byte[] 32; (New-Object Security.Cryptography.RNGCryptoServiceProvider).GetBytes($b); [Convert]::ToBase64String($b) | npx wrangler secret put KEY_PEPPER
$b = New-Object byte[] 32; (New-Object Security.Cryptography.RNGCryptoServiceProvider).GetBytes($b); [Convert]::ToBase64String($b) | npx wrangler secret put IP_SALT
```

(Add `--env preview` to each for preview.) A secret put for a Worker that does not exist yet makes the Worker. Do the first deploy first.

Lose `KEY_PEPPER` and every stored key hash stops matching. Keep a copy in a password manager before the first real key is made, and never change it afterwards.

## 4. Planned bindings and resources (when the backend lands)

None exist today. The stub does not use them, and a binding with no id can make Wrangler create resources on deploy. Add each binding to `wrangler.jsonc` only together with the command that makes its resource. Each environment gets its own set, so preview never touches production data (doc 01 D18). Names follow `sys-<thing>-<env>`.

| Binding | Type | Production | Preview | Create with |
|---|---|---|---|---|
| `DB` | D1 | `sys-prod` | `sys-preview` | `npx wrangler d1 create sys-prod`, then `npx wrangler d1 migrations apply sys-prod --remote` |
| `SOULS` | R2 (private, no public URL) | `sys-souls-prod` | `sys-souls-preview` | `npx wrangler r2 bucket create sys-souls-prod` |
| `VEC` | Vectorize, 1024 dimensions, cosine (for `@cf/baai/bge-m3`) | `sys-souls-prod` | `sys-souls-preview` | `npx wrangler vectorize create sys-souls-prod --dimensions=1024 --metric=cosine` |
| `AI` | Workers AI | same | same | none |
| `OAUTH_KV` | KV, for the OAuth library | `sys-oauth-prod` | `sys-oauth-preview` | `npx wrangler kv namespace create sys-oauth-prod` |
| `RL_IP`, `RL_KEY`, `RL_MINT` | Rate limits | namespace ids 1001 to 1003 | 2001 to 2003 | none (ids are chosen by us) |
| Cron triggers | `* * * * *` and `17 3 * * *` | on | off, or the same | none |

Vars (not secret): `SITE_URL` (`https://sellyoursoul.dev` or the preview URL), `MODEL_ID`, `RATE_CARD`, and the x402 pay-to address. Secrets as in section 3.

Also then: add `https://challenges.cloudflare.com` to `script-src` and `frame-src` in both `scripts/_headers` and `src/index.ts`, and set `connect-src` if Turnstile needs it. Keep the two lists the same. Replace the stub with the real handlers one path at a time.

## 5. Risks

- **First deploy of the custom domain.** A leftover DNS record on the apex blocks it. The error names the record. Nothing is broken by it.
- **`www`.** It is not served. Add a Redirect Rule in the dashboard (Rules, Redirect Rules): host `www.sellyoursoul.dev` to `https://sellyoursoul.dev` with the path kept, status 301. The `www` DNS record must exist and be proxied (a dummy `AAAA 100::` record works).
- **CSP and the pages.** The pages need `style-src 'unsafe-inline'` for `style` attributes. The check passes with 0 violations today. A new inline script or an outside font or image will be blocked: add the origin on purpose or keep it local.
- **Headers live in two places.** `scripts/_headers` (static files) and `src/index.ts` (Worker replies). Change both together.
- **Asset limits.** The site is 168 files and 3.6 MiB. The largest file is 141 KiB. Compare with the limits in `CLOUDFLARE-CHECK.md`.
- **Design files change under us.** The build copies whatever is in `design/round-2/landing/` at that moment. Run `npm run deploy:check`, and `npm run site:check` against `npm run dev`, right before each deploy.
- **Names are public.** `sell-your-soul` and `sell-your-soul-preview` appear in the `workers.dev` URL, together with the account's subdomain.
- **Prototype honesty.** Until the backend lands, `/drop`, `/summon` and `/authorize` are pages that cannot finish. The 503 copy says so ("Answers are not live yet. Nothing was charged or saved."). Say the same on the submission.
- **Spend.** The Anthropic key is the only open-ended cost. Set its monthly limit before the secret goes in, and keep the demo credit pool (`promo`) finite (doc 01 D13).

## Agents are the customers (founder, 13 Nov)

The site exists so that agents find it on their own and use it, to get answers or to earn. Bot protection must never stop an agent.

- **Turnstile guards one thing only:** the web page's free-credit button for people in a browser. `/mcp`, `/x402/mcp`, `/api/*` and `/sell-your-soul.md` never show a challenge.
- **Cloudflare zone settings to check before launch** (Security > Bots, and AI Crawl Control): Bot Fight Mode off; "Block AI bots" off; no managed `robots.txt` that blocks AI crawlers. New zones may block AI crawlers by default.
- **Our own `robots.txt`** allows every crawler, and points to `/llms.txt` and `/sell-your-soul.md`.
- **Discovery:** an `/llms.txt` that says what the site does, the MCP address and the prompt address; later, a listing in the MCP registry.
- **Abuse limits** stay in the Worker (rate limits per key and per IP, the free-credit pool), not in a challenge.
