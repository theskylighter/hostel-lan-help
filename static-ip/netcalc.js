/* IPv4 helper for the static IP guide. Runs in the browser (window.NetCalc) and in Node (require) for tests. */
(function (root) {
  'use strict';
  function parseIp(s) {
    const m = String(s).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return null;
    const o = m.slice(1).map(Number);
    if (o.some(n => n > 255)) return null;
    return ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3];
  }
  const ipStr = n => [24, 16, 8, 0].map(s => (n >>> s) & 255).join('.');
  const maskOf = p => (p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0);
  /* Accepts 255.255.255.0, /24 or 24. Returns the prefix length, or null. */
  function parseMask(s) {
    const t = String(s).trim().replace(/^\//, '');
    if (/^\d{1,2}$/.test(t)) { const p = +t; return p >= 0 && p <= 32 ? p : null; }
    const n = parseIp(t);
    if (n === null) return null;
    const inv = (~n) >>> 0;
    if ((inv & (inv + 1)) !== 0) return null; // ones must be contiguous
    let p = 0; for (let x = n; x & 0x80000000; x = (x << 1) >>> 0) p++;
    return p;
  }
  const PRIVATE = [[0x0a000000, 8], [0xac100000, 12], [0xc0a80000, 16]];
  const isPrivate = n => PRIVATE.some(([net, p]) => ((n & maskOf(p)) >>> 0) === net);
  const isLinkLocal = n => (n >>> 16) === 0xa9fe; // 169.254.x.x
  const looksLikeHomeRouter = n => n === parseIp('192.168.0.1') || n === parseIp('192.168.1.1');

  /* Checks the whole settings set. Returns {ok, errors[], warnings[], net, ...} with fields as strings. */
  function check({ gateway, mask, ip, dns }) {
    const errors = [], warnings = [];
    const gw = parseIp(gateway), p = parseMask(mask);
    if (gw === null) errors.push({ field: 'gateway', msg: 'The gateway should look like 10.20.30.1: four numbers from 0 to 255, with dots.' });
    if (p === null) errors.push({ field: 'mask', msg: 'The subnet mask should look like 255.255.255.0 (or /24).' });
    else if (p < 8 || p > 30) errors.push({ field: 'mask', msg: 'That mask leaves no room for a normal network. Hostels usually use 255.255.255.0 (/24) up to 255.255.252.0 (/22).' });
    if (errors.length) return { ok: false, errors, warnings };
    const m = maskOf(p), net = (gw & m) >>> 0, bc = (net | (~m >>> 0)) >>> 0;
    const first = net + 1, last = bc - 1, size = last - first + 1;
    if (gw === net || gw === bc) errors.push({ field: 'gateway', msg: `${ipStr(gw)} can't be a gateway: it's the ${gw === net ? 'network' : 'broadcast'} address of this subnet. Check the mask.` });
    if (looksLikeHomeRouter(gw)) warnings.push({ field: 'gateway', msg: `${ipStr(gw)} is the usual address of a home router, which is often the rogue one. Use the gateway your hostel gave you, not the one your laptop has right now.` });
    if (!isPrivate(gw)) warnings.push({ field: 'gateway', msg: 'Hostel networks almost always use private addresses (10.x, 172.16 to 172.31, 192.168.x). Double-check this one.' });
    const suggestion = ipStr(Math.max(first, Math.min(last - 1, bc - Math.min(55, Math.floor(size / 4)))));
    const out = { ok: false, errors, warnings, prefix: p, mask: ipStr(m), gateway: ipStr(gw), network: ipStr(net), broadcast: ipStr(bc), first: ipStr(first), last: ipStr(last), size, suggestion };
    const a = parseIp(ip);
    if (a === null) errors.push({ field: 'ip', msg: 'Your address should look like 10.20.30.200.' });
    else {
      if (((a & m) >>> 0) !== net) errors.push({ field: 'ip', msg: `${ipStr(a)} is outside this network. With this gateway and mask it must be between ${out.first} and ${out.last}.` });
      else if (a === net || a === bc) errors.push({ field: 'ip', msg: `${ipStr(a)} is the ${a === net ? 'network' : 'broadcast'} address. Pick one between ${out.first} and ${out.last}.` });
      else if (a === gw) errors.push({ field: 'ip', msg: "That's the gateway's own address. Pick a different one." });
      if (isLinkLocal(a)) errors.push({ field: 'ip', msg: '169.254.x.x is what a laptop gives itself when nobody answers. Use your hostel range instead.' });
      out.ip = ipStr(a);
    }
    const d = String(dns || '').trim() === '' ? gw : parseIp(dns);
    if (d === null) errors.push({ field: 'dns', msg: 'The DNS server should look like 10.20.30.1 or 1.1.1.1.' });
    else out.dns = ipStr(d);
    out.ok = errors.length === 0;
    return out;
  }
  const api = { parseIp, ipStr, parseMask, check };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NetCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);
