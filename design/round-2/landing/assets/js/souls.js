/* Sell Your Soul: the all-souls page. One rod for each trade, every public soul hanging from it, and a search.
   Live: GET /api/souls?limit= (everyone) and GET /api/souls?q= (the souls that fit a question).
   The cards are built by soul-card.js, the same ones the home page rail shows. Text from the server and from the
   search box is only ever set as text. The search is never written into the address bar.
   souls.html?q=<words> opens with that search already run; souls.html#trade-<name> opens at that rod. */
(() => {
  'use strict';
  const F = window.Felt, C = window.SoulCard;
  const rods = document.getElementById('rods');
  if (!F || !C || !rods) return;
  const { el } = F;
  const $ = (id) => document.getElementById(id);
  const form = $('soul-search'), input = $('sq'), topics = $('topics'), status = $('souls-status'), hook = $('free-hook');

  const EVERYONE = 100;      // the most the list gives in one reply (src/api/souls.ts MAX_LIST)
  const Q_MAX = 100;         // the longest search the server takes (MAX_Q_CHARS)
  const ASK_FROM = 3;        // characters before the server is asked; shorter searches look at names and trades only
  const ASK_WAIT = 350;      // ms after the last keystroke

  let all = [];              // every public soul, in the server's order
  let shown = '';            // what the rods show now, so the same result is not hung twice
  let turn = 0;              // the newest search wins

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const idOf = (trade) => `trade-${trade.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'other'}`;

  function freeHook(trade, i) {
    const li = hook.content.firstElementChild.cloneNode(true);
    li.style.setProperty('--len', `${C.LENGTHS[i % C.LENGTHS.length]}px`);
    if (trade) li.querySelector('.tag-trade').textContent = `Know ${trade}? This hook is free.`;
    return li;
  }

  /** One rod: a heading, the rod, the souls and a free hook at the end. */
  function rod(title, souls, { id = '', trade = '' } = {}) {
    const track = el('ul', { class: 'track', 'aria-label': `Souls: ${title}` }, souls.map((s, i) => C.li(s, i)), freeHook(trade, souls.length));
    const row = el('section', { class: 'rod-row', 'aria-label': title },
      el('div', { class: 'wrap rod-head' }, el('h2', { class: 'rod-title', text: title }), el('span', { class: 'rod-count', text: plural(souls.length, 'soul', 'souls') })),
      el('div', { class: 'rail-wrap' }, el('div', { class: 'rod', 'aria-hidden': 'true' }), track));
    if (id) row.id = id;
    return row;
  }

  /** A rod wider than the screen says so. */
  function hints() {
    for (const row of rods.querySelectorAll('.rod-row')) {
      const track = row.querySelector('.track'), old = row.querySelector('.rod-hint');
      const wide = track.scrollWidth > track.clientWidth + 8;
      if (wide && !old) row.append(el('p', { class: 'rod-hint', 'aria-hidden': 'true', text: 'Swipe for more souls →' }));
      else if (!wide && old) old.remove();
    }
  }

  function byTrade(souls) {
    const groups = new Map();
    for (const s of souls) {
      const t = C.topicOf(s);
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t).push(s);
    }
    // The fullest rod first; "other" always last.
    return [...groups].sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }

  function showEveryone(note = '') {
    const groups = byTrade(all);
    if (shown !== 'everyone') {
      rods.replaceChildren(...groups.map(([t, list]) => rod(C.titleOf(t), list, { id: idOf(t), trade: t === 'other' ? '' : t })));
      topics.replaceChildren(...groups.map(([t, list]) => el('li', { class: 'chip' }, el('a', { href: `#${idOf(t)}`, text: C.titleOf(t) }), el('span', { class: 'sec', text: String(list.length) }))));
      shown = 'everyone';
      requestAnimationFrame(hints);
    }
    topics.hidden = groups.length < 2;
    status.textContent = note || `${plural(all.length, 'soul', 'souls')} on ${plural(groups.length, 'rod', 'rods')}.`;
  }

  function showFound(q, found) {
    const mark = `found:${found.map((s) => s.slug).join(',')}`;
    if (shown !== mark) {
      rods.replaceChildren(rod('Best fits', found));
      shown = mark;
      requestAnimationFrame(hints);
    }
    topics.hidden = true;
    status.textContent = `${plural(found.length, 'soul fits', 'souls fit')} “${q}”.`;
  }

  // Names, trades and tags are matched here, at once; a question is matched by the server against what souls know.
  const wordsOf = (q) => q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const textOf = (s) => `${typeof s.name === 'string' ? s.name : ''} ${C.topicOf(s)} ${Array.isArray(s.tags) ? s.tags.join(' ') : ''}`.toLowerCase();
  function near(q) {
    const words = wordsOf(q);
    return words.length ? all.filter((s) => { const text = textOf(s); return words.every((w) => text.includes(w)); }) : [];
  }

  async function search(raw) {
    const mine = ++turn;
    const q = String(raw || '').trim().slice(0, Q_MAX);
    if (!q) { showEveryone(); return; }
    const local = near(q);
    const ask = q.length >= ASK_FROM;
    if (local.length) showFound(q, local);
    else if (ask) status.textContent = 'Looking…';
    else showEveryone(`Nothing called “${q}”. Here is every soul.`);
    if (!ask) return;
    const r = await C.find({ q, limit: 20 });
    if (mine !== turn) return;
    const have = new Set(local.map((s) => s.slug));
    const found = [...local, ...r.souls.filter((s) => !have.has(s.slug))];
    if (found.length) showFound(q, found);
    else showEveryone(r.ok ? `No soul fits “${q}” yet. Here is every soul.` : 'The search did not answer just now. Here is every soul.');
  }

  let wait = 0;
  input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => search(input.value), ASK_WAIT); });
  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(wait); search(input.value); });
  let sized = 0;
  addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(hints, 150); });

  (async () => {
    const r = await C.find({ limit: EVERYONE });
    all = r.souls;
    if (!r.ok) { status.textContent = 'The souls could not be fetched just now. Reload the page in a moment.'; return; }
    if (!all.length) { status.textContent = 'No soul hangs here yet. Yours could be the first.'; return; }
    const q = (F.params.get('q') || '').trim().slice(0, Q_MAX);
    if (q) { input.value = q; await search(q); return; }
    showEveryone();
    // The rods were hung after the page loaded, so a #trade-… address is walked to here.
    const at = /^#trade-[a-z0-9-]{1,80}$/.test(location.hash) ? document.getElementById(location.hash.slice(1)) : null;
    if (at) at.scrollIntoView();
  })();
})();
