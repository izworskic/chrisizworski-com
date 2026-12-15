const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../public/assets/moon-core.js');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/full-moon/index.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/assets/full-moon.js'), 'utf8');
const minutesApart = (a, b) => Math.abs(a - b) / 60000;

test('full moon times match the U.S. Naval Observatory within two minutes', () => {
  // USNO moon phases API, year=2027, retrieved 2026-12-14 (UTC).
  const usno = [[1, 22, '12:17'], [2, 20, '23:23'], [3, 22, '10:44'], [4, 20, '22:27'], [5, 20, '10:59'], [6, 19, '00:44'],
    [7, 18, '15:45'], [8, 17, '07:29'], [9, 15, '23:03'], [10, 15, '13:47'], [11, 14, '03:26'], [12, 13, '16:09']];
  const ours = M.fullMoons(Date.UTC(2027, 0, 1), 12, 'UTC');
  usno.forEach(([m, d, hm], i) => {
    const [h, mi] = hm.split(':').map(Number);
    assert.ok(minutesApart(ours[i].ms, Date.UTC(2027, m - 1, d, h, mi)) <= 2, `full moon ${m}/${d}`);
  });
});

test('moonrise matches the U.S. Naval Observatory within two minutes', () => {
  // USNO rstt API retrieved 2026-12-14: Bay City 2026-12-23 rise 16:27 EST; Seattle 2027-06-18 rise 21:34 PDT.
  const bay = M.night(Date.UTC(2026, 11, 23, 18), 43.59, -83.89);
  assert.ok(minutesApart(bay.moonrise, Date.UTC(2026, 11, 23, 21, 27)) <= 2);
  assert.equal(bay.lit, 100);
  assert.equal(bay.riseDirection, 'northeast');
  const sea = M.night(Date.UTC(2027, 5, 18, 18), 47.6062, -122.3321);
  assert.ok(minutesApart(sea.moonrise, Date.UTC(2027, 5, 19, 4, 34)) <= 2);
});

test('full moon names, harvest placement, blue moons and supermoons follow the published lists', () => {
  const f = M.fullMoons(Date.UTC(2025, 7, 1), 22, 'America/New_York');
  const by = (y, m, d) => f.find((x) => x.local.y === y && x.local.m === m && x.local.d === d);
  assert.equal(by(2025, 9, 7).name, 'Corn Moon');
  assert.equal(by(2025, 10, 6).name, 'Harvest Moon'); // nearer the equinox than September 7 in 2025
  assert.equal(by(2025, 11, 5).name, "Hunter's Moon");
  assert.equal(by(2026, 9, 26).name, 'Harvest Moon');
  assert.equal(by(2026, 10, 26).name, "Hunter's Moon");
  assert.equal(by(2026, 11, 24).name, 'Beaver Moon');
  assert.ok(by(2026, 5, 31).blue);
  assert.ok(!by(2026, 5, 1).blue);
  const supers = f.filter((x) => x.supermoon && x.local.y >= 2026).map((x) => x.local.date);
  assert.deepEqual(supers, ['2026-01-03', '2026-11-24', '2026-12-23', '2027-01-22', '2027-02-20']);
});

test('lunar eclipses: the March 2026 total and the August 2026 partial', () => {
  const e = M.lunarEclipses(Date.UTC(2026, 0, 1), 3, 43.59, -83.89);
  assert.equal(e[0].kind, 'total');
  assert.equal(new Date(e[0].peak).toISOString().slice(0, 10), '2026-03-03');
  assert.equal(e[1].kind, 'partial');
  assert.equal(new Date(e[1].peak).toISOString().slice(0, 10), '2026-08-28');
  assert.equal(e[2].kind, 'penumbral');
});

