/* Landing: scroll-to-distil fallback, the four clicks, the shelf and the register.
   The 3D soul lives in hero3d.js (an ES module loaded after first paint). */
(function () {
  'use strict';
  var S = window.SYS;
  var root = document.documentElement;
  var hero = document.querySelector('.hero');
  var liquid = document.getElementById('liquid-path');
  var meniscus = document.getElementById('meniscus');

  /* ---------- The soul (first paint and no-WebGL fallback) ----------
     The SVG still life paints at once; hero3d.js swaps in the three.js scene when ready.
     Scrolling distils: the vapour condenses into the flacon and the level rises. */
  function readCondense() {
    var h = hero.offsetHeight || 1;
    S.cond = Math.max(0, Math.min(1, window.scrollY / (h * 0.78)));
    return S.cond;
  }
  function paintLiquid() {
    var y = 236 - (S.cond || 0) * 112;
    var d = 'M0 ' + y.toFixed(2) + ' Q50 ' + (y - 1.4).toFixed(2) + ' 100 ' + y.toFixed(2) + ' T200 ' + y.toFixed(2);
    meniscus.setAttribute('d', d);
    liquid.setAttribute('d', d + ' V300 H0Z');
  }
  readCondense(); paintLiquid();
  window.addEventListener('scroll', function () { readCondense(); if (!root.classList.contains('gl3d')) paintLiquid(); }, { passive: true });

  /* ---------- The four clicks ---------- */
  var train = document.getElementById('train');
  var steps = train.querySelectorAll('.step');
  function runTrain() {
    train.classList.add('run');
    var at = [0.06, 0.36, 0.64, 0.94];
    steps.forEach(function (st, i) {
      if (S.reduced) { st.classList.add('lit'); return; }
      setTimeout(function () { st.classList.add('lit'); }, 200 + at[i] * 2600);
    });
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { runTrain(); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(train);
  } else runTrain();

  /* Expand the prompt */
  var expand = document.querySelector('.expand');
  var body = document.getElementById('formula-body');
  expand.addEventListener('click', function () {
    var open = body.getAttribute('data-open') !== 'true';
    body.setAttribute('data-open', open ? 'true' : 'false');
    expand.setAttribute('aria-expanded', open ? 'true' : 'false');
    expand.textContent = open ? 'Show less' : 'Show the whole prompt';
  });
  S.bindCopy(document);

  /* ---------- The shelf ---------- */
  var shelf = document.getElementById('shelf-list');
  var noteNames = ['Top', 'Heart', 'Base'];
  shelf.innerHTML = S.SOULS.map(function (s) {
    var status = s.status === 'verified'
      ? '<span class="status verified">Verified</span>'
      : '<span class="status demo">Demo soul</span>';
    return '<li class="soul label on-paper ' + s.shape + '">' +
      '<p class="meta-row mono caps"><span>No. ' + s.no + '</span>' + status + '</p>' +
      '<h3>' + S.esc(s.name) + '</h3>' +
      '<p class="domain">' + S.esc(s.domain) + (s.statusNote ? '<br><span class="soft">' + S.esc(s.statusNote) + '</span>' : '') + '</p>' +
      '<dl class="notes">' + s.notes.map(function (n, i) { return '<div><dt>' + noteNames[i] + '</dt><dd>' + S.esc(n) + '</dd></div>'; }).join('') + '</dl>' +
      '<p class="aged"><span class="mono caps">Aged</span>' + s.years + ' years</p>' +
      '<p class="tools-line">' + s.tools.map(S.esc).join(' \u00b7 ') + '</p>' +
      '<p class="foot-row"><span>' + S.cents(s.price) + ' a dose</span><span>' + s.rating.toFixed(1) + ' \u00b7 ' + s.answers + ' answers</span></p>' +
      '<a class="summon-link" href="summon.html?soul=' + s.id + '">Summon<span class="sr-only"> ' + S.esc(s.name) + '</span> \u2192</a>' +
      '</li>';
  }).join('');

  /* ---------- The register ---------- */
  var fAnswers = document.getElementById('f-answers');
  var fPaid = document.getElementById('f-paid');
  var lastEl = document.getElementById('reg-last');
  var entries = document.getElementById('entries');
  var heroReg = document.getElementById('hero-reg');
  var state = { souls: 37, answers: 1906, paid: 66710000, since: 12, last: { who: 'The Lightkeeper', topic: 'dusk lighting' } };
  var FEED = [
    ['Bevel', 'baking normals'], ['Quiet Ledger', 'reverse-charge VAT'], ['The Funnel Keeper', 'onboarding emails'],
    ['Easing', 'Lottie timing'], ['The Lightkeeper', 'client pricing'], ['Bevel', 'prop topology'],
    ['Quiet Ledger', 'invoice numbering'], ['Easing', 'spring curves'], ['The Funnel Keeper', 'pricing pages'],
    ['The Lightkeeper', 'dusk lighting']
  ];
  var feedI = 0;

  function clock(offsetS) {
    var d = new Date(Date.now() - offsetS * 1000);
    return d.toTimeString().slice(0, 8);
  }
  function entryHTML(who, topic, offsetS) {
    return '<span>' + clock(offsetS) + '</span><span><span class="who">' + S.esc(who) + '</span> \u00b7 ' + S.esc(topic) + '</span><span class="amt">+' + S.cents(S.SOUL_SHARE) + '</span>';
  }
  [['The Lightkeeper', 'dusk lighting', 12], ['Quiet Ledger', 'EU VAT thresholds', 47], ['Easing', 'easing curves', 95]].forEach(function (e) {
    var li = document.createElement('li'); li.innerHTML = entryHTML(e[0], e[1], e[2]); entries.appendChild(li);
  });

  function paintFigures(animate) {
    var paidText = S.dollars(state.paid);
    var half = S.halfCent(state.paid) ? '\u00bd' : '';
    if (animate) {
      S.setFigure(fAnswers, state.answers.toLocaleString('en-GB'));
      S.setFigure(fPaid, paidText, half);
    } else {
      fAnswers.textContent = state.answers.toLocaleString('en-GB'); fAnswers.setAttribute('data-v', fAnswers.textContent);
      S.setFigure(fPaid, paidText, half);
    }
    if (heroReg) {
      heroReg.textContent = state.answers.toLocaleString('en-GB') + ' answers \u00b7 ' + paidText + (half ? '\u00bd' : '') + ' paid to souls';
      if (animate && !S.reduced) { heroReg.classList.remove('condense'); void heroReg.offsetWidth; heroReg.classList.add('condense'); }
    }
    S.onDose && S.onDose();
  }
  function paintLast() {
    var s = state.since;
    var when = s < 2 ? 'just now' : s + ' seconds ago';
    if (s >= 60) when = Math.floor(s / 60) + (s >= 120 ? ' minutes ago' : ' minute ago');
    lastEl.innerHTML = 'Last dose ' + when + ': <em>' + S.esc(state.last.who) + '</em>, on ' + S.esc(state.last.topic) + '.';
  }

  /* The measure: a graduated cylinder, one drop per answer. */
  var level = document.getElementById('m-level');
  var surface = document.getElementById('m-surface');
  var ripple = document.getElementById('m-ripple');
  var drop = document.getElementById('m-drop');
  var ticksG = document.getElementById('m-ticks');
  var LO = 58, HI = 70, TOP = 96, BOT = 416;
  function yFor(micro) { var v = micro / S.MICRO; return BOT - (v - LO) / (HI - LO) * (BOT - TOP); }
  (function () {
    var out = '';
    for (var v = LO; v <= HI; v += 0.5) {
      var y = BOT - (v - LO) / (HI - LO) * (BOT - TOP);
      var major = v % 2 === 0;
      out += '<line x1="' + (major ? 132 : 144) + '" x2="160" y1="' + y + '" y2="' + y + '" stroke="#ebe2cf" stroke-opacity="' + (major ? 0.5 : 0.25) + '" stroke-width="1"/>';
      if (major) out += '<text x="172" y="' + (y + 4) + '">$' + v + '</text>';
    }
    ticksG.innerHTML = out;
  })();
  var curY = yFor(state.paid);
  function setLevel(y) { curY = y; level.setAttribute('y', y.toFixed(2)); surface.setAttribute('y1', y.toFixed(2)); surface.setAttribute('y2', y.toFixed(2)); ripple.setAttribute('cy', y.toFixed(2)); }
  setLevel(curY);
  function pourTo(y, ms) {
    if (S.reduced) { setLevel(y); return; }
    var y0 = curY, t0 = performance.now();
    (function step(t) {
      var k = Math.min(1, (t - t0) / ms);
      var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // pour: ease in-out
      setLevel(y0 + (y - y0) * e);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  function tick() {
    var f = FEED[feedI++ % FEED.length];
    state.answers += 1;
    state.paid += S.SOUL_SHARE;
    state.since = 0;
    state.last = { who: f[0], topic: f[1] };
    var target = yFor(state.paid);
    var finish = function () {
      paintFigures(true);
      paintLast();
      var li = document.createElement('li');
      li.innerHTML = entryHTML(f[0], f[1], 0);
      if (!S.reduced) li.className = 'condense';
      entries.insertBefore(li, entries.firstChild);
      while (entries.children.length > 4) entries.removeChild(entries.lastChild);
    };
    if (S.reduced) { setLevel(target); finish(); return; }
    drop.style.setProperty('--fall', (curY - 66) + 'px');
    drop.classList.remove('fall'); void drop.getBoundingClientRect(); drop.classList.add('fall');
    setTimeout(function () {
      drop.classList.remove('fall');
      ripple.classList.remove('ring'); void ripple.getBoundingClientRect(); ripple.classList.add('ring');
      pourTo(target, 1100);
      finish();
    }, 700);
  }
  paintFigures(false);
  paintLast();
  setInterval(function () { state.since += 1; paintLast(); }, 1000);
  function schedule() {
    var wait = S.demo ? 1700 : 4000 + Math.random() * 5000;
    setTimeout(function () { tick(); schedule(); }, wait);
  }
  if (S.demo) setTimeout(function () { tick(); schedule(); }, 700); else schedule();

  /* House seal */
  var seal = document.getElementById('rules-seal');
  if (seal) seal.innerHTML = S.sealSVG('the-house-rules-sell-your-soul', 'rules');
})();
