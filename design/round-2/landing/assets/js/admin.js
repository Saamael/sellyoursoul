/* Founder overview: every soul with its counts and money, and the site's totals (GET /api/admin/overview).
   The admin secret is typed into a password field, read once, and the field is cleared at once. From then on it
   lives only in this closure, and goes out only in the Authorization header of a same-origin request. It is never
   stored, never put in a URL or the page, and never logged. Lock, a refused secret, leaving the page or 15 quiet
   minutes forget it. Every value from the server is written as text (textContent or Felt.el), never as HTML. */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const $ = (id) => document.getElementById(id);
  const PATH = '/api/admin/overview';
  const IDLE_MS = 15 * 60 * 1000;
  const STATUSES = ['draft', 'listed', 'deleting', 'deleted'];

  const form = $('lock-form'), input = $('secret'), unlock = $('unlock'), statusLine = $('admin-status');
  const locked = $('locked'), opened = $('opened');
  const fStatus = $('f-status'), fLimit = $('f-limit'), more = $('more');
  const soulsBody = $('souls-body'), ansBody = $('ans-body'), cards = $('ov-cards');

  let secret = null;          // only while the page is open, only here
  let gen = 0;                // bumped on every lock, so a reply that lands after a lock is dropped
  let busy = false;
  let shown = 0;
  let nextBefore = null;
  let idleTimer = 0;

  /* ---------- plain text helpers ---------- */
  const int = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const count = (v) => int(v).toLocaleString('en-GB');
  const usd = (micro) => `$${(int(micro) / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
  const usdNano = (nano) => `$${(int(nano) / 1e9).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  const when = (ms) => {
    if (typeof ms !== 'number' || !Number.isFinite(ms)) return 'Never';
    try { return new Date(ms).toISOString().slice(0, 16).replace('T', ' '); } catch { return String(ms); }
  };
  const size = (bytes) => (typeof bytes === 'number' ? `${(bytes / 1000).toLocaleString('en-GB', { maximumFractionDigits: 1 })} kB` : 'None');
  const orNone = (v) => (typeof v === 'number' && Number.isFinite(v) ? count(v) : 'None');
  const yesNo = (v) => (v === true ? 'Yes' : 'No');

  const MESSAGES = {
    closed: 'That secret doesn’t open this page. Nothing was shown or changed.',
    slow: 'That’s a lot of tries in one minute. Nothing was changed. Wait a minute, then try again.',
    network: 'The connection dropped before the server answered. Nothing was changed. Try again.',
    other: 'Something went wrong on our side. Nothing was changed. Try again in a moment.',
  };

  function say(msg) {
    statusLine.textContent = msg;
    if (msg) F.announce(msg);
  }

  /* ---------- forgetting ---------- */
  function forget() {
    secret = null;
    gen++;
    clearTimeout(idleTimer);
    shown = 0;
    nextBefore = null;
    soulsBody.replaceChildren();
    ansBody.replaceChildren();
    cards.replaceChildren();
    $('ov-generated').textContent = '';
    $('souls-count').textContent = '';
    more.hidden = true;
    opened.hidden = true;
    locked.hidden = false;
    document.body.dataset.state = 'locked';
  }
  function stillHere() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!secret) return;
      forget();
      say('Locked after 15 quiet minutes. Type the secret to open it again.');
    }, IDLE_MS);
  }
  addEventListener('pagehide', forget);

  /* ---------- the one request ---------- */
  async function ask(params) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '') qs.set(k, String(v));
    const url = qs.toString() ? `${PATH}?${qs}` : PATH;
    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json', Authorization: `Bearer ${secret}` },
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      return { error: 'network' };
    }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (res.status === 401 || res.status === 403) return { error: 'closed' };
    if (res.status === 429) return { error: 'slow' };
    if (!res.ok) {
      const m = data && data.error && typeof data.error.message === 'string' ? data.error.message : '';
      return { error: 'other', message: m };
    }
    if (!data || !data.totals || !Array.isArray(data.souls) || !data.page) return { error: 'other' };
    return { data };
  }

  async function load(older) {
    if (!secret || busy) return;
    busy = true;
    const mine = gen;
    const status = STATUSES.includes(fStatus.value) ? fStatus.value : '';
    const limit = ['50', '100', '200'].includes(fLimit.value) ? fLimit.value : '50';
    setBusy(true);
    say(older ? 'Reading older souls…' : 'Reading the ledger…');
    const r = await ask({ status, limit, before: older ? nextBefore : null });
    busy = false;
    setBusy(false);
    if (mine !== gen) return;                       // locked while the request was out
    if (r.error) {
      const msg = r.error === 'other' && r.message ? r.message : MESSAGES[r.error];
      // A refused secret is forgotten at once. Other failures keep it only once it has opened the page.
      if (r.error === 'closed' || opened.hidden) {
        forget();
        say(msg);
        input.focus();
        return;
      }
      say(msg);
      return;
    }
    stillHere();
    const d = r.data;
    renderTotals(d);
    if (!older) { soulsBody.replaceChildren(); shown = 0; }
    soulsBody.append(...d.souls.map(row));
    shown += d.souls.length;
    nextBefore = typeof d.page.next_before === 'number' ? d.page.next_before : null;
    more.hidden = nextBefore === null;
    const what = status ? `${status} ` : '';
    $('souls-count').textContent = shown === 0
      ? `No ${what}souls yet.`
      : `${count(shown)} ${what}${shown === 1 ? 'soul' : 'souls'}, newest first.${nextBefore === null ? '' : ' There are older ones.'}`;
    if (opened.hidden) {
      locked.hidden = true;
      opened.hidden = false;
      document.body.dataset.state = 'open';
      $('ov-title').focus();
    }
    say('');
  }

  function setBusy(on) {
    for (const b of [unlock, more, $('refresh')]) b.disabled = on;
    fStatus.disabled = on;
    fLimit.disabled = on;
  }

  /* ---------- totals ---------- */
  const OUTCOMES = [
    ['answered_paid', 'Answered, paid'],
    ['answered_free', 'Answered, free credit'],
    ['not_covered', 'Not covered'],
    ['needs_context', 'Needs context'],
    ['refused', 'Refused'],
    ['failed', 'Failed'],
    ['other', 'Other: waiting, withdrawn or unpaid'],
  ];

  function card(title, big, bigLabel, lines) {
    return F.el('div', { class: 'ov-card' },
      F.el('h3', { text: title }),
      F.el('p', { class: 'ov-big' }, F.el('b', { text: big }), F.el('span', { text: bigLabel })),
      F.el('ul', {}, lines.map(([k, v]) => F.el('li', {}, F.el('span', { text: k }), F.el('b', { text: v })))));
  }

  function renderTotals(d) {
    const t = d.totals || {};
    const s = t.souls || {}, st = s.by_status || {}, fk = t.free_keys || {}, p = t.paid || {}, m = t.model_spend || {};
    $('ov-generated').textContent = `Read at ${when(d.generated_at)} UTC. Money in US dollars, as the ledger keeps it.`;
    cards.replaceChildren(
      card('Souls', count(s.all), 'in all', [['Listed', count(st.listed)], ['Draft', count(st.draft)], ['Deleting', count(st.deleting)], ['Deleted', count(st.deleted)]]),
      card('Who sees them', count(s.public), 'public', [['Public', count(s.public)], ['Private', count(s.private)], ['Demo', count(s.demo)], ['Test', count(s.test)]]),
      card('Free keys', count(fk.left), 'left', [['Given out', count(fk.given_out)], ['Left', count(fk.left)]]),
      card('Paid so far', usd(p.paid_to_souls_micro), 'to souls', [['Paid answers', count(p.paid_answers)], ['Free answers', count(p.free_answers)], ['Paid to souls', usd(p.paid_to_souls_micro)]]),
      card(`Model spend, ${typeof m.month === 'string' ? m.month : 'this month'}`, usdNano(m.spent_nusd), 'spent', [
        ['Spent', usdNano(m.spent_nusd)],
        ['Held for calls running now', usdNano(m.reserved_nusd)],
        ['Monthly cap', typeof m.cap_nusd === 'number' ? usdNano(m.cap_nusd) : 'No call yet this month'],
      ]),
    );
    const a = t.answers || {}, d1 = a.last_24h || {}, d7 = a.last_7d || {};
    ansBody.replaceChildren(...OUTCOMES.map(([k, label]) =>
      F.el('tr', {}, F.el('th', { scope: 'row', text: label }), F.el('td', { class: 'num', text: count(d1[k]) }), F.el('td', { class: 'num', text: count(d7[k]) }))));
  }

  /* ---------- one row per soul ---------- */
  const STATUS_LABEL = { draft: 'Draft', listed: 'Listed', deleting: 'Deleting', deleted: 'Deleted' };

  function row(s) {
    const tags = Array.isArray(s.tags) ? s.tags.filter((t) => typeof t === 'string') : [];
    const st = STATUSES.includes(s.status) ? s.status : '';
    const flags = [s.public === true ? 'Public' : 'Private', s.is_demo === true ? 'Demo' : null, s.is_test === true ? 'Test' : null, s.verification === 'verified' ? 'Verified' : null].filter(Boolean);
    const num = (text, warn) => F.el('td', { class: warn ? 'num is-warn' : 'num', text });
    // rating_count is the number of buyers who rated; the public pages show a rating only from 3 of them.
    const raters = int(s.rating_count);
    const rating = typeof s.rating_average === 'number' ? `${s.rating_average.toLocaleString('en-GB', { minimumFractionDigits: 1 })} from ${count(raters)} ${raters === 1 ? 'buyer' : 'buyers'}` : 'None yet';
    return F.el('tr', { class: st === 'deleted' ? 'is-tomb' : null },
      F.el('th', { scope: 'row', class: 'soul-cell' },
        F.el('b', { text: typeof s.name === 'string' && s.name ? s.name : 'No name' }),
        F.el('small', { text: typeof s.slug === 'string' ? s.slug : '' }),
        typeof s.domain === 'string' && s.domain ? F.el('small', { text: s.domain }) : null,
        tags.length ? F.el('small', { text: tags.join(', ') }) : null,
        F.el('small', { class: 'mono', text: typeof s.soul_id === 'string' ? s.soul_id : '' })),
      F.el('td', {}, F.el('span', { class: st ? `st st-${st}` : 'st', text: STATUS_LABEL[st] || 'Unknown' }), F.el('small', { class: 'flags', text: flags.join(', ') })),
      F.el('td', { text: when(s.created_at) }),
      F.el('td', { text: when(s.updated_at) }),
      num(orNone(s.live_version)),
      num(orNone(s.sections)),
      num(size(s.bytes)),
      num(orNone(s.quality_score)),
      num(usd(s.price_micro)),
      num(count(s.paid_answers)),
      num(count(s.free_answers)),
      num(count(s.paying_buyers)),
      num(rating),
      num(usd(s.balance_micro)),
      num(usd(s.lifetime_earned_micro)),
      F.el('td', { text: when(s.last_answer_at) }),
      num(count(s.not_covered_30d), int(s.not_covered_30d) > 0),
      num(count(s.needs_context_30d), int(s.needs_context_30d) > 0),
      num(count(s.refused_30d), int(s.refused_30d) > 0),
      F.el('td', { text: yesNo(s.has_payout_address) }),
      F.el('td', { text: yesNo(s.has_look) }));
  }

  /* ---------- controls ---------- */
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    input.value = '';                                // out of the page at once
    if (!v) { say('Type the admin secret first.'); input.focus(); return; }
    secret = v;
    load(false);
  });
  $('filters').addEventListener('submit', (e) => e.preventDefault());
  fStatus.addEventListener('change', () => load(false));
  fLimit.addEventListener('change', () => load(false));
  $('refresh').addEventListener('click', () => load(false));
  more.addEventListener('click', () => load(true));
  $('lock').addEventListener('click', () => {
    forget();
    say('Locked. The secret is forgotten.');
    input.focus();
  });

  // The form works only with this script: without it the button stays off and nothing can send the secret.
  unlock.disabled = false;
})();
