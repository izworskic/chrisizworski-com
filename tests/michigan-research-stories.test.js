const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = file => readFileSync(join(__dirname, '../public', file));
const page = slug => read(slug + '/index.html').toString();
const base = 'assets/field-notes/chris-izworski-';
const rows = slug => read(base + slug + '.csv').toString().trim().split(/\r?\n/).slice(1).map(row => row.split(','));
const notes = [
  ['chris-izworski-trout-fishing', 'mio-rising', 'au-sable'],
  ['chris-izworski-save-our-shoreline', 'essexville', 'essexville'],
  ['chris-izworski-freighter-view-farms', 'monte-gusto', 'monte-gusto']
];

test('Media distinguishes original work from coverage and links to usable downloads', () => {
  const index = page('media');
  const start = index.indexOf('id="field-notes"');
  const end = index.indexOf('id="coverage"');
  assert.ok(start > 0 && start < end);
  for (const [slug, anchor, stem] of notes) {
    const path = '/' + slug + '/#' + anchor;
    const html = page(slug);
    assert.ok(index.slice(start, end).includes('href="' + path + '"'));
    assert.ok(html.includes('id="' + anchor + '"') && html.includes('href="/media/#field-notes"'));
    const graph = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap(match => JSON.parse(match[1])['@graph'] || []);
    const story = graph.find(node => node['@type'] === 'WebPage' && node.hasPart).hasPart;
    assert.equal(story.url, 'https://chrisizworski.com' + path);
    assert.equal(story.author['@id'], 'https://chrisizworski.com/#person');
    const png = read(base + stem + '.png');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1500, 1020]);
    for (const ext of ['png', 'csv']) assert.ok(html.includes('href="/' + base + stem + '.' + ext + '" download'));
  }
});

test('Au Sable subset includes consecutive days with rising flow at Mio', () => {
  const days = new Set();
  const counts = { rose: 0, unchanged: 0, fell: 0 };
  for (const [previous, date, mio0, mio1, north0, north1, direction] of rows('au-sable')) {
    assert.equal(Date.parse(date) - Date.parse(previous), 86400000);
    assert.ok(+mio1 > +mio0);
    assert.equal(direction, +north1 > +north0 ? 'rose' : +north1 < +north0 ? 'fell' : 'unchanged');
    counts[direction]++;
    days.add(date);
  }
  assert.equal(days.size, 443);
  assert.deepEqual(counts, { rose: 279, unchanged: 43, fell: 121 });
});

test('Essexville readings and the single garden record support the published comparisons', () => {
  const hours = new Map(rows('essexville').map(([time, march, may, station]) => {
    assert.equal(station, '9075035');
    return [time, [+march, +may]];
  }));
  assert.equal(hours.size, 17);
  const [m0, y0] = hours.get('05:00');
  const [m1, y1] = hours.get('18:00');
  const inches = meters => (meters / 0.0254).toFixed(1);
  assert.deepEqual([m0 - y0, m1 - m0, y1 - y0, y1 - m1].map(inches), ['1.1', '-15.9', '1.9', '16.7']);
  assert.ok(hours.get('06:00')[0] < hours.get('06:00')[1]);
  assert.deepEqual(rows('monte-gusto'), [['2026', 'Monte Gusto', '24', '16', '20', '4']]);
});
