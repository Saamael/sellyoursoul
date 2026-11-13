# Naming and domain: brief

Goal: recommend the product's name and a domain for it. The founder decides. Research and write; do not buy, register or reserve anything.

## Ground truth

1. `.private/founder-messages.md`, message 1: the founder's brief, in the founder's own words. On the name it says: "Working name: Sell Your Soul. Tagline candidate: 'Sell your soul. Keep your secrets.' You may propose better names in the design phase, but keep the 'sell your soul' idea at the centre." It also gives the one-line idea: "Web search reads websites. Soul search consults people." `.private/` is git-ignored: quote at most a short phrase from it in any file.
2. `.kiro/steering/product.md`, `voice.md` and `design-principles.md`. The Kiro-logo distance rules apply to names and wordmarks too: nothing that reads as a Kiro product.
3. `design/round-2/DECISIONS.md`, and the landing page `design/round-2/landing/index.html`, to see how the name reads in the nav, the hero, the footer and the two doors ("Sell your soul", "Summon a soul").
4. `.kiro/specs/sell-your-soul/requirements.md`: Q4 (name) and Q5 (domain). `docs/backend/MERGE-NOTES.md`: the default is `*.workers.dev` for now.

## Where the name has to work

- The wordmark, the browser tab, the demo video and the Devpost title.
- The MCP server name agents see in their tool lists (today `sell-your-soul`).
- The seller prompt, the `.soulkey` file and the site URL inside it.
- Both sides: sellers ("Sell your soul") and summoners ("Summon a soul"). It should also read well in sentences like "Ask a soul on X" and "Add X to Claude".

## Steps

1. **Long list.** Write 25 to 40 candidates in a few families:
   - "Sell Your Soul" itself and close variants;
   - the soul-search idea;
   - market and exchange names;
   - séance and theatre names;
   - domain hacks, where a word runs into the TLD. One idea: "the house" is our own word for us, and `.house` and `.haus` are real TLDs.

   Keep the sell-your-soul idea at the centre. A name outside it needs a strong reason.
2. **Screen.** A good name:
   - is short (at most 3 words);
   - is easy to say, and to spell after hearing it once;
   - is clear next to the tagline;
   - is playful but not cheap;
   - does not clash with an existing product in AI, marketplaces or expert networks. Check with a web search, and check for trademarks in software (USPTO) where you can, or mark the check "unverified".
3. **Domains.** For the top 10, check .com, .ai, .app, .dev, .io, .so, .co and .xyz, plus any TLD that fits the name (for example .market, .house, .haus).
   - Use RDAP: `https://rdap.org/domain/<name>`. A 404 means "not registered". For a TLD it doesn't cover, find the server in IANA's bootstrap file, `https://data.iana.org/rdap/dns.json`. Add a DNS lookup.
   - Record the method and the time of each check. Note when a domain is parked or listed for sale.
   - Prices: our stack is Cloudflare, so use Cloudflare Registrar's at-cost prices, and check which TLDs it supports. For others, use a well-known registrar's list price.
   - Treat availability as a hint until purchase.
4. **Other names.** Check whether the name is free as a GitHub org or repo (`https://github.com/<name>` returns 404) and as an npm package (`https://registry.npmjs.org/<name>` returns 404), for a future MCP bridge. Check social handles only where you can without signing in.
5. **Shortlist 5.** For each, give:
   - the name and its free domains, with prices;
   - sample text showing how it reads in the hero and the nav;
   - its MCP server id;
   - pros, cons and risks.
6. **Recommend** one name and one domain, plus a cheap fallback. Note the timing:
   - the hackathon can ship on `*.workers.dev` and add the domain later, which takes minutes on Cloudflare;
   - the seller prompt needs a stable URL before its first test on 19 Nov (R-P6), so the domain has a soft deadline.
7. **Questions for the founder.** At most 2, each with your recommended default.

## Output

`docs/naming/NAMING.md`, in plain English. Open it with a table that the founder can read in 10 seconds. Copy samples follow `voice.md`.

## Rules

- Write only `docs/naming/NAMING.md`.
- No purchases, accounts, sign-ups, or forms that hold a name.
- No git and no installs.
- Never write tokens, keys or credentials anywhere.

## Report (at most 12 lines)

- the top 3 names, each with its domain and price;
- your recommendation;
- your questions for the founder.
