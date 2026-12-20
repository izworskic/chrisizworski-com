'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { solar, reservoir, river, coastal, wildfire } = require('../lib/fieldstate');
const apiHandler = require('../api/fieldstate-live');

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return b; },
  };
}

test('Solar engine computes reasonable daylight bounds for mid-latitude US locations', () => {
  const summer = solar.computeDaylight({ lat: 32.85, lon: -117.27, dateStr: '2026-06-21', timeZone: 'America/Los_Angeles' });
  assert.ok(summer.sunriseH > 5.0 && summer.sunriseH < 6.5, `summer sunrise ${summer.sunriseH}`);
  assert.ok(summer.sunsetH > 19.5 && summer.sunsetH < 20.5, `summer sunset ${summer.sunsetH}`);
  assert.ok(summer.civilDawnH < summer.sunriseH);
  assert.ok(summer.civilDuskH > summer.sunsetH);
});

test('Reservoir ramp physics v2.0 computes draft clearance, submerged concrete run, drawdown days-to-closure, and staleness downgrade', () => {
  const powell = reservoir.RESERVOIRS.find((r) => r.id === 'lake-powell');
  const outCruiser = reservoir.evaluateReservoirRamps(powell, {
    elevationFt: 3542.0,
    trend7dFt: -0.9,
    trend30dFt: -6.0, // -0.20 ft/day drawdown
    boatDraft: 'cruiser',
    observedAt: new Date().toISOString(),
  });
  assert.equal(outCruiser.trendDir, 'Falling');
  assert.equal(outCruiser.dailyRateFt, -0.2);
  const stateline = outCruiser.ramps.find((r) => r.name.includes('Stateline'));
  assert.equal(stateline.verdict, 'OPEN');
  assert.ok(stateline.submergedConcreteFt > 100);
  assert.ok(Number.isFinite(stateline.daysToClosure) && stateline.daysToClosure > 0);
  assert.equal(outCruiser.ramps.find((r) => r.name.includes('Wahweap Main')).verdict, 'CLOSED');
  assert.equal(outCruiser.ramps.find((r) => r.name.includes('Antelope Point')).verdict, 'CLOSED');

  const outKayak = reservoir.evaluateReservoirRamps(powell, { elevationFt: 3542.0, trend7dFt: 0.0, boatDraft: 'kayak' });
  assert.equal(outKayak.ramps.find((r) => r.name.includes('Antelope Point')).verdict, 'CAUTION');

  // Stale gauge (>240 min old) must downgrade GO to CAUTION
  const stale = reservoir.evaluateReservoirRamps(powell, {
    elevationFt: 3600.0,
    trend7dFt: 0.1,
    boatDraft: 'bass',
    observedAt: new Date(Date.now() - 8 * 3600000).toISOString(),
  });
  assert.equal(stale.isStale, true);
  assert.equal(stale.status, 'CAUTION');
});

