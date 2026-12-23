'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { slugs, clock, choices, edition, select } = require('../public/assets/home-edition');
const { headline, covers, artwork, prompts } = require('../public/assets/home-front');
const { forHome } = require('../lib/growth/home-edition');
const handler = require('../api/home-edition');

const now = Date.parse('2026-12-15T23:00:00Z');
const iso = (offset = 0) => new Date(now + offset * 60000).toISOString();
const page = id => 'https://chrisizworski.com/' + slugs[id] + '/';
const pick = (key, data) => headline(key, data, now, clock(now));
const snow = { ok: true, generatedAt: iso(), windows: { '24h': { reportCount: 3,
  largest: { measured: true, place: 'Example town', inches: 8, reportedAt: iso(-120) } } } };
const aurora = { fetched_at: iso(), source_freshness: { ovation_fresh: true },
  ovation: { observation_time: iso(-4), regions: [{ level: 'active', label: 'Example region' }] } };
const bridge = { official: { available: true, title: 'Notice', level: 'partial',
  verification: { state: 'verified', checked_at: iso(-4), fresh_until: iso(5) } } };

test('the quiet lead follows Michigan day, hour and season, including DST, leap day and New Year', () => {
  assert.equal(clock(Date.parse('2027-01-01T04:59:59Z')).slot, '2026-12-31-evening');
  assert.equal(clock(Date.parse('2027-01-01T05:00:00Z')).slot, '2027-01-01-late');
  const lead = date => edition(Date.parse(date)).picks[0];
  assert.equal(lead('2026-12-15T14:00Z'), 'snow');
  assert.equal(lead('2026-12-15T23:00Z'), 'tomatoes');
  assert.equal(lead('2026-12-17T14:00Z'), 'ski');
  assert.equal(lead('2026-12-18T14:00Z'), 'winter');
  assert.equal(edition(Date.parse('2026-12-17T14:00Z'), { snow: 40 }).picks[0], 'ski');
  assert.equal(edition(Date.parse('2026-12-18T14:00Z'), { ships: 40 }).picks[0], 'winter');
  assert.equal(lead('2027-03-06T14:00Z'), 'seeds');
  assert.equal(lead('2027-03-23T13:00Z'), 'soo');
  assert.equal(lead('2027-07-06T13:00Z'), 'beach');
  assert.equal(lead('2027-09-30T20:00Z'), 'fall');
  for (let t = Date.UTC(2026, 0); t < Date.UTC(2029, 0); t += 4 * 3600000) {
    const picks = edition(t).picks;
    assert.equal(new Set(picks).size, 4);
    assert.equal(new Set(choices(clock(t)).filter(c => picks.includes(c.id)).map(c => c.group)).size, 4);
  }
});

test('all cover paths are local tools with artwork, heading, explanation and action', () => {
  const home = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  for (const [id, slug] of Object.entries(slugs)) {
    assert.equal(covers[id].filter(Boolean).length, 5);
    assert.ok(fs.existsSync(path.join(__dirname, '../public', slug, 'index.html')), id);
    assert.ok(prompts[id], id);
    if (artwork[id]) {
      const [img, credit, license] = artwork[id];
      assert.ok(fs.existsSync(path.join(__dirname, '../public', img)), img);
      assert.ok(credit);
      if (license) assert.ok(home.includes('data-cover-credit="' + license + '"'));
    } else if (id !== 'ships') {
      assert.ok(home.includes('class="hf-story" href="/' + slug + '/"'));
    }
  }
});

test('verified restrictions, night signals, measured snow and ship activity beat popularity in order', () => {
  const remote = edition(now, { ships: 40 });
  const reports = [pick('snow', snow), pick('aurora', aurora), pick('mackinac', bridge)];
  const at = mins => select(now + mins * 60000, remote, reports);
  assert.equal(at(0).ids[0], 'bridge');
  assert.equal(pick('mackinac', { ...bridge, degraded: true }).priority, 30);
  assert.equal(at(2).ids[0], 'sky');
  assert.equal(at(116).ids[0], 'snow');
  assert.equal(at(360).report, undefined);
  assert.equal(select(now, remote, []).ids[0], 'ships');
  const ships = { ok: true, checkedAt: iso(), vessels: Array.from({ length: 4 }, (_, i) =>
    ({ mmsi: String(100000001 + i), speedKnots: 7, seen: iso(-14), motion: { state: 'moving', asOf: iso(-14) } })) };
  const morning = { ...clock(now), period: 'morning' };
  assert.equal(headline('soo', ships, now, morning).priority, 21);
  assert.equal(headline('soo', ships, now, morning).until, now + 60000);
  ships.vessels.fill(ships.vessels[0]);
  assert.ok(headline('soo', ships, now, morning).priority < 20);
  assert.equal(headline('soo', ships, now + 61000, morning), null);
  delete ships.vessels[0].seen;
  assert.equal(headline('soo', ships, now, morning), null);
});

