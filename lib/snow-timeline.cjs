'use strict';
// Snow Storm Timeline: when snow starts, when it is heaviest, when it ends and
// how much falls, for one U.S. point, from the NWS forecast grid; the odds of
// a big storm from the Weather Prediction Center; whether it is snowing now at
// the nearest station; and active NWS winter alerts. No key, no storage.
//
// The NWS grid gives snowfall in 6-hour blocks. Each block is spread across its
// hours in proportion to the hourly chance of precipitation where snow is in the
// hourly weather, so start and end times follow the forecast's own timing. The
// weights cover the whole block, so a block that started before now (or runs
// past the window) keeps only its own share for the hours shown.
const g = require('./gov-weather.cjs');
const wpc = require('./wpc-winter.cjs');

const MODEL_VERSION = 'snow-timeline-v1';
const HOUR = g.HOUR;
const HORIZON_H = 72;
const SNOWY = new Set(['snow', 'snow_showers', 'blowing_snow', 'snow_grains']);
const MIXED = {rain: 'rain', rain_showers: 'rain', drizzle: 'drizzle', freezing_rain: 'freezing rain', freezing_drizzle: 'freezing drizzle', sleet: 'sleet', ice_pellets: 'sleet'};
const WEAK = new Set(['slight_chance', 'isolated']);

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function round(v, d = 0) { if (!finite(v)) return null; const k = 10 ** d; return Math.round(v * k) / k; }

function toF(value, unit) { if (!finite(value)) return null; return /degc|celsius/i.test(unit) ? value * 9 / 5 + 32 : value; }
function toMph(value, unit) { if (!finite(value)) return null; return /km_h|km\/h/i.test(unit) ? value * 0.621371 : /m_s|m\/s/i.test(unit) ? value * 2.23694 : /kt|knot/i.test(unit) ? value * 1.15078 : value; }
function toInches(value, unit) { if (!finite(value)) return null; if (/mm/.test(unit)) return value / 25.4; if (/cm/.test(unit)) return value / 2.54; if (/(?:^|:)m$/.test(unit)) return value * 39.37; return value; }
// UTC ms for a local wall-clock hour on a local date in a time zone.
function localMs(date, hour, tz) {
  const want = Date.parse(date + 'T' + String(hour).padStart(2, '0') + ':00:00Z');
  let guess = want;
  for (let i = 0; i < 3; i++) guess += want - Date.parse(g.localStamp(guess, tz) + ':00Z');
  return guess;
}
const bi = {toF, toMph, toInches, localMs};

function snowyWeather(list) {
  let snow = false, likely = false, heavy = false;
  const mix = new Set();
  for (const w of Array.isArray(list) ? list : []) {
    if (!w || !w.weather) continue;
    if (SNOWY.has(w.weather)) {
      snow = true;
      if (!WEAK.has(w.coverage) && w.coverage !== 'chance') likely = true;
      if (w.intensity === 'heavy') heavy = true;
    } else if (MIXED[w.weather] && !WEAK.has(w.coverage)) mix.add(MIXED[w.weather]);
  }
  return {snow, likely, heavy, mix: [...mix]};
}

// Hourly rows with snowfall spread inside each NWS block by hourly snow chance.
function hourlyRows(props, fromMs, hours) {
  const u = (k) => String(props[k] && (props[k].uom || props[k].unitCode) || '');
  const temp = g.expand(props.temperature, (v) => bi.toF(v, u('temperature')));
  const pop = g.expand(props.probabilityOfPrecipitation, (v) => (finite(v) ? v : null));
  const gust = g.expand(props.windGust, (v) => bi.toMph(v, u('windGust')));
  const wx = g.expand(props.weather, (v) => (Array.isArray(v) ? v : null));
  const start = Math.floor(fromMs / HOUR) * HOUR, end = start + hours * HOUR;
  const weightAt = (t) => ((pop.has(t) ? pop.get(t) : 0) || 5) / 100 * (snowyWeather(wx.get(t)).snow ? 1 : 0.15);
  const rows = new Map();
  for (let t = start; t < end; t += HOUR) {
    if (!temp.has(t)) continue;
    rows.set(t, {t, tempF: temp.get(t), pop: pop.has(t) ? pop.get(t) : 0, gustMph: gust.has(t) ? gust.get(t) : null, w: snowyWeather(wx.get(t)), snowIn: 0});
  }
  for (const row of (props.snowfallAmount && props.snowfallAmount.values) || []) {
    const m = /^([^/]+)\/P(?:T(\d+)H|(\d+)DT?(\d+)?H?)$/.exec(String(row.validTime || ''));
    const s = Date.parse(m ? m[1] : '');
    const n = m ? (m[2] ? +m[2] : (+m[3] || 0) * 24 + (+m[4] || 0)) : 0;
    const total = bi.toInches(row.value, u('snowfallAmount'));
    if (!Number.isFinite(s) || !n || !(total > 0)) continue;
    const hrs = [];
    for (let i = 0; i < n; i++) hrs.push(Math.floor(s / HOUR) * HOUR + i * HOUR);
    if (hrs[n - 1] < start || hrs[0] >= end) continue;
    const weights = hrs.map(weightAt);
    const sum = weights.reduce((a, b) => a + b, 0);
    hrs.forEach((t, i) => { const r = rows.get(t); if (r) r.snowIn += sum > 0 ? total * weights[i] / sum : total / n; });
  }
  return [...rows.values()];
}

