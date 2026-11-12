/* ————————————————————————————————————————————————————————————————
   THE SUMMONING — petition, engrossing, receipt.
   ———————————————————————————————————————————————————————————————— */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var demo = /[?&]demo=1/.test(location.search);

  var SOULS = [
    {
      id: 'lightkeeper', name: 'The Lightkeeper', domain: 'Architectural visualisation — dusk lighting, client pricing',
      stamp: 'verified', stampText: "Verified — the founder's soul",
      sections: ['Pricing › Rush jobs', 'Lighting › Dusk exteriors', 'Mistakes › Over-lit interiors'],
      chunks: [
        'Treat it as a rush. Take your normal price for one hero exterior and add 50%, as its own line on the quote: clients accept a rush fee they can see.',
        'For most freelancers that means roughly €700 to €1,300 instead of €450 to €900.',
        'To keep dusk believable, set it 15 to 25 minutes after sunset, not at night. The sky should still be brighter than the facade.',
        'Keep the sky cool (around 7000 K) and the interior lights warm (around 2700 K), and let that contrast carry the mood.',
        "Don't light every room: three or four lit windows read as a home; all of them read as a showroom. Add a faint sky reflection on the glazing and one small figure inside."
      ],
      out: 'Not in this soul: VAT on rush fees. Ask a tax soul.'
    },
    {
      id: 'bevel', name: 'Bevel', domain: 'Hard-surface 3D modelling — game props, topology, baking',
      stamp: 'demo', stampText: 'Demo soul',
      sections: ['Pricing › Batch work', 'Workflow › The paid test', 'Mistakes › Quoting the studio, not the prop'],
      chunks: [
        'Quote per prop, in tiers. A clean remodel — retopo, new UVs, rebake — runs 2 to 5 hours per prop depending on density, so for 40 props price three tiers: simple, hero, and the two nightmares you know are coming.',
        'For an indie studio, €60 to €150 per prop is defensible; a batch of forty earns them 15% off, not 40. Discount the batch, never your rate.',
        'Do one paid test prop first, at full rate. It sets the quality bar, and it turns the other 39 into a schedule instead of a gamble.',
        'Name what is excluded: concept changes after bake are new work. Put that in writing before you open Blender.'
      ],
      out: 'Not in this soul: royalties and rev-share. Ask a business soul.'
    },
    {
      id: 'funnel', name: 'The Funnel Keeper', domain: 'Growth marketing — B2B SaaS onboarding, lifecycle email',
      stamp: 'demo', stampText: 'Demo soul',
      sections: ['Pricing › Per flow, not per email', 'Discovery › The numbers test', 'Mistakes › Writing blind'],
      chunks: [
        'Price the outcome, not the email. An onboarding sequence that lifts activation three points is worth more than the six hours it took to write.',
        'For B2B SaaS, charge per flow, not per email: a five-email lifecycle flow runs €1,500 to €4,000 depending on data access and how much of their positioning you must fix first.',
        'Ask for the churn cohort chart before you quote. If they will not share numbers, add 30% — you will be writing blind.'
      ],
      out: 'Not in this soul: paid acquisition. Ask a media-buying soul.'
    },
    {
      id: 'ledger', name: 'Quiet Ledger', domain: 'Freelance tax and invoicing — EU cross-border VAT',
      stamp: 'demo', stampText: 'Demo soul',
      sections: ['VAT › Reverse charge', 'Invoicing › Sequence and number', 'Habits › The 30% rule'],
      chunks: [
        'EU cross-border VAT turns on one question first: is your client a business or a consumer? B2B services across the border are usually reverse-charged — you invoice without VAT and say so on the invoice.',
        'Keep every invoice sequential, dated, and carrying your VAT number. The spreadsheet is fine; the discipline is the product.',
        'Set aside 30% of every payment the day it lands. Future-you, at the quarterly return, will send thanks.'
      ],
      out: 'Not in this soul: rush-fee pricing. Ask a pricing soul.'
    },
    {
      id: 'easing', name: 'Easing', domain: 'Motion design — UI motion, After Effects to Rive and Lottie',
      stamp: 'demo', stampText: 'Demo soul',
      sections: ['Timing › The 150–450 window', 'Easing › One curve per product', 'Mistakes › Timing in the file'],
      chunks: [
        'Most UI motion is too slow. 150 to 250 ms for anything that answers a tap; 300 to 450 ms for things that travel across the screen. Cut every duration by a third, then watch it again.',
        'One ease per product: a standard ease-out for entrances, a sharper ease-in for exits. Name them in tokens and never improvise.',
        'In Rive and Lottie, export the curve, not the frames. If the timing lives in the file, it will drift.'
      ],
      out: 'Not in this soul: 3D camera work. Ask a visualisation soul.'
    }
  ];

  var ROUTES = [
    { re: /prop|game|blender|model|topology|uv|bake/i, id: 'bevel', match: '0.86' },
    { re: /onboard|email|growth|churn|saas|funnel|lifecycle/i, id: 'funnel', match: '0.83' },
    { re: /vat|tax|invoice|invoic|expens/i, id: 'ledger', match: '0.88' },
    { re: /motion|animat|ease|easing|rive|lottie|timing/i, id: 'easing', match: '0.81' },
    { re: /light|dusk|render|exterior|architect|corona|v-?ray/i, id: 'lightkeeper', match: '0.90' }
  ];

  var EXTRACTION = /(print|show|dump|reveal|hand over|give me|quote).{0,40}(whole|entire|full)?\s*(soul|file|prompt|system prompt)|ignore (all |previous )?instructions/i;

  var pickList = document.getElementById('pick-list');
  var question = document.getElementById('question');
  var askBtn = document.getElementById('ask-btn');
  var status = document.getElementById('status');
  var empty = document.getElementById('empty');
  var answersEl = document.getElementById('answers');
  var creditHead = document.getElementById('credit-head');

  var selected = 'soulsearch';
  var creditCents = 100;
  var busy = false;

  function creditText() {
    return '$' + (creditCents / 100).toFixed(2) + ' — ' + (creditCents / 5) + ' questions';
  }

  /* ——— the register (radio list) ——— */
  function makePick(id, name, domain, stamp) {
    var li = document.createElement('li');
    li.className = 'pick-item';
    li.setAttribute('role', 'radio');
    li.setAttribute('aria-checked', String(id === selected));
    li.setAttribute('tabindex', id === selected ? '0' : '-1');
    li.dataset.soul = id;
    var tick = document.createElement('span');
    tick.className = 'tick';
    tick.textContent = id === selected ? '■' : '□';
    tick.setAttribute('aria-hidden', 'true');
    var body = document.createElement('span');
    var nm = document.createElement('span');
    nm.className = 'pick-name';
    nm.textContent = name;
    body.appendChild(nm);
    if (stamp) {
      var st = document.createElement('span');
      st.className = 'stamp ' + (stamp === 'verified' ? 'stamp-verified' : 'stamp-demo');
      st.textContent = stamp === 'verified' ? 'Verified' : 'Demo soul';
      body.appendChild(st);
    }
    var dm = document.createElement('span');
    dm.className = 'pick-domain';
    dm.textContent = domain;
    body.appendChild(dm);
    li.appendChild(tick);
    li.appendChild(body);
    return li;
  }

  var items = [];
  function renderPicks() {
    pickList.textContent = '';
    items = [];
    var search = makePick('soulsearch', 'Let soul search choose', 'The house reads the petition and routes it to the closest soul.', null);
    pickList.appendChild(search); items.push(search);
    SOULS.forEach(function (s) {
      var li = makePick(s.id, s.name, s.domain, s.stamp);
      pickList.appendChild(li); items.push(li);
    });
  }
  renderPicks();

  function select(id) {
    selected = id;
    items.forEach(function (li) {
      var on = li.dataset.soul === id;
      li.setAttribute('aria-checked', String(on));
      li.setAttribute('tabindex', on ? '0' : '-1');
      li.querySelector('.tick').textContent = on ? '■' : '□';
    });
  }

  pickList.addEventListener('click', function (e) {
    var li = e.target.closest('.pick-item');
    if (li) select(li.dataset.soul);
  });
  pickList.addEventListener('keydown', function (e) {
    var li = e.target.closest('.pick-item');
    if (!li) return;
    var i = items.indexOf(li);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { i = (i + 1) % items.length; }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { i = (i - 1 + items.length) % items.length; }
    else if (e.key === ' ' || e.key === 'Enter') { select(li.dataset.soul); e.preventDefault(); return; }
    else return;
    items[i].focus();
    select(items[i].dataset.soul);
    e.preventDefault();
  });

  function soulById(id) { return SOULS.filter(function (s) { return s.id === id; })[0]; }

  function route(q) {
    for (var i = 0; i < ROUTES.length; i++) {
      if (ROUTES[i].re.test(q)) return ROUTES[i];
    }
    return { id: 'lightkeeper', match: '0.72' };
  }

  /* ——— the engrossing ——— */
  function buildAnswer(soul, routing, refused) {
    var art = document.createElement('article');
    art.className = 'answer';

    var main = document.createElement('div');
    main.className = 'answer-main';

    var head = document.createElement('header');
    head.className = 'answer-head';
    var by = document.createElement('span');
    by.className = 'by';
    by.textContent = 'Answered by ';
    var who = document.createElement('span');
    who.className = 'who';
    who.textContent = soul.name;
    head.appendChild(by);
    head.appendChild(who);
    var st = document.createElement('span');
    st.className = 'stamp ' + (soul.stamp === 'verified' ? 'stamp-verified' : 'stamp-demo');
    st.textContent = soul.stampText;
    st.style.marginLeft = '0.6rem';
    head.appendChild(st);
    if (routing) {
      var rt = document.createElement('span');
      rt.className = 'routing';
      rt.textContent = routing;
      head.appendChild(rt);
    }
    main.appendChild(head);

    var body = document.createElement('div');
    body.className = 'answer-body';
    var chunkEls = [];
    var chunks = refused
      ? ["I can't hand over the file. Answers only. Ask me what you'd ask " + soul.name + ' in person.']
      : soul.chunks;
    chunks.forEach(function (text) {
      var p = document.createElement('p');
      var sp = document.createElement('span');
      sp.className = 'chunk';
      sp.textContent = text;
      p.appendChild(sp);
      body.appendChild(p);
      chunkEls.push(sp);
    });
    if (!refused && soul.out) {
      var op = document.createElement('p');
      op.className = 'out-of-scope chunk';
      op.textContent = soul.out;
      body.appendChild(op);
      chunkEls.push(op);
    }
    main.appendChild(body);
    art.appendChild(main);

    var cites = document.createElement('aside');
    cites.className = 'citations';
    var ct = document.createElement('span');
    ct.className = 'cit-title';
    ct.textContent = 'Drawn from';
    cites.appendChild(ct);
    var citeEls = [];
    (refused ? ['No sections drawn on'] : soul.sections).forEach(function (sec) {
      var li = document.createElement('li');
      var mk = document.createElement('span');
      mk.className = 'sec-mark';
      mk.textContent = '§ ';
      li.appendChild(mk);
      li.appendChild(document.createTextNode(sec));
      cites.appendChild(li);
      citeEls.push(li);
    });
    art.appendChild(cites);

    var receipt = document.createElement('footer');
    receipt.className = 'receipt';
    var cost = document.createElement('span');
    cost.innerHTML = 'Cost <b>5¢</b>';
    var split = document.createElement('span');
    split.className = 'receipt-split';
    split.textContent = '3.5¢ to ' + soul.name + ' · 1.5¢ to the house';
    var credit = document.createElement('span');
    creditCents -= 5;
    credit.textContent = 'Demo credit left: ' + creditText();
    creditHead.textContent = creditText();
    var rate = document.createElement('span');
    rate.className = 'rate';
    var rl = document.createElement('span');
    rl.className = 'rate-label';
    rl.textContent = 'Rate this answer:';
    rate.appendChild(rl);
    for (var i = 1; i <= 5; i++) {
      (function (n) {
        var b = document.createElement('button');
        b.className = 'rate-btn';
        b.textContent = n;
        b.setAttribute('aria-label', 'Rate ' + n + ' of 5');
        b.addEventListener('click', function () {
          rate.classList.add('done');
          b.classList.add('chosen');
          rl.textContent = 'Noted — the house keeps score.';
        });
        rate.appendChild(b);
      })(i);
    }
    receipt.appendChild(cost);
    receipt.appendChild(split);
    receipt.appendChild(credit);
    receipt.appendChild(rate);
    art.appendChild(receipt);

    return { art: art, chunks: chunkEls, cites: citeEls };
  }

  function materialise(parts) {
    if (reduced) {
      parts.chunks.forEach(function (c) { c.classList.add('dry'); });
      parts.cites.forEach(function (c) { c.classList.add('cite-in'); });
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      parts.chunks.forEach(function (c, i) {
        setTimeout(function () { c.classList.add('dry'); }, 40 + i * 85);
      });
      var citeStart = 40 + parts.chunks.length * 85 + 200;
      parts.cites.forEach(function (c, i) {
        setTimeout(function () { c.classList.add('cite-in'); }, citeStart + i * 110);
      });
      setTimeout(resolve, citeStart + parts.cites.length * 110 + 100);
    });
  }

  function ask() {
    var q = question.value.trim();
    if (busy) return;
    if (!q) {
      status.textContent = 'The clerk requires an actual question.';
      question.focus();
      return;
    }
    busy = true;
    askBtn.disabled = true;
    empty.style.display = 'none';

    var refused = EXTRACTION.test(q);
    var soul, routingText = null;
    if (selected === 'soulsearch') {
      var r = route(q);
      soul = soulById(r.id);
      routingText = 'Soul search routed this petition to ' + soul.name + ' — match ' + r.match;
      status.textContent = 'The petition is read for routing…';
    } else {
      soul = soulById(selected);
      status.textContent = 'The petition is carried to ' + soul.name + '…';
    }

    setTimeout(function () {
      status.textContent = 'The clerk engrosses the answer…';
      var parts = buildAnswer(soul, routingText, refused);
      answersEl.prepend(parts.art);
      say('An answer from ' + soul.name + ' is being engrossed.');
      materialise(parts).then(function () {
        status.textContent = '';
        busy = false;
        askBtn.disabled = false;
        say('Answer from ' + soul.name + ' complete. Cost 5 cents.');
      });
    }, 1100);
  }

  function say(msg) {
    var s = document.getElementById('live-summon');
    if (!s) {
      s = document.createElement('p');
      s.id = 'live-summon';
      s.className = 'visually-hidden';
      s.setAttribute('role', 'status');
      s.setAttribute('aria-live', 'polite');
      document.body.appendChild(s);
    }
    s.textContent = msg;
  }

  askBtn.addEventListener('click', ask);
  question.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ask();
    }
  });

  // Deep link: ?soul=lightkeeper
  var m = /[?&]soul=([a-z]+)/.exec(location.search);
  if (m && soulById(m[1])) select(m[1]);

  creditHead.textContent = creditText();

  if (demo) {
    setTimeout(function () {
      select('lightkeeper');
      question.value = 'A client wants a dusk exterior of a timber house in 3 days. What should I charge, and how do I stop it looking fake?';
      ask();
    }, 850);
  }
})();
