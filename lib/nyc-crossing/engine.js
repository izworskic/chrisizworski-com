'use strict';

const ZONE = Object.freeze({
  peak: { label: 'Peak', passenger: 900, motorcycle: 450, smallTruck: 1440, largeTruck: 2160, overnight: false },
  overnight: { label: 'Overnight', passenger: 225, motorcycle: 105, smallTruck: 360, largeTruck: 540, overnight: true },
});

const CROSSINGS = Object.freeze([
  { id: 'gwb', name: 'George Washington Bridge', agency: 'Port Authority', corridor: 'Upper Manhattan', direction: 'nyc', basePeak: 1679, baseOffPeak: 1479, zone: false, commercial: true, cameraUrl: 'https://511ny.org/' },
  { id: 'lincoln', name: 'Lincoln Tunnel', agency: 'Port Authority', corridor: 'Midtown West', direction: 'nyc', basePeak: 1679, baseOffPeak: 1479, zone: true, credit: 300, commercial: true, cameraUrl: 'https://511ny.org/' },
  { id: 'holland', name: 'Holland Tunnel', agency: 'Port Authority', corridor: 'Lower Manhattan', direction: 'nyc', basePeak: 1679, baseOffPeak: 1479, zone: true, credit: 300, commercial: true, cameraUrl: 'https://511ny.org/' },
  { id: 'queens-midtown', name: 'Queens–Midtown Tunnel', agency: 'MTA Bridges & Tunnels', corridor: 'Midtown East', direction: 'nyc', basePeak: 746, baseOffPeak: 746, zone: true, credit: 150, commercial: true, cameraUrl: 'https://511ny.org/', trafficPending: 'Official NYC DOT crossing reading is unavailable. No verified Mapbox tunnel time. Check 511NY for conditions.' },
  { id: 'queensboro', name: 'Ed Koch Queensboro Bridge', agency: 'NYC DOT', corridor: 'Midtown East / Upper East Side', direction: 'nyc', basePeak: 0, baseOffPeak: 0, zone: true, credit: 0, commercial: 'review', cameraUrl: 'https://511ny.org/', trafficPending: 'Mapbox live traffic fallback is unavailable right now.' },
  { id: 'hugh-carey', name: 'Hugh L. Carey Tunnel', agency: 'MTA Bridges & Tunnels', corridor: 'Lower Manhattan', direction: 'nyc', basePeak: 746, baseOffPeak: 746, zone: true, credit: 150, commercial: true, cameraUrl: 'https://511ny.org/', trafficPending: 'Official NYC DOT crossing reading is unavailable. No verified Mapbox tunnel time. Check 511NY for conditions.' },
  { id: 'brooklyn', name: 'Brooklyn Bridge', agency: 'NYC DOT', corridor: 'Lower Manhattan', direction: 'nyc', basePeak: 0, baseOffPeak: 0, zone: true, credit: 0, commercial: false, cameraUrl: 'https://511ny.org/', trafficPending: 'No current DOT approach time or verified Mapbox bridge time. Check 511NY for conditions.' },
  { id: 'manhattan', name: 'Manhattan Bridge', agency: 'NYC DOT', corridor: 'Lower Manhattan', direction: 'nyc', basePeak: 0, baseOffPeak: 0, zone: true, credit: 0, commercial: false, cameraUrl: 'https://511ny.org/', trafficPending: 'Official readings and Mapbox live traffic fallback are unavailable right now.' },
  { id: 'williamsburg', name: 'Williamsburg Bridge', agency: 'NYC DOT', corridor: 'Lower East Side', direction: 'nyc', basePeak: 0, baseOffPeak: 0, zone: true, credit: 0, commercial: false, cameraUrl: 'https://511ny.org/', trafficPending: 'Mapbox live traffic fallback is unavailable right now.' },
  { id: 'rfk', name: 'Robert F. Kennedy Bridge', agency: 'MTA Bridges & Tunnels', corridor: 'Upper East Side / Bronx', direction: 'nyc', basePeak: 746, baseOffPeak: 746, zone: false, commercial: true, cameraUrl: 'https://511ny.org/', trafficPending: 'Official readings and Mapbox live traffic fallback are unavailable right now.' },
  { id: 'verrazzano', name: 'Verrazzano–Narrows Bridge', agency: 'MTA Bridges & Tunnels', corridor: 'Staten Island / Brooklyn', direction: 'nyc', basePeak: 746, baseOffPeak: 746, zone: false, commercial: true, cameraUrl: 'https://511ny.org/', trafficPending: 'Official readings and Mapbox live traffic fallback are unavailable right now.' },
]);