function isSnowHour(r) { return r.snowIn >= 0.05 || (r.w.snow && r.w.likely && r.pop >= 40); }

// Group snow hours into storms, allowing up to 3 dry hours inside one storm.
function findStorms(rows) {
  const storms = [];
  let cur = null, gap = 0;
  for (const r of rows) {
    if (isSnowHour(r)) {
      if (!cur) cur = {rows: []};
      cur.rows.push(r);
      gap = 0;
    } else if (cur) {
      gap++;
      if (gap > 3) { storms.push(cur); cur = null; gap = 0; } else cur.rows.push(r);
    }
  }
  if (cur) storms.push(cur);
  return storms.map((s) => {
    while (s.rows.length && !isSnowHour(s.rows[s.rows.length - 1])) s.rows.pop();
    return s;
  }).filter((s) => s.rows.length && (s.rows.reduce((a, r) => a + r.snowIn, 0) >= 0.1 || s.rows.filter(isSnowHour).length >= 3));
}

// Whether a storm that reaches the end of the window keeps going. Snow within
// 4 hours of its last snow hour (findStorms allows 3 dry hours), or forecast
// data that stops before then, means the window's last hour is a cutoff and
// not an ending.
function runsPastWindow(s, lastT, after) {
  const lastSnow = s.rows[s.rows.length - 1].t;
  if (lastT - lastSnow > 3 * HOUR) return false;
  const gapEnd = lastSnow + 5 * HOUR;
  const next = (after || []).filter((r) => r.t > lastT && r.t < gapEnd);
  if (next.length < Math.round((gapEnd - lastT) / HOUR) - 1) return true;
  return next.some(isSnowHour);
}

function describeStorm(s, tz) {
  const rows = s.rows;
  const total = rows.reduce((a, r) => a + r.snowIn, 0);
  let best = {sum: -1, i: 0};
  for (let i = 0; i < rows.length; i++) {
    const sum = rows.slice(i, i + 3).reduce((a, r) => a + r.snowIn, 0);
    if (sum > best.sum) best = {sum, i};
  }
  const peakRate = Math.max(...rows.map((r) => r.snowIn));
  const mix = [...new Set(rows.flatMap((r) => r.w.mix))];
  const gusts = rows.map((r) => r.gustMph).filter(finite);
  const maxGust = gusts.length ? Math.max(...gusts) : null;
  const start = rows[0].t, end = rows[rows.length - 1].t + HOUR;
  // When about half of the storm's snow is down, from the hourly amounts.
  let cum = 0, halfway = end;
  for (const r of rows) { cum += r.snowIn; if (cum >= total / 2) { halfway = r.t + HOUR; break; } }
  // Snow on the ground by 7 a.m. on the first morning inside or after the start.
  const startDate = g.localDate(start, tz);
  let seven = bi.localMs(startDate, 7, tz);
  if (seven <= start) seven = bi.localMs(g.addDays(startDate, 1), 7, tz);
  const by7 = rows.filter((r) => r.t < seven).reduce((a, r) => a + r.snowIn, 0);
  const commutes = [];
  for (let d = 0; d < 4; d++) {
    const date = g.addDays(startDate, d);
    for (const [name, h0, h1] of [['morning', 6, 9], ['evening', 16, 19]]) {
      const a = bi.localMs(date, h0, tz), b = bi.localMs(date, h1, tz);
      if (b <= start || a >= end) continue;
      const during = rows.filter((r) => r.t >= a && r.t < b);
      const inches = during.reduce((x, r) => x + r.snowIn, 0);
      if (during.some(isSnowHour)) commutes.push({name, date, from: new Date(a).toISOString(), inches: round(inches, 1)});
    }
  }
  return {
    start: new Date(start).toISOString(), end: new Date(end).toISOString(), hours: round((end - start) / HOUR),
    totalIn: round(total, 1), halfway: new Date(halfway).toISOString(), heaviest: {from: new Date(rows[best.i].t).toISOString(), to: new Date(rows[Math.min(rows.length, best.i + 3) - 1].t + HOUR).toISOString(), inches: round(best.sum, 1)},
    peakRateInPerHour: round(peakRate, 1), heavy: peakRate >= 1 || rows.some((r) => r.w.heavy),
    mix, maxGustMph: round(maxGust), blowing: finite(maxGust) && maxGust >= 30,
    by7am: seven <= end ? {at: new Date(seven).toISOString(), inches: round(by7, 1)} : null,
    commutes: commutes.slice(0, 3)
  };
}

