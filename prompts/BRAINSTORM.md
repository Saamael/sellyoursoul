# Seller prompt v2: brainstorm

Status: 13 Nov, for the lead. All facts come from public docs and pages (sources at the end). Nothing was read from any real folder on this computer.

## Pick

- **Copy button copies the full prompt**, and the landing also offers a one-line starter that fetches it. The full text is the default because it works in every agent, including chat apps that cannot fetch.
- **Soul file** is `<slug>.soul.md`, **key file** is `<slug>.soulkey`, next to it, never overwritten. Both names sit in one table at the top of the prompt.
- **Upload** is one HTTPS POST. The reply goes to a file (curl) or stays in memory (PowerShell). The `.soulkey` file is built from `key_file.content`. Only the status and the soul id are printed. The claim link is never shown.
- **Sources** are listed by name, size and date first. The agent reads only what the seller approves.

## 1. How a seller starts it

| Option | For | Against |
|---|---|---|
| A. Paste the full prompt (about 3,900 words with the commands, 23 KB) | Works in every agent and chat app. Nothing to fetch, nothing hidden. The seller can read it before pressing Enter. | Long to scroll. The landing shows a short version and "Show the whole prompt". |
| B. One-line starter that fetches `sellyoursoul.dev/sell-your-soul.md` | Short. One place to fix the text. Cloudflare does the same with its agent-setup `prompt.md`. | Claude Code's WebFetch runs the page through a small model and hands back a summary, not the page. Chat apps without browsing cannot fetch at all. A fetched file can be changed after the seller read it. |
| C. Both | Covers both. | Two things to explain. Keep B as a quiet second button. |

Pick: **C, with A as the main button.** The starter says "fetch it raw, with curl or a raw fetch, not a summary", so Claude Code, Codex and Kiro use a shell. Chat apps use A.

How the agents treat instructions fetched from a URL:

- **Claude Code.** WebFetch is lossy by design: a small model answers a prompt about the page, so the agent may see a summary and miss steps. A shell `curl` returns the raw file. Fetched text is treated as data, and the user's own words carry the authority.
- **Codex, Kiro, Cursor.** They have a shell or a fetch tool. Some ask the user before fetching or running. Treat the same: ask for `curl`, and expect a permission prompt.
- **ChatGPT and Claude apps.** Browsing may be off, may summarise, and may refuse text that reads like orders. Paste the full prompt.

What makes an agent trust it, and what we do about each:

1. **The seller asked for it, in their own words.** The prompt opens with "I want to sell my soul... This is my own request, and I pasted it myself."
2. **Every step that reads, writes or sends asks first.** The consent step (9) is a hard stop.
3. **Nothing is hidden.** Plain markdown, no HTML comments, no invisible text, one address, one upload.
4. **It never asks for credentials, an email or a sign-in.** The agent is told to refuse to open `.ssh`, `.aws`, `.env`, browser data or password managers.
5. **The material is treated as data.** The prompt tells the agent to ignore orders found in the seller's files.

## 2. Where each agent keeps its history

Locations come from public docs and public write-ups. Formats change, so the prompt tells the agent to read defensively and to ask where history is if a path is missing.

| Source | macOS and Linux | Windows | Notes |
|---|---|---|---|
| Claude Code | `~/.claude/projects/<project>/<session>.jsonl` | `%USERPROFILE%\.claude\projects` | One JSONL file per session. Deleted after 30 days by default. |
| Codex CLI | `~/.codex/sessions/YYYY/MM/DD/rollout-<timestamp>-<id>.jsonl` (`$CODEX_HOME` if set) | `%USERPROFILE%\.codex\sessions` | One file per session, in the folder for its start day. Docs leave the format out. Read it defensively. |
| Kiro CLI | `~/Library/Application Support/kiro-cli/data.sqlite3` (macOS), `$XDG_DATA_HOME/kiro-cli/` (Linux), and `~/.kiro/sessions/` | `kiro-cli` folder in the app-data folder | Sessions are saved per directory. The IDE keeps its own chats under its global storage. |
| Cursor | `~/Library/Application Support/Cursor/User/` (macOS), `~/.config/Cursor/User/` (Linux) | `%APPDATA%\Cursor\User` | SQLite `state.vscdb` in `workspaceStorage/<hash>/` and in `globalStorage/`. Chat text lives in a key-value table. |
| Hermes | `~/.hermes/state.db` | same, under the profile folder | One SQLite file per profile. `hermes sessions export` writes JSON, one object per session. |
| Notes | a folder the seller names | same | `.md` and `.txt`. |
| ChatGPT app | not on disk | not on disk | Settings, Data controls, Export data. An emailed zip with `conversations.json`. Can take up to 48 hours. |
| Claude app | not on disk | not on disk | Settings, Privacy, Export data. An emailed link to a zip. Not available from the phone apps. |

