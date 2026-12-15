'use strict';
// Free U.S. government weather for hub tools that used the Open-Meteo free API.
// Open-Meteo's free tier is for non-commercial sites, and these pages carry ads,
// so every reading here comes from sources that allow any use:
// - NWS api.weather.gov gridpoint forecasts and station observations (public domain)
// - NOAA Regional Climate Centers' ACIS (data.rcc-acis.org), daily station and
//   NRCC gridded climate data, free with no key
// - Sunrise and sunset computed locally with the NOAA solar equations
// No API key, no new route, no new scheduled job.

const NWS = 'https://api.weather.gov';
const ACIS = 'https://data.rcc-acis.org';
const UA = 'ChrisIzworski outdoor tools (https://chrisizworski.com/)';
const HOUR = 3600000;
const DAY = 86400000;
const TZ = 'America/Detroit';
const HOSTS = new Set(['api.weather.gov', 'data.rcc-acis.org']);
const pointCache = new Map();
const stationCache = new Map();

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function round1(v) { return finite(v) ? Math.round(v * 10) / 10 : null; }

async function getJson(url, {fetchFn = fetch, timeout = 8000} = {}) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !HOSTS.has(u.hostname)) throw new Error('UNTRUSTED_SOURCE');
  const res = await fetchFn(u.href, {
    headers: {Accept: 'application/geo+json, application/json', 'User-Agent': UA},
    signal: AbortSignal.timeout(timeout)
  });
  if (!res || !res.ok) throw new Error('UPSTREAM_' + (res && res.status || 'ERROR'));
  return res.json();
}

// Run fn over items with at most `limit` in flight; never rejects, returns settled rows.
// With deadlineMs, it returns when that budget is spent, keeping every row that
// finished and marking the rest rejected, so one slow upstream cannot run a
// function past its time limit.
async function mapLimit(items, limit, fn, {deadlineMs = null} = {}) {
  const out = new Array(items.length);
  let next = 0, expired = false;
  async function worker() {
    while (next < items.length && !expired) {
      const i = next++;
      try { const value = await fn(items[i], i); if (!out[i]) out[i] = {status: 'fulfilled', value}; }
      catch (reason) { if (!out[i]) out[i] = {status: 'rejected', reason}; }
    }
  }
  const all = Promise.all(Array.from({length: Math.min(limit, items.length)}, worker));
  if (deadlineMs == null) { await all; return out; }
  let timer;
  await Promise.race([all, new Promise(resolve => { timer = setTimeout(resolve, deadlineMs); })]);
  clearTimeout(timer);
  expired = true;
  for (let i = 0; i < items.length; i++) if (!out[i]) out[i] = {status: 'rejected', reason: new Error('DEADLINE')};
  return out.slice();
}

function withDeadline(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('DEADLINE')), ms); })
  ]).finally(() => clearTimeout(timer));
}

// ---------- units ----------
function unitOf(series) { return String(series && (series.uom || series.unitCode) || '').toLowerCase(); }
function toF(value, unit) {
  if (!finite(value)) return null;
  if (unit.includes('degc')) return value * 9 / 5 + 32;
  if (unit.includes('degf')) return value;
  return null;
}
function toMph(value, unit) {
  if (!finite(value) || value < 0) return null;
  if (unit.includes('km_h')) return value * 0.621371;
  if (unit.includes('m_s')) return value * 2.23694;
  if (unit.includes('kt') || unit.includes('knot')) return value * 1.15078;
  if (unit.includes('mph') || unit.includes('mi_h')) return value;
  return null;
}
function toInches(value, unit) {
  if (!finite(value) || value < 0) return null;
  if (unit.endsWith(':mm') || unit === 'mm') return value / 25.4;
  if (unit.endsWith(':m') || unit === 'm') return value * 39.3701;
  if (unit.endsWith(':cm')) return value / 2.54;
  if (unit.includes('in')) return value;
  return null;
}
function toPercent(value, unit) {
  if (!finite(value) || value < 0 || value > 100) return null;
  return unit.includes('percent') || unit === '' ? value : null;
}
function toDegrees(value, unit) {
  if (!finite(value) || value < 0 || value > 360) return null;
  return unit.includes('degree') || unit === '' ? value : null;
}