function amountWords(inches) {
  if (!finite(inches) || inches < 0.5) return 'less than half an inch';
  if (inches < 1) return 'up to an inch';
  const r = Math.round(inches);
  return 'about ' + r + ' inch' + (r === 1 ? '' : 'es');
}

function shovelPlan(st, tz, fmt) {
  if (!st || st.totalIn < 1) return null;
  const half = st.halfway || new Date((Date.parse(st.start) + Date.parse(st.end)) / 2).toISOString();
  if (st.continuesPastForecast) {
    if (st.totalIn >= 6) return 'A storm this size is easier to clear in passes. About half of the snow through ' + fmt(st.end) + ' is down around ' + fmt(half) + '. The forecast still shows snow at ' + fmt(st.end) + ', so check back for when it ends.';
    return 'The forecast still shows snow at ' + fmt(st.end) + ', the end of the detailed forecast, so check back for when it ends before planning to clear.';
  }
  if (st.totalIn >= 6) return 'A storm this size is easier to clear in two passes: once when about half is down, around ' + fmt(half) + ', and again after it ends around ' + fmt(st.end) + '.';
  return 'One clearing after it ends, around ' + fmt(st.end) + ', should do it.';
}

async function alertsFor(lat, lon, fetchFn) {
  const json = await g.getJson(g.NWS + '/alerts/active?point=' + (+lat).toFixed(4) + ',' + (+lon).toFixed(4), {fetchFn, timeout: 6000});
  return ((json && json.features) || []).map((f) => f && f.properties || {})
    .filter((p) => /winter|snow|blizzard|ice|freez|lake effect|cold|chill/i.test(String(p.event || '')))
    .map((p) => ({event: String(p.event || '').slice(0, 80), onset: p.onset || p.effective || null, ends: p.ends || p.expires || null, headline: String(p.headline || '').slice(0, 200)}));
}

async function nowObservation(lat, lon, {fetchFn, now}) {
  const stations = (await g.nearbyStations(lat, lon, {fetchFn, now})).filter((s) => s.km <= 40).slice(0, 2);
  for (const s of stations) {
    try {
      const p = ((await g.getJson(g.NWS + '/stations/' + s.id + '/observations/latest', {fetchFn, timeout: 6000})) || {}).properties || {};
      const ts = Date.parse(p.timestamp || '');
      if (!Number.isFinite(ts) || now - ts > 2 * HOUR) continue;
      const pw = Array.isArray(p.presentWeather) ? p.presentWeather : [];
      const snowing = pw.some((w) => /snow/.test(String(w && w.weather || ''))) || /snow/i.test(String(p.textDescription || ''));
      const t = p.temperature && finite(p.temperature.value) ? bi.toF(p.temperature.value, String(p.temperature.unitCode || '')) : null;
      return {station: s.name, km: round(s.km), at: new Date(ts).toISOString(), snowing, text: String(p.textDescription || '').slice(0, 60), tempF: round(t)};
    } catch { /* next station */ }
  }
  return null;
}

// Optional destination comparison. Reuse the same official grid, without
// requesting storm odds, station observations or alerts for each candidate.
async function tripWeather(lat, lon, {now = Date.now(), fetchFn} = {}) {
  const {props} = await g.grid(lat, lon, {now, fetchFn});
  const covered = g.expand(props.snowfallAmount, n => finite(n) && n >= 0 ? true : null);
  const hours = hourlyRows(props, now, 168).map(r => ({
    t: new Date(r.t).toISOString(), tempF: round(r.tempF, 1),
    snowIn: covered.has(r.t) ? round(r.snowIn, 3) : null,
    mix: r.w.mix.length ? r.w.mix[0] : null
  }));
  if (!hours.length) throw new Error('FORECAST_TOO_SHORT');
  return {location:{latitude:lat, longitude:lon}, forecastUpdated:props.updateTime, hours};
}

