'use strict';
// Soo Locks Lock Watch planner core: posted hours, daylight, season and the
// visit-versus-window verdicts. Browser behaviour is covered separately by
// tests/soo-lock-watch-browser.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../public/assets/soo-lock-watch.js');

const NOV = Date.parse('2026-11-21T14:45:00Z'); // 9:45 a.m. EST
const iso = (base, min) => new Date(base + min * 60000).toISOString();
const minutesApart = (a, b) => Math.abs(a - b) / 60000;

function data(now, extra = {}) {
  const gott = { id: '366971370', mmsi: '366971370', name: 'EDWIN H. GOTT', state: 'in-lock', chamber: 'poe', chamberName: 'Poe Lock', direction: 'downbound', seen: iso(now, -1), ageMinutes: 1, lat: 46.5029, lon: -84.352 };
  const burns = { id: '366972000', mmsi: '366972000', name: 'BURNS HARBOR', state: 'approaching', direction: 'upbound', lockCertain: true, seen: iso(now,-2), ageMinutes: 2, window: { start: iso(now, 105), midpoint: iso(now, 160), end: iso(now, 235) } };
  const late = { id: '316001234', mmsi: '316001234', name: 'ALGOMA EQUINOX', state: 'approaching', direction: 'downbound', lockCertain: false, seen: iso(now,-2), ageMinutes: 2, window: { start: iso(now, 510), midpoint: iso(now, 560), end: iso(now, 610) } };
  return { ok: true, checkedAt: iso(now, 0), vessels: [], nextShip: Object.assign({ ok: true, inLock: [gott], candidates: [burns, late], pick: burns }, extra) };
}

test('sunrise and sunset for Sault Ste. Marie match published tables within three minutes', () => {
  // weather-us.com: November 30 sunrise 8:00 a.m., sunset 4:52 p.m. EST.
  const nov30 = core.sunTimes(Date.parse('2026-11-30T17:00:00Z'));
  assert.ok(minutesApart(nov30.sunrise, Date.parse('2026-11-30T13:00:00Z')) <= 3);
  assert.ok(minutesApart(nov30.sunset, Date.parse('2026-11-30T21:52:00Z')) <= 3);
  // quartertotwelve.com: June 19, 2026 sunrise 5:43 a.m., sunset 9:34 p.m. EDT.
  const jun19 = core.sunTimes(Date.parse('2026-06-19T17:00:00Z'));
  assert.ok(minutesApart(jun19.sunrise, Date.parse('2026-06-19T09:43:00Z')) <= 3);
  assert.ok(minutesApart(jun19.sunset, Date.parse('2026-06-20T01:34:00Z')) <= 3, 'summer sunset falls on the next UTC day');
});

test('posted USACE park hours follow the month in Sault Ste. Marie time', () => {
  assert.equal(core.parkHours(Date.parse('2026-07-04T15:00:00Z')).label, '9 a.m. to 10 p.m.');
  assert.equal(core.parkHours(Date.parse('2026-09-12T15:00:00Z')).label, '9 a.m. to 9 p.m.');
  assert.equal(core.parkHours(NOV).label, '9 a.m. to 6 p.m.');
  const h = core.parkHours(NOV);
  assert.equal(h.open, Date.parse('2026-11-21T14:00:00Z'));
  assert.equal(h.close, Date.parse('2026-11-21T23:00:00Z'));
  // 9:30 p.m. EDT on October 31 is still October locally, though it is November in UTC.
  assert.equal(core.parkHours(Date.parse('2026-11-01T01:30:00Z')).months, 'May, September and October');
  assert.equal(core.visitorCenterOpen(Date.parse('2026-05-01T14:00:00Z')), true);
  assert.equal(core.visitorCenterOpen(NOV), false);
});

test('the navigation season matches the calendar the page strip uses', () => {
  assert.equal(core.navigationSeason(Date.parse('2026-01-14T15:00:00Z')).open, true);
  assert.equal(core.navigationSeason(Date.parse('2026-01-15T15:00:00Z')).open, true);
  assert.equal(core.navigationSeason(Date.parse('2026-01-16T04:59:59Z')).open, true);
  const shut = core.navigationSeason(Date.parse('2026-01-16T05:00:00Z'));
  assert.equal(shut.open, false);
  assert.equal(shut.reopens, Date.parse('2026-03-25T04:00:00Z'));
  assert.equal(core.navigationSeason(Date.parse('2026-03-25T15:00:00Z')).open, true);
  const p = core.plan({ data: data(NOV), now: Date.parse('2026-02-10T15:00:00Z') });
  assert.equal(p.status, 'season-closed');
  assert.equal(p.ships.length, 0, 'no ships are lined up during the shutdown');
});

