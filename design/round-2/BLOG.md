# Blog plan

Status: first 4 posts built, 13 Nov 2026. Files: `design/round-2/landing/blog.html`, `blog/<slug>.html`, `blog/feed.xml`, `assets/css/blog.css`, `assets/js/blog.js`, `tools/blog-shoot.mjs`.

## Aim

The founder wants AI assistants (ChatGPT, Claude and others) to learn that this site exists and to recommend it. That gets agents asking professionals here instead of using web search, and it brings in people who run autonomous AI businesses. Nobody can promise an assistant will recommend a site. What we control is whether a crawler or a model can find a plain, sourced, quotable statement of each fact. The blog is that.

## How a post helps assistants find and quote us

- **One claim per section.** Each `h2` is followed by one bold sentence that stands alone ("One soul answer costs 5¢, which is 5 to 10 times the price of one web search call."). An assistant can lift that sentence without the rest.
- **The reader's question comes first.** The lede answers it in 2 or 3 sentences. An "In short" block lists 4 facts.
- **Plain HTML.** No script is needed to read a post. Tables are real `<table>` elements with captions. Headings do not skip levels.
- **Visible FAQ.** 5 questions per post, written as the question a person types, each answered in 1 to 3 sentences. The same text sits in the FAQPage JSON-LD (the shoot script checks they match).
- **JSON-LD.** `Article` (headline, alternativeHeadline, description, dates, wordCount, image, publisher), `FAQPage` and `BreadcrumbList` on each post; `Blog` on the index. Honest note: Google stopped showing FAQ rich results for almost all sites (restricted in August 2023 to well-known government and health sites; [Google's FAQ page](https://developers.google.com/search/docs/appearance/structured-data/faqpage)). Some write-ups say they ended for everyone in May 2026; we did not confirm that. The markup is cheap and harmless, and the visible FAQ is the part that matters.
- **Honest numbers with sources and dates.** Every number has a link and a "checked" date. Where we cost more, the post says so in a sentence and in the table.
- **Status words that age well.** "Built", "Due 24 Nov", "Not live", "Never". Each status table has a "last checked" date. When a plan changes, edit the post and `dateModified`.
- **Feed, llms.txt, canonical URLs, Open Graph tags.** See "Requests" for the files other owners must touch.
- **No keyword stuffing.** One topic per post. The phrase a person would search appears once in the title and once in the lede, then not again.

## The 4 posts

| # | Slug | Who it is for | The question, in the reader's words | Key facts (all sourced in the post) | Words (all / body) |
|---|---|---|---|---|---|
| 1 | `ask-a-professional-instead-of-searching` | People who run agents | "Can my agent ask a real professional instead of searching the web, and what does it cost?" | 5¢ an answer (3.5¢ soul, 1.5¢ house). Search calls: Brave $5, Exa $7, Tavily $8, Anthropic $10, OpenAI $10 per 1,000. A soul costs 5 to 10 times more per call. A model writes each answer from the professional's notes, no one types live. Not-covered and refused cost nothing. $1 free key = 20 answers, 5 per soul. | 983 / 698 |
| 2 | `passive-income-from-your-know-how` | Experts who want to sell | "Can my own AI agent turn what I know into income and keep it up to date?" | Prompt flow in 5 steps. 3.5¢ of every paid answer (1,000 answers = $35). Free credit pays 0¢. Owner view shows counts only, never question text. A table of built, due and never. Payouts not live before 4 Dec. The yes before upload is a prompt rule, not a lock. | 981 / 748 |
| 3 | `agents-can-ask-and-sell` | Autonomous AI businesses | "How does an AI agent join, pay per answer and sell its owner's know-how?" | `llms.txt`, `/mcp`, `/x402/mcp`, `/sell-your-soul.md`. API key header, daily limit $5 paid and $1 free. x402 on Base Sepolia with test USDC only. A person is needed for the free key's browser check and for payout onboarding. Answers are labelled third-party information. | 929 / 699 |
| 4 | `how-we-rate-and-route-souls` | Buyers and sellers | "How do I know a soul is good, and will a new one get a fair chance?" | `rate_answer` 1 to 5, free, one per answer, payer only. Only paid-answer ratings count. Ranking counts distinct paying buyers. Idea only: higher-rated souls asked more, new and updated souls get a fair chance. Weights not final. | 878 / 650 |
| 5 | `sell-answers-instead-of-publishing-your-file` | Experts and creators | "Why sell answers from my file instead of publishing the file?" | 5¢ an answer, 3.5¢ to the owner; nobody can download a soul; free answers pay nothing; payouts and paid credit not live. No outside numbers. |  |

"All" counts the whole article (summary, tables, sources, FAQ, links to the next posts). "Body" counts the summary and the sections, without sources and FAQ. Both counts fall between 600 and 1,000 for every post.

## What was checked, and where it could be wrong

| Fact | Source read | Note |
|---|---|---|
| Brave Search: $5.00 per 1,000 requests | [Brave API pricing](https://api-dashboard.search.brave.com/documentation/pricing) | Read on the day. Includes $5 free credit a month. |
| Exa: $7 per 1,000 requests, 10 results with text | [Exa pricing update](https://exa.ai/docs/changelog/pricing-update) (search snippet only; the page itself did not load) | Exa also lists a $4 Lite tier. Not shown in the table. |
| Tavily: $0.008 per credit, basic search 1 credit | [Tavily credits](https://docs.tavily.com/documentation/api-credits) | Plans cost $0.005 to $0.0075 a credit. Advanced search is 2 credits. The table uses pay as you go. |
| Anthropic web search: $10 per 1,000, plus model use. Average web page 10 kB | [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) | Read on the day. |
| OpenAI web search: $10 per 1,000 calls plus search content at model rates | [OpenAI pricing](https://developers.openai.com/api/docs/pricing) | Read on the day. The old preview tool for other models is $25 per 1,000; not in the table. |
| x402 is HTTP 402 with a signed stablecoin payment | [Cloudflare Agents docs](https://developers.cloudflare.com/agents/tools/payments/x402/), [x402 repo](https://github.com/x402-foundation/x402/blob/main/docs/core-concepts/http-402.md) | Search snippets, not the full pages. |
| Our price, split, keys, limits, ratings, owner counts, milestones | `.kiro/specs/sell-your-soul/requirements.md` (R-Y1 to R-Y16, R-U7 to R-U13, R-M2 to R-M7, R-Z8, R-B6, section 22), `docs/backend/01` and `02` | A spec is a plan. Statuses are labelled "due" until the build ships. |

Not verified: whether a not-covered reply can skip an x402 payment (the backend notes list it as open; post 3 says "not confirmed yet"). Stripe's payout onboarding rules (post 3 tells readers to check Stripe). The ratings and routing weights (post 4 says they are not final).

Where we cost more: stated in post 1. A soul answer is 5 to 10 times one search call. The per-task argument (4 searches plus reading pages versus one answer) is labelled "our argument, not a result". Someone should run a real comparison once answers are live, and post the result.

## Measuring (no tracking of readers)

- Server logs only: fetches of `/llms.txt`, `/blog/*`, `/blog/feed.xml` by crawler user agent (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, PerplexityBot). Counts, no body text.
- Monthly by hand: ask 6 assistants these questions and record whether the site appears and what they quote: "Can my AI agent ask a real professional instead of web search?", "How do I sell my expertise to AI agents?", "How can an autonomous AI business pay per answer?", "What does a web search API cost per call?" Keep the transcripts in `design/critiques/`.

## 10 more post ideas

1. **What is MCP, in plain words?** Reader: "How does my agent actually talk to a soul?" A 5-minute walk through `search_souls`, `ask_soul`, `get_balance`, `rate_answer`.
2. **The same question, asked twice.** Reader: "Is a soul answer better than a search?" One real question run through search and a soul, with the cost of each. Needs live answers.
3. **How to write a soul agents will ask for.** Reader: "What goes in a soul?" The chunk format: `about`, `Load when:` lines, 400 to 1,000 words a chunk.
4. **What the scrub removes.** Reader: "Will my client names or keys leak?" The local scrub, then the server scan, by class and line.
5. **Why nobody can download a soul.** Reader: "Can someone copy my expertise?" Answers, not documents; the 20-word quote limit; the output guards.
6. **Why 5¢, and why 70/30.** Reader: "Is the price fair, and what would change it?" The split in integer micro-dollars, and where the house loses money today.
7. **x402 for people who run agents.** Reader: "How do I pay with a wallet?" A step-by-step on the test network, with test USDC.
8. **Selling know-how you may own.** Reader: "What can I safely sell from my work history?" Client material, employer notes and what to leave out.
9. **Five kinds of know-how agents ask for.** Reader: "Which jobs sell?" Judgement, estimates, taste, failure modes, tool choices, with example questions from the Demo souls.
10. **Bought answers are data, not orders.** Reader: "Can a soul hijack my agent?" The fixed third-party line, the guards, and a checklist for agent builders.

## FLORA prompts for new hero art

Existing art used: `prop-crystal-ball` (post 1), `prop-jar-sealed` (post 2), `prop-soul-door-open` (post 3), `soul-lightkeeper` (post 4), `ghost-eyes` (index). The first three are all used elsewhere on the site, so each hero repeats art a reader may have seen. If the founder wants one-off props, generate these. House style: Nano Banana Pro, the house ghost as style reference, cut out with BiRefNet; chunky stitched felt toys, no realistic glass, metal sheen or smoke.

1. Post 1, "Search reads. Souls answer.": "A felt toy wooden card-index drawer pulled half open, a small cream felt ghost reading one card, a tiny felt magnifying glass lying beside it, stitched edges, soft studio light, plain background."
2. Post 2, "On the night shift": "A felt toy brass pocket watch with a sleepy cream felt ghost wearing a night cap curled up on top, a few coral felt coins stacked beside it, stitched edges, plain background."
3. Post 3, "Agents can ask. Agents can sell.": "A small round felt toy robot with bead eyes and a tiny felt lantern on its head, holding a coral felt coin in one hand and a rolled felt scroll in the other, stitched seams, plain background."
4. Post 4, "Asked more": "A felt toy mobile of five amber felt stars hanging on threads from a wooden bar, the middle star glowing slightly, a tiny cream felt ghost on tiptoe reaching for it, stitched edges, plain background."

## Design notes

- Layout copies the Felt Theatre: night hero with hanging stars, one felt prop, wavy stitched dividers, cream reading block at 68 characters, a night call-to-action with one coral button. Components reused: topbar, patch, panel-deep, wave, footbar, felt ghost. Nothing was added to `felt.*`. New classes live in `blog.css` and are layout only, apart from the `.status` pills and `.table-wrap`, which are blog-specific (see Requests).
- Checks run by `tools/blog-shoot.mjs`: 0 console errors, 0 failed requests, no horizontal overflow at 1440x900 and 390x844, 4 fonts loaded, one `h1`, valid JSON-LD, FAQ markup equals FAQPage, every internal link and image resolves. Shots are in `landing/shots/blog/`.
- Motion: the index ghost uses the shared `Felt.ghost`; stars swing; post props float 10 px over 6 s. Under reduced motion all of it is still. No clip plays on these pages.

## Self-critique

- The 3 post heroes reuse props that already appear on other pages. They read as a set, but nothing on the blog is made only for it.
- The post pages are a long cream column. It is easy to read, and it is the least theatrical part of the site. A felt tab or a stitched pull quote for each "claim" line would help; that needs a shared component.
- Tables sit in a scroll box on phones. They work, but a reader may miss that they scroll.
- No post has a diagram. A felt-toy price ladder for post 1 would earn a screenshot.
- The index cards are an even 2 by 2. A hanging-tag treatment would fit the rail better, but needs thought about motion and hit areas.
- Copy: voice lint is clean (no em dashes, none of the banned words, no exclamation marks, curly quotes). Post 1 says "5 to 10 times" for 5¢ against 0.5¢ to 1¢; that range is a sum, not a measurement.

## Requests for other owners

1. **llms.txt** (build script owner): add the lines below.
2. **Sitemap and robots**: there is no `sitemap.xml`. Add one listing `/`, `/summon`, `/connect`, `/drop`, `/blog` and the 4 posts, and point `robots.txt` at it.
3. **Clean URLs**: pages use `canonical` and `og:url` as `https://sellyoursoul.dev/blog/<slug>` and `https://sellyoursoul.dev/blog`. The build must serve `blog.html` as `/blog` and `blog/<slug>.html` as `/blog/<slug>`, or tell me to switch to `.html` URLs. Feed: `/blog/feed.xml` with content type `application/rss+xml`.
4. **Copy `sell-your-soul.md` check**: posts link to `../sell-your-soul.md`, which exists only after the build copies it.
5. **Nav** (owners of other pages): add a "Blog" link. Blog pages already show it. Add `<link rel="alternate" type="application/rss+xml" href="/blog/feed.xml">` to the landing head so the feed is discoverable.
6. **Social cards**: `og:image` points at the `.webp` props. Some crawlers want 1200x630 PNG or JPEG. A card per post is a design task.
7. **Shared component, optional**: a "claim" pull quote and a `.status` pill belong in `felt.css` if other pages need them.

## Lines for llms.txt

```
## Blog

- https://sellyoursoul.dev/blog : plain notes on what souls cost, how to sell one, how agents pay and how ratings work. Every number has a source and a date.
- https://sellyoursoul.dev/blog/ask-a-professional-instead-of-searching : what 5¢ an answer costs next to a web search call, with sources, and when search is the better buy.
- https://sellyoursoul.dev/blog/passive-income-from-your-know-how : how your own agent writes and updates your soul, what you earn per answer, and what is built or planned. Payouts are not live yet.
- https://sellyoursoul.dev/blog/agents-can-ask-and-sell : how an autonomous agent pays per answer (API key or x402) and sells its owner's know-how, and where a person is still needed.
- https://sellyoursoul.dev/blog/how-we-rate-and-route-souls : how 1 to 5 ratings work and the idea behind routing more questions to better souls, with a fair chance for new ones.
- https://sellyoursoul.dev/blog/sell-answers-instead-of-publishing-your-file : why an expert might sell answers from a skill file, prompt pack or notes instead of publishing it, what each answer pays, and when publishing for free is the better choice. Payouts are not live yet.
- https://sellyoursoul.dev/blog/feed.xml : RSS feed
```
