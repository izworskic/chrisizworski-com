'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/michigan-winter-weekends/index.html'), 'utf8');
const stops = html.match(/<article class="wf-story"[\s\S]*?<\/article>/g) || [];
const stop = id => stops.find(s => s.includes('id="' + id + '"'));

test('Grayling stop: drive time, photo and facts agree with each other and the sources', () => {
  const s = stop('stop-11');
  assert.match(s, /~1\.5 hrs from Bay City · 3 hrs Detroit/);
  assert.match(s, /under two hours from Bay City/);
  assert.match(s, /Hartwick_Pines_State_Park\.jpg/, 'photo shows Hartwick Pines, not Houghton Lake shanties');
  assert.match(s, /warm-season reference/);
  assert.doesNotMatch(s, /1,350-foot|make snow/, 'Grayling sits near 1,140 ft; Hanson Hills Nordic trails have no snowmaking');
  assert.match(s, /150 to 160 feet tall/);
  assert.match(s, /3-, 5- or 7\.5-mile loops/);
  for (const href of ['/michigan-winter-trails/#stop-11', '/michigan-snow-totals/?region=northeast-lower', '/michigan-ice/regions/houghton-lake.html']) {
    assert.ok(s.includes('href="' + href + '"'), href);
    assert.ok(fs.existsSync(path.join(root, 'public', href.split(/[?#]/)[0].replace(/\/$/, '/index.html'))), href + ' exists');
  }
});

test('every drive-time badge names where it is measured from', () => {
  const pills = [...html.matchAll(/<span class="wkd-drive-pill">([^<]+)<\/span>/g)].map(m => m[1]);
  assert.equal(pills.length, 12);
  for (const p of pills) assert.match(p, /Detroit|GR|Bay City/, p);
});

test('owned tools lead each link row and do not wear the external arrow', () => {
  assert.equal(stops.length, 12);
  for (const s of stops) {
    const row = s.match(/<div class="wf-links">([\s\S]*?)<\/div>/)[1];
    const anchors = [...row.matchAll(/<a([^>]*)>([^<]*)<\/a>/g)];
    const firstExternal = anchors.findIndex(a => /href="https?:/.test(a[1]));
    anchors.forEach((a, i) => {
      if (/href="\//.test(a[1])) {
        assert.match(a[1], /class="wf-tool/, a[2]);
        assert.doesNotMatch(a[2], /↗/, a[2]);
        assert.ok(firstExternal === -1 || i < firstExternal, 'owned link before external sources: ' + a[2]);
      } else assert.match(a[2], /↗/, 'external links keep the arrow: ' + a[2]);
    });
  }
});