test('no exceptional claim from unknown, unmeasured, stale or future input', () => {
  for (const delta of [{ measured: false }, { reportedAt: iso(-1440) }, { reportedAt: iso(2) },
    { inches: 5 }, { inches: null }, { place: '' }]) {
    const copy = structuredClone(snow);
    Object.assign(copy.windows['24h'].largest, delta);
    assert.equal(pick('snow', copy), null);
  }
  assert.equal(pick('snow', { ...snow, degraded: true }), null);
  assert.equal(pick('snow', { ...snow, windows: { '72h': snow.windows['24h'] } }), null);
  assert.equal(pick('aurora', { ...aurora, source_freshness: { ovation_fresh: false } }), null);
  assert.equal(pick('aurora', { ...aurora, ovation: { ...aurora.ovation, observation_time: null } }), null);
  assert.equal(pick('mackinac', { official: { ...bridge.official, level: 'unknown' } }), null);
  assert.equal(pick('mackinac', { official: { ...bridge.official, verification: {} } }), null);
  assert.equal(pick('water', { stations: [{ observation_source: 'snapshot', water_t: 20, lake: 'Huron', obs_time: iso() }] }), null);
});

// Entirely artificial input for exercising the private/public boundary.
function fixture() {
  const window = { start: '2026-11-15', end: '2026-12-12', prevStart: '2026-10-18', prevEnd: '2026-11-14', adSenseComplete: true };
  const reportWindow = { startDate: window.start, endDate: window.end };
  const ok = { state: 'ok' };
  return { generatedAt: iso(-60), window, status: { gsc: ok, ga4: ok, adsense: { state: 'ok', pageAttribution: 'available' } },
    sources: { gsc: { records: [] }, previous: { records: [] },
      ga4: { reportWindow, partialExport: false, records: [], commercialMetrics: {
        scope: 'shipping-owned-destination-ids-v1', reportWindow, status: { handoffs: ok } } },
      adsense: { reportWindow, siteComplete: true, sitewide: false, partialAttribution: false,
        total: 40, totalPageviews: 4000, currency: 'USD', records: [] } } };
}

test('fresh aligned search demand changes the order, never unlocks off-season stories or leaks source rows', () => {
  const x = fixture();
  const row = { page: page('ships'), clicks: 400, impressions: 18000, position: 4, query: 'private canary' };
  x.sources.gsc.records = [row, { ...row, page: page('fall') }, { ...row, page: 'https://unrelated.invalid/' }];
  x.sources.previous.records = [{ page: row.page, impressions: 5000 }];
  assert.deepEqual(forHome(x, now), edition(now, { ships: 40 }));
  for (const generatedAt of [iso(-1560), iso(1), null]) assert.deepEqual(forHome({ ...x, generatedAt }, now), edition(now));
  x.sources.gsc.records.push(row);
  assert.deepEqual(forHome(x, now), edition(now));
  assert.deepEqual(select(now, { slot: clock(now).slot, picks: ['fall','sky','bridge','ships'] }, []).ids, edition(now).picks);
  assert.deepEqual(select(now, { ...edition(now), slot: 'yesterday' }, []).ids, edition(now).picks);
});

test('engagement and commercial inputs are bounded, aligned and depend on attribution', () => {
  const x = fixture();
  const ad = x.sources.adsense;
  ad.records = [{ page: page('ski'), earnings: 20, adPageviews: 500 }];
  assert.equal(forHome(x, now).picks[0], 'ski');
  for (const delta of [{ sitewide: true }, { partialAttribution: true }, { siteComplete: false },
    { reportWindow: {} }, { currency: 'EUR' }]) {
    const copy = structuredClone(x);
    Object.assign(copy.sources.adsense, delta);
    assert.deepEqual(forHome(copy, now), edition(now));
  }
  ad.sitewide = true;
  const ga = x.sources.ga4;
  ga.records.push({ page: page('ships'), views: 800, sessions: 500, ownedToolHandoffs: 150 });
  assert.equal(forHome(x, now).picks[0], 'ships');
  ad.total = 0;
  assert.equal(forHome(x, now).picks[0], 'tomatoes');
  Object.assign(ga.records[0], { activeUsers: 400, returningUsers: 200 });
  assert.equal(forHome(x, now).picks[0], 'ships');
  ga.partialExport = true;
  assert.deepEqual(forHome(x, now), edition(now));
});

test('public endpoint only emits a slot and four allowed keys, even when storage fails', async () => {
  const response = { setHeader() {}, status(code) { this.code = code; return this; }, json(x) { return x; } };
  const read = req => handler({ url: '/api/home-edition', method: 'GET', ...req }, response);
  assert.deepEqual(await read({ method: 'POST' }), {});
  assert.deepEqual(await read({ url: '/api/home-edition?view=report' }), {});
  const saved = process.env.TOOL_STATE_URL;
  delete process.env.TOOL_STATE_URL;
  try {
    const result = await read({});
    assert.deepEqual(Object.keys(result).sort(), ['picks','slot']);
    assert.equal(result.picks.length, 4);
    assert.ok(result.picks.every(k => Object.hasOwn(slugs, k)));
    assert.equal(response.code, 200);
  } finally {
    if (saved !== undefined) process.env.TOOL_STATE_URL = saved;
  }
});
