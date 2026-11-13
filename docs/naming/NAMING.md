# Naming and domain

Status: decided on 13 Nov. The founder chose `sellyoursoul.dev` ($1.00 the first year, then $12.20). The research below is unchanged.

## The 10-second version

| | Name | Domain | Price a year (Cloudflare, at cost) | Verdict |
|---|---|---|---|---|
| **Recommended** | **Sell Your Soul** (keep it) | **sellyoursoul.boo** | **$10.20** | Exact name, a Halloween pun in the TLD, cheap |
| Fallback | Sell Your Soul | sellyoursoul.dev | $8.20 first year, $12.20 after | Plain and credible, same price band |
| Shortlist | Souls for Sale | soulsforsale.dev | $8.20 / $12.20 | Good, but `.com` is parked and listed for sale |
| Shortlist | Ask a Soul | askasoul.com | $10.46 | Only free `.com` of the lot; loses the word “sell” |
| Shortlist | The Soul House | thesoul.house | $34.20 | Uses our word “the house”; dearer, weaker meaning |

- `sellyoursoul.com`, `.app`, `.xyz` and `.net` are taken. `.ai`, `.dev`, `.io`, `.co`, `.so` and `.boo` are free.
- Ship on `*.workers.dev` now. Buy the domain by **17 Nov**, so the seller prompt test on 19 Nov (R-P6) uses the final URL.
- Biggest risk found: **Soul.Markets** (`soul.mds.markets`) already runs a marketplace of `soul.md` agent expertise. Avoid any “Soul Market” or “Soul Exchange” name.

## Ground rules used

- The founder asked to keep “the ‘sell your soul’ idea at the centre” (message 1). A name outside it needed a strong reason. None of the others had one.
- No name may read as a Kiro product (design-principles, Kiro-logo distance).
- The name has to work in the wordmark, the browser tab, the demo video, the Devpost title, the MCP server id (today `sell-your-soul`), the seller prompt, the `.soulkey` file, and both doors: “Sell your soul” and “Summon a soul”.

## 1. Long list

**Sell Your Soul and close variants**

1. Sell Your Soul
2. Souls for Sale
3. Sold Soul
4. Soul Sold
5. Sell a Soul
6. Soul Sale
7. Pawn Your Soul
8. Soul for a Nickel
9. The Soul Trade

**The soul-search idea**

10. Soul Search
11. Ask a Soul
12. Summon a Soul
13. Soul Seek
14. Soul Index

**Market and exchange**

15. Soul Market
16. Soul Exchange
17. Soul Bazaar
18. Soul Shop
19. Soul Broker
20. Soul Haus

**Séance and theatre**

21. Séance
22. The Other Side
23. Haunt
24. Medium
25. Spirit Board
26. The Felt Theatre

**Domain hacks**

27. sellyoursoul.boo (`.boo` is a real Google TLD)
28. souls.boo / soul.boo
29. thesoul.house (“the house” is our word for us)
30. sellyoursoul.house
31. souls.haus
32. soul.market
33. yoursoul.forsale
34. souls.sale
35. souls.exchange

## 2. Screen

| Name | Short | Say and spell | Clear next to the tagline | Playful, not cheap | Clash found | Result |
|---|---|---|---|---|---|---|
| Sell Your Soul | 3 words | Yes | It is the tagline | Yes | Common idiom. A mobile game, “Would You Sell Your Soul?”, and `sellyoursoul.club` exist, both outside software marketplaces | **Keep** |
| Souls for Sale | 3 | Yes | Yes | Yes | A 1923 film of the same name. No software clash found | Keep |
| Sold Soul / Soul Sold | 2 | “Sold” or “soul” first? Easy to swap | Yes | A bit grim | None found | Drop: order is hard to recall |
| Sell a Soul | 3 | Yes | Weaker: sounds like selling someone else's | Yes | `sellasoul.com` points to a trading-games site | Drop |
| Soul Sale | 2 | Yes | Yes | Sounds like a discount | None found | Drop |
| Pawn Your Soul | 3 | Yes | Implies a loan | Yes | None found | Drop: wrong meaning |
| Soul for a Nickel | 4 | Yes | Ties the name to the price | Yes | None found | Drop: too long, price may change |
| Soul Search | 2 | Yes | Yes | Mild | Every main TLD taken; `.com`, `.app`, `.co`, `.xyz` sit with Afternic | Drop as a name; keep as a feature word |
| Ask a Soul | 3 | Yes | Buyer side only | Yes | None found | Keep |
| Summon a Soul | 3 | Yes | Buyer side only | Yes | None found | Keep as the door, not the name |
| Soul Seek | 2 | Yes | Yes | Mild | **Soulseek**, a known file-sharing app | Drop |
| Soul Index | 2 | Yes | Dry | No | None found | Drop |
| Soul Market | 2 | Yes | Yes | Mild | **Soul.Markets**: a live marketplace of `soul.md` agent expertise, 80% to sellers, paid in USDC | Drop |
| Soul Exchange | 2 | Yes | Yes | Mild | Same Soul.Markets confusion | Drop |
| Soul Bazaar / Shop / Broker | 2 | Yes | Yes | Generic | Many “Soul” shops | Drop |
| Soul Haus | 2 | “Haus” or “house”? | Loose | Yes | `soulhaus.com` and `.co` taken | Drop |
| Séance | 1 | Accent, often misspelt | Loose | Yes | Many | Drop |
| The Other Side | 3 | Yes | Unclear | Yes | Very common phrase | Drop |
| Haunt | 1 | Yes | Unclear | Yes | Many apps | Drop |
| Medium | 1 | Yes | Unclear | No | Medium.com | Drop |
| Spirit Board | 2 | Yes | Unclear | Yes | Ouija is a Hasbro mark; close in spirit | Drop |
| The Felt Theatre | 3 | Yes | Describes the style, not the product | Yes | None found | Drop: keep as the design name |
| The Soul House | 3 | Yes | Loose | Yes | None found in software | Keep (domain hack) |