test('NWS sky cover periods expand to hours and drive the verdict', () => {
  const s = M.expandSeries([{validTime: '2026-12-15T00:00:00+00:00/PT3H', value: 20}, {validTime: '2026-12-15T03:00:00+00:00/PT1H', value: 95}, {validTime: 'bad', value: 5}]);
  const t0 = Date.UTC(2026, 11, 15);
  assert.equal(s[t0], 20);
  assert.equal(s[t0 + 2 * M.HOUR], 20);
  assert.equal(s[t0 + 3 * M.HOUR], 95);
  assert.equal(Object.keys(s).length, 4);
  const night = {hours: [0, 1, 2, 3, 4].map((h) => ({ms: t0 + h * M.HOUR, alt: 20}))};
  const all = (v) => Object.fromEntries(night.hours.map((h) => [h.ms, v]));
  assert.equal(M.verdict(night, all(10)).state, 'clear');
  assert.equal(M.verdict(night, all(100)).state, 'blocked');
  assert.equal(M.verdict(night, null).state, 'no-forecast');
  const mixed = M.verdict(night, {[t0]: 95, [t0 + M.HOUR]: 40, [t0 + 2 * M.HOUR]: 45, [t0 + 3 * M.HOUR]: 95, [t0 + 4 * M.HOUR]: 99});
  assert.equal(mixed.state, 'glimpses');
  assert.equal(mixed.best.from, t0 + M.HOUR);
  assert.equal(mixed.best.to, t0 + 3 * M.HOUR);
  assert.equal(M.verdict({hours: [{ms: t0, alt: -10}]}, all(0)).state, 'not-up');
});

test('seven-night outlook picks the brightest clear night with a forecast', () => {
  const now = Date.UTC(2026, 11, 15, 1); // 8 p.m. EST, Bay City, moon 31 percent
  const cover = {};
  const start = Math.floor(now / M.HOUR) * M.HOUR;
  for (let h = -6; h < 200; h++) cover[start + h * M.HOUR] = 95;
  const sat = M.night(Date.UTC(2026, 11, 19, 23), 43.59, -83.89); // Dec 19 evening, about 80 percent lit
  sat.hours.forEach((h) => { cover[h.ms] = 10; });
  const o = M.outlook(now, 43.59, -83.89, cover, 7);
  assert.equal(o.nights.length, 7);
  assert.equal(new Date(o.best.night.sunset).toISOString().slice(0, 10), '2026-12-19');
  assert.equal(o.best.verdict.state, 'clear');
  assert.ok(o.nights.every((x, i) => i === 0 || x.night.sunset > o.nights[i - 1].night.sunset));
  assert.equal(M.outlook(now, 43.59, -83.89, {}, 7).best, null, 'no forecast, no best night');
  const r = M.remaining(M.night(now, 43.59, -83.89), now);
  assert.ok(r.hours.every((h) => h.ms + M.HOUR > now));
});

test('nearest station respects the distance limit', () => {
  const st = [['KMBS', 'MBS International Airport', 'MI', 43.533, -84.08, Array(12).fill(50), Array(12).fill(40), 1000]];
  assert.equal(M.nearestStation(st, 43.59, -83.89, 80).icao, 'KMBS');
  assert.equal(M.nearestStation(st, 46.54, -87.39, 80), null);
});

test('ISD parser reads cloud layers, the total-coverage fallback and clear ceilings', async () => {
  const {coverageFromLine, hourKey} = await import('../scripts/moon-clear-odds.mjs');
  const head = '0196726379148452005010109537+43533-084080FM-15+0204KMBS V0202505N00315009755MN0160935N5-00285-00615102825';
  assert.equal(coverageFromLine(head + 'ADDAA101000095GA1075+009755999GD13991+0097559GF107991999999999999999999MA1102745100295MW1001REM'), 3);
  assert.equal(coverageFromLine(head + 'ADDGF100991999999999999999999MA1101565099125REM GD14991+0097559'), 0); // GD after REM is ignored
  const clearCeiling = head.slice(0, 70) + '22000' + head.slice(75);
  assert.equal(coverageFromLine(clearCeiling + 'ADDMA1101565099125'), 0);
  assert.equal(coverageFromLine(head.replace('FM-15', 'FM-16') + 'ADDGD13991+0097559'), null); // specials are skipped
  assert.equal(hourKey(head), Date.UTC(2005, 0, 1, 9));
});

test('clear-sky odds file is present, well formed and shows the Great Lakes cloud season', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(root, 'public/data/moon-clear-odds.json'), 'utf8'));
  assert.deepEqual(doc.years, [2005, 2024]);
  assert.ok(doc.stations.length >= 400, `${doc.stations.length} stations`);
  for (const s of doc.stations) {
    assert.equal(s.length, 8);
    assert.match(s[0], /^[KP][A-Z0-9]{3}$/);
    [...s[5], ...s[6]].forEach((v) => assert.ok(v >= 0 && v <= 100));
    s[5].forEach((v, i) => assert.ok(v >= s[6][i], 'seen is at least mostly clear'));
  }
  const mbs = doc.stations.find((s) => s[0] === 'KMBS');
  assert.ok(mbs, 'KMBS present');
  assert.ok(mbs[5][11] < 50 && mbs[5][6] > 75, 'December cloudy, July clear');
  assert.ok(fs.statSync(path.join(root, 'public/data/moon-clear-odds.json')).size < 120000);
});

