/* Static IP guide: OS switcher, settings helper, copy buttons, admin message, step tracking. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hlh.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('hlh.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  function copyText(text, btn, done) {
    const ok = () => { const t = btn.textContent; btn.textContent = done; setTimeout(() => { btn.textContent = t; }, 1600); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, () => fallback(text) && ok());
    else if (fallback(text)) ok();
  }
  function fallback(text) {
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select(); let r = false; try { r = document.execCommand('copy'); } catch (e) { r = false; } t.remove(); return r;
  }

  /* Which device the steps are for */
  function setOs(os) {
    root.dataset.os = os;
    document.querySelectorAll('#osSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.os === os)));
    store.set('os', os);
  }
  $('osSeg').addEventListener('click', e => { const b = e.target.closest('button[data-os]'); if (b) setOs(b.dataset.os); });
  const savedOs = store.get('os', 'win');
  setOs(['win', 'mac', 'linux', 'android', 'iphone'].includes(savedOs) ? savedOs : 'win');

  /* Copy buttons on every command */
  document.querySelectorAll('pre.cmd').forEach(pre => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'copy'; b.textContent = 'Copy';
    b.setAttribute('aria-label', 'Copy command');
    b.addEventListener('click', () => copyText(pre.querySelector('code').textContent, b, 'Copied'));
    pre.append(b);
  });

  /* Settings helper */
  const F = { gw: $('fGw'), mask: $('fMask'), dns: $('fDns'), ip: $('fIp') };
  const ERR = { gateway: ['gw', 'eGw'], mask: ['mask', 'eMask'], ip: ['ip', 'eIp'], dns: ['dns', 'eDns'] };
  let ipTouched = false, good = null, rogue = '';
  const saved = store.get('settings', null);
  if (saved) { for (const k in F) if (typeof saved[k] === 'string') F[k].value = saved[k]; ipTouched = !!saved.ipTouched; }
  document.querySelectorAll('[data-f]').forEach(el => { el.dataset.ph = el.textContent; });
  const blank = k => F[k].value.trim() === '';
  const run = () => NetCalc.check({ gateway: F.gw.value, mask: F.mask.value, ip: F.ip.value, dns: F.dns.value });

  function fill() {
    document.querySelectorAll('[data-f]').forEach(el => {
      const k = el.dataset.f;
      el.textContent = k === 'rogue' ? (rogue || '192.168.0.1') : (good && good[k]) || el.dataset.ph;
    });
  }
  function update(from) {
    let r = run();
    if ((!ipTouched || blank('ip')) && from !== 'ip' && r.suggestion && F.ip.value !== r.suggestion) { F.ip.value = r.suggestion; ipTouched = false; r = run(); }
    for (const k in ERR) {
      const [f, e] = ERR[k], err = r.errors.find(x => x.field === k), show = err && !blank(f);
      $(e).textContent = show ? err.msg : '';
      F[f].setAttribute('aria-invalid', show ? 'true' : 'false');
    }
    const range = $('range'); range.textContent = '';
    if (r.network) {
      const b = s => { const x = document.createElement('b'); x.textContent = s; return x; };
      range.append('Network ', b(r.network + '/' + r.prefix), ': usable addresses ', b(r.first), ' to ', b(r.last),
        ' (' + r.size.toLocaleString('en') + '). Suggested: ', b(r.suggestion), '.');
    }
    $('warns').replaceChildren(...r.warnings.map(w => { const li = document.createElement('li'); li.textContent = w.msg; return li; }));
    const empty = ['gw', 'mask', 'ip'].every(blank);
    if (r.ok) good = { ip: r.ip, mask: r.mask, prefix: String(r.prefix), gw: r.gateway, dns: r.dns };
    else if (empty) good = null;
    root.classList.toggle('no-settings', !good);
    $('mcState').textContent = empty ? 'Not filled in yet. Enter them in step 2.'
      : r.ok ? 'From step 2. The commands use these.'
      : good ? 'Step 2 has something to fix; commands show your last valid settings.' : 'Finish step 2 to fill in the commands.';
    fill();
    store.set('settings', { gw: F.gw.value, mask: F.mask.value, dns: F.dns.value, ip: F.ip.value, ipTouched });
  }
  for (const k in F) F[k].addEventListener('input', () => { if (k === 'ip') ipTouched = !blank('ip'); update(k); });
  $('helper').addEventListener('submit', e => e.preventDefault());
  $('useSug').addEventListener('click', () => { ipTouched = false; update('sug'); F.ip.focus(); });
  update('init');

  /* Message to the admin */
  const R = { rogue: $('rRogue'), mac: $('rMac'), room: $('rRoom'), time: $('rTime') };
  const rep = store.get('report', {});
  for (const k in R) if (typeof rep[k] === 'string') R[k].value = rep[k];
  if (!R.time.value) R.time.value = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  let msgTouched = false;
  function message() {
    const v = k => R[k].value.trim();
    rogue = v('rogue'); fill();
    if (!msgTouched) $('rMsg').value =
`Hi,

The hostel Ethernet in ${v('room') || '[hostel and room]'} is getting the wrong network settings from a rogue DHCP server, probably a router plugged in the wrong way. Laptops get their address and gateway from it instead of from the hostel network, so there's no internet.

Rogue DHCP server: ${v('rogue') || '[address from step 1]'}
Its MAC address: ${v('mac') || '[MAC address from step 1]'}
Seen: ${v('time') || '[date and time]'}

Could you trace that MAC address to its switch port, and turn on DHCP snooping so room ports can't hand out addresses? I've set a static IP for now and will switch back once it's fixed.

Thanks`;
    store.set('report', { rogue: R.rogue.value, mac: R.mac.value, room: R.room.value, time: R.time.value });
  }
  for (const k in R) R[k].addEventListener('input', message);
  $('rMsg').addEventListener('input', () => { msgTouched = true; });
  $('rCopy').addEventListener('click', () => copyText($('rMsg').value, $('rCopy'), 'Copied'));
  message();

  /* Checklist accordion. Without JS every step stays open. Collapsed steps use hidden="until-found",
     so find-in-page still finds their text and opens them. */
  const STEPS = [
    ['s1', "Check it's this problem", '2 min', "Read your IP, gateway and DHCP server, and note the rogue router's details."],
    ['s2', 'Get the settings', '2 min', "Get the gateway, mask and DNS from hostel IT or a friend, and enter them."],
    ['s3', 'Check the address is free', '1 min', "Make sure nobody else is using the address you'll take."],
    ['s4', 'Set the static IP', '3 min', 'Enter the settings on your device, or run one command.'],
    ['s5', 'Check it works', '1 min', "Ping the gateway, then a website, to confirm you're online."],
    ['s6', 'Get it fixed', '1 min', 'Send hostel IT a ready-made message so it gets fixed for everyone.'],
    ['s7', 'Switch back later', 'later', 'Go back to automatic once the rogue router is gone.']
  ];
  const done = new Set((store.get('done', [])).filter(id => STEPS.some(x => x[0] === id)));
  const sec = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('js-acc');
  $('topbar').replaceChildren(...STEPS.map(() => document.createElement('i')));
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => $('topbar').classList.toggle('off', e.isIntersecting && e.intersectionRatio > 0.3), { threshold: [0, 0.3, 0.6] }).observe($('why'));
  STEPS.forEach(([id, short, time, sum], i) => {
    const s = sec(id), body = s.querySelector('.st-body'), h2 = body.querySelector('h2');
    const content = document.createElement('div'); content.className = 'st-content'; content.id = id + 'c';
    content.setAttribute('role', 'region'); content.setAttribute('aria-labelledby', h2.id);
    while (h2.nextSibling) content.append(h2.nextSibling);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'st-head'; btn.setAttribute('aria-controls', content.id);
    const t = document.createElement('span'); t.className = 'st-title'; t.textContent = h2.textContent;
    const m = document.createElement('span'); m.className = 'st-meta'; m.textContent = time;
    btn.append(t, m); h2.replaceChildren(btn);
    const p = document.createElement('p'); p.className = 'st-sum'; p.textContent = sum;
    const next = document.createElement('div'); next.className = 'st-next';
    const nb = document.createElement('button'); nb.type = 'button'; nb.className = 'cta cta-sm';
    next.append(nb); content.append(next);
    body.append(p, content);
    btn.addEventListener('click', () => (s.classList.contains('open') ? close(id) : open(id, true)));
    s.querySelector('.num').addEventListener('click', () => btn.click());
    p.addEventListener('click', () => btn.click());
    nb.addEventListener('click', () => { done.add(id); save(); const n = nextOf(i); if (n) open(n[0], true); else { close(id); finish(); } });
    content.addEventListener('beforematch', () => open(id, false));
  });
  /* The next unfinished step after this one, wrapping round to any earlier one that was skipped */
  function nextOf(i) { const left = x => !done.has(x[0]) && x !== STEPS[i]; return STEPS.slice(i + 1).find(left) || STEPS.find(left); }
  function save() { store.set('done', [...done]); paint(); }
  function paint() {
    STEPS.forEach(([id]) => {
      sec(id).classList.toggle('done', done.has(id));
      const i = STEPS.findIndex(x => x[0] === id), n = nextOf(i);
      sec(id).querySelector('.st-next button').textContent = n ? 'Done, next: ' + n[1] : i === STEPS.length - 1 ? 'Got it' : 'Done';
      const li = document.querySelector('.mycard a[href="#' + id + '"]'); if (li) li.parentElement.classList.toggle('done', done.has(id));
    });
    const n = done.size;
    [...$('topbar').children].forEach((seg, k) => {
      const id = STEPS[k][0]; seg.className = done.has(id) ? 'done' : sec(id).classList.contains('open') ? 'on' : '';
      seg.title = (k + 1) + '. ' + STEPS[k][1] + (done.has(id) ? ' (done)' : '');
    });
    $('progT').textContent = n ? n + ' of ' + STEPS.length + ' done' : STEPS.length + ' steps, about 10 min';
    const f = document.querySelector('.finish'); if (f && n < STEPS.length) f.remove();
  }
  function close(id) {
    const s = sec(id); s.classList.remove('open');
    s.querySelector('.st-head').setAttribute('aria-expanded', 'false');
    sec(id + 'c').setAttribute('hidden', 'until-found');
  }
  function open(id, scroll) {
    STEPS.forEach(([o]) => { if (o !== id) close(o); });
    const s = sec(id); s.classList.add('open');
    s.querySelector('.st-head').setAttribute('aria-expanded', 'true');
    sec(id + 'c').removeAttribute('hidden');
    document.querySelectorAll('.mycard nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + id));
    paint();
    if (scroll) requestAnimationFrame(() => s.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }));
  }
  function finish() {
    if (document.querySelector('.finish')) return;
    const f = document.createElement('div'); f.className = 'finish'; f.setAttribute('role', 'status');
    const p1 = document.createElement('p'); p1.textContent = "All done. You're online, and hostel IT knows about the rogue router.";
    const r = document.createElement('button'); r.type = 'button'; r.textContent = 'Start the checklist again';
    r.addEventListener('click', () => { done.clear(); save(); open('s1', true); });
    f.append(p1, r); sec('s7').after(f);
  }
  /* Links to #s1 to #s7 (hero button, side card) open that step */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#s"]'); if (!a) return;
    const id = a.getAttribute('href').slice(1); if (!STEPS.some(x => x[0] === id)) return;
    e.preventDefault(); history.replaceState(null, '', '#' + id); open(id, true);
  });
  window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (STEPS.some(x => x[0] === id)) open(id, true); });
  const fromHash = location.hash.slice(1);
  const first = STEPS.find(x => x[0] === fromHash) || STEPS.find(x => !done.has(x[0]));
  STEPS.forEach(([id]) => close(id));
  if (first) open(first[0], first[0] === fromHash); else finish();
  paint();
})();
