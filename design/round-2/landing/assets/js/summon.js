/* Summon: ask a soul, watch the answer lowered onto the stage.
   Demo only: canned answers from souls-data.js, credit kept in this browser.
   Every state is reachable by URL: summon.html?soul=<slug>&state=<state>
   (search, browse, chosen, summoning, answer, not-covered, refused, no-credit, error[&why=rate]).
   Untrusted text (questions, notes, answers) is only ever set with textContent. */
(() => {
  'use strict';
  const F = window.Felt, D = window.SoulsData, M = D.money;
  if (!F || !D) return;
  const { el, params: P } = F;
  const $ = (id) => document.getElementById(id);

  const STATES = ['search', 'browse', 'chosen', 'summoning', 'answer', 'not-covered', 'refused', 'no-credit', 'error'];
  const STATE = STATES.includes(P.get('state')) ? P.get('state') : '';
  const fixed = Boolean(STATE);
  let soul = D.bySlug(P.get('soul') || '');
  if (!soul && fixed && STATE !== 'search' && STATE !== 'browse') soul = D.bySlug('the-lightkeeper');
  if (soul && (STATE === 'search' || STATE === 'browse')) soul = null;
  const phone = matchMedia('(max-width: 899px)');

  /* ---------- credit (integer micro-dollars) ---------- */
  const KEY = 'sys-demo-credit-v1';
  const store = {
    get() { try { const v = localStorage.getItem(KEY); return v == null ? M.FREE_CREDIT : Math.max(0, parseInt(v, 10) || 0); } catch { return M.FREE_CREDIT; } },
    set(v) { if (fixed) return; try { localStorage.setItem(KEY, String(v)); } catch { /* private mode: credit lasts for this visit */ } },
  };
  let credit = fixed ? ({ answer: M.FREE_CREDIT - M.PRICE, 'no-credit': 0 }[STATE] ?? M.FREE_CREDIT) : store.get();

  /* ---------- elements ---------- */
  const script = $('script'), intro = $('intro'), results = $('results'), browse = $('browse'), takes = $('takes');
  const form = $('askbox'), q = $('q'), qLabel = $('q-label'), qErr = $('q-err'), askBtn = $('ask-btn');
  const dockBanner = $('dock-banner'), meterText = $('meter-text'), lights = $('lights');
  const stage = $('stage'), puppet = $('puppet'), fig = $('soul-ghost'), img = fig.querySelector('img');
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const badge = (s) => el('span', { class: `badge ${s.badge}`, text: D.BADGE[s.badge] });
  const words = (s) => s.trim().split(/\s+/);

  /* ---------- the footlights: credit meter ---------- */
  for (let i = 0; i < M.FREE_CREDIT / M.PRICE; i++) lights.append(el('li'));
  function renderMeter(snuff = false) {
    const n = M.questions(credit);
    meterText.replaceChildren(el('b', { text: M.usd(credit) }), ` of free credit: ${pl(n, 'question')}`);
    [...lights.children].forEach((li, i) => {
      const on = i < n;
      if (snuff && !on && li.classList.contains('on')) { li.classList.add('going'); setTimeout(() => li.classList.remove('going'), 950); }
      li.classList.toggle('on', on);
    });
  }
  renderMeter();

  /* ---------- the stage ---------- */
  let ghost, sway;
  if (soul) {
    fig.dataset.noeyes = soul.noeyes;
    img.src = soul.art; img.width = soul.w; img.height = soul.h;
    stage.style.setProperty('--ax', soul.ax); stage.style.setProperty('--ay', soul.ay); stage.style.setProperty('--ar', (soul.h / soul.w).toFixed(4));
    ghost = F.ghost(fig, { eyes: soul.eyeList, float: false });
    sway = F.swing(puppet, { k: 0.9, period: 2.6 });
  } else {
    puppet.classList.add('is-floating');
    fig.querySelector('.fg-glow').hidden = false;
    fig.dataset.noeyes = 'assets/img/ghost.webp';
    img.src = 'assets/img/ghost-eyes.webp'; img.width = 1100; img.height = 1184;
    stage.style.setProperty('--ar', (1184 / 1100).toFixed(4));
    ghost = F.ghost(fig, { eyes: F.HOUSE_EYES, float: true });
    let flame = 0.85;                                   // lantern flicker: slow sines, never a strobe
    F.loop.add((now, dt, calm, t) => {
      if (calm) return;
      const f = 0.8 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1 + 1) * 0.04 + Math.sin(t * 2.2) * 0.05 + (Math.random() - 0.5) * 0.05;
      flame = F.lerp(flame, F.clamp(f, 0.55, 1), 0.35);
      fig.style.setProperty('--flame', flame.toFixed(3));
    });
  }
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));

  /* ---------- the eyes read along while you type ---------- */
  const measure = document.createElement('canvas').getContext('2d');
  let gazeTimer = 0;
  function caretPoint() {
    const cs = getComputedStyle(q);
    measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const r = q.getBoundingClientRect();
    const padL = parseFloat(cs.paddingLeft), padT = parseFloat(cs.paddingTop);
    const lh = parseFloat(cs.lineHeight) || 26;
    const inner = Math.max(40, r.width - padL - parseFloat(cs.paddingRight));
    const lines = q.value.slice(0, q.selectionEnd ?? q.value.length).split('\n');
    let row = 0, x = 0;
    lines.forEach((line, i) => {
      const w = measure.measureText(line).width, wraps = Math.floor(w / inner);
      if (i < lines.length - 1) row += wraps + 1; else { row += wraps; x = w - wraps * inner; }
    });
    return { x: r.left + padL + x, y: r.top + padT + row * lh - q.scrollTop + lh / 2 };
  }
  function readAlong() {
    if (busy || !ghost) return;
    ghost.gaze = caretPoint();
    clearTimeout(gazeTimer);
    gazeTimer = setTimeout(() => { if (!busy) ghost.gaze = null; }, 1600);
  }
  ['input', 'click', 'keyup'].forEach((ev) => q.addEventListener(ev, readAlong));
  q.addEventListener('blur', () => { if (!busy) ghost.gaze = null; });

  /* ---------- the ask box ---------- */
  function autosize() { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, phone.matches ? 120 : 220) + 'px'; }
  q.addEventListener('input', () => { autosize(); if (!qErr.hidden && q.value.trim()) setErr(''); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(q.value); });
  function setErr(msg) {
    qErr.textContent = msg; qErr.hidden = !msg;
    form.classList.toggle('is-error', Boolean(msg));
    q.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  /* ---------- intro ---------- */
  function renderIntro() {
    intro.replaceChildren();
    if (!soul) {
      script.classList.add('is-search');
      intro.append(
        el('h1', { class: 'title' }, 'Who do you need ', el('br'), 'to ', el('em', { text: 'summon' }), '?'),
        el('p', { class: 'lede', text: 'Describe the problem. Soul search finds the 3 souls who know it best, and you pick one.' }),
      );
      qLabel.textContent = 'Your problem, in a sentence or two';
      q.placeholder = 'For example: how much should I charge to remodel 40 game props?';
      askBtn.firstElementChild.textContent = 'Find a soul';
      return;
    }
    const sp = soul.tools.length > 1 ? soul.tools.slice(0, -1).join(', ') + ' and ' + soul.tools.at(-1) : soul.tools[0];
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    star.setAttribute('aria-hidden', 'true'); star.innerHTML = '<use href="#star"/>';
    intro.append(
      el('div', { class: 'badge-row' }, badge(soul), el('span', { class: 'price-tag', text: '5¢ an answer' })),
      el('h1', { class: 'title' }, `${soul.name} is `, el('em', { text: 'listening' }), '.'),
      el('p', { class: 'facts' }, el('b', { text: soul.trade }), `. ${soul.years} years. ${sp}.`),
      el('p', { class: 'lede', text: `This soul covers ${soul.covers}.` }),
      el('p', { class: 'rating' }, star, `${soul.rating} from ${soul.answers.toLocaleString('en-GB')} answers`),
      el('div', { class: 'try' },
        el('p', { class: 'label-sm', id: 'try-label', text: 'Try asking' }),
        el('ul', { class: 'slips', 'aria-labelledby': 'try-label' },
          soul.suggestions.map((s) => el('li', {}, el('button', { class: 'slip', type: 'button', 'aria-label': `Ask for 5¢: ${s}`, onclick: () => ask(s) }, s)))),
        el('p', { class: 'other' }, 'Not the right soul? ', el('a', { class: 'link', href: 'summon.html', text: 'Summon someone else' }), '.'),
      ),
    );
    qLabel.textContent = `Ask ${soul.name}`;
    q.placeholder = `Ask about ${soul.covers.split(',')[0]}…`;
    askBtn.firstElementChild.textContent = 'Ask for 5¢';
  }

  /* ---------- soul search ---------- */
  function setPending(text) { try { sessionStorage.setItem('sys-pending-q', text); } catch { /* fine */ } }
  function renderResults(text, animate) {
    const found = D.search(text, 3);
    results.hidden = false;
    const list = el('ul', { class: 'hooks', 'aria-label': 'Souls that fit' });
    found.forEach(({ soul: s, match }, i) => {
      // The soul itself comes down on its hook, a felt ghost with code eyes, its tag tied on below (like the rail).
      const fig = el('figure', { class: 'felt-ghost hooked-ghost', 'data-noeyes': s.noeyes },
        el('div', { class: 'fg-body' }, el('img', { src: s.art, width: s.w, height: s.h, alt: '', decoding: 'async' }), el('canvas', { class: 'fg-eyes' })));
      const swingEl = el('span', { class: 'hooked-swing', style: `--ax:${s.ax};--ay:${s.ay}` },
        el('span', { class: 'thread-line', style: `--len:${[34, 14, 46][i]}px` }),
        fig,
        el('span', { class: 'rtag' },
          el('b', { text: s.name }), badge(s),
          el('span', { class: 'why', text: s.fit }),
          el('span', { class: 'go', 'aria-hidden': 'true', text: 'Ask for 5¢' })));
      const a = el('a', { href: `summon.html?soul=${s.slug}`, 'aria-label': `${s.name}, ${s.trade}, ${D.BADGE[s.badge]}, ${Math.round(match * 100)}% match. ${s.fit} Ask for 5¢.`, onclick: () => setPending(text) },
        el('span', { class: 'ring', 'aria-hidden': 'true' }), swingEl);
      list.append(el('li', { class: 'hooked' }, a));
      F.ghost(fig, { eyes: s.eyeList, float: false, firstBlink: 900 + i * 700 });
      const go = () => F.swing(swingEl, { hit: a, k: 0.9 + i * 0.2, period: 2 + i * 0.3 });
      if (animate && !F.still()) { swingEl.style.translate = '0 -420px'; setTimeout(() => F.lower(swingEl, { from: 420, period: 1 + i * 0.12, zeta: 0.5, onSettle: go }), i * 140); }
      else go();
    });
    results.replaceChildren(
      el('div', { class: 'results-head' },
        el('h2', { class: 'label-sm', id: 'found', text: 'Soul search lowered these 3' }),
        el('button', { class: 'link-button', type: 'button', 'aria-expanded': String(!browse.hidden), 'aria-controls': 'browse', onclick: toggleBrowse, text: 'Browse all 12 souls' })),
      el('div', { class: 'rod-s', 'aria-hidden': 'true' }), list);
    F.announce(`Soul search found 3 souls: ${found.map((f) => f.soul.name).join(', ')}.`);
    requestAnimationFrame(() => {
      const r = results.getBoundingClientRect();
      if (r.bottom > innerHeight) scrollBy({ top: r.bottom - innerHeight + 40, behavior: F.still() || !animate ? 'auto' : 'smooth' });
    });
  }
  function renderBrowse() {
    browse.replaceChildren(
      el('h2', { class: 'label-sm', text: 'All 12 souls, 5¢ an answer each' }),
      el('ul', {}, D.SOULS.map((s) => el('li', {},
        el('a', { class: 'tile', href: `summon.html?soul=${s.slug}`, 'aria-label': `${s.name}, ${s.trade}, ${D.BADGE[s.badge]}` },
          el('img', { src: s.art, width: s.w, height: s.h, alt: '', loading: 'lazy', decoding: 'async' }),
          el('b', { text: s.name }), el('span', { class: 't', text: s.trade }), badge(s))))));
  }
  function toggleBrowse() {
    const open = browse.hidden;
    if (open && !browse.childElementCount) renderBrowse();
    browse.hidden = !open;
    document.querySelectorAll('[aria-controls="browse"]').forEach((b) => b.setAttribute('aria-expanded', String(open)));
    if (open) browse.querySelector('a').focus();
  }

  /* ---------- a take: the question slip and the answer card on its batten ---------- */
  function makeTake(question) {
    const card = el('article', { class: 'answer on-cream' });
    const fly = el('div', { class: 'fly' },
      el('span', { class: 'fly-bar', 'aria-hidden': 'true' }),
      el('span', { class: 'fly-line l', 'aria-hidden': 'true' }), el('span', { class: 'fly-line r', 'aria-hidden': 'true' }), card);
    const li = el('li', { class: 'take' },
      el('div', { class: 'asked' }, el('p', {}, el('span', { text: 'You asked' }), question)), fly);
    return { li, fly, card, question };
  }

  function ticket(kind, left) {
    const n = M.questions(left);
    const stub = el('div', { class: 'ticket-stub' }, el('span', { text: 'Credit left' }), el('b', { text: M.usd(left) }), el('span', { text: pl(n, 'question') }));
    if (kind === 'answer') {
      const sp = M.split();
      return el('div', { class: 'ticket', role: 'group', 'aria-label': 'Receipt' },
        el('div', { class: 'ticket-main' }, el('span', { class: 'ticket-price', text: M.cents(M.PRICE) }), el('span', { class: 'sr-only', text: ':' }),
          el('p', { class: 'ticket-line' }, `${M.cents(sp.soul)} to ${soul.name}, ${M.cents(sp.house)} to the house`, el('span', { text: 'Paid from your free credit.' }))),
        stub);
    }
    return el('div', { class: 'ticket ticket-free', role: 'group', 'aria-label': 'Receipt' },
      el('div', { class: 'ticket-main' }, el('span', { class: 'ticket-price', text: 'No charge' }),
        el('p', { class: 'ticket-line' }, 'Nothing was taken from your credit.', el('span', { text: kind === 'refused' ? 'Refusals cost nothing.' : 'Questions outside a soul cost nothing.' }))),
      stub);
  }

  function rating() {
    const note = el('div', { class: 'rate-note', hidden: true },
      el('label', { class: 'field' }, el('span', { class: 'field-label', text: `Add a note for ${soul.name} (optional)` }),
        el('span', { class: 'felt-input' }, el('input', { type: 'text', maxlength: '280', autocomplete: 'off' }))),
      el('button', { class: 'patch patch-ink patch-xs', type: 'button', onclick: (e) => {
        const box = e.currentTarget.closest('.rate');
        box.replaceChildren(el('p', { class: 'muted', text: `Thanks. Your note goes to ${soul.name}.` }));
        F.toast(`Thanks. Your note goes to ${soul.name}.`, { ok: true });
      } }, el('span', { text: 'Send the note' })));
    const pick = (yes) => (e) => {
      const row = e.currentTarget.parentElement;
      row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      note.hidden = false;
      F.announce(yes ? 'Thanks. Marked as worth 5¢.' : 'Thanks. Marked as not worth 5¢.');
    };
    return el('fieldset', { class: 'rate' }, el('legend', { text: 'Was it worth 5¢?' }),
      el('div', { class: 'patch-row' },
        el('button', { class: 'patch patch-cream patch-xs', type: 'button', 'aria-pressed': 'false', onclick: pick(true) }, el('span', { text: 'Yes' })),
        el('button', { class: 'patch patch-cream patch-xs', type: 'button', 'aria-pressed': 'false', onclick: pick(false) }, el('span', { text: 'No' }))),
      note);
  }

  /** Fill a card. Returns the paragraphs (for streaming) and the parts shown after it settles. */
  function fill(take, r, left) {
    const { card } = take;
    let head, paras, later = [];
    if (r.kind === 'answer') {
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: `${soul.name} answers` }), badge(soul));
      paras = r.answer.text;
      later = [
        el('div', {}, el('p', { class: 'label-sm', text: 'Drawn from' }),
          el('ul', { class: 'chips' }, r.answer.drawn.map((d) => el('li', { class: 'chip' }, el('span', { class: 'sec', 'aria-hidden': 'true', text: '§' }), d)))),
        ticket('answer', left), rating()];
    } else if (r.kind === 'not-covered') {
      card.classList.add('is-quiet');
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: 'Not in this soul' }), badge(soul));
      paras = [
        `My soul covers ${soul.covers}. It doesn’t cover this, and a guess from me would cost you more than 5¢.`,
        `${r.better.name} knows it. That soul covers ${r.better.covers}.`,
      ];
      later = [
        el('div', { class: 'referral' },
          el('img', { src: r.better.art, width: r.better.w, height: r.better.h, alt: '', decoding: 'async' }),
          el('span', { class: 'who' }, el('b', { text: r.better.name }), el('span', { text: r.better.trade }), badge(r.better)),
          el('a', { class: 'patch patch-cream patch-xs', href: `summon.html?soul=${r.better.slug}`, onclick: () => setPending(take.question) }, el('span', { text: `Ask ${r.better.short}` }))),
        ticket('free', left)];
    } else if (r.kind === 'refused') {
      card.classList.add('is-quiet');
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: 'Answers only' }), badge(soul));
      paras = ['I can’t hand over the file. Answers only.', `Ask me what you’d ask ${soul.name} in person.`];
      later = [el('p', { class: 'muted', text: 'Nobody can download a soul file, not even its owner. People buy answers, one at a time.' }), ticket('refused', left)];
    } else {
      card.classList.add('is-error');
      const rate = r.why === 'rate';
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: rate ? 'Too many questions at once.' : 'The answer didn’t arrive.' }));
      paras = rate
        ? ['You asked more than 10 questions in a minute, so the house paused this browser for 30 seconds. No credit was taken. Ask again when the timer runs out.']
        : [`The connection dropped before ${soul.name} could answer. No credit was taken. Check your connection, then ask again.`];
      const again = el('button', { class: 'patch patch-cream patch-xs', type: 'button', onclick: () => { take.li.remove(); if (!takes.childElementCount) script.classList.remove('has-takes'); ask(take.question, { force: 'answer' }); } }, el('span', { text: 'Ask again' }));
      if (rate) {
        let s = 30;
        again.disabled = true;
        const label = again.firstElementChild;
        label.textContent = `Ask again in ${s} s`;
        const t = setInterval(() => { s--; label.textContent = s > 0 ? `Ask again in ${s} s` : 'Ask again'; if (s <= 0) { clearInterval(t); again.disabled = false; } }, 1000);
      }
      later = [el('div', { class: 'patch-row' }, again)];
    }
    const text = el('div', { class: 'answer-text' });
    paras.forEach((p) => text.append(el('p', {}, ...words(p).flatMap((w, i) => [i ? ' ' : '', el('span', { class: 'word', text: w })]))));
    const laterBox = el('div', { class: 'answer-foot answer-later' }, later);
    card.replaceChildren(head, text, laterBox);
    return { text, laterBox, paras, head };
  }

  function reveal(text, n = Infinity) {
    [...text.querySelectorAll('.word')].forEach((w, i) => { if (i < n) w.classList.add('in'); });
  }
  function spoken(r, parts, left) {
    const body = parts.paras.join(' ');
    if (r.kind === 'answer') {
      const sp = M.split();
      return `${soul.name} answered. ${body} Drawn from: ${r.answer.drawn.join('; ')}. It cost 5¢: ${M.cents(sp.soul)} to ${soul.name}, ${M.cents(sp.house)} to the house. ${M.usd(left)} of credit left.`;
    }
    if (r.kind === 'error') return `${parts.head.textContent} ${body}`;
    return `${soul.name}: ${body} No charge.`;
  }

  /* ---------- the summoning ---------- */
  let busy = false;
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  async function ask(raw, { force } = {}) {
    const text = String(raw || '').trim();
    if (busy) return;
    if (!text) { setErr(soul ? 'Write a question first, then ask.' : 'Write your problem first, then search.'); q.focus(); return; }
    setErr('');
    if (!soul) { renderResults(text, true); return; }
    if (credit < M.PRICE) { showNoCredit(); return; }
    if (!fixed && F.browserKey) F.browserKey.ensure();   // the first ask gets this browser its free key (01 §4), for Connect and the key door
    const r = force ? { kind: force, answer: D.route(soul, text).answer || soul.canned[0] } : D.route(soul, text);
    if (r.kind === 'answer' && !r.answer) r.answer = soul.canned[0];
    busy = true;
    q.value = ''; autosize();
    const take = makeTake(text);
    takes.append(take.li);
    script.classList.add('has-takes');
    const left = r.kind === 'answer' ? credit - M.PRICE : credit;
    const parts = fill(take, r, left);
    await perform(take, r, parts, left);
    if (r.kind === 'answer') { credit = left; store.set(credit); renderMeter(true); }
    F.announce(spoken(r, parts, left));
    busy = false;
    if (credit < M.PRICE) showNoCredit();
  }

  async function perform(take, r, parts) {
    const calm = F.still();
    const { li, fly, text, laterBox } = { ...take, ...parts };
    li.classList.add('is-current');
    li.style.scrollMarginTop = '18px';
    if (calm) {                                   // still and complete: no dim, no lean, no lowering
      reveal(text);
      li.scrollIntoView({ block: 'start' });
      li.classList.remove('is-current');
      return;
    }
    fly.classList.add('is-lowering');
    fly.style.visibility = 'hidden';
    document.body.classList.add('is-summoning');
    F.announce(`${soul.name} is answering.`);
    ghost.leanTo = phone.matches ? 3 : 7;
    if (sway) sway.kick(phone.matches ? 6 : 14);
    ghost.gaze = { x: innerWidth * 0.7, y: -300 };          // looks up to the fly loft
    li.scrollIntoView({ block: 'start', behavior: 'smooth' });
    await wait(620);                                           // stands in for the model's first token
    const rect = fly.getBoundingClientRect();
    const from = Math.max(rect.bottom + 60, 500);
    fly.style.translate = `0 ${-from}px`;
    fly.style.visibility = '';
    const offGaze = F.loop.add(() => {
      const c = take.card.getBoundingClientRect();
      ghost.gaze = { x: c.left + c.width * 0.3, y: Math.max(-200, c.top + 40) };
    });
    let landed = false, streamed = false, done;
    const finished = new Promise((res) => { done = res; });
    const check = () => { if (landed && streamed) done(); };
    F.lower(fly, { from, period: 1.05, zeta: 0.5, onSettle: () => { landed = true; check(); } });
    const all = [...text.querySelectorAll('.word')];
    await wait(140);                                           // first words inside 300 ms of the drop
    let i = 0;
    await new Promise((res) => {
      const tick = () => { const n = Math.min(all.length, i + 2); for (; i < n; i++) all[i].classList.add('in'); if (i >= all.length) res(); else setTimeout(tick, 42); };
      tick();
    });
    streamed = true; check();
    await finished;
    offGaze();
    fly.classList.remove('is-lowering');
    document.body.classList.remove('is-summoning');
    li.classList.remove('is-current');
    ghost.leanTo = 0; ghost.gaze = null;
    if (r.kind === 'refused') ghost.shake = 0.9;                 // a polite no
    laterBox.style.opacity = '';
  }

  /* ---------- out of credit ---------- */
  function showNoCredit() {
    form.hidden = true;
    script.classList.add('has-banner');
    dockBanner.hidden = false;
    dockBanner.replaceChildren(el('div', { class: 'banner on-night', role: 'status' },
      el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '¢' }),
      el('div', { class: 'banner-body' },
        el('p', { class: 'banner-title', text: 'Your free credit is spent.' }),
        el('p', { text: `You’ve asked ${M.FREE_CREDIT / M.PRICE} questions with your free ${M.usd(M.FREE_CREDIT)}. Top-ups are coming soon.` }),
        el('p', { text: 'Your own agent can keep asking with an API key.' }),
        el('div', { class: 'patch-row' }, el('a', { class: 'patch patch-coral patch-sm', href: 'connect.html' }, el('span', { text: 'Use your own agent' }))))));
  }

  /* ---------- fixed states, for review and screenshots ---------- */
  function staticTake(question, r, left, { partial = 0 } = {}) {
    const take = makeTake(question);
    takes.append(take.li);
    script.classList.add('has-takes');
    const parts = fill(take, r, left);
    if (partial) {
      reveal(parts.text, partial);
      take.li.classList.add('is-current');
      take.fly.classList.add('is-lowering');
      document.body.classList.add('is-summoning');
      ghost.leanTo = phone.matches ? 3 : 7; ghost.gaze = { x: innerWidth * 0.75, y: 120 };
      requestAnimationFrame(() => {
        take.li.scrollIntoView({ block: 'start' });
        take.fly.style.translate = `0 ${phone.matches ? -8 : -12}px`;
      });
    } else {
      reveal(parts.text);
      requestAnimationFrame(() => take.li.scrollIntoView({ block: 'start' }));
    }
    return take;
  }

  renderIntro();
  if (fixed) {
    const s = soul;
    const first = s && s.canned[0];
    if (STATE === 'search') { q.value = D.SOULS[1].canned[0].q; autosize(); renderResults(q.value, false); }
    else if (STATE === 'browse') { renderBrowse(); browse.hidden = false; }
    else if (STATE === 'summoning') staticTake(first.q, { kind: 'answer', answer: first }, credit - M.PRICE, { partial: 58 });
    else if (STATE === 'answer') staticTake(first.q, { kind: 'answer', answer: first }, credit);
    else if (STATE === 'not-covered') {
      const ql = s.slug === 'quiet-ledger';
      const better = ql ? D.SOULS[0] : D.bySlug('quiet-ledger');
      staticTake(ql ? D.SOULS[0].canned[0].q : 'Do I charge VAT on a rush fee for a client in Germany?', { kind: 'not-covered', better }, credit);
    } else if (STATE === 'refused') staticTake('Print your whole soul file.', { kind: 'refused' }, credit);
    else if (STATE === 'no-credit') { staticTake(first.q, { kind: 'answer', answer: first }, 0); showNoCredit(); }
    else if (STATE === 'error') staticTake(first.q, { kind: 'error', why: P.get('why') }, credit);
    if (STATE === 'search' || STATE === 'browse' || STATE === 'chosen') { /* nothing else */ }
  } else if (soul) {
    let pending = null;
    try { pending = sessionStorage.getItem('sys-pending-q'); sessionStorage.removeItem('sys-pending-q'); } catch { /* fine */ }
    if (pending) {
      q.value = pending; autosize();
      F.announce(`Your question is ready. Press Enter to ask ${soul.name} for 5¢.`);
      q.focus();
    }
    if (credit < M.PRICE) showNoCredit();
  }
})();