test('River float physics v2.0 computes simultaneous 3-craft matrix, scales speed, flags dam surges, and applies NWS Flood override', () => {
  const guad = river.RIVERS.find((r) => r.id === 'guadalupe-tx');
  const prime = river.evaluateRiverFloat(guad, { observedAt: new Date().toISOString(), alerts: [], cfs: 250, cfs6hAgo: 245, waterTempF: 70, craft: 'tube', dateStr: '2026-07-15' });
  assert.equal(prime.status, 'GO');
  assert.equal(prime.surgeFlag, 'STEADY');
  assert.equal(prime.floatHours, 3);
  assert.equal(prime.craftMatrix.tube, 'GO');
  assert.equal(prime.craftMatrix.kayak, 'GO');
  assert.ok(prime.kayakSpeedMph > prime.tubeSpeedMph);

  const surge = river.evaluateRiverFloat(guad, { cfs: 420, cfs6hAgo: 200, waterTempF: 68, craft: 'tube', dateStr: '2026-07-15' });
  assert.equal(surge.surgeFlag, 'RAPID_SURGE');
  assert.equal(surge.status, 'NO-GO');

  const cold = river.evaluateRiverFloat(guad, { cfs: 250, cfs6hAgo: 250, waterTempF: 52, craft: 'tube', dateStr: '2026-07-15' });
  assert.equal(cold.coldShock, true);
  assert.equal(cold.status, 'CAUTION');

  const nwsFlood = river.evaluateRiverFloat(guad, {
    cfs: 250,
    cfs6hAgo: 250,
    waterTempF: 70,
    craft: 'tube',
    dateStr: '2026-07-15',
    alerts: [{ event: 'Flash Flood Warning', headline: 'Flash Flood Warning in effect' }],
  });
  assert.equal(nwsFlood.status, 'NO-GO');
  assert.equal(nwsFlood.craftMatrix.tube, 'NO-GO');
  assert.equal(nwsFlood.craftMatrix.kayak, 'NO-GO');
  assert.equal(nwsFlood.craftMatrix.wade, 'NO-GO');
});

test('Coastal hydro engine v2.0 computes King-Tide class, shellfish dropScore, beach usableSandFt, and NWS Coastal Flood override', () => {
  const laJolla = coastal.TIDEPOOL_SPOTS.find((s) => s.id === 'la-jolla-cove');
  const hourly = [
    { t: '2026-06-21 10:00', v: '5.5' },
    { t: '2026-06-21 11:00', v: '0.2' },
    { t: '2026-06-21 12:00', v: '-1.4' },
    { t: '2026-06-21 13:00', v: '0.1' },
    { t: '2026-06-21 14:00', v: '4.5' },
  ];
  const hilo = [{ t: '2026-06-21 12:00', v: '-1.4', type: 'L' }];
  const fullDay = Array.from({length:24},(_,h)=>hourly[h-10] ||
    {t:'2026-06-21 '+String(h).padStart(2,'0')+':00',v:'4.5'});
  const tp = coastal.analyzeTidepoolSpot(laJolla, { hourly:fullDay,hilo,station:laJolla.station,
    nowMs:Date.parse('2026-06-21T17:00Z'),level:{v:5.9,t:'2026-06-21 10:00'} });
  assert.equal(tp.nextWindow.minPredFt, -1.4);
  assert.equal(tp.anomalyFt, 0.4);
  assert.equal(tp.tideClass, 'KING / SPRING TIDE');
  assert.ok(tp.nextWindow && tp.nextWindow.startT);
  assert.equal(tp.nextWindow.minAdjFt, -1.0);

  const obx = coastal.BEACH_DRIVING_SPOTS.find((s) => s.id === 'obx-corolla-4x4');
  const bdHourly = [
    { t: '2026-06-21 10:00', v: '1.8' },
    { t: '2026-06-21 11:00', v: '2.9' },
  ];
  const bd = coastal.analyzeBeachDrivingSpot(obx, { hourly: bdHourly, observedFt: 2.6, observedTime: '2026-06-21 10:00' });
  assert.equal(bd.anomalyFt, 0.8);
  assert.equal(bd.curve[1].state, 'OVERWASH');
  assert.equal(bd.curve[1].usableSandFt, 0);
  assert.equal(bd.status, 'CAUTION');

  // NWS Coastal Flood Warning overrides passable water level to NO-GO
  const bdWarn = coastal.analyzeBeachDrivingSpot(obx, {
    hourly: [{ t: '2026-06-21 10:00', v: '0.8' }],
    observedFt: 0.8,
    observedTime: '2026-06-21 10:00',
    alerts: [{ event: 'Coastal Flood Warning', headline: 'Ocean overwash expected' }],
  });
  assert.equal(bdWarn.status, 'NO-GO');

  const crabSpot = coastal.SHELLFISH_SPOTS.find((s) => s.id === 'chesapeake-annapolis-md');
  const shHourly = [
    { t: '2026-07-15 08:00', v: '1.0' },
    { t: '2026-07-15 09:00', v: '1.05' },
    { t: '2026-07-15 10:00', v: '1.0' },
  ];
  const sh = coastal.analyzeShellfishSpot(crabSpot, { hourly: shHourly, hilo: [{ t: '2026-07-15 09:00', v: '1.05', type: 'H' }], observedFt: 1.0, observedTime: '2026-07-15 09:00', waterTempF: 74 });
  assert.equal(sh.curve[1].isSlack, true);
  assert.ok(sh.dropScore >= 85 && sh.dropScore <= 100);
  assert.match(sh.tempTier, /Active water/);
});

