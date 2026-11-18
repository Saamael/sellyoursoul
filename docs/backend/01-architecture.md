# Backend area A: architecture, data and money

Status: round 1 draft by designer A, for merge into design.md. Date: 2026-11-13.

## 1. Summary

One Cloudflare Worker serves the Felt Theatre pages as static assets and runs `/api/*` and `/mcp`. D1 holds everything except soul text, which lives in a private R2 bucket. Money is a double-entry ledger in D1. Database constraints (CHECK, UNIQUE, FOREIGN KEY) turn every money rule into an SQL error that rolls back the whole `batch()`, so no balance can go negative and no answer can be charged twice. Each ask places a hold before the model call, then charges it if the answer was delivered or releases it if the soul said “not covered” or “refused”. Keys are 160-bit random strings with a checksum, stored as HMAC-SHA-256 hashes, and they only ever travel in the `Authorization` header or a URL fragment.

## 2. Decisions

| # | Decision | Choice | Why | Rejected |
|---|---|---|---|---|
| D1 | Worker layout | One Worker: static assets + `/api/*` + `/mcp`, with `run_worker_first` set to those paths | One deploy, one origin (no CORS), one URL for judges. Static asset requests are free and skip the Worker [W-assets, W-price]. | Separate site, API and MCP Workers joined by service bindings: more config, no gain at this scale. |
| D2 | Durable Objects for money | None | Each D1 database is one Durable Object that runs queries one at a time [D1-limits], and `batch()` is an SQL transaction [D1-api]. A DO per key would add a second source of truth. The brief only asks for DOs “where they help”. | A DO per API key holding the balance. |
| D3 | Ledger | Double-entry: every posting has at least 2 entries that sum to 0, sealed by a `posting_seals` row with `CHECK (total = 0)` | Conservation of money becomes a database fact, which makes it easy to test. | Single-entry balance column alone; it cannot prove where money went. |
| D4 | No negative balance | `CHECK (kind = 'external' OR balance >= 0)` on `accounts`, with balance UPDATEs inside the same batch as the entries | A CHECK failure rolls back the whole batch. An UPDATE that matches 0 rows does **not**, so a `WHERE balance >= ?` guard alone is unsafe [zenn-batch]. | Conditional `UPDATE … WHERE balance >= ?` followed by an INSERT. |
| D5 | Balance upkeep | Explicit UPDATE statements generated from the same entry list, not SQL triggers | `CREATE TRIGGER … BEGIN … END` fails in D1 migrations and REST batches in several reports [D1-trigger-1, D1-trigger-2]. | Triggers that update balances and block ledger UPDATE/DELETE. Retry in spike S1 as a bonus only. |
| D6 | Charging | Hold before the model call, then charge or release. One `settlements` row per answer (PRIMARY KEY) | “Not covered” and “refused” cost nothing. A second settle of any kind hits the key and rolls back. | Charge after the answer (two asks could both pass a balance check), or charge first and refund. |
| D7 | Split | `house = floor(3p / 10)`, `seller = p − house`. The odd unit goes to the seller | Sums to the price by construction. Sellers never get less than 70%. At 5¢ it is exact: 35,000 and 15,000. | Rounding half-up on each side, which can sum to p ± 1. |
| D8 | Idempotency | `UNIQUE (api_key_id, idem_key)` on `answers`; posting ids are deterministic (`hold:<answer>`, `capture:<answer>`) | A retried ask returns the stored answer and is not charged again. A repeated posting fails on its primary key. | Time-window de-duplication on question text. |
| D9 | Key format | `ssk_` (soul key) or `sak_` (API key) + 32 Crockford base32 chars (160 random bits) + 6-char CRC-32 checksum | 160 bits cannot be guessed. The checksum rejects typos and junk before any database read, and the fixed prefix lets scrubbers find leaked keys, as GitHub does with its tokens [GH-tokens]. | UUIDs (122 bits, no prefix), passwords. |
| D10 | Key hashing | HMAC-SHA-256 with a `KEY_PEPPER` secret, `hash_version` column, looked up by unique index | Keys are high-entropy, so a slow password hash buys nothing. The pepper means a D1 dump alone cannot check guesses. Web Crypto has HMAC built in. | bcrypt or Argon2 (slow, no benefit here), plain SHA-256. |
| D11 | Where keys travel | Only in `Authorization: Bearer …` or a POST body, never in a query string or a custom header | Workers invocation logs record URLs and headers, and redact `Authorization` automatically [W-logs-blog]. A custom header like `X-Soul-Key` may not be redacted. | Keys in URLs; custom header names. |
| D12 | Claim link | `https://<site>/key#ssk_…`: the key sits in the URL fragment | Browsers never send the fragment to a server, and it is left out of `Referer`. The page reads it, clears it with `history.replaceState`, then sends it in the header. | `/claim/<id>?k=…` (logged by Cloudflare), or a one-time token table (more state, same exposure). |
| D13 | Free demo credit | `POST /api/keys/demo` with a Turnstile token. Limited by a daily quota per hashed IP in D1, a burst limit per IP, and a finite `promo` pool account | The rate-limit binding counts per location and only roughly, with periods of 10 or 60 s only [W-ratelimit]. Money limits need D1. Turnstile is free [TS-plans]. | Rate-limit binding alone; no cap on total giveaway. |
| D14 | IP privacy | Store `HMAC(IP_SALT, ip + UTC date)`, never the raw IP | Allows quotas per day without being able to follow anyone across days. | Raw IP column. |
| D15 | Soul storage | Private R2 bucket, no `r2.dev` URL, no custom domain. Only the Worker reads it. Each version at `souls/<soul_id>/v<n>.md` | The file is never downloadable. Versions let a replace go live only after its scan passes. | Soul text in D1 (2 MB row cap [D1-limits], and it would show up in `db.dump()`). |
| D16 | Delete | Mark `deleting` in D1 first (hidden at once), then Vectorize, then R2, then the D1 rows. A cron job retries anything stuck | Search reads status from D1, so a vector that lingers never surfaces. | Deleting in parallel with no retry. |
| D17 | Model cost logging | A `model_calls` row for every Anthropic call, in integer nano-USD (1e-9) | Every Haiku 5.5 rate is a whole number of nano-USD per token, so the maths is exact. | Floats; logging only the answer calls. |
| D18 | Environments | `dev` (local D1 and R2; remote bindings for Vectorize and Workers AI), `preview` and `production`, each with its own D1, R2 and Vectorize | Remote bindings are GA [W-remote]. Version preview URLs share production bindings (unverified), so preview gets its own environment. | Testing on production data. |
| D19 | Tests | Vitest 4.1+ with `@cloudflare/vitest-plugin` (renamed from `vitest-pool-workers` in Aug 2026) and fast-check | Tests run in workerd against local D1 and R2 [W-vitest, W-vitest-rename]. | Mocked bindings in Node. |