test('calendar feed is valid iCalendar with folded lines', () => {
  const ics = fs.readFileSync(path.join(root, 'public/full-moon/full-moons.ics'), 'utf8');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  ics.split('\r\n').forEach((l) => assert.ok(Buffer.byteLength(l) <= 75, l));
  assert.ok((ics.match(/BEGIN:VEVENT/g) || []).length >= 40);
  assert.match(ics, /SUMMARY:Full moon: Cold Moon \(supermoon\)/);
  assert.match(ics, /UID:full-moon-20261224T012845Z@chrisizworski.com/);
});

test('page: identity, canonical, single answer, no-ads tool area, sources named', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski.com\/full-moon\/">/);
  assert.equal((html.match(/<h1/g) || []).length, 1);
  assert.ok(/<title>([^<]{1,60})<\/title>/.test(html));
  const desc = /<meta name="description" content="([^"]+)"/.exec(html)[1];
  assert.ok(desc.length <= 158);
  assert.match(html, /href="https:\/\/chrisizworski.com\/chris-izworski\/"/);
  assert.match(html, /class="fm-card"[^>]*data-no-ads/);
  assert.match(html, /class="fm-tool" data-no-ads/);
  assert.ok(!/jobTitle/.test(html));
  assert.ok(!/[–—]/.test(html + client), 'no en or em dashes');
  assert.match(html, /Integrated Surface Database/);
  assert.match(client, /api\.weather\.gov\/points\//);
});

test('no Vercel function, cron or workflow runs the history download', () => {
  const pkg = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
  assert.ok(!/moon-clear-odds/.test(pkg));
  const wf = path.join(root, '.github/workflows');
  if (fs.existsSync(wf)) fs.readdirSync(wf).forEach((f) => assert.ok(!/moon-clear-odds/.test(fs.readFileSync(path.join(wf, f), 'utf8')), f));
  assert.ok(!fs.existsSync(path.join(root, 'api/full-moon.js')));
});

test('Regional sky cover is time limited, local and independent of NOAA Kp', () => {
  const t=Date.parse('2026-12-15T21:00Z'), iso=h=>new Date(t+M.HOUR*h).toISOString();
  const grid={updated_at:iso(-2),periods:[0,null,5,101].map((percent,h)=>({start_time:iso(h),end_time:iso(h+1),percent}))};
  const data={fetched_at:iso(0),ovation:{regions:[{id:'bay-city',sky_cover:grid}]}};
  const cover=M.regionalCover(data,'bay-city',t);
  assert.deepEqual(cover.series,{[t]:0,[t+M.HOUR*2]:5});
  const night={hours:[0,1,2].map(h=>({ms:t+h*M.HOUR,alt:10}))};
  assert.equal(M.verdict(night,cover.series).best.to,t+M.HOUR,'No continuous window across a gap');
  assert.equal(M.regionalCover(data,'detroit',t),null);
  assert.equal(M.regionalCover(data,'bay-city',t+21*60000),null);
  grid.updated_at=iso(-13);
  assert.equal(M.regionalCover(data,'bay-city',t),null);
});

test('before sunrise a long December night still belongs to yesterday evening',()=>{
  const t=Date.parse('2026-12-23T12:15Z');
  for(const [,lat,lon] of Object.values(require('../public/assets/michigan-night.js').places)){
    const evening=M.night(t-7*M.HOUR,lat,lon),dawn=M.night(t,lat,lon);
    assert.ok(dawn.sunset<t && dawn.sunrise>t);
    assert.ok(Math.abs(evening.sunset-dawn.sunset)<60000);
    const following=M.night(dawn.sunrise+60000,lat,lon);
    assert.ok(following.sunset>dawn.sunrise);
  }
});
test('no suggested hour starts in the past or extends beyond moonset or sunrise',()=>{
  const start=Date.UTC(2026,11,23,12);
  for(const limit of ['moonset','sunrise']){
    const n={hours:[{ms:start,alt:6}],[limit]:start+1800000};
    const v=M.verdict(M.remaining(n,start+600000),{[start]:10});
    assert.equal(v.best.from,start+600000);
    assert.equal(v.best.to,n[limit]);
    assert.equal(M.verdict(M.remaining(n,n[limit]+1),{[start]:10}).state,'not-up');
  }
});
