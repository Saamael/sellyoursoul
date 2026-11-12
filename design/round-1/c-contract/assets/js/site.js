/* ————————————————————————————————————————————————————————————————
   Shared instruments: copy, ledger wheels, guilloché plates, reveal.
   ———————————————————————————————————————————————————————————————— */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var demo = /[?&]demo=1/.test(location.search);

  /* ——— Copy buttons ——— */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('execCommand')); }
      catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  document.querySelectorAll('[data-copy-from]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var src = document.querySelector(btn.getAttribute('data-copy-from'));
      if (!src) return;
      copyText(src.textContent).then(function () {
        var old = btn.textContent;
        btn.textContent = btn.getAttribute('data-copied-label') || 'Copied';
        btn.classList.add('copied');
        btn.setAttribute('aria-live', 'polite');
        setTimeout(function () { btn.textContent = old; btn.classList.remove('copied'); }, 2200);
      }).catch(function () {
        btn.textContent = 'Copy failed — select the text';
        setTimeout(function () { btn.textContent = 'Copy the prompt'; }, 2200);
      });
    });
  });

  /* ——— Reveal on scroll ——— */
  var revealEls = document.querySelectorAll('.reveal');
  if (revealEls.length && 'IntersectionObserver' in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

  /* ——— Guilloché plate borders: hypotrochoids drawn by machine ——— */
  function hypotrochoid(R, r, d, steps) {
    var pts = [];
    var k = (R - r) / r;
    for (var i = 0; i <= steps; i++) {
      var t = (i / steps) * Math.PI * 2 * r / gcd(R, r);
      pts.push([
        (R - r) * Math.cos(t) + d * Math.cos(k * t * r / (R - r) * (R - r) / r),
        (R - r) * Math.sin(t) - d * Math.sin(k * t * r / (R - r) * (R - r) / r)
      ]);
    }
    return pts;
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  function guillochePath(cx, cy, scale, R, r, d) {
    var pts = hypotrochoid(R, r, d, 1400);
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      out.push((i ? 'L' : 'M') + (cx + pts[i][0] * scale).toFixed(2) + ' ' + (cy + pts[i][1] * scale).toFixed(2));
    }
    return out.join('') + 'Z';
  }

  var NS = 'http://www.w3.org/2000/svg';
  var guillocheCount = 0;
  document.querySelectorAll('[data-guilloche]').forEach(function (host) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'plate-guilloche');
    svg.setAttribute('aria-hidden', 'true');
    var pid = 'guilloche-' + (++guillocheCount);
    var defs = document.createElementNS(NS, 'defs');
    var pat = document.createElementNS(NS, 'pattern');
    pat.setAttribute('id', pid);
    pat.setAttribute('patternUnits', 'userSpaceOnUse');
    pat.setAttribute('width', '340');
    pat.setAttribute('height', '340');
    var layers = [
      { R: 105, r: 63, d: 92, s: 1.28, c: '#9E2B3B', o: 0.42 },
      { R: 96, r: 55, d: 74, s: 1.3, c: '#EAE1CB', o: 0.13 },
      { R: 120, r: 77, d: 101, s: 1.12, c: '#9E2B3B', o: 0.24 }
    ];
    layers.forEach(function (L) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', guillochePath(170, 170, L.s, L.R, L.r, L.d));
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', L.c);
      p.setAttribute('stroke-width', '0.55');
      p.setAttribute('opacity', L.o);
      pat.appendChild(p);
    });
    defs.appendChild(pat);
    svg.appendChild(defs);
    var rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('width', '100%');
    rect.setAttribute('height', '100%');
    rect.setAttribute('fill', 'url(#' + pid + ')');
    svg.appendChild(rect);
    host.prepend(svg);
  });

  /* ——— The Plate: numbering-wheel ledger ——— */
  function Odometer(el, value) {
    this.el = el;
    this.digits = [];
    this.build(value);
  }
  Odometer.prototype.build = function (value) {
    var self = this;
    self.el.textContent = '';
    value.split('').forEach(function (ch) {
      if (/\d/.test(ch)) {
        var d = document.createElement('span');
        d.className = 'digit';
        var reel = document.createElement('span');
        reel.className = 'reel';
        for (var i = 0; i < 10; i++) {
          var s = document.createElement('span');
          s.textContent = i;
          reel.appendChild(s);
        }
        d.appendChild(reel);
        self.el.appendChild(d);
        self.digits.push({ reel: reel, ch: ch });
      } else {
        var p = document.createElement('span');
        p.className = 'punct';
        p.textContent = ch;
        self.el.appendChild(p);
      }
    });
    this.set(value, true);
  };
  Odometer.prototype.set = function (value, instant) {
    var chars = value.split('').filter(function (c) { return /\d/.test(c); });
    this.digits.forEach(function (d, i) {
      var n = parseInt(chars[i] || '0', 10);
      if (instant || reduced) {
        d.reel.style.transition = 'none';
        d.reel.style.transform = 'translateY(' + (-n * 1.25) + 'em)';
        if (!reduced) {
          requestAnimationFrame(function () { d.reel.style.transition = ''; });
        }
      } else {
        d.reel.style.transform = 'translateY(' + (-n * 1.25) + 'em)';
      }
      d.ch = chars[i];
    });
  };

  var plate = document.querySelector('[data-ledger]');
  if (plate) {
    var soulsEl = plate.querySelector('[data-count="souls"]');
    var answersEl = plate.querySelector('[data-count="answers"]');
    var paidEl = plate.querySelector('[data-count="paid"]');
    var lastEl = document.querySelector('[data-last-answer]');

    var souls = 37, answers = 1906, paidMicro = 66710000; // micro-dollars
    var lastSecs = 12;

    var odoS = new Odometer(soulsEl, String(souls));
    var odoA = new Odometer(answersEl, answers.toLocaleString('en-GB'));
    var odoP = new Odometer(paidEl, '$' + (paidMicro / 1e6).toFixed(3));

    function fmtPaid() { return '$' + (paidMicro / 1e6).toFixed(3); }

    function tick() {
      answers += 1;
      paidMicro += 35000; // 3.5 cents to the soul, exact
      lastSecs = 0;
      odoA.set(answers.toLocaleString('en-GB'));
      odoP.set(fmtPaid());
      schedule();
    }
    function schedule() {
      setTimeout(tick, demo ? 2400 : 4000 + Math.random() * 5000);
    }
    schedule();

    if (lastEl) {
      setInterval(function () {
        lastSecs += 1;
        var when = lastSecs < 2 ? 'just now' : lastSecs + ' seconds ago';
        lastEl.innerHTML = 'Last answer, ' + when + ' — <b>The Lightkeeper</b>, on dusk lighting.';
      }, 1000);
    }
  }

  /* ——— Demo cursor sweep for the flame ——— */
  var flame = window.__flame;
  if (flame) {
    if (demo && !reduced) {
      var start = performance.now();
      (function sweep(now) {
        var t = ((now - start) / 1000) % 7;
        var x = 0.5 + 0.34 * Math.sin(t * 0.9);
        var y = 0.45 + 0.16 * Math.sin(t * 1.4 + 1.2);
        flame.setMouse(x, y);
        requestAnimationFrame(sweep);
      })(start);
    } else if (!reduced) {
      window.addEventListener('pointermove', function (e) {
        flame.setMouse(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
      }, { passive: true });
    }
    window.addEventListener('scroll', function () {
      var h = document.querySelector('.hero');
      if (!h) return;
      var r = h.getBoundingClientRect();
      var prog = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
      flame.setScroll(prog);
    }, { passive: true });
  }
})();
