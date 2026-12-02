/* The home page rail shows the real souls first (GET /api/souls), on the same hooks the understudies hang on.
   Loads before rail.js and sets window.SysRailReady: rail.js reads its cards once, so it waits for this promise.
   - Real souls go first, in the server's order. A real soul that is also one of the cast keeps its cast card.
   - The understudies fill the hooks that are left, up to HOOKS in all. Their link goes to the all-souls page with
     their trade as the search, since there is no such soul to ask.
   - If the list cannot be read in WAIT_MS, or is empty, the rail stays as it was written in index.html.
   Cards are built by soul-card.js: server text is only ever set as text. */
(() => {
  'use strict';
  const C = window.SoulCard;
  const track = document.querySelector('#souls .track');
  if (!C || !track) return;
  const HOOKS = 15;       // souls on the rail, not counting the free hook at the end (the rail no longer holds the page, so every live soul can hang)
  const WAIT_MS = 1500;

  function hang(souls) {
    if (!souls.length) return;
    const cast = [...track.querySelectorAll('.soul[data-soul]')];
    const bySlug = new Map(cast.map((li) => [li.dataset.soul, li]));
    // Souls written from a person's own work go first, taking turns with the demo cast (hooks 2, 4, 6, ...), so the
    // first screen shows real experts and the felt cast side by side. Both kinds are live souls from the server's list.
    // The Lightkeeper, the cast's lead, takes the first hook; a soul whose name is still a working title (no capital)
    // hangs after the other real ones.
    const titled = (s) => (/^\p{Lu}/u.test(String(s.name || '').trim()) ? 0 : 1);
    const own = souls.filter((s) => s.status_label !== 'Demo soul').sort((a, b) => titled(a) - titled(b));
    const demo = souls.filter((s) => s.status_label === 'Demo soul').sort((a, b) => (b.slug === 'the-lightkeeper') - (a.slug === 'the-lightkeeper'));
    const order = [];
    while (own.length || demo.length) { if (demo.length) order.push(demo.shift()); if (own.length) order.push(own.shift()); }
    const real = order.slice(0, HOOKS).map((s, i) => bySlug.get(s.slug) || C.li(s, i));
    const isReal = new Set(real);
    track.prepend(...real);
    const understudies = cast.filter((li) => !isReal.has(li));
    while (real.length + understudies.length > HOOKS) understudies.pop().remove();
    for (const li of understudies) {
      const name = (li.querySelector('.tag-name') || {}).textContent || 'This soul';
      const trade = ((li.querySelector('.tag-trade') || {}).textContent || '').trim();
      const hit = li.querySelector('.hit'), ask = li.querySelector('.ask');
      if (hit) {
        hit.setAttribute('href', trade ? `souls.html?q=${encodeURIComponent(trade)}` : 'souls.html');
        hit.setAttribute('aria-label', `${name.trim()}, ${trade.toLowerCase()}, demo soul. See the real souls.`);
      }
      if (ask) ask.textContent = 'See real souls →';
    }
    // Neighbours hang at different heights, whatever order they ended up in.
    [...track.querySelectorAll('.soul')].forEach((li, i) => li.style.setProperty('--len', `${C.LENGTHS[i % C.LENGTHS.length]}px`));
    const total = document.querySelector('#souls .tape-total');
    if (total) total.textContent = String(real.length + understudies.length);
    track.dataset.real = String(real.length);
  }

  // A list that arrives after rail.js has started is dropped: the rail has already read its cards.
  let late = false;
  const listed = C.list(50).then((souls) => { if (!late) hang(souls); }).catch(() => { /* the rail stays as written */ });
  window.SysRailReady = Promise.race([listed, new Promise((done) => setTimeout(() => { late = true; done(); }, WAIT_MS))]);
})();
