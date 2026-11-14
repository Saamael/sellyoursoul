/* Summon: ask a soul, watch the answer lowered onto the stage.
   Live: souls, answers and credit come from the server (GET /api/souls, POST /api/ask, GET /api/balance)
   through assets/js/api.js. The API key is minted by the server once (Turnstile, POST /api/keys/demo) and kept
   in this browser; the credit lives on that key, on the server. Questions a soul can't cover cost nothing.
   Review states use the demo data in souls-data.js and never call the server:
   summon.html?soul=<slug>&state=<state> (search, browse, chosen, summoning, answer, not-covered, refused,
   no-credit, error[&why=rate]). Untrusted text (questions, answers, names) is only ever set with textContent. */
(async () => {
  'use strict';
  const F = window.Felt, D = window.SoulsData, A = window.SysApi, M = D && D.money;
  if (!F || !D || !A) return;
  const { el, params: P } = F;
  const $ = (id) => document.getElementById(id);

  const STATES = ['search', 'browse', 'chosen', 'summoning', 'answer', 'not-covered', 'refused', 'no-credit', 'error'];
  const STATE = STATES.includes(P.get('state')) ? P.get('state') : '';
  const fixed = Boolean(STATE);
  const phone = matchMedia('(max-width: 899px)');
  const BADGE_OF = { 'Verified': 'verified', 'Unverified': 'unverified', 'Demo soul': 'demo' };
  const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;

  // A soul from the server wears its demo art when the names match, and the house ghost otherwise.
  const HOUSE_LOOK = { art: 'assets/img/ghost-eyes.webp', noeyes: 'assets/img/ghost.webp', w: 1100, h: 1184, ax: 0.5, ay: 0.1, eyeList: F.HOUSE_EYES, house: true };
  const lookOf = (name) => D.byName(name) || HOUSE_LOOK;
  const andList = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
  function fromApi(c) {
    const look = lookOf(c.name);
    const demo = c.status_label === 'Demo soul' && !look.house;
    return {
      ...look,
      live: true,
      slug: c.slug, soul_id: c.soul_id, name: c.name, short: c.name,
      badge: BADGE_OF[c.status_label] || 'unverified',
      trade: c.domain || (demo ? look.trade : '') || 'An expert’s soul',
      years: demo ? look.years : null,
      tools: demo ? look.tools : [],
      covers: (c.tags && c.tags.length ? andList(c.tags.slice(0, 4)) : (demo ? look.covers : 'what its owner wrote down')),
      fit: c.reason || (demo ? look.fit : ''),
      price: c.price_micro || M.PRICE,
      rating: c.rating, payingBuyers: c.paying_buyers || 0,
      suggestions: (c.suggested_questions && c.suggested_questions.length ? c.suggested_questions : (demo ? look.suggestions : [])).slice(0, 3),
      match: typeof c.match === 'number' ? c.match : null,
    };
  }

  let soul = null;
  let cardError = null;
  if (fixed) {
    soul = D.bySlug(P.get('soul') || '');
    if (!soul && STATE !== 'search' && STATE !== 'browse') soul = D.bySlug('the-lightkeeper');
    if (soul && (STATE === 'search' || STATE === 'browse')) soul = null;
  } else if (SLUG_RE.test(P.get('soul') || '')) {
    try { soul = fromApi(await A.request('GET', `/api/souls/${encodeURIComponent(P.get('soul'))}`)); }
    catch (e) { cardError = e; }
  }

  /* ---------- credit: the server's numbers for the key in this browser (integer micro-dollars) ---------- */
  // bal: { paid, free, left (answers), edition } or null when this browser has no key yet.
  let bal = fixed ? { paid: 0, free: ({ answer: M.FREE_CREDIT - M.PRICE, 'no-credit': 0 }[STATE] ?? M.FREE_CREDIT), edition: null } : null;
  const total = () => (bal ? bal.paid + bal.free : 0);
  const left = () => (bal ? (bal.left ?? M.questions(total(), soul ? soul.price || M.PRICE : M.PRICE)) : 0);
  const setBal = (b) => { bal = b ? { paid: b.paid_micro_usd || 0, free: b.free_micro_usd || 0, left: b.answers_left, edition: b.edition ?? (bal && bal.edition) ?? null } : null; };
  let credit = total();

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
  let poolLeft = null;
  function renderMeter(snuff = false) {
    credit = total();
    const n = bal ? left() : 0;
    if (!bal && !fixed) {
      meterText.replaceChildren('No API key in this browser yet. Your first question gets you a free one: ', el('b', { text: '$1' }), ', 20 questions.');
      if (poolLeft !== null) meterText.append(' ', el('span', { class: 'pool', text: poolLeft > 0 ? `${poolLeft.toLocaleString('en-GB')} free ${poolLeft === 1 ? 'key' : 'keys'} left.` : 'All the free keys are given out.' }));
    } else if (bal && bal.paid > 0) {
      meterText.replaceChildren(el('b', { text: A.usd(credit) }), ` of credit (${A.usd(bal.free)} free, ${A.usd(bal.paid)} paid): ${pl(n, 'question')}`);
    } else {
      meterText.replaceChildren(el('b', { text: A.usd(credit) }), ` of free credit: ${pl(n, 'question')}`);
    }
    [...lights.children].forEach((li, i) => {
      const on = i < n;
      if (snuff && !on && li.classList.contains('on')) { li.classList.add('going'); setTimeout(() => li.classList.remove('going'), 950); }
      li.classList.toggle('on', on);
    });
  }
  renderMeter();
  async function refreshBalance() {
    if (fixed) return;
    if (!A.key.get()) {
      bal = null;
      try { poolLeft = (await A.pool()).free_keys_left; } catch { poolLeft = null; }
      renderMeter();
      return;
    }
    try { setBal(await A.balance()); } catch (e) { if (e.code === 'wrong_key') bal = null; }
    renderMeter();
  }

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
    const tools = soul.tools || [];
    const sp = tools.length > 1 ? tools.slice(0, -1).join(', ') + ' and ' + tools.at(-1) : tools[0];
    const facts = [soul.years ? `${soul.years} years` : '', sp || ''].filter(Boolean);
    const rated = soul.rating != null && soul.payingBuyers > 0;
    intro.append(
      el('div', { class: 'badge-row' }, badge(soul), el('span', { class: 'price-tag', text: `${price()} an answer` })),
      el('h1', { class: 'title' }, `${soul.name} is `, el('em', { text: 'listening' }), '.'),
      el('p', { class: 'facts' }, el('b', { text: soul.trade }), facts.length ? `. ${facts.join('. ')}.` : '.'),
      el('p', { class: 'lede', text: `This soul covers ${soul.covers}. Questions outside it cost nothing.` }),
      el('p', { class: 'rating', text: rated ? `Rated ${soul.rating} by ${pl(soul.payingBuyers, 'paying buyer')}.` : 'New soul: no ratings yet.' }),
      el('div', { class: 'try' },
        soul.suggestions.length ? el('p', { class: 'label-sm', id: 'try-label', text: 'Try asking' }) : null,
        soul.suggestions.length ? el('ul', { class: 'slips', 'aria-labelledby': 'try-label' },
          soul.suggestions.map((s) => el('li', {}, el('button', { class: 'slip', type: 'button', 'aria-label': `Ask for ${price()}: ${s}`, onclick: () => ask(s) }, s)))) : null,
        el('p', { class: 'other' }, 'Not the right soul? ', el('a', { class: 'link', href: 'summon.html', text: 'Summon someone else' }), '.'),
      ),
    );
    qLabel.textContent = `Ask ${soul.name}`;
    q.placeholder = `Ask about ${soul.covers.split(/,| and /)[0]}…`;
    askBtn.firstElementChild.textContent = `Ask for ${price()}`;
  }
  function price() { return M.cents((soul && soul.price) || M.PRICE); }
  function renderMissing(e) {
    intro.replaceChildren(
      el('h1', { class: 'title' }, 'That soul ', el('em', { text: 'isn’t here' }), '.'),
      el('p', { class: 'lede', text: e && e.code === 'network' ? e.message : 'It may be closed, or the link is wrong. Nothing was charged.' }),
      el('p', { class: 'other' }, el('a', { class: 'link', href: 'summon.html', text: 'Summon someone else' }), '.'));
    form.hidden = true;
  }

  /* ---------- soul search ---------- */
  function setPending(text) { try { sessionStorage.setItem('sys-pending-q', text); } catch { /* fine */ } }
  async function renderResults(text, animate) {
    let found;
    if (fixed) found = D.search(text, 3);
    else {
      busy = true;
      askBtn.disabled = true;
      F.announce('Searching the souls…');
      try {
        const r = await A.request('GET', `/api/souls?q=${encodeURIComponent(text.slice(0, 100))}&limit=3`);
        found = (r.souls || []).map((c) => ({ soul: fromApi(c), match: typeof c.match === 'number' ? c.match : 0.2 }));
      } catch (e) {
        results.hidden = false;
        results.replaceChildren(el('p', { class: 'field-error', text: e.message }));
        F.announce(e.message);
        return;
      } finally { busy = false; askBtn.disabled = false; }
      if (!found.length) {
        results.hidden = false;
        results.replaceChildren(
          el('div', { class: 'results-head' },
            el('h2', { class: 'label-sm', id: 'found', text: 'No soul knows this well yet' }),
            el('button', { class: 'link-button', type: 'button', 'aria-expanded': String(!browse.hidden), 'aria-controls': 'browse', onclick: toggleBrowse, text: 'Browse all souls' })),
          el('p', { class: 'lede', text: 'Try other words, or browse every soul. A web search may be enough for this one.' }));
        F.announce('No soul knows this well yet. Try other words, or browse every soul.');
        return;
      }
    }
    results.hidden = false;
    const list = el('ul', { class: 'hooks', 'aria-label': 'Souls that fit' });
    const n = found.length;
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
          el('span', { class: 'go', 'aria-hidden': 'true', text: `Ask for ${M.cents(s.price || M.PRICE)}` })));
      const a = el('a', { href: `summon.html?soul=${encodeURIComponent(s.slug)}`, 'aria-label': `${s.name}, ${s.trade}, ${D.BADGE[s.badge]}, ${Math.round(match * 100)}% match. ${s.fit} Ask for ${M.cents(s.price || M.PRICE)}.`, onclick: () => setPending(text) },
        el('span', { class: 'ring', 'aria-hidden': 'true' }), swingEl);
      list.append(el('li', { class: 'hooked' }, a));
      F.ghost(fig, { eyes: s.eyeList, float: false, firstBlink: 900 + i * 700 });
      const go = () => F.swing(swingEl, { hit: a, k: 0.9 + i * 0.2, period: 2 + i * 0.3 });
      if (animate && !F.still()) { swingEl.style.translate = '0 -420px'; setTimeout(() => F.lower(swingEl, { from: 420, period: 1 + i * 0.12, zeta: 0.5, onSettle: go }), i * 140); }
      else go();
    });
    results.replaceChildren(
      el('div', { class: 'results-head' },
        el('h2', { class: 'label-sm', id: 'found', text: `Soul search lowered ${n === 1 ? 'this one' : `these ${n}`}` }),
        el('button', { class: 'link-button', type: 'button', 'aria-expanded': String(!browse.hidden), 'aria-controls': 'browse', onclick: toggleBrowse, text: fixed ? 'Browse all 12 souls' : 'Browse all souls' })),
      el('div', { class: 'rod-s', 'aria-hidden': 'true' }), list);
    F.announce(`Soul search found ${pl(n, 'soul')}: ${found.map((f) => f.soul.name).join(', ')}.`);
    requestAnimationFrame(() => {
      const r = results.getBoundingClientRect();
      if (r.bottom > innerHeight) scrollBy({ top: r.bottom - innerHeight + 40, behavior: F.still() || !animate ? 'auto' : 'smooth' });
    });
  }
  async function renderBrowse() {
    let souls = D.SOULS;
    if (!fixed) {
      browse.replaceChildren(el('p', { class: 'label-sm', text: 'Fetching the souls…' }));
      try { souls = ((await A.request('GET', '/api/souls?limit=20')).souls || []).map(fromApi); }
      catch (e) { browse.replaceChildren(el('p', { class: 'field-error', text: e.message })); return; }
      if (!souls.length) { browse.replaceChildren(el('p', { class: 'lede', text: 'No souls are taking questions yet. Bottle up yours on the Sell page.' })); return; }
    }
    browse.replaceChildren(
      el('h2', { class: 'label-sm', text: fixed ? 'All 12 souls, 5¢ an answer each' : `${pl(souls.length, 'soul')}, ${M.cents(M.PRICE)} an answer each` }),
      el('ul', {}, souls.map((s) => el('li', {},
        el('a', { class: 'tile', href: `summon.html?soul=${encodeURIComponent(s.slug)}`, 'aria-label': `${s.name}, ${s.trade}, ${D.BADGE[s.badge]}` },
          el('img', { src: s.art, width: s.w, height: s.h, alt: '', loading: 'lazy', decoding: 'async' }),
          el('b', { text: s.name }), el('span', { class: 't', text: s.trade }), badge(s))))));
  }
  async function toggleBrowse() {
    const open = browse.hidden;
    browse.hidden = !open;
    document.querySelectorAll('[aria-controls="browse"]').forEach((b) => b.setAttribute('aria-expanded', String(open)));
    if (open && !browse.querySelector('a')) await renderBrowse();
    if (open) { const a = browse.querySelector('a'); if (a) a.focus(); }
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

  /* ---------- the receipt: what this answer cost, from the server's cost line ---------- */
  function ticket(r) {
    const n = left();
    const stub = el('div', { class: 'ticket-stub' }, el('span', { text: 'Credit left' }), el('b', { text: A.usd(total()) }), el('span', { text: pl(n, 'question') }));
    if (r.kind === 'answer') {
      const cost = r.cost || {};
      const paidFree = r.funding === 'free';
      const line = fixed
        ? `${M.cents(M.split().soul)} to ${soul.name}, ${M.cents(M.split().house)} to the house`
        : String(cost.display || '').replace(/^[^:]*:\s*/, '');
      return el('div', { class: 'ticket', role: 'group', 'aria-label': 'Receipt' },
        el('div', { class: 'ticket-main' }, el('span', { class: 'ticket-price', text: M.cents(cost.charged_micro || M.PRICE) }), el('span', { class: 'sr-only', text: ':' }),
          el('p', { class: 'ticket-line' }, line, el('span', { text: paidFree || fixed ? 'Paid from your free credit.' : 'Paid from your credit.' }))),
        stub);
    }
    const why = { refused: 'Refusals cost nothing.', 'needs-context': 'Questions back cost nothing.' }[r.kind] || 'Questions outside a soul cost nothing.';
    return el('div', { class: 'ticket ticket-free', role: 'group', 'aria-label': 'Receipt' },
      el('div', { class: 'ticket-main' }, el('span', { class: 'ticket-price', text: 'No charge' }),
        el('p', { class: 'ticket-line' }, 'Nothing was taken from your credit.', el('span', { text: why }))),
      stub);
  }

  // Review states only: the prototype's rating row. Live ratings come with task 3.5, so a live answer shows none.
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

  // A question back from the soul: one choice per missing detail, then the same question again with them.
  let given = {};
  function contextForm(take, r) {
    const fields = r.questions.map((qq, i) => {
      const id = `ctx-${Date.now().toString(36)}-${i}`;
      const values = (qq.values || []).slice(0, 12);
      let input;
      if (values.length && !qq.open) {
        input = el('select', { id, name: qq.field }, el('option', { value: '', text: 'Choose one' }), values.map((v) => el('option', { value: v, text: v })));
      } else {
        input = el('input', { id, name: qq.field, type: 'text', maxlength: '80', autocomplete: 'off', placeholder: values.length ? `For example: ${values.slice(0, 3).join(', ')}` : '' });
      }
      return el('label', { class: 'field', for: id }, el('span', { class: 'field-label', text: qq.question }), el('span', { class: 'felt-input' }, input));
    });
    const f = el('form', { class: 'ctx-form', novalidate: true }, fields,
      el('div', { class: 'patch-row' }, el('button', { class: 'patch patch-coral patch-xs', type: 'submit' }, el('span', { text: `Ask again for ${price()}` }))));
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const add = {};
      for (const inp of f.querySelectorAll('select, input')) { const v = inp.value.trim(); if (v) add[inp.name] = v.slice(0, 80); }
      if (!Object.keys(add).length) { F.announce('Pick at least one detail first.'); return; }
      given = { ...given, ...add };
      f.querySelector('button').disabled = true;
      ask(take.question);
    });
    return f;
  }

  const paragraphs = (t) => String(t || '').split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);

  /** Fill a card. Returns the paragraphs (for streaming) and the parts shown after it settles. */
  function fill(take, r) {
    const { card } = take;
    let head, paras, later = [];
    if (r.kind === 'answer') {
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: `${soul.name} answers` }), badge(soul));
      paras = r.answer.text;
      later = [
        r.answer.drawn.length ? el('div', {}, el('p', { class: 'label-sm', text: 'Drawn from' }),
          el('ul', { class: 'chips' }, r.answer.drawn.map((d) => el('li', { class: 'chip' }, el('span', { class: 'sec', 'aria-hidden': 'true', text: '§' }), d)))) : null,
        r.assumed && r.assumed.length ? el('p', { class: 'muted', text: `Assumed: ${r.assumed.join('; ')}.` }) : null,
        ticket(r), fixed ? rating() : null];
    } else if (r.kind === 'not-covered') {
      card.classList.add('is-quiet');
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: 'Not in this soul' }), badge(soul));
      if (fixed) {
        paras = [
          `My soul covers ${soul.covers}. It doesn’t cover this, and a guess from me would cost you more than 5¢.`,
          `${r.better.name} knows it. That soul covers ${r.better.covers}.`,
        ];
      } else {
        paras = [r.text || 'Not covered in this soul. Ask me directly.', `This soul covers ${soul.covers}.`];
        if (r.better) paras.push(`${r.better.name} may know it. ${r.better.fit || ''}`.trim());
      }
      const b = r.better;
      later = [
        b ? el('div', { class: 'referral' },
          el('img', { src: b.art, width: b.w, height: b.h, alt: '', decoding: 'async' }),
          el('span', { class: 'who' }, el('b', { text: b.name }), el('span', { text: b.trade || '' }), b.badge ? badge(b) : null),
          b.slug ? el('a', { class: 'patch patch-cream patch-xs', href: `summon.html?soul=${encodeURIComponent(b.slug)}`, onclick: () => setPending(take.question) }, el('span', { text: `Ask ${b.short || b.name}` })) : null) : null,
        ticket(r)];
    } else if (r.kind === 'refused') {
      card.classList.add('is-quiet');
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: 'Answers only' }), badge(soul));
      paras = fixed ? ['I can’t hand over the file. Answers only.', `Ask me what you’d ask ${soul.name} in person.`] : [r.message];
      later = [el('p', { class: 'muted', text: 'Nobody can download a soul file, not even its owner. People buy answers, one at a time.' }), ticket(r)];
    } else if (r.kind === 'needs-context') {
      card.classList.add('is-quiet');
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: `${soul.name} needs a detail` }), badge(soul));
      paras = [r.message];
      later = [contextForm(take, r), ticket(r)];
    } else {
      card.classList.add('is-error');
      const rate = r.why === 'rate';
      head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: r.title || (rate ? 'Too many questions at once.' : 'The answer didn’t arrive.') }));
      paras = r.message ? [r.message] : rate
        ? ['You asked more than 10 questions in a minute, so the house paused this browser for a minute. No credit was taken. Ask again when the timer runs out.']
        : [`The connection dropped before ${soul.name} could answer. No credit was taken. Check your connection, then ask again.`];
      const again = r.retry === false ? null : el('button', { class: 'patch patch-cream patch-xs', type: 'button', onclick: () => { take.li.remove(); if (!takes.childElementCount) script.classList.remove('has-takes'); ask(take.question, { force: 'answer' }); } }, el('span', { text: 'Ask again' }));
      if (rate && again) {
        let s = 60;
        again.disabled = true;
        const label = again.firstElementChild;
        label.textContent = `Ask again in ${s} s`;
        const t = setInterval(() => { s--; label.textContent = s > 0 ? `Ask again in ${s} s` : 'Ask again'; if (s <= 0) { clearInterval(t); again.disabled = false; } }, 1000);
      }
      later = [el('div', { class: 'patch-row' }, again, r.link || null)];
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
  function spoken(r, parts) {
    const body = parts.paras.join(' ');
    if (r.kind === 'answer') {
      const drawn = r.answer.drawn.length ? ` Drawn from: ${r.answer.drawn.join('; ')}.` : '';
      const cost = fixed ? `It cost 5¢: ${M.cents(M.split().soul)} to ${soul.name}, ${M.cents(M.split().house)} to the house.` : `${(r.cost && r.cost.display) || ''}.`;
      return `${soul.name} answered. ${body}${drawn} ${cost} ${A.usd(total())} of credit left.`;
    }
    if (r.kind === 'error') return `${parts.head.textContent} ${body}`;
    return `${soul.name}: ${body} No charge.`;
  }

  /* ---------- a free key, the first time this browser asks ---------- */
  async function ensureKey() {
    if (A.key.get()) return true;
    dockBanner.hidden = false;
    const status = el('p', { class: 'askbox-hint', role: 'status', text: 'Getting this browser its free key…' });
    const box = el('div', { class: 'ts-box' });
    dockBanner.replaceChildren(status, box);
    try {
      const minted = await A.mintFree(box, (stepName) => { status.textContent = stepName === 'check' ? 'Checking this browser…' : 'Making your free key…'; });
      setBal({ paid_micro_usd: minted.paid_micro_usd, free_micro_usd: minted.free_micro_usd, answers_left: minted.answers_left, edition: minted.edition });
      renderMeter();
      dockBanner.replaceChildren();
      dockBanner.hidden = true;
      const no = minted.edition ? ` You hold free key No. ${minted.edition}.` : '';
      F.toast(`Your free key is ready.${no} It starts with $1.`, { ok: true });
      F.announce(`Your free key is ready.${no} It starts with $1: 20 questions.`);
      return true;
    } catch (e) {
      showKeyProblem(e);
      return false;
    }
  }
  function showKeyProblem(e) {
    script.classList.add('has-banner');
    dockBanner.hidden = false;
    dockBanner.replaceChildren(el('div', { class: 'banner is-error on-night', role: 'status' },
      el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '×' }),
      el('div', { class: 'banner-body' },
        el('p', { class: 'banner-title', text: e.code === 'quota_full' ? 'This network has had its free keys for today.' : 'No free key this time.' }),
        el('p', { text: e.message }),
        el('div', { class: 'patch-row' }, el('a', { class: 'patch patch-cream patch-sm', href: 'connect.html' }, el('span', { text: 'Use a key you already have' }))))));
    F.announce(e.message);
  }

  /* ---------- the summoning ---------- */
  let busy = false;
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const history = [];                                  // the last 2 answered turns go back with the next question

  /** The server's reply, turned into what a card shows. */
  function fromReply(reply) {
    if (reply.status === 'answered') {
      if (reply.credit_left) setBal(reply.credit_left);
      return { kind: 'answer', answer: { text: paragraphs(reply.answer), drawn: (reply.drawn_from || []).map((d) => d.title) }, assumed: reply.assumed, cost: reply.cost, funding: reply.funding, raw: reply.answer };
    }
    if (reply.status === 'not_covered') {
      const sg = reply.suggestion;
      const better = sg ? { ...lookOf(sg.name), name: sg.name, short: sg.name, slug: sg.slug || null, fit: sg.reason, trade: '', badge: null } : null;
      return { kind: 'not-covered', text: reply.answer, better };
    }
    if (reply.status === 'needs_context') return { kind: 'needs-context', questions: reply.questions || [], message: reply.message };
    return { kind: 'refused', message: reply.message };
  }
  function fromError(e) {
    if (e.code === 'rate_limited') return { kind: 'error', why: 'rate', message: e.message };
    if (e.code === 'free_limit') return { kind: 'error', title: 'Five free answers from this soul.', message: e.message, retry: false, link: el('a', { class: 'link-button', href: 'summon.html', text: 'Summon another soul' }) };
    if (e.code === 'wrong_key') return { kind: 'error', title: 'This browser’s key stopped working.', message: e.message, retry: false };
    if (e.code === 'network') return { kind: 'error', message: e.message };
    return { kind: 'error', title: 'The answer didn’t arrive.', message: e.message };
  }

  async function ask(raw, { force } = {}) {
    const text = String(raw || '').trim();
    if (busy) return;
    if (!text) { setErr(soul ? 'Write a question first, then ask.' : 'Write your problem first, then search.'); q.focus(); return; }
    setErr('');
    if (!soul) { renderResults(text, true); return; }

    let r;
    if (fixed) {
      if (credit < M.PRICE) { showNoCredit(); return; }
      r = force ? { kind: force, answer: D.route(soul, text).answer || soul.canned[0] } : D.route(soul, text);
      if (r.kind === 'answer' && !r.answer) r.answer = soul.canned[0];
      if (r.kind === 'not-covered' && !r.better) r.kind = 'answer';
    } else {
      busy = true;
      askBtn.disabled = true;
      try {
        if (!(await ensureKey())) return;
        if (bal && left() < 1) { showNoCredit(); return; }
        q.value = ''; autosize();
        document.body.classList.add('is-summoning');
        F.announce(`${soul.name} is answering.`);
        if (ghost) { ghost.leanTo = phone.matches ? 3 : 7; ghost.gaze = { x: innerWidth * 0.7, y: -300 }; }
        if (sway) sway.kick(phone.matches ? 6 : 14);
        const body = { soul_id: soul.soul_id, question: text.slice(0, 1200), idem_key: A.uuid() };
        if (Object.keys(given).length) body.context = given;
        if (history.length) body.history = history.slice(-2);
        try {
          r = fromReply(await A.request('POST', '/api/ask', { body, auth: true }));
        } catch (e) {
          if (e.code === 'no_credit') { setBal({ paid_micro_usd: 0, free_micro_usd: 0, answers_left: 0 }); renderMeter(true); showNoCredit(); return; }
          if (e.code === 'wrong_key') { bal = null; renderMeter(); }
          r = fromError(e);
        }
      } finally {
        busy = false;
        askBtn.disabled = false;
        document.body.classList.remove('is-summoning');
        if (ghost) { ghost.leanTo = 0; ghost.gaze = null; }
      }
      if (r.kind === 'answer') {
        history.push({ q: text.slice(0, 600), a: String(r.raw || '').slice(0, 1300) });   // the server caps them in bytes (2,000 and 4,000)
        if (history.length > 2) history.shift();
      }
    }
    busy = true;
    if (fixed) { q.value = ''; autosize(); }
    const take = makeTake(text);
    takes.append(take.li);
    script.classList.add('has-takes');
    if (fixed && r.kind === 'answer') bal = { ...bal, free: bal.free - M.PRICE, left: undefined };
    const parts = fill(take, r);
    await perform(take, r, parts);
    renderMeter(r.kind === 'answer');
    F.announce(spoken(r, parts));
    busy = false;
    if (bal && left() < 1) showNoCredit();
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
    ghost.leanTo = phone.matches ? 3 : 7;
    if (sway && fixed) sway.kick(phone.matches ? 6 : 14);
    ghost.gaze = { x: innerWidth * 0.7, y: -300 };          // looks up to the fly loft
    li.scrollIntoView({ block: 'start', behavior: 'smooth' });
    await wait(fixed ? 620 : 240);                             // the review states stand in for the model's first token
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
        el('p', { class: 'banner-title', text: 'Your credit is used up.' }),
        el('p', { text: fixed ? `You’ve asked ${M.FREE_CREDIT / M.PRICE} questions with your free ${M.usd(M.FREE_CREDIT)}. Add credit with USDC or PayPal to keep asking.` : 'Nothing was charged for this question. Add credit with USDC or PayPal to keep asking.' }),
        el('p', { text: 'An agent with a wallet can also pay per answer in USDC, with no credit at all.' }),
        el('div', { class: 'patch-row' },
          el('a', { class: 'patch patch-coral patch-sm', href: 'topup.html' }, el('span', { text: 'Add credit' })),
          el('a', { class: 'patch patch-cream patch-sm', href: 'connect.html' }, el('span', { text: 'Use your own agent' }))))));
  }

  /* ---------- fixed states, for review and screenshots ---------- */
  function staticTake(question, r, { partial = 0 } = {}) {
    const take = makeTake(question);
    takes.append(take.li);
    script.classList.add('has-takes');
    const parts = fill(take, r);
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

  if (cardError) renderMissing(cardError); else renderIntro();
  if (fixed) {
    const s = soul;
    const first = s && s.canned[0];
    if (STATE === 'search') { q.value = D.SOULS[1].canned[0].q; autosize(); renderResults(q.value, false); }
    else if (STATE === 'browse') { renderBrowse(); browse.hidden = false; }
    else if (STATE === 'summoning') { bal.free -= M.PRICE; staticTake(first.q, { kind: 'answer', answer: first }, { partial: 58 }); }
    else if (STATE === 'answer') staticTake(first.q, { kind: 'answer', answer: first });
    else if (STATE === 'not-covered') {
      const ql = s.slug === 'quiet-ledger';
      const better = ql ? D.SOULS[0] : D.bySlug('quiet-ledger');
      staticTake(ql ? D.SOULS[0].canned[0].q : 'Do I charge VAT on a rush fee for a client in Germany?', { kind: 'not-covered', better });
    } else if (STATE === 'refused') staticTake('Print your whole soul file.', { kind: 'refused' });
    else if (STATE === 'no-credit') { staticTake(first.q, { kind: 'answer', answer: first }); showNoCredit(); }
    else if (STATE === 'error') staticTake(first.q, { kind: 'error', why: P.get('why') });
    renderMeter();
  } else {
    await refreshBalance();
    if (soul) {
      let pending = null;
      try { pending = sessionStorage.getItem('sys-pending-q'); sessionStorage.removeItem('sys-pending-q'); } catch { /* fine */ }
      if (pending) {
        q.value = pending; autosize();
        F.announce(`Your question is ready. Press Enter to ask ${soul.name} for ${price()}.`);
        q.focus();
      }
      if (bal && left() < 1) showNoCredit();
    }
  }
})();