function bool(value) { return /^(1|true|yes)$/i.test(String(value ?? '')); }
function number(value) { if (value == null || value === '') return null; const n = Number(value); return Number.isFinite(n) ? n : null; }

// A datetime-local input is New York wall time, never the Vercel server's clock.
function nycClock(value) {
  const local = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(value);
  if (local) return {
    day: new Date(Date.UTC(+local[1], +local[2]-1, +local[3])).getUTCDay(),
    hour: +local[4], stamp: value.slice(0,16),
  };
  const date = value instanceof Date ? value : new Date(value || Date.now());
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  }).formatToParts(valid).map(part => [part.type, part.value]));
  return { day: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(parts.weekday), hour: Number(parts.hour),
    stamp: parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute };
}
function periodFor(date) {
  const { day, hour } = nycClock(date);
  const peak = day === 0 || day === 6 ? hour >= 9 && hour < 21 : hour >= 5 && hour < 21;
  return peak ? { key: 'peak', ...ZONE.peak } : { key: 'overnight', ...ZONE.overnight };
}
// Port Authority E-ZPass peak hours differ from Manhattan's congestion-zone hours.
function portAuthorityPeakFor(date) {
  const { day, hour } = nycClock(date);
  return day === 0 || day === 6
    ? hour >= 11 && hour < 21
    : (hour >= 6 && hour < 10) || (hour >= 16 && hour < 20);
}
const ZONE_MAIL = Object.freeze({
  peak: { passenger: 1350, motorcycle: 675, smallTruck: 2160, largeTruck: 3240 },
  overnight: { passenger: 330, motorcycle: 165, smallTruck: 540, largeTruck: 810 },
});
const CROSSING_CREDIT = Object.freeze({ passenger: 300, motorcycle: 150, smallTruck: 720, largeTruck: 1200 });

function vehicleClass(vehicle = {}) {
  const type = String(vehicle.type || 'car');
  if (type === 'motorcycle') return 'motorcycle';
  if (type === 'small-truck') return 'smallTruck';
  if (type === 'large-truck') return 'largeTruck';
  if (type === 'bus') return null; // Bus subtypes have different rates.
  return 'passenger';
}

function chargeFor(crossing, input = {}) {
  const when = nycClock(input.travelAt).stamp;
  const period = periodFor(when);
  const klass = vehicleClass(input.vehicle);
  const payment = input.payment || 'ny-ezpass';
  const ezPass = ['ny-ezpass','nj-ezpass','other-ezpass'].includes(payment);
  const pa = crossing.agency === 'Port Authority';
  const paPeak = portAuthorityPeakFor(when);
  // Scheduled change at 00:01 New York time, including the first minute at the old rate.
  // https://www.panynj.gov/bridges-tunnels/en/tolls/2027-tolls.html
  const newRates = when >= '2027-01-03T00:01';
  const discounted = payment === 'ny-ezpass' || (pa && payment === 'nj-ezpass');
  const mail = pa ? (newRates ? 2442 : 2330) : (klass === 'motorcycle' ? 506 : 1203);
  const car = pa && newRates ? (paPeak ? 1767 : 1617) : (paPeak ? crossing.basePeak : crossing.baseOffPeak);
  const motorcycle = pa ? car - 100 : 325;
  const supported = when >= '2026-07-12' && when < '2028-01-01';
  const passenger = ['car','motorcycle'].includes(input.vehicle?.type || 'car');
  const toll = !supported ? null : crossing.agency === 'NYC DOT' ? 0
    : !passenger ? null : !discounted ? mail : klass === 'motorcycle' ? motorcycle : car;

  // Price the same first entry on both trips. GWB and RFK land outside the
  // zone, but driving onward to local streets at/below 60th still counts.
  // false is a base-toll comparison, never a claim that a ramp avoids the zone.
  const entersZone = input.destinationZone !== false;
  const zoneBase = !entersZone ? 0 : !supported || !klass ? null
    : (ezPass ? ZONE[period.key] : ZONE_MAIL[period.key])[klass];
  // MTA phase 1, table A (https://www.mta.info/document/138931).
  // Two-way tolled East River tunnels earn half the Hudson entry credit.
  const credit = zoneBase && period.key === 'peak' && ezPass && crossing.credit
    ? Math.min(CROSSING_CREDIT[klass] * crossing.credit / 300, zoneBase) : 0;
  const zone = zoneBase == null ? null : zoneBase - credit;
  const total = toll == null || zone == null || !passenger ? null : toll + zone;
  const lines = [];
  if (toll) lines.push({ label: `${crossing.agency} crossing toll`, cents: toll });
  if (entersZone && zoneBase) lines.push({ label: `Congestion Relief Zone (${period.label.toLowerCase()})`, cents: zoneBase });
  if (credit) lines.push({ label: 'Peak crossing credit', cents: -credit });
  return {
    crossingId: crossing.id,
    pricedAt: when,
    zoneBase,
    supported,
    period: period.key,
    periodLabel: period.label,
    tollPeriodLabel: crossing.agency === 'Port Authority' ? (paPeak ? 'Port Authority peak toll' : 'Port Authority off-peak toll') : 'Facility toll',
    toll,
    zone,
    credit,
    total,
    entersZone,
    lines,
    source: crossing.agency === 'NYC DOT' ? 'https://www.nyc.gov/html/dot/html/infrastructure/bridges.shtml'
      : pa ? (newRates ? 'https://www.panynj.gov/bridges-tunnels/en/tolls/2027-tolls.html' : 'https://www.panynj.gov/bridges-tunnels/en/tolls.html')
      : 'https://www.mta.info/fares-tolls/tolls/vehicle-types',
  };
}

