// Pre-deploy checks for every page: scripts parse, search metadata, internal links, and the settings helper's maths.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, normalize } from 'node:path';

let failed = 0;
const fail = (m) => { console.error('✗ ' + m); failed++; };
const ok = (m) => console.log('✓ ' + m);
const BASE = '/hostel-lan-help/';
const PAGES = ['index.html', 'static-ip/index.html'];

for (const page of PAGES) {
  const html = readFileSync(page, 'utf8');
  console.log(`\n${page}`);
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m, i) => {
    try { new Function(m[1]); ok(`inline script ${i + 1} parses`); } catch (e) { fail(`${page} inline script ${i + 1}: ${e.message}`); }
  });
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!ld) fail(`${page}: structured data missing`);
  else { try { JSON.parse(ld[1]); ok('structured data is valid JSON'); } catch (e) { fail(`${page} structured data: ${e.message}`); } }
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  title.length >= 20 && title.length <= 60 ? ok(`title (${title.length} chars)`) : fail(`${page}: title is ${title.length} chars, want 20-60`);
  const desc = (html.match(/<meta name="description" content="([^"]*)">/) || [])[1] || '';
  desc.length >= 70 && desc.length <= 160 ? ok(`description (${desc.length} chars)`) : fail(`${page}: description is ${desc.length} chars, want 70-160`);
  const canon = (html.match(/<link rel="canonical" href="([^"]+)">/) || [])[1] || '';
  const expect = 'https://theskylighter.github.io' + BASE + page.replace(/index\.html$/, '');
  canon === expect ? ok('canonical URL') : fail(`${page}: canonical is ${canon}, want ${expect}`);
  for (const m of html.matchAll(/content="https:\/\/theskylighter\.github\.io\/hostel-lan-help\/([^"]+\.png)"/g))
    existsSync(m[1]) ? ok(`image ${m[1]}`) : fail(`${page}: missing image ${m[1]}`);
  (html.match(/<h1[\s>]/g) || []).length === 1 ? ok('exactly one <h1>') : fail(`${page}: needs exactly one <h1>`);
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  let links = 0;
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const u = m[1];
    if (/^(https?:|mailto:|data:)/.test(u)) continue;
    links++;
    if (u.startsWith('#')) {
      if (/^#step-\d+$/.test(u)) continue; // handled by the walkthrough script
      if (!ids.has(u.slice(1))) fail(`${page}: link ${u} has no matching id`);
      continue;
    }
    let target = normalize(join(dirname(page), u.split('#')[0]));
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
    if (!existsSync(target)) fail(`${page}: link ${u} points at missing ${target}`);
  }
  ok(`${links} internal links checked`);
}

console.log('\nother files');
for (const f of ['assets/favicon.svg', '404.html', 'sitemap.xml']) existsSync(f) ? ok(f) : fail(`${f} missing`);
for (const f of ['static-ip/netcalc.js', 'static-ip/guide.js']) {
  try { new Function(readFileSync(f, 'utf8')); ok(`${f} parses`); } catch (e) { fail(`${f}: ${e.message}`); }
}

console.log('\nsettings helper');
const N = createRequire(import.meta.url)('../static-ip/netcalc.js');
const cases = [
  ['/24 example', { gateway: '10.20.30.1', mask: '255.255.255.0', ip: '10.20.30.200', dns: '' }, { ok: true, first: '10.20.30.1', last: '10.20.30.254', suggestion: '10.20.30.200', dns: '10.20.30.1', prefix: 24 }],
  ['/23 written as 23', { gateway: '10.20.0.1', mask: '23', ip: '10.20.1.40', dns: '1.1.1.1' }, { ok: true, last: '10.20.1.254', mask: '255.255.254.0', dns: '1.1.1.1' }],
  ['/22 written as /22', { gateway: '10.10.0.1', mask: '/22', ip: '10.10.2.40', dns: '' }, { ok: true, broadcast: '10.10.3.255', suggestion: '10.10.3.200' }],
  ['broadcast address rejected', { gateway: '10.10.0.1', mask: '/22', ip: '10.10.3.255', dns: '' }, { ok: false, errs: 'ip' }],
  ['network address rejected', { gateway: '10.20.30.1', mask: '24', ip: '10.20.30.0', dns: '' }, { ok: false, errs: 'ip' }],
  ['outside subnet rejected', { gateway: '10.20.30.1', mask: '24', ip: '10.20.31.9', dns: '' }, { ok: false, errs: 'ip' }],
  ['gateway as own address rejected', { gateway: '10.20.30.1', mask: '24', ip: '10.20.30.1', dns: '' }, { ok: false, errs: 'ip' }],
  ['non-contiguous mask rejected', { gateway: '10.20.30.1', mask: '255.0.255.0', ip: '10.20.30.9', dns: '' }, { ok: false, errs: 'mask' }],
  ['home-router gateway warned', { gateway: '192.168.0.1', mask: '24', ip: '192.168.0.200', dns: '' }, { ok: true, warns: 'gateway' }],
  ['bad octet rejected', { gateway: '10.20.300.1', mask: '24', ip: '1.2.3.4', dns: '' }, { ok: false, errs: 'gateway' }],
];
for (const [name, input, want] of cases) {
  const r = N.check(input);
  const errs = r.errors.map((e) => e.field).join(','), warns = r.warnings.map((e) => e.field).join(',');
  const got = (k) => (k === 'errs' ? errs : k === 'warns' ? warns : r[k]);
  const bad = Object.entries(want).filter(([k, v]) => got(k) !== v);
  bad.length ? fail(`${name}: ${bad.map(([k, v]) => `${k}=${got(k)} want ${v}`).join('; ')}`) : ok(name);
}

if (failed) { console.error(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nall checks passed');
