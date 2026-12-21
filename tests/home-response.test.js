'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { collectHomeResponse, learn } = require('../lib/growth/home-response');
const { forHome } = require('../lib/growth/home-edition');
const { clock, choices, edition, select, slugs } = require('../public/assets/home-edition');
const { headline } = require('../public/assets/home-front');
const { fullMoons } = require('../public/assets/moon-core');

const window = { startDate: '2026-11-15', endDate: '2026-12-12' };
const w = { start: window.startDate, end: window.endDate };
const now = Date.parse('2026-12-15T23:00:00Z');

test('unranked and held links cannot create ordinary exposure or open events', () => {
  const fired = [], hooks = {};
  const feature = {
    dataset: { trackTool: slugs.bridge, story: 'bridge' },
    classList: { contains: key => key === 'hf-feature' },
    addEventListener(name, fn) { hooks[name] = fn; },
    closest() { return this; },
    getBoundingClientRect() { return { top: 0, left: 0, width: 300, height: 200, bottom: 200, right: 300 }; }
  };
  const cover = { ...feature, querySelectorAll: () => [feature], querySelector: () => feature };
  const document = { querySelector: () => cover, addEventListener() {} };
  class IntersectionObserver { observe() {} }
  const window = { homeEdition: { slugs }, IntersectionObserver,
    gtag: (_, name, params) => fired.push([name, params.content_id]) };
  const source = require('node:fs').readFileSync(require.resolve('../public/assets/home-response'), 'utf8');
  require('node:vm').runInNewContext(source, { window, document, IntersectionObserver,
    innerHeight: 800, innerWidth: 390, clearTimeout() {}, setTimeout(fn) { fn(); } });
  const open = () => hooks.click({ type: 'click', isTrusted: true, target: feature });
  open();
  assert.deepEqual(fired, []);
  feature.dataset.report = 'true';
  hooks.edition();
  feature.dataset.report = 'held';
  hooks.edition();
  open();
  assert.deepEqual(fired, [['home_story_view', 'report-cover.bridge']]);
  feature.dataset.report = 'false';
  hooks.edition();
  open();
  open();
  assert.deepEqual(fired.slice(1), [['home_story_view', 'cover.bridge'], ['home_story_open', 'cover.bridge']]);
});

// Synthetic events only. Test both complete pairs and broken/missing observations.
function data() {
  const rows = [];
  function pair(key, views, opens) {
    for (const [event, value] of [['view', views], ['open', opens]]) {
      rows.push({ dimensionValues: [{ value: 'home_story_' + event }, { value: key }],
        metricValues: [{ value: String(value) }] });
    }
  }
  pair('cover.holiday', 300, 90);
  pair('cover.tomatoes', 300, 5);
  pair('pick.holiday', 300, 5);
  pair('pick.tomatoes', 300, 90);
  pair('cover.sky', 4, 4);
  return { dimensionHeaders: [{ name: 'eventName' }, { name: 'contentId' }],
    metricHeaders: [{ name: 'eventCount' }], rowCount: rows.length, rows };
}

test('home learning uses a single bounded page report with ordinary choices only', async () => {
  const { collectGa4 } = await import('../lib/growth/auto-ingest.mjs');
  let calls = 0;
  const ga = await collectGa4({ window, env: { GROWTH_GA4_PROPERTY_ID: '111222333' },
    tokenProvider: async () => 'artificial', fetchImpl: async (_url, init) => {
      const payload = JSON.parse(init.body);
      if (payload.dimensions[0].name === 'hostName') return { ok: true, json: async () => ({ rows: [] }) };
      if (payload.dimensions[0].name !== 'eventName') return { ok: false, status: 400 };
      calls++;
      const filters = Object.fromEntries(payload.dimensionFilter.andGroup.expressions.map(({ filter }) =>
        [filter.fieldName, filter.inListFilter.values]));
      assert.deepEqual(filters.hostName, ['chrisizworski.com', 'www.chrisizworski.com']);
      assert.deepEqual(filters.pagePath, ['/']);
      assert.deepEqual(filters.eventName, ['home_story_view','home_story_open']);
      assert.equal(filters.contentId.length, Object.keys(slugs).length * 2);
      assert.ok(filters.contentId.every(key => /^(cover|pick)\.[a-z]+$/.test(key)));
      assert.deepEqual(payload.dateRanges, [window]);
      return { ok: true, json: async () => data() };
    } });
  assert.equal(calls, 1);
  assert.equal(ga.homeResponse.records['cover.holiday'].opens, 90);
  const scores = learn(ga.homeResponse, w);
  assert.ok(scores.cover.holiday > 0 && scores.pick.holiday < 0);
  assert.ok(scores.cover.tomatoes < 0 && scores.pick.tomatoes > 0);
  assert.equal(scores.cover.sky, undefined);
  assert.ok(Object.values(scores.cover).every(v => Math.abs(v) <= 4));
  assert.deepEqual(learn(ga.homeResponse, { ...w, end: '2026-12-14' }), { cover: {}, pick: {} });
  const snapshot = { generatedAt: new Date(now).toISOString(), window: w,
    sources: { ga4: ga }, status: { ga4: { state: 'ok' } } };
  assert.equal(edition(now).picks[0], 'tomatoes');
  const result = forHome(snapshot, now);
  assert.equal(result.picks[0], 'holiday');
  assert.deepEqual(Object.keys(result), ['slot', 'picks']);
  assert.equal(select(now, result, [{ id: 'bridge', priority: 30, until: now + 2000 }]).ids[0], 'bridge');
  ga.partialExport = true;
  assert.deepEqual(forHome(snapshot, now), edition(now));
});