function routeEligibility(crossing, vehicle = {}) {
  const type = String(vehicle.type || 'car');
  const commercialVehicle = ['small-truck', 'small-commercial', 'large-truck', 'bus'].includes(type);
  if (commercialVehicle && crossing.commercial === false) {
    return { state: 'PROHIBITED', reason: 'Commercial vehicles require a validated truck route and are not evaluated on this city bridge.' };
  }
  if (commercialVehicle && crossing.commercial === 'review') {
    return { state: 'REVIEW', reason: 'Commercial-vehicle access depends on the bridge roadway and posted restrictions; verify the official truck route.' };
  }
  const height = number(vehicle.heightFt);
  if (height != null && height > 13.5 && ['lincoln', 'holland'].includes(crossing.id)) {
    return { state: 'REVIEW', reason: 'Vehicle height requires official facility confirmation.' };
  }
  return { state: 'ELIGIBLE', reason: 'No engine-level prohibition found; verify posted signs and the complete approach route.' };
}

function buildSnapshot(input = {}) {
  const vehicle = input.vehicle || { type: 'car' };
  const destinationZone = input.destinationZone !== false;
  const travelAt = nycClock(input.travelAt).stamp;
  const costs = CROSSINGS.map(crossing => ({
    crossing,
    cost: chargeFor(crossing, { ...input, travelAt, vehicle, destinationZone }),
    eligibility: routeEligibility(crossing, vehicle),
  }));
  const traffic = input.traffic && Array.isArray(input.traffic.routes)
    ? input.traffic
    : { state: 'UNAVAILABLE', reason: 'Live crossing conditions are not configured. No ETA is fabricated.', routes: [], comparable: false };

  const incidentLayer = input.ny511 || { state: 'AWAITING_FIRST_POLL', crossings: {} };
  const incidentCrossings = incidentLayer.crossings || {};
  const routes = costs.map(item => {
    const live = traffic.routes.find(r => r.crossingId === item.crossing.id);
    const report = incidentCrossings[item.crossing.id] || {};
    const eventCount = Number(report.incidentCount) || 0;
    const signCount = Number(report.signCount) || 0;
    const signs = Array.isArray(report.signs) ? report.signs : [];
    const signWarnings = signs.filter(s => /clos|delay|incident|crash|accident|slow|block|lane|roadwork|construction|work zone/i.test(s.message || '')).length;
    const maxPenaltyAge = 20 * 60 * 1000;
    const eventAge = Date.now() - Date.parse(incidentLayer.events?.updatedAt || '');
    const signAge = Date.now() - Date.parse(incidentLayer.signs?.updatedAt || '');
    const eventPenalty = Number.isFinite(eventAge) && eventAge >= 0 && eventAge <= maxPenaltyAge ? Number(report.penaltyPoints) || 0 : 0;
    const signPenalty = Number.isFinite(signAge) && signAge >= 0 && signAge <= maxPenaltyAge ? signWarnings * 2 : 0;
    const disruptionPenaltyPoints = Math.min(40, eventPenalty + signPenalty);
    return {
      id: item.crossing.id,
      name: item.crossing.name,
      corridor: item.crossing.corridor,
      cost: item.cost,
      eligibility: item.eligibility,
      etaMinutes: number(live?.etaMinutes),
      baselineMinutes: number(live?.baselineMinutes),
      delayMinutes: number(live?.delayMinutes),
      baselineKind: live?.baselineKind || null,
      baselineSamples: number(live?.baselineSamples),
      baselineSource: live?.baselineSource || null,
      speedMph: number(live?.speedMph),
      historicalSpeedMph: number(live?.historicalSpeedMph),
      trafficClass: live?.trafficClass || null,
      etaState: live ? 'LIVE' : 'UNAVAILABLE',
      etaScope: live?.scope || null,
      reportedAt: live?.reportedAt || null,
      approach: live?.approach || null,
      lane: live?.lane || null,
      incident: live?.incident || null,
      direction: live?.direction || null,
      probeDistanceMeters: number(live?.mapboxDistanceMeters),
      trafficSource: live?.source || null,
      trafficSourceName: live?.sourceName || null,
      trafficPending: live ? null : (item.crossing.trafficPending || null),
      // Advisory ranking points, NOT measured extra minutes or a closure veto.
      disruptionPenaltyPoints,
      disruption: { incidentCount: eventCount, signCount, events: Array.isArray(report.events) ? report.events : [], signs },
      cameraUrl: item.crossing.cameraUrl,
    };
  });

  const eligible = routes.filter(r => r.eligibility.state === 'ELIGIBLE');
  const comparable = traffic.comparable === true;
  const fastest = comparable
    ? eligible.filter(r => r.etaMinutes != null).sort((a, b) => a.etaMinutes - b.etaMinutes)[0] || null
    : null;
  // Only rank measured ETAs when a provider certifies comparable routes. The 511NY
  // advisory is a penalty within that eligible set, never a substitute for time.
  const preferred = comparable
    ? eligible.filter(r => r.etaMinutes != null)
      .sort((a, b) => (a.etaMinutes + a.disruptionPenaltyPoints * 0.5) - (b.etaMinutes + b.disruptionPenaltyPoints * 0.5))[0] || null
    : null;

  return {
    generatedAt: new Date().toISOString(),
    query: { payment: input.payment || 'ny-ezpass', destinationZone, vehicle: vehicle.type, travelAt },
    trafficState: traffic.state || 'UNAVAILABLE',
    trafficReason: traffic.reason || null,
    baselineState: traffic.baselineState || null,
    baselineReason: traffic.baselineReason || null,
    baselineCount: number(traffic.baselineCount) || 0,
    baselineSource: traffic.baselineSource || null,
    mapboxState: traffic.mapboxState || null,
    mapboxReason: traffic.mapboxReason || null,
    mapboxCount: number(traffic.mapboxCount) || 0,
    recommendationState: traffic.routes?.length ? 'LIVE_CROSSING_CONDITIONS' : 'COST_ONLY',
    routes,
    fastest,
    preferred,
    ny511: {
      state: incidentLayer.state || 'AWAITING_FIRST_POLL',
      updatedAt: incidentLayer.updatedAt || null,
      eventsUpdatedAt: incidentLayer.events?.updatedAt || null,
      signsUpdatedAt: incidentLayer.signs?.updatedAt || null,
      source: '511NY TMDD 3.0 roadway events and variable message signs',
    },
    lowestToll: eligible.filter(r => r.cost.total != null).sort((a, b) => a.cost.total - b.cost.total || a.disruptionPenaltyPoints - b.disruptionPenaltyPoints)[0] || null,
    sources: {
      congestion: 'https://www.mta.info/fares-tolls/tolls/congestion-relief-zone/about',
      mta: 'https://www.mta.info/fares-tolls/tolls/vehicle-types',
      portAuthority: 'https://www.panynj.gov/bridges-tunnels/en/tolls.html',
      nycdotTraffic: 'https://linkdata.nyctmc.org/data/LinkSpeedQuery.txt',
      nycdotHistory: 'https://data.cityofnewyork.us/resource/i4gi-tjb9.json',
      mapbox: 'https://docs.mapbox.com/api/navigation/directions/',
      traffic: traffic.source || null,
    },
  };
}

module.exports = { CROSSINGS, ZONE, buildSnapshot, chargeFor, periodFor, portAuthorityPeakFor, routeEligibility, vehicleClass };
