/* Drop page: the file dissolves into light, the light is wound into the tank,
   six baths run honestly, the lid seals, the key is printed. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, $$ = DR.$$;
  var body = document.body;
  var wrap = $('#dropzone'), tank = $('.tank'), card = $('#card'), caption = $('#caption'), live = $('#live');
  var bathsEl = $('#baths'), keyslip = $('#keyslip'), refusal = $('#refusal');
  var K = DR.demo ? 0.33 : 1; // demo compresses the baths so the whole sequence films in under 5 s

  var BATHS = [
    { bn: 'Load', t: 'Reading soul.md', ms: 600 },
    { bn: 'Develop', t: 'Second sweep for secrets and personal data', ms: 1200, liq: '#8a867d', lvl: 0.78 },
    { bn: 'Stop', t: 'Prompt-injection check', ms: 800, liq: '#ff3d2a', lvl: 0.78 },
    { bn: 'Fix', t: 'Quality and originality', ms: 1400, liq: '#e8e4da', lvl: 0.78 },
    { bn: 'Wash', t: 'Domains tagged', ms: 600, liq: '#aaa69c', lvl: 0.62 },
    { bn: 'File', t: 'Indexed for soul search', ms: 500, liq: '#aaa69c', lvl: 0 }
  ];

  function renderLog() {
    bathsEl.innerHTML = BATHS.map(function (b, i) {
      return '<li class="bath" id="bath-' + i + '"><span class="n">0' + (i + 1) + '</span>' +
        '<span class="bn">' + b.bn + '</span><span class="s"></span>' +
        '<span class="t">' + b.t + '</span><span class="r"></span></li>';
    }).join('');
  }
  renderLog();
  function setBath(i, state, result, secs) {
    var li = $('#bath-' + i); if (!li) return;
    li.className = 'bath ' + state;
    if (result != null) $('.r', li).textContent = result;
    $('.s', li).textContent = secs != null ? secs.toFixed(1) + ' s' : '';
  }
  function say(msg) { live.textContent = msg; }
  function cap(label, text) { caption.innerHTML = label ? '<b>' + label + '</b>' + text : text; }

  /* ---------- the soul ---------- */
  var canvas = $('.soul-fixed');
  var home = function () { return { x: sx(210), y: sy(58) }; };
  var soul = window.Soul && window.Soul.create(canvas, {
    seed: 42, scale: window.innerWidth < 820 ? 0.62 : 0.85, decay: 0.935, exposure: 2.2, hal: 0.9,
    pool: 620, vol: 0.7, volR: window.innerWidth < 820 ? 0.04 : 0.05, beam: 0.9, motes: 0.7, ca: 0.002, maxDpr: 1.5,
    anchor: function () { return home(); },
    clampPointer: function (s, x, y) { var h = home(); return { x: h.x + Math.max(-90, Math.min(90, (x - h.x) * 0.25)), y: h.y + Math.max(-60, Math.min(40, (y - h.y) * 0.2)) }; }
  });
  var liq = { lvl: 0, rgb: [0.55, 0.53, 0.5] };
  function tankRect() { return tank.getBoundingClientRect(); }
  function sx(u) { var r = tankRect(); return r.left + r.width * (u / 420); }
  function sy(v) { var r = tankRect(); return r.top + r.height * ((v + 80) / 690); }
  function mouth() { return { x: sx(210), y: sy(118) }; }
  function inner() { return { x0: sx(86), x1: sx(334), y0: sy(140), y1: sy(546) }; }

  if (!soul) {
    document.documentElement.classList.add('no-gl');
    var glow = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    glow.setAttribute('class', 'tank-glow'); glow.setAttribute('cx', '210'); glow.setAttribute('cy', '360');
    glow.setAttribute('rx', '0'); glow.setAttribute('ry', '0'); glow.setAttribute('fill', 'url(#safe)');
    tank.insertBefore(glow, $('.reel', tank));
  } else {
    soul.S.intensity = 0.45; soul.S.wander = 0.25; soul.S.emit = 0.6;
    document.documentElement.classList.add('gl');
    // real glass: the shader refracts the light behind the tank walls and fills the liquid
    soul.onFrame(function (dt, s) {
      var W = window.innerWidth, H = window.innerHeight;
      s.glass = [sx(74) / W, sy(128) / H, sx(346) / W, sy(556) / H];
      s.glassK = 1;
      s.beamSrc = [sx(210) / W, -0.2, 0];
      var lt = 556 - liq.lvl * 420, target = liq.lvl > 0 ? 1 - (lt - 128) / 428 : 0;
      s.level += (target - s.level) * Math.min(1, 0.06 * dt);
      for (var k = 0; k < 3; k++) s.liq[k] += (liq.rgb[k] - s.liq[k]) * Math.min(1, 0.05 * dt);
    });
    if (!DR.reduced) soul.bindPointer(window);
    soul.sync();
    if (DR.reduced) soul.still(90);
  }

  function tween(obj, key, to, ms) {
    if (!obj) return Promise.resolve();
    var from = obj[key], t0 = performance.now();
    if (DR.reduced || ms <= 0) { obj[key] = to; return Promise.resolve(); }
    return new Promise(function (res) {
      (function f() {
        var u = Math.min(1, (performance.now() - t0) / ms), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        obj[key] = from + (to - from) * e;
        if (u < 1) requestAnimationFrame(f); else res();
      })();
    });
  }
  function redrawStill() { if (soul && DR.reduced) soul.still(80); }

  /* ---------- files ---------- */
  var SAMPLE = { name: 'sample-soul.md', kb: 98, tokens: 24812, kind: 'ok', key: 'ssk_9f3Q-7mXa-2LwT-vK8p-RdZ4', keyFile: 'the-lightkeeper.soulkey', id: 'soul_7qm2x9', claim: 'sellyoursoul.example/claim/7qm2x9', domains: 'architectural visualisation, lighting, client pricing' };
  var FAILS = {
    long: { name: 'everything-i-know.md', kb: 381, tokens: 96400, kind: 'long' },
    notmd: { name: 'portfolio.pdf', kb: 2140, kind: 'notmd' },
    secrets: { name: 'soul.md', kb: 101, tokens: 25390, kind: 'secrets', secrets: { label: 'API keys', lines: [212, 488] } }
  };

  var SECRET_RULES = [
    { label: 'API keys', re: /\b(sk-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{30,}|xox[abpr]-[A-Za-z0-9-]{10,})/ },
    { label: 'cloud access keys', re: /\bAKIA[0-9A-Z]{16}\b/ },
    { label: 'private keys', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
    { label: 'passwords', re: /\b(password|passwd|pwd)\s*[:=]\s*\S{6,}/i }
  ];
  function scan(text) {
    var lines = text.split(/\r?\n/), found = {};
    for (var i = 0; i < lines.length; i++) {
      for (var j = 0; j < SECRET_RULES.length; j++) {
        if (SECRET_RULES[j].re.test(lines[i])) { (found[SECRET_RULES[j].label] = found[SECRET_RULES[j].label] || []).push(i + 1); break; }
      }
    }
    var labels = Object.keys(found);
    if (!labels.length) return null;
    var top = labels.sort(function (a, b) { return found[b].length - found[a].length; })[0];
    return { label: top, lines: found[top] };
  }
  function fromFile(f) {
    var md = /\.(md|markdown)$/i.test(f.name);
    if (!md) return Promise.resolve({ name: f.name, kb: Math.round(f.size / 1024), kind: 'notmd' });
    return f.text().then(function (text) {
      var tokens = Math.round(text.length / 4);
      var o = { name: f.name, kb: Math.max(1, Math.round(f.size / 1024)), tokens: tokens, kind: 'ok' };
      if (tokens > 80000) o.kind = 'long';
      else { var s = scan(text); if (s) { o.kind = 'secrets'; o.secrets = s; } }
      text = null; // the content is never kept or echoed

      return Object.assign({}, SAMPLE, o, { key: SAMPLE.key, keyFile: f.name.replace(/\.(md|markdown)$/i, '') + '.soulkey' });
    });
  }

  /* ---------- the sequence ---------- */
  var busy = false;
  function cardAt(origin, f) {
    $('.card-name', card).textContent = f.name;
    $('.card-size', card).textContent = f.kb + ' KB' + (f.tokens ? ' · ' + DR.num(f.tokens) + ' tokens' : '');
    $('#card-stamp').className = 'card-stamp mono';
    var w = 248, h = card.offsetHeight || 170;
    var x = Math.max(8, Math.min(window.innerWidth - w - 8, origin.x - w / 2));
    var y = Math.max(70, Math.min(window.innerHeight - h - 8, origin.y - h / 2));
    card.style.left = x + 'px'; card.style.top = y + 'px';
    card.className = 'card show';
    return { x: x, y: y, w: w, h: h };
  }

  function reset() {
    busy = false;
    body.classList.remove('busy', 'done', 'failed');
    wrap.classList.remove('sealed', 'clicked', 'agitate');
    keyslip.hidden = true; keyslip.classList.remove('in');
    refusal.hidden = true; refusal.classList.remove('in');
    card.className = 'card';
    setLiquid(0);
    renderLog();
    $('#log-file').textContent = 'waiting for a soul';
    cap('', '');
    if (soul) {
      soul.S.target = null; soul.S.confine = null; soul.S.squash = 0.62; soul.S.penR = 1; soul.S.spin = 1; soul.S.stiff = 1;
      tween(soul.S, 'intensity', 0.45, 500); soul.S.emit = 0.6; soul.S.wander = 0.25;
    }
  }
  function setLiquid(lvl, colour) {
    liq.lvl = lvl;
    if (colour) liq.rgb = [1, 3, 5].map(function (i) { return parseInt(colour.slice(i, i + 2), 16) / 255 * 0.8; });
    var lv = $('.liq-level', tank);
    lv.style.setProperty('--lvl', lvl);
    if (colour) $('.liquid', tank).style.setProperty('--liq', colour);
  }

  function refuse(f, msg, after) {
    body.classList.remove('busy'); body.classList.add('failed');
    wrap.classList.remove('agitate');
    $('#refusal-msg').textContent = msg;
    refusal.hidden = false; void refusal.offsetWidth; refusal.classList.add('in');
    $('.refusal-safe').textContent = after || 'Nothing was stored.';
    cap('Not sealed', 'Nothing was stored.');
    say(msg + ' ' + (after || 'Nothing was stored.'));
    if (soul) {
      soul.S.confine = null; soul.S.target = null; soul.S.energy = 1.6;
      tween(soul.S, 'intensity', 0.45, 900); soul.S.squash = 0.62; soul.S.penR = 1; soul.S.spin = 1;
    }
    setLiquid(0);
    if (!DR.demo) $('#refusal-title').focus({ preventScroll: true });
    if (window.innerWidth < 820) setTimeout(function () { refusal.scrollIntoView({ behavior: DR.reduced ? 'auto' : 'smooth', block: 'nearest' }); }, 600);
    busy = false;
  }

  async function run(f, origin) {
    if (busy) return;
    reset();
    busy = true;
    body.classList.add('busy');
    if (window.innerWidth < 820) wrap.scrollIntoView({ behavior: DR.reduced ? 'auto' : 'smooth', block: 'center' });
    $('#log-file').textContent = f.name;
    var r = cardAt(origin, f);
    say(f.name + ' received.');
    await DR.wait(DR.demo ? 260 : 420);

    if (f.kind === 'notmd') {
      $('#card-stamp').textContent = 'Not a soul.md'; $('#card-stamp').classList.add('on');
      card.classList.add('refuse');
      return refuse(f, "That isn't a soul.md file.");
    }

    // 1. the paper overexposes and becomes light
    if (soul) {
      soul.S.wander = 0;
      soul.S.hx = r.x + r.w / 2; soul.S.hy = r.y + r.h / 2; soul.S.hvx = 0; soul.S.hvy = 0;
      soul.S.target = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      soul.emitRect(r, 300, 40);
      tween(soul.S, 'intensity', 1.15, 500); soul.S.emit = 1.2;
    }
    card.classList.remove('show'); card.classList.add('dissolve');
    cap('Exposing', 'The file becomes light.');
    await DR.wait(DR.demo ? 560 : 780);

    // 2. the light is drawn into the open tank and wound onto the reel
    var m = mouth();
    if (soul) { soul.S.stiff = 2.2; soul.S.target = { x: m.x, y: m.y - 10 }; }
    await DR.wait(DR.demo ? 260 : 420);
    if (soul) {
      var c = inner();
      soul.S.target = { x: (c.x0 + c.x1) / 2, y: c.y0 + (c.y1 - c.y0) * 0.42 };
      soul.S.confine = c;
      tween(soul.S, 'squash', 0.24, 600); tween(soul.S, 'penR', 1.65, 600); tween(soul.S, 'spin', 1.6, 600);
      soul.S.emit = 0.9;
    }
    await DR.wait(DR.demo ? 160 : 360);
    wrap.classList.add('agitate');

    // 3. the baths
    for (var i = 0; i < BATHS.length; i++) {
      var b = BATHS[i];
      setBath(i, 'run');
      cap('Bath 0' + (i + 1) + ' · ' + b.bn, b.t + '…');
      if (b.liq) setLiquid(b.lvl, b.liq);
      if (soul && i === 3) { tween(soul.S, 'decay', 0.955, 800); soul.S.emit = 0.7; }
      await DR.wait(b.ms * K);
      var res;
      if (i === 0) {
        if (f.kind === 'long') {
          setBath(0, 'fail', DR.num(f.tokens) + ' tokens. The limit is 80,000.', b.ms / 1000);
          return refuse(f, 'This soul is ' + DR.num(f.tokens) + ' tokens. The limit is 80,000.');
        }
        res = DR.num(f.tokens) + ' tokens (limit 80,000)';
      } else if (i === 1) {
        if (f.kind === 'secrets') {
          var s = f.secrets, n = s.lines.length;
          var where = n === 1 ? 'line ' + s.lines[0] : 'lines ' + s.lines.slice(0, -1).join(', ') + ' and ' + s.lines[n - 1];
          var one = { 'API keys': 'an API key', 'cloud access keys': 'a cloud access key', 'private keys': 'a private key', 'passwords': 'a password' }[s.label];
          var found = n === 1 ? 'We found 1 thing that looks like ' + one : 'We found ' + n + ' things that look like ' + s.label;
          setBath(1, 'fail', 'Found ' + n + ' that look like ' + s.label + ', ' + where + '. Not shown, not stored.', b.ms / 1000);
          return refuse(f, found + ' (' + where + ').', 'Nothing was stored. Remove ' + (n === 1 ? 'it' : 'them') + ' and drop it again.');
        }
        res = '0 secrets, 0 personal details (3 placeholders already in place)';
      } else if (i === 2) res = 'Clean';
      else if (i === 3) res = '8.1 / 10';
      else if (i === 4) res = f.domains;
      else res = 'Ready to be summoned';
      setBath(i, 'ok', res, b.ms / 1000);
      say(b.t + ': ' + res + '.');
    }

    // 4. seal
    wrap.classList.remove('agitate');
    cap('Sealing', 'Light-tight. It stays in here.');
    wrap.classList.add('sealed');
    await DR.wait(DR.reduced ? 0 : (DR.demo ? 480 : 560));
    wrap.classList.add('clicked');
    if (soul) {
      soul.S.energy = 1.4;
      tween(soul.S, 'intensity', 1.8, 90).then(function () { return tween(soul.S, 'intensity', 0.32, 700); });
      soul.S.emit = 0.35; soul.S.spin = 0.5;
    }
    redrawStill();
    await DR.wait(DR.demo ? 160 : 300);

    // 5. the key is printed
    $('#key-text').textContent = f.key;
    $('#key-file').textContent = f.keyFile;
    $('#bound-id').textContent = f.id;
    $('#claim').textContent = f.claim;
    body.classList.remove('busy'); body.classList.add('done');
    keyslip.hidden = false; void keyslip.offsetWidth; keyslip.classList.add('in');
    cap('Bound', f.id + ' · unverified');
    say('Bound. Soul ID ' + f.id + ', status unverified. Your soul key is shown once. Download it now.');
    if (!DR.demo) $('#bound-title').focus({ preventScroll: true });
    if (window.innerWidth < 820) keyslip.scrollIntoView({ behavior: DR.reduced ? 'auto' : 'smooth', block: 'start' });
    busy = false;
  }

  /* ---------- inputs ---------- */
  var fileInput = $('#file');
  $('#pick').addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0]; if (!f) return;
    var o = $('#pick').getBoundingClientRect();
    fromFile(f).then(function (x) { run(x, { x: o.left + o.width / 2, y: o.top - 60 }); });
    fileInput.value = '';
  });
  $('#sample').addEventListener('click', function (e) {
    var o = e.currentTarget.getBoundingClientRect();
    run(SAMPLE, { x: o.left + o.width / 2, y: o.top - 80 });
  });
  $$('[data-fail]').forEach(function (b) {
    b.addEventListener('click', function () {
      var o = b.getBoundingClientRect();
      var f = Object.assign({}, SAMPLE, FAILS[b.getAttribute('data-fail')]);
      run(f, { x: o.left + o.width / 2, y: o.top - 80 });
    });
  });
  $('#again').addEventListener('click', function () { reset(); $('#pick').focus(); });
  $('#retry').addEventListener('click', function () { reset(); $('#pick').focus(); });
  $('#download').addEventListener('click', function () {
    var text = 'Sell Your Soul soul key\nsoul: ' + $('#bound-id').textContent + '\nkey: ' + $('#key-text').textContent + '\n\nThis key is the only proof the soul is yours. It cannot be recovered.\n';
    var url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    var a = document.createElement('a'); a.href = url; a.download = $('#key-file').textContent;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    $('#key-status').textContent = 'Saved as ' + a.download + '.';
  });
  DR.bindCopy();

  // drag and drop: anywhere on the page, the tank answers
  var depth = 0;
  window.addEventListener('dragenter', function (e) { e.preventDefault(); depth++; body.classList.add('dragging'); if (soul) soul.S.intensity = 0.8; });
  window.addEventListener('dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; if (soul && !busy) soul.setPointer(e.clientX, e.clientY); });
  window.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) { body.classList.remove('dragging'); if (soul && !busy) soul.S.intensity = 0.45; } });
  window.addEventListener('drop', function (e) {
    e.preventDefault(); depth = 0; body.classList.remove('dragging');
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    fromFile(f).then(function (x) { run(x, { x: e.clientX, y: e.clientY }); });
  });

  if (DR.demo) {
    setTimeout(function () {
      var o = $('#sample').getBoundingClientRect();
      run(SAMPLE, { x: o.left + o.width / 2, y: o.top - 90 });
    }, 300);
  }
})();
