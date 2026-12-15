'use strict';
// Snow Day Calculator engine.
//
// Estimates the chance that schools near a U.S. point close (or delay) on the
// next school morning, from free government data only:
// - NWS gridpoint forecast: snowfall, ice accumulation, apparent temperature
//   and wind chill, hour by hour (api.weather.gov, public domain)
// - NWS active alerts for the point (winter storm, ice storm, blizzard, cold)
// - NOAA station history through ACIS: the area's normal seasonal snowfall,
//   which sets how much snow it takes to close schools there
//
// This is a transparent rule model, not a trained one. It has not been checked
// against a record of past school closings, and the page says so. Every factor
// that moves the number is returned so the visitor can see why.

const g = require('./gov-weather.cjs');

const HOUR = g.HOUR;
const MODEL_VERSION = 'snow-day-v1';

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function round1(v) { return finite(v) ? Math.round(v * 10) / 10 : null; }
function round2(v) { return finite(v) ? Math.round(v * 100) / 100 : null; }
function logistic(x) { return 1 / (1 + Math.exp(-x)); }

// ---------- the school morning being judged ----------
// Before 7 a.m. on a weekday the answer is about this morning; otherwise the
// next weekday. Weekends roll to Monday.
function weekdayOf(date) { return new Date(date + 'T12:00:00Z').getUTCDay(); }
function targetMorning(nowMs, tz) {
  const today = g.localDate(nowMs, tz);
  const hour = g.localHour(nowMs, tz);
  let date = (hour < 7 && weekdayOf(today) >= 1 && weekdayOf(today) <= 5) ? today : g.addDays(today, 1);
  while (weekdayOf(date) === 0 || weekdayOf(date) === 6) date = g.addDays(date, 1);
  return date;
}
// Most U.S. districts are on winter break from about Dec 22 through Jan 1.
function likelyBreak(date) {
  const md = date.slice(5);
  return md >= '12-22' || md <= '01-01';
}

// Absolute ms for a local wall-clock hour on a date in tz.
function localMs(date, hour, tz) {
  let guess = Date.parse(date + 'T' + String(hour).padStart(2, '0') + ':00:00Z');
  for (let i = 0; i < 3; i++) {
    const p = g.localStamp(guess, tz);
    const shown = Date.parse(p + ':00Z');
    const want = Date.parse(date + 'T' + String(hour).padStart(2, '0') + ':00:00Z');
    guess += want - shown;
  }
  return guess;
}

// ---------- local snow tolerance ----------
// How much snow it takes to close schools tracks how much snow a place normally
// gets: an inch can close Atlanta, Buffalo plows through half a foot.
function closingThresholdInches(normalSeasonalIn) {
  if (!finite(normalSeasonalIn)) return 4;
  return round1(clamp(1.5 + normalSeasonalIn / 12, 1.5, 12));
}
// The wind chill that closes schools is colder where winters are colder.
function coldThresholdF(normalSeasonalIn) {
  if (!finite(normalSeasonalIn)) return -15;
  return Math.round(clamp(10 - normalSeasonalIn * 0.6, -25, 10));
}

// ---------- factor probabilities ----------
function snowChance(inches, threshold) {
  if (!finite(inches) || inches <= 0.05) return 0;
  return logistic(4 * (inches / threshold - 1));
}
function iceChance(iceIn) {
  if (!finite(iceIn) || iceIn < 0.01) return 0;
  if (iceIn >= 0.25) return 0.85;
  if (iceIn >= 0.1) return 0.6;
  if (iceIn >= 0.03) return 0.3;
  return 0.12;
}
function coldChance(minChillF, threshold) {
  if (!finite(minChillF)) return 0;
  if (minChillF <= threshold - 10) return 0.9;
  if (minChillF <= threshold) return 0.7;
  if (minChillF <= threshold + 5) return 0.25;
  return 0;
}
const ALERT_FLOORS = [
  [/blizzard warning/i, 0.85],
  [/ice storm warning/i, 0.85],
  [/winter storm warning/i, 0.6],
  [/(extreme cold|wind chill) warning/i, 0.55],
  [/(cold weather|wind chill) advisory/i, 0.15],
  [/winter weather advisory|freezing rain advisory/i, 0.2],
  [/winter storm watch/i, 0.2]
];
function alertFloor(alerts) {
  let floor = 0, by = null;
  for (const a of alerts || []) {
    for (const [re, f] of ALERT_FLOORS) if (re.test(a.event || '') && f > floor) { floor = f; by = a.event; }
  }
  return {floor, by};
}

function band(p) {
  if (p >= 80) return {key: 'very-likely', label: 'A snow day is very likely'};
  if (p >= 55) return {key: 'likely', label: 'A snow day is likely'};
  if (p >= 30) return {key: 'possible', label: 'A snow day is possible'};
  if (p >= 12) return {key: 'unlikely', label: 'A snow day is unlikely'};
  return {key: 'very-unlikely', label: 'School is very likely on'};
}

