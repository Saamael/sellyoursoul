/* Sell Your Soul: The Felt Theatre. Landing motion and small interactions.
   Built on felt.js (window.Felt): the house ghost is Felt.ghost, the peeking ghost uses Felt.EyeRig and
   Felt.Blinker, everything runs in the one Felt.loop, and felt.js handles copy buttons and patch squish.
   This file keeps only what is the landing's own: the hanging props, the lantern flicker, the peeker,
   the demo cursor, the prompt fold and the ledger. Everything pauses off-screen or in a hidden tab. */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const { clamp, lerp, still } = F;
  const demo = F.params.has('demo');
  if (demo) document.documentElement.classList.add('is-demo');

  /* ---------- demo mode: a simulated cursor sweeps the stage (registered first, so the ghost reads it) ---------- */
  const hero = document.querySelector('.hero');
  const fig = document.getElementById('ghost');
  const dc = document.querySelector('.demo-cursor');
  if (demo) {
    F.loop.add((now, dt, calm, t) => {
      const r = (fig || hero).getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height * 0.4;
      const x = cx + Math.sin(t * 1.3 - 1.4) * Math.min(innerWidth * 0.42, 560);
      const y = cy + Math.sin(t * 2.1) * Math.min(innerHeight * 0.3, 240);
      F.pointer.x = x; F.pointer.y = y;
      if (dc) dc.style.transform = `translate(${x}px, ${y}px)`;
    });
  }

  /* ---------- the house ghost: the shared felt ghost ---------- */
  const ghost = fig ? F.ghost(fig, { lift: 0.028, firstBlink: demo ? 1e9 : 1800 }) : null;
  if (ghost && demo) {   // in ?demo=1 the first blink comes at 1.5 s and holds 650 ms, so a screenshot can catch it
    setTimeout(() => { ghost.eyesClosed = true; }, 1500);
    setTimeout(() => { ghost.eyesClosed = false; ghost.blink = new F.Blinker(3000); }, 1500 + 125 + 650);
  }

  /* ---------- the ghost peeking over the spellbook ---------- */
  const peek = document.querySelector('.peeker canvas');
  if (peek) {
    const book = peek.closest('.spellbook');
    const rig = new F.EyeRig(peek);
    const blink = new F.Blinker(2600);
    let on = true;
    new IntersectionObserver(([en]) => { on = en.isIntersecting; }, { rootMargin: '80px' }).observe(book);
    const img = peek.parentElement.querySelector('img');
    if (img && !img.complete) img.addEventListener('load', () => rig.resize(), { once: true });
    addEventListener('resize', () => rig.resize());
    F.loop.add((now, dt, calm) => {
      if (!on) return;
      if (calm) { rig.gx = 0.05; rig.gy = 0.15; rig.blink = 0; }
      else {
        const r = peek.getBoundingClientRect();
        const ex = r.left + r.width * 0.405, ey = r.top + r.height * 0.325;   // between the eyes
        let dx = F.pointer.x - ex, dy = F.pointer.y - ey;
        const len = Math.hypot(dx, dy) || 1, reach = clamp(len / (r.width * 1.1), 0, 1);
        dx = (dx / len) * reach; dy = (dy / len) * reach;
        const k = 1 - Math.pow(0.0009, dt);
        rig.gx = lerp(rig.gx, dx, k); rig.gy = lerp(rig.gy, dy, k);
        rig.blink = blink.value(now);
      }
      rig.draw();
    });
  }

  /* ---------- lantern flicker: layered slow sines plus a little noise, never a strobe ---------- */
  let flame = 0.85, heroOn = true;
  const lit = hero ? [...hero.querySelectorAll('.fg-glow, .pump-light')] : [];
  const face = document.querySelector('.pump-face');
  if (hero) new IntersectionObserver(([en]) => { heroOn = en.isIntersecting; }).observe(hero);
  F.loop.add((now, dt, calm, t) => {
    if (calm || !hero || !heroOn) return;
    const f = 0.8 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1 + 1) * 0.04 + Math.sin(t * 2.2) * 0.05 + (Math.random() - 0.5) * 0.05;
    flame = lerp(flame, clamp(f, 0.55, 1), 0.35);
    // Opacity is set on the three lit elements themselves. Setting --flame on the hero restyled and repainted the
    // whole hero every frame (performance audit, 2 Dec 2026: about 1 s of paint per 4 s on a slow phone).
    const o = flame.toFixed(3);
    for (const el of lit) el.style.opacity = o;
    if (face) face.style.opacity = (0.75 + flame * 0.25).toFixed(3);
  });

  /* ---------- hanging props: idle sway + scroll push (a damped spring per prop) ---------- */
  const props = [...document.querySelectorAll('.prop[data-sway]')].map((el, i) => ({
    el, k: parseFloat(el.dataset.sway || '1.1'), a: 0, v: 0, phase: i * 1.7, on: true,
  }));
  const pio = new IntersectionObserver((list) => list.forEach((en) => { const p = props.find((q) => q.el === en.target); if (p) p.on = en.isIntersecting; }));
  props.forEach((p) => pio.observe(p.el));
  let lastY = scrollY, scrollV = 0;
  addEventListener('scroll', () => { const y = scrollY; scrollV += y - lastY; lastY = y; }, { passive: true });
  F.loop.add((now, dt, calm, t) => {
    const push = clamp(scrollV, -80, 80);
    scrollV = 0;
    for (const p of props) {
      if (!p.on) continue;
      if (calm) { if (p.a) { p.a = 0; p.el.style.transform = ''; } continue; }
      const idle = Math.sin(t * (0.7 + p.k * 0.12) + p.phase) * 1.4 * p.k;
      p.v += (-(p.a - idle) * 26 - p.v * 3.2) * dt + push * 0.05 * p.k;
      p.a = clamp(p.a + p.v * dt, -14, 14);
      p.el.style.transform = `rotate(${p.a.toFixed(2)}deg)`;
    }
  });

  /* ---------- after first paint and load, fetch the rest of the cast quietly ---------- */
  addEventListener('load', () => {
    setTimeout(() => document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; }), 600);
  });

  /* ---------- the whole prompt ---------- */
  // The page shows the short version. What an agent needs is the whole file at /sell-your-soul.md: the soul
  // format, the secret check and the upload. It is loaded once the page is idle, so "Copy the prompt" can hand
  // it over inside the click (Safari refuses a copy that has to wait for the network first). If it never loads,
  // the short version is copied, and its last line tells the agent where the whole one is.
  const more = document.querySelector('.more');
  const prompt = document.getElementById('prompt');
  const full = document.getElementById('prompt-full');
  const copyPrompt = document.querySelector('[data-copy="prompt"]');
  const short = prompt ? prompt.textContent : '';
  let whole = '';
  const loadWhole = () => fetch('/sell-your-soul.md')
    .then((r) => (r.ok ? r.text() : ''))
    .then((t) => {
      if (!full || !t.startsWith('# Sell your soul')) return;
      whole = t.trim();
      full.textContent = whole;
      if (copyPrompt) {
        copyPrompt.dataset.copy = 'prompt-full';
        copyPrompt.dataset.copied = 'The whole prompt is copied. Paste it into your agent and press Enter.';
      }
      if (prompt.classList.contains('is-open')) prompt.textContent = whole;
    })
    .catch(() => {});
  if (prompt && full) (window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(loadWhole);
  if (more && prompt) more.addEventListener('click', () => {
    const open = prompt.classList.toggle('is-open');
    prompt.textContent = open && whole ? whole : short;
    if (!open) prompt.scrollTop = 0;
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Fold it back up' : 'Show the whole prompt';
  });

  /* ---------- the ledger: the deal until there is a paid answer, then real figures from GET /api/stats ---------- */
  // No made-up numbers. Until the first paid answer (or if the API fails) the graves show the terms: 5¢, 70%, 20 answers free.
  const ledger = document.getElementById('ledger');
  const nAnswers = document.querySelector('[data-count="answers"]');
  const nPaid = document.querySelector('[data-count="paid"]');
  const nSouls = document.querySelector('[data-count="souls"]');
  const last = ledger && ledger.querySelector('.last');
  const ago = document.querySelector('[data-last-ago]');
  const who = document.querySelector('[data-who]');
  const money = window.SoulsData && window.SoulsData.money;
  const NF = new Intl.NumberFormat('en-GB');
  const fmtUsd = money ? money.usd : (micro) => '$' + (Math.floor(micro / 10_000) / 100).toFixed(2);
  const agoText = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s <= 1 ? 'just now' : `${s} seconds ago`;
    const m = Math.round(s / 60); if (m < 60) return m === 1 ? '1 minute ago' : `${m} minutes ago`;
    const h = Math.round(m / 60); if (h < 48) return h === 1 ? '1 hour ago' : `${h} hours ago`;
    return `${Math.round(h / 24)} days ago`;
  };
  if (ledger && nAnswers && nPaid && nSouls) {
    fetch('/api/stats', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || !Number.isFinite(d.paid_answers) || d.paid_answers < 1) return;
        const label = (k, t) => { const el = ledger.querySelector(`[data-label="${k}"]`); if (el) el.textContent = t; };
        nSouls.textContent = NF.format(d.souls_bound || 0); label('souls', 'souls bound');
        nAnswers.textContent = NF.format(d.paid_answers); label('answers', 'paid answers');
        nPaid.textContent = fmtUsd(d.paid_to_souls_micro || 0); label('paid', 'paid to souls');
        const note = ledger.querySelector('[data-ledger-note]');
        if (note) note.textContent = 'Live from the ledger. Free tastes are not counted.';
        if (last && ago && who && d.last_answer && Number.isFinite(d.last_answer.at)) {
          who.textContent = d.last_answer.soul_name;
          ago.textContent = agoText(Date.now() - d.last_answer.at);
          last.hidden = false;
        }
      })
      .catch(() => { /* not live yet: the graves keep showing the deal */ });
  }

  /* ---------- the free candle: how many starter keys are left, from GET /api/pool ---------- */
  // The server's number only. No reply, or a reply that is not a count: the line stays hidden and the offer stands.
  const fc = document.getElementById('free-candle');
  if (fc) {
    const fcLeft = document.getElementById('fc-left'), fcGo = document.getElementById('fc-go');
    const fcTitle = document.getElementById('fc-title'), fcSub = document.getElementById('fc-sub');
    const fcStatus = document.getElementById('fc-status'), fcLit = document.getElementById('fc-lit');
    const fcCheck = document.getElementById('fc-check'), fcSave = document.getElementById('fc-save');
    const A = window.SysApi;
    const holds = Boolean(A ? A.key.get() : F && F.browserKey && F.browserKey.get());
    const offer = { title: [...fcTitle.childNodes].map((n) => n.cloneNode(true)), sub: fcSub.textContent };
    let soldOut = false, busy = false, edition = null;

    // The candle is lit: this browser holds a key. The page says what it holds and what to do with it, with no
    // trip to another page. `bal` is the server's reply (a new key's, or GET /api/balance); without one, no figure.
    const lit = (bal) => {
      fc.classList.add('is-lit');
      fcLit.hidden = false;
      const em = document.createElement('em');
      em.textContent = 'is lit';
      fcTitle.replaceChildren('Your candle ', em, '.');
      if (bal && A && Number.isSafeInteger(bal.answers_left)) {
        if (Number.isInteger(bal.edition)) edition = bal.edition;
        const q = bal.answers_left;
        fcSub.textContent = `It holds ${q} ${q === 1 ? 'answer' : 'answers'}.`;
      } else fcSub.textContent = 'Ready when you are.';
    };
    const unlit = () => {
      fc.classList.remove('is-lit');
      fcLit.hidden = true;
      fcTitle.replaceChildren(...offer.title.map((n) => n.cloneNode(true)));
      fcSub.textContent = offer.sub;
    };
    if (holds) {
      lit(null);
      // The figure is the server's. A key that no longer opens anything puts the offer back.
      if (A) A.balance().then(lit).catch((e) => { if (e && e.code === 'wrong_key') unlit(); });
    }

    // Light it here: Cloudflare's browser check, then POST /api/keys/demo. The key goes into this browser's storage.
    if (A && fcGo && fcCheck) fcGo.addEventListener('click', async (e) => {
      if (soldOut || fc.classList.contains('is-lit')) return;        // a plain link then
      e.preventDefault();
      if (busy) return;
      busy = true;
      fcGo.setAttribute('aria-disabled', 'true');
      fcStatus.textContent = 'Checking this browser…';
      try {
        const reply = await A.mintFree(fcCheck, (step) => { fcStatus.textContent = step === 'ask' ? '' : step === 'mint' ? 'Lighting your candle…' : 'Checking this browser…'; });
        fcStatus.textContent = '';
        lit(reply);
        if (F && F.announce) F.announce('Your candle is lit. Save the key file, then summon a soul.');
        if (fcSave) fcSave.focus();
      } catch (err) {
        fcStatus.textContent = (err && err.message) || 'We couldn’t light a candle. Nothing was created. Try again in a moment.';
      } finally {
        busy = false;
        fcGo.removeAttribute('aria-disabled');
      }
    });
    // The key itself, for a password manager. It goes to the clipboard and nowhere on the page.
    const fcCopyKey = document.getElementById('fc-copy-key');
    const litStatus = document.getElementById('fc-lit-status') || fcStatus;   // under the buttons, so they stay put
    if (A && F && fcCopyKey) fcCopyKey.addEventListener('click', async () => {
      const k = A.key.get();
      const ok = k ? await F.copyText(k) : false;
      litStatus.textContent = ok ? 'The key is copied. Paste it somewhere only you can read, such as a password manager.'
        : k ? 'Copy did not work here. Save the key file instead.' : 'This browser holds no key any more. Reload the page.';
    });

    // "Copied" is shorter than a label. A button keeps the width it has when it is pressed, so the row never jumps.
    fc.querySelectorAll('.fc-actions .patch').forEach((b) => b.addEventListener('click', () => { if (b.offsetWidth) b.style.minWidth = `${b.offsetWidth}px`; }));

    // The "?" next to each action: one line of help under the row, shown for the one that was pressed.
    const fcHelp = document.getElementById('fc-help');
    const qs = [...fc.querySelectorAll('.fc-q')];
    qs.forEach((q) => q.addEventListener('click', () => {
      const open = q.getAttribute('aria-expanded') !== 'true';
      qs.forEach((o) => o.setAttribute('aria-expanded', 'false'));
      q.setAttribute('aria-expanded', String(open));
      fcHelp.textContent = open ? q.dataset.help : '';
      fcHelp.hidden = !open;
    }));

    // A candle saved earlier comes back from its file or from the key itself. The key is checked with
    // GET /api/balance before this browser keeps it, and it is never written into the page.
    const backOpen = document.getElementById('fc-back-open'), backForm = document.getElementById('fc-back-form');
    const fcFile = document.getElementById('fc-file'), fcFileBtn = document.getElementById('fc-file-btn'), fcPaste = document.getElementById('fc-paste');
    if (A && F && backOpen && backForm && fcFile && fcFileBtn && fcPaste) {
      const bringBack = async (text) => {
        if (busy) return;
        const found = (String(text).match(/sak_[0-9A-Za-z]{38}/g) || []).map((k) => F.keys.normalise(k)).find((k) => F.keys.isApiKey(k));
        if (!found) { fcStatus.textContent = 'No API key was found there. Nothing was sent. A key starts with sak_.'; return; }
        busy = true;
        fcStatus.textContent = 'Checking your key…';
        try {
          const bal = await A.request('GET', '/api/balance', { headers: { Authorization: `Bearer ${found}` } });
          A.key.set(found);
          fcStatus.textContent = '';
          backForm.hidden = true;
          lit(bal);
          F.announce('Your candle is back in this browser.');
        } catch (err) {
          fcStatus.textContent = err && err.code === 'wrong_key' ? 'That key didn’t open anything here. Nothing was charged. Check that it came from this site.'
            : (err && err.message) || 'We couldn’t check that key just now. Nothing was charged. Try again in a moment.';
        } finally { busy = false; }
      };
      backOpen.addEventListener('click', () => {
        const open = backForm.hidden;
        backForm.hidden = !open;
        backOpen.setAttribute('aria-expanded', String(open));
        if (open) fcFileBtn.focus();
      });
      fcFileBtn.addEventListener('click', () => fcFile.click());
      fcFile.addEventListener('change', async () => {
        const file = fcFile.files && fcFile.files[0];
        fcFile.value = '';
        if (!file) return;
        if (file.size > 20_000) { fcStatus.textContent = 'That file is too large to be a key file. Nothing was sent.'; return; }
        let text = '';
        try { text = await file.text(); } catch { fcStatus.textContent = 'That file couldn’t be read. Nothing was sent.'; return; }
        bringBack(text);
      });
      backForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = fcPaste.value;
        fcPaste.value = '';
        bringBack(v);
      });
    }

    if (A && fcSave) fcSave.addEventListener('click', () => {
      litStatus.textContent = A.saveKeyFile(edition)
        ? 'Your browser is saving summoning-candle.apikey. Keep it somewhere safe.'
        : 'This browser holds no key any more. Reload the page.';
    });
    const show = (n, total) => {
      const b = document.createElement('b');
      b.textContent = NF.format(n);
      fcLeft.replaceChildren(b, ` of ${NF.format(total)} free candles left.`);
      fcLeft.hidden = false;
      return b;
    };
    fetch('/api/pool', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || !Number.isSafeInteger(d.free_keys_left) || d.free_keys_left < 0) return;
        const left = d.free_keys_left, total = Number.isSafeInteger(d.total) && d.total >= left ? d.total : Math.max(left, 500);
        if (left === 0) {
          soldOut = true;
          if (!fc.classList.contains('is-lit')) {
            fcTitle.replaceChildren(`All ${NF.format(total)} free candles are taken.`);
            fcSub.textContent = 'Nothing was charged. You can still look around and see what each soul knows.';
            fcGo.firstElementChild.textContent = 'Browse the souls';
          }
          return;
        }
        // The page always holds the true count. When the offer scrolls into view it burns down once from the
        // full box to that count. Every other value is written inside a frame, so a tab that draws no frames
        // (in the background, or with the animation cut short) keeps showing the true count.
        const b = show(left, total);
        if (!F || F.still() || left === total || !('IntersectionObserver' in window)) return;
        const io = new IntersectionObserver(([en]) => {
          if (!en.isIntersecting) return;
          io.disconnect();
          let t0 = 0;
          const ms = 1100;
          const tick = (now) => {
            if (!t0) t0 = now;
            const k = document.hidden ? 1 : Math.min(1, (now - t0) / ms), eased = 1 - Math.pow(1 - k, 3);
            b.textContent = NF.format(Math.round(total - (total - left) * eased));
            if (k < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }, { threshold: 0.6 });
        io.observe(fc);
      })
      .catch(() => { /* the offer stands without the count */ });
  }
})();
