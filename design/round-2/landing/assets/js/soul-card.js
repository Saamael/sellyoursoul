/* One hanging soul, built from the public list (GET /api/souls). The home page rail (rail-live.js) and the
   all-souls page (souls.js) both build their cards here, so the two cannot drift apart. The markup is the same
   as the cards tools/build-rail.mjs writes into index.html, which is what rail.js and landing.css expect.
   Every value from the server is set as text or as an attribute through Felt.el, never as HTML. A look address
   is used only when it is one of our own (/api/souls/<slug>/look?v=<number>); anything else gets the house ghost. */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;

  // Thread lengths, the same cycle tools/souls.mjs gives the built cards.
  const LENGTHS = [46, 96, 30, 78, 40, 104, 58, 86, 34, 70, 50, 92, 64];
  const BADGE = { 'Demo soul': 'demo', Verified: 'verified', Unverified: 'unverified' };
  const HOUSE_GHOST = 'assets/img/ghost-eyes.webp';
  const LOOK_RE = /^\/api\/souls\/[a-z0-9][a-z0-9-]{0,79}\/look\?v=\d{1,16}$/;
  const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;

  const cents = (micro) => {
    const c = (typeof micro === 'number' && micro > 0 ? micro : 50000) / 10000;
    return `${Number.isInteger(c) ? String(c) : c.toFixed(1).replace(/\.0$/, '')}¢`;
  };
  /** "food-packaging" -> "Food packaging". */
  const titleOf = (s) => {
    const t = String(s || '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  };
  /** The topic a soul hangs under: its domain, else its first tag, else "Other". Lower case, hyphens as spaces. */
  const topicOf = (s) => {
    const raw = (typeof s.domain === 'string' && s.domain.trim()) || (Array.isArray(s.tags) && typeof s.tags[0] === 'string' ? s.tags[0] : '') || 'other';
    return raw.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'other';
  };
  const usable = (s) => s && typeof s.slug === 'string' && SLUG_RE.test(s.slug);

  /** The <li> for one soul. `i` picks the thread length, so neighbours hang at different heights. */
  function li(s, i = 0) {
    const name = typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 60) : s.slug;
    const trade = titleOf(topicOf(s)).slice(0, 60);
    const label = typeof s.status_label === 'string' && BADGE[s.status_label] ? s.status_label : 'Unverified';
    const price = cents(s.price_micro);
    const own = typeof s.look_url === 'string' && LOOK_RE.test(s.look_url);
    const img = F.el('img', { src: own ? s.look_url : HOUSE_GHOST, width: '640', height: '640', alt: own ? `${name}: a felt ghost dressed for ${trade.toLowerCase()}` : `${name}: the house ghost`, loading: 'lazy', decoding: 'async' });
    const node = F.el('li', { class: own ? 'soul is-real' : 'soul is-real is-house', style: `--len:${LENGTHS[i % LENGTHS.length]}px;--ax:${own ? '.46' : '.5'};--ay:.05`, 'data-live': s.slug },
      F.el('a', { class: 'hit', href: `summon.html?soul=${encodeURIComponent(s.slug)}`, 'aria-label': `${name}, ${trade.toLowerCase()}, ${label.toLowerCase()}. Ask for ${price.replace('¢', ' cents')}.` }),
      F.el('span', { class: 'ring', 'aria-hidden': 'true' }),
      F.el('div', { class: 'swing', 'aria-hidden': 'true' },
        F.el('span', { class: 'thread' }),
        F.el('div', { class: 'body' },
          F.el('span', { class: 'art' }, img),
          F.el('span', { class: 'tag' },
            F.el('span', { class: 'tag-name', text: name }),
            F.el('span', { class: 'tag-trade', text: trade }),
            F.el('span', { class: 'tag-row' }, F.el('span', { class: 'price', text: `${price} an answer` }), F.el('span', { class: `badge ${BADGE[label]}`, text: label })),
            F.el('span', { class: 'ask', text: `Ask for ${price} →` })))));
    // A picture that fails to load falls back to the house ghost once, so a card never hangs empty.
    img.addEventListener('error', () => { if (img.getAttribute('src') !== HOUSE_GHOST) { img.src = HOUSE_GHOST; node.classList.add('is-house'); } }, { once: true });
    return node;
  }

  /** Public souls, in the server's order; with `q`, the souls that fit that question. Never throws:
      { ok: false, souls: [] } when the list cannot be read. */
  async function find({ q = '', limit = 20 } = {}) {
    try {
      const query = new URLSearchParams();
      if (q) query.set('q', q);
      query.set('limit', String(limit));
      const res = await fetch(`/api/souls?${query}`, { headers: { Accept: 'application/json' }, credentials: 'omit' });
      if (!res.ok) return { ok: false, souls: [] };
      const data = await res.json();
      return { ok: true, souls: Array.isArray(data.souls) ? data.souls.filter(usable) : [] };
    } catch {
      return { ok: false, souls: [] };
    }
  }
  const list = async (limit = 20) => (await find({ limit })).souls;

  window.SoulCard = { li, list, find, topicOf, titleOf, usable, cents, LENGTHS };
})();