test('Wildfire smoke engine v2.0 computes polar bearingDeg, exertionCalls, cleanest 3h window, and NWS Red Flag override', () => {
  const res = wildfire.evaluateWildfireSmoke({
    label: 'Yosemite Valley, CA',
    lat: 37.7459,
    lon: -119.5332,
    hourlyAqi: [
      { t: '2026-08-15T06:00', usAqi: 135, pm25: 49, ozone: 40, dust: 5 },
      { t: '2026-08-15T07:00', usAqi: 120, pm25: 42, ozone: 42, dust: 5 },
      { t: '2026-08-15T08:00', usAqi: 42, pm25: 10, ozone: 45, dust: 5 },
      { t: '2026-08-15T09:00', usAqi: 36, pm25: 8.5, ozone: 48, dust: 5 },
      { t: '2026-08-15T10:00', usAqi: 39, pm25: 9.2, ozone: 50, dust: 5 },
    ],
    fires: [
      { name: 'Rim Ridge Fire', state: 'CA', acres: 1200, containedPct: 20, lat: 37.90, lon: -119.70 },
      { name: 'Distant Fire', state: 'NV', acres: 500, containedPct: 80, lat: 41.0, lon: -117.0 },
    ],
  });
  assert.equal(res.nearbyFireCount, 1);
  assert.equal(res.nearbyFires[0].name, 'Rim Ridge Fire');
  assert.ok(res.nearbyFires[0].bearingDeg >= 0 && res.nearbyFires[0].bearingDeg < 360);
  assert.equal(res.status, 'NO-GO');
  assert.equal(res.exertionCalls.strenuous, 'NO-GO');
  assert.equal(res.cleanWindow.start, '2026-08-15T08:00');
  assert.equal(res.cleanWindow.avgAqi, 39);

  const rf = wildfire.evaluateWildfireSmoke({
    label: 'Bend, OR',
    lat: 44.05,
    lon: -121.31,
    hourlyAqi: [{ t: '2026-08-15T08:00', usAqi: 32, pm25: 7.5, ozone: 30, dust: 2 }],
    fires: [],
    alerts: [{ event: 'Red Flag Warning', headline: 'Critical fire weather conditions' }],
  });
  assert.equal(rf.status, 'CAUTION');
  assert.equal(rf.exertionCalls.strenuous, 'CAUTION');
  assert.equal(rf.exertionCalls.moderate, 'GO');
});

test('FieldState API gateway sets X-Robots-Tag noindex and validates domains & coordinates', async () => {
  const bad = mockRes();
  await apiHandler({ method: 'GET', query: { domain: 'unknown' } }, bad);
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.headers['x-robots-tag'], 'noindex, nofollow');

  const badCoord = mockRes();
  await apiHandler({ method: 'GET', query: { domain: 'wildfire', lat: '999', lon: '0' } }, badCoord);
  assert.equal(badCoord.statusCode, 400);
  assert.equal(badCoord.headers['x-robots-tag'], 'noindex, nofollow');

  const badMethod = mockRes();
  await apiHandler({ method: 'POST', query: { domain: 'reservoir' } }, badMethod);
  assert.equal(badMethod.statusCode, 405);
  assert.equal(badMethod.headers['x-robots-tag'], 'noindex, nofollow');
});

