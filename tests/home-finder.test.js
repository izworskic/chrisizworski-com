'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { catalog, find, local } = require('../public/assets/home-finder');
const { RULES, headline } = require('../public/assets/home-front');

test('broad searches find the regional tool and specific searches keep the place or activity', () => {
  const items = catalog([...local,
    { href: '/snow-day-calculator/', title: 'Snow Day Calculator' },
    { href: '/other/', title: 'Freighters at a port' },
    { href: '/other-bridge/', title: 'Bridge tolls' },
    { href: '/soo-locks/', title: 'Soo Locks', tags: 'lake superior' }
  ]);
  for (const [q, dest] of Object.entries({
    ' BAY city ': '/saginaw-river-ship-watch/', 'freighters': '/great-lakes-freighter-tracking/',
    ships: '/great-lakes-freighter-tracking/', 'Soo Locks': '/soo-locks/',
    'Sault Ste. Marie': '/soo-locks/', 'Soo lake superior': '/soo-locks/',
    bridge: '/mackinac-bridge-live/', Mackinaw: '/mackinac-bridge-live/',
    snow: '/michigan-snow-totals/', 'snow day': '/snow-day-calculator/',
    'Nub’s Nob': '/michigan-ski-hills/', 'skiing': '/michigan-ski-hills/',
    aurora: '/northern-lights-michigan/', tomatoes: '/heirloom-tomatoes-michigan/',
    'chris izworski': '/chris-izworski/', 'Chris publications': '/chris-izworski-works/',
    'Tawas ice': '/michigan-ice/?ice-region=tawas-bay#bay-report'
  })) assert.equal(find(items, q)[0]?.href, dest, q);
  assert.equal(find(items, 'soo').length, 1);
  assert.deepEqual(find(items, '???'), []);
  assert.deepEqual(find(items, 'missing town'), []);
});

function checkShortcuts(items) {
  for (const [query, route] of [
    ['Tools', '/tools/'], ['Guides', '/guides/'], ['Start Here', '/start-here/'],
    ['About Chris', '/chris-izworski/'], ['Photos', '/chris-izworski-photos/'], ['Timeline', '/timeline/'],
    ['Chris Izworski photos', '/chris-izworski-photos/'], ['canoe photos', '/outdoor-photo-journal/'],
    ['911 timeline', '/timeline/'], ['Chris biography', '/chris-izworski/']
  ]) assert.equal(find(items, query)[0]?.href, route, query);
}

test('the six header labels work before the catalog loads', () => checkShortcuts(catalog(local)));

test('fallback destinations exist and untrusted link schemes do not become results', () => {
  for (const { href } of local) {
    const page = href.split(/[?#]/)[0];
    const rewrite = require('../vercel.json').rewrites.find(rule => rule.source === page);
    const target = page === '/national-tools/' ? rewrite?.destination : page;
    assert.ok(fs.existsSync(path.join(__dirname, '../public', target, target.endsWith('/') ? 'index.html' : '')), href);
  }
  const unsafe = ['//example.com/link', 'javascript:hi', '/\\host', 'data:text/html,hi', '/slash space'];
  assert.deepEqual(catalog(unsafe.map(href => ({ href, title: 'link' }))), []);
  const home = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  assert.match(home, /href="\/tools\/#tool-search" data-finder-fallback/);
  assert.doesNotMatch(home.match(/<input type="search"[^>]+>/)[0], /\bname=/);
});

test('a snow report offset from a town is described as nearby on both the cover and conditions list', () => {
  const now = Date.parse('2026-12-17T12:00Z');
  const at = new Date(now - 60000).toISOString();
  const w = { reportCount: 2, largest: { measured: true, inches: 8, reportedAt: at, place: '4 S Stony Lake' } };
  const data = { generatedAt: at, ok: true, windows: { '24h': w, '72h': w } };
  assert.equal(headline('snow', data, now, {}).title, '8 inches of snow near Stony Lake');
  assert.equal(RULES.snow(data, now).value, '8 in. near Stony Lake');
  w.largest.place = 'Stony Lake';
  assert.equal(RULES.snow(data, now).value, '8 in. at Stony Lake');
});

test('the build publishes the whole registered tools directory for lookup', t => {
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'home-finder-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(cwd, 'public/assets'), { recursive: true });
  for (const file of ['public/tools/index.html', 'public/synced-national-tools/index.html', 'benchmarks/tool-network-registry.json']) {
    fs.mkdirSync(path.join(cwd, path.dirname(file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(cwd, file));
  }
  require('node:child_process').execFileSync(process.execPath, [path.join(root, 'scripts/reconcile-tools-directory.mjs')], { cwd });
  const tools = fs.readFileSync(path.join(cwd, 'public/tools/index.html'), 'utf8');
  const entries = JSON.parse(fs.readFileSync(path.join(cwd, 'public/assets/home-tools.json'), 'utf8'));
  assert.equal(entries.length, (tools.match(/class="tool-card"/g) || []).length);
  assert.equal(catalog(entries).length, entries.length);
  checkShortcuts(catalog([...local, ...entries]));
  assert.ok(entries.every(item => item.title && tools.includes('href="' + item.href + '"')));
  assert.ok(find(catalog(entries), 'mackinac').length);
});
