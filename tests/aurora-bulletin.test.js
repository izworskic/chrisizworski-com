'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseKpForecast } = require('../lib/aurora');
const { hasGap, supplement, url } = require('../lib/aurora-bulletin');
const handler = require('../api/aurora');

const now = Date.parse('2026-12-16T00:02:00Z');
const text = [
  ':Product: 3-Day Forecast',
  ':Issued: 2026 Dec 15 1230 UTC',
  'NOAA Kp index breakdown Dec 15-Dec 17 2026',
  '    Dec 15    Dec 16    Dec 17',
  '00-03UT  2.00  2.67  4.00',
  '03-06UT  3.33  2.33  3.00',
  '06-09UT  3.33  2.00  2.00',
  '09-12UT  3.67  2.00  2.00',
  '12-15UT  2.33  1.00  1.67',
  '15-18UT  2.33  1.67  2.00',
  '18-21UT  2.00  2.33  2.67',
  '21-00UT  2.33  2.67  3.00',
].join('\r\n');
const tomorrow = {time_tag:'2026-12-17T00:00:00', kp:3, observed:'predicted'};
const primary = parseKpForecast([tomorrow], now);
test('midnight hole gets only missing forecasts and preserves conflicting primary values', () => {
  const result = supplement(primary, text, now);
  assert.equal(hasGap(primary, now), true);
  assert.equal(hasGap(result, now), false);
  assert.equal(result.bulletin.periods_added, 8);
  assert.equal(result.bulletin.issued_at, '2026-12-15T12:30:00.000Z');
  assert.equal(result.periods[0].time_tag, '2026-12-16T00:00:00.000Z');
  assert.equal(result.periods[0].kp, 2.67);
  assert.equal(result.periods[0].source, 'swpc_bulletin');
  assert.deepEqual(result.periods.at(-1), primary.periods[0]);
  assert.equal(result.peak_24h, 3);
  assert.equal(supplement(result, text, now), result);
});
test('no guess from a future, stale, ambiguous, malformed or incomplete table', () => {
  for (const bad of [null, '', text.replace('1230 UTC','0100 UTC'), text.replace('Dec 15 1230','Dec 16 1230'),
    text.replace('    Dec 16','    Dec 17'), text.replace('06-09UT','00-03UT'),
    text.replace('2.67','10.0'),text.replace('2.67','-'),text.split('21-00UT')[0]]) {
    assert.equal(supplement(primary, bad, now), primary);
  }
});
test('UTC columns cross a year boundary and a genuine zero remains zero', () => {
  const later = Date.parse('2027-01-01T00:01:00Z');
  const rollover = text.replaceAll('Dec 15','Dec 31').replaceAll('Dec 16','Jan 01')
    .replaceAll('Dec 17','Jan 02').replace('2.67','0.00').replace('2.33  3.00','5.00 (G1)  3.00');
  const result = supplement(parseKpForecast([], later), rollover, later);
  assert.equal(result.periods[0].time_tag,'2027-01-01T00:00:00.000Z');
  assert.equal(result.periods[0].kp, 0);
  assert.equal(result.periods[1].kp, 5);
  assert.equal(result.peak_24h, 5);
});
test('API keeps observations separate and skips the bulletin if coverage returns', async t => {
  t.mock.method(Date,'now',()=>now);
  let rows = [tomorrow], calls = 0;
  t.mock.method(global,'fetch',async u => {
    if (u === url) { calls++; return new Response(text); }
    if (u === handler.URLS.kpForecast) return Response.json(rows);
    throw Error('other feeds offline');
  });
  const run = () => handler({method:'GET'},{setHeader(){},status(){return this;},json(d){return d;}});
  const data = await run();
  assert.equal(calls,1);
  assert.equal(data.forecast.bulletin.periods_added,8);
  assert.equal(data.forecast.current,null);
  assert.equal(data.sources.kp_observed.available,false);
  assert.equal(data.sources.kp_forecast.available,true);
  rows = data.forecast.periods;
  const healthy = await run();
  assert.equal(calls,1);
  assert.equal(healthy.forecast.bulletin,undefined);
});