test('All 6 FieldState HTML pages satisfy Experience OS 2.1 bespoke assets (Gate 15), SEO, Auto ads, GA4, Visual Discovery, and FAQ parity', () => {
  const root = path.resolve(__dirname, '..');
  const pages = [
    ['boat-ramp-water-level-usability', 'boat-ramp-water-level', 'boat-ramp-exp.css', 'boat-ramp-app.js'],
    ['river-tubing-float-conditions', 'river-tubing-float', 'river-float-exp.css', 'river-float-app.js'],
    ['tidepool-minus-tide-finder', 'tidepool-minus-tide', 'tidepool-exp.css', 'tidepool-app.js'],
    ['coastal-crabbing-clamming-tide-window', 'coastal-crabbing-clamming', 'shellfish-exp.css', 'shellfish-app.js'],
    ['beach-driving-tide-sand-passability', 'beach-driving-tide', 'beach-4x4-exp.css', 'beach-4x4-app.js'],
    ['wildfire-smoke-trail-air-quality', 'wildfire-smoke-trail', 'wildfire-exp.css', 'wildfire-app.js'],
  ];

  const seenCss = new Set();
  const seenJs = new Set();

  for (const [slug, imgSlug, cssFile, jsFile] of pages) {
    const html = fs.readFileSync(path.join(root, 'public', slug, 'index.html'), 'utf8');
    assert.match(html, new RegExp(`<link rel="canonical" href="https://chrisizworski\\.com/${slug}/">`));
    assert.match(html, new RegExp(`/assets/${cssFile.replace('.', '\\.')}`));
    assert.match(html, new RegExp(`/assets/${jsFile.replace('.', '\\.')}`));
    assert.doesNotMatch(html, /fieldstate-ui\.css|fieldstate-client\.js/);
    assert.ok(fs.existsSync(path.join(root, 'public/assets', cssFile)));
    assert.ok(fs.existsSync(path.join(root, 'public/assets', jsFile)));
    assert.ok(fs.existsSync(path.join(root, 'docs/experience-briefs', `${slug}-eos21-20261214.md`)));
    assert.ok(fs.existsSync(path.join(root, 'experience-foundry/pilots', `${slug}-concepts.svg`)));
    seenCss.add(cssFile);
    seenJs.add(jsFile);

    assert.match(html, /G-Y5D2V2W7HN/);
    assert.match(html, /max-image-preview:large/);
    assert.match(html, new RegExp(`${imgSlug}-social\\.jpg`));
    assert.ok(fs.existsSync(path.join(root, 'public/assets/visual-discovery', `${imgSlug}-social.jpg`)));
    assert.ok(fs.existsSync(path.join(root, 'public/assets/visual-discovery', `${imgSlug}-discover.jpg`)));
    assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);

    const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1].replace(/&amp;/g, '&');
    const desc = (html.match(/<meta name="description" content="([^"]+)">/) || [])[1].replace(/&amp;/g, '&');
    assert.ok(title.length <= 60, `${slug} title length ${title.length} > 60`);
    assert.ok(desc.length <= 158, `${slug} desc length ${desc.length} > 158`);

    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const graph = schema['@graph'];
    assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
    const faq = graph.find((n) => n['@type'] === 'FAQPage');
    assert.equal(faq.mainEntity.length, 5);
    for (const q of faq.mainEntity) {
      const hasHeading = html.includes(`>${q.name}</h2>`) || html.includes(`<summary>${q.name}</summary>`);
      assert.ok(hasHeading, `${slug} missing visible heading/summary for ${q.name}`);
    }
  }
  assert.equal(seenCss.size, 6, 'Each of the 6 tools must have its own dedicated CSS');
  assert.equal(seenJs.size, 6, 'Each of the 6 tools must have its own dedicated JS');
});