// ---------- NWS gridpoints ----------
function parseDuration(text) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(text || ''));
  if (!m) return 0;
  return (+(m[1] || 0)) * DAY + (+(m[2] || 0)) * HOUR + (+(m[3] || 0)) * 60000 + (+(m[4] || 0)) * 1000;
}
function interval(validTime) {
  const [a, b] = String(validTime || '').split('/');
  const start = Date.parse(a), dur = parseDuration(b);
  return Number.isFinite(start) && dur > 0 ? {start, end: start + dur} : null;
}
// Expand an NWS layer into hour-start -> value. Accumulations (QPF) are spread
// evenly across the hours of their interval, so a 6-hour total is not counted six times.
function expand(series, convert, accumulate = false) {
  const out = new Map();
  const unit = unitOf(series);
  for (const row of (series && series.values) || []) {
    const span = interval(row && row.validTime);
    if (!span) continue;
    const value = convert(row.value, unit);
    if (value === null || value === undefined) continue;
    const first = Math.floor(span.start / HOUR) * HOUR;
    const n = Math.max(1, Math.round((span.end - first) / HOUR));
    for (let i = 0; i < n; i++) out.set(first + i * HOUR, accumulate && finite(value) ? value / n : value);
  }
  return out;
}

function pointKey(lat, lon) { return (+lat).toFixed(4) + ',' + (+lon).toFixed(4); }
async function point(lat, lon, {fetchFn = fetch, now = Date.now()} = {}) {
  const key = pointKey(lat, lon);
  const hit = pointCache.get(key);
  if (hit && now - hit.at < 12 * HOUR) return hit.info;
  const p = (await getJson(NWS + '/points/' + key, {fetchFn, timeout: 6000})).properties || {};
  const grid = String(p.forecastGridData || '');
  const stations = String(p.observationStations || '');
  if (!/^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3}\/\d+,\d+$/.test(grid)) throw new Error('NO_GRID_ENDPOINT');
  const info = {
    office: p.gridId || p.cwa || null,
    timeZone: typeof p.timeZone === 'string' ? p.timeZone : null,
    zones: [p.forecastZone, p.county, p.fireWeatherZone].map(u => String(u || '').split('/').pop()).filter(z => /^[A-Z]{2}[CZ]\d{3}$/.test(z)),
    gridX: p.gridX, gridY: p.gridY,
    forecastGridData: grid,
    observationStations: /^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3}\/\d+,\d+\/stations$/.test(stations) ? stations : null
  };
  pointCache.set(key, {at: now, info});
  return info;
}

async function grid(lat, lon, opts = {}) {
  const info = await point(lat, lon, opts);
  const json = await getJson(info.forecastGridData, {fetchFn: opts.fetchFn, timeout: opts.timeout || 9000});
  const props = json && json.properties;
  if (!props || !props.temperature) throw new Error('GRID_INCOMPLETE');
  const updated = Date.parse(props.updateTime || '');
  const now = opts.now || Date.now();
  if (!Number.isFinite(updated) || now - updated > 18 * HOUR || updated > now + HOUR) throw new Error('GRID_STALE');
  return {info, props};
}

// ---------- weather codes ----------
// WMO-style codes (the numbering the tools' pages already label) derived from the
// NWS weather grid and sky cover. Slight-chance and isolated mentions are ignored,
// so a 20% chance of a shower does not label the hour "Rain".
const IGNORED_COVERAGE = new Set(['slight_chance', 'isolated']);
function codeFromWeather(list) {
  let code = null;
  for (const w of Array.isArray(list) ? list : []) {
    if (!w || !w.weather || IGNORED_COVERAGE.has(w.coverage)) continue;
    const heavy = w.intensity === 'heavy';
    const light = w.intensity === 'light' || w.intensity === 'very_light';
    let c = null;
    switch (w.weather) {
      case 'thunderstorms': c = 95; break;
      case 'hail': c = 96; break;
      case 'freezing_rain': c = heavy ? 67 : 66; break;
      case 'freezing_drizzle': c = heavy ? 57 : 56; break;
      case 'snow_showers': c = heavy ? 86 : 85; break;
      case 'snow': c = heavy ? 75 : light ? 71 : 73; break;
      case 'sleet': c = 77; break;
      case 'rain_showers': c = heavy ? 82 : light ? 80 : 81; break;
      case 'rain': c = heavy ? 65 : light ? 61 : 63; break;
      case 'drizzle': c = heavy ? 55 : light ? 51 : 53; break;
      case 'freezing_fog': c = 48; break;
      case 'fog': c = 45; break;
      default: c = null;
    }
    if (c !== null && (code === null || c > code)) code = c;
  }
  return code;
}
function codeFromSky(sky) {
  if (!finite(sky)) return null;
  return sky <= 12 ? 0 : sky <= 37 ? 1 : sky <= 62 ? 2 : 3;
}