test('a visit starting now leads with the ship already in a chamber', () => {
  const p = core.plan({ data: data(NOV), now: NOV, startOffset: 0, stay: 90 });
  assert.equal(p.status, 'in-lock-now');
  assert.match(p.headline, /EDWIN H\. GOTT last reported in the Poe Lock/);
  assert.equal(p.suggestion.id, '366972000', 'offers to plan around the next window');
});

test('changing the visit changes the answer, and partial overlap offers the covering times', () => {
  const later = core.plan({ data: data(NOV), now: NOV, startOffset: 120, stay: 90 });
  assert.equal(later.status, 'match');
  assert.match(later.headline, /^Best bet: BURNS HARBOR/);
  assert.equal(later.ships.find(s => s.id === '366971370').fit, 'gone', 'the in-lock ship is not promised to a later visit');
  const early = core.plan({ data: data(NOV), now: NOV, startOffset: 60, stay: 90 });
  assert.equal(early.status, 'partial');
  assert.match(early.detail.join(' '), /45 min of its modeled arrival window overlaps your visit during posted park hours/);
  assert.equal(early.suggestion.id, '366972000');
  const miss = core.plan({ data: data(NOV), now: NOV, startOffset: 30, stay: 45 });
  assert.equal(miss.status, 'none');
  assert.match(miss.detail.join(' '), /next estimated window is BURNS HARBOR/);
  assert.match(miss.detail.join(' '), /beyond this view/, 'says the view is limited rather than implying no later ships');
});

test('windows after closing and after sunset are flagged, never hidden', () => {
  const p = core.plan({ data: data(NOV), now: NOV, startOffset: 240, stay: 240 });
  const late = p.ships.find(s => s.id === '316001234');
  assert.equal(late.afterClose, true);
  assert.equal(late.dark, true);
  assert.equal(p.ships.find(s => s.id === '366972000').afterClose, false);
  // A 3 p.m. check planning a 5 p.m. arrival for three hours runs past 6 p.m. and past sunset.
  const afternoon = Date.parse('2026-11-21T20:00:00Z');
  const evening = core.plan({ data: data(afternoon), now: afternoon, startOffset: 120, stay: 180 });
  assert.ok(evening.notes.some(n => /2 hr of this visit falls outside them/.test(n)), evening.notes.join(' | '));
  assert.ok(evening.notes.some(n => /^Sunset is 4:5\d PM/.test(n)), evening.notes.join(' | '));
});

test('missing, failed and empty feeds are explicit and never read as an empty river', () => {
  const loading = core.plan({ data: null, loading: true, now: NOV });
  assert.equal(loading.status, 'loading');
  const failed = core.plan({ data: null, failed: true, now: NOV });
  assert.equal(failed.status, 'unavailable');
  assert.match(failed.detail[0], /not a report of an empty river/);
  assert.equal(failed.link.href, '#soo-schedule-answer', 'the next step stays on this page');
  const broken = core.plan({ data: { ok: true, nextShip: { ok: false } }, now: NOV });
  assert.equal(broken.status, 'unavailable');
  const empty = core.plan({ data: data(NOV, { inLock: [], candidates: [], pick: null }), now: NOV });
  assert.equal(empty.status, 'no-ships');
  assert.match(empty.detail[0], /not proof of an empty river/);
  const retained = core.plan({ data: data(NOV), failed: true, now: NOV, startOffset: 120 });
  assert.equal(retained.status, 'unavailable');
  assert.match(retained.detail[0], /latest refresh failed/);
  assert.equal(retained.ships.length, 0);
  assert.equal(retained.best, null);
  assert.equal(retained.suggestion, undefined);
  const recovered = core.plan({ data: data(NOV), failed: false, now: NOV, startOffset: 120 });
  assert.equal(recovered.status, 'match');
  assert.match(recovered.notes[0], /not a confirmed lock time/);
});

test('the hotline is described only as seasonal outside May through October', () => {
  assert.ok(core.plan({ data: data(NOV), now: NOV }).notes.some(n => /hotline is not maintained now/.test(n)));
  const july = Date.parse('2026-07-04T15:00:00Z');
  assert.ok(!core.plan({ data: data(july), now: july }).notes.some(n => /hotline/.test(n)));
});

