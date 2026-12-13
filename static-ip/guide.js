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

  /* Highlight the current step in the side card */
  const links = [...document.querySelectorAll('.mycard nav a')];
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-35% 0px -60% 0px' });
    document.querySelectorAll('.st').forEach(s => io.observe(s));
  }
})();
