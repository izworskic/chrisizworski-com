import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parseNormalsYear, normalsUrl, explainNormalsMiss } from '../scripts/paddle-sites/lib.mjs';

const require = createRequire(import.meta.url);
const R = require('../public/assets/paddle-river-read.js');

const NOW = new Date('2026-06-15T16:00:00Z');
const normals = { gaugeId: '04137005', days: { '06-15': [300, 400, 500, 650, 900, 60], '06-16': [1, 2, 3, 4, 5, 4] } };

test('flow is placed against the normal range for the date, with the hub wording', () => {
  const range = R.rangeFor(normals, '06-15');
  assert.deepEqual(range, { p10: 300, p25: 400, p50: 500, p75: 650, p90: 900, years: 60 });
  assert.equal(R.flowBand(250, range).key, 'very-low');
  assert.equal(R.flowBand(350, range).key, 'low');
  assert.equal(R.flowBand(500, range).label, 'Within the typical range');
  assert.equal(R.flowBand(700, range).key, 'high');
  assert.equal(R.flowBand(1200, range).label, 'Unusually high for the date');
  assert.equal(R.flowBand(1000, range).percentOfMedian, 200);
});

test('a short or broken record gives no comparison rather than a guess', () => {
  assert.equal(R.rangeFor(normals, '06-16'), null, 'four years is too short');
  assert.equal(R.rangeFor({ days: { '06-15': [5, 4, 3, 2, 1, 30] } }, '06-15'), null, 'not monotonic');
  assert.equal(R.rangeFor({ days: { '06-15': [5, 5, 5, 5, 5, 30] } }, '06-15'), null, 'no spread');
  assert.equal(R.rangeFor(null, '06-15'), null);
  assert.equal(R.flowBand(500, null).key, 'unknown');
});

const live = (over = []) => ({ type: 'FeatureCollection', links: [], features: [
  { properties: { monitoring_location_id: 'USGS-04137005', parameter_code: '00060', time: '2026-06-15T15:30:00Z', value: '720', unit_of_measure: 'ft^3/s', qualifier: null } },
  { properties: { monitoring_location_id: 'USGS-04137005', parameter_code: '00060', time: '2026-06-15T15:15:00Z', value: '710', unit_of_measure: 'ft^3/s', qualifier: null } },
  { properties: { monitoring_location_id: 'USGS-04137005', parameter_code: '00010', time: '2026-06-15T15:30:00Z', value: '18.5', unit_of_measure: 'degC', qualifier: null } },
  ...over,
] });

test('the newest flow and temperature per gauge are read; stale and ice-affected flow are not compared', () => {
  const now = NOW.getTime();
  const g = R.parseLatest(live(), now)['04137005'];
  assert.equal(g.flowCfs, 720);
  assert.equal(g.flowState, 'fresh');
  assert.equal(g.tempF, 65.3);
  const ice = R.parseLatest(live([{ properties: { monitoring_location_id: 'USGS-04136000', parameter_code: '00060', time: '2026-06-15T15:30:00Z', value: null, unit_of_measure: 'ft^3/s', qualifier: 'ICE' } }]), now)['04136000'];
  assert.equal(ice.flowState, 'ice');
  const stale = R.parseLatest(live([{ properties: { monitoring_location_id: 'USGS-04136000', parameter_code: '00060', time: '2026-06-15T10:00:00Z', value: '200', unit_of_measure: 'ft^3/s' } }]), now)['04136000'];
  assert.equal(stale.flowState, 'stale');
  assert.equal(stale.flowCfs, null);
  assert.throws(() => R.parseLatest({ type: 'FeatureCollection', features: [], links: [{ rel: 'next' }] }, now), /Incomplete/);
});

test('a gauge read combines flow band, cold water and trout calls', () => {
  const g = R.parseLatest(live(), NOW.getTime())['04137005'];
  const read = R.readGauge({ live: g, normals, now: NOW });
  assert.equal(read.date, '06-15');
  assert.equal(read.band.key, 'high');
  assert.equal(read.coldWater.key, 'cool');
  assert.equal(read.trout.key, 'warm');
  assert.equal(read.range.shortRecord, false);
  assert.match(read.disclaimer, /not a boating-safety rating/);
  const iceRead = R.readGauge({ live: { gaugeId: 'x', flowState: 'ice', tempF: null }, normals, now: NOW });
  assert.equal(iceRead.band.key, 'ice');
  assert.equal(iceRead.flow.cfs, null);
  assert.equal(R.readGauge({ live: null, normals: null, now: NOW }).band.key, 'unknown');
});

test('cold water bands go by water temperature alone', () => {
  assert.equal(R.coldWater(40).key, 'very-cold');
  assert.equal(R.coldWater(55).key, 'cold');
  assert.equal(R.coldWater(65).key, 'cool');
  assert.equal(R.coldWater(72).key, 'mild');
  assert.equal(R.coldWater(80).key, 'warm');
  assert.equal(R.coldWater(null).key, 'unknown');
});