test('the planner states no probability, score or confidence number', () => {
  for (const [o, s] of [[0, 90], [60, 90], [120, 90], [30, 45], [240, 240]]) {
    const p = core.plan({ data: data(NOV), now: NOV, startOffset: o, stay: s });
    const text = [p.headline, ...p.detail, ...p.notes].join(' ');
    assert.doesNotMatch(text, /%|\bchance\b|\bconfidence\b|\bguarantee/i, text);
  }
});

test('one ship appears once even if a report lands in both lists', () => {
  const d = data(NOV);
  d.nextShip.inLock.push({ ...d.nextShip.inLock[0] });
  const p = core.plan({ data: d, now: NOV, startOffset: 120 });
  assert.equal(p.ships.filter(s => s.id === '366971370').length, 1);
});

test('the page wires the planner in after the next-ship answer without touching search identity', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public/soo-locks/index.html'), 'utf8');
  const at = id => html.indexOf(`id="${id}"`);
  assert.ok(at('soo-next-ship') > 0 && at('soo-next-ship') < at('soo-lock-watch'));
  assert.ok(at('soo-lock-watch') < at('soo-schedule-answer'));
  assert.match(html, /<section class="lock-watch" id="soo-lock-watch"[^>]*data-no-ads/);
  assert.match(html, /<title>Soo Locks Schedule Today: Ships &amp; Map \| Chris Izworski<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski.com\/soo-locks\/">/);
  assert.ok(html.indexOf('/assets/soo-ais.js') < html.indexOf('/assets/soo-lock-watch.js'), 'the AIS client loads first');
  assert.match(html, /November through April: 9 a\.m\. to 6 p\.m\./, 'posted hours are readable without JavaScript');
  assert.equal((html.match(/data-in-article-ad-break/g) || []).length, 1, 'the existing ad break marker is unchanged');
});

test('verdicts never send the visitor off-site; BoatNerd is only a collapsed cross-check', () => {
  for (const p of [
    core.plan({ data: null, failed: true, now: NOV }),
    core.plan({ data: data(NOV, { inLock: [], candidates: [], pick: null }), now: NOV }),
    core.plan({ data: data(NOV), now: NOV, startOffset: 30, stay: 45 })
  ]) {
    assert.ok(!p.link || p.link.href.startsWith('#'), JSON.stringify(p.link));
    assert.doesNotMatch([p.headline, ...p.detail].join(' '), /boatnerd/i);
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'public/soo-locks/index.html'), 'utf8');
  const watch = html.slice(html.indexOf('id="soo-lock-watch"'), html.indexOf('id="soo-schedule-answer"'));
  const links = watch.match(/href="https:\/\/ais\.boatnerd\.com[^"]*"/g) || [];
  assert.equal(links.length, 1);
  assert.ok(watch.indexOf('boatnerd.com') > watch.indexOf('<details class="lw-hours">'), 'inside the collapsed sources note');
  const card = html.slice(html.indexOf('id="soo-next-ship"'), html.indexOf('id="soo-lock-watch"'));
  assert.doesNotMatch(card, /boatnerd/i);
  const sources = html.slice(html.indexOf('class="schedule-source-grid"'), html.indexOf('class="schedule-crosscheck"'));
  assert.match(sources, /^[^]*?<a href="#soo-lock-watch"/, 'the first schedule source is this page');
  assert.doesNotMatch(sources, /boatnerd/i);
});

test('the lock simulator gets a same-size stand-in only when the reported size clearly matches', () => {
  assert.equal(core.simShipFor({ sizeLabel: '1,000-footer', lengthFeet: 997 }), 'tregurtha');
  assert.equal(core.simShipFor({ lengthFeet: 1004 }), 'tregurtha');
  assert.equal(core.simShipFor({ sizeLabel: 'ocean-going saltie', lengthFeet: 656 }), 'saltie');
  assert.equal(core.simShipFor({ sizeLabel: 'laker', lengthFeet: 740 }), 'anderson');
  assert.equal(core.simShipFor({ lengthFeet: 730 }), null, 'MacArthur-size ships are not forced onto a historic or saltie hull');
  assert.equal(core.simShipFor({}), null);
});