async function snowTimeline(lat, lon, {now = Date.now(), fetchFn} = {}) {
  const [gridR, alertsR, obsR, wpcR] = await Promise.allSettled([
    g.grid(lat, lon, {fetchFn, now}), alertsFor(lat, lon, fetchFn), nowObservation(lat, lon, {fetchFn, now}), wpc.winterOdds(lat, lon, {fetchFn, now})
  ]);
  if (gridR.status !== 'fulfilled') throw new Error('FORECAST_UNAVAILABLE');
  const {info, props} = gridR.value;
  const tz = info.timeZone || g.TZ;
  const rows = hourlyRows(props, now, HORIZON_H);
  if (!rows.length) throw new Error('FORECAST_TOO_SHORT');
  const lastT = rows[rows.length - 1].t;
  const after = hourlyRows(props, lastT + HOUR, 4);
  const storms = findStorms(rows).map((s) => {
    const d = describeStorm(s, tz);
    if (!runsPastWindow(s, lastT, after)) return Object.assign(d, {continuesPastForecast: false});
    // A storm that keeps going is shown up to the forecast cutoff, not up to
    // its last snow hour, which may sit before a short dry spell.
    const cutoff = lastT + HOUR;
    return Object.assign(d, {continuesPastForecast: true, end: new Date(cutoff).toISOString(), hours: round((cutoff - s.rows[0].t) / HOUR)});
  });
  const obs = obsR.status === 'fulfilled' ? obsR.value : null;
  const fmt = (iso) => new Date(iso).toLocaleString('en-US', {timeZone: tz, weekday: 'long', hour: 'numeric'}).replace(' AM', ' a.m.').replace(' PM', ' p.m.');

  // Later chances beyond the detailed window, from the 7-day hourly weather.
  const later = hourlyRows(props, now + HORIZON_H * HOUR, 96 * 1).filter((r) => r.w.snow && r.pop >= 20);
  const nextChance = later.length ? {date: g.localDate(later[0].t, tz), pop: Math.max(...later.filter((r) => g.localDate(r.t, tz) === g.localDate(later[0].t, tz)).map((r) => r.pop))} : null;

  const first = storms[0] || null;
  const snowingNow = !!(first && Date.parse(first.start) <= now + 30 * 60 * 1000) || !!(obs && obs.snowing);
  let headline;
  const ending = first && first.continuesPastForecast ? 'keeps going past ' + fmt(first.end) + ', the end of the detailed forecast' : 'ends around ' + fmt(first && first.end);
  if (first && Date.parse(first.start) <= now + 30 * 60 * 1000) {
    const lead = obs && obs.snowing ? 'It is snowing now' : 'Snow should be falling now or starting within the hour';
    headline = lead + '. It ' + (first.continuesPastForecast ? ending : 'should end around ' + fmt(first.end)) + ', with ' + amountWords(first.totalIn) + ' more' + (first.continuesPastForecast ? ' by then' : '') + '.';
  } else if (first) {
    headline = 'Snow starts around ' + fmt(first.start) + ' and ' + ending + ', with ' + amountWords(first.totalIn) + (first.continuesPastForecast ? ' by then' : '') + '.';
  } else if (obs && obs.snowing) {
    headline = 'Light snow is falling nearby, but no accumulating snow is in the forecast for the next three days.';
  } else {
    headline = 'No snow is expected in the next three days.' + (nextChance ? ' The next chance is ' + new Date(nextChance.date + 'T12:00:00Z').toLocaleDateString('en-US', {timeZone: 'UTC', weekday: 'long'}) + ' (' + nextChance.pop + '% chance of precipitation).' : '');
  }

  const odds = wpcR.status === 'fulfilled' && wpcR.value.available ? wpcR.value.days : null;
  const alerts = alertsR.status === 'fulfilled' ? alertsR.value : [];
  return {
    model: MODEL_VERSION,
    location: {latitude: round(+lat, 2), longitude: round(+lon, 2), timeZone: tz, office: info.office},
    headline, snowingNow,
    storm: first,
    storms: storms.slice(0, 3),
    shovel: shovelPlan(first, tz, fmt),
    nextChance,
    observed: obs,
    wpcOdds: odds,
    alerts,
    hours: rows.map((r) => ({t: new Date(r.t).toISOString(), snowIn: round(r.snowIn, 2), pop: r.pop, tempF: round(r.tempF), mix: r.w.mix.length ? r.w.mix[0] : null})),
    forecastUpdated: props.updateTime || null,
    degraded: alertsR.status !== 'fulfilled' || wpcR.status !== 'fulfilled' || !(wpcR.value && wpcR.value.available),
    sources: {forecastPage: 'https://forecast.weather.gov/MapClick.php?lat=' + (+lat).toFixed(4) + '&lon=' + (+lon).toFixed(4), wpc: 'https://www.wpc.ncep.noaa.gov/wwd/winter_wx.shtml'}
  };
}

module.exports = {MODEL_VERSION, tripWeather, snowTimeline, hourlyRows, findStorms, runsPastWindow, describeStorm, isSnowHour, snowyWeather, amountWords, shovelPlan};
