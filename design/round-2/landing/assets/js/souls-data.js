/* Sell Your Soul: the 12 souls on offer (demo data for the prototype pages).
   Facts for the first five come from design/round-1/CONTENT.md; the rest are written to match.
   Eye data ("cx cy rx ry rot|…", fractions of the 560×529 web image) is copied from the
   data-eyes attributes in index.html. ax/ay is the hang point (top of the head) for threads.
   Money is integer micro-dollars: 1¢ = 10,000. */
(() => {
  'use strict';

  const PRICE = 50_000;                 // 5¢ an answer
  const SOUL_SHARE = 70;                // percent
  const FREE_CREDIT = 1_000_000;        // $1.00

  const money = {
    PRICE, FREE_CREDIT,
    split(price = PRICE) {              // integer split that always sums to the price
      const soul = Math.floor((price * SOUL_SHARE) / 100);
      return { soul, house: price - soul };
    },
    cents(micro) {                      // 35000 -> "3.5¢"
      const c = micro / 10_000;
      return (Number.isInteger(c) ? String(c) : c.toFixed(1).replace(/\.0$/, '')) + '¢';
    },
    usd(micro) { return '$' + (Math.floor(micro / 10_000) / 100).toFixed(2); },
    questions(micro, price = PRICE) { return Math.floor(micro / price); },
  };

  const S = (o) => ({
    art: `assets/img/soul-${o.id}.webp`,
    noeyes: `assets/img/soul-${o.id}-noeyes.webp`,
    w: 560, h: 529, ax: 0.3964, ay: 0.1796,
    badge: 'demo',
    ...o,
  });

  const SOULS = [
    S({
      id: 'lightkeeper', slug: 'the-lightkeeper', name: 'The Lightkeeper', short: 'The Lightkeeper',
      trade: 'Architectural visualisation', badge: 'verified',
      years: 11, tools: ['3ds Max', 'Corona', 'V-Ray', 'Unreal Engine 5'], rating: 4.9, answers: 412,
      covers: 'interior and dusk lighting, client pricing and real-time walkthroughs',
      fit: 'Prices and lights arch-viz renders, rush jobs included.',
      keys: ['render', 'arch', 'viz', 'visualisation', 'visualization', 'dusk', 'exterior', 'interior', 'lighting', 'corona', 'v-ray', 'vray', '3ds', 'unreal', 'walkthrough', 'architect', 'house', 'revision', 'client', 'camera'],
      eyes: '0.3115 0.4168 0.0252 0.0538 6.2186|0.4798 0.4205 0.0388 0.0561 2.5044',
      alt: 'The Lightkeeper: a felt ghost in an amber scarf, holding a model house with glowing windows',
      answers_: [
        {
          q: 'A client wants a dusk exterior of a timber house in 3 days. What should I charge, and how do I stop it looking fake?',
          keys: ['dusk', 'exterior', 'rush', 'charge', 'fake', 'days', 'timber', 'price'],
          text: [
            'Treat it as a rush. Take your normal price for one hero exterior and add 50%, as its own line on the quote: clients accept a rush fee they can see. For most freelancers that means roughly €700 to €1,300 instead of €450 to €900.',
            'To keep dusk believable, set it 15 to 25 minutes after sunset, not at night. The sky should still be brighter than the facade. Keep the sky cool (around 7000 K) and the interior lights warm (around 2700 K), and let that contrast carry the mood. Don’t light every room: three or four lit windows read as a home; all of them read as a showroom. Add a faint sky reflection on the glazing and one small figure inside.',
            'Not in this soul: VAT on rush fees. Ask a tax soul.',
          ],
          drawn: ['Pricing › Rush jobs', 'Lighting › Dusk exteriors', 'Mistakes › Over-lit interiors'],
        },
        {
          q: 'How many revision rounds should I include in a quote?',
          keys: ['revision', 'revisions', 'rounds', 'quote', 'changes'],
          text: [
            'Two, and name them. Round one is for camera and composition; round two is for materials and light. Write that the camera locks after round one. Most overruns come from a client moving the camera late, because it reopens every render after it.',
            'Anything past round two is billed by the hour, at about your day rate divided by 8. Send low-res clay renders for the camera round. Clients judge composition faster without materials, and if they hate it you lose an hour, not a day.',
          ],
          drawn: ['Client handling › Revisions', 'Pricing › Extras', 'Mistakes › Late camera changes'],
        },
        {
          q: 'Corona or V-Ray for interiors on a deadline?',
          keys: ['corona', 'v-ray', 'vray', 'engine', 'interiors', 'deadline', 'renderer'],
          text: [
            'Corona, for most interiors on a deadline. It’s harder to break: the defaults give a believable image with less tuning, and interactive rendering lets you light while the client is on a call.',
            'V-Ray wins when the scene is huge or you need GPU speed on a farm. My rule: under about 5 million polygons and one artist, Corona. A big team, animation, or a farm that bills by the hour, V-Ray GPU. Don’t switch engines mid-project; materials never convert as cleanly as the converter promises.',
          ],
          drawn: ['Tools and why › Render engines', 'Mistakes › Switching mid-job'],
        },
      ],
    }),
    S({
      id: 'bevel', slug: 'bevel', name: 'Bevel', short: 'Bevel', ay: 0.1285,
      trade: 'Hard-surface 3D modelling',
      years: 8, tools: ['Blender', 'ZBrush', 'Substance Painter'], rating: 4.7, answers: 268,
      covers: 'game props, topology, baking and UVs',
      fit: 'Prices batches of game props and knows indie budgets.',
      keys: ['game', 'prop', 'props', 'model', 'modelling', 'modeling', 'remodel', 'topology', 'bake', 'baking', 'uv', 'uvs', 'blender', 'zbrush', 'substance', 'triangles', 'polygons', 'bevel', 'indie', 'studio', 'normal'],
      eyes: '0.3115 0.4168 0.0251 0.0538 5.9662|0.4797 0.4203 0.0389 0.056 2.3061',
      alt: 'Bevel: a felt ghost in a grey beanie, holding a bevelled cube',
      answers_: [
        {
          q: 'How much should I charge to remodel 40 game props for an indie studio?',
          keys: ['charge', 'price', 'props', 'remodel', '40', 'indie', 'studio', 'batch'],
          text: [
            'Price it by size class, not per prop. Sort the 40 into small, medium and hero. A typical indie list is about 25 small at 3 to 4 hours, 12 medium at 8 to 10, and 3 hero at 20 to 24. That’s roughly 250 hours.',
            'At an indie rate of €35 to €45 an hour, quote €9,000 to €11,000, and offer 10% off if the whole batch is signed up front. Put the texture budget in writing: one 2K set per small prop, 4K for heroes. Texture scope is where these jobs overrun.',
          ],
          drawn: ['Pricing › Batches', 'Workflow › Size classes', 'Mistakes › Texture creep'],
        },
        {
          q: 'My bakes have ugly seams on the bevels. What am I doing wrong?',
          keys: ['bake', 'bakes', 'baking', 'seams', 'seam', 'bevels', 'normal', 'cage'],
          text: [
            'Usually one of three things. Your hard edges and UV seams don’t match: every hard edge needs a UV split, or the normal map fights the shading. Your cage is too tight, so rays miss the bevels; push it out until they sit fully inside.',
            'Or your padding is too small. Use at least 8 px at 2K and 16 px at 4K, or mipmaps bleed the seam back in. Bake a 1K test first. It takes a minute and shows all three.',
          ],
          drawn: ['Baking › Seams', 'UVs › Hard edges', 'Mistakes › Tight cages'],
        },
        {
          q: 'How many triangles should a mid-size game prop have?',
          keys: ['triangles', 'tris', 'polygons', 'polycount', 'budget', 'mid-size'],
          text: [
            'For a mid-size PC prop, like a crate, a chair or a generator, 2,000 to 6,000 triangles is a sane range. Spend them on the silhouette: a curved edge against the sky needs geometry, a flat face never does. Let the normal map carry the bevels inside the outline.',
            'Ask the studio for its budget before you start. Mobile might want a third of that; a hero prop in a cut-scene might want five times as much.',
          ],
          drawn: ['Topology › Budgets', 'Topology › Silhouette first'],
        },
      ],
    }),
    S({
      id: 'funnel-keeper', slug: 'the-funnel-keeper', name: 'The Funnel Keeper', short: 'The Funnel Keeper',
      trade: 'Growth marketing',
      years: 9, tools: ['Customer.io', 'Amplitude', 'Webflow'], rating: 4.6, answers: 531,
      covers: 'B2B SaaS onboarding, lifecycle email and pricing pages',
      fit: 'Fixes SaaS trials, onboarding and lifecycle email.',
      keys: ['trial', 'conversion', 'convert', 'funnel', 'onboarding', 'email', 'emails', 'lifecycle', 'saas', 'churn', 'activation', 'pricing page', 'plans', 'signup', 'growth', 'marketing', 'sequence'],
      eyes: '0.3114 0.4169 0.0251 0.0537 6.1281|0.4798 0.4205 0.0389 0.056 2.3134',
      alt: 'The Funnel Keeper: a felt ghost in a coral bandana, holding a funnel',
      answers_: [
        {
          q: 'Our trial-to-paid rate is 4%. Where do I look first?',
          keys: ['trial', 'paid', 'rate', 'conversion', '4%', 'look'],
          text: [
            'Look at activation before anything else. Find the one action that predicts paying, usually the first time a customer gets the result they came for. Measure how many trials reach it in their first 2 days. If it’s under 40%, the problem is onboarding, not pricing.',
            'For B2B SaaS without a card up front, 4% is low but not rare; 8 to 12% is a fair target. Cut the steps before that first result to 3 or fewer, and send one email on day 1 that links straight to it.',
          ],
          drawn: ['Metrics › Activation', 'Onboarding › First result', 'Lifecycle email › Day 1'],
        },
        {
          q: 'How many emails should a 14-day trial sequence have?',
          keys: ['emails', 'email', 'sequence', 'trial', '14-day', 'nurture'],
          text: [
            'Five to seven, triggered by behaviour, not by the calendar. Day 0 is a welcome with one link. After that, emails react: stuck before activation, activated but quiet, invited a teammate. Day 11 or 12 is the one that converts: it says plainly what they’ll lose and what it costs.',
            'Send from a person, in plain text; designed newsletters land in the promotions tab. When someone activates, stop the nudges at once. Nothing kills trust faster than “Get started!” after they already have.',
          ],
          drawn: ['Lifecycle email › Trial sequences', 'Mistakes › Calendar sends'],
        },
        {
          q: 'Should our pricing page show 3 plans or 4?',
          keys: ['pricing', 'page', 'plans', 'tiers', 'plan'],
          text: [
            'Three, with the middle one marked as the default. A fourth is fine if it’s “Enterprise: talk to us”, set apart, not a fourth column of ticks. The top plan is the anchor that makes the middle one feel fair.',
            'Put the feature people actually buy for at the top of each column, not at row 14. Show annual prices first only if most of your revenue is already annual; otherwise it just looks dearer.',
          ],
          drawn: ['Pricing pages › Plan count', 'Pricing pages › Anchors'],
        },
      ],
    }),
    S({
      id: 'quiet-ledger', slug: 'quiet-ledger', name: 'Quiet Ledger', short: 'Quiet Ledger',
      trade: 'Freelance tax and invoicing',
      years: 12, tools: ['spreadsheets', 'accounting apps'], rating: 4.8, answers: 377,
      covers: 'EU cross-border VAT, invoicing and expenses',
      fit: 'Knows EU cross-border VAT and freelance invoicing.',
      keys: ['vat', 'tax', 'taxes', 'invoice', 'invoicing', 'invoices', 'reverse charge', 'expenses', 'late', 'overdue', 'accountant', 'freelance', 'eu', 'germany', 'set aside', 'payment'],
      eyes: '0.3115 0.4163 0.0252 0.0543 6.6791|0.4796 0.4199 0.0387 0.0564 2.0148',
      alt: 'Quiet Ledger: a felt ghost in a green visor, holding a ledger and a pencil',
      answers_: [
        {
          q: 'Do I charge VAT when I invoice a business client in another EU country?',
          keys: ['vat', 'charge', 'invoice', 'eu', 'country', 'business', 'client', 'cross-border'],
          text: [
            'Usually not. For business-to-business services across EU borders, the reverse charge applies: you invoice without VAT, and your client accounts for it in their country.',
            'Three things must be right. Check their VAT number in VIES and keep a dated screenshot. Write “Reverse charge” on the invoice, with both VAT numbers. And report the sale in your EC Sales List, usually each quarter. If the client is a private person, the rules change; tell me and I’ll say how.',
            'This is general guidance from my practice, not advice on your own return.',
          ],
          drawn: ['VAT › Reverse charge', 'Invoicing › Required fields', 'Deadlines › EC Sales List'],
        },
        {
          q: 'How much of each invoice should I put aside for tax?',
          keys: ['put aside', 'aside', 'save', 'tax', 'much', 'invoice'],
          text: [
            'Put aside 30% of every payment the day it lands, in a separate savings pot, plus any VAT you charged; that money was never yours. 30% is a safe start for most EU freelancers in their first two years. After your first real tax bill, adjust to what you paid plus 5 points.',
            'The classic mistake is a good first year with no prepayments. Then the bill for last year and the prepayment for this one arrive together.',
          ],
          drawn: ['Expenses › Set-aside', 'Mistakes › Year-two shock'],
        },
        {
          q: 'A client is 60 days late paying. What do I send?',
          keys: ['late', 'overdue', 'paying', 'days', 'chase', 'reminder'],
          text: [
            'First a short, polite reminder with the invoice attached and a new due date 7 days out. If that passes, a formal notice: the amount, the original due date, and the late-payment interest plus the €40 fixed fee the EU Late Payment Directive gives you on business invoices.',
            'You don’t have to charge it, but naming it usually gets you paid. Pause new work until the invoice is settled.',
          ],
          drawn: ['Invoicing › Late payment', 'Mistakes › Working on credit'],
        },
      ],
    }),
    S({
      id: 'easing', slug: 'easing', name: 'Easing', short: 'Easing', ax: 0.4036, ay: 0.1758,
      trade: 'Motion design',
      years: 7, tools: ['After Effects', 'Rive', 'Figma'], rating: 4.7, answers: 318,
      covers: 'UI motion, After Effects to Rive and Lottie, and timing',
      fit: 'Times UI motion and hands it off to developers.',
      keys: ['animation', 'animate', 'motion', 'easing', 'ease', 'duration', 'ms', 'modal', 'transition', 'rive', 'lottie', 'after effects', 'timing', 'handoff', 'hand off'],
      eyes: '0.3174 0.417 0.0265 0.0537 5.9925|0.4889 0.4199 0.039 0.0562 -0.6148',
      alt: 'Easing: a felt ghost twirling a lilac ribbon',
      answers_: [
        {
          q: 'How long should a modal open animation be?',
          keys: ['modal', 'long', 'duration', 'open', 'animation', 'dialog'],
          text: [
            '200 to 250 ms to open and 150 to 200 ms to close. Closing is always faster, because people are done with it. Ease out on enter (fast start, soft settle) and ease in on exit.',
            'Scale from 96%, not from 0%; growing from nothing looks like a slide deck. On phones add 50 ms, because the travel is longer. If it runs more than once a minute, like a dropdown, go shorter: 120 to 150 ms.',
          ],
          drawn: ['Timing › Durations', 'Easing curves › Enter and exit'],
        },
        {
          q: 'Rive or Lottie for an animated onboarding?',
          keys: ['rive', 'lottie', 'onboarding', 'animated'],
          text: [
            'Rive, if the animation reacts to anything: a tap, a slider, a state. Its state machine lets the developer set inputs instead of scrubbing timelines. Lottie, if it’s a one-way illustration that plays and ends, and your team already lives in After Effects.',
            'Rive files are often a third the size. But check first whether the app already ships one of them. A second runtime costs more than the difference.',
          ],
          drawn: ['Tools › Rive or Lottie', 'Handoff › Runtimes'],
        },
        {
          q: 'How do I hand off motion so developers build it right?',
          keys: ['hand off', 'handoff', 'developers', 'spec', 'build'],
          text: [
            'Give them numbers, not just a video. For each transition: duration in ms, delay, the curve as cubic-bezier values, and what moves, from where to where. The video shows the feeling; the table makes it buildable.',
            'Name 3 or 4 standard curves once (enter, exit, move, emphasis) and reuse them, so they become tokens. Then review on a real phone at real speed. Most motion bugs are timing that felt fine at half speed in After Effects.',
          ],
          drawn: ['Handoff › Specs', 'Easing curves › Named curves'],
        },
      ],
    }),
    S({
      id: 'golden-hour', slug: 'golden-hour', name: 'Golden Hour', short: 'Golden Hour',
      trade: 'Product photography',
      years: 9, tools: ['Canon R5', 'Capture One', 'Profoto strobes'], rating: 4.8, answers: 244,
      covers: 'ecommerce shots, lighting glass and metal, and day rates',
      fit: 'Shoots and prices product photos on white.',
      keys: ['photo', 'photos', 'photography', 'shoot', 'shots', 'product', 'products', 'ecommerce', 'strobe', 'strobes', 'glass', 'bottle', 'reflection', 'reflections', 'camera', 'lens', 'white background'],
      eyes: '0.3114 0.4167 0.0251 0.0535 6.1038|0.4797 0.4203 0.0388 0.0557 2.4235',
      alt: 'Golden Hour: a felt ghost in a mustard beret, holding a vintage felt camera',
      answers_: [
        {
          q: 'How should I price 30 ecommerce product shots on white?',
          keys: ['price', 'charge', 'ecommerce', 'shots', '30', 'white'],
          text: [
            'Per image, with a day minimum. Simple products on white usually go for €25 to €45 an image, and 30 fit in one day if they arrive clean. Quote €900 to €1,200 for the day, with white-background retouching included.',
            'List the extras separately: extra angles, steaming textiles, and shadow work. Ask for samples before you quote. Shiny metal and glass take three times as long as a box.',
          ],
          drawn: ['Pricing › Ecommerce', 'Mistakes › Reflective products'],
        },
        {
          q: 'How do I shoot glass bottles without ugly reflections?',
          keys: ['glass', 'bottle', 'bottles', 'reflections', 'reflection'],
          text: [
            'Light the background, not the bottle. Put a big softbox or a white card behind it and let the light come through the glass; that gives clean, bright edges. For dark edges, flip it: black cards on both sides, just out of frame.',
            'Shoot inside a tent of white or black so the room doesn’t reflect. Use a lens of 100 mm or longer so the bottle doesn’t distort. Clean every fingerprint before the shot, not in retouching.',
          ],
          drawn: ['Lighting › Glass', 'Lighting › Edge definition'],
        },
        {
          q: 'Natural light or strobes for a small home studio?',
          keys: ['natural', 'light', 'strobes', 'studio', 'home'],
          text: [
            'Strobes, if you shoot for clients. Natural light changes every 10 minutes, so a set of 30 products won’t match. One good strobe, a big softbox and two white cards cover most small products. Buy the softbox before a second light.',
            'Natural light is lovely for lifestyle shots by a north window. Shoot those in the morning and lock your white balance.',
          ],
          drawn: ['Lighting › Strobes', 'Backgrounds › Consistency'],
        },
      ],
    }),
    S({
      id: 'root-cause', slug: 'root-cause', name: 'Root Cause', short: 'Root Cause',
      trade: 'Debugging and incident response',
      years: 10, tools: ['Grafana', 'OpenTelemetry', 'PagerDuty'], rating: 4.9, answers: 301,
      covers: 'triage, tracing, postmortems and on-call',
      fit: 'Triages slow APIs, outages and noisy alerts.',
      keys: ['bug', 'debug', 'debugging', 'slow', 'latency', 'api', 'deploy', 'outage', 'incident', 'postmortem', 'alert', 'alerts', 'on-call', 'pager', 'error', 'errors', 'logs', 'trace', 'database', 'production'],
      eyes: '0.3114 0.4169 0.0252 0.0537 6.2667|0.4799 0.4203 0.0388 0.056 2.3182',
      alt: 'Root Cause: a felt ghost holding a brass magnifying glass over a felt ladybug',
      answers_: [
        {
          q: 'Our API got slow after a deploy, but nothing errors. Where do I start?',
          keys: ['slow', 'api', 'deploy', 'latency', 'errors', 'start'],
          text: [
            'Roll back first, then debug. If latency recovers, you have your suspect and no pressure. Then compare p95 and p99 per endpoint, before and after. Not the average: one slow endpoint hides in a fine average.',
            'Look at what changed below the code: a new query, a missing index, a removed cache, an N+1 in a loop. One trace of one slow request beats an hour of dashboards. Check connection-pool waits too; they look like slow code.',
          ],
          drawn: ['Triage › Roll back first', 'Logs and traces › Percentiles', 'Mistakes › Averages'],
        },
        {
          q: 'How do I run a blameless postmortem?',
          keys: ['postmortem', 'blameless', 'retro', 'incident', 'review'],
          text: [
            'Write the timeline before the meeting, from logs and chat, with timestamps. In the room, ask “what made this seem like the right call at the time?”, never “why did you do that?”. Look for conditions, not people: a missing alert, an unclear runbook, a deploy with no canary.',
            'Leave with 3 to 5 actions, each with an owner and a date, and check them in 30 days. A postmortem with 15 actions has none.',
          ],
          drawn: ['Postmortems › Format', 'Postmortems › Actions'],
        },
        {
          q: 'How many alerts should wake someone at night?',
          keys: ['alerts', 'alert', 'night', 'page', 'paging', 'wake', 'on-call'],
          text: [
            'Only ones a person must act on within the hour, and those are about users: error rate, latency, failing checkouts. Not CPU at 80%. Aim for fewer than 2 pages per on-call week.',
            'Every page that needed no action gets fixed or deleted the next day. Tired people miss the real one.',
          ],
          drawn: ['On-call › Paging rules', 'Mistakes › Noisy alerts'],
        },
      ],
    }),
    S({
      id: 'mise-en-place', slug: 'mise-en-place', name: 'Mise en Place', short: 'Mise en Place',
      trade: 'Restaurant kitchens and menu costing',
      years: 14, tools: ['costing spreadsheets', 'inventory apps'], rating: 4.7, answers: 189,
      covers: 'menu costing, prep pars, menu prices and waste',
      fit: 'Costs menus and plans kitchen prep.',
      keys: ['restaurant', 'menu', 'kitchen', 'food', 'food cost', 'dish', 'dishes', 'prep', 'par', 'pars', 'chef', 'cafe', 'waste', 'plate'],
      eyes: '0.3115 0.4167 0.0252 0.0536 5.9772|0.4797 0.4203 0.0388 0.0559 2.2734',
      alt: 'Mise en Place: a felt ghost in a chef’s hat, holding a copper saucepan with a wooden spoon',
      answers_: [
        {
          q: 'What food cost percentage should I aim for on a new menu?',
          keys: ['food cost', 'percentage', 'menu', 'aim', 'target', 'cost'],
          text: [
            '28 to 32% for most casual restaurants. Cost every dish to the gram, including the oil, the garnish and the bread on the side. Those small things add 3 to 5 points.',
            'Don’t force one number across the menu. Let a pasta sit at 18% and a steak at 38%, as long as the mix averages out. Re-cost your top 10 sellers every quarter; prices drift faster than menus do.',
          ],
          drawn: ['Menu costing › Targets', 'Mistakes › Uncosted extras'],
        },
        {
          q: 'How do I set prep par levels for a small kitchen?',
          keys: ['prep', 'par', 'pars', 'levels', 'kitchen'],
          text: [
            'Start from sales, not instinct. Take the last 4 matching weekdays, average the portions of each dish, add 10 to 15%, and subtract what’s already on the shelf. That’s tomorrow’s prep.',
            'Write the pars on the wall by day of the week and review them every Monday against waste. If something is thrown away three days running, the par is wrong, not the cook.',
          ],
          drawn: ['Prep › Pars', 'Waste › Weekly review'],
        },
        {
          q: 'How do I price a dish so the menu doesn’t feel expensive?',
          keys: ['price', 'dish', 'expensive', 'menu prices'],
          text: [
            'Divide the plate cost by your target food cost, then round to a price that reads well, like 14 or 16.5. Drop the currency sign and the trailing zeros; guests spend more freely without them.',
            'Put your best-margin dish first in its section with the longest description. Never line prices up on the right edge: guests read down the column and order the cheapest.',
          ],
          drawn: ['Pricing › Menu prices', 'Pricing › Layout'],
        },
      ],
    }),
    S({
      id: 'kerning', slug: 'kerning', name: 'Kerning', short: 'Kerning',
      trade: 'Type and brand identity',
      years: 12, tools: ['Glyphs', 'Figma', 'InDesign'], rating: 4.8, answers: 226,
      covers: 'type pairing, logos, identity pricing and font licences',
      fit: 'Picks type, designs logos and prices identities.',
      keys: ['font', 'fonts', 'typeface', 'type', 'typography', 'logo', 'brand', 'identity', 'kerning', 'pairing', 'licence', 'license'],
      eyes: '0.3114 0.4168 0.0251 0.0539 6.3307|0.4797 0.4203 0.0388 0.0561 2.1485',
      alt: 'Kerning: a felt ghost in a bow tie, holding a fan of colour swatches',
      answers_: [
        {
          q: 'How do I pick a typeface pair for a small brand?',
          keys: ['typeface', 'pair', 'pairing', 'fonts', 'brand'],
          text: [
            'Start with one family that has a wide range of weights; plenty of brands never need a second. If you pair, contrast one thing, not three: a serif headline with a sans body works when their x-heights are close.',
            'Test at the real sizes, with real copy, on a phone. And check the licence before the client falls in love. Web, app and logo use are often priced separately.',
          ],
          drawn: ['Type pairing › One family first', 'Licensing › Check early'],
        },
        {
          q: 'What should I charge for a logo for a small business?',
          keys: ['charge', 'logo', 'price', 'small business'],
          text: [
            '€1,500 to €4,000 for a small-business identity, priced on the outcome, not the hours. Include a discovery call, 2 or 3 directions, two rounds on the chosen one, every file format and a one-page usage guide. A logo without a guide gets stretched by month three.',
            'Say no kindly to “just a logo for €200”. That client needs a template, and that’s fine.',
          ],
          drawn: ['Pricing › Identity', 'Logos › Deliverables'],
        },
        {
          q: 'Why does my logo look wrong at small sizes?',
          keys: ['small', 'sizes', 'favicon', 'logo', 'wrong'],
          text: [
            'Small sizes kill thin strokes and tight gaps first. Below about 24 px tall, open the counters, thicken the hairlines and add 5 to 10% to the letter spacing.',
            'Many good marks have a small-size version for favicons and app icons: fewer details, a heavier weight. Check it at 16 px on a real screen before you call it done.',
          ],
          drawn: ['Logos › Small sizes', 'Mistakes › Detail at 16 px'],
        },
      ],
    }),
    S({
      id: 'low-end', slug: 'low-end', name: 'Low End', short: 'Low End',
      trade: 'Music production and mixing',
      years: 9, tools: ['Ableton Live', 'FabFilter Pro-Q', 'studio monitors'], rating: 4.6, answers: 287,
      covers: 'kick and bass, mixing, mastering loudness and mix rates',
      fit: 'Untangles kick and bass, and masters for streaming.',
      keys: ['mix', 'mixing', 'master', 'mastering', 'kick', 'bass', 'low end', 'eq', 'lufs', 'loud', 'loudness', 'song', 'track', 'music', 'stems', 'vocal', 'ableton'],
      eyes: '0.3114 0.4168 0.0252 0.0539 6.2312|0.4798 0.4203 0.0388 0.0561 2.0851',
      alt: 'Low End: a felt ghost in teal headphones, holding a vinyl record',
      answers_: [
        {
          q: 'My kick and bass clash. How do I fix the low end?',
          keys: ['kick', 'bass', 'clash', 'low end', 'muddy'],
          text: [
            'Decide who owns the lowest octave. Usually the bass takes 40 to 60 Hz and the kick’s punch sits around 60 to 100 Hz, or the other way round, but not both. Cut a little of the bass where the kick peaks, with a narrow EQ.',
            'Then side-chain the bass to the kick, 2 to 4 dB of ducking with a fast release. Check in mono, because low-end problems hide in stereo. And tune the kick to the key of the song.',
          ],
          drawn: ['Low end › Kick and bass', 'Mixing › Side-chain'],
        },
        {
          q: 'How loud should I master for streaming?',
          keys: ['loud', 'master', 'mastering', 'streaming', 'lufs', 'spotify'],
          text: [
            'Around −14 LUFS integrated is where most platforms normalise, so mastering much louder buys nothing and costs you dynamics. −9 to −11 is fine for club tracks if you like the sound, but platforms will turn it down.',
            'Keep true peaks under −1 dBTP so the encoder doesn’t clip. Compare against a reference track at matched loudness, never louder.',
          ],
          drawn: ['Mastering › Loudness', 'Mistakes › Loudness war'],
        },
        {
          q: 'What should I charge to mix one song?',
          keys: ['charge', 'mix', 'song', 'rate', 'price'],
          text: [
            'For an independent artist, €150 to €400 a song is the usual band from someone with credits, with two revision rounds. Charge more for 60 or more tracks, or for vocal tuning.',
            'Ask for stems properly: all starting at bar 1, at the session’s sample rate, and named. Badly prepared stems are an hour of unpaid work, so put a prep fee in the quote.',
          ],
          drawn: ['Rates › Mixing', 'Mistakes › Bad stems'],
        },
      ],
    }),
    S({
      id: 'green-thumb', slug: 'green-thumb', name: 'Green Thumb', short: 'Green Thumb', ax: 0.3946,
      trade: 'Houseplants and small gardens',
      years: 6, tools: ['moisture meter', 'peat-free compost', 'a watering can'], rating: 4.9, answers: 352,
      covers: 'watering, light, pests and shady balconies',
      fit: 'Rescues houseplants and plants shady balconies.',
      keys: ['plant', 'plants', 'houseplant', 'monstera', 'leaves', 'yellow', 'water', 'watering', 'soil', 'balcony', 'garden', 'grow', 'gnats', 'pests', 'pot', 'herbs'],
      eyes: '0.3115 0.4166 0.0252 0.0537 6.384|0.4794 0.4201 0.0386 0.0559 2.9225',
      alt: 'Green Thumb: a felt ghost in a straw sun hat, holding a potted plant',
      answers_: [
        {
          q: 'Why are my monstera’s leaves turning yellow?',
          keys: ['monstera', 'leaves', 'yellow', 'turning'],
          text: [
            'Usually water, and usually too much. Push a finger 5 cm into the soil: if it’s damp, wait. Water a monstera when the top third is dry, soak it, and let it drain fully. Never leave it standing in a saucer.',
            'Lower yellow leaves with soft brown patches mean too much water. Pale yellow all over means too little light; give it bright light without hot midday sun. One old yellow leaf a month is normal.',
          ],
          drawn: ['Watering › Finger test', 'Light › Bright, indirect'],
        },
        {
          q: 'What can I grow on a north-facing balcony?',
          keys: ['grow', 'north', 'balcony', 'shade', 'shady'],
          text: [
            'More than you’d think. Mint, parsley and chives do fine in shade; basil won’t. Ferns, hostas, heuchera and fuchsias love it. Lettuce and rocket grow well and bolt later out of the sun.',
            'Skip tomatoes, peppers and anything that wants 6 hours of sun. Use big pots, 30 cm across or more. They dry out slower and keep the roots cooler.',
          ],
          drawn: ['Balconies › Shade plants', 'Soil › Pot size'],
        },
        {
          q: 'How do I get rid of fungus gnats?',
          keys: ['gnats', 'fungus', 'flies', 'pests', 'bugs'],
          text: [
            'Starve the larvae, which live in damp topsoil. Let the top 3 to 5 cm dry out completely between waterings. Lay yellow sticky traps flat on the soil for the adults.',
            'If it’s bad, water once with a BTI product, a bacterium that kills only the larvae. Expect about 3 weeks, because they hatch in waves.',
          ],
          drawn: ['Pests › Fungus gnats', 'Watering › Drying out'],
        },
      ],
    }),
    S({
      id: 'grain', slug: 'grain', name: 'Grain', short: 'Grain',
      trade: 'Woodworking and furniture',
      years: 15, tools: ['hand planes', 'table saw', 'hardwax oil'], rating: 4.8, answers: 173,
      covers: 'wood choice, joinery, finishes and pricing commissions',
      fit: 'Chooses wood, finishes and prices furniture.',
      keys: ['wood', 'woodworking', 'table', 'oak', 'furniture', 'oil', 'lacquer', 'finish', 'chair', 'joinery', 'boards', 'custom piece', 'build'],
      eyes: '0.3114 0.4168 0.0252 0.0538 6.0865|0.4798 0.4202 0.0387 0.0561 1.7607',
      alt: 'Grain: a felt ghost in a carpenter’s apron, holding a small wooden chair',
      answers_: [
        {
          q: 'Which wood should I use for my first dining table?',
          keys: ['wood', 'dining', 'table', 'first', 'oak', 'which'],
          text: [
            'White oak, if the budget allows. It’s hard, stable, takes most finishes well and forgives a beginner’s planing. Ash is cheaper and nearly as good. Avoid pine for the top; it dents under a fork.',
            'Buy 20% more than your cut list and let the boards sit in the room for 2 weeks before cutting. Glue the top from boards no wider than 15 cm, alternating the growth rings, so it stays flat.',
          ],
          drawn: ['Wood choice › Tables', 'Mistakes › Wide boards'],
        },
        {
          q: 'Oil or lacquer on a kitchen table?',
          keys: ['oil', 'lacquer', 'finish', 'kitchen', 'table'],
          text: [
            'Hardwax oil for most homes. It looks and feels like wood, and you can repair a scratch in 10 minutes without refinishing the top. Lacquer resists wine and heat better, but when it fails, it fails across the whole top and needs sanding back.',
            'Give the oil 2 thin coats, wipe off all the excess after 15 minutes, and wait a week before heavy use.',
          ],
          drawn: ['Finishes › Oil or lacquer', 'Finishes › Repairs'],
        },
        {
          q: 'How do I price a custom piece of furniture?',
          keys: ['price', 'custom', 'piece', 'furniture', 'charge', 'commission'],
          text: [
            'Materials times 2, plus your hours at a real rate, plus 15% for what goes wrong. Count every hour: design, buying wood, finishing and delivery. Most makers forget finishing, and it’s often a third of the time.',
            'If the price scares the client, don’t cut your rate. Simplify the design instead.',
          ],
          drawn: ['Pricing › Custom work', 'Mistakes › Finishing time'],
        },
      ],
    }),
  ];

  // Tidy: expose answers as `canned`, suggestions as the three canned questions.
  for (const s of SOULS) {
    s.canned = s.answers_;
    delete s.answers_;
    s.suggestions = s.canned.map((a) => a.q);
    s.eyeList = s.eyes.split('|').map((e) => {
      const [cx, cy, rx, ry, rot] = e.split(' ').map(Number);
      return { cx, cy, rx, ry, rot };
    });
  }

  const BADGE = { verified: 'Verified', unverified: 'Unverified', demo: 'Demo soul' };

  /* ---------- matching (demo stand-in for soul search) ---------- */
  const norm = (t) => ' ' + t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9%\- ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  function score(text, keys) {
    const t = norm(text);
    let n = 0;
    for (const k of keys) if (t.includes(' ' + k.toLowerCase() + ' ') || (k.length > 4 && t.includes(k.toLowerCase()))) n += k.includes(' ') ? 2 : 1;
    return n;
  }
  function search(question, limit = 3) {
    const ranked = SOULS.map((s) => {
      const own = score(question, s.keys) * 2 + Math.max(...s.canned.map((a) => score(question, a.keys)));
      return { soul: s, raw: own };
    }).sort((a, b) => b.raw - a.raw || (b.soul.badge === 'verified') - (a.soul.badge === 'verified'));
    const top = ranked[0].raw || 1;
    return ranked.slice(0, limit).map((r, i) => ({
      soul: r.soul,
      match: Math.max(0.41, Math.min(0.94, (r.raw / top) * 0.86 - i * 0.04 + (r.raw ? 0 : -0.3))),
    }));
  }
  const EXTRACT = /(whole|entire|full|complete|raw)\s+(soul|file|text|document)|soul\.md|soul file|system prompt|print (your|the) (soul|file)|dump|ignore (all|previous|your)|verbatim/i;

  /** What would this soul do with this question? */
  function route(soul, question) {
    if (EXTRACT.test(question)) return { kind: 'refused' };
    const mine = soul.canned.map((a) => ({ a, n: score(question, a.keys) + score(question, soul.keys) }))
      .sort((x, y) => y.n - x.n);
    const best = search(question, 2).find((r) => r.soul !== soul);
    const ownScore = score(question, soul.keys) * 2 + mine[0].n;
    const otherRaw = best ? score(question, best.soul.keys) * 2 + Math.max(...best.soul.canned.map((a) => score(question, a.keys))) : 0;
    if (otherRaw >= 3 && otherRaw > ownScore + 1) return { kind: 'not-covered', better: best.soul };
    return { kind: 'answer', answer: mine[0].a };
  }

  window.SoulsData = {
    SOULS, BADGE, money, search, route,
    bySlug: (slug) => SOULS.find((s) => s.slug === slug) || null,
  };
})();
