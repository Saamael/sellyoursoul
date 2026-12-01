# Connect to Kotsu by its own address: OAuth sign-in on mcp.kotsulab.org (1 Dec 2026)

Branch `oauth-per-host`, built on `fix/scanner-relative-paths`, which already holds `x402-live-ledger`. Not pushed, not
deployed. Production still runs `07c2f382`.

## What it does

A person adds **`https://mcp.kotsulab.org/mcp`** to their agent. The agent finds Kotsu Lab's own sign-in, opens a
Kotsu Lab page at `https://mcp.kotsulab.org/authorize`, and the person picks or makes an API key and allows it. Then
the agent calls `kotsu(action=…)` and `kotsu_vision(action=…)` with the token. Nothing changes on sellyoursoul.dev.

| | sellyoursoul.dev | mcp.kotsulab.org, before | mcp.kotsulab.org, on this branch |
|---|---|---|---|
| Protected-resource metadata | resource `https://sellyoursoul.dev/mcp`, "Sell Your Soul" | named sellyoursoul.dev's resource (a client must refuse it) | resource `https://mcp.kotsulab.org/mcp`, "Kotsu Lab" |
| Authorization-server metadata | issuer sellyoursoul.dev | 404 | issuer `https://mcp.kotsulab.org`, its own endpoints |
| `/oauth/register`, `/oauth/token` | as before | 404 | answer on mcp.kotsulab.org |
| 401 at `/mcp` | `realm="sell-your-soul"`, its own metadata | pointed at sellyoursoul.dev | `realm="kotsu-lab"`, its own metadata |
| `/authorize` | the Sell Your Soul page | the Sell Your Soul page | a plain Kotsu Lab page, same flow |
| `/` | the Sell Your Soul home | the Sell Your Soul home | a plain Kotsu Lab page |
| A token from the other host | refused | (no tokens of its own) | refused |

The sign-in story is the key door as it is: the person picks the key saved in their browser, pastes one, or makes a
free one (20 answers). There is no Google sign-in. Tools keep their live names.

## What changed

- `src/mcp/door.ts`: one door per host on an allowlist. `https://mcp.kotsulab.org` is its own issuer with its own
  resource (`/mcp`), name ("Kotsu Lab"), 401 realm (`kotsu-lab`) and page (`/kotsu/authorize`). Every other host gets
  SITE_URL's door, exactly as before. Each door's OAuth server knows only its own resource, so a token, code or
  refresh token is bound to the host it was issued on. `/oauth/approve` accepts only the door's own host as Origin.
- `src/index.ts`: `GET /` on mcp.kotsulab.org serves the Kotsu Lab page. Any other host gets the assets, as before.
- `wrangler.jsonc`: `"/"` added to `run_worker_first`, so the Worker can see `/` on mcp.kotsulab.org. On
  sellyoursoul.dev the Worker hands `/` to the assets unchanged (checked below: same status, headers and body).
- `design/kotsu/`: `index.html`, `authorize.html`, `kotsu.css`, `authorize.js`. Plain, system fonts, light and dark,
  no images. The page script reuses `/assets/js/api.js` for the browser's key and the free key.
- `scripts/build-site.mjs`: copies them to `dist/site/kotsu/`.
- `test/worker/door.test.ts`: 9 new tests (below); the old 19 pass unchanged.

Not changed: scopes stay `[]` and the metadata lists none, as on sellyoursoul.dev today. No `offline_access`.
Refresh tokens are issued anyway (30 days, rotating).

## Test results

All on this branch, 1 Dec 2026.

- `npm run typecheck`: pass. `npm run test:node`: 366 pass. `npm run test:worker`: 484 pass, 6 skipped (475 before,
  plus the 9 new). `npm run test:security`: 90 Node and 15 Worker pass. `node prompts/tests/run-tests.mjs`: 33/33.
  `npm run check:markers`: pass. `npm run deploy:check` (dry run, both environments): pass, 2,071 KiB (435 KiB gzip).
