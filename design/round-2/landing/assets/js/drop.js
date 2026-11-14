/* Sell your soul: drop soul.md, watch the scan, the soul goes into the jar, the key comes once.
   Live: POST /api/souls with the file bytes as the raw body, answered as NDJSON. Each event moves the checklist
   and the jar. The scan runs on the server; this page shows the server's own words for every failure.
   The soul key comes in the upload reply only. It is kept in this page's memory, never stored (no localStorage,
   no sessionStorage, no cookie), never logged, and never put in a URL path or query. The claim link keeps it
   after '#', which browsers never send. The key goes to the server once more, in the Authorization header of
   "Confirm this version".
   States by URL, for review: drop.html?state=idle|dragging|reading|scanning|sealing|key
     failures: too-large|not-a-soul|secrets|names|thin|hidden-orders|rate-limited|network
     add &test=0 to show a soul that is not the test soul. These states use canned data and call nothing. */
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
  const MAX_BYTES = 750000;   // the server's limit (src/souls/upload.ts); the server checks it again

  const jar = $('jar'), paper = $('paper'), paperName = $('paper-name');
  const zone = $('zone'), zoneStatus = $('zone-status'), file = $('soul-file');
  const intro = $('intro'), scanBox = $('scan-box'), keyBox = $('key-box');
  const scanList = $('scan'), scanBanner = $('scan-banner'), fileLine = $('file-line'), scanTitle = $('scan-title');
  const soulFig = $('jar-soul'), lid = jar.querySelector('.jar-lid'), dropKey = $('drop-key');

  /* ---------- art and motion ---------- */
  const soul = F.ghost(soulFig, { float: true, lift: 0.04 });
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));
  let keySwing = null;

  /* ---------- the scan: one row per step the server reports (design 5.2) ---------- */
  const STAGES = [
    { id: 'format', title: 'Format and size', run: 'Reading the headings and sections…' },
    { id: 'secrets', title: 'Secrets', run: 'Looking for API keys, private keys and passwords…' },
    { id: 'orders', title: 'Hidden orders', run: 'Looking for text that gives orders to an AI…' },
    { id: 'check', title: 'Names and quality', run: 'Reading for names, personal details and real know-how…' },
    { id: 'save', title: 'Tags and draft', run: 'Tagging your soul and saving the draft…' },
  ];
  // The server's stages, and the row each one moves. A row passes on its last stage.
  const ROW_OF = { read: 'format', size: 'format', format: 'format', secrets: 'secrets', injection: 'orders', check: 'check', commit: 'save' };
  const ROW_FIRST = { read: 1, secrets: 1, injection: 1, check: 1, commit: 1 };
  const ROW_LAST = { format: 1, secrets: 1, injection: 1, check: 1, commit: 1 };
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

  /* ---------- failures: the server's words (src/http/errors.ts), shown as they come ---------- */
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
  const lineText = (a) => { const u = [...new Set(a)].sort((x, y) => x - y); return u.length === 1 ? `line ${u[0]}` : `lines ${list(u.slice(0, 6).map(String))}${u.length > 6 ? ' and more' : ''}`; };
  const DETAIL = {
    file_too_big: 'Over the size limit', not_text: 'Not plain text', not_in_format: 'No chunk headings', format_problems: 'Chunk format problems',
    secret_found: 'Secrets found', names_found: 'Names found', injection_found: 'Orders to an AI found', hidden_text: 'Hidden text found',
    too_thin: 'Too general', scan_unavailable: 'Stopped before the end', quota_full: 'Upload limit reached', server_error: 'Stopped before the end',
  };
  const PAUSED = ['scan_unavailable', 'rate_limited', 'server_error', 'network', 'quota_full'];
  const RETRY = ['scan_unavailable', 'rate_limited', 'server_error', 'network'];
  // The row that stops for a code, when no failed stage event came first.
  const ROW_FOR = { file_too_big: 'format', not_text: 'format', not_in_format: 'format', format_problems: 'format', secret_found: 'secrets', injection_found: 'orders', hidden_text: 'orders', names_found: 'check', too_thin: 'check', quota_full: 'check', scan_unavailable: 'check' };
  // "We found 2 things (lines 1 and 2). Nothing was saved. Remove them." -> what happened, then the rest.
  function split(message) {
    const m = /^(.+?[.?!])(?:\s+(.*))?$/s.exec(message.trim());
    return m ? { title: m[1], body: m[2] || '' } : { title: message, body: '' };
  }
  const val = (v, f) => (typeof v === 'function' ? v(f) : v);

  // info: { code, message, row?, problems?, findings?, count? }
  function showFail(info) {
    const code = info.code;
    const row = info.row !== undefined ? info.row : ROW_FOR[code] || null;
    setState(fixedKind(code));
    if (row) {
      STAGES.forEach((s) => { if (rows[s.id].li.dataset.step === 'running') step(s.id, 'waiting', 'Not reached'); });
      let at = DETAIL[code] || 'Stopped';
      if (info.findings && info.findings.length) at += `, ${lineText(info.findings.map((x) => x.line))}`;
      else if (code === 'format_problems' && info.count) at = `${plural(info.count, 'problem')} in the chunk format`;
      step(row, 'failed', at);
      let after = false;
      STAGES.forEach((s) => { if (s.id === row) after = true; else if (after) step(s.id, 'waiting', 'Not reached'); });
    }
    const { title, body } = split(info.message);
    const paused = PAUSED.includes(code);
    const again = RETRY.includes(code);
    const problems = (info.problems || []).slice(0, 5).map((p) => el('li', { text: `${p.line ? `Line ${p.line}` : 'Chunk format'}${p.id ? `, ${p.id}` : ''}: ${String(p.code).replace(/_/g, ' ')}` }));
    scanBanner.replaceChildren(el('div', { class: 'banner is-error on-night' },
      el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '×' }),
      el('div', { class: 'banner-body' }, el('p', { class: 'banner-title', text: title }), body ? el('p', { text: body }) : null,
        problems.length ? el('ul', { class: 'problems' }, ...problems) : null,
        el('div', { class: 'patch-row' },
          el('span', { class: `patch ${again ? 'patch-cream' : 'patch-coral'} patch-sm` }, el('input', { type: 'file', accept: '.md,text/markdown,text/plain', 'aria-label': 'Choose another soul.md', onchange: (e) => take(e.target.files[0], e.target) }), el('span', { text: 'Choose a new file' })),
          again && lastFile ? el('button', { class: 'patch patch-coral patch-sm', type: 'button', onclick: () => take(lastFile) }, el('span', { text: 'Try again' })) : null))));
    scanTitle.replaceChildren(paused ? 'The scan ' : 'Your soul ', el('em', { text: paused ? 'paused' : 'stayed out' }), '.');
    F.announce(info.message);
    scanTitle.focus({ preventScroll: true });
  }
  const fixedKind = (code) => ({ file_too_big: 'too-large', not_in_format: 'not-a-soul', format_problems: 'not-a-soul', secret_found: 'secrets', names_found: 'names', too_thin: 'thin', injection_found: 'hidden-orders', hidden_text: 'hidden-orders', rate_limited: 'rate-limited', network: 'network' }[code] || 'network');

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

  /* ---------- the drop ---------- */
  let lastFile = null, busy = false, soulKey = '', isTest = false;
  const kb = (n) => (n < 1024 ? `${n} bytes` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const num = (n) => n.toLocaleString('en-US');
  // The title line of the file names the jar's tag. It is read here and goes nowhere else.
  const titleOf = (text) => { const m = /^# (.+?)\s*$/m.exec(text); return m ? m[1].replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').slice(0, 40) : ''; };

  // The server keeps the provided test soul private (src/souls/sample.ts) and its reply does not say so.
  // So the page compares the dropped text with the sample itself, with the same normalising as the server.
  let sampleText = null;
  const normSoul = (t) => t.replace(/\r\n?/g, '\n').replace(/[\u00AD\u180E\u200B-\u200D\u2060\uFEFF]/g, '').normalize('NFC').split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n').trim();
  async function isSample(f) {
    if (f.size > 64_000) return false;
    try {
      if (sampleText == null) { const r = await fetch('assets/samples/test-soul.md'); sampleText = r.ok ? normSoul(await r.text()) : ''; }
      return sampleText !== '' && normSoul(await f.text()) === sampleText;
    } catch { return false; }
  }

  async function take(f, input, test = false) {
    if (!f || busy) return;
    if (input) input.value = '';
    lastFile = f; isTest = test;
    busy = true;
    try {
      if (!test && !fixed) isTest = await isSample(f);
      setState('reading');
      paperName.textContent = f.name.slice(0, 32);
      const shown = `${f.name.slice(0, 60)}, ${kb(f.size)}`;
      zoneStatus.textContent = `Reading ${shown}…`;
      F.announce(`Reading ${shown}.`);
      let name = '';
      if (f.size <= MAX_BYTES) { try { name = titleOf((await f.slice(0, 4096).text())); } catch { /* the tag falls back to the slug */ } }
      await wait(F.still() ? 100 : 700);
      fileLine.innerHTML = '<svg aria-hidden="true"><use href="#scroll"/></svg>';
      fileLine.append(shown);
      await upload(f, name);
    } finally { busy = false; }
  }

  /* One POST, answered line by line. Events run one after another, with a short beat between rows so each can be seen. */
  async function upload(f, name) {
    buildScan();
    setState('scanning');
    scanTitle.replaceChildren('Reading ', el('em', { text: 'your soul' }), '.');
    scanBanner.replaceChildren();
    F.announce('The scan has started.');
    scanTitle.focus({ preventScroll: true });
    // Size comes first and a big file is never sent. This is the server's own wording for the same limit.
    if (f.size > MAX_BYTES) {
      step('format', 'running', STAGES[0].run);
      await wait(F.still() ? 100 : 500);
      return showFail({ code: 'file_too_big', message: `This soul is ${num(f.size)} bytes. The limit is ${num(MAX_BYTES)}. Nothing was saved. Trim it and drop it again.` });
    }
    const started = {}; let lastFailRow = null, outcome = null;
    const beat = () => wait(F.still() ? 60 : 260);
    async function onEvent(ev) {
      if (ev.type === 'stage') {
        const row = ROW_OF[ev.stage];
        if (!row) return;
        if (ev.state === 'running' && ROW_FIRST[ev.stage]) { started[row] = performance.now(); step(row, 'running', STAGES.find((s) => s.id === row).run); }
        else if (ev.state === 'passed') {
          if (ev.stage === 'size') rows.format.detail.textContent = `${kb(ev.bytes)} of ${kb(MAX_BYTES)}`;
          if (ev.stage === 'format') step(row, 'running', `${plural(ev.chunks, 'chunk')}, ${rows.format.detail.textContent}`);
          if (ev.stage === 'secrets') rows.secrets.detail.textContent = ev.redacted ? `No keys found. ${plural(ev.redacted, 'contact detail')} replaced` : 'No keys found';
          if (ROW_LAST[ev.stage]) {
            const ms = performance.now() - (started[row] || performance.now());
            const text = { format: rows.format.detail.textContent, secrets: ev.stage === 'secrets' ? (ev.redacted ? `No keys found. ${plural(ev.redacted, 'contact detail')} replaced` : 'No keys found') : '', orders: 'None found', check: `${ev.quality ?? '–'} of 10: real know-how`, save: 'Saved as a draft' }[row];
            step(row, 'passed', text, ms);
            F.announce(`${STAGES.find((s) => s.id === row).title}: passed.`);
            await beat();
          }
        } else if (ev.state === 'failed') lastFailRow = row;
      } else if (ev.type === 'done') outcome = { reply: ev };
      else if (ev.type === 'error' && ev.error) outcome = { error: ev.error };
    }
    let res;
    try {
      res = await fetch('/api/souls', { method: 'POST', headers: { Accept: 'application/x-ndjson', 'Content-Type': 'text/markdown' }, body: f, cache: 'no-store', credentials: 'omit' });
    } catch { return showFail({ code: 'network', row: 'format', message: 'The connection dropped before the scan was done. Nothing was saved. Check your connection and drop the file again.' }); }
    try {
      if ((res.headers.get('content-type') || '').includes('json') && !(res.headers.get('content-type') || '').includes('ndjson')) {
        // Refused before the scan began: a rate limit, a closed door.
        const b = await res.json();
        if (b && b.error) outcome = { error: b.error };
      } else if (res.body) {
        const reader = res.body.getReader(), dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (value) buf += dec.decode(value, { stream: !done });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (line) { try { await onEvent(JSON.parse(line)); } catch { /* a line that is not JSON is skipped */ } }
          }
          if (done) { if (buf.trim()) { try { await onEvent(JSON.parse(buf)); } catch { /* skipped */ } } break; }
        }
      }
    } catch { outcome = null; }
    if (outcome && outcome.reply) return seal(outcome.reply, name);
    if (outcome && outcome.error) {
      const e = outcome.error;
      return showFail({ code: e.code, message: String(e.message || ''), row: lastFailRow || undefined, problems: e.problems, findings: e.findings, count: e.problem_count });
    }
    showFail({ code: 'network', row: Object.keys(started).filter((k) => rows[k].li.dataset.step === 'running')[0] || 'format', message: 'The connection dropped before the scan was done. Nothing was saved. Check your connection and drop the file again.' });
  }

  /* ---------- the sealing: the soul rises out of the paper, floats into the jar, the lid comes down ----------
     A stop-motion clip may replace this later: give #jar data-frames="assets/anim/jar/%03d.webp" and
     data-count="48" and the frame player below plays it on the canvas instead. Both end on the sealed jar. */
  async function seal(reply, name) {
    const tag = name || String(reply.slug || 'Your soul').replace(/-[a-z0-9]{4}$/, '').replace(/-/g, ' ');
    setState('sealing');
    F.announce(`${tag} passed the scan. Sealing the jar.`);
    if (F.still()) { jar.classList.add('is-sealed'); sewTag(tag, false); await wait(300); return showKey(reply, tag); }
    if (jar.dataset.frames) await playFrames(jar); else await sealMotion();
    jar.classList.add('is-sealed');
    sewTag(tag, true);
    await wait(1200);
    showKey(reply, tag);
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
  let reply = null, soulName = 'Your soul', downloaded = false, confirmed = false;
  const siteBase = () => location.origin;
  const claimLink = () => `${siteBase()}/key#${soulKey}`;
  const keyTitle = () => $('key-title');
  function showKey(r, name) {
    reply = r; soulKey = r.soul_key || ''; soulName = name || 'Your soul'; downloaded = false; confirmed = false;
    setState('key');
    if (!jar.classList.contains('has-tag')) sewTag(soulName, false);
    $('key-lede').textContent = `${soulName} passed the scan. Your draft is saved. Here is its soul key.`;
    $('test-note').hidden = !isTest;
    fillDraft(r);
    setShown(false);
    primary();
    keyTitle().focus({ preventScroll: true });
    F.announce('Your soul is in the jar. Save your soul key now: it is shown once. Use Download your key.');
    dropKey.classList.add('is-in');
    if (!keySwing) keySwing = F.swing(dropKey, { k: 1.2, period: 2.2 });
    F.lower(dropKey, { from: 360, period: 1.1, zeta: 0.45, onSettle: () => keySwing.kick(18) });
  }

  // The draft: the model's summary (plain text, never markup), tags, counts, and which chunks changed.
  function fillDraft(r) {
    const c = r.check || {};
    $('draft-version').textContent = String(r.version ?? 1);
    $('draft-summary').textContent = c.summary || '';
    $('draft-summary').hidden = !c.summary;
    const chips = [];
    if (typeof c.quality === 'number') chips.push(`${c.quality} of 10 for know-how`);
    chips.push(plural(r.chunk_count || 0, 'chunk'));
    (c.tags || []).slice(0, 6).forEach((t) => chips.push(t));
    const red = r.redacted ? Object.values(r.redacted).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
    if (red) chips.push(`${plural(red, 'contact detail')} replaced`);
    $('draft-chips').replaceChildren(...chips.map((t) => el('li', { class: 'chip', text: t })));
    const ch = r.changed || { added: [], removed: [], changed: [], same: 0 };
    const ids = (a) => { const s = a.slice(0, 10).join(', '); return a.length > 10 ? `${s} and ${a.length - 10} more` : s; };
    const items = [];
    if (ch.added && ch.added.length) items.push(['Added', `${plural(ch.added.length, 'chunk')}: ${ids(ch.added)}`]);
    if (ch.changed && ch.changed.length) items.push(['Changed', `${plural(ch.changed.length, 'chunk')}: ${ids(ch.changed)}`]);
    if (ch.removed && ch.removed.length) items.push(['Removed', `${plural(ch.removed.length, 'chunk')}: ${ids(ch.removed)}`]);
    if (ch.same) items.push(['Unchanged', plural(ch.same, 'chunk')]);
    if (!items.length) items.push(['Nothing', 'No chunks changed.']);
    $('changed-list').replaceChildren(...items.map(([k, v]) => el('li', {}, el('b', { text: k }), ` ${v}`)));
    const sug = (c.suggestions || []).slice(0, 4);
    $('suggest-label').hidden = $('suggest-list').hidden = !sug.length;
    $('suggest-list').replaceChildren(...sug.map((s) => el('li', {}, el('b', { text: s.chunk_id }), ` ${s.load_when || s.note || ''}`)));
    const b = $('confirm');
    b.disabled = false; b.firstElementChild.textContent = 'Confirm this version';
    $('confirm-status').textContent = '';
  }

  // One coral button per view: the key first, then the confirmation once the key is saved.
  function primary() {
    const dl = $('download-key'), cf = $('confirm');
    const keyDone = downloaded && !confirmed;
    dl.classList.toggle('patch-coral', !downloaded); dl.classList.toggle('patch-cream', downloaded);
    cf.classList.toggle('patch-coral', keyDone); cf.classList.toggle('patch-cream', !keyDone);
  }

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
    if (ok) { downloaded = true; primary(); }
  });
  // The .soulkey file, built here from the reply (docs/backend/01 section 3.2). The server never sees it.
  $('download-key').addEventListener('click', () => {
    const name = `${String(reply && reply.slug || 'soul').replace(/[^a-z0-9-]/gi, '') || 'soul'}.soulkey`;
    const body = [
      '# Sell Your Soul: soul key',
      '# This file is the only proof that this soul is yours. Anyone who holds it can replace or delete the soul.',
      '# We store only a hash of it. Lose it and we can’t reset it.',
      `soul_id: ${reply ? reply.soul_id : ''}`,
      `soul_key: ${soulKey}`,
      `open: ${siteBase()}/key`,
      `created: ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`,
      '',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    const a = el('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    downloaded = true; primary();
    $('dl-status').textContent = `Your browser is saving ${name}. Keep it somewhere safe, like an encrypted folder or a USB stick.`;
    F.announce(`Your browser is saving ${name}.`);
  });

  /* ---------- confirm: the draft goes live when the soul key says so (R-U9) ---------- */
  $('confirm').addEventListener('click', async () => {
    const b = $('confirm'), st = $('confirm-status');
    if (confirmed || b.disabled) return;
    if (fixed) { st.textContent = 'This is a preview state. Nothing was sent.'; return; }
    b.disabled = true; st.textContent = 'Confirming…';
    let res, body = null;
    try {
      res = await fetch(`/api/soul/versions/${encodeURIComponent(String(reply.version))}/publish`, { method: 'POST', headers: { Authorization: `Bearer ${soulKey}` }, cache: 'no-store', credentials: 'omit' });
      body = await res.json().catch(() => null);
    } catch {
      b.disabled = false;
      st.textContent = 'The connection dropped. Nothing was changed. Check your connection and press Confirm this version again.';
      return F.announce(st.textContent);
    }
    if (res.ok && body && !body.error) {
      confirmed = true; primary();
      b.firstElementChild.textContent = 'Confirmed';
      st.textContent = isTest ? `Version ${body.version} is confirmed. This test soul stays private.` : `Version ${body.version} is confirmed and live as an Unverified soul.`;
    } else {
      b.disabled = false;
      st.textContent = body && body.error && body.error.message ? body.error.message : 'We couldn’t confirm this version. Nothing was changed. Try again in a moment.';
    }
    F.announce(st.textContent);
  });
  addEventListener('beforeunload', (e) => { if (state === 'key' && !downloaded && !fixed) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- input: picker, drop anywhere, the jar, the test soul ---------- */
  file.addEventListener('change', () => take(file.files[0], file));
  jar.addEventListener('click', () => { if (['idle', 'dragging'].includes(state) || FAILS.includes(state)) file.click(); });
  $('use-test').addEventListener('click', async () => {
    if (busy) return;
    try {
      const res = await fetch('assets/samples/test-soul.md');
      if (!res.ok) throw new Error('missing');
      const blob = await res.blob();
      take(new File([blob], 'soul.md', { type: 'text/markdown' }), null, true);
    } catch { buildScan(); showFail({ code: 'network', row: 'format', message: 'We couldn’t load the test soul. Nothing was saved. Check your connection and try again.' }); }
  });
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const canDrop = () => !busy && (['idle', 'dragging', 'key'].includes(state) || FAILS.includes(state));
  addEventListener('dragenter', (e) => { if (!hasFiles(e) || !canDrop()) return; depth++; if (state !== 'key') setState('dragging'); });
  addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth && state === 'dragging') setState('idle'); });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; if (canDrop() && state !== 'key') take(e.dataTransfer.files[0]); });

  /* ---------- fixed states, for review and screenshots: canned data, no network ---------- */
  const TEST = F.params.get('test') !== '0';
  const CANNED_DETAIL = { format: '39 chunks, 21 KB', secrets: 'No keys found. 2 contact details replaced', orders: 'None found', check: '8 of 10: real know-how', save: 'Saved as a draft' };
  const CANNED_FAIL = {   // the server's own table (src/http/errors.ts), copied exactly
    'too-large': { code: 'file_too_big', message: 'This soul is 812,400 bytes. The limit is 750,000. Nothing was saved. Trim it and drop it again.' },
    'not-a-soul': { code: 'not_in_format', message: 'This file has no chunk headings. Nothing was saved. Use the prompt to write the soul in chunks, then drop it again.' },
    secrets: { code: 'secret_found', message: 'We found 2 things that look like API keys (lines 212 and 488). Nothing was saved. Remove them and drop the file again.', findings: [{ class: 'api_key', line: 212 }, { class: 'api_key', line: 488 }] },
    names: { code: 'names_found', message: 'We found what look like 3 names of people or clients, on lines 40, 41 and 97. Nothing was saved. Replace them with placeholders such as [client] and drop the file again.', findings: [{ class: 'names', line: 40 }, { class: 'names', line: 41 }, { class: 'names', line: 97 }] },
    thin: { code: 'too_thin', message: 'This soul reads as general advice anyone could find. Nothing was saved. Add your own prices, mistakes and rules of thumb, then try again.' },
    'hidden-orders': { code: 'injection_found', message: 'We found text that gives orders to an AI, on line 40. Nothing was saved. A soul holds advice for people. Remove it and drop the file again.', findings: [{ class: 'orders', line: 40 }] },
    'rate-limited': { code: 'rate_limited', row: null, message: 'That’s a lot of questions in one minute. Nothing was charged. Wait a minute and ask again.' },
    network: { code: 'network', row: 'check', message: 'The connection dropped before the scan was done. Nothing was saved. Check your connection and drop the file again.' },
  };
  function fixedScan(upto, running) {
    buildScan();
    STAGES.forEach((s, i) => {
      if (i < upto) step(s.id, 'passed', CANNED_DETAIL[s.id], 600 + i * 90);
      else if (i === upto && running) step(s.id, 'running', s.run);
    });
    fileLine.innerHTML = '<svg aria-hidden="true"><use href="#scroll"/></svg>';
    fileLine.append('soul.md, 21 KB');
  }
  if (fixed) {
    paperName.textContent = 'soul.md';
    const name = TEST ? 'The Night Window' : 'Quiet Hours';
    if (STATE === 'reading') { setState('reading'); zoneStatus.textContent = 'Reading soul.md, 21 KB…'; }
    else if (STATE === 'scanning') { fixedScan(3, true); setState('scanning'); }
    else if (STATE === 'sealing') {
      fixedScan(5); setState('sealing');
      if (F.still()) jar.classList.add('is-sealed'); else { jar.classList.add('pose-mid'); soul.gaze = { x: innerWidth * 0.3, y: -100 }; }
    } else if (STATE === 'key') {
      fixedScan(5); jar.classList.add('is-sealed'); isTest = TEST;
      showKey({ soul_id: 'soul_DEMO000000', slug: 'the-night-window-demo', soul_key: F.keys.mint('soul'), version: 1, chunk_count: 39,
        redacted: { email: 2, phone: 0, iban: 0, card: 0 },
        changed: { added: ['about', 'light.dusk', 'pricing.first-job', 'revisions'], removed: [], changed: [], same: 0 },
        check: { quality: 8, tags: ['dusk lighting', 'client pricing'], summary: 'Nine years of lighting buildings at the hour the windows start to glow, and pricing the work for clients who have never bought a render.',
          suggestions: [{ chunk_id: 'pricing.first-job', load_when: 'Load when a buyer asks what a first render costs.', note: '' }] } }, name);
    } else if (FAILS.includes(STATE)) {
      const d = CANNED_FAIL[STATE];
      const row = d.row !== undefined ? d.row : { file_too_big: 'format', not_in_format: 'format', secret_found: 'secrets', injection_found: 'orders', names_found: 'check', too_thin: 'check' }[d.code];
      fixedScan(row ? STAGES.findIndex((s) => s.id === row) : 0); lastFile = new File(['x'], 'soul.md');
      showFail(d);
    } else setState(STATE);
  } else {
    setState('idle');
    // ?demo=1: play the test soul from idle to the key by itself (the film for the demo video).
    if (F.params.get('demo') === '1') setTimeout(() => $('use-test').click(), 700);
  }
})();
