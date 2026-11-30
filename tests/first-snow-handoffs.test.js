'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const html = read('public/michigan-first-snow-adventures/index.html');
const stops = html.match(/<article class="wf-story"[\s\S]*?<\/article>/g) || [];
const stop = id => stops.find(s => s.includes('id="' + id + '"'));
const row = s => s.match(/<div class="wf-links">([\s\S]*?)<\/div>/)[1];

test('owned tools lead each First Snow link row without the external arrow', () => {
  assert.equal(stops.length, 12);
  for (const s of stops) {
    const anchors = [...row(s).matchAll(/<a([^>]*)>([^<]*)<\/a>/g)];
    const firstExternal = anchors.findIndex(a => /href="https?:/.test(a[1]));
    assert.match(anchors[0][1], /class="wf-tool"/);
    anchors.forEach((a, i) => {
      if (/href="\//.test(a[1])) {
        assert.match(a[1], /class="wf-tool/, a[2]);
        assert.doesNotMatch(a[2], /↗/, a[2]);
        assert.ok(firstExternal === -1 || i < firstExternal, 'owned link before external sources: ' + a[2]);
      } else assert.match(a[2], /↗/, 'external links keep the arrow: ' + a[2]);
    });
  }
});

test('First Snow cards carry their place into the next tool', () => {
  const expect = {
    'stop-1': '/michigan-snow-depth/?origin=Houghton',
    'stop-2': '/michigan-ski-hills/big-powderhorn/',
    'stop-4': '/michigan-ski-hills/marquette-mountain/',
    'stop-6': '/michigan-ice-caves/tahquamenon-falls/',
    'stop-9': '/michigan-ski-hills/boyne-mountain/',
    'stop-11': '/michigan-ski-hills/caberfae-peaks/',
  };
  for (const [id, href] of Object.entries(expect)) assert.ok(stop(id).includes('href="' + href + '"'), id + ' -> ' + href);
  const slugs = new Set(require(path.join(root, 'lib/michigan-ski/resorts')).RESORTS.map(r => r.slug));
  for (const [, slug] of html.matchAll(/href="\/michigan-ski-hills\/([a-z0-9-]+)\/"/g)) assert.ok(slugs.has(slug), 'ski page exists for ' + slug);
  const regions = new Set(read('public/assets/snow-totals-core.js').match(/id: '[a-z-]+'/g).map(m => m.slice(5, -1)));
  for (const [, r] of html.matchAll(/michigan-snow-totals\/\?region=([a-z-]+)/g)) assert.ok(regions.has(r), 'Snow Totals knows region ' + r);
  for (const [, o] of html.matchAll(/michigan-snow-depth\/\?origin=([^"&]+)/g)) assert.match(decodeURIComponent(o), /^[a-zA-Z0-9 .,'-]{2,60}$/, 'Snow Depth accepts origin ' + o);
});

test('no page or script links to a retired tool', () => {
  const retired = ['/keweenaw-hiking-conditions/', '/michigan-snowshoe-conditions/', '/michigan-waterfall-conditions/',
    '/michigan-stargazing-tonight/', '/great-lakes-freighter-viewing/', '/lake-superior-agate-conditions/'];
  const hits = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(html|js)$/.test(e.name)) {
        const body = fs.readFileSync(p, 'utf8');
        for (const r of retired) if (body.includes("href=\"" + r) || body.includes("href: '" + r) || body.includes("href:'" + r)) hits.push(path.relative(root, p) + ' -> ' + r);
      }
    }
  };
  walk(path.join(root, 'public'));
  assert.deepEqual(hits, []);
});