## 3. Design detail

### 3.1 Worker and routes

```jsonc
// wrangler.jsonc (shape, not final)
{
  "name": "sell-your-soul",
  "main": "src/index.ts",
  "compatibility_date": "2026-11-13",
  "assets": {
    "directory": "./public",
    "binding": "ASSETS",
    "not_found_handling": "404-page",
    "run_worker_first": ["/api/*", "/mcp", "/mcp/*"]
  },
  "observability": { "enabled": true },
  "d1_databases": [{ "binding": "DB", "database_name": "sys-dev", "migrations_dir": "migrations" }],
  "r2_buckets": [{ "binding": "SOULS", "bucket_name": "sys-souls-dev" }],
  "vectorize": [{ "binding": "VEC", "index_name": "sys-souls-dev", "remote": true }],
  "ai": { "binding": "AI", "remote": true },
  "ratelimits": [
    { "name": "RL_IP",  "namespace_id": "1001", "simple": { "limit": 30, "period": 60 } },
    { "name": "RL_KEY", "namespace_id": "1002", "simple": { "limit": 25, "period": 60 } },
    { "name": "RL_MINT","namespace_id": "1003", "simple": { "limit": 3,  "period": 60 } }
  ],
  "triggers": { "crons": ["* * * * *", "17 3 * * *"] },
  "vars": { "SITE_URL": "…", "MODEL_ID": "claude-haiku-5-5", "RATE_CARD": "haiku-5-5@2026-11" },
  "env": { "preview": { /* own D1, R2, index */ }, "production": { /* own D1, R2, index */ } }
}
```

Secrets (set with `wrangler secret put`, and kept in a git-ignored `.dev.vars` for local work): `ANTHROPIC_API_KEY`, `KEY_PEPPER`, `IP_SALT`, `TURNSTILE_SECRET_KEY`. Area B adds any x402 values. The pay-to address is public, so it is a var.

Crons: every minute, release expired holds and retry stuck deletes. Daily at 03:17 UTC, delete old quota rows and apply answer retention (Q-A3).

Every `/api` response sets `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and a strict CSP. The only third-party script origin allowed is `challenges.cloudflare.com`, for Turnstile.

**What the front end needs.** Nothing server-rendered. The pages stay static, as built, and call JSON endpoints with `fetch`. The ask endpoint streams NDJSON. So Q8 (the front-end framework) does not affect the backend: any choice that outputs files into `public/` works.

| Method and path | Auth | Purpose |
|---|---|---|
| `POST /api/souls` | none (quota per IP) | Upload. Body is `text/markdown`, at most 1 MB. Returns `202` with `soul_id`, `soul_key`, `claim_url`, `key_file {name, content}` and `scan_url`. This is the only response that ever holds the key. |
| `GET /api/souls/:id/scan` | soul key | Scan checklist rows (poll every 500 ms). |
| `GET /api/souls?q=&limit=` | none | Soul search (area C ranks). With no `q`, list all public souls. |
| `GET /api/souls/:slug` | none | Public soul card: name, trade, badge, facts, price, rating. |
| `POST /api/keys/demo` | Turnstile token | Mint a demo API key with $1 of credit. |
| `GET /api/balance` | API key | `{balance_micro, questions_left}` (`questions_left` assumes 5¢). |
| `POST /api/ask` | API key | Ask a soul. Streams NDJSON events: `hold`, `soul` (for auto-pick), `delta`, `final`. |
| `POST /api/answers/:id/rating` | API key of the payer | Rate an answer once. |
| `POST /api/soul/open` | soul key | “Your soul” page: status, answers, rating, balance. |
| `PUT /api/soul` | soul key | Replace with a new `soul.md` (rescan; the old version answers until the new one passes). |
| `DELETE /api/soul` | soul key | Delete. |
| `GET /api/stats` | none | Counts for the ledger plate. |
| `/mcp` | API key (area B) | Remote MCP server. Calls the same service functions as `/api/ask`. |

### 3.2 Keys

```
ssk_ <32 random characters> <6 checksum characters>     (written with no spaces)
│    │                      └ CRC-32 of prefix + body, base32, top 30 bits
│    └ 20 random bytes, Crockford base32
└ prefix: ssk_ (soul key) or sak_ (API key)
```

No real or sample key is written out in the repo (security.md): tests and demos generate keys at runtime.

- Regex (give this to area C’s scrubber): `\b(ssk|sak)_[0-9A-HJKMNP-TV-Z]{38}\b`. The parser upper-cases the input and strips spaces and hyphens first.
- Validation order: format, then checksum, then the HMAC lookup. A bad checksum returns `wrong_key` without reading D1.
- Public handles that are safe to log: `soul_…` and `key_…` (10 random base32 characters). Logs carry handles only.

**`.soulkey` file.** UTF-8 text. The browser builds it from the upload response, so the key is never fetched a second time.

```
# Sell Your Soul: soul key
# This file is the only proof that this soul is yours. Anyone who holds it can replace or delete the soul.
# We store only a hash of it. Lose it and we can't reset it.
soul_id: soul_7QM2X9KD4A
soul_key: ssk_…
open: https://<site>/key
created: 2026-11-26T14:02:11Z
```

The key page reads `soul_key:` from a dropped file, or a raw key from the paste field, and nothing else.

### 3.3 D1 schema (migration `0001_init.sql`)

```sql
CREATE TABLE accounts (
  id         TEXT PRIMARY KEY,          -- acct_…, or system ids: 'house','promo','escrow','ext:genesis','ext:x402'
  kind       TEXT NOT NULL CHECK (kind IN ('buyer','seller','house','promo','escrow','external')),
  balance    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  CHECK (kind = 'external' OR balance >= 0)
);