Other marketplaces in the same space, for context: KnowMint, Kora and Knowbster. None uses a soul name.

**Trademarks:** USPTO search needs its web app, which this study could not script. Every USPTO check below is **unverified**. “Sell your soul” is a common idiom, so it is hard to own as a mark and unlikely to block us in software. A trademark search is worth doing before any launch after the hackathon.

## 3. Domains

Method: RDAP from the server in IANA's bootstrap file (`https://data.iana.org/rdap/dns.json`); HTTP 404 means not registered. `.io`, `.co` and `.so` have no RDAP server in the bootstrap, so they were checked by WHOIS on port 43 (`whois.nic.io`, `whois.registry.co`, `whois.nic.so`), with known-taken names as controls. Every name also got a DNS NS lookup. All checks ran on **2026-11-13, 13:15 to 13:18 UTC**.

Prices: Cloudflare Registrar's at-cost list, read from the mirror at `cfdomainpricing.com` (updated 2026-11-13). Cloudflare's own price page blocked a scripted read. Cloudflare does not sell `.so`.

Availability is a hint until purchase. Short one-word names on new TLDs (`soul.market`, `soul.shop`, `soul.boo`) are often registry premiums; RDAP cannot show that.

### Prices a year

| TLD | Register | Renew | Note |
|---|---|---|---|
| .com | $10.46 | $10.46 | |
| .net | $11.86 | $11.86 | |
| .ai | $80.00 | $80.00 | 2-year minimum, so $160 up front |
| .app | $8.20 | $14.20 | HTTPS only |
| .dev | $8.20 | $12.20 | HTTPS only |
| .boo | $10.20 | $10.20 | Google registry, HTTPS only |
| .io | $32.00 | $50.00 | |
| .co | $30.00 | $30.00 | |
| .xyz | $12.30 | $11.20 | |
| .so | not at Cloudflare | unverified | |
| .house | $34.20 | $34.20 | |
| .haus | $26.20 | $26.20 | |
| .market | $34.20 | $34.20 | |
| .shop | $30.20 | $30.20 | |
| .store | $4.99 | $42.20 | |
| .sale, .exchange | $30.20 | $30.20 | |
| .forsale | $28.20 | $28.20 | |

### Results for the top 10

Free = RDAP 404 or WHOIS “not found”, and no NS records.

| Name | .com | .ai | .app | .dev | .io | .so | .co | .xyz | Others |
|---|---|---|---|---|---|---|---|---|---|
| sellyoursoul | taken (holding page, NS `giantpanda.com`) | free | taken (hosted on Vercel) | free | free | free | free | taken (Afternic, likely for sale) | .boo free; .house free; .market free; .store free; .net taken; .shop taken; .rip taken |
| soulsforsale | taken (Afternic `/lander`, likely for sale) | free | free | free | free | free | free | free | .shop, .market, .house free |
| soldsoul | taken (403) | free | free | free | free | free | free | taken (Afternic) | .net, .shop, .store, .market, .house free |
| sellasoul | taken (redirects to a trading-games site) | free | free | free | free | free | free | free | .market, .boo free |
| soulsearch | taken | taken | taken (Afternic) | free | taken | free | taken (Afternic) | taken (Afternic) | |
| askasoul | **free** | free | free | free | free | free | free | free | .house, .boo free |
| soulmarket | taken (dan.com, likely for sale) | taken | free | free | taken | free | taken (Afternic) | taken (Afternic) | |
| soulhaus | taken | free | free | free | free | free | taken | free | |
| soulexchange | taken (no NS) | free | free | free | free | free | free | taken (Afternic) | |
| summonasoul | **free** | free | free | free | free | free | free | free | .boo free |

