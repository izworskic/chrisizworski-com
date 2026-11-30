'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/michigan-winter-activities/index.html'), 'utf8');
const stops = html.match(/<article class="wf-story"[\s\S]*?<\/article>/g) || [];
const stop = id => stops.find(s => s.includes('id="' + id + '"'));
const row = s => s.match(/<div class="wf-links">([\s\S]*?)<\/div>/)[1];
const local = href => path.join(root, 'public', href.split(/[?#]/)[0].replace(/\/$/, '/index.html'));
const rewrites = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).rewrites.map(r => r.source);
const skiSlugs = new Set(require(path.join(root, 'lib/michigan-ski/resorts')).RESORTS.map(r => r.slug));
// A target is real if the repo ships the file or vercel.json rewrites that path to the tool that serves it.
const served = href => {
  const route = href.split(/[?#]/)[0];
  const ski = route.match(/^\/michigan-ski-hills\/([a-z0-9-]+)\/$/); // built by scripts/generate-michigan-ski-pages.mjs
  if (ski) return skiSlugs.has(ski[1]);
  return fs.existsSync(local(href)) || rewrites.some(src => src === route || src === route.replace(/\/$/, '') ||
    (src.endsWith('/:path*') && route.startsWith(src.slice(0, -'/:path*'.length) + '/') && route !== src.slice(0, -'/:path*'.length) + '/'));
};

test('owned tools lead each link row and do not wear the external arrow', () => {
  assert.equal(stops.length, 18);
  for (const s of stops) {
    const anchors = [...row(s).matchAll(/<a([^>]*)>([^<]*)<\/a>/g)];
    const firstExternal = anchors.findIndex(a => /href="https?:/.test(a[1]));
    assert.match(anchors[0][1], /class="wf-tool"/, 'first link is the primary tool');
    anchors.forEach((a, i) => {
      if (/href="\//.test(a[1])) {
        assert.match(a[1], /class="wf-tool/, a[2]);
        assert.doesNotMatch(a[2], /↗/, a[2]);
        assert.ok(firstExternal === -1 || i < firstExternal, 'owned link before external sources: ' + a[2]);
      } else assert.match(a[2], /↗/, 'external links keep the arrow: ' + a[2]);
    });
  }
});

test('every owned handoff points at a page that exists', () => {
  for (const s of stops) for (const [, href] of row(s).matchAll(/href="(\/[^"]+)"/g))
    assert.ok(served(href), href + ' is shipped or rewritten');
});

test('cards carry their place into the next tool', () => {
  const expect = {
    'stop-1': '/michigan-snow-totals/?region=eastern-up',
    'stop-3': '/michigan-ski-hills/porcupine-mountains/',
    'stop-5': '/snowmobile/regions/keweenaw-copper-country.html',
    'stop-8': '/michigan-ice-caves/sand-point/',
    'stop-9': '/michigan-ice-caves/tahquamenon-falls/',
    'stop-11': '/michigan-ice/regions/houghton-lake.html',
    'stop-15': '/northern-lights-michigan/mackinaw-city/',
    'stop-17': '/michigan-snow-totals/?region=central-western-up',
  };
  for (const [id, href] of Object.entries(expect)) assert.ok(stop(id).includes('href="' + href + '"'), id + ' -> ' + href);
  const regions = new Set(fs.readFileSync(path.join(root, 'public/assets/snow-totals-core.js'), 'utf8').match(/id: '[a-z-]+'/g).map(m => m.slice(5, -1)));
  for (const [, r] of html.matchAll(/michigan-snow-totals\/\?region=([a-z-]+)/g)) assert.ok(regions.has(r), 'Snow Totals knows region ' + r);
});

test('the registry records the new handoffs', () => {
  const rels = JSON.parse(fs.readFileSync(path.join(root, 'benchmarks/tool-network-registry.json'), 'utf8')).relationships;
  for (const to of ['michigan-snow-totals', 'michigan-ski-hills', 'michigan-ice', 'michigan-ice-caves', 'frozen-michigan'])
    assert.ok(rels.some(r => r.from === 'michigan-winter-activities' && r.to === to), to);
});