// ---------- local time ----------
const dayFmt = new Map();
function fmt(tz) {
  if (!dayFmt.has(tz)) dayFmt.set(tz, new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}));
  return dayFmt.get(tz);
}
function parts(ms, tz) {
  return Object.fromEntries(fmt(tz).formatToParts(new Date(ms)).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
}
function localDate(ms, tz = TZ) { const p = parts(ms, tz); return p.year + '-' + p.month + '-' + p.day; }
function localStamp(ms, tz = TZ) { const p = parts(ms, tz); return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute; }
function localHour(ms, tz = TZ) { return +parts(ms, tz).hour; }
function addDays(date, n) { return new Date(Date.parse(date + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10); }

// ---------- sun ----------
// Sunrise equation from NOAA's solar position formulas (about a minute of accuracy).
function sunTimes(date, lat, lon) {
  const rad = Math.PI / 180;
  const jd0 = Date.parse(date + 'T00:00:00Z') / DAY + 2440587.5;
  const n = Math.ceil(jd0 - 2451545.0 + 0.0008);
  const jStar = n - lon / 360;
  const M = ((357.5291 + 0.98560028 * jStar) % 360 + 360) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const lambda = ((M + C + 180 + 102.9372) % 360 + 360) % 360;
  const transit = 2451545.0 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * lambda * rad);
  const decl = Math.asin(Math.sin(lambda * rad) * Math.sin(23.4397 * rad));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (!(cosH >= -1 && cosH <= 1)) return {sunrise: null, sunset: null};
  const H = Math.acos(cosH) / rad;
  const toMs = j => Math.round((j - 2440587.5) * DAY);
  return {sunrise: toMs(transit - H / 360), sunset: toMs(transit + H / 360)};
}

// ---------- hourly and daily from a grid ----------
function hourlyFromGrid(props, fromMs, toMs) {
  const temp = expand(props.temperature, toF);
  const apparent = expand(props.apparentTemperature, toF);
  const wind = expand(props.windSpeed, toMph);
  const dir = expand(props.windDirection, toDegrees);
  const gust = expand(props.windGust, toMph);
  const pop = expand(props.probabilityOfPrecipitation, toPercent);
  const qpf = expand(props.quantitativePrecipitation, toInches, true);
  const sky = expand(props.skyCover, toPercent);
  const wx = expand(props.weather, v => (Array.isArray(v) ? v : null));
  const hours = [];
  for (let t = Math.floor(fromMs / HOUR) * HOUR; t <= toMs; t += HOUR) {
    if (!temp.has(t)) continue;
    const s = sky.has(t) ? sky.get(t) : null;
    const fromWx = codeFromWeather(wx.get(t));
    hours.push({
      t, tempF: round1(temp.get(t)), apparentF: apparent.has(t) ? round1(apparent.get(t)) : null,
      windMph: wind.has(t) ? round1(wind.get(t)) : null, dirDeg: dir.has(t) ? dir.get(t) : null,
      gustMph: gust.has(t) ? round1(gust.get(t)) : null, pop: pop.has(t) ? pop.get(t) : null,
      precipIn: qpf.has(t) ? Math.round(qpf.get(t) * 1000) / 1000 : null, sky: s,
      code: fromWx !== null ? fromWx : codeFromSky(s)
    });
  }
  return hours;
}

function periodValues(series, convert, tz, byEnd) {
  const out = new Map();
  const unit = unitOf(series);
  for (const row of (series && series.values) || []) {
    const span = interval(row && row.validTime);
    const v = span ? convert(row.value, unit) : null;
    if (!span || v === null) continue;
    out.set(localDate(byEnd ? span.end - 1 : span.start, tz), v);
  }
  return out;
}

// One row per local date. NWS's own daytime high and overnight low periods are
// used where the grid still carries them; otherwise a value is derived from the
// hours only when they cover the afternoon (highs) or the early morning (lows),
// and is left empty rather than guessed from a partial day.
function dailyFromGrid(props, hours, dates, {lat, lon, tz = TZ} = {}) {
  const highs = periodValues(props.maxTemperature, toF, tz, false);
  const lows = periodValues(props.minTemperature, toF, tz, true);
  return dates.map(date => {
    const hs = hours.filter(h => localDate(h.t, tz) === date);
    const at = h => localHour(h.t, tz);
    const afternoon = hs.filter(h => at(h) >= 12 && at(h) <= 17);
    const early = hs.filter(h => at(h) >= 3 && at(h) <= 8);
    const vals = (rows, k) => rows.map(h => h[k]).filter(finite);
    const hi = highs.has(date) ? highs.get(date) : (afternoon.length >= 4 ? Math.max(...vals(afternoon, 'tempF')) : null);
    const lo = lows.has(date) ? lows.get(date) : (early.length >= 4 ? Math.min(...vals(early, 'tempF')) : null);
    const pick = (k, f) => { const v = vals(hs, k); return v.length ? f(...v) : null; };
    const apparentHi = afternoon.length >= 4 ? (vals(afternoon, 'apparentF').length ? Math.max(...vals(afternoon, 'apparentF')) : null) : null;
    const skies = vals(hs, 'sky');
    const sun = sunTimes(date, lat, lon);
    return {
      date,
      hi: round1(hi), lo: round1(lo), apparentHi: round1(apparentHi),
      popMax: pick('pop', Math.max), gustMax: pick('gustMph', Math.max),
      code: pick('code', Math.max),
      cloudMean: skies.length ? Math.round(skies.reduce((a, b) => a + b, 0) / skies.length) : null,
      hoursCovered: hs.length,
      sunrise: sun.sunrise, sunset: sun.sunset
    };
  });
}

// ---------- NWS station observations ----------
function km(aLat, aLon, bLat, bLon) {
  const r = Math.PI / 180, dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
async function nearbyStations(lat, lon, opts = {}) {
  const info = await point(lat, lon, opts);
  if (!info.observationStations) throw new Error('NO_STATIONS');
  const now = opts.now || Date.now();
  const hit = stationCache.get(info.observationStations);
  if (hit && now - hit.at < 24 * HOUR) return hit.list;
  const json = await getJson(info.observationStations, {fetchFn: opts.fetchFn, timeout: 6000});
  const list = ((json && json.features) || []).map(f => {
    const id = String(f && f.properties && f.properties.stationIdentifier || '');
    const c = f && f.geometry && f.geometry.coordinates;
    if (!/^[A-Z0-9]{3,6}$/.test(id) || !Array.isArray(c) || !finite(c[0]) || !finite(c[1])) return null;
    return {id, name: String(f.properties.name || id).slice(0, 80), km: Math.round(km(lat, lon, c[1], c[0]) * 10) / 10};
  }).filter(Boolean).sort((a, b) => a.km - b.km);
  stationCache.set(info.observationStations, {at: now, list});
  return list;
}

function qcOk(o) { return o && finite(o.value) && o.qualityControl !== 'X'; }
// Hourly observations binned to the nearest hour mark; the reading closest to the
// mark wins when several (routine plus specials) land on the same hour.
function binObservations(features) {
  const best = new Map();
  for (const f of features || []) {
    const p = f && f.properties;
    const ts = Date.parse(p && p.timestamp || '');
    if (!Number.isFinite(ts)) continue;
    const t = Math.round(ts / HOUR) * HOUR;
    const off = Math.abs(ts - t);
    const prev = best.get(t);
    if (prev && prev.off <= off) continue;
    const u = k => unitOf(p[k]);
    best.set(t, {
      off,
      row: {
        t,
        windMph: qcOk(p.windSpeed) ? round1(toMph(p.windSpeed.value, u('windSpeed'))) : null,
        dirDeg: qcOk(p.windDirection) ? toDegrees(p.windDirection.value, u('windDirection')) : null,
        gustMph: qcOk(p.windGust) ? round1(toMph(p.windGust.value, u('windGust'))) : null,
        tempF: qcOk(p.temperature) ? round1(toF(p.temperature.value, u('temperature'))) : null,
        precipIn: qcOk(p.precipitationLastHour) ? toInches(p.precipitationLastHour.value, u('precipitationLastHour')) : null
      }
    });
  }
  return [...best.values()].map(x => x.row).sort((a, b) => a.t - b.t);
}

// Past hours of observed wind at the nearest NWS station that reports enough of
// them. Returns null when no station within maxKm covers minHours.
// With requireVector, an hour counts only when it has a speed and a direction
// (or is calm), hours without one are dropped rather than passed on as a speed
// with no direction, and the station's latest usable hour must be under two
// hours old. A strong wind of unknown direction must never read as no onshore wind.
function usableVector(r) { return r.windMph === 0 || (r.windMph !== null && r.dirDeg !== null); }
async function observedHourly(lat, lon, {hours = 72, minHours = 54, maxKm = 60, tries = 2, requireVector = false, ...opts} = {}) {
  const now = opts.now || Date.now();
  const stations = (await nearbyStations(lat, lon, opts)).filter(s => s.km <= maxKm).slice(0, tries);
  const start = new Date(now - (hours + 1) * HOUR).toISOString().slice(0, 19) + 'Z';
  for (const s of stations) {
    try {
      const json = await getJson(NWS + '/stations/' + s.id + '/observations?start=' + encodeURIComponent(start), {fetchFn: opts.fetchFn, timeout: 8000});
      let rows = binObservations(json && json.features).filter(r => r.t <= now + HOUR / 2 && r.t >= now - (hours + 1) * HOUR);
      if (requireVector) rows = rows.filter(usableVector);
      const withWind = rows.filter(usableVector);
      const latest = rows.length ? rows[rows.length - 1].t : -Infinity;
      if (withWind.length >= minHours && now - latest <= 2 * HOUR) return {station: s, rows};
    } catch { /* try the next nearest station */ }
  }
  return null;
}

// ---------- ACIS ----------
async function acis(endpoint, params, opts = {}) {
  const url = ACIS + '/' + endpoint + '?params=' + encodeURIComponent(JSON.stringify(params));
  const json = await getJson(url, {fetchFn: opts.fetchFn, timeout: opts.timeout || 9000});
  if (!json || json.error) throw new Error('ACIS_' + String(json && json.error || 'EMPTY').slice(0, 60));
  return json;
}
function acisNumber(v) {
  const s = String(Array.isArray(v) ? v[0] : v).trim();
  if (s === 'T') return 0;
  const n = parseFloat(s);
  return Number.isFinite(n) && n > -900 ? n : null;
}

// NRCC interpolated daily grid (ACIS grid 1, NOAA Northeast Regional Climate
// Center): area-average daily max and min temperature for one point.
async function gridDailyTemps(lat, lon, sdate, edate, opts = {}) {
  const json = await acis('GridData', {loc: (+lon).toFixed(4) + ',' + (+lat).toFixed(4), sdate, edate, grid: '1', elems: [{name: 'maxt'}, {name: 'mint'}]}, opts);
  const rows = Array.isArray(json.data) ? json.data : [];
  const out = new Map();
  for (const r of rows) {
    if (!Array.isArray(r) || !/^\d{4}-\d{2}-\d{2}$/.test(String(r[0]))) continue;
    const hi = acisNumber(r[1]), lo = acisNumber(r[2]);
    out.set(r[0], {hi: hi !== null && hi > -80 && hi < 130 ? hi : null, lo: lo !== null && lo > -80 && lo < 130 ? lo : null});
  }
  return out;
}

// Measured daily snow depth (inches) at reporting stations near a point.
async function stationSnowDepth(lat, lon, sdate, edate, {pad = 0.4, ...opts} = {}) {
  const bbox = [(+lon - pad * 1.4).toFixed(3), (+lat - pad).toFixed(3), (+lon + pad * 1.4).toFixed(3), (+lat + pad).toFixed(3)].join(',');
  const json = await acis('MultiStnData', {bbox, sdate, edate, elems: [{name: 'snwd'}], meta: ['name', 'll', 'sids']}, opts);
  const days = Math.round((Date.parse(edate) - Date.parse(sdate)) / DAY) + 1;
  return ((json && json.data) || []).map(s => {
    const ll = s && s.meta && s.meta.ll;
    if (!Array.isArray(ll) || !finite(ll[0]) || !finite(ll[1]) || !Array.isArray(s.data)) return null;
    const values = s.data.slice(0, days).map((row, i) => ({date: addDays(sdate, i), depthIn: acisNumber(row)}));
    return {name: String(s.meta.name || '').slice(0, 80), sid: String((s.meta.sids || [])[0] || '').split(' ')[0].slice(0, 20),
      km: Math.round(km(lat, lon, ll[1], ll[0]) * 10) / 10, values};
  }).filter(Boolean).sort((a, b) => a.km - b.km);
}

const SOURCES = Object.freeze({
  nws: 'https://www.weather.gov/documentation/services-web-api',
  acis: 'https://www.rcc-acis.org/',
  sun: 'https://gml.noaa.gov/grad/solcalc/'
});

module.exports = {
  NWS, ACIS, UA, TZ, HOUR, DAY, SOURCES,
  getJson, mapLimit, withDeadline, point, grid, nearbyStations, observedHourly, binObservations,
  expand, interval, parseDuration, hourlyFromGrid, dailyFromGrid, codeFromWeather, codeFromSky,
  sunTimes, localDate, localStamp, localHour, addDays, km,
  acis, acisNumber, gridDailyTemps, stationSnowDepth,
  _caches: {pointCache, stationCache}
};