test('no guessing from outages, suppression, duplicate metrics, limited reports or unmatched keys', async () => {
  const missing = await collectHomeResponse(window, () => { throw Error('private test message'); });
  assert.equal(missing, null);
  for (const edit of [
    r => { r.metadata = { subjectToThresholding: true }; },
    r => { r.metadata = { dataLossFromOtherRow: true }; },
    r => { r.metadata = { samplingMetadatas: [{}] }; },
    r => { r.rows[1] = r.rows[0]; },
    r => { r.rows[0].dimensionValues[1].value = 'report-cover.snow'; },
    r => { r.rows[0].metricValues[0].value = '-90'; },
    r => { r.rowCount++; },
    r => { r.dimensionHeaders.reverse(); }
  ]) {
    const response = data();
    edit(response);
    assert.equal(await collectHomeResponse(window, async () => response), null);
  }
  const report = await collectHomeResponse(window, async () => data());
  delete report.records['cover.holiday'].opens;
  report.records['pick.holiday'].opens = 301;
  assert.deepEqual(learn(report, w), { cover: {}, pick: {} });
});

test('Michigan moon dates match the site ephemeris, and do not invent cloud or visibility information', () => {
  const dates = fullMoons(Date.UTC(2026, 0, 1), 140, 'America/Detroit')
    .map(m => m.local.date).filter(d => d < '2037');
  const observed = [];
  for (let t = Date.UTC(2026, 0, 1, 18); t < Date.UTC(2037, 0); t += 86400000) {
    const at = clock(t);
    if (at.moon?.offset === 0) {
      observed.push(at.slot.slice(0, 10));
      assert.equal(select(t, null, []).ids[0], 'moon');
      assert.equal(select(t, null, [{ id: 'snow', priority: 24, until: t + 1 }]).ids[0], 'snow');
    }
  }
  assert.deepEqual(observed, dates);
  assert.equal(clock(Date.parse('2026-12-24T04:59Z')).moon.offset, 0);
  assert.equal(clock(Date.parse('2026-12-24T05:00Z')).moon, null);
  assert.equal(clock(Date.parse('2040-12-24T05:00Z')).moon, null);
});

test('a year of homepage choices reaches every topic, never duplicate or outside the season', () => {
  const shown = new Set();
  for (let t = Date.UTC(2027, 0); t < Date.UTC(2028, 0); t += 4 * 3600000) {
    const at = clock(t);
    const list = choices(at);
    const ids = select(t, null, []).ids;
    assert.equal(ids.length, 4);
    assert.equal(new Set(ids.map(id => list.find(c => c.id === id).group)).size, 4);
    ids.forEach(id => shown.add(id));
    assert.deepEqual(ids, select(t, edition(t), []).ids);
  }
  assert.deepEqual([...shown].sort(), Object.keys(slugs).sort());
});

test('summer headlines name the station, never its lake group, and require a plausible recent reading', () => {
  const t = Date.parse('2027-07-03T12:45:00Z');
  const reading = { lake: 'Erie', id: 'AGCM4', name: '9014070 - Algonac, MI', observation_source: 'latest', water_t: 20, obs_time: new Date(t).toISOString() };
  const lead = changes => headline('water', { stations: [null, { ...reading, ...changes }] }, t, clock(t));
  assert.equal(lead({}).title, '68°F at Algonac, MI');
  assert.equal(lead({ id: '45001', name: '45001' }).title, '68°F at station 45001');
  assert.equal(lead({ id: null, name: null }), null);
  assert.equal(lead({ id: '<bad>', name: '<bad>' }), null);
  assert.equal(lead({ name: 'Michigan City Harbor Entrance Light, Michigan City, IN' }), null);
  assert.doesNotMatch(lead({}).kicker, /buoy/i);
  assert.equal(lead({ lake: 'unlisted' }), null);
  assert.equal(lead({ water_t: 999 }), null);
  assert.equal(lead({ obs_time: new Date(t - 7 * 3600000).toISOString() }), null);
});

test('report headlines identify the measured event, location and observation time', () => {
  const date = new Date(now).toISOString();
  const largest = { reportedAt: '2026-12-15T02:30:00Z', place: 'Lake Example', inches: 7.5, measured: true };
  const payload = { generatedAt: date, ok: true, windows: { '24h': { reportCount: 8, largest } } };
  const lead = headline('snow', payload, now, clock(now));
  assert.equal(lead.title, '7.5 inches of snow at Lake Example');
  assert.match(lead.kicker, /Dec 14 · 9:30 PM ET/);
  assert.doesNotMatch(lead.title, /\b(now|just|falling)\b/);
  largest.place = '<a href="/bad">';
  assert.doesNotMatch(headline('snow', payload, now, clock(now)).title, /bad|href/);
  const region = { level: 'active', label: 'Keweenaw Peninsula' };
  const aurora = { fetched_at: date, ovation: { observation_time: date, regions: [region] }, source_freshness: { ovation_fresh: true } };
  assert.equal(headline('aurora', aurora, now, clock(now)).title, 'Aurora signal near Keweenaw Peninsula');
  region.level = 'possible';
  const outlook = headline('aurora', aurora, now, clock(now));
  assert.match(outlook.kicker, /24-hour outlook/);
  assert.ok(outlook.priority < 20);
});