test('visit weather quotes only the NWS hourly periods that overlap the visit', () => {
  const top = Date.parse('2026-11-21T14:00:00Z');
  const props = { updateTime: '2026-11-21T13:45:00Z', periods: [0, 1, 2, 3, 4].map(i => ({
    startTime: new Date(top + i * 3600000).toISOString(), endTime: new Date(top + (i + 1) * 3600000).toISOString(),
    temperature: [30, 31, 33, 35, 36][i], windSpeed: ['5 mph', '10 mph', '10 to 15 mph', '20 mph', '5 mph'][i], windDirection: ['N', 'NW', 'NW', 'W', 'S'][i],
    shortForecast: ['Cloudy', 'Cloudy', 'Chance Snow Showers', 'Snow Showers', 'Cloudy'][i], probabilityOfPrecipitation: { value: [5, 10, 30, 60, 10][i] }
  })) };
  // 9:45 to 11:15 a.m. EST overlaps the 9, 10 and 11 o'clock periods only.
  const w = core.visitWeather(props, { start: NOV, end: NOV + 90 * 60000 }, NOV);
  assert.deepEqual([w.lowF, w.highF, w.windMph, w.windDir, w.maxPop, w.hours, w.stale], [30, 33, 15, 'NW', 30, 3, false]);
  assert.equal(core.weatherLine(w), '30\u201333\u00B0F, cloudy, then chance snow showers, wind NW up to 15 mph, precipitation chance up to 30%');
  assert.equal(core.visitWeather(props, { start: top + 9 * 3600000, end: top + 10 * 3600000 }, NOV), null, 'outside the forecast range');
  assert.equal(core.visitWeather(props, { start: NOV, end: NOV + 3600000 }, NOV + 13 * 3600000).stale, true);
  assert.equal(core.visitWeather(null, { start: NOV, end: NOV + 1 }, NOV), null);
  const html = fs.readFileSync(path.join(__dirname, '..', 'public/assets/soo-lock-watch.js'), 'utf8');
  assert.match(html, /api\.weather\.gov\/gridpoints\/APX\/65,131\/forecast\/hourly/);
  assert.match(html, /api\.weather\.gov\/points\/46\.4953,-84\.3453/, 'falls back to a fresh grid lookup');
});

test('near-lock low motion explains absent ETA without becoming a timed entry',()=>{
 const ship={id:'366123456',mmsi:'366123456',name:'TEST SLOW FREIGHTER',lat:46.5025,lon:-84.365,seen:iso(NOV,-2),speedKnots:.6,distanceNm:.5,state:'near-lock-low-motion'};
 const empty=data(NOV,{inLock:[],candidates:[],pick:null,nearLockMotion:[ship]});
 const p=core.plan({data:empty,now:NOV});
 assert.equal(p.status,'near-lock-motion');assert.match(p.headline,/TEST SLOW FREIGHTER/);
 assert.equal(p.ships.length,0);assert.equal(p.best,null);assert.equal(p.suggestion,undefined);
 assert.equal(p.link.href,'#sooVesselMap');assert.match(p.detail.join(' '),/Arrival timing is uncertain/);
 assert.equal(core.plan({data:empty,now:NOV+4*60000}).status,'no-ships');
 assert.equal(core.plan({data:empty,now:NOV,failed:true}).status,'unavailable');
 const mixed=core.plan({data:data(NOV,{nearLockMotion:[ship]}),now:NOV});
 assert.equal(mixed.status,'in-lock-now');assert.match(mixed.notes.join(' '),/TEST SLOW FREIGHTER/);
 assert.ok(mixed.ships.every(s=>s.id!==ship.id));
});

