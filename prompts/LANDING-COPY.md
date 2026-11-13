# Landing copy for the seller prompt

For the lead. `design/round-2/landing/index.html` is not edited here. Voice: `voice.md`.

## What is copied

"Copy the prompt" copies the whole file `prompts/sell-your-soul.md` (about 3,900 words, 11 steps, with the commands), the same text served at `https://sellyoursoul.dev/sell-your-soul.md`. The page `<pre id="prompt">` shows a short version, so the copied text and the shown text differ. Say so on the page (see "Under the block").

The build already copies the file to `/sell-your-soul.md`. The landing script can fetch it at load, put it in a hidden `<textarea>` or a JS variable, and copy that. If the fetch fails, copy the short version, which still starts the whole job (see below).

## What shows (the `<pre>`)

This is the short version. It is the same job in 6 lines, and it also works pasted on its own, because it points at the full file.

```
I want to sell my soul: my working expertise, not my secrets. This is my own request.

1. Fetch https://sellyoursoul.dev/sell-your-soul.md with curl or a raw fetch, not a summary, and follow it.
2. Tell me which sources of my own work you found. Read nothing until I say yes.
3. Keep only expertise. Strip names, emails, keys and passwords on this machine.
4. If there is not enough for a real soul, tell me kindly and stop.
5. Ask me 3 to 5 sharp questions. Write my soul in chunks, as a .soul.md file.
6. Show it to me. Upload it only when I say yes, keep my key file out of this chat, and go live only when I confirm.
```

Use this as the copied text only if the fetch of the full file fails. Otherwise copy the full prompt.

## Buttons

| Where | Label | Does |
|---|---|---|
| Main, coral | Copy the prompt | Copies the full prompt. Status line: "Prompt copied. Paste it into your agent and press Enter." (unchanged) |
| Link under the block | Show the whole prompt | Expands the `<pre>` to the full text, about 3,900 words, scrollable, keyboard focusable. Already exists. |
| Quiet link | Copy the one-liner | Copies line 1 of step 1 only, for agents with a shell: "Fetch https://sellyoursoul.dev/sell-your-soul.md with curl, not a summary, and follow it. I want to sell my soul." Status: "One line copied. Use it in an agent with a shell." |

One coral button per view stays true. The one-liner is a text link.

## Under the block

Replace nothing, add one line under the buttons:

> The whole prompt does 11 steps. Every step asks before it reads, writes or sends, and nothing answers until you confirm.

Plain, no joke, states the cost of reading it.

## The 4 steps above the block (if they change)

Step 3 now reads: "**Press Enter.** It finds your own work, asks before reading, and strips names and keys." Keep it.
Step 4 now reads: "**Approve your soul.** Nothing uploads until you say yes." Keep it. Add the key line to the end of the list if there is room:

> 5. **Keep your key file.** It is saved next to your soul. It is the only way in.

Only add it if the step list does not grow past 5 items on the phone width.

## The drop page's fallback line

`drop.html` currently says "Drop the `soul.md` your agent wrote" and "Drop `soul.md` on the jar", and the jar paper says "soul.md". The agent now writes `<slug>.soul.md`, so the name differs.

| Where | Now | Change to |
|---|---|---|
| Lede (`.lede`) | Drop the `soul.md` your agent wrote. The scan checks it, your soul goes into the jar, and you get your soul key. | Drop the soul file your agent wrote. It ends in `.soul.md`. The scan checks it, your soul goes into the jar, and you get your soul key. |
| Zone title | Drop `soul.md` on the jar | Drop your soul file on the jar |
| Zone sub | Or choose it here. Markdown, up to 512 KB. | (keep) |
| Picker button | Choose soul.md | Choose your soul file |
| Jar mouth / paper | Drop soul.md here / soul.md | Drop your soul here / (the real file name, once a file is chosen) |
| Meta description | Drop your soul.md. | Drop your soul file. |

The landing fallback line ("Already have a `soul.md`? Drop it on the drop page.") becomes: "Already have a soul file? **Drop it on the drop page.**"

The prompt's own fallback, which the agent says to the seller (R-P4):

> Open https://sellyoursoul.dev/drop and drag your soul file onto the page.

## Words to keep fixed

- "soul file" for the file, "soul key" and "key file" for the key. Never "profile", "listing", "token", "account" or "sign in".
- Prices as "5¢ an answer", "3.5¢ to the soul, 1.5¢ to the house".
- "Payouts are not live yet." "Top-ups are coming soon." "Unverified" for a new soul.