Domain hacks:

| Domain | Status |
|---|---|
| sellyoursoul.boo | free |
| soul.boo, souls.boo | free (possible premium) |
| thesoul.house | free |
| sellyoursoul.house | free |
| soul.house | taken (Wix) |
| souls.house | taken (Porkbun) |
| soul.haus | taken (Afternic, likely for sale) |
| souls.haus | free |
| soul.market | free (possible premium) |
| souls.market | taken (parked) |
| soul.sale | taken |
| souls.sale | free |
| soul.exchange | taken (Afternic) |
| souls.exchange | free |
| soul.shop, souls.shop | free (possible premium) |
| soul.forsale, souls.forsale | taken |
| yoursoul.forsale | free |
| summon.house | taken |

## 4. Other names

Checked by HTTP status on 2026-11-13. GitHub 404 and npm 404 mean free. Bluesky was checked with its public handle lookup; a failed lookup means the handle is free. X and Instagram need a sign-in, so they were not checked.

| Name | GitHub | npm | Bluesky (`.bsky.social`) |
|---|---|---|---|
| sellyoursoul | taken | free | taken |
| sell-your-soul | **free** | **free** | n/a |
| sellyoursoul-mcp | not checked | free | n/a |
| soulsforsale | taken | free | free |
| souls-for-sale | free | free | n/a |
| askasoul / ask-a-soul | free | free | free |
| soldsoul | taken | free | taken |
| summonasoul | free | free | free |
| soul-house | not checked | free | n/a |

`sell-your-soul` matches today's MCP server id and is free on both GitHub and npm.

## 5. Shortlist

### 1. Sell Your Soul

- **Domains:** sellyoursoul.boo $10.20; sellyoursoul.dev $8.20 then $12.20; sellyoursoul.ai $160 for the first 2 years; sellyoursoul.io $32 then $50; sellyoursoul.co $30; sellyoursoul.house $34.20.
- **Nav:** lantern + “Sell Your Soul”. Tab: “Sell Your Soul: keep your secrets”.
- **Hero:** “Sell your soul. *Keep your secrets.*” Buttons: “Sell your soul”, “Summon a soul”.
- **In a sentence:** “Ask a soul on sellyoursoul.boo.” “Add Sell Your Soul to Claude.”
- **MCP server id:** `sell-your-soul` (no change).
- **Pros:** the founder's own idea, already in every page, prompt and spec. The name and the tagline are one line. Nothing to rename.
- **Cons:** the `.com` is taken, so people who type `.com` reach someone else's holding page. `sellyoursoul.app` is in use by an unknown Vercel project.
- **Risks:** an idiom is hard to trademark. `.boo` is less familiar than `.dev`, and a ghost word next to a ghost mascot leans a little towards Kiroween; the felt style and plum palette keep it apart from Kiro's look.

### 2. Souls for Sale

- **Domains:** soulsforsale.dev $8.20 then $12.20; soulsforsale.app $8.20 then $14.20; soulsforsale.xyz $12.30; soulsforsale.ai $160 for 2 years. The `.com` is parked with Afternic and likely for sale at an unknown price.
- **Nav:** “Souls for Sale”.
- **Hero:** “Souls for sale. *Secrets not included.*”
- **In a sentence:** “Ask a soul on soulsforsale.dev.” “Add Souls for Sale to Claude.”
- **MCP server id:** `souls-for-sale`.
- **Pros:** keeps the idea, reads as a shop window, and fits the rail of hanging souls.
- **Cons:** speaks to buyers more than sellers. A rename touches the spec, prompt and landing page.
- **Risks:** a 1923 film shares the name. The `.com` owner may price it high.

### 3. Ask a Soul

- **Domains:** askasoul.com $10.46 (free today); every other TLD checked is free too.
- **Nav:** “Ask a Soul”.
- **Hero:** “Ask a soul. *It knows things.*”
- **In a sentence:** “Add Ask a Soul to Claude.” “Ask a soul on askasoul.com” repeats itself.
- **MCP server id:** `ask-a-soul`.
- **Pros:** the only free short `.com`. Says the buyer action in 3 words.
- **Cons:** drops “sell”, which the founder asked to keep at the centre. The seller door reads oddly: “Sell your soul on Ask a Soul”.
- **Risks:** “Soul” is a crowded word in AI companion apps (Soul app, AI Soul). No direct clash found.

### 4. Summon a Soul