CREATE TABLE souls (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE,
  name TEXT, domain TEXT, sub_domains TEXT NOT NULL DEFAULT '[]', years INTEGER,
  tools TEXT NOT NULL DEFAULT '[]', languages TEXT NOT NULL DEFAULT '[]', bio TEXT, summary TEXT,
  status TEXT NOT NULL CHECK (status IN ('scanning','listed','rejected','deleting','deleted')),
  verification TEXT NOT NULL DEFAULT 'unverified' CHECK (verification IN ('unverified','verified')),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  public  INTEGER NOT NULL DEFAULT 0 CHECK (public IN (0,1)),          -- default set by Q6
  price_micro INTEGER NOT NULL DEFAULT 50000 CHECK (price_micro BETWEEN 20000 AND 200000),
  live_version INTEGER,
  seller_account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id),
  answers_count INTEGER NOT NULL DEFAULT 0, rating_sum INTEGER NOT NULL DEFAULT 0, rating_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX souls_listing ON souls(status, public, is_test);

CREATE TABLE soul_versions (
  soul_id TEXT NOT NULL REFERENCES souls(id), version INTEGER NOT NULL,
  r2_key TEXT NOT NULL, bytes INTEGER NOT NULL CHECK (bytes <= 1048576),
  token_count INTEGER NOT NULL CHECK (token_count <= 80000),
  sha256 TEXT NOT NULL,
  scan_status TEXT NOT NULL CHECK (scan_status IN ('running','passed','failed')),
  quality_score INTEGER, created_at INTEGER NOT NULL,
  PRIMARY KEY (soul_id, version)
);

CREATE TABLE scan_steps (               -- one row per checklist line on /drop; step names come from area C
  soul_id TEXT NOT NULL, version INTEGER NOT NULL, step TEXT NOT NULL, ord INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('waiting','running','passed','failed')),
  result_code TEXT, result_count INTEGER, detail TEXT,   -- detail is display-safe: counts and line numbers, never the finding
  started_at INTEGER, finished_at INTEGER,
  PRIMARY KEY (soul_id, version, step),
  FOREIGN KEY (soul_id, version) REFERENCES soul_versions(soul_id, version) ON DELETE CASCADE
);

CREATE TABLE soul_keys (
  soul_id TEXT PRIMARY KEY REFERENCES souls(id),
  key_hash TEXT NOT NULL UNIQUE, hash_version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL
);

CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,                                   -- key_… handle
  key_hash TEXT NOT NULL UNIQUE, hash_version INTEGER NOT NULL DEFAULT 1,
  account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id),
  kind TEXT NOT NULL CHECK (kind IN ('demo','standard')),
  created_at INTEGER NOT NULL, last_used_at INTEGER, revoked_at INTEGER
);

CREATE TABLE model_calls (
  id TEXT PRIMARY KEY, purpose TEXT NOT NULL,            -- 'answer','scan_quality','scan_injection','scan_tags',…
  ref_id TEXT, model TEXT NOT NULL, rate_card TEXT NOT NULL,
  input_tokens INTEGER NOT NULL, cache_write_5m_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_1h_tokens INTEGER NOT NULL DEFAULT 0, cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL, cost_nusd INTEGER NOT NULL CHECK (cost_nusd >= 0),
  first_token_ms INTEGER, latency_ms INTEGER, stop_reason TEXT, created_at INTEGER NOT NULL
);

