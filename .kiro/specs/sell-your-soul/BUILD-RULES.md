# Build rules for every builder

The founder approved the spec on 13 Nov. Several builders work in this repo at the same time, each on their own tasks from `tasks.md`.

1. Read your tasks in `.kiro/specs/sell-your-soul/tasks.md`, the design sections they name in `design.md`, and the requirements they cite in `requirements.md`. Also read `.kiro/steering/*.md`; `security.md` is binding.
2. **Edit only the files your tasks list under `Owns:`.** If you need a change in a file someone else owns, write it down in your report as a request. Read other files freely; they may change under you.
3. Reuse what exists: `src/anthropic/` (parser, search, picker, intake, ask, cost, client) and `src/index.ts`. Do not rewrite another builder's module.
4. TypeScript with erasable syntax only, imports ending in `.ts`, so `node --test "src/**/*.test.ts"` runs it. Use `fetch` and Web Crypto; add no dependency unless your task says so (only task 1.1 edits `package.json`).
5. No key-shaped strings in any file. Generate test keys at runtime. Never print or log a key, a header or `.dev.vars`; read `.dev.vars` in code only.
6. Integer micro-USD for money and nano-USD for model costs. D1 queries use `prepare().bind()`. Local servers bind to `127.0.0.1`.
7. Tick your boxes in `tasks.md` only for your own tasks (`- [x]`). That one-line edit is allowed in `tasks.md`.
8. Before you report, run `node --test "src/**/*.test.ts"` (and the workerd tests once task 1.1 adds them). If someone else's test fails, rerun once, then report it; do not fix it.
9. Real Anthropic calls are allowed only if your task needs them, with a spend cap of US$1.00 per task.
10. Never touch the Cloudflare account: no deploy, no `secret put`, no `d1 create` against remote. Local only (`--local`). The lead deploys.
11. Do not commit. Report: tasks done, files changed, tests run with counts, properties covered, and requests for other owners.