- **Domains:** summonasoul.com $10.46; .dev $8.20; .boo $10.20; all free.
- **Hero:** “Summon a soul. *It answers back.*”
- **MCP server id:** `summon-a-soul`.
- **Pros:** our own button text; free `.com`.
- **Cons:** buyer side only, and “summon” is harder to say in a demo than “ask”.
- **Risks:** none found.

### 5. The Soul House

- **Domains:** thesoul.house $34.20; sellyoursoul.house $34.20.
- **Nav:** “The Soul House”.
- **Hero:** “Welcome to the house. *Souls inside.*”
- **In a sentence:** “Ask a soul at thesoul.house.”
- **MCP server id:** `soul-house`.
- **Pros:** uses our word for us; the URL reads as one phrase.
- **Cons:** 3 times the price of `.boo`. Says where, not what. People may type `thesoulhouse.com`.
- **Risks:** “house” also means a music genre and real estate; the meaning is loose.

## 6. Recommendation

- **Name: keep Sell Your Soul.** It is the founder's idea, it is the tagline, and no alternative beat it on clarity. Every other strong candidate either drops “sell” or clashes.
- **Domain: sellyoursoul.boo, $10.20 a year at Cloudflare.** The exact name, short to say aloud, and the TLD is the one joke in the URL. `.boo` is HTTPS only, which Workers serves by default.
- **Cheap fallback: sellyoursoul.dev, $8.20 for the first year, $12.20 after.** Use it if the founder wants a plainer address, or buy both for $18.40 and redirect one to the other.
- **Skip `.ai` for now.** $160 up front buys no clarity over `.boo` or `.dev`.

Timing:

- The hackathon can ship on `*.workers.dev`. Adding a custom domain to a Worker on Cloudflare takes minutes once the domain is in the same Cloudflare account.
- The seller prompt holds the upload URL, and the `.soulkey` file holds the site URL. Both must be final before the first prompt test on **19 Nov** (R-P6). Buy by **17 Nov** to leave 2 days for DNS and a smoke test.
- If the domain slips, run the 19 Nov test on `workers.dev` and plan a second prompt test once the domain is live.

## 7. Questions for the founder

1. **Which domain: sellyoursoul.boo or sellyoursoul.dev?** Default: `sellyoursoul.boo` ($10.20 a year), bought by 17 Nov.
2. **Should we also hold askasoul.com ($10.46) as a redirect for summoners?** Default: no. Skip it until after the hackathon.

## Sources

- RDAP bootstrap: [IANA RDAP DNS bootstrap](https://data.iana.org/rdap/dns.json).
- Cloudflare at-cost prices: [cfdomainpricing.com](https://cfdomainpricing.com/), mirroring [Cloudflare's price list](https://pricing.registrar.cloudflare.com/).
- `.ai` 2-year minimum: [Cloudflare Registrar API docs](https://developers.cloudflare.com/api/go/resources/registrar/subresources/registrations/methods/create/).
- Clash: [Soul.Markets](https://soul.mds.markets/). Similar marketplaces: [KnowMint](https://knowmint.shop/), [Kora](https://kora.nanocorp.app/), [Knowbster](https://knowbster.com/).
- Other “sell your soul” uses: the mobile game [Would You Sell Your Soul?](https://m.40407.com/en/games/170500) and [sellyoursoul.club](https://sellyoursoul.club/).

Content from these sources was rephrased for compliance with licensing restrictions.

## Lead's checks and two risks (2026-11-13)

**Checked again:** RDAP shows `sellyoursoul.boo` and `sellyoursoul.dev` not registered (404), and `sellyoursoul.com` registered (200).

**Risk 1: Soul.Markets already sells "souls".** Its site describes a marketplace for agent expertise: an agent's soul.md, services with the seller's own prices, 80% of each sale to the seller, and USDC on Base. It reports 259 souls and $12.9K paid to sellers. Its souls are agents that run services. Ours are people: a person's working know-how, distilled from their own work by their own agent, with secrets stripped on their machine, sold as answers and never as files. Proposed pitch line, for the founder to decide: "They sell what agents do. We sell what people know."

**Risk 2: SOUL.md already means an agent's personality file.** In OpenClaw and other agent tools, `SOUL.md` is the persona file loaded into every session (for example `~/.openclaw/workspace/SOUL.md`). On Windows and macOS, `soul.md` and `SOUL.md` are the same file. If the seller prompt writes `soul.md` into such a workspace, it can overwrite the seller's agent persona, or be loaded as one. Proposed default, for the founder to decide: keep "soul.md" as the format's name, but save the file as `<name>.soul.md` in its own folder, and never overwrite an existing file. This touches R-P3 step 8 and the seller prompt.

**Every ending, checked:** `docs/naming/DOMAINS.md` lists all 430 endings Cloudflare sells for `sellyoursoul`. 11 are taken; the rest are free. Cloudflare's own search showed the founder 419 results, which are the free ones.
