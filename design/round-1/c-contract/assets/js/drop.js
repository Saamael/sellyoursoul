/* ————————————————————————————————————————————————————————————————
   THE NOTARISATION — dissolve, engross, press, deed.
   ———————————————————————————————————————————————————————————————— */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var demo = /[?&]demo=1/.test(location.search);

  var notary = document.getElementById('notary');
  var stage = document.getElementById('well-stage');
  var wispCanvas = document.getElementById('wisp-canvas');
  var hint = document.getElementById('drop-hint');
  var engrossed = document.getElementById('engrossed');
  var recordEmpty = document.getElementById('record-empty');
  var errBox = document.getElementById('notary-error');
  var errText = document.getElementById('err-text');
  var errTitle = document.getElementById('err-title');
  var live = document.getElementById('live-status');
  var die = document.getElementById('seal-die');
  var print = document.getElementById('seal-print');
  var cert = document.getElementById('cert');
  var pickBtn = document.getElementById('pick-btn');
  var sampleBtn = document.getElementById('sample-btn');
  var fileInput = document.getElementById('file-input');

  var busy = false;

  function say(msg) { live.textContent = msg; }

  function fail(title, text) {
    errTitle.textContent = title;
    errText.textContent = text;
    errBox.classList.add('show');
    say(title + '. ' + text);
    errBox.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }
  function clearError() { errBox.classList.remove('show'); }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, reduced ? Math.min(ms, 60) : ms); }); }

  /* ——— secret sweep (real, local, for this demonstration) ——— */
  var SECRET_RULES = [
    { cls: 'API keys', re: /(api[_-]?key|apikey|secret|token|password|passwd)\s*[:=]\s*["']?[A-Za-z0-9_\-\/+]{8,}/i },
    { cls: 'AWS access keys', re: /\bAKIA[0-9A-Z]{16}\b/ },
    { cls: 'private keys', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
    { cls: 'bearer tokens', re: /\b(sk|ghp|xox[baprs])-[A-Za-z0-9\-]{12,}\b/ },
    { cls: 'JSON web tokens', re: /\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{4,}/ }
  ];
  function sweepForSecrets(text) {
    var lines = text.split('\n');
    var found = [];
    lines.forEach(function (ln, i) {
      SECRET_RULES.forEach(function (rule) {
        if (rule.re.test(ln)) found.push({ cls: rule.cls, line: i + 1 });
      });
    });
    return found;
  }

  function fmt(n) { return n.toLocaleString('en-GB'); }

  function randomKey() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    var buf = new Uint8Array(20);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : buf.forEach(function (_, i) { buf[i] = Math.random() * 256; });
    var s = '';
    for (var i = 0; i < 20; i++) s += abc[buf[i] % abc.length];
    return 'ssk_' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16) + '-' + s.slice(16, 20);
  }
  function randomId() {
    var abc = 'abcdefghijkmnpqrstuvwxyz23456789';
    var buf = new Uint8Array(6);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : buf.forEach(function (_, i) { buf[i] = Math.random() * 256; });
    var s = '';
    for (var i = 0; i < 6; i++) s += abc[buf[i] % abc.length];
    return 'soul_' + s;
  }

  /* ——— the dissolve: engraved wisps spiralling into the well ——— */
  function dissolve() {
    return new Promise(function (resolve) {
      if (reduced) { resolve(); return; }
      var rect = stage.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      wispCanvas.width = rect.width * dpr;
      wispCanvas.height = rect.height * dpr;
      var ctx = wispCanvas.getContext('2d');
      ctx.scale(dpr, dpr);

      var mouthEl = document.getElementById('well-mouth');
      var mr = mouthEl.getBoundingClientRect();
      var tx = mr.left + mr.width / 2 - rect.left;
      var ty = mr.top + mr.height / 2 - rect.top;

      var parts = [];
      for (var i = 0; i < 120; i++) {
        var a = Math.random();
        parts.push({
          x: rect.width * (0.18 + 0.64 * Math.random()),
          y: rect.height * (0.04 + 0.30 * Math.random()),
          vx: 0, vy: 0,
          delay: a * 420,
          born: 0, life: 700 + Math.random() * 700,
          ox: Math.random() < 0.18,
          len: 4 + Math.random() * 7
        });
      }
      var t0 = performance.now();
      (function frame(now) {
        var el = now - t0;
        ctx.clearRect(0, 0, rect.width, rect.height);
        var alive = false;
        parts.forEach(function (p) {
          if (el < p.delay) { alive = true; return; }
          if (!p.born) p.born = el;
          var age = el - p.born;
          if (age > p.life) return;
          alive = true;
          var dx = tx - p.x, dy = ty - p.y;
          var dist = Math.max(8, Math.hypot(dx, dy));
          var pull = 0.0016 * age / p.life * 60;
          // inward pull + perpendicular curl: a spiral pour
          p.vx += (dx / dist) * pull + (-dy / dist) * pull * 0.85;
          p.vy += (dy / dist) * pull + (dx / dist) * pull * 0.35;
          p.vx *= 0.96; p.vy *= 0.96;
          p.x += p.vx; p.y += p.vy;
          var fade = 1 - age / p.life;
          var sp = Math.max(0.5, Math.hypot(p.vx, p.vy));
          var ux = p.vx / sp, uy = p.vy / sp;
          ctx.strokeStyle = p.ox ? 'rgba(194,74,90,' + (0.85 * fade).toFixed(3) + ')'
                                 : 'rgba(234,225,203,' + (0.8 * fade).toFixed(3) + ')';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x - ux * p.len, p.y - uy * p.len);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        });
        if (alive) requestAnimationFrame(frame);
        else { ctx.clearRect(0, 0, rect.width, rect.height); resolve(); }
      })(t0);
    });
  }

  /* ——— engrossing the record ——— */
  function engrossLine(no, text, note, ok) {
    var li = document.createElement('li');
    var left = document.createElement('span');
    var n = document.createElement('span');
    n.className = 'stage-no';
    n.textContent = '§' + no;
    left.appendChild(n);
    left.appendChild(document.createTextNode(text));
    var right = document.createElement('span');
    right.className = 'stage-note' + (ok ? ' ok' : '');
    right.textContent = note;
    li.appendChild(left);
    li.appendChild(right);
    engrossed.appendChild(li);
    requestAnimationFrame(function () { li.classList.add('dry'); });
    say('Stage ' + no + ' of 6: ' + text + ' ' + note);
    return li;
  }

  function reset() {
    engrossed.textContent = '';
    recordEmpty.style.display = 'none';
    print.classList.remove('pressed');
    die.classList.remove('descend', 'lift');
    cert.classList.remove('show');
    notary.classList.remove('engrossing');
    clearError();
  }

  function pressSeal() {
    return new Promise(function (resolve) {
      if (reduced) {
        print.classList.add('pressed');
        resolve();
        return;
      }
      die.classList.add('descend');
      setTimeout(function () {
        print.classList.add('pressed');
        say('The seal is pressed. The soul is bound.');
      }, 300);
      setTimeout(function () { die.classList.add('lift'); }, 640);
      setTimeout(resolve, 980);
    });
  }

  function strikeDeed(data) {
    document.getElementById('cert-id').textContent = data.id;
    document.getElementById('cert-claim').textContent = 'sellyoursoul.example/claim/' + data.id.replace('soul_', '');
    document.getElementById('key-string').textContent = data.key;
    var dl = document.getElementById('download-key');
    dl.onclick = function () {
      var body = [
        'SELL YOUR SOUL — DEED OF SOUL',
        'Soul: ' + data.id,
        'Status: unverified',
        'Claim: sellyoursoul.example/claim/' + data.id.replace('soul_', ''),
        '',
        'Soul key (shown once): ' + data.key,
        '',
        'This key is the only proof the soul is yours. The house stores a hash,',
        'not the key. It cannot be recovered. Anyone holding it can replace or',
        'destroy the soul. Keep it as you would keep a deed.'
      ].join('\n');
      var blob = new Blob([body], { type: 'text/plain' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = data.fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    };
    cert.classList.add('show');
    say('Your deed of soul is ready below. The key is shown once.');
    cert.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  /* ——— the full sequence ——— */
  function notarise(data) {
    if (busy) return;
    busy = true;
    reset();
    say('The notarisation begins.');
    hint.textContent = 'The inkwell takes it…';
    dissolve()
      .then(function () {
        notary.classList.add('engrossing');
        return wait(250);
      })
      .then(function () { engrossLine(1, 'Reading ' + data.name + ': ' + fmt(data.tokens) + ' tokens', '(limit 80,000)', false); return wait(600); })
      .then(function () { engrossLine(2, 'Second sweep for secrets and personal data', '0 found · 3 placeholders in place', true); return wait(1200); })
      .then(function () { engrossLine(3, 'Prompt-injection check', 'clean', true); return wait(800); })
      .then(function () { engrossLine(4, 'Quality and originality', '8.1 / 10', true); return wait(1400); })
      .then(function () { engrossLine(5, 'Domains tagged', data.domains, false); return wait(600); })
      .then(function () { engrossLine(6, 'Indexed for soul search', 'entered in the register', true); return wait(500); })
      .then(pressSeal)
      .then(function () {
        var li = engrossLine('✦', 'Bound. The house keeps a hash of the key, never the key.', data.id, true);
        li.style.borderBottom = 'none';
        hint.textContent = 'Sealed and bound.';
        strikeDeed(data);
        busy = false;
      });
  }

  /* ——— inputs ——— */
  function handleFile(file) {
    if (busy || !file) return;
    clearError();
    if (!/\.md$/i.test(file.name)) {
      fail('The house declines this file', "That isn't a soul.md file.");
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || '');
      var tokens = Math.round(text.length / 4);
      if (tokens > 80000) {
        fail('The house declines this soul', 'This soul is ' + fmt(tokens) + ' tokens. The limit is 80,000.');
        return;
      }
      var found = sweepForSecrets(text);
      if (found.length) {
        var lns = found.slice(0, 3).map(function (f) { return f.line; });
        var where = lns.length === 1 ? 'line ' + lns[0] : 'lines ' + lns.join(' and ');
        fail('The house declines this soul',
          'We found ' + found.length + (found.length === 1 ? ' thing that looks' : ' things that look') +
          ' like ' + found[0].cls + ' (' + where + (found.length > 3 ? ', and more' : '') +
          '). Nothing was stored. Remove them and drop it again.');
        return;
      }
      var id = randomId();
      notarise({
        name: file.name,
        tokens: tokens,
        id: id,
        key: randomKey(),
        fileName: id + '.soulkey',
        domains: 'tagged on the house desks'
      });
    };
    reader.onerror = function () { fail('The house declines this file', 'The file could not be read. Try again.'); };
    reader.readAsText(file);
  }

  function useSample() {
    clearError();
    notarise({
      name: 'soul.md',
      tokens: 24812,
      id: 'soul_7qm2x9',
      key: 'ssk_9f3Q-7mXa-2LwT-vK8p-RdZ4',
      fileName: 'the-lightkeeper.soulkey',
      domains: 'architectural visualisation · lighting · client pricing'
    });
  }

  ['dragover', 'dragenter'].forEach(function (ev) {
    notary.addEventListener(ev, function (e) {
      e.preventDefault();
      if (!busy) {
        notary.classList.add('over');
        hint.textContent = 'Release to pour it in.';
      }
    });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    notary.addEventListener(ev, function (e) {
      e.preventDefault();
      notary.classList.remove('over');
      if (!busy) hint.textContent = 'Drag your soul.md onto the inkwell — or choose it below.';
    });
  });
  notary.addEventListener('drop', function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    handleFile(f);
  });

  pickBtn.addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () {
    handleFile(fileInput.files && fileInput.files[0]);
    fileInput.value = '';
  });
  sampleBtn.addEventListener('click', useSample);

  if (demo) setTimeout(useSample, 900);
})();