CREATE TABLE answers (
  id TEXT PRIMARY KEY, soul_id TEXT NOT NULL REFERENCES souls(id), soul_version INTEGER NOT NULL,
  payer TEXT NOT NULL CHECK (payer IN ('credit','x402')),
  api_key_id TEXT REFERENCES api_keys(id), idem_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('web','mcp')),
  status TEXT NOT NULL CHECK (status IN ('pending','answered','not_covered','refused','failed')),
  price_micro INTEGER NOT NULL CHECK (price_micro > 0),
  seller_micro INTEGER, house_micro INTEGER,
  question TEXT, answer TEXT, sections TEXT,             -- text purged by retention (Q-A3)
  model_call_id TEXT REFERENCES model_calls(id),
  hold_expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, settled_at INTEGER,
  UNIQUE (api_key_id, idem_key)
);
CREATE INDEX answers_pending ON answers(status, hold_expires_at);

CREATE TABLE postings (
  id TEXT PRIMARY KEY,                                   -- 'grant:key_…','hold:ans_…','capture:ans_…','release:ans_…','x402:<payment>'
  kind TEXT NOT NULL CHECK (kind IN ('genesis','grant','hold','capture','release','x402')),
  answer_id TEXT REFERENCES answers(id), created_at INTEGER NOT NULL
);
CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  posting_id TEXT NOT NULL REFERENCES postings(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  amount INTEGER NOT NULL CHECK (amount <> 0), created_at INTEGER NOT NULL
);
CREATE INDEX ledger_by_account ON ledger_entries(account_id);
CREATE INDEX ledger_by_posting ON ledger_entries(posting_id);
CREATE TABLE posting_seals (
  posting_id TEXT PRIMARY KEY REFERENCES postings(id),
  entry_count INTEGER NOT NULL CHECK (entry_count >= 2),
  total INTEGER NOT NULL CHECK (total = 0)
);
CREATE TABLE settlements (
  answer_id TEXT PRIMARY KEY REFERENCES answers(id),
  outcome TEXT NOT NULL CHECK (outcome IN ('charged','free')),
  posting_id TEXT NOT NULL UNIQUE REFERENCES postings(id), created_at INTEGER NOT NULL
);

CREATE TABLE ratings (
  answer_id TEXT PRIMARY KEY REFERENCES answers(id),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),  -- scale to confirm with area B
  note TEXT CHECK (length(note) <= 500), created_at INTEGER NOT NULL
);

CREATE TABLE quotas (
  bucket TEXT NOT NULL, day TEXT NOT NULL,               -- e.g. 'mint:<ip-hmac>', '2026-11-26'
  count INTEGER NOT NULL, max INTEGER NOT NULL, CHECK (count <= max),
  PRIMARY KEY (bucket, day)
);

CREATE TABLE stats (id INTEGER PRIMARY KEY CHECK (id = 1),
  answers_given INTEGER NOT NULL DEFAULT 0, paid_to_souls_micro INTEGER NOT NULL DEFAULT 0);

INSERT INTO stats (id) VALUES (1);
INSERT INTO accounts (id, kind, balance, created_at) VALUES
  ('ext:genesis','external',0,0), ('ext:x402','external',0,0),
  ('house','house',0,0), ('escrow','escrow',0,0), ('promo','promo',0,0);
```

Migration `0002_fund_promo.sql` funds the promo pool with one sealed posting, `ext:genesis → promo`, for the budget set in Q-A1. Demo souls are seeded by a script (`wrangler d1 execute` plus R2 puts), not a migration, so that preview and production can differ. Migrations run with `wrangler d1 migrations apply`, and the tests apply the same files.

### 3.4 Money

**The one write primitive.** `post(id, kind, entries[], extra[])` builds a single `batch()`:

1. `INSERT INTO postings` (the primary key makes each posting happen once);
2. for each entry: `INSERT INTO ledger_entries`, then `UPDATE accounts SET balance = balance + ? WHERE id = ?`;
3. `INSERT INTO posting_seals SELECT ?1, COUNT(*), COALESCE(SUM(amount),0) FROM ledger_entries WHERE posting_id = ?1`;
4. any `extra` statements (answer status, settlement, stats).

What makes the batch fail and roll back as a whole:

| Failure | Constraint | Error code |
|---|---|---|
| Not enough balance | `accounts` CHECK | `no_credit` (buyer), `promo_empty` (promo) |
| Account does not exist | `ledger_entries` foreign key (D1 enforces these by default [D1-fk]) | `server_error` |
| Entries do not sum to 0, or fewer than 2 | `posting_seals` CHECK | `server_error` (a bug) |
| Same posting twice | `postings` primary key | replay: read and return |
| Second settlement | `settlements` primary key | lost race: no-op |
| Same ask retried | `answers` UNIQUE | replay: return the stored answer |
| Daily quota full | `quotas` CHECK | `quota_full` |

No code ever issues UPDATE or DELETE on `ledger_entries`, `postings` or `posting_seals`. A unit test greps the source for such statements, and spike S1 tries triggers to enforce it in the database too.

**The split.** For price `p` in micro-units, `house = floor(3p/10)` and `seller = p − house`. Proof:
- Sum: `house + seller = house + (p − house) = p`.
- Non-negative: `0 ≤ floor(3p/10) ≤ 3p/10 ≤ p`, so `0 ≤ house ≤ p` and `seller ≥ 0`.
- Fair: `seller − 0.7p = 0.3p − floor(0.3p)`, which lies in `[0, 1)`. The seller gets 70% plus less than 1 micro-unit.
- At every whole-cent price from 2¢ to 20¢ (multiples of 10,000), `3p/10` is an integer, so there is no remainder.

**One ask, credit rail.**

```mermaid
sequenceDiagram
  participant C as Web chat or MCP
  participant W as Worker
  participant D as D1
  participant A as Anthropic
  C->>W: ask(soul, question, idem_key) + Bearer sak_…
  W->>W: rate limits (key, IP, soul)
  W->>D: batch HOLD: answers(pending) + posting hold:ans (buyer −p, escrow +p) + seal
  alt CHECK fails
    W-->>C: no_credit (nothing taken)
  else UNIQUE(api_key_id, idem_key)
    W-->>C: stored answer (no new charge)
  end
  W-->>C: event hold
  W->>A: stream answer (area C)
  A-->>W: deltas, then outcome + usage
  W-->>C: deltas
  alt outcome = answered
    W->>D: batch CAPTURE: settlement(charged) + posting capture:ans (escrow −p, seller +s, house +h) + seal + answer row + stats
  else not_covered, refused, failed
    W->>D: batch RELEASE: settlement(free) + posting release:ans (escrow −p, buyer +p) + seal + answer row
  end
  W-->>C: final {answer_id, status, sections, receipt, balance}
