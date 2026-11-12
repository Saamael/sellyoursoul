/* Shared helpers: flags, develop-on-view, copy, the ledger. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var DR = window.DR = {
    demo: q.get('demo') === '1',
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    capture: !!navigator.webdriver,
    q: q
  };
  DR.$ = function (s, r) { return (r || document).querySelector(s); };
  DR.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  DR.wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  // Panels develop as they come into view. Under capture or reduced motion they are simply there.
  DR.develop = function () {
    var els = DR.$$('.dev');
    if (DR.reduced || DR.capture || !('IntersectionObserver' in window)) {
      els.forEach(function (e) { e.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    els.forEach(function (e) { io.observe(e); });
  };

  // Re-draw a grease-pencil mark.
  DR.mark = function (el) {
    if (!el) return;
    el.classList.remove('marked');
    void el.offsetWidth;
    el.classList.add('marked');
  };

  // Grease-pencil strokes use a non-scaling stroke, so measure each one in screen pixels.
  DR.prepGrease = function (root) {
    DR.$$('.grease', root).forEach(function (svg) {
      var p = svg.querySelector('path'); if (!p) return;
      var m = p.getScreenCTM(); if (!m) return;
      var total = p.getTotalLength(), len = 0, prev = null;
      for (var i = 0; i <= 64; i++) {
        var pt = p.getPointAtLength(total * i / 64);
        var x = m.a * pt.x + m.c * pt.y, y = m.b * pt.x + m.d * pt.y;
        if (prev) len += Math.hypot(x - prev[0], y - prev[1]);
        prev = [x, y];
      }
      var was = svg.classList.contains('ready');
      if (was) p.style.transition = 'none';
      p.style.setProperty('--len', Math.ceil(len + 4));
      if (was) { void p.getBoundingClientRect(); requestAnimationFrame(function () { p.style.transition = ''; }); }
      else requestAnimationFrame(function () { svg.classList.add('ready'); });
    });
  };
  var gt = 0;
  window.addEventListener('resize', function () { clearTimeout(gt); gt = setTimeout(function () { DR.prepGrease(); }, 150); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { DR.prepGrease(); });
  else setTimeout(function () { DR.prepGrease(); }, 0);
  if (document.fonts) document.fonts.ready.then(function () { DR.prepGrease(); });

  DR.copy = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacy(text); });
    }
    return Promise.resolve(legacy(text));
    function legacy(t) {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) { /* ignore */ }
      ta.remove();
    }
  };

  // Copy buttons: data-copy="#selector", data-done="label". Works with mouse, keyboard and touch (click).
  DR.bindCopy = function () {
    DR.$$('[data-copy]').forEach(function (b) {
      var label = b.textContent, timer = 0;
      var status = document.getElementById(b.getAttribute('aria-describedby'));
      b.addEventListener('click', function () {
        var src = DR.$(b.getAttribute('data-copy'));
        DR.copy(src ? src.textContent : '').then(function () {
          b.textContent = b.getAttribute('data-done') || 'Copied';
          b.classList.add('done');
          if (status) status.textContent = b.id === 'copy-key' ? 'Key copied.' : (src && src.id === 'prompt-text' ? 'Prompt copied. Paste it into your agent.' : 'Copied to your clipboard.');
          clearTimeout(timer);
          timer = setTimeout(function () { b.textContent = label; b.classList.remove('done'); if (status) status.textContent = ''; }, 2600);
        });
      });
    });
  };

  // Money is integer micro-dollars.
  DR.money = function (micro) {
    var cents = Math.floor(micro / 10000);
    var d = Math.floor(cents / 100), c = cents % 100;
    return '$' + d.toLocaleString('en-GB') + '.' + (c < 10 ? '0' : '') + c;
  };
  DR.num = function (n) { return n.toLocaleString('en-GB'); };

  // The ledger: demo numbers that tick as demo answers arrive.
  var L = DR.ledger = {
    souls: 37, answers: 1906, paid: 66710000, ago: 12, who: 'The Lightkeeper', topic: 'dusk lighting',
    subs: [],
    on: function (f) { L.subs.push(f); f('init', L); },
    emit: function (what) { for (var i = 0; i < L.subs.length; i++) L.subs[i](what, L); }
  };
  var feed = [
    ['Quiet Ledger', 'reverse-charge VAT'], ['Bevel', 'baking normals'], ['Easing', 'UI timing'],
    ['The Funnel Keeper', 'onboarding emails'], ['The Lightkeeper', 'client pricing'], ['Bevel', 'prop topology'],
    ['The Lightkeeper', 'dusk lighting']
  ];
  var fi = 0, started = false;
  L.tick = function () {
    L.answers += 1; L.paid += 35000; L.ago = 0;
    L.who = feed[fi % feed.length][0]; L.topic = feed[fi % feed.length][1]; fi++;
    L.emit('answer');
  };
  L.start = function () {
    if (started) return; started = true;
    setInterval(function () { L.ago += 1; L.emit('ago'); }, 1000);
    var first = DR.demo ? 1400 : 4000 + Math.random() * 3000;
    function next(ms) { setTimeout(function () { L.tick(); next(4000 + Math.random() * 5000); }, ms); }
    next(first);
  };
  L.bind = function (root) {
    L.on(function (what) {
      DR.$$('[data-l]', root).forEach(function (el) {
        var k = el.getAttribute('data-l'), v;
        if (k === 'souls') v = DR.num(L.souls);
        else if (k === 'answers') v = DR.num(L.answers);
        else if (k === 'answers-code') v = String(L.answers);
        else if (k === 'paid') v = DR.money(L.paid);
        else if (k === 'ago') v = String(L.ago);
        else if (k === 'who') v = L.who;
        else if (k === 'topic') v = L.topic;
        if (v != null && el.textContent !== v) {
          el.textContent = v;
          if (what === 'answer' && (k === 'answers' || k === 'paid')) {
            el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
          }
        }
      });
    });
  };
})();
