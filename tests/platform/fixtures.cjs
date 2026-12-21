'use strict';

// All inputs are synthetic. Run production functions with injected provider responses.
const { river, reservoir, solar, coastal, wildfire } = require('../../lib/fieldstate');
const { fetchNwsAlerts, computeAgeMinutes } = require('../../lib/fieldstate/alerts-and-age');
const motion = require('../../public/assets/ais-movement');
const ferry = require('../../public/assets/ferry-planning-core');
const wildlife = require('../../public/assets/wildlife-field-evidence');
const parks = require('../../public/assets/national-park-timed-entry-engine');
const parkData = require('../../data/national-parks/timed-entry-2027.json');
const { calculateRoadTripCost } = require('../../public/assets/road-trip-cost-engine');
const compareTrip = require('../../public/drive-or-fly-calculator/trip');

const now = Date.parse('2026-12-19T16:00:00Z');
const ago = minutes => new Date(now - minutes * 60000).toISOString();
const response = (body, ok = true) => ({ ok, json: async () => body });
const fixtures = [];
function check(key, name, input, run, expected, options = {}) {
  fixtures.push({ key, name, input, run, expected, ...options });
}

function alerts({ ok, features }) {
  return fetchNwsAlerts(44, -84, ['flood'], async () => response({ features }, ok));
}
check('alerts@1', 'empty success', { ok: true, features: [] }, alerts, []);
check('alerts@1', 'failed request', { ok: false }, alerts, null);
check('alerts@1', 'malformed success', { ok: true }, alerts, null);
check('alerts@1', 'warning after outage', { ok: true, features: [{ properties: { event: 'Flood Warning' } }] },
  async input => (await alerts(input)).map(a => a.event), ['Flood Warning']);
for (const [name, stamp, age] of [['missing', null, null], ['unqualified', '2026-12-19 15:00', null],
  ['offset', '2026-12-19T10:00:00-05:00', 60]]) {
  check('age@1', name, stamp, t => computeAgeMinutes(t, now), age);
}
check('age@1', 'future observation', ago(-30), t => computeAgeMinutes(t, now), null);
check('daylight@1', 'daylight order', { lat: 32.85, lon: -117.27, dateStr: '2026-06-21', timeZone: 'America/Los_Angeles' },
  input => { const d = solar.computeDaylight(input); return d.civilDawnH < d.sunriseH && d.sunriseH < d.sunsetH && d.sunsetH < d.civilDuskH; }, true);

async function flow({ id, points }) {
  const series = { sourceInfo: { siteCode: [{ value: '04174500' }] }, variable: { variableCode: [{ value: '00060' }] }, values: [{ value: points }] };
  const result = await river.fetchLiveRiver(id, {}, async url => {
    if (url.includes('/alerts/')) return response({ features: [] });
    if (!url.includes('/nwis/iv/')) throw Error('Unexpected source');
    return response({ value: { timeSeries: [series] } });
  });
  return [result.riverId, result.observedAt, result.cfs, result.surgePct];
}

// Deliberately narrow, independent reference. Require a real six-hour observation.
// No interpolation, broad timestamp tolerance or inferred station identity.
function referenceFlow({ id, points }) {
  const last = points.at(-1);
  const before = points.find(p => Date.parse(p.dateTime) === Date.parse(last.dateTime) - 6 * 3600000);
  const pct = before && Number(before.value) > 0
    ? Math.round(100 * (Number(last.value) - Number(before.value)) / Number(before.value)) : null;
  return [id, last.dateTime, Number(last.value), pct];
}
for (const minutes of [15, 30, 60]) {
  const points = Array.from({ length: 720 / minutes + 1 }, (_, i) => ({
    value: String(100 + i * minutes / 6), dateTime: ago(720 - i * minutes)
  }));
  const input = { id: 'huron-mi', points };
  const observed = ['huron-mi', ago(0), 220];
  check('flow@1', minutes + ' minute samples', input, flow, [...observed, 38],
    { candidate: referenceFlow });
  if (minutes === 15) {
    check('flow@1', 'missing six-hour anchor', { ...input, points: points.slice(-5) },
      flow, [...observed, null], { candidate: referenceFlow });
    check('flow@1', 'wrong reach', { ...input, id: 'missing-reach' },
      async data => (await flow(data))[0], null);
  }
}

