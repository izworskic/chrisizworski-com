'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { slugs, edition, select, clock } = require('../public/assets/home-edition');
const { forHome } = require('../lib/growth/home-edition');
const { forTools } = require('../lib/growth/tools-edition');
const handler = require('../api/tools-edition');
const { tools } = require('../data/hub-search/corpus.json');
const now = Date.parse('2026-12-15T23:00Z');
const pages = new Map(tools.map(t => [t.id, new URL(t.href, 'https://chrisizworski.com/').href]));
const row = id => ({ page: pages.get(id), clicks: 400, impressions: 18000, position: 4, query: 'private canary' });

function fixture() {
  const start = '2026-11-15', end = '2026-12-12';
  const reportWindow = { startDate: start, endDate: end };
  return { generatedAt: new Date(now).toISOString(), window: { start, end, adSenseComplete: true },
    status: { gsc: { state: 'ok' }, ga4: { state: 'ok' }, adsense: { state: 'ok', pageAttribution: 'available' } },
    sources: {
      gsc: { records: [] },
      ga4: { reportWindow, partialExport: false, records: [] },
      adsense: { reportWindow, siteComplete: true, sitewide: false, partialAttribution: false,
        total: 40, totalPageviews: 4000, currency: 'USD', records: [] }
    } };
}

test('same home order with or without evidence, same exceptional report priority', () => {
  const snapshot = fixture();
  snapshot.sources.gsc.records.push(row('ship-tracker'));
  assert.equal(forTools(snapshot, now).picks[0], 'ships');
  for (const input of [snapshot, null, {}, { ...snapshot, generatedAt: 'bad' }]) {
    const home = forHome(input, now);
    const { more, ...menu } = forTools(input, now);
    assert.deepEqual(menu, home);
    const reports = [{ id: 'sky', until: now + 8000, priority: 27 }, { id: 'snow', until: now + 5000, priority: 28 }];
    for (const t of [now, now + 5000, now + 8000]) {
      assert.deepEqual(select(t, menu, reports), select(t, home, reports));
    }
  }
  for (let t = Date.UTC(2027, 0); t < Date.UTC(2028, 0); t += 6 * 3600000) {
    assert.deepEqual(forTools(null, t), { ...edition(t), more: [] });
  }
});

test('all catalog IDs have real destinations, and extra picks need a distinct eligible exact page', () => {
  const page = fs.readFileSync('public/tools/index.html', 'utf8');
  const ids = [...page.matchAll(/class="tool-card[^"]*"[^>]+data-tool-id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids.sort(), [...pages.keys()].sort());
  const x = fixture();
  const demand = row('snow-day-calculator');
  x.sources.gsc.records.push(demand, row('morel-report'), row('full-moon'),
    { ...demand, page: demand.page + '?ref=sample' }, { ...demand, page: 'https://unknown.invalid/' });
  assert.deepEqual(forTools(x, now), { ...forHome(x, now), more: ['snow-day-calculator'] });
  const fallback = { ...edition(now), more: [] };
  for (const delta of [-26 * 3600000, 1]) {
    assert.deepEqual(forTools({ ...x, generatedAt: new Date(now + delta).toISOString() }, now), fallback);
  }
  x.sources.gsc.records.push(demand);
  assert.deepEqual(forTools(x, now), fallback);
  x.sources.gsc.records = [demand, row('michigan-snow-day-map')];
  assert.equal(forTools(x, now).more.length, 1);
  x.sources.gsc.records = tools.map(t => row(t.id));
  const all = forTools(x, now);
  assert.equal(all.more.length, 6);
  assert.equal(new Set(all.more).size, 6);
  assert.ok(all.more.every(id => pages.has(id)));
  assert.doesNotMatch(JSON.stringify(all), /private|https:|query|impressions|earnings|sessions|score/);
});

test('qualified analytics and attributed yield can surface a calendar match outside home topics', () => {
  const x = fixture();
  const page = pages.get('winter-eagle-watching');
  x.sources.ga4.records.push({ page, sessions: 150, views: 180 });
  assert.deepEqual(forTools(x, now).more, ['winter-eagle-watching']);
  x.sources.ga4.partialExport = true;
  assert.deepEqual(forTools(x, now).more, []);
  x.sources.adsense.records.push({ page, adPageviews: 300, earnings: 12 });
  assert.deepEqual(forTools(x, now).more, ['winter-eagle-watching']);
  x.sources.adsense.partialAttribution = true;
  assert.deepEqual(forTools(x, now).more, []);
});

test('public edition accepts no selectors and returns only the Michigan slot and allowed IDs', async () => {
  const headers = {};
  const res = { setHeader(k, v) { headers[k] = v; }, status(code) { this.code = code; return this; }, json(x) { return x; } };
  const read = req => handler({ url: '/api/tools-edition', method: 'GET', ...req }, res);
  assert.deepEqual(await read({ method: 'POST' }), {});
  assert.equal(res.code, 400);
  assert.deepEqual(await read({ url: '/api/tools-edition?view=report' }), {});
  assert.equal(res.code, 400);
  const saved = process.env.TOOL_STATE_URL;
  delete process.env.TOOL_STATE_URL;
  try {
    const response = await read({});
    assert.equal(res.code, 200);
    assert.match(headers['X-Robots-Tag'], /noindex/);
    assert.match(headers['Cache-Control'], /s-maxage=600/);
    assert.deepEqual(Object.keys(response).sort(), ['more', 'picks', 'slot']);
    assert.equal(response.slot, clock(Date.now()).slot);
    assert.equal(response.picks.length, 4);
    assert.ok(response.picks.every(id => Object.hasOwn(slugs, id)));
    assert.deepEqual(response.more, []);
  } finally {
    if (saved !== undefined) process.env.TOOL_STATE_URL = saved;
  }
});
