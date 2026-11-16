/* Founder overview: every soul with its counts and money, the site's totals (GET /api/admin/overview), and the
   farming watch with its switches (GET /api/admin/watch, POST /api/admin/watch/scan, POST /api/admin/watch/act).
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
    clearWatch();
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
    if (!older) loadWatch();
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

  /* ---------- the watch: alerts, holds, and the switches (GET /api/admin/watch, POST .../scan, POST .../act) ----------
     Every switch has its opposite and none moves money or deletes anything. The two that stop something for a
     buyer or a seller (block a soul, freeze a key) need a second click. Ids shown here are handles, not keys. */
  const WATCH = '/api/admin/watch';
  const wAlerts = $('watch-alerts'), wHeld = $('watch-held'), wFrozen = $('watch-frozen'), wCandles = $('watch-candles'), wResolved = $('watch-resolved'), wGaps = $('watch-gaps');
  const wNote = $('watch-note'), wStatus = $('watch-status'), wScan = $('watch-scan');
  let watchBusy = false;

  function wSay(msg) {
    wStatus.textContent = msg;
    if (msg) F.announce(msg);
  }

  async function api(method, path, body) {
    let res;
    try {
      res = await fetch(path, {
        method,
        headers: { Accept: 'application/json', Authorization: `Bearer ${secret}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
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
    if (!res.ok || !data || typeof data !== 'object') {
      return { error: 'other', message: data && data.error && typeof data.error.message === 'string' ? data.error.message : '' };
    }
    return { data };
  }
  const failText = (r) => (r.error === 'other' && r.message ? r.message : MESSAGES[r.error]);

  function setWatchBusy(on) {
    watchBusy = on;
    wScan.disabled = on;
    for (const b of document.querySelectorAll('.watch-btn')) b.disabled = on;
  }

  function clearWatch() {
    for (const n of [wAlerts, wHeld, wFrozen, wCandles, wResolved, wGaps]) n.replaceChildren();
    wNote.textContent = '';
    wStatus.textContent = '';
  }

  async function loadWatch(msg) {
    if (!secret) return;
    const mine = gen;
    const r = await api('GET', WATCH);
    if (mine !== gen) return;
    if (r.error) { wSay(failText(r)); return; }
    stillHere();
    renderWatch(r.data);
    wSay(msg || '');
  }

  async function act(body, done) {
    if (!secret || watchBusy) return;
    const mine = gen;
    setWatchBusy(true);
    const r = await api('POST', `${WATCH}/act`, body);
    setWatchBusy(false);
    if (mine !== gen) return;
    if (r.error) { wSay(failText(r)); return; }
    await loadWatch(r.data.changed === true ? done : 'Nothing changed: it was already that way.');
  }

  /* A button. With `confirm`, the first click only arms it for 5 seconds and the second click acts. */
  function button(label, go, o = {}) {
    const b = F.el('button', { class: o.strong ? 'watch-btn is-strong' : 'watch-btn', type: 'button', text: label });
    let armed = 0;
    b.addEventListener('click', () => {
      if (o.confirm && !armed) {
        b.textContent = o.confirm;
        b.classList.add('is-armed');
        armed = setTimeout(() => { armed = 0; b.textContent = label; b.classList.remove('is-armed'); }, 5000);
        return;
      }
      clearTimeout(armed);
      go();
    });
    return b;
  }
  const holdBtn = (id, on) => (on
    ? button('Release payouts', () => act({ action: 'release_payouts', soul_id: id }, 'Payouts released.'))
    : button('Hold payouts', () => act({ action: 'hold_payouts', soul_id: id }, 'Payouts are on hold. Nothing was taken.')));
  const blockBtn = (id, on) => (on
    ? button('Unblock soul', () => act({ action: 'unblock_soul', soul_id: id }, 'The soul answers again.'))
    : button('Block soul', () => act({ action: 'block_soul', soul_id: id }, 'The soul is blocked: it answers nothing and is not listed.'), { confirm: 'Click again to block' }));
  const freezeBtn = (id, on) => (on
    ? button('Unfreeze key', () => act({ action: 'unfreeze_key', key_id: id }, 'Key unfrozen.'))
    : button('Freeze key', () => act({ action: 'freeze_key', key_id: id }, 'Key frozen. It runs nothing until you unfreeze it.'), { confirm: 'Click again to freeze' }));

  const FACTS = [
    ['paid_answers', 'Paid answers'], ['answers', 'Answers'], ['top_buyer_answers', 'From the top buyer'], ['buyers', 'Buyers'],
    ['keys', 'Keys'], ['new_single_soul_keys', 'New keys that ask only this soul'], ['paid_answers_from_them', 'Paid answers from them'],
    ['networks', 'Networks'], ['questions', 'Questions'], ['questions_last_hour', 'Questions in the last hour'],
    ['questions_last_24h', 'Questions in the last 24 hours'], ['free_keys', 'Free keys'], ['from_browser', 'From a browser'],
    ['from_agent', 'From agents'], ['given', 'Given'], ['ceiling', 'Ceiling'],
  ];
  function factsLine(f) {
    const span = typeof f.days === 'number' ? `Last ${f.days} days` : typeof f.hours === 'number' ? `Last ${f.hours} hours` : typeof f.day === 'string' ? f.day : '';
    return [span, ...FACTS.filter(([k]) => typeof f[k] === 'number').map(([k, label]) => `${label}: ${count(f[k])}`)].filter(Boolean).join(' · ');
  }
  const whoOf = (a) => (a.soul
    ? `${typeof a.soul.name === 'string' && a.soul.name ? a.soul.name : 'No name'} (${typeof a.soul.slug === 'string' ? a.soul.slug : a.subject_id})`
    : a.subject_kind === 'place' ? 'One network' : 'The site');

  function keyRow(k, frozenNow) {
    const id = String(k.key_id);
    const bits = [`${count(k.asks)} ${int(k.asks) === 1 ? 'question' : 'questions'}`];
    if (typeof k.paid === 'number') bits.push(`${count(k.paid)} paid`);
    if (typeof k.free === 'number') bits.push(`${count(k.free)} free`);
    if (typeof k.door === 'string') bits.push(k.door === 'agent' ? 'taken by an agent' : 'taken in a browser');
    if (typeof k.key_created_at === 'number') bits.push(`made ${when(k.key_created_at)}`);
    return F.el('li', {}, F.el('span', {}, F.el('span', { class: 'mono', text: id }), ` ${bits.join(', ')}`), freezeBtn(id, frozenNow.has(id)));
  }

  function alertCard(a, frozenNow) {
    const hold = a.severity === 'hold';
    const s = a.soul;
    const facts = a.facts && typeof a.facts === 'object' ? a.facts : {};
    const keys = Array.isArray(facts.top_keys) ? facts.top_keys.filter((k) => k && typeof k.key_id === 'string') : [];
    const state = s ? [
      `Balance ${usd(s.balance_micro)}`,
      s.payouts_on_hold ? (a.auto_action === 'payouts_held' ? 'Payouts held by the watch' : 'Payouts on hold') : 'Payouts not on hold',
      s.blocked ? 'Blocked: answers nothing' : 'Answering',
      s.demo_or_test ? 'Demo or test soul' : null,
    ].filter(Boolean).join(' · ') : '';
    return F.el('article', { class: hold ? 'watch-card is-hold' : 'watch-card' },
      F.el('h4', {}, F.el('span', { class: 'watch-tag', text: hold ? 'Money involved' : 'Look' }), whoOf(a)),
      F.el('p', { text: typeof a.rule_text === 'string' ? a.rule_text : String(a.rule) }),
      F.el('p', { class: 'watch-facts', text: factsLine(facts) }),
      s ? F.el('p', { class: 'watch-state', text: state }) : null,
      F.el('p', { class: 'watch-facts', text: `Opened ${when(a.created_at)} UTC, last seen ${when(a.updated_at)} UTC.${typeof a.emailed_at === 'number' ? ' Emailed to you.' : ''}` }),
      keys.length ? F.el('ul', { class: 'watch-keys' }, keys.map((k) => keyRow(k, frozenNow))) : null,
      F.el('div', { class: 'watch-acts' },
        s ? holdBtn(s.soul_id, s.payouts_on_hold === true) : null,
        s ? blockBtn(s.soul_id, s.blocked === true) : null,
        button('Nothing wrong', () => act({ action: 'clear_alert', alert_id: a.id }, 'Alert cleared. The same alert stays quiet for 7 days.')),
        button('Dealt with', () => act({ action: 'close_alert', alert_id: a.id }, 'Alert closed.'), { strong: true })));
  }

  const noneRow = (cols, text) => F.el('tr', {}, F.el('td', { colspan: String(cols), text }));

  function renderWatch(d) {
    const frozen = Array.isArray(d.frozen_keys) ? d.frozen_keys : [];
    const frozenNow = new Set(frozen.map((k) => String(k.key_id)));
    const email = d.email && d.email.configured === true
      ? `New alerts are emailed to you${d.email.via === 'loops' ? ' through Loops' : d.email.via === 'resend' ? ' through Resend' : ''}.`
      : 'Email is off: alerts show only here until LOOPS_API_KEY, LOOPS_ALERT_TEMPLATE_ID and ALERT_EMAIL_TO are set.';
    wNote.textContent = `${typeof d.last_scan_at === 'number' ? `Last scan ${when(d.last_scan_at)} UTC.` : 'No scan has run yet.'} The watch runs every ${int(d.scan_every_minutes) || 10} minutes. ${email}`;

    const alerts = Array.isArray(d.alerts) ? d.alerts : [];
    wAlerts.replaceChildren(...(alerts.length ? alerts.map((a) => alertCard(a, frozenNow)) : [F.el('p', { class: 'watch-empty', text: 'No open alerts.' })]));

    const held = Array.isArray(d.souls_on_hold) ? d.souls_on_hold : [];
    wHeld.replaceChildren(...(held.length ? held.map((s) => F.el('tr', {},
      F.el('th', { scope: 'row', class: 'soul-cell' }, F.el('b', { text: typeof s.name === 'string' && s.name ? s.name : 'No name' }), F.el('small', { text: typeof s.slug === 'string' ? s.slug : '' })),
      F.el('td', { text: s.payouts_on_hold ? `On hold since ${when(s.payout_hold_at)}${s.payout_hold_reason === 'founder' ? ', by you' : ', by the watch'}` : 'Not on hold' }),
      F.el('td', { text: s.blocked ? `Blocked since ${when(s.blocked_at)}` : 'Answering' }),
      F.el('td', { class: 'num', text: usd(s.balance_micro) }),
      F.el('td', {}, F.el('div', { class: 'watch-acts' }, holdBtn(s.soul_id, s.payouts_on_hold === true), blockBtn(s.soul_id, s.blocked === true))))) : [noneRow(5, 'None.')]));

    wFrozen.replaceChildren(...(frozen.length ? frozen.map((k) => F.el('tr', {},
      F.el('th', { scope: 'row' }, F.el('span', { class: 'mono', text: String(k.key_id) })),
      F.el('td', { text: when(k.frozen_at) }),
      F.el('td', { text: k.reason === 'fraud' ? 'Frozen from this page' : k.reason === 'dispute' ? 'Payment dispute' : k.reason === 'refund' ? 'Refund already spent' : 'Unknown' }),
      F.el('td', { class: 'num', text: count(k.asks) }),
      F.el('td', {}, k.reason === 'fraud' ? freezeBtn(String(k.key_id), true) : 'Lifted by the payment flow'))) : [noneRow(5, 'None.')]));

    const fk = d.free_keys_today || {}, br = fk.browser || {}, ag = fk.agent || {}, rf = fk.refused || {};
    const ceiling = (v) => (typeof v === 'number' ? count(v) : 'Not set');
    wCandles.replaceChildren(
      card('Browser keys', count(br.given), 'given today', [['Given', count(br.given)], ['Daily ceiling', ceiling(br.ceiling)]]),
      card('Agent keys', count(ag.given), 'given today', [['Given', count(ag.given)], ['Daily ceiling', ceiling(ag.ceiling)]]),
      card('Refused today', count(int(rf.vpn_or_server_network) + int(rf.same_device) + int(rf.same_network) + int(rf.daily_ceiling)), 'in all', [
        ['VPN or server network', count(rf.vpn_or_server_network)],
        ['Same device', count(rf.same_device)],
        ['Same network', count(rf.same_network)],
        ['Daily ceiling', count(rf.daily_ceiling)],
      ]),
      (() => {
        const pic = d.pictures || {};
        return card('Soul pictures', pic.on === true ? count(pic.made) : 'Off', pic.on === true ? 'made in all' : 'until LEONARDO_API_KEY is set', [
          ['Started today', `${count(pic.started_today)} of ${count(pic.ceiling)}`],
          ['Waiting', count(pic.waiting)],
          ['Being made', count(pic.in_progress)],
          ['Failed', count(pic.failed)],
        ]);
      })(),
    );

    const gaps = Array.isArray(d.gap_topics) ? d.gap_topics : [];
    wGaps.replaceChildren(...(gaps.length ? gaps.map((g) => F.el('tr', {},
      F.el('th', { scope: 'row', class: 'soul-cell' }, F.el('b', { text: typeof g.name === 'string' && g.name ? g.name : 'No name' }), F.el('small', { text: typeof g.slug === 'string' ? g.slug : '' })),
      F.el('td', { text: typeof g.topic === 'string' ? g.topic : '' }),
      F.el('td', { text: g.kind === 'partial' ? 'Answered in part' : 'Not covered' }),
      F.el('td', { class: 'num', text: count(g.count) }),
      F.el('td', { text: when(g.last_at) }))) : [noneRow(5, 'None yet.')]));

    const done = Array.isArray(d.resolved) ? d.resolved : [];
    wResolved.replaceChildren(...(done.length
      ? done.map((a) => F.el('li', { text: `${when(a.resolved_at)}: ${whoOf(a)}. ${typeof a.rule_text === 'string' ? a.rule_text : ''} ${a.status === 'cleared' ? 'Nothing wrong.' : 'Dealt with.'}` }))
      : [F.el('li', { text: 'None yet.' })]));
  }

  wScan.addEventListener('click', async () => {
    if (!secret || watchBusy) return;
    const mine = gen;
    setWatchBusy(true);
    wSay('Scanning…');
    const r = await api('POST', `${WATCH}/scan`);
    setWatchBusy(false);
    if (mine !== gen) return;
    if (r.error) { wSay(failText(r)); return; }
    const opened = int(r.data.opened), heldNow = int(r.data.payouts_held);
    await loadWatch(`Scan done: ${count(opened)} new ${opened === 1 ? 'alert' : 'alerts'}${heldNow > 0 ? `, payouts held on ${count(heldNow)} ${heldNow === 1 ? 'soul' : 'souls'}` : ''}.`);
  });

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
