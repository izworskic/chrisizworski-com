const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../public/big-island-snorkel/engine.js');

const YMD = '2026-12-20';
const spot = (id) => E.SPOTS.find((s) => s.id === id);
// Hourly rows across the HST day, from 6 am to 6 pm.
function rows(fn) { const out = []; for (let h = 6; h <= 18; h++) out.push({ ms: E.hourMs(YMD, h), ...fn(h) }); return out; }
const calmSwan = rows(() => ({ hs: 0.25, per: 10, dir: 300 }));
const calmWind = rows(() => ({ mph: 5, dir: 90 })); // offshore trade wind for a west-facing shore

test('the atlas: unique ids, West Hawaii coordinates, sea points offshore of each spot', () => {
  const ids = new Set(E.SPOTS.map((s) => s.id));
  assert.equal(ids.size, E.SPOTS.length);
  assert.ok(E.SPOTS.length >= 10);
  for (const s of E.SPOTS) {
    assert.ok(s.lat > 19.2 && s.lat < 20.3 && s.lon > -156.1 && s.lon < -155.7, s.id);
    assert.ok(s.sea[1] < s.lon, `${s.id} sea point should be west of the beach`);
    assert.ok(['open', 'partial', 'sheltered'].includes(s.shelter), s.id);
    assert.ok(['beginner', 'intermediate', 'experienced'].includes(s.skill), s.id);
    assert.ok(/^HIZ0\d\d$/.test(s.zone) && s.nwsFacing === 'West', s.id);
    if (s.source) assert.match(s.source[1], /^https:\/\/(dlnr\.hawaii\.gov|www\.nps\.gov)\//);
  }
});

test('Kealakekua keeps the landing rule and Two Step stays outside the park', () => {
  assert.match(spot('kealakekua').note, /Rental kayaks may not land/);
  assert.match(spot('twostep').note, /outside the national park/);
});

test('onshore wind component follows where the wind comes from', () => {
  assert.ok(Math.abs(E.onshoreMph(10, 270, 270) - 10) < 1e-9); // westerly onto a west-facing shore
  assert.ok(E.onshoreMph(10, 90, 270) < -9.9); // trade wind blows offshore on the Kona side
  assert.equal(E.parseNwsMph('5 to 10 mph'), 10);
  assert.equal(E.compassDeg('WSW'), 247.5);
});

test('a calm day with offshore wind is a plain Go with the full window', () => {
  const c = E.decideSpot(spot('kahaluu'), YMD, { swan: calmSwan, wind: calmWind });
  assert.equal(c.verdict, 'GO');
  assert.deepEqual(c.window, { start: 7, end: 17 });
  assert.ok(c.hours.every((h) => h.level === 0));
});

test('calm morning then onshore afternoon wind is Go early with a morning window', () => {
  const wind = rows((h) => ({ mph: h >= 11 ? 18 : 4, dir: h >= 11 ? 260 : 90 }));
  const c = E.decideSpot(spot('kahaluu'), YMD, { swan: calmSwan, wind });
  assert.equal(c.verdict, 'GO_EARLY');
  assert.deepEqual(c.window, { start: 7, end: 11 });
  assert.ok(c.reasons.some((r) => /Wind blowing onto this shore builds to about 18 mph by 11am/.test(r)));
});

test('a High Surf Advisory for the zone is Skip, whatever the model says', () => {
  const alerts = [{ event: 'High Surf Advisory', ugc: ['HIZ023'], onset: '2026-12-20T00:00:00Z', ends: '2026-12-21T12:00:00Z' }];
  const c = E.decideSpot(spot('kahaluu'), YMD, { swan: calmSwan, wind: calmWind, alerts });
  assert.equal(c.verdict, 'SKIP');
  assert.equal(c.window, null);
  // The advisory is for Kona; a Kohala spot is untouched.
  assert.equal(E.decideSpot(spot('spencer'), YMD, { swan: calmSwan, wind: calmWind, alerts }).verdict, 'GO');
});

test('waves are judged against the coast record, with caps and a long-period nudge', () => {
  const k = spot('kahaluu'), h = spot('hapuna');
  assert.equal(E.waveLevel({ hs: 0.55, per: 10 }, k).level, 0); // 1.8 ft: below a normal Kona day
  assert.equal(E.waveLevel({ hs: 0.68, per: 10 }, k).level, 0); // 2.2 ft, 62nd percentile
  assert.equal(E.waveLevel({ hs: 0.68, per: 16 }, k).level, 1); // same height, long period
  assert.equal(E.waveLevel({ hs: 0.8, per: 10 }, k).level, 1); // 2.6 ft is choppy on Kona...
  assert.equal(E.waveLevel({ hs: 0.8, per: 10 }, h).level, 2); // ...and rough on sheltered Kohala's record
  assert.equal(E.waveLevel({ hs: 0.3, per: 10 }, h).level, 0);
  assert.equal(E.waveLevel({ hs: 1.6, per: 10 }, k).level, 2); // 5 ft cap
  assert.equal(E.percentile('kona', 0.68), 62);
  // A normal mid-December Kona morning (about 1.7 ft, 15 s) is not a choppy day.
  assert.equal(E.waveLevel({ hs: 0.52, per: 15 }, k).level, 0);
});

test('moderate waves all day are Experienced only; big waves all day are Skip', () => {
  const mid = rows(() => ({ hs: 0.65, per: 11, dir: 300 }));
  assert.equal(E.decideSpot(spot('puako'), YMD, { swan: mid, wind: calmWind }).verdict, 'EXPERIENCED');
  const big = rows(() => ({ hs: 1.4, per: 15, dir: 320 }));
  const c = E.decideSpot(spot('puako'), YMD, { swan: big, wind: calmWind });
  assert.equal(c.verdict, 'SKIP');
  assert.match(c.reasons.join(' '), /4\.6 ft from the NW, bigger than nine days in ten on this coast; long-period swell/);
});

test('an experienced-only spot never shows a plain Go', () => {
  assert.equal(E.decideSpot(spot('mahukona'), YMD, { swan: calmSwan, wind: calmWind }).verdict, 'EXPERIENCED');
});

test('a big surf forecast weighs on open spots more than sheltered ones', () => {
  const srf = { lowFt: 6, highFt: 9 };
  assert.equal(E.decideSpot(spot('hapuna'), YMD, { swan: calmSwan, wind: calmWind, srf }).verdict, 'SKIP');
  const sheltered = E.decideSpot(spot('kahaluu'), YMD, { swan: calmSwan, wind: calmWind, srf });
  assert.equal(sheltered.verdict, 'EXPERIENCED');
  assert.match(sheltered.reasons.join(' '), /sheltered from much of it/);
  // A 2 to 4 ft forecast nudges only open spots; 3 to 5 ft nudges partly sheltered ones too.
  const four = { lowFt: 2, highFt: 4 }, five = { lowFt: 3, highFt: 5 };
  const v = (id, srf) => E.decideSpot(spot(id), YMD, { swan: calmSwan, wind: calmWind, srf }).verdict;
  assert.deepEqual([v('kahaluu', four), v('waialea', four), v('hapuna', four)], ['GO', 'GO', 'EXPERIENCED']);
  assert.deepEqual([v('kahaluu', five), v('waialea', five), v('hapuna', five)], ['GO', 'EXPERIENCED', 'EXPERIENCED']);
});

test('strong offshore wind gets a push-out warning, not a chop note', () => {
  const wind = rows(() => ({ mph: 24, dir: 90 }));
  const c = E.decideSpot(spot('kahaluu'), YMD, { swan: calmSwan, wind });
  assert.equal(c.verdict, 'EXPERIENCED');
  assert.match(c.reasons.join(' '), /blows off this shore and can push swimmers and kayaks out to sea/);
});

test('a county flood advisory adds a runoff note without changing the call; a rip current statement makes it choppy', () => {
  const alerts = [{ event: 'Flood Advisory', ugc: ['HIC001'], effective: '2026-12-20T00:00:00Z', expires: '2026-12-20T20:00:00Z' }];
  const c = E.decideSpot(spot('kamakahonu'), YMD, { swan: calmSwan, wind: calmWind, alerts });
  assert.equal(c.verdict, 'GO');
  assert.match(c.reasons.join(' '), /runoff after heavy rain/);
  const rip = [{ event: 'Rip Current Statement', ugc: ['HIZ023'], effective: '2026-12-20T00:00:00Z', expires: '2026-12-21T00:00:00Z' }];
  assert.equal(E.decideSpot(spot('kamakahonu'), YMD, { swan: calmSwan, wind: calmWind, alerts: rip }).verdict, 'EXPERIENCED');
});

test('with no wave model and no surf forecast there is no call', () => {
  const c = E.decideSpot(spot('kahaluu'), YMD, { wind: calmWind });
  assert.equal(c.verdict, 'NO_CALL');
  assert.equal(c.window, null);
});

test('a low tide over a shallow reef is noted; deep spots are not flagged', () => {
  const tides = [{ ms: E.hourMs(YMD, 10), ft: 0.1, type: 'L' }, { ms: E.hourMs(YMD, 16), ft: 2.2, type: 'H' }];
  const k = E.decideSpot(spot('kahaluu'), YMD, { swan: calmSwan, wind: calmWind, tides });
  assert.equal(k.tides.length, 1);
  assert.equal(k.tides[0].shallow, true);
  assert.equal(E.decideSpot(spot('twostep'), YMD, { swan: calmSwan, wind: calmWind, tides }).tides[0].shallow, false);
});

test('the box jelly window falls 8 to 10 days after a full moon', () => {
  // Full moon on 2026-12-24.
  assert.equal(E.boxJellyWindow('2027-01-02'), true);
  assert.equal(E.boxJellyWindow('2026-12-27'), false);
  assert.equal(E.boxJellyWindow('2027-01-10'), false);
});

test('ranking puts Go ahead of Skip and longer windows first', () => {
  const calls = [{ verdict: 'SKIP' }, { verdict: 'GO_EARLY', window: { start: 7, end: 10 } }, { verdict: 'GO', window: { start: 7, end: 17 } }, { verdict: 'GO_EARLY', window: { start: 7, end: 12 } }];
  assert.deepEqual(E.rank(calls).map((c) => c.verdict + (c.window ? c.window.end : '')), ['GO17', 'GO_EARLY12', 'GO_EARLY10', 'SKIP']);
});

test('refresh helpers: SRF table, SWAN csv and seaward search', async () => {
  const R = await import('../scripts/big-island-snorkel/refresh.mjs');
  const srf = ['HIZ023-026-131600-', 'Kona-Kohala-', '400 AM HST Sat Dec 13 2026', '', '_______________________________', '              Today          Sunday', '_______________________________', 'Shores        Surf', '              AM   PM   AM   PM', 'North Facing  5-7  5-7  4-6  4-6', 'West Facing   2-4  3-5  3-5  2-4', '.Surf', '$$'].join('\n');
  const blocks = R.parseSrf(srf);
  assert.deepEqual(blocks[0].zones, ['HIZ023', 'HIZ026']);
  const days = R.srfDays(blocks, 'HIZ023', 'West', Date.parse('2026-12-13T14:00:00Z'));
  assert.deepEqual(days, { '2026-12-13': { lowFt: 2, highFt: 5 }, '2026-12-14': { lowFt: 2, highFt: 5 } });
  assert.equal(R.srfDays(blocks, 'HIZ052', 'East', Date.parse('2026-12-13T14:00:00Z')), null);
  const csv = 'time,latitude[unit="degrees_north"],longitude[unit="degrees_east"],shgt[unit="m"],pper[unit="s"],pdir[unit="degree"]\n2026-12-13T12:00:00Z,19.5,-155.97,0.41,13.2,305\n2026-12-13T13:00:00Z,19.5,-155.97,,13.1,305';
  assert.deepEqual(R.parseSwanCsv(csv), [[Date.parse('2026-12-13T12:00:00Z'), 0.41, 13.2, 305]]);
  const pts = R.seawardPoints(spot('kahaluu'));
  assert.equal(pts.length, 4);
  for (let i = 1; i < pts.length; i++) assert.ok(pts[i][1] < pts[i - 1][1], 'each try is further offshore');
});

test('hours without a wave reading never count as calm on wind alone', () => {
  const oneRow = [{ ms: E.hourMs(YMD, 7), hs: 0.25, per: 10, dir: 300 }];
  const c = E.decideSpot(spot('kahaluu'), YMD, { swan: oneRow, wind: calmWind });
  assert.notEqual(c.verdict, 'GO');
  assert.ok(c.hours.filter((h) => h.level === null).length >= 8);
  // With a small surf forecast, the forecast stands in for the missing hours.
  assert.equal(E.decideSpot(spot('kahaluu'), YMD, { swan: oneRow, wind: calmWind, srf: { lowFt: 1, highFt: 2 } }).verdict, 'GO');
});

test('a tsunami warning or advisory is Skip, even with no wave data', () => {
  for (const event of ['Tsunami Warning', 'Tsunami Advisory']) {
    const alerts = [{ event, ugc: ['HIZ023'], onset: '2026-12-20T00:00:00Z', ends: '2026-12-21T00:00:00Z' }];
    assert.equal(E.decideSpot(spot('kahaluu'), YMD, { swan: calmSwan, wind: calmWind, alerts }).verdict, 'SKIP');
    assert.equal(E.decideSpot(spot('kahaluu'), YMD, { alerts }).verdict, 'SKIP');
  }
});

test('Mahukona stays Experienced only on a calm-morning day too', () => {
  const wind = rows((h) => ({ mph: h >= 11 ? 18 : 4, dir: h >= 11 ? 270 : 90 }));
  assert.equal(E.decideSpot(spot('mahukona'), YMD, { swan: calmSwan, wind }).verdict, 'EXPERIENCED');
});

test('the page lists every spot without JavaScript, with a map search', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/big-island-snorkel/index.html'), 'utf8');
  for (const s of E.SPOTS) {
    assert.ok(html.includes(`id="static-${s.id}"`), `${s.id} static card`);
    assert.ok(html.includes(encodeURIComponent(`${s.name.replace(/\s*\(.*\)/, '')}, Hawaii`)), `${s.id} map search`);
  }
});

test('where you stay: straight-line miles and the nearest calm spot', () => {
  const kona = E.BASES.find((b) => b.id === 'kona');
  assert.ok(E.miles(kona, spot('kamakahonu')) < 1, 'Kamakahonu is in Kailua-Kona');
  assert.ok(Math.abs(E.miles(kona, spot('mahukona')) - 40) < 5, 'Mahukona is about 40 miles north');
  const call = (id, verdict) => ({ id, verdict });
  const calls = [call('spencer', 'GO'), call('kahaluu', 'GO_EARLY'), call('kamakahonu', 'SKIP')];
  const n = E.nearestCalm(calls, kona);
  assert.equal(n.call.id, 'kahaluu', 'a rough spot next door is not the answer');
  assert.equal(E.nearestCalm([call('kamakahonu', 'SKIP')], kona), null);
  const ids = new Set(E.BASES.map((b) => b.id));
  assert.equal(ids.size, E.BASES.length);
  for (const b of E.BASES) assert.ok(b.lat > 19.3 && b.lat < 20.3 && b.lon > -156.1 && b.lon < -155.5, b.id);
});