function ramps(minutes) {
  const lake = reservoir.RESERVOIRS.find(r => r.id === 'lake-powell');
  const r = reservoir.evaluateReservoirRamps(lake, { elevationFt: 3600, observedAt: ago(minutes), nowMs: now });
  return [r.reservoirId, r.status, r.isStale, r.ramps.length, r.ramps.filter(x => x.verdict === 'OPEN').length];
}
check('ramps@1', 'current', 5, ramps, ['lake-powell', 'GO', false, 5, 5]);
check('ramps@1', 'stale rows', 300, ramps, ['lake-powell', 'CAUTION', true, 5, 0]);

const { parsePowell } = require('../../lib/fieldstate/powell-access');
const { powellDecision } = require('../../public/assets/boat-ramp-app');
const { table } = require('./powell.cjs');
check('operator@1', 'vessel scope', table(), data => parsePowell(data, now).facilities['stateline-aux'],
  { motor: 'available', paddle: 'closed', houseboat: 'conditional' });
check('operator@1', 'expiry ignores retrieval', { ...table(), sourcePublishedDate: '2026-12-16', updated: ago(0) },
  data => parsePowell(data, now).state, 'expired');
for (const [vessel, status, matched] of [['paddle', 'closed', false], ['motor', 'available', true],
  ['houseboat', 'conditional', false], ['', 'unknown', false]]) {
  check('ramps@1', 'depth plus ' + (vessel || 'no vessel'), table(), data => {
    const lake = reservoir.RESERVOIRS.find(r => r.id === 'lake-powell');
    const d = reservoir.evaluateReservoirRamps(lake,{elevationFt:3600, observedAt:ago(5), nowMs:now});
    const decision = powellDecision({ ...d, operator: parsePowell(data,now) },vessel,now);
    const aux = decision.rows.find(r => r.ramp.facility === 'stateline-aux');
    return [aux.ramp.verdict, aux.access, aux.matches, decision.rows.some(r => r.matches)];
  }, ['OPEN',status,matched,matched]);
}

const hourly = values => values.map((v, i) => ({ t: '2026-06-21 ' + (10 + i) + ':00', v: String(v) }));
check('tides@1', 'observed anomaly', { station:'9410230',nowMs:Date.parse('2026-06-21T17:00Z'),
  hourly: Array.from({length:24},(_,h)=>({t:'2026-06-21 '+String(h).padStart(2,'0')+':00',
    v:String([5.5, 0.2, -1.4, 0.1, 4.5][h-10] ?? 4.5)})),
  hilo: [{ t: '2026-06-21 12:00', v: '-1.4', type: 'L' }], level:{v:5.9,t:'2026-06-21 10:00'} },
  data => coastal.analyzeTidepoolSpot(coastal.TIDEPOOL_SPOTS.find(s => s.id === 'la-jolla-cove'), data).nextWindow.minAdjFt, -1);
check('shellfish@1', 'slack water', { hourly: hourly([1, 1.05, 1]),
  hilo: [{ t: '2026-06-21 11:00', v: '1.05', type: 'H' }], observedFt: 1, observedTime: '2026-06-21 11:00' },
  data => coastal.analyzeShellfishSpot(coastal.SHELLFISH_SPOTS.find(s => s.id === 'chesapeake-annapolis-md'), data).curve[1].isSlack, true);
check('beach@1', 'warning overrides water level', { hourly: hourly([0.8]), observedFt: 0.8,
  observedTime: '2026-06-21 10:00', alerts: [{ event: 'Coastal Flood Warning' }] },
  data => coastal.analyzeBeachDrivingSpot(coastal.BEACH_DRIVING_SPOTS.find(s => s.id === 'obx-corolla-4x4'), data).status, 'NO-GO');
check('smoke@1', 'warning with low AQI', { label: 'Bend', lat: 44.05, lon: -121.31,
  hourlyAqi: [{ t: '2026-08-15T08:00', usAqi: 32, pm25: 7.5, ozone: 30, dust: 2 }],
  fires: [], alerts: [{ event: 'Red Flag Warning' }] }, data => wildfire.evaluateWildfireSmoke(data).status, 'CAUTION');