test('trout bands match the Manistee map: under 65, 65 to 67, 68 and up', () => {
  assert.equal(R.troutWater(64.9).key, 'good');
  assert.equal(R.troutWater(65).key, 'warm');
  assert.equal(R.troutWater(68).key, 'stress');
});

test('the browser asks USGS for at most 50 gauges and reads normals from the data branch', () => {
  const u = new URL(R.latestUrl(['04137005', '04136000', 'bad']));
  assert.equal(u.searchParams.get('monitoring_location_id'), 'USGS-04137005,USGS-04136000');
  assert.equal(u.searchParams.get('parameter_code'), '00060,00010');
  assert.throws(() => R.latestUrl(Array.from({ length: 51 }, (_, i) => String(10000000 + i))));
  assert.match(R.normalsFileUrl('04137005'), /paddle-sites-data\/paddle-sites\/normals\/04137005\.json$/);
  assert.equal(R.monthDay(new Date('2026-12-14T03:00:00Z')), '12-13', 'Michigan date, not UTC');
});

const normalsPayload = (rows, extra = {}) => ({ type: 'FeatureCollection', next: null, ...extra, features: [{ properties: { monitoring_location_id: 'USGS-04137005', data: [
  { parameter_code: '00060', unit_of_measure: 'ft^3/s', parent_statistic_id: '00003', parent_time_series_id: 'ts1', values: rows },
  { parameter_code: '00065', unit_of_measure: 'ft', parent_statistic_id: '00003', values: [{ time_of_year: '06-15', time_of_year_type: 'day_of_year', approval_status: 'approved', computation: 'percentile', percentiles: [10, 25, 50, 75, 90], values: [1, 2, 3, 4, 5], sample_count: 40 }] },
] } }] });
const row = (md, vals, n = 60, over = {}) => ({ time_of_year: md, time_of_year_type: 'day_of_year', approval_status: 'approved', computation: 'percentile', percentiles: [5, 10, 25, 50, 75, 90, 95], values: [250, ...vals, 1000], sample_count: n, ...over });

test('USGS normals become one row per calendar date from approved daily mean discharge', () => {
  const n = parseNormalsYear(normalsPayload([row('06-15', [300, 400, 500, 650, 900]), row('06-16', [310, 410, 510, 660, 910])]), '04137005');
  assert.deepEqual(n.days['06-15'], [300, 400, 500, 650, 900, 60]);
  assert.equal(n.daysCovered, 2);
  assert.deepEqual(n.series, ['ts1']);
  assert.equal(R.rangeFor(n, '06-15').p50, 500, 'the engine reads what the builder writes');
});

test('normals drop provisional rows and days where two series disagree, and refuse incomplete answers', () => {
  const n = parseNormalsYear(normalsPayload([
    row('06-15', [300, 400, 500, 650, 900]), row('06-15', [301, 400, 500, 650, 900]),
    row('06-16', [300, 400, 500, 650, 900], 60, { approval_status: 'provisional' }),
    row('06-17', [300, 400, 500, 650, 900]),
  ]), '04137005');
  assert.deepEqual(Object.keys(n.days), ['06-17']);
  assert.equal(parseNormalsYear(normalsPayload([row('06-15', [300, 400, 500, 650, 900])], { next: 'abc' }), '04137005'), null);
  assert.equal(parseNormalsYear(normalsPayload([]), '04137005'), null);
  assert.match(normalsUrl('04137005'), /normal_type=DOY&start_date=01-01&end_date=12-31/);
});

test('a gauge with no normals gets a stated reason for the run summary', () => {
  assert.equal(explainNormalsMiss(normalsPayload([], { next: 'tok' }), '04137005').reason, 'more-pages');
  assert.equal(explainNormalsMiss({ type: 'FeatureCollection', features: [] }, '04137005').reason, 'no-record-for-gauge');
  assert.equal(explainNormalsMiss(normalsPayload([row('06-15', [300, 400, 500, 650, 900], 60, { approval_status: 'provisional' })]), '04137005').reason, 'no-approved-rows');
  const short = explainNormalsMiss(normalsPayload([row('06-15', [500], 3, { percentiles: [50], values: [500] })]), '04137005');
  assert.equal(short.reason, 'percentiles-not-published');
  assert.equal(short.maxYears, 3);
  const nulls = explainNormalsMiss(normalsPayload([row('06-15', [null, null, 500, null, null], 3)]), '04137005');
  assert.equal(nulls.reason, 'short-record');
});

test('an ice flag on any equally recent flow record holds, whatever the answer order', () => {
  const now = NOW.getTime();
  const plain = { properties: { monitoring_location_id: 'USGS-04136000', parameter_code: '00060', time: '2026-06-15T15:30:00Z', value: '200', unit_of_measure: 'ft^3/s', qualifier: null } };
  const iced = { properties: { ...plain.properties, qualifier: 'ICE' } };
  for (const order of [[plain, iced], [iced, plain]]) {
    const g = R.parseLatest({ type: 'FeatureCollection', links: [], features: order }, now)['04136000'];
    assert.equal(g.flowState, 'ice');
    assert.equal(g.flowCfs, null);
  }
});