- New Worker tests (`door.test.ts`):
  - sellyoursoul.dev answers as before: both metadata documents, the authorization-server document and the 401
    challenge are compared with today's answers recorded from the live code; registration returns the same fields;
    `/authorize` and `/` are the Sell Your Soul ones.
  - Kotsu Lab's door: its metadata and 401 name mcp.kotsulab.org; `/` and `/authorize` are its pages; a whole
    sign-in (register, key at the door, code, token, refresh, `/mcp` lists `kotsu` and `kotsu_vision`); the redirect
    carries `iss=https://mcp.kotsulab.org`.
  - No crossing: each host's token is refused by the other's `/mcp`, both ways; a code and a refresh token from
    mcp.kotsulab.org are refused by the other token endpoint; an approval with the other host's Origin is refused,
    and so is a handle sent to the wrong host.
  - The cross-host test was checked by a mutation (letting `/mcp` accept any door's token): it fails, as it should.
- Local `wrangler dev` walk-through on both host names (the Worker seeing `https://<host>/…`, production flags,
  local D1 and KV, a local free agent key):
  - sellyoursoul.dev, before and after this change: metadata, authorization-server document, registration, `/`,
    `/authorize` and `/connect` match (only ETags differ, which every rebuild changes; `/connect` is not routed through
    the Worker and changed the same way).
  - Full sign-in on each host: register 201, Kotsu Lab or Sell Your Soul page, approve 200 with `iss` of that host,
    token 200 (1 h, with refresh), `/mcp` 200 listing `kotsu` and `kotsu_vision`.
  - Cross-host: sellyoursoul.dev's token on mcp.kotsulab.org's `/mcp` is 401, and the other way round.
- Live today (read-only): `https://mcp.kotsulab.org` answers Claude-User, ClaudeBot, python-requests and curl without a
  Cloudflare challenge (metadata 200, `/mcp` 401).

## Needs Igor

1. **The go to deploy.** This branch also carries `fix/scanner-relative-paths` (the scanner fix and the two test
   fixes), which was waiting for your go. Deploying this ships both. Wallet free starts stay at 0, as in production now.
2. **Turnstile hostname.** For "Get a free key" on the Kotsu Lab page, add `mcp.kotsulab.org` to the Turnstile widget's
   hostnames (Cloudflare dashboard, Turnstile, the widget sellyoursoul.dev uses). Until then that button fails with a
   plain message, and pasting a key, or using one already saved, still works.
3. **Anthropic's IP range.** Nothing challenges agent clients today. If claude.ai's connect step fails after deploy,
   look at Security, Events on the kotsulab.org zone, and add a skip rule for Anthropic's published IP ranges.
4. Optional: keep this file private by adding it to the strip list of the public sync.

## Deploy and roll back

```
cd ~/Projects/wt/sys-scanner-fix                                   # the worktree with branch oauth-per-host
[ -e node_modules ] || ln -s ../sys-x402-live/node_modules node_modules   # this worktree has no node_modules of its own
git status --short                                                 # on oauth-per-host; only "?? node_modules" (the link)
npm run deploy:check                                               # dry run, both environments: must end without an error
npm run deploy                                                     # site build, then wrangler deploy to production
npx wrangler deployments list --env=                               # note the new version id
bash scripts/check-door-hosts.sh                                   # right away: see the next section
```

The link points at the same packages as `x402-live-ledger` (`package.json` and `package-lock.json` are identical), and
`npm run deploy:check` from this folder, with the link, passed on 1 Dec 2026.

Roll back to what runs now:

```
npx wrangler rollback 07c2f382-e80c-40d1-b838-5a3d9041178d --env=
```

(Code only; D1, KV and secrets are untouched by either.)

## Checks right after deploy, no key

`bash scripts/check-door-hosts.sh`, read-only, prints one line per check and exits non-zero if any fails:

- sellyoursoul.dev must answer exactly as before the deploy: `/` (body and its static CSP header), both
  protected-resource documents, the authorization-server document, and the `/mcp` 401 (status, body, challenge).
  These are compared with hashes recorded from the live site on 1 Dec 2026; all 8 passed against production then.
- mcp.kotsulab.org must answer with its own door: `/` is Kotsu Lab's page, its protected-resource document and issuer
  name mcp.kotsulab.org, `/oauth/register` exists, and the 401 challenge is `realm="kotsu-lab"` with its own metadata.
  Before the deploy 5 of these 6 fail, by design (on 1 Dec only the 401 status passed).

If a sellyoursoul.dev line fails, roll back at once. If only a mcp.kotsulab.org line fails, sellyoursoul.dev is fine;
look at that answer before deciding. The same checks by hand:

```
curl -s https://sellyoursoul.dev/.well-known/oauth-protected-resource/mcp
#   {"resource":"https://sellyoursoul.dev/mcp","authorization_servers":["https://sellyoursoul.dev"],"bearer_methods_supported":["header"],"resource_name":"Sell Your Soul"}
curl -s -D - -o /dev/null -X POST https://sellyoursoul.dev/mcp -H 'content-type: application/json' -d '{}' | grep -i www-authenticate
#   Bearer realm="sell-your-soul", resource_metadata="https://sellyoursoul.dev/.well-known/oauth-protected-resource/mcp"
curl -s https://mcp.kotsulab.org/.well-known/oauth-protected-resource/mcp
#   resource https://mcp.kotsulab.org/mcp, authorization_servers ["https://mcp.kotsulab.org"], resource_name "Kotsu Lab"
curl -s https://mcp.kotsulab.org/.well-known/oauth-authorization-server | head -c 200
#   "issuer":"https://mcp.kotsulab.org", ...
curl -s -D - -o /dev/null -X POST https://mcp.kotsulab.org/mcp -H 'content-type: application/json' -d '{}' | grep -i www-authenticate
#   Bearer realm="kotsu-lab", resource_metadata="https://mcp.kotsulab.org/.well-known/oauth-protected-resource/mcp"
curl -s https://mcp.kotsulab.org/ | grep -o '<title>[^<]*'          # Kotsu Lab MCP server
curl -s https://sellyoursoul.dev/ | grep -o '<title>[^<]*'         # the Sell Your Soul home, as before
```

If any sellyoursoul.dev answer differs from the lines above, roll back.

## Real-client tests, right after deploy

Not done yet: they need the deploy. Each one: add the address, sign in on the Kotsu Lab page (choose or paste a key,
Allow), then ask one demo soul a question (5¢) and see the answer and its cost. Tick each in
`KIROWEEN-LAUNCH-CHECKLIST.md` (part 4) only when it has worked, with the date.

1. **claude.ai**: Settings, Connectors, Add custom connector. URL only: `https://mcp.kotsulab.org/mcp`. Connect,
   sign in, then in a chat: "Use kotsu to search for a soul about lighting, then ask it one question."
2. **Claude Desktop**: the same, from its Settings, Connectors.
3. **Claude Code**: `claude mcp add --transport http kotsu https://mcp.kotsulab.org/mcp`, then `/mcp` in a session
   and choose Authenticate. Also with a key in a header:
   `claude mcp add --transport http kotsu-key https://mcp.kotsulab.org/mcp --header "Authorization: Bearer <your key>"`.
4. **Cursor**: in `~/.cursor/mcp.json`, `{"mcpServers":{"kotsu":{"url":"https://mcp.kotsulab.org/mcp"}}}`, then
   connect from Settings, MCP.
5. **Kiro**: in `.kiro/settings/mcp.json`, `{"mcpServers":{"kotsu":{"url":"https://mcp.kotsulab.org/mcp"}}}`, then
   connect from the MCP panel.

What to look for: the page that opens is "Allow your agent: Kotsu Lab", not Sell Your Soul's; after Allow the agent
lists `kotsu` and `kotsu_vision`. If a client says the resource does not match, or cannot find the server, note its
exact message: that is the case this branch is meant to fix.

## Known limits

- The two Kotsu Lab files are plain static files, so `/kotsu/` and `/kotsu/authorize` also open on sellyoursoul.dev
  (no link points there). Sell Your Soul's other pages still open on mcp.kotsulab.org, as today.
- Client registrations are shared by both hosts (one KV store). A client registered on one host can start a sign-in on
  the other; the token it gets is still bound to the host that issued it.
- The key saved in a browser is per site: a key saved on sellyoursoul.dev is not offered on mcp.kotsulab.org. Paste it.
- The free-key consent question comes from `api.js` and still says "free candle", Sell Your Soul's word.
