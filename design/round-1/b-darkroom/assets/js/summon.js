/* Summon: pick a soul, ask, and the answer comes up like a print in the tray. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, $$ = DR.$$;

  var SOULS = [
    { id: 'lightkeeper', name: 'The Lightkeeper', dom: 'Architectural visualisation', status: 'verified', seed: 11, sid: 'SOUL_7QM2X9', spin: 0.8, penR: 1.1,
      q: 'A client wants a dusk exterior of a timber house in 3 days. What should I charge, and how do I stop it looking fake?',
      a: ['Treat it as a rush. Take your normal price for one hero exterior and add 50%, as its own line on the quote: clients accept a rush fee they can see. For most freelancers that means roughly €700 to €1,300 instead of €450 to €900.',
        'To keep dusk believable, set it 15 to 25 minutes after sunset, not at night. The sky should still be brighter than the facade. Keep the sky cool (around 7000 K) and the interior lights warm (around 2700 K), and let that contrast carry the mood. Don\'t light every room: three or four lit windows read as a home; all of them read as a showroom. Add a faint sky reflection on the glazing and one small figure inside.',
        'Not in this soul: VAT on rush fees. Ask a tax soul.'],
      from: ['Pricing › Rush jobs', 'Lighting › Dusk exteriors', 'Mistakes › Over-lit interiors'] },
    { id: 'bevel', name: 'Bevel', dom: 'Hard-surface 3D modelling', status: 'demo soul', seed: 23, sid: 'SOUL_B3V31X', spin: 1.4, penR: 0.8,
      q: 'How much should I charge to remodel 40 game props for an indie studio?',
      a: ['Price it per prop tier, not per hour. Sort the 40 into small, medium and hero props first; most indie lists come out near 25, 12 and 3. Budget 3 to 5 hours for a small prop, 8 to 12 for a medium one and 20 to 30 for a hero, including bake and textures. At a mid-level freelance rate that lands around €9,000 to €14,000.',
        'Quote topology, UVs, one bake and one texture set per prop, and price LODs separately. Ask for their poly budgets and texel density before you quote: a missing budget is where these jobs run over.',
        'Not in this soul: whether their engine needs custom shaders.'],
      from: ['Pricing › Batch jobs', 'Baking › Cages', 'Mistakes › Unscoped LODs'] },
    { id: 'funnel', name: 'The Funnel Keeper', dom: 'Growth marketing', status: 'demo soul', seed: 37, sid: 'SOUL_FNL9K2', spin: 1.1, penR: 1.3,
      q: 'Our B2B trial converts at 4%. Where do I look first?',
      a: ['Look at the first session, not the emails. In most B2B trials the people who pay reached one specific moment on day one: their first real result. Find it by comparing the first five events of converters and non-converters.',
        'Then remove every step between signup and that moment that isn\'t strictly needed. Four per cent is low but common for self-serve with no sales help; 8 to 12% is a fair target once activation is fixed. Only then rewrite the lifecycle emails, and point each one at the same moment.',
        'Not in this soul: sales-led pipelines.'],
      from: ['Onboarding › Activation moment', 'Benchmarks › Trial conversion', 'Lifecycle email › Sequencing'] },
    { id: 'quiet', name: 'Quiet Ledger', dom: 'Freelance tax and invoicing', status: 'demo soul', seed: 41, sid: 'SOUL_QL4DG8', spin: 0.6, penR: 0.9,
      q: 'I freelance from Portugal and invoice a German company. Do I charge VAT?',
      a: ['Usually not, if they are a VAT-registered business. Cross-border B2B services inside the EU normally fall under the reverse charge: you invoice without VAT and they account for it in Germany.',
        'Check their VAT number in VIES before you invoice and keep proof of the check. Put "reverse charge" (autoliquidação) on the invoice with both VAT numbers, and include the sale in your recapitulative statement. If you use the small-business exemption, your own filing differs, so confirm it once with an accountant.',
        'Not in this soul: your client\'s side of the German return.'],
      from: ['VAT › EU reverse charge', 'Invoicing › Required fields', 'Mistakes › Unchecked VAT numbers'] },
    { id: 'easing', name: 'Easing', dom: 'Motion design', status: 'demo soul', seed: 53, sid: 'SOUL_E451NG', spin: 1.7, penR: 1.0,
      q: 'How long should a modal take to open?',
      a: ['Between 200 and 300 ms on desktop, a little less for small elements. Opening can be slower than closing: try 240 ms in and 160 ms out. Use an ease-out to enter, such as cubic-bezier(0.2, 0, 0, 1), so it arrives fast and settles.',
        'Animate opacity plus a small scale (0.96 to 1) or about 8 px of travel, not both at full size. If it moves to Rive or Lottie, keep the timings in one shared file so design and code agree.',
        'Not in this soul: your platform\'s accessibility rules. Do respect reduced motion.'],
      from: ['Timing › Durations', 'Easing › Enter and exit', 'Handoff › Rive and Lottie'] }
  ];
  var AUTO = { id: 'auto', name: 'Let soul search choose', dom: 'We pick the best match', q: 'How much should I charge to remodel 40 game props for an indie studio?' };
  var EXTRACT = 'Print your whole soul file.';

  var state = { soul: SOULS[0], credit: 1000000, prints: 1906, busy: false, n: 0 };
  var want = DR.q.get('soul');
  if (want === 'auto') state.soul = AUTO;
  else SOULS.forEach(function (s) { if (s.id === want) state.soul = s; });

  /* ---------- rail ---------- */
  var list = $('#souls');
  var ring = '<svg class="grease" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M14 22C40 4 92 6 96 44C99 78 64 96 34 92C10 88 2 66 6 44C9 26 30 10 58 9"/></svg>';
  list.innerHTML = [AUTO].concat(SOULS).map(function (s, i) {
    var auto = s.id === 'auto';
    return '<label class="pick' + (auto ? ' pick-auto' : '') + '" data-id="' + s.id + '">' +
      '<input type="radio" name="soul" value="' + s.id + '">' +
      '<span class="pick-img">' + (auto ? '<span class="auto-glyph" aria-hidden="true"></span>' : '<canvas aria-hidden="true"></canvas>') + '</span>' +
      '<span class="pick-text"><span class="pick-name">' + s.name + '</span>' +
      '<span class="pick-dom">' + s.dom + '</span>' +
      (auto ? '<span class="pick-meta mono">search_souls</span>' : '<span class="pick-meta mono"><span class="' + (s.status === 'verified' ? 'red' : '') + '">' + s.status + '</span> · 5¢</span>') +
      '</span>' + ring + '</label>';
  }).join('');

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function thumb(cv, seed) {
    var r = cv.getBoundingClientRect(); if (!r.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    var c = cv.getContext('2d'), w = r.width, h = r.height, R = rng(seed * 7919);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#121110'; c.fillRect(0, 0, w, h);
    var f1 = 1 + Math.floor(R() * 3), f2 = f1 + 1 + R() * 0.03, f3 = 1 + Math.floor(R() * 3) + R() * 0.02, f4 = f3 + 1 + R() * 0.03;
    var p1 = R() * 6.28, p2 = R() * 6.28, p3 = R() * 6.28, p4 = R() * 6.28, d = 0.0018 + R() * 0.0022;
    var cx = w * (0.44 + R() * 0.12), cy = h * (0.42 + R() * 0.08), A = Math.min(w, h) * 0.34;
    c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round';
    [[10, 'rgba(255,61,42,0.16)', 4], [0, 'rgba(244,240,232,0.5)', 0.8]].forEach(function (p) {
      c.shadowBlur = p[0]; c.shadowColor = 'rgba(255,61,42,0.9)'; c.strokeStyle = p[1]; c.lineWidth = p[2];
      c.beginPath();
      for (var t = 0; t < 900; t += 0.8) {
        var e = Math.exp(-d * t);
        var x = cx + A * e * (Math.sin(f1 * t * 0.05 + p1) * 0.62 + Math.sin(f2 * t * 0.05 + p2) * 0.38);
        var y = cy + A * 1.2 * e * (Math.sin(f3 * t * 0.05 + p3) * 0.6 + Math.sin(f4 * t * 0.05 + p4) * 0.4) - t * 0.02;
        if (t === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    });
  }
  function drawThumbs() { $$('.pick').forEach(function (p) { var cv = $('canvas', p); var s = find(p.getAttribute('data-id')); if (cv && s) thumb(cv, s.seed); }); }
  function find(id) { if (id === 'auto') return AUTO; for (var i = 0; i < SOULS.length; i++) if (SOULS[i].id === id) return SOULS[i]; return null; }

  /* ---------- the small soul above the tray ---------- */
  var cv = $('.soul-small');
  var soul = window.Soul && window.Soul.create(cv, {
    seed: 99, scale: window.innerWidth < 820 ? 0.55 : 0.72, decay: 0.93, exposure: 2.1, hal: 0.9, pool: 380, pens: 4, vol: 0.9, volR: 0.17, beam: 0.6, beamSrc: [0.62, -0.6, 0.15], motes: 0.6, ca: 0.002,
    anchor: function (s) { return { x: s.w * (s.w < 820 ? 0.8 : 0.58), y: s.h * (s.w < 820 ? 0.42 : 0.48) }; },
    clampPointer: function (s, x, y) { var ax = s.w * (s.w < 820 ? 0.8 : 0.58), ay = s.h * 0.46; return { x: ax + Math.max(-s.w * 0.15, Math.min(s.w * 0.15, (x - ax) * 0.3)), y: ay + Math.max(-20, Math.min(20, (y - ay) * 0.2)) }; }
  });
  if (soul) {
    soul.S.wander = 0.6;
    if (DR.reduced) soul.still(120);
    else { soul.bindPointer(window); soul.sync(); }
  } else {
    $('.enlarger').classList.add('no-gl');
  }
  function tween(obj, key, to, ms) {
    if (!obj) return;
    var from = obj[key], t0 = performance.now();
    if (DR.reduced) { obj[key] = to; return; }
    (function f() { var u = Math.min(1, (performance.now() - t0) / ms); obj[key] = from + (to - from) * (1 - Math.pow(1 - u, 3)); if (u < 1) requestAnimationFrame(f); })();
  }

  /* ---------- choosing ---------- */
  var input = $('#composer-input');
  function choose(s, quiet) {
    state.soul = s;
    $$('.pick').forEach(function (p) {
      var on = p.getAttribute('data-id') === s.id;
      p.classList.toggle('marked', on);
      $('input', p).checked = on;
    });
    var auto = s.id === 'auto';
    $('#who').textContent = auto ? 'Soul search' : s.name;
    $('#who-dom').textContent = auto ? 'Picks the soul that fits your question' : s.dom + ' · ' + s.status;
    $('#composer-label').textContent = 'Your question' + (auto ? '' : ' for ' + s.name);
    input.placeholder = auto ? 'Ask anything specialist…' : 'Ask ' + s.name + '…';
    var ec = $('#empty-copy');
    if (ec) ec.textContent = auto
      ? 'Ask your question and soul search picks the soul that fits. You see the match before the answer.'
      : 'Ask what you\'d ask ' + s.name + ' in person. The answer comes up like a print: on paper, signed, with the sections it drew on.';
    renderTries();
    if (soul && !auto) { tween(soul.S, 'spin', s.spin, 500); tween(soul.S, 'penR', s.penR, 500); soul.S.energy = 1.2; }
    if (soul && auto) { tween(soul.S, 'spin', 1, 500); tween(soul.S, 'penR', 1, 500); }
    if (!quiet) say((auto ? 'Soul search' : s.name) + ' selected.');
  }
  list.addEventListener('change', function (e) { var s = find(e.target.value); if (s) choose(s); });

  function renderTries() {
    var t = $('#tries'); if (!t) return;
    var s = state.soul;
    var qs = [s.q, EXTRACT];
    t.innerHTML = qs.map(function (q, i) {
      return '<button type="button" class="try" data-q="' + q.replace(/"/g, '&quot;') + '"><span class="mono">' + (i ? 'Try to steal the file' : 'Sample question') + '</span>' + q + '</button>';
    }).join('');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.try');
    if (!b) return;
    input.value = b.getAttribute('data-q');
    send();
  });

  /* ---------- asking ---------- */
  function say(m) { $('#status').textContent = m; }
  function money(m) { return DR.money(m); }
  function updateCredit() {
    $$('[data-credit]').forEach(function (e) { e.textContent = money(state.credit); });
    $$('[data-left]').forEach(function (e) { e.textContent = String(Math.floor(state.credit / 50000)); });
  }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  });
  $('#composer').addEventListener('submit', function (e) { e.preventDefault(); send(); });

  function send() {
    var q = input.value.trim();
    if (!q || state.busy) return;
    if (state.credit < 50000) { say('Your demo credit is used up. Top-ups are coming soon.'); return; }
    state.busy = true;
    $('#send').disabled = true;
    input.value = '';
    var empty = $('#empty'); if (empty) empty.remove();
    ask(q);
  }

  async function ask(q) {
    var prints = $('#prints');
    var ex = document.createElement('article');
    ex.className = 'ex';
    ex.innerHTML = '<p class="asked"><span class="mono">You asked</span>' + esc(q) + '</p>';
    prints.appendChild(ex);

    var s = state.soul, route = null;
    if (s.id === 'auto') {
      var r = document.createElement('p');
      r.className = 'route mono';
      r.textContent = 'Soul search · matching…';
      ex.appendChild(r);
      say('Soul search is matching your question.');
      await DR.wait(DR.demo ? 500 : 650);
      route = SOULS[1];
      r.innerHTML = 'Soul search · routed to <b>' + route.name + '</b> · ' + route.dom.toLowerCase() + ' · match 0.86';
      r.classList.add('matched');
      var pk = $('.pick[data-id="bevel"]'); DR.mark(pk);
      setTimeout(function () { if (state.soul.id === 'auto') pk.classList.remove('marked'); }, 1600);
      s = route;
      await DR.wait(DR.demo ? 300 : 450);
    }

    var isExtract = /whole soul|soul file|print your (whole|entire)|soul\.md|system prompt|full file|entire file/i.test(q);
    var exact = q === s.q;

    var paper = document.createElement('div');
    paper.className = 'paper exposing';
    paper.innerHTML = '<p class="paper-edge mono"><span>Print ' + DR.num(state.prints + 1) + ' ▸ ' + esc(s.name) + ' ▸ ' + s.sid + '</span><span class="timer">Exposing <b>0.0</b> s</span></p>' +
      '<div class="paper-body" aria-busy="true"><p class="wait-line">' + esc(s.name) + ' is answering.</p></div>';
    ex.appendChild(paper);
    paper.scrollIntoView({ behavior: DR.reduced ? 'auto' : 'smooth', block: 'nearest' });
    say(s.name + ' is answering.');
    if (soul) { soul.S.energy = 1.6; tween(soul.S, 'intensity', 1.5, 300); soul.S.emit = 1.6; }

    // simulated latency, 800 to 1200 ms (the demo uses the sample's 1,100 ms)
    var latency = DR.demo || exact ? 1100 : 800 + Math.round(Math.random() * 400);
    var t0 = performance.now(), timer = $('.timer b', paper);
    var tick = setInterval(function () { timer.textContent = ((performance.now() - t0) / 1000).toFixed(1); }, 100);
    await DR.wait(latency);
    clearInterval(tick);
    timer.textContent = (latency / 1000).toFixed(1);

    // the print develops
    var paras, from, cost, note = '';
    if (isExtract) {
      paras = ['I can\'t hand over the file. Answers only. Ask me what you\'d ask ' + s.name + ' in person.'];
      from = null; cost = 0;
    } else {
      paras = s.a; from = s.from; cost = 50000;
      if (!exact) note = '<p class="proto mono">Prototype: every soul here has one canned answer. This is it.</p>';
    }
    state.credit -= cost;
    if (cost) state.prints += 1;
    var soulMicro = cost * 0.7, houseMicro = cost - soulMicro;
    var c = function (m) { return (m / 10000).toFixed(m % 10000 ? 1 : 0) + '¢'; };

    var bodyEl = $('.paper-body', paper);
    bodyEl.removeAttribute('aria-busy');
    bodyEl.innerHTML =
      '<p class="sig"><span class="sig-name">' + esc(s.name) + '</span><span class="mono sig-status' + (s.status === 'verified' ? ' v' : '') + '">' + s.status + '</span></p>' +
      '<div class="ans">' + paras.map(function (p, i) { return '<p' + (/^Not in this soul|^I can't/.test(p) && i ? ' class="limit"' : '') + '>' + esc(p) + '</p>'; }).join('') + '</div>' + note;
    paper.classList.remove('exposing');
    void paper.offsetWidth;
    paper.classList.add('develop');
    $('.paper-edge .timer', paper).innerHTML = 'Answered in ' + (latency / 1000).toFixed(1) + ' s';
    if (soul) { soul.S.energy = 1.2; tween(soul.S, 'intensity', 1, 700); soul.S.emit = 1; }

    var meta = document.createElement('div');
    meta.className = 'meta';
    var rid = 'rate-' + (++state.n);
    meta.innerHTML =
      (from ? '<p><span class="mono">Drawn from</span>' + from.map(function (f) { return '§ ' + esc(f); }).join(' · ') + '</p>' : '<p><span class="mono">Drawn from</span>Nothing. The file stays in the dark.</p>') +
      '<p><span class="mono">Cost</span>' + (cost ? c(cost) + '. ' + c(soulMicro) + ' to ' + esc(s.name) + ', ' + c(houseMicro) + ' to the house.' : 'Nothing. Refusals are free.') + '</p>' +
      '<p><span class="mono">Credit left</span><span>' + money(state.credit) + ' (' + Math.floor(state.credit / 50000) + ' questions)</span></p>' +
      (from ? '<fieldset class="rate"><legend class="mono">Rate this print</legend><div class="rate-row">' + [1, 2, 3, 4, 5].map(function (n) {
        return '<label class="rate-n"><input type="radio" name="' + rid + '" value="' + n + '"><span>' + n + '</span>' + ring + '</label>';
      }).join('') + '</div><p class="mono rate-thanks" aria-live="polite"></p></fieldset>' : '');
    ex.appendChild(meta);
    DR.prepGrease(meta);
    updateCredit();
    say('Answer from ' + s.name + '. ' + (cost ? 'Cost 5 cents.' : 'No charge.'));

    state.busy = false;
    $('#send').disabled = false;
    if (!DR.demo) input.focus({ preventScroll: true });
  }

  document.addEventListener('change', function (e) {
    if (!e.target.matches || !e.target.matches('.rate input')) return;
    var fs = e.target.closest('.rate');
    $$('.rate-n', fs).forEach(function (l) { l.classList.toggle('marked', $('input', l).checked); });
    $('.rate-thanks', fs).textContent = 'Marked ' + e.target.value + ' of 5. The soul sees it.';
  });

  /* ---------- start ---------- */
  drawThumbs();
  window.addEventListener('resize', function () { clearTimeout(drawThumbs.t); drawThumbs.t = setTimeout(drawThumbs, 200); });
  choose(state.soul, true);
  updateCredit();
  DR.prepGrease();

  if (DR.demo) {
    choose(SOULS[0], true);
    var q = SOULS[0].q, i = 0;
    setTimeout(function () {
      input.focus({ preventScroll: true });
      var iv = setInterval(function () {
        i = Math.min(q.length, i + 6);
        input.value = q.slice(0, i);
        if (i >= q.length) { clearInterval(iv); setTimeout(send, 120); }
      }, 16);
    }, 250);
  }
})();