```

- **“Delivered”** means the model finished, the outcome is `answered`, and the answer is stored where its payer can fetch it again. If the browser drops off mid-stream, the Worker finishes inside `ctx.waitUntil` and captures. A retry with the same `idem_key` returns the stored answer free of charge.
- **Holds expire** after 5 minutes. The minute cron releases any `pending` answer past `hold_expires_at`. If a slow capture loses the race, the settlement key makes it a no-op and the answer is free.
- **Two asks at once** with credit for one: D1 runs the two hold batches one after the other. The second one breaks the CHECK and rolls back. Since every batch is atomic and they run in some serial order, and each committed batch leaves every balance at 0 or above, no reachable state has a negative balance.
- **Demo grant:** a single batch that bumps the quota row (CHECK), creates the buyer account and the key row, and posts `grant:key_…` (promo −1,000,000, buyer +1,000,000). If the pool is empty or the quota is full, no key is created at all.
- **x402 rail:** posting `x402:<payment id>` (ext:x402 −p, seller +s, house +h). Only `external` accounts may go negative; their balance is minus the money that came in from outside. Area B owns when the payment settles (see section 6).

### 3.5 Free demo credit and abuse limits

| Endpoint | Limits | Cap on cost |
|---|---|---|
| `POST /api/keys/demo` | Turnstile (siteverify) [TS-verify]; `RL_MINT` 3 per minute per IP; D1 quota of 3 keys per IP-hash per day | `promo` pool balance (Q-A1) |
| `POST /api/ask` | `RL_KEY` 25 per minute per key; `RL_IP` 30 per minute; 60 per minute per soul | the key’s credit |
| `POST /api/souls` | `RL_IP`; D1 quota of 10 uploads per IP-hash per day; 1 MB body cap (Content-Length checked, then a counted stream); 80,000-token cap | scan cost of about $0.004 each (§3.8) |
| Soul key checks | `RL_IP` and the checksum filter | none needed |

Uploads cannot require Turnstile, because the seller’s agent posts them without a browser. The demo key is kept in `localStorage` (“the free credit lives in this browser”). One key per browser: the page reuses a stored key before minting a new one.

### 3.6 R2 and delete

- Write: `souls/<soul_id>/v<n>.md`, with only the scrubbed text and `sha256` in custom metadata. Reads happen only in the answer engine. No route ever streams an R2 object to a client.
- Replace: write `v<n+1>` and scan it. On a pass, set `live_version` and delete `v<n>`. On a fail, delete `v<n+1>`, and the old version keeps answering.
- Delete, in order:
  1. `status='deleting'` (search and ask refuse it from this moment);
  2. `VEC.deleteByIds([soul_id])`;
  3. delete every R2 object under the prefix;
  4. a D1 batch: delete `soul_keys` and `soul_versions` (scan rows cascade), clear the content columns on `souls`, null `question`, `answer` and `sections` on its answers, and set `status='deleted'`.

  The `souls` row stays as a tombstone because answers and the seller account point to it. Ledger rows stay because they are append-only. The minute cron resumes any soul stuck in `deleting`. Anthropic’s prompt cache expires by itself within its 5-minute or 1-hour lifetime.

### 3.7 Errors (what a person or agent reads)

Shape: `{"error": {"code": "no_credit", "message": "…", "charged": false}}`, with HTTP status 400, 401, 402, 404, 409, 413, 429 or 5xx. Messages follow voice.md: what happened, what was kept safe, what to do next. They never contain a key or a finding.

| Code | Message |
|---|---|
| `no_credit` | “Your free credit is used up. Nothing was charged for this question. Top-ups are coming soon.” |
| `rate_limited` | “That’s a lot of questions in one minute. Nothing was charged. Wait a minute and ask again.” |
| `answer_failed` | “The soul couldn’t answer just now. Nothing was charged. Ask again in a moment.” |
| `wrong_key` | “That key doesn’t open any soul. Nothing was changed. Check that you used the .soulkey file from your upload.” |
| `too_large` | “This soul is 96,400 tokens. The limit is 80,000. Nothing was saved. Trim it and drop it again.” |
| `secrets_found` | “We found 2 things that look like API keys (lines 212 and 488). Nothing was saved. Remove them and drop the file again.” |
| `quota_full` | “This network has had its free keys for today. Nothing was charged. Use the key already in this browser, or come back tomorrow.” |
| `promo_empty` | “All of today’s free credit has been given out. Nothing was charged. Come back tomorrow.” |
| `turnstile_failed` | “We couldn’t check this browser. Nothing was created. Reload the page and try again.” |

### 3.8 Costs

Haiku 5.5 rates for prompts under 100K tokens [A-price]: input $0.10, output $0.50, 5-minute cache write $0.125, 1-hour cache write $0.20, cache read $0.01, all per million tokens. In nano-USD per token that is 100, 500, 125, 200 and 10.

Per answer (frame of about 2K tokens plus a 25K soul, both cached; 1K tokens of question and context; 1.5K output tokens including thinking):

| Case | Arithmetic | Cost |
|---|---|---|
| Cache hit | 27,000×10 + 1,000×100 + 1,500×500 nUSD | **$0.0011** |
| Cache miss (5-minute write) | 27,000×125 + 100,000 + 750,000 nUSD | **$0.0042** |
| 80K soul, miss | 82,000×125 + 850,000 nUSD | $0.011 (over the half-cent target, so area C should judge whether a 1-hour cache pays off for big souls) |

At 5¢ the house keeps 1.5¢, so even a miss leaves about 1.1¢ of margin. On free credit the house pays the model cost without income: about 2¢ to 8¢ per $1 key.

Per month for the hackathon (assumptions: 5,000 answers, 300 uploads, 100 souls):

| Item | Use | Cost |
|---|---|---|
| Workers Paid | base plan [W-price] | $5.00 |
| Workers requests and CPU | far below 10M requests and 30M CPU-ms | $0 |
| D1 | about 20 rows written per ask, so 100K rows, far below 50M [D1-price] | $0 |
| R2 | under 1 GB, a few thousand operations [R2-price] | $0 |
| Vectorize | 100 × 768 stored; about 10K queries | $0 (included) [V-price] |
| Workers AI embeddings | bge-base-en-v1.5 at $0.067 per million tokens [AI-bge] | under $0.10 |
| Anthropic answers | 5,000 × $0.0011 to $0.0042 | $6 to $21 |
| Anthropic scans | 300 × about $0.004 (area C to confirm) | about $1.20 |
| **Total** | | **about $12 to $27** |

Worst case is bounded by the promo pool. With a $500 pool, at most 10,000 free answers, which costs about $11 to $42 at Anthropic. As a backstop, the founder sets a monthly spend limit in the Claude Console [A-limits].

### 3.9 Logging

- One `log(event, fields)` helper writes structured JSON to Workers Logs. It runs every string through the key regex and area C’s secret catalogue, and replaces matches with `[redacted]`.
- It never logs: question text, context, answer text, soul text, keys, raw IPs or request bodies. Ids are logged as handles (`soul_…`, `key_…`, `ans_…`).
- Every Anthropic call writes a `model_calls` row and a log line, `{purpose, model, tokens by class, cost_nusd, first_token_ms, latency_ms, stop_reason}`. The cost comes from the response `usage` fields: `input_tokens`, `cache_creation_input_tokens` (split into 5-minute and 1-hour) and `cache_read_input_tokens` [A-cache]. A test checks `cost_nusd` against the rate card.
- Invocation logs redact `Authorization` and `Cookie` automatically [W-logs-blog]. Keys only ever travel there (D11).

### 3.10 Tests

- **Pure functions** (split, key codec, parser, cost arithmetic, error copy): fast-check, 10,000 runs each.
- **Ledger and endpoints:** `@cloudflare/vitest-plugin` in workerd, with local D1 and R2 and the migrations applied before each file (`readD1Migrations` / `applyD1Migrations`, names to confirm in S1). The ledger uses fast-check model-based testing (`fc.commands`), comparing a small in-memory model with real D1.
- **The model:** a stub Anthropic client driven by `MODEL_STUB=1` returns scripted outcomes and usage. No real calls in CI.
- **Hooks (R-K2):** any change under `src/ledger/`, `src/keys/` or `src/upload/` runs the property suite.

## 4. What the UI needs

| Screen and state (PAGES-BRIEF) | Backend |
|---|---|
| summon `search` | `GET /api/souls?q=` returns the top 3, each with a `reason` line (area C) and a badge |
| summon `chosen` | `GET /api/souls/:slug` + `GET /api/balance`; if there is no stored key, `POST /api/keys/demo` on the first ask |
| summon `summoning` | `POST /api/ask`: the `hold` event comes before the model starts, then `delta` events. The animation can begin on `hold` |
| summon `answer` | `final`: `answer_id`, `sections[]`, receipt `{price_micro: 50000, seller_micro: 35000, house_micro: 15000, soul_name}`, `balance_micro`, `questions_left` |
| summon `not-covered`, `refused` | `final.status` is `not_covered` or `refused`, with `charged: false` and a receipt of 0, so the page shows “No charge”. Area C supplies `suggest_soul` for not-covered |
| summon `no-credit` | HTTP 402 `no_credit` before any model call |
| summon `error` | 429 `rate_limited` or 5xx `answer_failed`, always with `charged: false`. This is true because the hold was never placed or has been released |
| “Was it worth 5¢?” | `POST /api/answers/:id/rating` (yes = 5, no = 1, until area B fixes the scale) |
| key `checking` | `POST /api/soul/open` with `Authorization: Bearer ssk_…` |
| key `wrong-key` | 401 `wrong_key` |
| key `open` | `{badge, answers_count, rating, balance_micro, payouts: "not_live"}`. The key is never in the response |
| key `delete`, `deleted` | `DELETE /api/soul` returns 200 once step 1 is done; the rest finishes in the background |
| drop: scan checklist | `GET /api/souls/:id/scan`: ordered steps with `waiting`, `running`, `passed` or `failed`, plus a safe `detail` |
| drop: key appears | taken from the upload response; the browser builds the `.soulkey` file |
| ledger plate | `GET /api/stats`: `souls_bound`, `answers_given`, `paid_to_souls_micro`, `last_answer {soul_name, at}`, cached for 5 s |

## 5. Correctness properties (for fast-check)

- **P1 Split.** For every integer `p` in `[0, 10^9]`: `seller(p) + house(p) = p`, both are at least 0, and `0 ≤ seller(p) − 0.7p < 1`.
- **P2 Never negative.** For any command sequence (mint, ask→answered, ask→not_covered, ask→refused, ask→failed, replay, sweep, x402 pay, concurrent asks run with `Promise.all`), after every step every non-external account has a balance of 0 or more.
- **P3 Conservation.** After every step, the sum of all `accounts.balance` is 0, and for each account `balance = SUM(ledger_entries.amount)`.
- **P4 Sealed postings.** Every `postings` row has a seal. Its entries sum to 0 and there are at least 2 of them.
- **P5 Pay only for delivered answers.** Each answer has at most 1 settlement. `outcome='charged'` exactly when `status='answered'`. For any answer whose status is not `answered`, the buyer’s net change across its postings is 0.
- **P6 Idempotency.** N calls with the same `(api_key, idem_key)`, in sequence or at once, give exactly 1 hold, at most 1 settlement and one `answer_id`.
- **P7 No double spend.** With balance `b` and N concurrent asks at price `p`, exactly `min(N, floor(b/p))` holds succeed.
- **P8 Key codec.** `parse(format(bytes)) = bytes`. Every generated key matches the shared scrubber regex. Every single-character change to a key fails the checksum.
- **P9 A key is never echoed.** For any generated soul key or API key, every response except the one that created it (body and headers, every endpoint, every error), and every captured `console` line, contains no substring of the key’s random part that is 8 characters or longer.
- **P10 Delete is complete.** After delete and one cron pass: no R2 object under the prefix, no `soul_keys` or `soul_versions` row, `getByIds` returns nothing, and search excludes the soul as soon as step 1 commits.
- **P11 Quotas hold.** N concurrent mints from one IP-hash create at most `max` keys per day, and promo spending never exceeds the pool.
- **P12 Cost arithmetic.** `cost_nusd` equals the sum of tokens × rate for each token class, and switches to 5× rates when the prompt is over 100,000 tokens.

## 6. What I need from the other two areas

**From B (agents and payments)**
1. The MCP build. The current docs say `McpAgent` is deprecated and point to the stateless `createMcpHandler` [AG-mcp, AG-mcpagent]. If `withX402` or `paidTool` still need `McpAgent` or a Durable Object, give me the class names for `durable_objects` and `migrations` in wrangler.
2. How the API key reaches `/mcp`. It must be the `Authorization` header (or an OAuth token that maps to an `api_keys.id`), never a query string. If an OAuth page mints keys, it goes through `POST /api/keys/demo` and its limits.
3. The source of `idem_key` for MCP calls (my default: the JSON-RPC request id plus the MCP session id).
4. x402 timing: does the payment settle before the tool runs, or can it be skipped for `not_covered` and `refused`? If it settles first, “No charge” cannot hold on that rail; tell me and I will flag it to the founder. I also need a stable payment id for `x402:<id>`, and confirmation that USDC uses 6 decimals, so 1 atomic unit is 1 micro-unit.
5. The `rate_answer` scale, and the agent-facing error codes, so they map 1:1 to section 3.7.

**From C (answer engine and trust)**
1. A final outcome enum, `answered | not_covered | refused`, delivered after the last delta, plus `sections[]` and the `suggest_soul` id.
2. Which cache lifetime (5 minutes or 1 hour) and the exact `usage` fields, for `model_calls`.
3. The scan step ids, in order, with result codes, for `scan_steps`; whether the scan is sync, Queue or Workflow (I add the binding); and the Haiku judge cost per upload.
4. The scrubber must include `\b(ssk|sak)_[0-9A-HJKMNP-TV-Z]{38}\b`. Agent transcripts will hold our own keys, because the agent saves the key file and the claim link.
5. The token counter, so that 80,000 tokens always fits inside my 1 MB byte cap, and the embedding model and dimensions for the Vectorize index. Vectorize metadata needs `status`, `public`, `is_demo` and `is_test`, but D1 stays the filter of record.

## 7. Risks and spikes

**Risks to the brief**
- **x402 and “No charge”.** If `paidTool` takes payment before the answer exists, the UI’s promise that “not covered” and “refused” cost nothing breaks on that rail. The alternative is to charge on x402 and refund to a credit balance, which needs an API key.
- **Demo stats.** CONTENT.md shows 1,906 answers and $66.71 paid. If those are seeded as real numbers, the ledger plate is not honest (voice.md, Honesty). Proposal: the plate shows real counts from `stats`, or labels the seed as demo.
- **Claim link.** The fragment keeps the key away from our servers, but it still lands in the seller’s agent transcript. That is fine because the key file is saved there anyway, but it is why the scrubber must catch `ssk_`.
- **The rate-limit binding is approximate and per location** [W-ratelimit]. It is only a burst guard. Credit, quotas and the promo pool are the real limits.

**Spikes, in order**

| # | Prove | Time |
|---|---|---|
| S1 | In local and remote D1: a CHECK failure mid-batch rolls back everything; the seal trick; the foreign key on a missing account; the error message strings for mapping; triggers in a migration (bonus) | 2 h |
| S2 | One Worker with assets, `/api` and B’s `/mcp` (plus x402) deploys and routes correctly on workers.dev | 2 h (shared with B) |
| S3 | Streaming hold, capture and release with a client disconnect and `waitUntil`; the sweeper race | 2 h |
| S4 | A real Haiku 5.5 call with a 25K cached soul: `usage` fields mapped to `cost_nusd` | 1 h |
| S5 | Turnstile, demo mint, quota and promo pool, end to end from summon.html | 1.5 h |
| S6 | Delete across R2, Vectorize and D1, with a failure injected at each step | 1 h |

## 8. Questions for the founder

Q2 sharpened: Workers Paid ($5 a month) is required, not just recommended, because Vectorize is only available on the paid plan [V-price].

- **Q-A1. Free-credit budget:** a total pool of (a) $200, (b) $500, (c) $2,000 of credit, plus 3 keys per network per day. **Default: (b) $500, which is 500 keys and at most about $42 of Anthropic spend.** If there is no answer, I assume (b).
- **Q-A2. Do answers paid with free demo credit count toward a soul’s earned balance?** (a) Yes, the same as paid ones; (b) yes, but labelled “from free credit”; (c) no. **Default: (b).** The data supports any of these. If there is no answer, I assume (b).
- **Q-A3. How long do we keep the question and answer text?** (a) 30 days, then delete, keeping receipts and costs; (b) never store the question, only the answer; (c) keep everything. **Default: (a).** If there is no answer, I assume (a).
- **Q-A4. Deleting a soul with an earned balance:** (a) the balance is forfeited, and the delete dialog says so; (b) the delete is blocked until payouts exist. **Default: (a), because payouts are not live and there is no identity left after delete.** If there is no answer, I assume (a).

## 9. Sources

- [D1-api] D1 Database API, `batch()` is an SQL transaction that rolls back on failure: https://developers.cloudflare.com/d1/worker-api/d1-database
- [D1-limits] D1 limits (single-threaded per database, 2 MB rows, 100 bound parameters): https://developers.cloudflare.com/d1/platform/limits/
- [D1-price] D1 pricing: https://developers.cloudflare.com/d1/platform/pricing/
- [D1-fk] D1 enforces foreign keys by default: https://developers.cloudflare.com/d1/sql-api/foreign-keys/
- [zenn-batch] Experiment, Sept 2026: a 0-row UPDATE does not fail a batch; a CHECK violation rolls it back: https://zenn.dev/hirodeath/articles/d1-batch-atomicity-boundary (third party; S1 re-checks it)
- [D1-trigger-1] https://community.cloudflare.com/t/create-trigger-does-not-work-in-migrations/728030 ; [D1-trigger-2] https://community.cloudflare.com/t/d1-migration-fails-with-incomplete-input-sqlite-error-7500-triggers-and-migrati/972385
- [W-assets] Static assets configuration, `run_worker_first`: https://developers.cloudflare.com/workers/static-assets/binding/
- [W-price] Workers pricing (Paid $5; static asset requests free; Vectorize, R2 and Queues tables): https://developers.cloudflare.com/workers/platform/pricing/
- [W-ratelimit] Rate Limiting binding (periods of 10 or 60 s, per location, approximate): https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- [W-remote] Remote bindings GA: https://developers.cloudflare.com/changelog/2025-09-16-remote-bindings-ga
- [W-logs-blog] Workers dashboard logs redact `Authorization` and `Cookie`: https://blog.cloudflare.com/introducing-workers-dashboard-logs/
- [W-vitest] Vitest integration: https://developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test/ ; [W-vitest-rename] https://developers.cloudflare.com/changelog/post/2026-08-19-vitest-plugin/
- [R2-price] https://developers.cloudflare.com/r2/pricing/
- [V-price] Vectorize pricing (Workers Paid only): https://developers.cloudflare.com/vectorize/platform/pricing/
- [AI-bge] bge-base-en-v1.5: https://developers.cloudflare.com/workers-ai/models/bge-base-en-v1.5
- [TS-plans] Turnstile plans: https://developers.cloudflare.com/turnstile/plans ; [TS-verify] server-side validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- [AG-mcp] Build a remote MCP server (`createMcpHandler`, stateless): https://developers.cloudflare.com/agents/guides/remote-mcp-server ; [AG-mcpagent] McpAgent deprecated: https://developers.cloudflare.com/agents/model-context-protocol/apis/agent-api/
- [A-price] Claude pricing, Haiku 5.5 rates including the cache rates: https://platform.claude.com/docs/en/about-claude/pricing
- [A-cache] Prompt caching `usage` fields: https://platform.claude.com/docs/en/build-with-claude/prompt-caching (field names unverified by me; area C confirms)
- [A-limits] Spend limits: https://platform.claude.com/docs/en/api/rate-limits
- [GH-tokens] GitHub token format with prefix and checksum: https://github.blog/2021-04-05-behind-githubs-new-authentication-token-formats/
- Unverified: that Workers version preview URLs share production bindings (D18); the exact test helper names (S1).
