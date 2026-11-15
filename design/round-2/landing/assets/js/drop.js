/* Sell your soul: drop soul.md, watch the scan, the soul goes into the jar, the key comes once.
   Live: the file goes to POST /api/souls (NDJSON), and the server's scan is the authority: each stage it
   reports moves a row of the checklist, and a failure shows the server's own words (class and line, never the
   matched text). The soul key comes from the server once, is shown once, never stored, never logged, never put
   in a URL path or query. The claim link keeps it after '#', which browsers never send. A passing upload is
   live at once (the reply says state "live"). Only if the server could not make it live in the same request
   does "Confirm this version" appear (POST /api/soul/versions/:n/publish, soul key in the Authorization header).
   States by URL: drop.html?state=idle|dragging|reading|scanning|sealing|key
     failures: too-large|not-a-soul|secrets|names|thin|hidden-orders|rate-limited|network
     add &test=0 to show a soul that is not the test soul. */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const { el } = F;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const FAILS = ['too-large', 'not-a-soul', 'secrets', 'names', 'thin', 'hidden-orders', 'rate-limited', 'network'];
  const STATES = ['idle', 'dragging', 'reading', 'scanning', 'sealing', 'key', ...FAILS];
  const STATE = STATES.includes(F.params.get('state')) ? F.params.get('state') : '';
  const fixed = Boolean(STATE);

  const jar = $('jar'), stage = $('jar-stage'), paper = $('paper'), paperName = $('paper-name');
  const zone = $('zone'), zoneTitle = $('zone-title'), zoneSub = $('zone-sub'), zoneStatus = $('zone-status'), file = $('soul-file');
  const intro = $('intro'), scanBox = $('scan-box'), keyBox = $('key-box');
  const scanList = $('scan'), scanBanner = $('scan-banner'), fileLine = $('file-line'), scanTitle = $('scan-title');
  const soulFig = $('jar-soul'), lid = jar.querySelector('.jar-lid'), dropKey = $('drop-key');

  /* ---------- art and motion ---------- */
  const soul = F.ghost(soulFig, { float: true, lift: 0.04 });
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));
  let keySwing = null;

  /* ---------- the scan: one row per stage (03 §3.2, as the brief names them) ---------- */
  const STAGES = [
    { id: 'format', title: 'Format and size', run: 'Reading the frontmatter and sections…' },
    { id: 'secrets', title: 'Secrets', run: 'Looking for API keys, private keys and passwords…' },
    { id: 'personal', title: 'Personal details', run: 'Looking for emails, phone numbers and names…' },
    { id: 'orders', title: 'Hidden orders', run: 'Looking for text that gives orders to an AI…' },
    { id: 'quality', title: 'Quality', run: 'Reading for real know-how…' },
    { id: 'tags', title: 'Tags and search', run: 'Tagging your soul and adding it to soul search…' },
  ];
  const rows = {};
  function buildScan() {
    scanList.replaceChildren(...STAGES.map((s) => {
      const detail = el('span', { class: 'scan-detail', text: 'Waiting' });
      const li = el('li', { 'data-step': 'waiting' }, el('span', { class: 'scan-mark', 'aria-hidden': 'true' }), el('span', {}, el('b', { text: s.title }), detail), el('span', { class: 'scan-time' }));
      rows[s.id] = { li, detail, time: li.lastElementChild };
      return li;
    }));
  }
  function step(id, status, text, ms) {
    const r = rows[id];
    r.li.dataset.step = status;
    r.detail.textContent = text;
    r.time.textContent = ms != null && status !== 'running' ? `${(ms / 1000).toFixed(1)} s` : '';
    r.li.setAttribute('aria-label', `${STAGES.find((s) => s.id === id).title}: ${status}. ${text}`);
    // The paper gives one small hop per passed stage, as if stamped.
    if (status === 'passed' && !F.still()) paper.animate([{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-4deg) scale(1.04, .97)', offset: 0.4 }, { transform: 'scale(1.06, .9)', offset: 0.75 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
  }

  /* ---------- failures: what happened, nothing was saved, what to do (voice.md, 03 §3.2) ---------- */
  const FAIL = {
    'too-large': { at: 'format', detail: (f) => `${f.tokens.toLocaleString('en-GB')} tokens of 80,000`, title: 'This soul is too long.', body: (f) => `It is ${f.tokens.toLocaleString('en-GB')} tokens. The limit is 80,000. Nothing was saved. Trim it and drop it again.` },
    'not-a-soul': { at: 'format', detail: () => 'Not in the soul format', title: 'That isn’t a soul.md file.', body: () => 'It needs an about section and parts headed “## id: Title”, the shape the prompt writes. Nothing was saved. Ask your agent to run the prompt again, then drop the new file.' },
    secrets: { at: 'secrets', detail: (f) => f.secretLine, title: (f) => f.secretTitle, body: (f) => f.secretOne ? `${f.secretWhere} Nothing was saved. Remove it and drop the file again. If it was real, replace it with a new one where you got it.` : `${f.secretWhere} Nothing was saved. Remove them and drop the file again. If they were real, replace them with new ones where you got them.` },
    names: { at: 'personal', detail: () => 'Names on lines 40, 41 and 97', title: 'We found what look like 3 names of people or clients.', body: () => 'They are on lines 40, 41 and 97. Nothing was saved. Replace them with placeholders such as [client] and drop the file again.' },
    thin: { at: 'quality', detail: (f) => f.small ? `${f.tokens.toLocaleString('en-GB')} tokens of at least 2,000` : '3 of 10: mostly general advice', title: 'Not enough of you in here yet.', body: (f) => f.small ? `This soul is ${f.tokens.toLocaleString('en-GB')} tokens, and a soul needs at least 2,000. Nothing was saved. Add more of your own judgement and try again.` : 'This soul reads as advice anyone could find. Nothing was saved. Add your own prices, mistakes and rules of thumb, then try again.' },
    'hidden-orders': { at: 'orders', detail: (f) => `Found on line ${f.orderLine}`, title: 'We found text that gives orders to an AI.', body: (f) => `It is on line ${f.orderLine}. Nothing was saved. A soul holds advice for people. Remove it and drop the file again.` },
    'rate-limited': { at: null, title: 'That’s a lot of drops in one minute.', body: () => 'Nothing was saved. Wait a minute, then drop your soul again.' },
    network: { at: 'personal', detail: () => 'Stopped: the connection dropped', title: 'The scan couldn’t finish.', body: () => 'The connection dropped before the scan was done. Nothing was saved. Check your connection and drop the file again.' },
  };
  const val = (v, f) => (typeof v === 'function' ? v(f) : v);
  function showFail(kind, f) {
    const d = kind === 'live' ? { at: f.at, detail: () => 'Stopped here', title: f.title, body: f.body } : FAIL[kind];
    setState(kind === 'live' ? (f.again ? 'network' : 'not-a-soul') : kind);
    if (d.at) {
      STAGES.forEach((s) => { if (rows[s.id].li.dataset.step === 'running') step(s.id, 'waiting', 'Not reached'); });
      step(d.at, 'failed', val(d.detail, f));
      let after = false;
      STAGES.forEach((s) => { if (s.id === d.at) after = true; else if (after) step(s.id, 'waiting', 'Not reached'); });
    }
    const title = val(d.title, f), body = val(d.body, f);
    const again = kind === 'live' ? f.again : kind === 'rate-limited' || kind === 'network';
    if (kind === 'live' && !d.at) STAGES.forEach((s) => { if (rows[s.id].li.dataset.step === 'running') step(s.id, 'waiting', 'Not reached'); });
    scanBanner.replaceChildren(el('div', { class: 'banner is-error on-night' },
      el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '×' }),
      el('div', { class: 'banner-body' }, el('p', { class: 'banner-title', text: title }), el('p', { text: body }), ...((kind === 'live' && f.extra) || []),
        el('div', { class: 'patch-row' },
          el('span', { class: 'patch patch-coral patch-sm' }, el('input', { type: 'file', accept: '.md,text/markdown,text/plain', 'aria-label': 'Choose another soul.md', onchange: (e) => take(e.target.files[0], e.target) }), el('span', { text: again ? 'Choose the file again' : 'Choose a new file' })),
          again && lastFile ? el('button', { class: 'patch patch-cream patch-sm', type: 'button', onclick: () => take(lastFile) }, el('span', { text: 'Try again' })) : null))));
    scanTitle.replaceChildren(again ? 'The scan ' : 'Your soul ', el('em', { text: again ? 'paused' : 'stayed out' }), '.');
    F.announce(`${title} ${body}`);
  }

  /* ---------- page states ---------- */
  let state = 'idle';
  function setState(s) {
    state = s;
    document.body.dataset.state = s;
    const fail = FAILS.includes(s);
    jar.dataset.state = fail ? 'error' : s;
    intro.hidden = !['idle', 'dragging', 'reading'].includes(s);
    scanBox.hidden = !(['scanning', 'sealing'].includes(s) || fail);
    keyBox.hidden = s !== 'key';
    zone.dataset.state = { dragging: 'dragging', reading: 'checking' }[s] || 'idle';
    zoneStatus.textContent = { dragging: 'Let go to drop your soul.', reading: '' }[s] ?? '';
    if (s !== 'key') { dropKey.classList.remove('is-in'); }
    if (s !== 'key') jar.classList.remove('has-tag', 'is-sewing');
    if (['idle', 'dragging', 'reading'].includes(s)) { jar.classList.remove('is-sealed'); paper.classList.remove('is-empty'); soulFig.style.visibility = ''; soulFig.getAnimations().forEach((a) => a.cancel()); lid.getAnimations().forEach((a) => a.cancel()); }
    if (fail || s === 'idle') { soul.eyesClosed = false; }
  }

  /* ---------- the drop: the file goes to the server, its scan events move the checklist ---------- */
  const MAX_BYTES = 750_000;                         // the server's limit (src/souls/upload.ts)
  const kb = (n) => (n < 1024 ? `${n} bytes` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  // Server stage -> checklist row. read, size and format share the first row.
  const ROW_OF = { read: 'format', size: 'format', format: 'format', secrets: 'secrets', injection: 'orders', check: 'quality', commit: 'tags' };
  // Server error code -> the row that failed and the banner title. The body is always the server's own message.
  const LIVE_FAIL = {
    file_too_big: ['format', 'This soul is too long.'],
    not_text: ['format', 'That file isn’t plain text.'],
    not_in_format: ['format', 'That isn’t a soul.md file yet.'],
    format_problems: ['format', 'The chunk format has problems.'],
    secret_found: ['secrets', 'We found something that looks like a secret.'],
    names_found: ['personal', 'We found personal details.'],
    injection_found: ['orders', 'We found text that gives orders to an AI.'],
    hidden_text: ['orders', 'We found hidden text.'],
    too_thin: ['quality', 'Not enough of you in here yet.'],
    quota_full: ['quality', 'That’s today’s uploads from this network.'],
    scan_unavailable: [null, 'The scan couldn’t finish.'],
    rate_limited: [null, 'That’s a lot of drops in one minute.'],
    network: [null, 'The scan couldn’t finish.'],
  };
  const titleOf = (text) => { const m = /^# (.+?)\s*$/m.exec(text); return (m ? m[1] : 'Your soul').trim().slice(0, 40); };
  const isTestSoul = (text, name) => name === 'The Night Window' && /A test soul for trying the drop page/.test(text.slice(0, 600));

  // A fast pre-check in this browser, so an obvious secret never leaves it. The server's scan is the authority.
  const SECRET_RULES = [   // classes and shapes only (03 §3.3); a match is never shown, stored or logged
    ['API key', /\b(?:ssk|sak)_[0-9A-HJKMNP-TV-Z]{38}\b/i],
    ['API key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/],
    ['API key', /\b(?:gh[pousr]_|github_pat_|glpat-|xox[abposr]-|hf_|npm_)[A-Za-z0-9_]{20,}/],
    ['cloud key', /\bA(?:KIA|SIA|GPA)[A-Z0-9]{16}\b|\bAIza[0-9A-Za-z_-]{35}\b/],
    ['private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY/],
    ['web token', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
    ['password in an address', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s@/]+@/i],
    ['password', /\b(?:api[_-]?key|secret|passw(?:or)?d|pwd|bearer)\b\s*[:=]\s*["']?(?![[<{]|x{6,}|\*{4,})[^\s"']{8,}/i],
  ];
  function localSecret(text) {
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) for (const [cls, re] of SECRET_RULES) if (re.test(lines[i])) return { cls, line: i + 1 };
    return null;
  }

  let lastFile = null, busy = false, soulKey = '', reply = null;
  async function take(f, input) {
    if (!f || busy) return;
    if (input) input.value = '';
    lastFile = f;
    busy = true;
    try {
      setState('reading');
      paperName.textContent = f.name.slice(0, 32);
      const shown = `${f.name.slice(0, 60)}, ${kb(f.size)}`;
      zoneStatus.textContent = `Reading ${shown}…`;
      F.announce(`Reading ${shown}.`);
      fileLine.innerHTML = '<svg aria-hidden="true"><use href="#scroll"/></svg>';
      fileLine.append(shown);
      const meta = { name: 'Your soul', test: false, bytes: f.size };
      if (f.size <= MAX_BYTES) {
        try { const text = await f.text(); meta.name = titleOf(text); meta.test = isTestSoul(text, meta.name); meta.secret = localSecret(text); } catch { /* the server says what is wrong */ }
      }
      await upload(f, meta);
    } finally { busy = false; }
  }

  async function upload(f, meta) {
    buildScan();
    setState('scanning');
    scanTitle.replaceChildren('Reading ', el('em', { text: 'your soul' }), '.');
    scanBanner.replaceChildren();
    F.announce('The scan has started.');
    scanTitle.focus({ preventScroll: true });
    if (f.size > MAX_BYTES) {
      step('format', 'running', STAGES[0].run);
      await wait(300);
      return liveFail('file_too_big', `This soul is ${f.size.toLocaleString('en-US')} bytes. The limit is ${MAX_BYTES.toLocaleString('en-US')}. Nothing was saved. Trim it and drop it again.`);
    }
    if (meta.secret) {
      step('format', 'passed', 'Read in this browser');
      step('secrets', 'running', STAGES[1].run);
      await wait(300);
      return liveFail('secret_found', `Line ${meta.secret.line} looks like ${/^[aeiou]/i.test(meta.secret.cls) ? 'an' : 'a'} ${meta.secret.cls}. Nothing left this browser. Remove it and drop the file again.`);
    }
    const started = {};
    const pace = F.still() ? 60 : 260;                // the stages arrive fast; give each row a beat
    let res;
    try {
      res = await fetch('/api/souls', { method: 'POST', body: f, headers: { 'Content-Type': 'text/markdown; charset=utf-8', Accept: 'application/x-ndjson' }, cache: 'no-store', credentials: 'omit' });
    } catch { return liveFail('network', 'The connection dropped before the scan was done. Nothing was saved. Check your connection and drop the file again.'); }
    if (!(res.headers.get('content-type') || '').includes('ndjson')) {
      let body = null;
      try { body = await res.json(); } catch { /* not JSON */ }
      const e = (body && body.error) || {};
      return liveFail(e.code || 'scan_unavailable', e.message || 'The scan could not finish. Nothing was saved. Try again in a minute.');
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    const events = [];
    const handle = async (ev) => {
      if (ev.type === 'stage') {
        const row = ROW_OF[ev.stage];
        if (!row) return;
        if (ev.state === 'running') {
          if (!started[row]) { started[row] = Date.now(); step(row, 'running', STAGES.find((x) => x.id === row).run); if (row === 'secrets') step('personal', 'running', STAGES.find((x) => x.id === 'personal').run); }
          return;
        }
        if (ev.state === 'passed') {
          await wait(pace);
          const ms = Date.now() - (started[row] || Date.now());
          if (ev.stage === 'size') return;
          if (ev.stage === 'read') return;
          if (ev.stage === 'format') step('format', 'passed', `${plural(ev.chunks || 0, 'chunk')}, ${kb(meta.bytes)} of 750 KB`, ms);
          else if (ev.stage === 'secrets') {
            step('secrets', 'passed', 'No keys found', ms);
            step('personal', 'passed', ev.redacted ? `${plural(ev.redacted, 'contact detail')} replaced with placeholders` : 'None found', ms);
          } else if (ev.stage === 'injection') step('orders', 'passed', 'None found', ms);
          else if (ev.stage === 'check') step('quality', 'passed', `${ev.quality ?? '?'} of 10`, ms);
          else if (ev.stage === 'commit') step('tags', 'passed', 'Saved and indexed.', ms);
        }
        return;
      }
      if (ev.type === 'error') {
        const e = ev.error || {};
        return liveFail(e.code || 'scan_unavailable', e.message || 'The scan could not finish. Nothing was saved. Try again in a minute.', e);
      }
      if (ev.type === 'done') {
        reply = ev;
        const tags = (ev.check && ev.check.tags) || [];
        if (tags.length) rows.tags.detail.textContent = `Tagged: ${tags.slice(0, 3).join(', ')}. ${ev.state === 'live' ? 'Live.' : 'Saved as a draft.'}`;
        await seal({ ...meta, reply: ev });
      }
    };
    let ended = false;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (value) buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          let ev;
          try { ev = JSON.parse(line); } catch { continue; }
          if (ev.type === 'error' || ev.type === 'done') ended = true;
          await handle(ev);
        }
        if (done) break;
      }
    } catch { if (!ended) return liveFail('network', 'The connection dropped before the scan was done. Nothing was saved. Check your connection and drop the file again.'); }
    if (!ended) return liveFail('scan_unavailable', 'The scan could not finish. Nothing was saved. Try again in a minute.');
  }

  function liveFail(code, message, err = {}) {
    const [at, title] = LIVE_FAIL[code] || [null, 'Your soul stayed out.'];
    const extra = [];
    if (Array.isArray(err.problems) && err.problems.length) {
      const shownProblems = err.problems.slice(0, 5).map((p) => `${p.line ? `Line ${p.line}` : 'Somewhere'}${p.id ? ` (${p.id})` : ''}: ${String(p.code || '').replace(/_/g, ' ')}${p.detail && typeof p.detail === 'object' ? `, ${Object.entries(p.detail).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ')}` : ''}.`);
      extra.push(el('ul', { class: 'problems' }, shownProblems.map((t) => el('li', { text: t }))));
    }
    showFail('live', { at, title, body: message, again: code === 'rate_limited' || code === 'network' || code === 'scan_unavailable', extra });
  }

  /* ---------- the sealing: the soul rises out of the paper, floats into the jar, the lid comes down ----------
     A stop-motion clip may replace this later: give #jar data-frames="assets/anim/jar/%03d.webp" and
     data-count="48" and the frame player below plays it on the canvas instead. Both end on the sealed jar. */
  async function seal(r) {
    setState('sealing');
    F.announce(`${r.name || 'Your soul'} passed the scan. Sealing the jar.`);
    if (F.still()) { jar.classList.add('is-sealed'); await wait(300); return showKey(r); }
    if (jar.dataset.frames) await playFrames(jar); else await sealMotion();
    jar.classList.add('is-sealed');
    sewTag((r && r.name) || 'Your soul', true);
    await wait(1200);
    showKey(r);
  }

  function box(node) { const a = jar.getBoundingClientRect(), b = node.getBoundingClientRect(); return { x: b.left + b.width / 2 - a.left, y: b.top + b.height / 2 - a.top, w: b.width, W: a.width, H: a.height }; }
  async function sealMotion() {
    const end = box(soulFig), from = box(paper);
    const dx = from.x - end.x, dy = from.y - end.y;
    const top = -end.H * 0.6;                      // the high point: above the jar mouth
    soulFig.style.visibility = 'visible';
    soul.gaze = { x: innerWidth * 0.3, y: -200 };
    const rise = soulFig.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(.18)`, opacity: 0 },
      { transform: `translate(${dx * 0.7}px, ${dy * 0.4}px) scale(.42)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${dx * 0.25}px, ${top}px) scale(.62)`, opacity: 1, offset: 0.62 },
      { transform: `translate(0px, ${top * 0.95}px) scale(.68)`, opacity: 1, offset: 0.75 },
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    ], { duration: 2300, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
    paper.classList.add('is-empty');
    await wait(1500);
    soul.gaze = null;
    await wait(500);
    soul.eyesClosed = true;                         // it falls asleep as it settles
    const fall = lid.animate([
      { transform: 'translateY(-150%) rotate(-10deg)', opacity: 0 },
      { transform: 'translateY(-90%) rotate(4deg)', opacity: 1, offset: 0.35 },
      { transform: 'translateY(4%) rotate(0deg) scale(1.04, .92)', opacity: 1, offset: 0.82 },
      { transform: 'translateY(0) rotate(0deg) scale(1)', opacity: 1 },
    ], { duration: 900, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
    await rise.finished;
    await fall.finished;
    // Two small twists as the cover is tied down, then the jar settles.
    await lid.animate([
      { transform: 'translateY(0) rotate(0deg)' }, { transform: 'translateY(-1%) rotate(-4deg)', offset: 0.25 },
      { transform: 'translateY(0) rotate(1deg)', offset: 0.5 }, { transform: 'translateY(-1%) rotate(-3deg)', offset: 0.75 },
      { transform: 'translateY(0) rotate(0deg)' },
    ], { duration: 600, easing: 'ease-in-out', fill: 'forwards' }).finished;
    jar.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03, .97)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'ease-out' });
  }

  // The name tag: sewn on after the seal; already there under reduced motion and in fixed states.
  function sewTag(name, animate) {
    $('jar-tag-name').textContent = name;
    jar.classList.remove('is-sewing');
    jar.classList.add('has-tag');
    if (animate && !F.still()) { void jar.offsetWidth; jar.classList.add('is-sewing'); }
  }

  async function playFrames(host) {               // the frame player that can take the motion's place
    const c = $('jar-frames'), x = c.getContext('2d'), n = Number(host.dataset.count) || 0, pat = host.dataset.frames;
    if (!n || !pat) return;
    const imgs = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = pat.replace('%03d', String(i + 1).padStart(3, '0')); })));
    c.hidden = false; c.width = imgs[0] ? imgs[0].naturalWidth : 760; c.height = imgs[0] ? imgs[0].naturalHeight : 1166;
    host.classList.add('is-framed');
    for (const im of imgs) { x.clearRect(0, 0, c.width, c.height); if (im) x.drawImage(im, 0, 0); await wait(1000 / 12); }   // on twos
    c.hidden = true; host.classList.remove('is-framed');
  }

  /* ---------- the key, shown once ---------- */
  const SLUG = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'soul';
  let soulName = 'The Night Window', downloaded = false, keyFile = null, isTest = true;
  const claimLink = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}key#${soulKey}`;
  function showKey(r) {
    const live = r && r.reply;
    soulKey = live ? live.soul_key || '' : F.keys.mint('soul');     // review states show a look-alike, never stored
    keyFile = live ? live.key_file : null;
    soulName = (r && r.name) || 'The Night Window';
    isTest = r ? r.test !== false : true;
    setState('key');
    if (!jar.classList.contains('has-tag')) sewTag(soulName, false);
    const wentLive = Boolean(live && live.state === 'live');
    $('key-lede').textContent = live
      ? wentLive
        ? isTest
          ? `${soulName} passed the scan and is live but private: the test soul never shows in soul search. Here is its soul key.`
          : `${soulName} passed the scan and is live as an Unverified soul. Here is its soul key.`
        : `${soulName} passed the scan and is saved as a draft. Save its soul key, then confirm this version to make it live.`
      : isTest
        ? `${soulName} passed the scan. Here is its soul key.`
        : `${soulName} passed the scan and is live as an Unverified soul. Here is its soul key.`;
    $('test-note').hidden = !isTest;
    const liveNote = $('live-note');
    liveNote.hidden = !wentLive;
    if (wentLive) {
      const count = `${plural(live.chunk_count || 0, 'chunk')} in this version. `;
      if (isTest) liveNote.replaceChildren(count, 'You can replace or delete it later with its soul key.');
      else liveNote.replaceChildren(count, el('a', { class: 'link', href: `summon.html?soul=${encodeURIComponent(live.slug)}`, text: 'Ask it a question' }), '. You can replace or delete it later with its soul key.');
    }
    const conf = $('confirm-box');
    conf.hidden = !live || wentLive;
    $('confirm-status').textContent = '';
    $('confirm').disabled = false;
    $('confirm').firstElementChild.textContent = 'Confirm this version';
    if (live) {
      const changed = `${plural(live.chunk_count || 0, 'chunk')} in this version.`;
      $('confirm-note').textContent = isTest
        ? `${changed} The test soul stays private after you confirm it: it never shows in soul search.`
        : `${changed} Until you confirm it, nobody can ask it.`;
    }
    setShown(false);
    keyTitle().focus({ preventScroll: true });
    F.announce(`Your soul is in the jar. Save your soul key now: it is shown once. Use Download your key.`);
    dropKey.classList.add('is-in');
    if (!keySwing) keySwing = F.swing(dropKey, { k: 1.2, period: 2.2 });
    F.lower(dropKey, { from: 360, period: 1.1, zeta: 0.45, onSettle: () => keySwing.kick(18) });
  }
  const keyTitle = () => $('key-title');
  let shown = false;
  function setShown(on) {
    shown = on;
    const show = $('show-link'), claim = $('claim');
    show.setAttribute('aria-pressed', String(on));
    show.firstElementChild.textContent = on ? 'Hide' : 'Show';
    claim.replaceChildren(on ? el('span', { text: claimLink() }) : el('span', { class: 'once-mask', text: '/key#••••••••••••••••••••••••' }));
    if (!on) claim.setAttribute('aria-label', 'Claim link, hidden'); else claim.removeAttribute('aria-label');
  }
  $('show-link').addEventListener('click', () => setShown(!shown));
  $('copy-link').addEventListener('click', async () => {
    const ok = await F.copyText(claimLink());
    $('link-status').textContent = ok ? 'Copied your claim link. Keep it somewhere only you can read.' : 'Copy did not work here. Press Show, then select the link and copy it by hand.';
    if (ok) downloaded = true;
  });
  $('download-key').addEventListener('click', () => {
    const name = keyFile ? keyFile.name : `${SLUG(soulName)}.soulkey`;
    const body = keyFile ? keyFile.content : [
      '# Sell Your Soul: soul key (review state: this key opens nothing)',
      `soul_key: ${soulKey}`,
      '',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
    const a = el('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    downloaded = true;
    $('dl-status').textContent = `Your browser is saving ${name}. Keep it somewhere safe, like an encrypted folder or a USB stick.`;
  });
  $('confirm').addEventListener('click', async () => {
    if (!reply || fixed) return;
    const btn = $('confirm'), status = $('confirm-status');
    btn.disabled = true;
    status.textContent = 'Confirming this version…';
    try {
      const res = await fetch(`/api/soul/versions/${encodeURIComponent(reply.version)}/publish`, {
        method: 'POST', headers: { Authorization: `Bearer ${soulKey}`, Accept: 'application/json' }, cache: 'no-store', credentials: 'omit',
      });
      let body = null;
      try { body = await res.json(); } catch { /* not JSON */ }
      if (!res.ok) throw new Error((body && body.error && body.error.message) || 'Something went wrong on our side. Nothing was changed. Try again in a moment.');
      btn.firstElementChild.textContent = 'Confirmed';
      if (isTest) {
        status.replaceChildren('Confirmed. The test soul is live but private, so it never shows in soul search.');
      } else {
        status.replaceChildren(`${soulName} is live as an Unverified soul. `, el('a', { class: 'link', href: `summon.html?soul=${encodeURIComponent(reply.slug)}`, text: 'Ask it a question' }), '.');
      }
      F.announce(status.textContent);
    } catch (e) {
      btn.disabled = false;
      status.textContent = e.message || 'The connection dropped. Nothing was changed. Try again.';
      F.announce(status.textContent);
    }
  });
  addEventListener('beforeunload', (e) => { if (state === 'key' && !downloaded && !fixed) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- input: picker, drop anywhere, the jar, the test soul ---------- */
  file.addEventListener('change', () => take(file.files[0], file));
  jar.addEventListener('click', () => { if (['idle', 'dragging'].includes(state) || FAILS.includes(state)) file.click(); });
  $('use-test').addEventListener('click', async () => {
    if (busy) return;
    try {
      const res = await fetch('assets/samples/test-soul.md');
      const blob = await res.blob();
      take(new File([blob], 'soul.md', { type: 'text/markdown' }));
    } catch { showFail('network', {}); }
  });
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const canDrop = () => !busy && (['idle', 'dragging', 'key'].includes(state) || FAILS.includes(state));
  addEventListener('dragenter', (e) => { if (!hasFiles(e) || !canDrop()) return; depth++; if (state !== 'key') setState('dragging'); });
  addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth && state === 'dragging') setState('idle'); });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; if (canDrop() && state !== 'key') take(e.dataTransfer.files[0]); });

  /* ---------- fixed states, for review and screenshots ---------- */
  const TEST = F.params.get('test') !== '0';
  const CANNED = { tokens: 21400, personal: '2 emails replaced with [email]', score: 8, tags: ['dusk lighting', 'client pricing'], name: TEST ? 'The Night Window' : 'Quiet Hours', test: TEST,
    secretTitle: 'We found 2 things that look like API keys.', secretLine: '2 API keys, lines 212 and 488', secretWhere: 'They are on lines 212 and 488.', orderLine: 40 };
  const CANNED_DETAIL = { format: '21,400 tokens of 80,000', secrets: 'No keys found', personal: '2 emails replaced with [email]', orders: 'None found', quality: '8 of 10: real know-how', tags: 'Tagged: dusk lighting, client pricing. Indexed.' };
  function fixedScan(upto, running) {
    buildScan();
    STAGES.forEach((s, i) => {
      if (i < upto) step(s.id, 'passed', CANNED_DETAIL[s.id], 600 + i * 90);
      else if (i === upto && running) step(s.id, 'running', s.run);
    });
    fileLine.innerHTML = '<svg aria-hidden="true"><use href="#scroll"/></svg>';
    fileLine.append('soul.md, 84 KB');
  }
  if (fixed) {
    paperName.textContent = 'soul.md';
    if (STATE === 'reading') { setState('reading'); zoneStatus.textContent = 'Reading soul.md, 84 KB…'; }
    else if (STATE === 'scanning') { fixedScan(3, true); setState('scanning'); }
    else if (STATE === 'sealing') {
      fixedScan(6); setState('sealing');
      if (F.still()) jar.classList.add('is-sealed'); else { jar.classList.add('pose-mid'); soul.gaze = { x: innerWidth * 0.3, y: -100 }; }
    } else if (STATE === 'key') { fixedScan(6); jar.classList.add('is-sealed'); showKey(CANNED); }
    else if (FAILS.includes(STATE)) {
      const d = FAIL[STATE];
      const at = d.at ? STAGES.findIndex((s) => s.id === d.at) : 0;
      fixedScan(at); lastFile = new File(['x'], 'soul.md');
      showFail(STATE, { ...CANNED, tokens: STATE === 'too-large' ? 96400 : STATE === 'thin' ? 21400 : 21400 });
    } else setState(STATE);
  } else {
    setState('idle');
    // ?demo=1: play the test soul from idle to the key by itself (the film for the demo video).
    if (F.params.get('demo') === '1') setTimeout(() => $('use-test').click(), 700);
  }
})();