const road = miles => Math.round(100 * calculateRoadTripCost({ oneWayMiles: miles, roundTrip: true,
  gasPriceUsd: 3.25, mpg: 28, oneWayTollsUsd: 18, riders: 2 }).gasTotalUsd);
const trip = miles => compareTrip({ miles, mpg: 28, gas: 3.25, tolls: 36, people: 2,
  fees: 0, fare: 65, ground: 0, rooms: 0, wear: 0 }).road;
check('road@1', 'round trip tolls', 337, road, 11423);
check('trip@1', 'total tolls', 337, trip, 11423);
check('cost-comparison@1', 'round fuel once in cents', 300, miles => [road(miles), trip(miles)],
  [10564, 10564]);

check('parks@1', 'two release dates', '2027-07-15', date => {
  const r = parks.computeReleaseDates(parkData.parks.find(p => p.id === 'rocky-mountain'), date);
  return [r.requiredOnDate, r.primaryReleaseDate, r.secondaryReleaseDate];
}, [true, '2027-06-01', '2027-07-14']);
for (const [name, type, date, result] of [
  ['forecast', 'weather', '2026-12-19', [false, 'recent']],
  ['survey', 'agency-survey', '2026-12-09', [true, 'recent']],
  ['community', 'research-community', '2026-12-09', [true, 'aging']],
  ['future', 'agency-survey', '2026-12-20', [true, 'unverified-date']]
]) {
  check('wildlife@1', name, { type, date }, data => {
    const r = wildlife.assess(data.type, data.date, now);
    return [r.animalObserved, r.dateStatus];
  }, result);
}
check('ferry@1', 'nonexistent departure', '02:30', t => ferry.localInstant('2027-03-14', t, 'America/Detroit'), null);
check('ferry@1', 'after clock advance', '03:30', t => ferry.localInstant('2027-03-14', t, 'America/Detroit'),
  Date.parse('2027-03-14T07:30:00Z'));
for (const [minutes, expected] of [[5, [true, 'moving']], [20, [true, 'unknown']],
  [31, [false, 'unknown']], [-1, [false, 'unknown']]]) {
  check('motion@1', 'position age ' + minutes, { lat: 44, lon: -84, seen: ago(minutes), speedKnots: 8, course: 0 },
    v => [motion.positionFresh(v, now), motion.motion(v, now).state], expected);
}
const island = require('../../public/assets/mackinac-ferry-decision');
const origins = require('../../lib/mackinac-island/origins');
for (const [name, offset, arrival] of [['Bay City', 0, 620], ['Chicago', 60, 950]]) {
  check('mackinac-ferry@1', name + ' local departure', { name, offset }, data => {
    const minutes = origins.lookupOrigin(data.name).mackinaw;
    return island.drivePlan({ minutes, offset: data.offset }, '07:00', 0, 15).arrival;
  }, arrival, { candidate: data => 7 * 60 + data.offset + origins.lookupOrigin(data.name).mackinaw + 15 });
}
for (const [freeLot, expected] of [[false, 111], [true, 96]]) {
  check('mackinac-ferry@1', freeLot ? 'registered lot' : 'paid lot', { freeLot, adults: 2 }, input => {
    const amount = island.price({ adult: 44, kid: 32, bike: 19, fee: null, dayPark: 15, freeLot: true },
      'winter', { ...input, kids: 0, age4: 0, bikes: 0, parking: 'standard' }, 0);
    return amount.total + island.crossingCost('cash', 2);
  }, expected, { candidate: data => 44 * data.adults + 8 + (data.freeLot ? 0 : 15) });
}
check('mackinac-ferry@1', 'unpriced summer', '2027-07-15', date => {
  const today = '2026-12-19';
  const calendar = { arnold: { checked: today, data: { start: '2027-04-21', end: '2027-10-31' } } };
  const feed = { schema: 1, calendar, fares: {}, schedules: {} };
  return [island.publishedCalendar(feed, today, date)[0].covers,
    island.compare({ date, adults: 2, origin: 'lower' }, feed, { today, now: 0 }).options.length];
}, [true, 0]);
require('./window-cases.cjs').register(check);
require('./lift-cases.cjs').register(check);
module.exports = { fixtures, now };
