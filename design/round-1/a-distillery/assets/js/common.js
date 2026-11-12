/* The Still Room: shared helpers. Plain script, no modules, no network. */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  var SYS = {
    demo: params.get('demo') === '1',
    get reduced() { return mq.matches; },
    params: params
  };

  /* Money is integer micro-units: 1 dollar = 1,000,000. */
  var MICRO = 1000000;
  SYS.MICRO = MICRO;
  SYS.PRICE = 50000;          // 5 cents
  SYS.SOUL_SHARE = 35000;     // 3.5 cents (70%)
  SYS.HOUSE_SHARE = SYS.PRICE - SYS.SOUL_SHARE; // 1.5 cents (30%), always sums to the price

  SYS.dollars = function (micro) {
    var neg = micro < 0; if (neg) micro = 0; // balances never go negative
    var cents = Math.floor(micro / 10000);
    var d = Math.floor(cents / 100), c = cents % 100;
    return '$' + d.toLocaleString('en-GB') + '.' + (c < 10 ? '0' : '') + c;
  };
  SYS.halfCent = function (micro) { return (micro % 10000) >= 5000; };
  SYS.cents = function (micro) {
    var v = micro / 10000;
    return (Math.round(v * 10) / 10).toString().replace(/\.0$/, '') + '\u00a2';
  };

  SYS.SOULS = [
    { id: 'lightkeeper', no: '01', name: 'The Lightkeeper', domain: 'Architectural visualisation', notes: ['interior and dusk lighting', 'client pricing', 'real-time walkthroughs'], years: 11, tools: ['3ds Max', 'Corona', 'V-Ray', 'Unreal Engine 5'], price: 50000, rating: 4.9, answers: 412, status: 'verified', statusNote: 'the founder\u2019s soul', shape: 'shape-1' },
    { id: 'bevel', no: '02', name: 'Bevel', domain: 'Hard-surface 3D modelling', notes: ['game props', 'topology', 'baking and UVs'], years: 8, tools: ['Blender', 'ZBrush', 'Substance Painter'], price: 50000, rating: 4.7, answers: 268, status: 'demo', shape: 'shape-2' },
    { id: 'funnel', no: '03', name: 'The Funnel Keeper', domain: 'Growth marketing', notes: ['B2B SaaS onboarding', 'lifecycle email', 'pricing pages'], years: 9, tools: ['Customer.io', 'Amplitude', 'Webflow'], price: 50000, rating: 4.6, answers: 531, status: 'demo', shape: 'shape-3' },
    { id: 'quiet', no: '04', name: 'Quiet Ledger', domain: 'Freelance tax and invoicing', notes: ['EU cross-border VAT', 'invoicing', 'expenses'], years: 12, tools: ['spreadsheets', 'accounting apps'], price: 50000, rating: 4.8, answers: 377, status: 'demo', shape: 'shape-4' },
    { id: 'easing', no: '05', name: 'Easing', domain: 'Motion design', notes: ['UI motion', 'After Effects to Rive and Lottie', 'timing'], years: 7, tools: ['After Effects', 'Rive', 'Figma'], price: 50000, rating: 4.7, answers: 318, status: 'demo', shape: 'shape-2' }
  ];
  SYS.soul = function (id) { for (var i = 0; i < SYS.SOULS.length; i++) if (SYS.SOULS[i].id === id) return SYS.SOULS[i]; return null; };

  SYS.esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* Copy to clipboard: mouse, keyboard and touch all fire click on a <button>. */
  SYS.copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  };
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('copy failed'));
    });
  }
  SYS.bindCopy = function (root) {
    (root || document).querySelectorAll('[data-copy-target]').forEach(function (btn) {
      var label = btn.textContent;
      var statusEl = document.getElementById(btn.getAttribute('aria-describedby'));
      var timer;
      btn.addEventListener('click', function () {
        var src = document.getElementById(btn.getAttribute('data-copy-target'));
        var text = btn.getAttribute('data-copy-text') || (src ? src.textContent : '');
        SYS.copyText(text).then(function () {
          btn.classList.add('is-copied');
          btn.textContent = btn.getAttribute('data-copied') || 'Copied';
          if (statusEl) statusEl.textContent = btn.getAttribute('data-copied-msg') || 'Copied. Now paste it into your agent.';
        }, function () {
          if (statusEl) statusEl.textContent = 'Your browser blocked copying. Select the text and copy it by hand.';
        });
        clearTimeout(timer);
        timer = setTimeout(function () {
          btn.classList.remove('is-copied'); btn.textContent = label;
          if (statusEl) statusEl.textContent = '';
        }, 2600);
      });
    });
  };

  /* Deterministic PRNG from a string, for the seal sigil. */
  function fnv(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  SYS.rng = function (s) { return rng(fnv(s)); };

  /* A wax seal whose impression is drawn from the key: the seal is the key. */
  SYS.sealSVG = function (key, uid, opts) {
    opts = opts || {};
    var r = rng(fnv(key));
    var cx = 60, cy = 60, n = 44, pts = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2;
      var rad = 51 + (r() - 0.5) * 5 + Math.sin(a * 3 + r()) * 1.6;
      pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var j = 0; j < n; j++) {
      var p0 = pts[(j - 1 + n) % n], p1 = pts[j], p2 = pts[(j + 1) % n], p3 = pts[(j + 2) % n];
      d += 'C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    d += 'Z';
    // impression: ticks on a ring, coded from the key characters
    var chars = key.replace(/[^A-Za-z0-9]/g, '');
    var ticks = '';
    var T = 36;
    for (var k = 0; k < T; k++) {
      var c = chars.charCodeAt(k % chars.length) || 65;
      var len = 2 + (c % 5) * 1.3;
      var ang = k / T * Math.PI * 2 - Math.PI / 2;
      var r1 = 33, r2 = 33 + len;
      ticks += 'M' + (cx + Math.cos(ang) * r1).toFixed(1) + ' ' + (cy + Math.sin(ang) * r1).toFixed(1) + 'L' + (cx + Math.cos(ang) * r2).toFixed(1) + ' ' + (cy + Math.sin(ang) * r2).toFixed(1);
    }
    // inner glyph: a closed star polygon chosen by the key
    var verts = 7, step = 2 + (fnv(key) % 3), glyph = '';
    for (var v = 0; v <= verts; v++) {
      var idx = (v * step) % verts;
      var ga = idx / verts * Math.PI * 2 - Math.PI / 2 + (r() - 0.5) * 0.08;
      var gr = 21 + (chars.charCodeAt(idx) % 4);
      glyph += (v ? 'L' : 'M') + (cx + Math.cos(ga) * gr).toFixed(1) + ' ' + (cy + Math.sin(ga) * gr).toFixed(1);
    }
    var drop = 'M60 50C63 55 66 58 66 62A6 6 0 0 1 54 62C54 58 57 55 60 50Z';
    var g = 'w' + uid;
    var emboss = function (path, w) {
      return '<path d="' + path + '" fill="none" stroke="rgba(255,200,180,.32)" stroke-width="' + w + '" transform="translate(-.7 -.7)" stroke-linecap="round" stroke-linejoin="round"/>' +
             '<path d="' + path + '" fill="none" stroke="rgba(30,2,0,.62)" stroke-width="' + w + '" transform="translate(.6 .6)" stroke-linecap="round" stroke-linejoin="round"/>';
    };
    return '<defs><radialGradient id="' + g + 'f" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#b8402e"/><stop offset=".45" stop-color="#8e2219"/><stop offset="1" stop-color="#4a0f0a"/></radialGradient>' +
      '<radialGradient id="' + g + 'h" cx=".3" cy=".25" r=".35"><stop offset="0" stop-color="#ffd9c7" stop-opacity=".5"/><stop offset="1" stop-color="#ffd9c7" stop-opacity="0"/></radialGradient></defs>' +
      '<path d="' + d + '" fill="url(#' + g + 'f)"/>' +
      '<path d="' + d + '" fill="url(#' + g + 'h)"/>' +
      '<circle cx="60" cy="60" r="44" fill="none" stroke="rgba(30,2,0,.5)" stroke-width="1.4"/>' +
      '<circle cx="60" cy="60" r="44" fill="none" stroke="rgba(255,190,170,.22)" stroke-width="1" transform="translate(-.8 -.8)"/>' +
      '<g class="impression">' + emboss(ticks, 1.3) + emboss(glyph, 1.4) + emboss(drop, 1.2) + '</g>';
  };

  /* Register figures: changed digits evaporate up, new digits condense in. */
  SYS.setFigure = function (el, text, frac) {
    var old = el.getAttribute('data-v') || el.textContent;
    el.setAttribute('data-v', text);
    var html = '';
    var pad = text.length - old.length;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var prev = old[i - pad];
      var changed = !SYS.reduced && prev !== undefined && prev !== ch && /\d/.test(ch);
      if (changed) {
        var dl = 'animation-delay:' + ((text.length - 1 - i) * 50) + 'ms';
        html += '<span class="dg"><span class="ghost-dg" aria-hidden="true" style="' + dl + '">' + SYS.esc(prev) + '</span><span class="roll" style="' + dl + '">' + SYS.esc(ch) + '</span></span>';
      } else {
        html += '<span class="dg">' + SYS.esc(ch) + '</span>';
      }
    }
    if (frac) html += '<span class="frac" aria-hidden="true">' + frac + '</span><span class="sr-only"> and a half cent</span>';
    el.innerHTML = html;
  };

  /* Pause helper: calls cb(visible) when an element enters or leaves the viewport or the tab hides. */
  SYS.watchVisible = function (el, cb) {
    var inView = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { inView = es[0].isIntersecting; cb(inView && !document.hidden); }, { rootMargin: '80px' }).observe(el);
    }
    document.addEventListener('visibilitychange', function () { cb(inView && !document.hidden); });
  };

  SYS.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  window.SYS = SYS;
})();