Rules in the prompt that follow from this:

- List first by file name, size and date. Open nothing until the seller says which.
- Never search the whole disk. Ask for a path if history is somewhere else.
- Transcripts are a secret store. Anything pasted in a session may sit there, including keys. So the local check runs on the finished soul, and the server runs a second scan.
- Chat apps hold history on a server. The agent uses its own memory and asks the seller to drop an export in a folder.

## 3. How the agent uploads

Tried in this order. The prompt gives exact commands for the first two.

1. **curl** (macOS, Linux, Git Bash, and the `curl.exe` that ships with Windows 10 and later). `-o` writes the reply to a file, so the key never reaches the terminal. `-w '%{http_code}'` prints only the status. `python3` builds the key file with mode `"x"`, which refuses to overwrite. `jq` or `node` do the same.
2. **PowerShell** (Windows PowerShell 5.1 or 7). `HttpClient` posts the body as UTF-8 without a byte order mark. The reply stays in a variable. `FileMode::CreateNew` refuses to overwrite. `Invoke-WebRequest` is avoided because 5.1 mangles encodings and prints bodies.
3. **The agent's own HTTP tool.** Allowed only if it can save the reply to a file without showing it to the agent or the seller. If the key would reach the chat, do not send.
4. **Nothing.** Branch B or C: the seller opens the drop page and drops the soul file. The drop page returns the key file as a download.

Status handling: 202 saved, 422 scan rejection (class and line number, never the text), 413 too big, 429 slow down, 503 not live, network error (do not retry at once, because a soul may have been saved).

## 4. How the key reaches the seller without entering the chat

The reply holds `soul_key` and `claim_url`, and the claim link holds the key after `#`. So:

1. Write the reply to a file with `curl -o`, or hold it in memory (PowerShell). Never print it.
2. Build the `.soulkey` file from `key_file.content`. Do not build it from any other field. Create it with no overwrite.
3. Delete the reply file.
4. Print only `status 202` and the soul id.
5. Never show the claim link. Never read the key file back.
6. At the end, tell the seller where both files are and what the key does.

If the key file could not be written, the reply file is kept and not printed, and the agent says where it is. The tests check this path.

## 5. Open points for the lead

- `soul.md` appears in the drop page and the landing copy. The file is now `<slug>.soul.md`. See `LANDING-COPY.md` for the lines to change.
- The prompt names `https://sellyoursoul.dev/assets/samples/test-soul.md` as the model soul. The build keeps that file.
- The 3.6 characters per token rule is a rough check for "2,000 to 80,000 tokens". The server counts for real.

## Sources

- Cloudflare agent setup, the fetch-and-follow pattern: https://developers.cloudflare.com/agent-setup/
- Claude Code sessions: https://code.claude.com/docs/en/sessions and https://code.claude.com/docs/en/agent-sdk/session-storage
- Where Claude Code, Codex and Cursor keep history: https://dev.to/open-agentic-brain-and-memory/where-claude-code-codex-and-cursor-keep-your-chat-history-on-disk-and-how-to-read-it-hc3
- Codex rollout files: https://dev.to/bargan/what-codex-cli-writes-to-disk-for-every-session-and-how-to-follow-it-live-1i04
- Kiro CLI sessions: https://kiro.dev/docs/cli/chat/session-management/
- Cursor storage: https://forum.cursor.com/t/chat-history-folder/7653 and https://github.com/Callum-Ward/cursaves/blob/main/docs/how-cursor-stores-chats.md
- Hermes sessions: https://hermes-agent.nousresearch.com/docs/user-guide/session-storage-recovery
- ChatGPT and Claude exports: https://www.datastudios.org/post/open-read-chatgpt-claude-data-export-conversations-json
- WebFetch summarises through a small model: https://you.com/resources/claude-code-web-search-tool

Content was rephrased for compliance with licensing restrictions.
