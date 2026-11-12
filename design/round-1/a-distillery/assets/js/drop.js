/* Drop: the file dissolves, the vapour enters the flacon, the checks fill it, the stopper seats,
   the wax is pressed and the key is handed over once. */
(function () {
  'use strict';
  var S = window.SYS;
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var stage = $('stage'), vessel = $('vessel'), chip = $('chip');
  var liquidPath = $('d-liquid-path'), meniscus = $('d-meniscus'), haze = $('d-haze'), depth = $('d-depth');
  var sweep = $('d-sweep-band'), beads = $('beads'), caustic = $('d-caustic-el');
  var stopper = $('d-stopper'), waxReveal = $('wax-reveal'), seal = $('d-seal'), sealInner = $('d-seal-inner');
  var tag = $('key-tag'), refusal = $('refusal'), thread = $('thread'), threadPath = $('thread-path');
  var live = $('live');
  var stagesEl = $('stages').children;
  var pickBtn = $('pick-btn'), fileInput = $('file-input'), sampleBtn = $('sample-btn');
  var errBtns = document.querySelectorAll('[data-err]');
  var lbl = { top: $('vl-top'), name: $('vl-name'), l1: $('vl-l1'), l2: $('vl-l2'), l3: $('vl-l3'), id: $('vl-id') };

  var motes = new window.Motes($('motes'));
  root.classList.add(motes.ok ? 'gl' : 'no-gl');
  var busy = false;
  var current = null;

  function say(msg) { live.textContent = ''; setTimeout(function () { live.textContent = msg; }, 30); }
  function wait(ms) { return S.sleep(ms); }
  var reduced = function () { return S.reduced; };

  /* SVG user units -> stage CSS px */
  function pt(x, y) {
    var m = vessel.getScreenCTM(), r = stage.getBoundingClientRect();
    return { x: m.a * x + m.c * y + m.e - r.left, y: m.b * x + m.d * y + m.f - r.top };
  }
  function syncMotes() { var m = pt(100, 26); motes.target.x = m.x; motes.target.y = m.y; }

  /* ---------- Liquid ---------- */
  var level = 276, ltime = 0, agitation = 0;
  function paintLiquid() {
    var a = (1 + agitation * 2.5) * (0.6 + 0.4 * Math.sin(ltime * 0.9));
    haze.setAttribute('y', (level - 2).toFixed(2)); depth.setAttribute('y', (level - 2).toFixed(2));
    var y = level, d = 'M0 ' + (y + Math.sin(ltime * 1.3) * agitation).toFixed(2) + ' Q50 ' + (y - a).toFixed(2) + ' 100 ' + y.toFixed(2) + ' T200 ' + (y - Math.sin(ltime * 1.3) * agitation).toFixed(2);
    meniscus.setAttribute('d', d); liquidPath.setAttribute('d', d + ' V300 H0Z');
    meniscus.setAttribute('stroke-opacity', level < 274 ? '0.9' : '0');
  }
  var lastT = performance.now(), loopOn = false;
  function loop(t) {
    var dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; ltime += dt;
    agitation += (0 - agitation) * Math.min(1, dt * 1.2);
    paintLiquid();
    if (!document.hidden) requestAnimationFrame(loop); else loopOn = false;
  }
  function startLoop() { if (loopOn || reduced()) { paintLiquid(); return; } loopOn = true; lastT = performance.now(); requestAnimationFrame(loop); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) startLoop(); });
  function tween(ms, fn, ease) {
    return new Promise(function (res) {
      if (reduced() || ms <= 0) { fn(1); res(); return; }
      var t0 = performance.now();
      (function step(t) { var k = Math.min(1, (t - t0) / ms); fn(ease ? ease(k) : k); if (k < 1) requestAnimationFrame(step); else res(); })(t0);
    });
  }
  var pour = function (k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  var easeIn = function (k) { return k * k * k; };
  var easeOut = function (k) { return 1 - Math.pow(1 - k, 3); };
  function pourTo(y, ms) { var y0 = level; agitation = Math.max(agitation, 0.8); return tween(ms, function (k) { level = y0 + (y - y0) * k; if (reduced()) paintLiquid(); }, pour); }

  /* ---------- Label typing (typed at the moment of bottling) ---------- */
  function type(el, text, ms) {
    if (reduced()) { el.textContent = text; return Promise.resolve(); }
    var n = text.length; el.textContent = '';
    return tween(ms || Math.min(500, n * 18), function (k) { el.textContent = text.slice(0, Math.round(n * k)); });
  }
  function labelIdle(dragging) {
    lbl.top.textContent = 'SELL YOUR SOUL \u00b7 No. 38';
    lbl.name.textContent = dragging ? 'Let go.' : 'Drop soul.md here';
    ['l1', 'l2', 'l3'].forEach(function (k) { lbl[k].setAttribute('font-size', '6.2'); });
    lbl.l1.textContent = dragging ? 'We\u2019ll take it' : 'onto the flacon,';
    lbl.l2.textContent = dragging ? 'from here.' : 'or choose the file.';
    lbl.l3.textContent = '';
    lbl.id.textContent = 'BATCH ---- \u00b7 UNSEALED';
  }

  /* ---------- Condensation beads ---------- */
  function makeBeads() {
    var r = S.rng('beads'), out = '';
    for (var i = 0; i < 54; i++) {
      var x = 18 + r() * 164, y = 108 + r() * 164;
      if (x > 30 && x < 170 && y > 136 && y < 252) continue;
      var rad = 0.7 + r() * r() * 2.4;
      var dl = Math.round(r() * 900);
      out += '<g class="bead" style="animation-delay:' + dl + 'ms"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + rad.toFixed(2) + '" fill="#ebe2cf" fill-opacity=".1" stroke="#fffaf0" stroke-opacity=".32" stroke-width=".4"/><circle cx="' + (x - rad * 0.35).toFixed(1) + '" cy="' + (y - rad * 0.35).toFixed(1) + '" r="' + (rad * 0.28).toFixed(2) + '" fill="#fffaf0" fill-opacity=".7"/></g>';
    }
    beads.innerHTML = out;
  }
  makeBeads();

  /* ---------- Stopper: lifts from the table, turns upright, seats ---------- */
  var LYING = { x: -70, y: 270, r: 90 }, ABOVE = { x: 100, y: -64, r: 0 }, SEATED = { x: 100, y: 25, r: 0 };
  function setStopper(s) { stopper.setAttribute('transform', 'translate(' + s.x.toFixed(2) + ' ' + s.y.toFixed(2) + ') rotate(' + s.r.toFixed(2) + ')'); }
  async function seatStopper() {
    if (reduced()) { setStopper(SEATED); return; }
    await tween(760, function (k) {
      var arc = Math.sin(Math.PI * k) * 46;
      setStopper({ x: LYING.x + (ABOVE.x - LYING.x) * k, y: LYING.y + (ABOVE.y - LYING.y) * k - arc, r: LYING.r + (ABOVE.r - LYING.r) * Math.min(1, k * 1.3) });
    }, pour);
    await wait(120);
    await tween(380, function (k) { setStopper({ x: 100, y: ABOVE.y + (23.6 - ABOVE.y) * k, r: 0 }); }, easeIn);
    agitation = 1.6;
    await tween(160, function (k) { setStopper({ x: 100, y: 23.6 + (SEATED.y - 23.6) * k, r: 0 }); }, easeOut);
  }

  /* ---------- Reset ---------- */
  function reset() {
    tag.hidden = true; tag.classList.remove('show'); refusal.hidden = true;
    thread.classList.remove('on');
    root.classList.remove('sealed', 'busy'); stage.classList.remove('pouring');
    setStopper(LYING);
    waxReveal.setAttribute('height', '0');
    seal.classList.remove('press'); seal.setAttribute('opacity', '0');
    level = 276; haze.style.opacity = '0'; depth.style.opacity = '0'; caustic.setAttribute('opacity', '0');
    vessel.classList.remove('beaded');
    sweep.setAttribute('opacity', '0');
    for (var i = 0; i < stagesEl.length; i++) { stagesEl[i].className = ''; stagesEl[i].querySelector('.st-val').textContent = ''; }
    labelIdle(false);
    chip.hidden = true; chip.classList.remove('dissolve', 'condense');
    motes.ok && motes.clear();
    paintLiquid();
  }

  function setControls(disabled) {
    [pickBtn, sampleBtn].forEach(function (b) { b.disabled = disabled; });
    errBtns.forEach(function (b) { b.disabled = disabled; });
  }

  /* ---------- The sequence ---------- */
  var STAGES = [
    { ms: 600, level: 236 },
    { ms: 1200, level: 204 },
    { ms: 800, level: 176 },
    { ms: 1400, level: 150 },
    { ms: 600, level: 130 },
    { ms: 500, level: 118 }
  ];

  async function showChip(job, at) {
    syncMotes();
    var p = at || { x: motes.target.x, y: motes.target.y - 72 };
    var r = stage.getBoundingClientRect();
    p.x = Math.max(130, Math.min(r.width - 130, p.x)); p.y = Math.max(96, p.y);
    chip.style.left = p.x + 'px'; chip.style.top = p.y + 'px';
    $('chip-name').textContent = job.name;
    $('chip-size').textContent = job.sizeLine;
    chip.hidden = false; chip.classList.remove('dissolve'); chip.classList.add('condense');
    say('Received ' + job.name + ', ' + job.sizeLine + '.');
    await wait(reduced() ? 300 : 450);
  }

  async function dissolve() {
    var cr = chip.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    chip.classList.remove('condense'); chip.classList.add('dissolve');
    stage.classList.add('pouring');
    haze.style.opacity = '0.42';
    if (motes.ok && !reduced()) {
      motes.burst({ x: cr.left - sr.left, y: cr.top - sr.top, w: cr.width, h: cr.height }, 900);
      pourTo(250, 1300);
      await wait(1200);
    } else { pourTo(250, 0); await wait(400); }
    chip.hidden = true;
  }

  async function runStage(i, job) {
    var li = stagesEl[i], val = li.querySelector('.st-val');
    li.className = 'run';
    say(li.querySelector('.st-name').textContent + '\u2026');
    var fx = null;
    if (i === 1) { // second sweep: a band of cold light passes down the glass; condensation gathers
      sweep.setAttribute('opacity', '1');
      vessel.classList.add('beaded');
      fx = tween(STAGES[i].ms - 80, function (k) { sweep.setAttribute('y', (60 + k * 240).toFixed(1)); }, pour).then(function () { sweep.setAttribute('opacity', '0'); });
    }
    if (i === 0) type(lbl.name, job.handle, 420);
    await wait(STAGES[i].ms);
    if (fx) await fx;
    var res = job.results[i];
    val.textContent = res.text;
    if (!reduced()) { val.classList.remove('condense'); void val.offsetWidth; val.classList.add('condense'); }
    if (!res.ok) { li.className = 'fail'; return false; }
    li.className = 'done';
    pourTo(STAGES[i].level, 700);
    if (i === 2) haze.style.opacity = '0';                          // clean: the haze settles out, the liquid clears
    if (i === 3) { depth.style.opacity = '0.28'; caustic.setAttribute('opacity', '1'); } // quality: the colour deepens
    if (i === 4) {                                                   // domains: notes are typed onto the label
      ['l1', 'l2', 'l3'].forEach(function (k) { lbl[k].setAttribute('font-size', '5.6'); });
      lbl.l1.textContent = ''; lbl.l2.textContent = ''; lbl.l3.textContent = '';
      await type(lbl.l1, 'TOP   ' + job.notes[0], 200);
      type(lbl.l2, 'HEART ' + job.notes[1], 160); await wait(90);
      type(lbl.l3, 'BASE  ' + job.notes[2], 160);
    }
    if (i === 5) type(lbl.id, job.soulId.toUpperCase() + ' \u00b7 UNVERIFIED', 300);
    say(li.querySelector('.st-name').textContent + ': ' + res.text + '.');
    return true;
  }

  async function sealIt(job) {
    root.classList.add('sealed');
    stage.classList.remove('pouring');
    say('Sealing.');
    await seatStopper();
    await tween(520, function (k) { waxReveal.setAttribute('height', (k * 64).toFixed(1)); }, pour);
    sealInner.innerHTML = S.sealSVG(job.key, 'v');
    seal.setAttribute('opacity', '1');
    if (!reduced()) { seal.classList.remove('press'); void seal.getBoundingClientRect(); seal.classList.add('press'); await wait(820); }
    else seal.classList.add('press');
    lbl.top.textContent = 'SELL YOUR SOUL \u00b7 SEALED';
  }

  function drawThread() {
    if (tag.hidden || getComputedStyle(thread).display === 'none') return;
    var a = pt(124, 58), tr = tag.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    var b = { x: tr.left - sr.left + 20, y: tr.top - sr.top + tr.height / 2 };
    var mx = (a.x + b.x) / 2, my = Math.max(a.y, b.y) + 46;
    threadPath.setAttribute('d', 'M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1));
  }
  window.addEventListener('resize', function () { drawThread(); syncMotes(); });

  async function handOver(job) {
    $('key-text').textContent = job.key;
    $('dl-name').textContent = job.keyFile;
    $('soul-id').textContent = job.soulId;
    $('claim').textContent = 'sellyoursoul.example/claim/' + job.soulId.replace('soul_', '');
    $('key-seal').innerHTML = S.sealSVG(job.key, 'k');
    current = job;
    tag.hidden = false;
    tag.classList.remove('show'); void tag.offsetWidth; tag.classList.add('show');
    drawThread(); thread.classList.remove('on'); void thread.getBoundingClientRect(); thread.classList.add('on');
    say('Bound. ' + job.handle + ' is on the shelf, unverified. Your soul key is shown once: download it now.');
    var phone = matchMedia('(max-width: 900px)').matches;
    tag.focus({ preventScroll: !phone || S.demo });
    if (phone && !S.demo) tag.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
  }

  async function refuse(msg, failAt) {
    if (motes.ok && !reduced()) motes.scatter();
    pourTo(276, 900);
    haze.style.opacity = '0';
    stage.classList.remove('pouring');
    lbl.name.textContent = 'Returned';
    lbl.id.textContent = 'NOT BOTTLED \u00b7 NOTHING STORED';
    $('ref-msg').textContent = msg;
    refusal.hidden = false;
    refusal.classList.remove('show'); void refusal.offsetWidth; refusal.classList.add('show');
    say('Not bottled. ' + msg + ' Nothing was stored.');
    var phone = matchMedia('(max-width: 900px)').matches;
    refusal.focus({ preventScroll: !phone });
    if (phone) refusal.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
  }

  async function run(job, at) {
    if (busy) return;
    busy = true; setControls(true);
    reset();
    root.classList.add('busy');
    startLoop();
    await showChip(job, at);
    if (job.reject) {
      chip.classList.remove('condense'); chip.classList.add('dissolve');
      await wait(500); chip.hidden = true;
      await refuse(job.reject);
      busy = false; setControls(false); root.classList.remove('busy');
      return;
    }
    await dissolve();
    for (var i = 0; i < STAGES.length; i++) {
      var ok = await runStage(i, job);
      if (!ok) { await refuse(job.results[i].msg, i); busy = false; setControls(false); root.classList.remove('busy'); return; }
      await wait(60);
    }
    await sealIt(job);
    await wait(200);
    await handOver(job);
    root.classList.remove('busy');
    busy = false; setControls(false);
  }

  /* ---------- Jobs ---------- */
  function okResults(tokens) {
    return [
      { ok: true, text: tokens.toLocaleString('en-GB') + ' tokens (limit 80,000)' },
      { ok: true, text: '0 secrets \u00b7 0 personal details (3 placeholders already in place)' },
      { ok: true, text: 'clean' },
      { ok: true, text: '8.1 / 10' },
      { ok: true, text: 'architectural visualisation \u00b7 lighting \u00b7 client pricing' },
      { ok: true, text: 'indexed' }
    ];
  }
  function sampleJob() {
    return { name: 'sample-soul.md', sizeLine: '24,812 tokens \u00b7 98 KB', handle: 'The Lightkeeper', notes: ['arch. visualisation', 'lighting', 'client pricing'], soulId: 'soul_7qm2x9', key: 'ssk_9f3Q-7mXa-2LwT-vK8p-RdZ4', keyFile: 'the-lightkeeper.soulkey', results: okResults(24812) };
  }
  function errorJob(kind) {
    var j = sampleJob();
    if (kind === 'long') {
      j.name = 'long-soul.md'; j.sizeLine = '96,400 tokens \u00b7 381 KB';
      j.results = [{ ok: false, text: '96,400 tokens (limit 80,000)', msg: 'This soul is 96,400 tokens. The limit is 80,000. Ask your agent to tighten it and drop it again.' }];
    } else if (kind === 'notmd') {
      j.name = 'portfolio.pdf'; j.sizeLine = '2.4 MB';
      j.reject = 'That isn\u2019t a soul.md file. Drop the markdown file your agent wrote.';
    } else if (kind === 'secrets') {
      j.name = 'soul.md';
      j.results = [okResults(24812)[0], { ok: false, text: '2 likely API keys \u00b7 lines 212 and 488', msg: 'We found 2 things that look like API keys (lines 212 and 488). Remove them and drop it again.' }];
    }
    return j;
  }
  var SECRET_PATTERNS = [
    [/\bsk-[A-Za-z0-9_-]{20,}/, 'API key'], [/\bAKIA[0-9A-Z]{16}\b/, 'API key'], [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'API key'],
    [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'API key'], [/\bAIza[0-9A-Za-z_-]{35}\b/, 'API key'], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
    [/\b(password|passwd|pwd)\s*[:=]\s*\S{6,}/i, 'password']
  ];
  function randKey() {
    var cs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', a = new Uint32Array(20), out = [];
    crypto.getRandomValues(a);
    for (var g = 0; g < 5; g++) { var s = ''; for (var i = 0; i < 4; i++) s += cs[a[g * 4 + i] % cs.length]; out.push(s); }
    return 'ssk_' + out.join('-');
  }
  function randId() { var cs = 'abcdefghijkmnpqrstuvwxyz23456789', a = new Uint32Array(6), s = ''; crypto.getRandomValues(a); for (var i = 0; i < 6; i++) s += cs[a[i] % cs.length]; return 'soul_' + s; }
  function list(nums) { return nums.length === 1 ? 'line ' + nums[0] : 'lines ' + nums.slice(0, -1).join(', ') + ' and ' + nums[nums.length - 1]; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  async function fileJob(file) {
    var kb = Math.max(1, Math.round(file.size / 1024));
    var job = { name: file.name, sizeLine: kb + ' KB', notes: ['your top note', 'your heart note', 'your base note'] };
    if (!/\.(md|markdown)$/i.test(file.name)) { job.reject = 'That isn\u2019t a soul.md file. Drop the markdown file your agent wrote.'; return job; }
    var text = file.size > 3e6 ? '' : await file.text();
    var tokens = file.size > 3e6 ? Math.round(file.size / 4) : Math.round(text.length / 4);
    job.sizeLine = tokens.toLocaleString('en-GB') + ' tokens \u00b7 ' + kb + ' KB';
    var fm = /^---[\s\S]*?\n(?:handle|name):\s*"?([^"\n]{2,40})"?/m.exec(text);
    job.handle = fm ? fm[1].trim() : file.name.replace(/\.(md|markdown)$/i, '').replace(/[-_]+/g, ' ');
    var dm = /\ndomain:\s*"?([^"\n]{2,60})"?/.exec(text);
    if (dm) job.notes[0] = dm[1].trim().toLowerCase().slice(0, 22);
    job.soulId = randId(); job.key = randKey();
    job.keyFile = job.handle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.soulkey';
    var res = okResults(tokens);
    res[4].text = dm ? dm[1].trim().toLowerCase() : 'tagged from your sections';
    if (tokens > 80000) {
      job.results = [{ ok: false, text: tokens.toLocaleString('en-GB') + ' tokens (limit 80,000)', msg: 'This soul is ' + tokens.toLocaleString('en-GB') + ' tokens. The limit is 80,000. Ask your agent to tighten it and drop it again.' }];
      return job;
    }
    var hits = [], lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) for (var p = 0; p < SECRET_PATTERNS.length; p++) if (SECRET_PATTERNS[p][0].test(lines[i])) { hits.push({ line: i + 1, cls: SECRET_PATTERNS[p][1] }); break; }
    if (hits.length) {
      var classes = hits.map(function (h) { return h.cls; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
      var what = classes.length === 1 ? (hits.length === 1 ? 'thing that looks like an ' + classes[0] : 'things that look like ' + classes[0] + 's') : (hits.length === 1 ? 'thing that looks like a secret' : 'things that look like secrets');
      if (classes.length === 1 && hits.length === 1 && !/^[aeiou]/i.test(classes[0])) what = 'thing that looks like a ' + classes[0];
      var nums = hits.slice(0, 6).map(function (h) { return h.line; });
      job.results = [res[0], { ok: false, text: plural(hits.length, 'likely ' + (classes.length === 1 ? classes[0] : 'secret')) + ' \u00b7 ' + list(nums), msg: 'We found ' + hits.length + ' ' + what + ' (' + list(nums) + (hits.length > 6 ? ', and more' : '') + '). Remove ' + (hits.length === 1 ? 'it' : 'them') + ' and drop it again.' }];
      return job;
    }
    job.results = res;
    return job;
  }

  /* ---------- Inputs ---------- */
  pickBtn.addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', async function () { var f = fileInput.files[0]; if (f) run(await fileJob(f)); fileInput.value = ''; });
  sampleBtn.addEventListener('click', function () { run(sampleJob()); });
  errBtns.forEach(function (b) { b.addEventListener('click', function () { run(errorJob(b.getAttribute('data-err'))); }); });
  $('retry-btn').addEventListener('click', function () { reset(); pickBtn.focus(); });
  $('again-btn').addEventListener('click', function () { reset(); pickBtn.focus(); });
  $('download-btn').addEventListener('click', function () {
    if (!current) return;
    var body = '# Sell Your Soul: soul key\n# The only proof that this soul is yours. Keep it next to soul.md. It is shown once.\n# We keep only a hash of it and cannot recover it.\nsoul_id: ' + current.soulId + '\nsoul_key: ' + current.key + '\nclaim: https://sellyoursoul.example/claim/' + current.soulId.replace('soul_', '') + '\n';
    var url = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
    var a = document.createElement('a'); a.href = url; a.download = current.keyFile; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    $('key-status').textContent = 'Downloaded ' + current.keyFile + '. Keep it next to soul.md.';
  });
  S.bindCopy(tag);

  var depthCount = 0;
  function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') > -1; }
  window.addEventListener('dragenter', function (e) {
    if (!hasFiles(e) || busy) return;
    e.preventDefault(); depthCount++;
    if (depthCount === 1) { root.classList.add('dragging'); labelIdle(true); syncMotes(); motes.ok && !reduced() && motes.setIdle(true); }
  });
  window.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = busy ? 'none' : 'copy'; } });
  function endDrag() { depthCount = 0; root.classList.remove('dragging'); if (!busy) labelIdle(false); motes.ok && motes.setIdle(false); }
  window.addEventListener('dragleave', function (e) { if (!hasFiles(e)) return; depthCount = Math.max(0, depthCount - 1); if (!depthCount) endDrag(); });
  window.addEventListener('drop', async function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault(); endDrag();
    if (busy) return;
    var f = e.dataTransfer.files[0]; if (!f) return;
    var sr = stage.getBoundingClientRect();
    var at = (e.clientX >= sr.left && e.clientY >= sr.top && e.clientY <= sr.bottom) ? { x: e.clientX - sr.left, y: e.clientY - sr.top } : null;
    run(await fileJob(f), at);
  });

  reset();
  startLoop();
  syncMotes();
  if (S.demo) setTimeout(function () { run(sampleJob()); }, 400);
})();