// Pure model: inputs to answer. Exported for tests.
function score(inputs) {
  const {overnightSnowIn = 0, dayBeforeSnowIn = 0, iceIn = 0, minChillF = null, alerts = [], normalSeasonalIn = null, date} = inputs;
  const threshold = closingThresholdInches(normalSeasonalIn);
  const cold = coldThresholdF(normalSeasonalIn);
  const effectiveSnow = (finite(overnightSnowIn) ? overnightSnowIn : 0) + 0.5 * (finite(dayBeforeSnowIn) ? dayBeforeSnowIn : 0);
  const parts = [
    {id: 'snow', p: snowChance(effectiveSnow, threshold)},
    {id: 'ice', p: iceChance(iceIn)},
    {id: 'cold', p: coldChance(minChillF, cold)}
  ].sort((a, b) => b.p - a.p);
  let p = 1 - (1 - parts[0].p) * (1 - 0.5 * parts[1].p);
  const alert = alertFloor(alerts);
  if (alert.floor > p) p = alert.floor;
  const percent = Math.round(clamp(p * 100, 2, 97) / 5) * 5 || 2;
  const ratio = threshold ? effectiveSnow / threshold : 0;
  const delayMoreLikely = percent >= 15 && percent < 60 && (ratio >= 0.35 || (finite(minChillF) && minChillF <= cold + 8));
  return {
    percent: clamp(percent, 2, 97),
    band: band(percent),
    delayMoreLikely,
    onBreak: date ? likelyBreak(date) : false,
    threshold: {snowInches: threshold, windChillF: cold},
    effectiveSnowInches: round1(effectiveSnow),
    drivers: parts.filter(x => x.p >= 0.05).map(x => x.id),
    alertFloor: alert.by
  };
}

// ---------- data collection ----------
function sumBetween(map, fromMs, toMs) {
  let total = 0, any = false;
  for (const [t, v] of map) if (t >= fromMs && t < toMs && finite(v)) { total += v; any = true; }
  return any ? total : null;
}
function minBetween(map, fromMs, toMs) {
  let m = null;
  for (const [t, v] of map) if (t >= fromMs && t < toMs && finite(v)) m = m === null ? v : Math.min(m, v);
  return m;
}

async function stateWinterAlerts(state, opts = {}) {
  const json = await g.getJson(g.NWS + '/alerts/active?area=' + encodeURIComponent(state), {fetchFn: opts.fetchFn, timeout: 8000});
  return ((json && json.features) || []).map(f => f && f.properties || {}).filter(p => /winter|snow|ice|blizzard|cold|chill|freez/i.test(p.event || '')).map(p => ({
    event: String(p.event || '').slice(0, 80),
    onset: p.onset || p.effective || null,
    ends: p.ends || p.expires || null,
    headline: String(p.headline || '').slice(0, 200),
    zones: ((p.geocode && p.geocode.UGC) || []).filter(z => /^[A-Z]{2}[CZ]\d{3}$/.test(z))
  }));
}

// Many towns in one state: one alert call for the state, bounded concurrency for
// forecasts, and a deadline so one slow grid cannot run the function out.
async function snowDayMany(towns, state, {now = Date.now(), fetchFn, concurrency = 8, deadlineMs = 22000} = {}) {
  let stateAlerts = [], alertsOk = true;
  try { stateAlerts = await stateWinterAlerts(state, {fetchFn}); } catch (e) { alertsOk = false; }
  const rows = await g.mapLimit(towns, concurrency, async t => {
    const r = await snowDay(t.lat, t.lon, {now, fetchFn, stateAlerts: alertsOk ? stateAlerts : null});
    return {name: t.name, region: t.region, schoolMorning: r.schoolMorning, percent: r.estimate.percent, band: r.estimate.band,
      delayMoreLikely: r.estimate.delayMoreLikely, onBreak: r.estimate.onBreak, drivers: r.estimate.drivers, alertFloor: r.estimate.alertFloor,
      overnightSnowInches: r.inputs.overnightSnowInches, iceInches: r.inputs.iceInches, coldestMorningWindChillF: r.inputs.coldestMorningWindChillF,
      thresholdInches: r.estimate.threshold.snowInches, alerts: r.inputs.alerts.map(a => a.event), forecastUpdated: r.forecastUpdated};
  }, {deadlineMs});
  const towns_ = rows.map((r, i) => r && r.status === 'fulfilled' ? r.value : {name: towns[i].name, region: towns[i].region, unavailable: true});
  return {state, alertsAvailable: alertsOk, towns: towns_};
}

async function activeAlerts(lat, lon, opts = {}) {
  const json = await g.getJson(g.NWS + '/alerts/active?point=' + (+lat).toFixed(4) + ',' + (+lon).toFixed(4), {fetchFn: opts.fetchFn, timeout: 6000});
  return ((json && json.features) || []).map(f => f && f.properties || {}).filter(p => /winter|snow|ice|blizzard|cold|chill|freez/i.test(p.event || '')).map(p => ({
    event: String(p.event || '').slice(0, 80),
    onset: p.onset || p.effective || null,
    ends: p.ends || p.expires || null,
    headline: String(p.headline || '').slice(0, 200)
  }));
}

