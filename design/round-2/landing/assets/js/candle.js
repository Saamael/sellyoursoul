/* The summoning candle: how people see the buyer's API key (design.md 9d, R-D7, R-D8).
   One shared component. Pages pass the server's data; the page never works out the level.

     Candle.mount(el, state, opts)  ->  { update(state), destroy() }
     Candle.update(state)           updates every mounted candle (a page holds one key)

   el[data-candle] picks the variant:
     "meter" (default)  the candle that burns down, the "$ left" text, the edition tag, the low and empty lines
     "bar"              the small top-bar candle and the amount, a button that opens the candle panel or the top-up
     "pool"             the starter count ("412 free keys left.") or the pool-empty state

   state, as GET /api/balance and GET /api/pool return it:
     { paid_micro_usd, free_micro_usd, answers_left, candle: { level: 'full'|'half'|'stub', percent }, edition?,
       pool?: { free_keys_left, total } }
   opts: { intro: true } adds the headline and the API-key line; { topups: true } shows the Add buttons
   (milestone 4; before that the copy says "Top-ups are coming soon." and no button does nothing);
   { wallets: true } shows "Use a wallet" in the pool-empty state (once the x402 rail of task 3.4 is live);
   { claimed: true } adds the just-claimed line. Events: "candle:open" (bar), "candle:topup" (detail: pack).

   The key itself never reaches this component. Only the flame moves: a code flicker in the page's one
   rAF loop (Felt.loop) that settles after a change; still under reduced motion. The tag swings as a damped
   pendulum (Felt.swing). Credit changes are announced in the polite live region (Felt.announce). */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const { el, usd } = F;
  const IMG = 'assets/img/prop-buyer-candle-';
  const LEVELS = ['full', 'half', 'stub'];
  const FILE = { full: 'full', half: 'half', stub: 'empty' };
  // The flame in each render (share of the 560x642 web frame; ANIMATION-LOG.md, task 1.20). The stub has none.
  const FLAME = { full: { x0: 33, y0: 1.5, x1: 49.5, y1: 22.5, ox: 41.4, oy: 21.8 }, half: { x0: 33, y0: 18.5, x1: 47.5, y1: 36.5, ox: 40.8, oy: 35.8 } };
  const mounted = new Set();

  const levelOf = (s) => { const l = s && (s.candle ? s.candle.level : s.level); return LEVELS.includes(l) ? l : 'full'; };
  const intOr = (v, d = 0) => (Number.isSafeInteger(v) && v >= 0 ? v : d);
  const editionOf = (s) => { const e = s && s.edition; return Number.isInteger(e) && e >= 1 && e <= 500 ? e : null; };
  const answers = (n) => (n === 1 ? '1 answer' : `${n.toLocaleString('en-GB')} answers`);
  const hasBalance = (s) => !!s && ('answers_left' in s || 'candle' in s);
  const money = (s) => intOr(s.paid_micro_usd) + intOr(s.free_micro_usd);

  /* ---------- the flicker: one hook in Felt.loop for every flame on the page ---------- */
  const flames = new Set();
  const seen = new WeakMap();
  const io = new IntersectionObserver((list) => list.forEach((en) => seen.set(en.target, en.isIntersecting)), { rootMargin: '80px' });
  F.loop.add((now, dt, calm, t) => {
    for (const f of flames) {
      if (calm) { if (f.drawn) { f.copy.style.transform = ''; f.glow.style.opacity = ''; f.drawn = null; } continue; }
      if (!seen.get(f.root)) continue;
      f.e += (0.22 - f.e) * (1 - Math.pow(0.12, dt));         // a kick settles back to a gentle idle
      const n = Math.sin(t * 7.3 + f.p) * 0.5 + Math.sin(t * 12.9 + f.p * 2) * 0.3 + Math.sin(t * 3.1 + f.p) * 0.2;
      const sy = 1 + 0.035 + n * 0.035 * f.e * 3, sx = 1 + 0.02 - n * 0.015 * f.e * 3;
      const sk = Math.sin(t * 2.2 + f.p) * 2 * f.e * 3;
      const k = `${sx.toFixed(3)} ${sy.toFixed(3)} ${sk.toFixed(1)}`;
      if (k === f.drawn) continue;
      f.drawn = k;
      f.copy.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) skewX(${sk.toFixed(1)}deg)`;
      f.glow.style.opacity = (0.55 + n * 0.18 * f.e * 3).toFixed(2);
    }
  });

  function layers(root, small) {
    const art = el('div', { class: 'candle-art', 'aria-hidden': 'true' });
    const out = {};
    for (const l of LEVELS) {
      const src = `${IMG}${FILE[l]}${small ? '-sm' : ''}.webp`;
      const layer = el('div', { class: 'candle-layer', 'data-l': l });
      layer.append(el('img', { src, width: small ? 96 : 560, height: small ? 110 : 642, alt: '', decoding: 'async' }));
      if (!small && FLAME[l]) {
        const b = FLAME[l];
        const copy = el('img', { class: 'candle-flame', src, width: 560, height: 642, alt: '', decoding: 'async' });
        copy.style.clipPath = `inset(${b.y0}% ${100 - b.x1}% ${100 - b.y1}% ${b.x0}%)`;
        copy.style.transformOrigin = `${b.ox}% ${b.oy}%`;
        const glow = el('span', { class: 'candle-glow' });
        Object.assign(glow.style, { left: `${(b.x0 + b.x1) / 2}%`, top: `${(b.y0 + b.y1) / 2}%` });
        layer.append(glow, copy);
        out[l] = { root, copy, glow, e: 1, p: Math.random() * 6.28, drawn: null };
      }
      art.append(layer);
    }
    return { art, flames: out };
  }

  /* ---------- meter ---------- */
  function meter(root, state, opts) {
    root.classList.add('candle', 'candle-meter');
    const { art, flames: fl } = layers(root);
    const tagLi = el('div', { class: 'candle-tag', hidden: '' }, el('span', { class: 'candle-tag-card' }, el('span', { class: 'candle-tag-text' })));
    art.append(tagLi);
    const big = el('b', { class: 'candle-amount' });
    const left = el('p', { class: 'candle-left' }, big, el('span', { class: 'candle-left-text' }));
    const split = el('dl', { class: 'candle-split' });
    const line = el('p', { class: 'candle-line' });
    const claimed = el('p', { class: 'candle-claimed', hidden: '' });
    const actions = el('div', { class: 'patch-row candle-actions', hidden: '' });
    for (const [pack, cls] of [['5', 'patch-coral'], ['10', 'patch-cream'], ['20', 'patch-cream']]) {
      actions.append(el('button', { class: `patch ${cls} patch-sm`, type: 'button', onclick: () => root.dispatchEvent(new CustomEvent('candle:topup', { bubbles: true, detail: { pack } })) }, el('span', { text: `Add $${pack}` })));
    }
    const read = el('div', { class: 'candle-read' });
    if (opts.intro) {
      read.append(el('h2', { class: 'title title-md candle-title' }, 'Keep your candle ', el('em', { text: 'lit' }), '.'),
        el('p', { class: 'candle-intro', text: 'Your candle is your API key. Its height is your credit, 5¢ an answer.' }));
    }
    read.append(left, split, line, claimed, actions);
    root.replaceChildren(art, read);
    const swing = F.swing(tagLi, { k: 1, period: 1.9 });
    io.observe(root); seen.set(root, true);
    for (const f of Object.values(fl)) flames.add(f);

    let prev = null;
    function render(s, announce) {
      if (announce && !hasBalance(s)) return;          // a pool update, not a balance one
      const level = levelOf(s), total = money(s), n = intOr(s.answers_left), ed = editionOf(s);
      root.dataset.level = level;
      root.classList.toggle('is-empty', n === 0);
      art.querySelectorAll('.candle-layer').forEach((x) => x.classList.toggle('is-on', x.dataset.l === level));
      big.textContent = usd(total);
      left.lastChild.textContent = `left on this API key: ${answers(n)}.`;
      split.replaceChildren(el('div', {}, el('dt', { text: 'Free credit' }), el('dd', { text: usd(intOr(s.free_micro_usd)) })),
        el('div', {}, el('dt', { text: 'Paid credit' }), el('dd', { text: usd(intOr(s.paid_micro_usd)) })));
      const soon = opts.topups ? '' : ' Top-ups are coming soon.';
      line.textContent = n === 0 ? `This API key has no credit left. Nothing was charged.${opts.topups ? ' Add credit to ask again.' : soon}`
        : level === 'stub' ? `${answers(n)} left on this API key.${opts.topups ? ' Add credit to keep asking.' : soon}` : '';
      line.hidden = !line.textContent;
      actions.hidden = !opts.topups || level === 'full';
      tagLi.hidden = !ed;
      root.classList.toggle('has-tag', !!ed);
      if (ed) tagLi.querySelector('.candle-tag-text').textContent = `Starter No. ${ed}`;
      claimed.hidden = !(opts.claimed && ed);
      if (opts.claimed && ed) claimed.textContent = `You hold free key No. ${ed}. It starts with $1.`;
      if (announce && prev) {
        let msg = '';
        if (n === 0 && prev.n !== 0) msg = 'This API key has no credit left. Nothing was charged.';
        else if (total > prev.total) msg = level === 'full' ? 'Credit added. Your candle is full again.' : `Credit added. ${answers(n)} left on this API key.`;
        else if (n !== prev.n) msg = `${answers(n)} left on this API key.`;
        if (msg) F.announce(msg);
        if (level !== prev.level || total !== prev.total) { for (const f of Object.values(fl)) f.e = 1; swing.kick && swing.kick(40); }
      }
      prev = { n, total, level };
    }
    render(state, false);
    return { update: (s) => render(s, true), destroy() { for (const f of Object.values(fl)) flames.delete(f); swing.off && swing.off(); } };
  }

  /* ---------- top bar ---------- */
  function bar(root, state, opts) {
    root.classList.add('candle', 'candle-bar-wrap');
    const { art } = layers(root, true);
    const amount = el('span', { class: 'candle-bar-amount' });
    const btn = el('button', { class: 'candle-bar', type: 'button', onclick: () => { root.dispatchEvent(new CustomEvent('candle:open', { bubbles: true })); if (opts.onOpen) opts.onOpen(); } }, art, amount);
    root.replaceChildren(btn);
    function render(s) {
      if (!hasBalance(s)) return;
      const level = levelOf(s), n = intOr(s.answers_left);
      root.dataset.level = level;
      art.querySelectorAll('.candle-layer').forEach((x) => x.classList.toggle('is-on', x.dataset.l === level));
      amount.textContent = usd(money(s));
      btn.setAttribute('aria-label', `Your candle, your API key: ${usd(money(s))} left, ${answers(n)}. ${opts.topups ? 'Add credit' : 'Open your candle'}.`);
    }
    render(state);
    return { update: render, destroy() {} };
  }

  /* ---------- the starter count, or the pool-empty state ---------- */
  function pool(root, state, opts) {
    root.classList.add('candle', 'candle-pool');
    function render(s) {
      const p = (s && s.pool) || s || {};
      if (!('free_keys_left' in p)) return;           // a balance update, not a pool one
      const left = intOr(p.free_keys_left), total = intOr(p.total, 500);
      root.dataset.pool = left === 0 ? 'empty' : left < 50 ? 'few' : 'many';
      if (left === 0) {
        // Only what is live gets a button or a promise (BUYER-KEY.md): top-ups from milestone 4, agent wallets from task 3.4.
        const body = opts.topups && opts.wallets ? 'The free keys are gone. Nothing was charged. Start a key with $5, or let your agent pay from its own wallet.'
          : opts.topups ? 'The free keys are gone. Nothing was charged. Start a key with $5.'
            : opts.wallets ? 'The free keys are gone. Nothing was charged. Top-ups are coming soon. Your agent can pay from its own wallet.'
              : 'The free keys are gone. Nothing was charged. Top-ups and agent wallets are coming soon.';
        const kids = [el('h2', { class: 'title title-md' }, `All ${total} free keys are `, el('em', { text: 'taken' }), '.'), el('p', { text: body })];
        const row = el('div', { class: 'patch-row' });
        if (opts.topups) row.append(el('button', { class: 'patch patch-coral patch-sm', type: 'button', onclick: () => root.dispatchEvent(new CustomEvent('candle:topup', { bubbles: true, detail: { pack: '5', start: true } })) }, el('span', { text: 'Add $5' })));
        if (opts.wallets) row.append(el('a', { class: opts.topups ? 'patch patch-cream patch-sm' : 'patch patch-coral patch-sm', href: 'connect.html#wallets-title' }, el('span', { text: 'Use a wallet' })));
        if (row.childElementCount) kids.push(row);
        root.replaceChildren(...kids);
        return;
      }
      const head = left === 1 ? [el('b', { class: 'pool-n', text: '1' }), ' free key left.']
        : left < 50 ? ['Only ', el('b', { class: 'pool-n', text: String(left) }), ' free keys left.']
          : [el('b', { class: 'pool-n', text: left.toLocaleString('en-GB') }), ' free keys left.'];
      root.replaceChildren(el('p', { class: 'pool-count' }, ...head), el('p', { class: 'pool-sub', text: 'Each one starts with $1, so 20 answers.' }));
    }
    render(state);
    return { update: render, destroy() {} };
  }

  const KINDS = { meter, bar, pool };
  function mount(root, state = {}, opts = {}) {
    const kind = KINDS[root.dataset.candle] || meter;
    const h = kind(root, state, opts);
    const handle = { update: (s) => h.update(s || {}), destroy() { h.destroy(); mounted.delete(handle); } };
    mounted.add(handle);
    return handle;
  }
  window.Candle = { mount, update: (s) => mounted.forEach((h) => h.update(s)) };
})();