test('closed park and expired evidence cannot become visitor recommendations',()=>{
 const at=Date.parse('2026-11-21T22:30:00Z'),d=data(at,{inLock:[]});
 const s=d.nextShip.candidates[0];s.window={start:iso(at,40),midpoint:iso(at,60),end:iso(at,80)};
 d.nextShip.candidates=[s];
 const p=core.plan({data:d,now:at,startOffset:0,stay:90});
 assert.equal(p.best,null);assert.equal(p.openMinutes,30);assert.equal(p.suggestion,undefined);
 assert.equal(core.plan({data:d,now:at,startOffset:60,stay:90}).status,'park-hours');
 s.window={start:iso(at,-10),midpoint:iso(at,10),end:iso(at,40)};
 const q=core.plan({data:d,now:at,stay:90});
 assert.equal(q.status,'match');assert.equal(q.best.accessibleMinutes,30);assert.equal(q.openMinutes,30);
 assert.equal(q.suggestion,undefined);
 for(const seen of [iso(at,-16),iso(at,1),undefined,'bad']){
   s.seen=seen;const x=core.plan({data:d,now:at});assert.equal(x.status,'stale-reports');assert.equal(x.best,null);
 }
});
test('suggestions cannot precede earliest arrival or silently increase the stay',()=>{
 const p=core.plan({data:data(NOV),now:NOV,startOffset:30,stay:45});
 assert.equal(p.suggestion.startOffset,120);assert.equal(p.suggestion.stay,45);assert.equal(p.suggestion.minutes,45);
 const q=core.plan({data:data(NOV),now:NOV,startOffset:p.suggestion.startOffset,stay:p.suggestion.stay});
 assert.equal(q.status,'partial');assert.equal(q.best.accessibleMinutes,45);
 const late=core.plan({data:data(NOV),now:NOV,startOffset:240,stay:240});
 assert.equal(late.suggestion,undefined);
});
test('half-open local park hours respect cross-midnight, DST and navigation season',()=>{
 const start=Date.parse('2026-11-01T00:00:00Z'),end=Date.parse('2026-11-01T16:00:00Z');
 const segments=core.openSegments(start,end);
 assert.deepEqual(segments,[{start,end:Date.parse('2026-11-01T01:00:00Z')},{start:Date.parse('2026-11-01T14:00:00Z'),end}]);
 const jan15 = Date.parse('2027-01-15T14:00:00Z');
 assert.deepEqual(core.openSegments(jan15,jan15+3*3600000),[{start:jan15,end:jan15+3*3600000}]);
 assert.deepEqual(core.openSegments(jan15+86400000,jan15+86400000+3*3600000),[]);
 const d=data(NOV);
 assert.equal(core.plan({data:d,now:NOV+16*60000,stay:90}).status,'stale-reports');
});


test('normal dates follow the Sault calendar through New Year, DST and leap winters', () => {
  for (const [instant, year, days, open] of [
    ['2026-12-15T22:00:00Z', 2027, 31, true],
    ['2027-01-01T04:59:00Z', 2027, 15, true],
    ['2027-01-01T05:00:00Z', 2027, 14, true],
    ['2027-01-16T04:59:00Z', 2027, 0, true],
    ['2027-01-16T05:00:00Z', 2027, 68, false],
    ['2028-02-29T20:35:00Z', 2028, 25, false],
    ['2027-03-25T03:59:59Z', 2027, 1, false],
    ['2027-03-25T04:00:00Z', 2027, 0, true],
    ['2027-03-26T04:00:00Z', 2028, 295, true],
  ]) {
    const s = core.navigationSeason(Date.parse(instant));
    assert.deepEqual([s.winterYear,s.days,s.open], [year,days,open], instant);
  }
});

test('January 15 admits observations and winter planning separates park hours from navigation', () => {
  const last = Date.parse('2027-01-15T15:00:00Z'), winter = last+86400000;
  const p = core.plan({data:data(last),now:last});
  assert.equal(p.status,'in-lock-now');
  assert.match(p.notes.join(' '), /last ship/i);
  for (const failed of [true,false]) {
    const w=core.plan({data:data(winter),now:winter,failed,stay:90});
    assert.equal(w.status,'season-closed');
    assert.equal(w.openMinutes,90);
    assert.equal(w.best,null);
    assert.equal(w.ships.length,0);
    assert.match(w.detail.join(' '), /March 25, 2027/);
    assert.doesNotMatch([w.headline,...w.notes,...w.detail].join(' '), /outside them|no commercial ships|locks are closed/i);
  }
});

test('normal dates and sources are present in the HTML even without a script or vessel report', () => {
  const html=fs.readFileSync(path.join(__dirname, '..', 'public/soo-locks/index.html'), 'utf8');
  const info=html.slice(html.indexOf('<details id="liveStrip"'),html.indexOf('id="soo-next-ship"'));
  assert.match(info,/Jan 15/);
  assert.match(info,/Mar 25/);
  assert.match(info,/207[.]440/);
  assert.match(info,/116328\/soo-locks/);
  assert.match(info,/3833525\/soo-locks-visitor-center/);
  assert.doesNotMatch(html,/OPEN · day|CLOSED · reopens|Checking navigation season dates|Off-season traffic drops to zero/);
});