// Normal seasonal snowfall (July to June) at the nearest long-record NOAA station,
// from the table built offline by scripts/build-snow-day-climate.mjs.
const CLIMATE = require('../data/snow-day/normal-snow.json');
function normalSeasonalSnow(lat, lon) {
  let best = null;
  for (const st of CLIMATE.stations) {
    const d = g.km(lat, lon, st.lat, st.lon);
    if (!best || d < best.km) best = {km: d, st};
  }
  if (!best || best.km > 400) return {inches: null, station: null};
  return {inches: best.st.normalInches,
    station: {name: best.st.name, sid: best.st.sid, km: Math.round(best.km), seasons: best.st.seasons}};
}

async function snowDay(lat, lon, {now = Date.now(), fetchFn, stateAlerts = null} = {}) {
  const opts = {fetchFn, now};
  const [gridR, alertsR] = await Promise.allSettled([
    g.grid(lat, lon, opts),
    stateAlerts ? Promise.resolve(null) : activeAlerts(lat, lon, opts)
  ]);
  if (stateAlerts && gridR.status === 'fulfilled') {
    const zones = new Set(gridR.value.info.zones || []);
    alertsR.value = stateAlerts.filter(a => (a.zones || []).some(z => zones.has(z)));
  }
  const normal = normalSeasonalSnow(+lat, +lon);
  if (gridR.status !== 'fulfilled') throw new Error('FORECAST_UNAVAILABLE');
  const {info, props} = gridR.value;
  const tz = info.timeZone || g.TZ;
  const date = targetMorning(now, tz);
  const prev = g.addDays(date, -1);
  const eveningStart = localMs(prev, 18, tz), morningEnd = localMs(date, 8, tz);
  const dayBeforeStart = localMs(prev, 8, tz);
  const busStart = localMs(date, 5, tz);
  const snow = g.expand(props.snowfallAmount, toInches, true);
  const ice = g.expand(props.iceAccumulation, toInches, true);
  const chill = g.expand(props.windChill && props.windChill.values && props.windChill.values.length ? props.windChill : props.apparentTemperature, toF);
  const covered = Math.max(...[...snow.keys()]) >= morningEnd - HOUR;
  const overnight = sumBetween(snow, eveningStart, morningEnd);
  const dayBefore = sumBetween(snow, Math.max(dayBeforeStart, now - 2 * HOUR), eveningStart);
  const iceIn = sumBetween(ice, eveningStart, morningEnd);
  const minChill = minBetween(chill, busStart, morningEnd);
  const alerts = alertsR.status === 'fulfilled' ? alertsR.value.filter(a => {
    const on = Date.parse(a.onset || ''), end = Date.parse(a.ends || '');
    return (!Number.isFinite(end) || end > eveningStart) && (!Number.isFinite(on) || on < morningEnd);
  }) : [];
  const result = score({overnightSnowIn: overnight || 0, dayBeforeSnowIn: dayBefore || 0, iceIn: iceIn || 0, minChillF: minChill,
    alerts, normalSeasonalIn: normal.inches, date});
  return {
    model: MODEL_VERSION,
    location: {latitude: round2(+lat), longitude: round2(+lon), timeZone: tz, office: info.office},
    schoolMorning: date,
    forecastUpdated: props.updateTime || null,
    forecastCoversMorning: covered,
    inputs: {
      overnightSnowInches: round1(overnight || 0),
      snowBeforeEveningInches: round1(dayBefore || 0),
      iceInches: round2(iceIn || 0),
      coldestMorningWindChillF: finite(minChill) ? Math.round(minChill) : null,
      normalSeasonalSnowInches: normal.inches,
      climateStation: normal.station,
      alerts
    },
    estimate: result,
    degraded: alertsR.status !== 'fulfilled' || normal.inches === null || !covered,
    sources: {nws: g.SOURCES.nws, acis: g.SOURCES.acis,
      forecastPage: 'https://forecast.weather.gov/MapClick.php?lat=' + (+lat).toFixed(4) + '&lon=' + (+lon).toFixed(4)}
  };
}

function toInches(value, unit) {
  if (!finite(value)) return null;
  if (/mm/.test(unit)) return value / 25.4;
  if (/cm/.test(unit)) return value / 2.54;
  if (/(?:^|:)m$/.test(unit)) return value * 39.37;
  return value;
}
function toF(value, unit) {
  if (!finite(value)) return null;
  return /degc|celsius/i.test(unit) ? value * 9 / 5 + 32 : value;
}

module.exports = {MODEL_VERSION, snowDay, snowDayMany, stateWinterAlerts, score, targetMorning, likelyBreak, closingThresholdInches, coldThresholdF,
  snowChance, iceChance, coldChance, alertFloor, band, localMs, normalSeasonalSnow, activeAlerts};