test('an hour for one named approach never switches to another ship or extends the visit', () => {
  const d = data(NOV);
  const chosen = (target, startOffset = 0) => core.plan({data:d, now:NOV, target, startOffset, stay:60});
  const early = chosen('366972000');
  assert.equal(early.best, null);
  assert.equal(early.ships.length, 3);
  assert.equal(early.suggestion.id, '366972000');
  assert.equal(early.suggestion.stay, 60);
  const fit = chosen('366972000', early.suggestion.startOffset);
  assert.equal(fit.best.id, '366972000');
  assert.equal(fit.best.accessibleMinutes, 60);
  assert.equal(chosen('366972000', 240).suggestion, undefined);
  assert.equal(chosen('316001234').suggestion, undefined);
  assert.match(chosen('366971370', 30).headline, /already in a chamber/);
  assert.equal(chosen('366971370', 30).suggestion, undefined);
  assert.equal(chosen('').best.id, '366971370');
  const prefs = require('../public/assets/soo-visit-memory').create({startOffset:120,stay:60}, NOV);
  assert.equal(prefs.prefs.stay, 60);
});

test('expired, missing, future and failed estimates cannot make a named recommendation', () => {
  const d = data(NOV);
  const check = (opts={}) => core.plan({data:d, now:NOV, target:'366972000', startOffset:120, ...opts});
  assert.equal(check().best.id, '366972000');
  assert.equal(check({failed:true}).status, 'unavailable');
  assert.equal(check({now:Date.parse('2027-02-01T14:00:00Z')}).status, 'season-closed');
  const ship = d.nextShip.candidates[0];
  for (const seen of [iso(NOV,-16), iso(NOV,1), '']) {
    ship.seen = seen;
    assert.equal(check().status, 'stale-reports');
    assert.equal(check().best, null);
  }
  ship.seen = iso(NOV,-1);
  ship.window.end = iso(NOV,-1);
  assert.equal(check().target, undefined);
  d.nextShip.candidates.shift();
  assert.equal(check().suggestion, undefined);
  assert.equal(check().best, null);
});

// Owner request: keep the existing search questions and their answers, including
// the visible questions that are not duplicated in FAQPage. A deliberate editorial
// update should review these against cab87f86, not just replace a digest.
test('Soo schedule retains the original headings, navigation, search metadata and complete answers', () => {
  const {createHash} = require('node:crypto');
  const html = fs.readFileSync(path.join(__dirname,'../public/soo-locks/index.html'),'utf8');
  const digest = text => createHash('sha256').update(text.replace(/\s+/g,' ').trim()).digest('hex');
  const headings = html.match(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/g);
  const faq = html.match(/<h2 class="sh">Common Questions<\/h2>[\s\S]*?How many locks are there at the Soo\?<\/h3><p>[^]*?<\/p>/)[0];
  const metadata = html.match(/<title>.*?<\/title>|<meta (?:name|property)="(?:description|og:[^"]+|twitter:[^"]+|robots)"[^>]+>|<link rel="canonical"[^>]+>/g);
  const schema = [...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  const structured = schema.find(s=>s['@type']==='FAQPage');
  const schedule = html.match(/<section class="schedule-answer"[^]*?<\/section>/)[0];
  const navigation = html.match(/<div class="header">[^]*?<\/div>\s*<div class="nav">[^]*?<\/div>/)[0];
  assert.equal((faq.match(/class="faq-q"/g)||[]).length, 9);
  assert.equal(structured.mainEntity.length, 8);
  const locked = {headings:headings.join(' '), faq, schema:JSON.stringify(structured), metadata:metadata.join(' '), schedule, navigation};
  const expected = {
    "headings": "4689148f67f23ea7052c3bcf1149c44151d4a3cc8f0e624623d860e335b0a4c1",
    "faq": "da22a9e71897c11a15e1bd2660c1cd0036bf8fcb53c78f136b39a8ca592ebccc",
    "schema": "e64a3368697d718b642dd05155ca6b4fb838eff22f8b1bceda8c2627cee9e950",
    "metadata": "72a177dfb15c872600184839d907447bd1f72356a2f9f0671db209ff13b57290",
    "schedule": "4f3de172ed5e7f3756ca6f3e49a9d9b97fd3724a6d6dff45d12e95d846afadad",
    "navigation": "8ed10746ed463dbbc0f5060a0e6b16f9ee011ca8a0b2e8dbdcaf737b6db4e219"
  };
  for (const [surface, content] of Object.entries(locked)) {
    assert.equal(digest(content), expected[surface], surface + ' changed');
  }
});
