'use strict';
// Black Ice Tonight: a rule-based risk of thin ice on roads, bridges and overpasses
// overnight for one U.S. point, from the NWS hourly grid, the nearest station's
// last 12 hours of observations and active NWS alerts. No key, no storage.
//
// The model names the way ice would form (freezing rain, wet roads refreezing,
// frost, slush, meltwater) and takes the worst. Bridges are estimated colder than
// the air under clear, calm skies, because a deck loses heat from both sides.
// It is an estimate from forecasts, not a road sensor report.
const g = require('./gov-weather.cjs');

const MODEL_VERSION = 'black-ice-v1';
const HOUR = g.HOUR;
const LEVELS = ['very-low', 'low', 'elevated', 'high'];
const LABELS = {
  'very-low': 'Black ice is very unlikely',
  low: 'Black ice is unlikely',
  elevated: 'Black ice is possible',
  high: 'Black ice is likely'
};
const LIQUID = new Set(['rain', 'rain_showers', 'drizzle', 'thunderstorms']);
const FREEZING = new Set(['freezing_rain', 'freezing_drizzle', 'freezing_spray', 'freezing_fog']);
const SOLID = new Set(['snow', 'snow_showers', 'sleet', 'ice_pellets', 'blowing_snow', 'snow_grains', 'ice_crystals']);
const WEAK = new Set(['slight_chance', 'isolated']);

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function round(v, d = 0) { if (!finite(v)) return null; const k = 10 ** d; return Math.round(v * k) / k; }

function toF(value, unit) { if (!finite(value)) return null; return /degc|celsius/i.test(unit) ? value * 9 / 5 + 32 : value; }
function toMph(value, unit) { if (!finite(value)) return null; return /km_h|km\/h/i.test(unit) ? value * 0.621371 : /m_s|m\/s/i.test(unit) ? value * 2.23694 : /kt|knot/i.test(unit) ? value * 1.15078 : value; }
function toInches(value, unit) { if (!finite(value)) return null; if (/mm/.test(unit)) return value / 25.4; if (/cm/.test(unit)) return value / 2.54; if (/(?:^|:)m$/.test(unit)) return value * 39.37; return value; }
function toPercent(value) { return finite(value) ? value : null; }
function unitOf(s) { return String(s && (s.uom || s.unitCode) || ''); }

// Clear, calm skies cool a bridge deck below the air: up to 4 F with no cloud and no wind.
function bridgeCooling(sky, windMph) {
  const clear = finite(sky) ? Math.max(0, 1 - sky / 100) : 0.5;
  const w = finite(windMph) ? windMph : 6;
  const calm = w <= 4 ? 1 : w >= 15 ? 0.25 : 1 - 0.75 * (w - 4) / 11;
  return 4 * clear * calm;
}

function kinds(list) {
  const out = {liquid: false, freezing: false, solid: false, freezingWeak: false};
  for (const w of Array.isArray(list) ? list : []) {
    if (!w || !w.weather) continue;
    const weak = WEAK.has(w.coverage);
    if (FREEZING.has(w.weather)) { if (weak) out.freezingWeak = true; else out.freezing = true; }
    else if (weak) continue;
    else if (LIQUID.has(w.weather)) out.liquid = true;
    else if (SOLID.has(w.weather)) out.solid = true;
  }
  return out;
}

// Hourly rows for the window from the NWS grid properties.
function hoursFromGrid(props, fromMs, toMs) {
  const L = (k, conv, acc) => g.expand(props[k], (v) => conv(v, unitOf(props[k])), acc);
  const temp = L('temperature', toF), dew = L('dewpoint', toF), sky = L('skyCover', toPercent), wind = L('windSpeed', toMph);
  const pop = L('probabilityOfPrecipitation', toPercent), qpf = L('quantitativePrecipitation', toInches, true);
  const snow = L('snowfallAmount', toInches, true), ice = L('iceAccumulation', toInches, true);
  const wx = g.expand(props.weather, (v) => (Array.isArray(v) ? v : null));
  const rows = [];
  for (let t = Math.floor(fromMs / HOUR) * HOUR; t < toMs; t += HOUR) {
    if (!temp.has(t)) continue;
    const r = {t, tempF: temp.get(t), dewF: dew.has(t) ? dew.get(t) : null, sky: sky.has(t) ? sky.get(t) : null,
      windMph: wind.has(t) ? wind.get(t) : null, pop: pop.has(t) ? pop.get(t) : null,
      qpfIn: qpf.has(t) ? qpf.get(t) : 0, snowIn: snow.has(t) ? snow.get(t) : 0, iceIn: ice.has(t) ? ice.get(t) : 0,
      wx: kinds(wx.get(t))};
    r.bridgeF = r.tempF - bridgeCooling(r.sky, r.windMph);
    rows.push(r);
  }
  return rows;
}

// Recent observed weather at the nearest reporting station: wet roads already?
function summarizeObservations(features, now) {
  let liquidIn = 0, liquidHours = 0, freezingSeen = false, snowSeen = false, latest = null, highF = null;
  const seen = new Set();
  for (const f of features || []) {
    const p = f && f.properties;
    const ts = Date.parse(p && p.timestamp || '');
    if (!Number.isFinite(ts) || ts > now + HOUR || ts < now - 24 * HOUR) continue;
    const t = p.temperature && finite(p.temperature.value) && p.temperature.qualityControl !== 'X' ? toF(p.temperature.value, unitOf(p.temperature)) : null;
    if (t !== null) highF = highF === null ? t : Math.max(highF, t);
    if (!latest || ts > latest.ts) latest = {ts, tempF: t, dewF: p.dewpoint && finite(p.dewpoint.value) ? toF(p.dewpoint.value, unitOf(p.dewpoint)) : null, text: String(p.textDescription || '').slice(0, 60)};
    const hourKey = Math.round(ts / HOUR);
    const pw = Array.isArray(p.presentWeather) ? p.presentWeather : [];
    let liquidNow = false;
    for (const w of pw) {
      const kind = String(w && w.weather || '');
      if (/freezing/.test(kind)) freezingSeen = true;
      else if (/rain|drizzle|thunder/.test(kind)) liquidNow = true;
      else if (/snow|sleet|ice_pellets/.test(kind)) snowSeen = true;
    }
    const p1 = p.precipitationLastHour;
    if (p1 && finite(p1.value) && p1.qualityControl !== 'X' && !seen.has(hourKey)) {
      const inches = toInches(p1.value, unitOf(p1));
      if (inches > 0 && (t === null || t > 32) && ts >= now - 12 * HOUR) liquidIn += inches;
      seen.add(hourKey);
    }
    if (liquidNow && ts >= now - 12 * HOUR && !seen.has('w' + hourKey)) { liquidHours++; seen.add('w' + hourKey); }
  }
  return {liquidIn: round(liquidIn, 2), liquidHours, freezingSeen, snowSeen, highF: round(highF), latest};
}

function alertFloor(alerts) {
  let level = 0;
  const reasons = [];
  for (const a of alerts || []) {
    const ev = String(a.event || ''), text = (String(a.headline || '') + ' ' + String(a.description || '')).toLowerCase();
    let l = 0;
    if (/ice storm warning|freezing rain advisory/i.test(ev)) l = 3;
    else if (/winter storm warning|freezing fog advisory|winter weather advisory/i.test(ev)) l = /freezing (rain|drizzle)|black ice|icy|glaze/.test(text) ? 3 : 2;
    else if (/special weather statement|weather statement|hazardous weather outlook/i.test(ev) && /black ice|slick|icy|refreez|freezing (rain|drizzle)/.test(text)) l = 2;
    else if (/frost advisory|freeze warning/i.test(ev)) l = 1;
    if (l > level) level = l;
    if (l) reasons.push(ev);
  }
  return {level, reasons};
}

// The pure risk model. `hours` cover the window; `obs` is summarizeObservations();
// `snowOnGround` is the visitor's answer (true, false or null for not asked).
function assess({hours, obs = null, alerts = [], snowOnGround = null, dayHighF = null}) {
  const ways = [];
  const add = (level, id, text) => ways.push({level, id, text});
  if (!hours.length) return {level: null, ways, hint: null, alertLevel: 0};
  const minBridge = Math.min(...hours.map((h) => h.bridgeF));
  const minAir = Math.min(...hours.map((h) => h.tempF));
  const freezeIdx = hours.findIndex((h) => h.bridgeF <= 32);
  const freezes = freezeIdx >= 0;

  // 1. Freezing rain or drizzle.
  const iceIn = hours.reduce((s, h) => s + (h.iceIn || 0), 0);
  const frzHours = hours.filter((h) => h.wx.freezing).length;
  const frzWeak = hours.some((h) => h.wx.freezingWeak);
  if (iceIn >= 0.01 || frzHours >= 1) add(3, 'freezing-rain', 'Freezing rain or drizzle is in the forecast' + (iceIn >= 0.01 ? ', with about ' + round(iceIn, 2) + ' inch of ice' : '') + '. It glazes roads as it lands.');
  else if (frzWeak && freezes) add(2, 'freezing-rain-chance', 'There is a slight chance of freezing drizzle, which can glaze roads with very little warning.');
  // Ice from earlier freezing rain only matters if roads are still cold enough to keep or refreeze it.
  if (obs && obs.freezingSeen) {
    if (freezes) add(3, 'freezing-rain-observed', 'Freezing rain or drizzle was reported nearby in the past day, and roads are at or below freezing in this window, so any glaze can stay or refreeze.');
    else if (minBridge <= 34) add(1, 'past-freezing-rain', 'Freezing rain or drizzle was reported nearby in the past day. Temperatures stay just above freezing, so leftover ice should be melting, but shaded bridges can lag.');
    else add(0, 'past-freezing-rain', 'Freezing rain or drizzle was reported nearby in the past day, but temperatures stay well above freezing, so it should have melted.');
  }

  // 2. Wet roads that refreeze: rain before a freeze, forecast or observed. Every
  // drop to freezing counts, not only the first, so a cold start, an afternoon of
  // rain and an evening refreeze is caught.
  let refreezeIdx = -1;
  if (freezes) {
    let rainBefore = 0;
    hours.forEach((h, i) => {
      if (h.bridgeF > 32 || (i > 0 && hours[i - 1].bridgeF <= 32)) return;
      const rain = hours.filter((b) => b.t < h.t && b.t >= h.t - 6 * HOUR && b.tempF > 32 && !b.wx.solid).reduce((s, b) => s + (b.qpfIn || 0), 0);
      if (refreezeIdx < 0 || rain > rainBefore) { rainBefore = rain; refreezeIdx = i; }
    });
    const rainAfter = hours.filter((h) => h.bridgeF <= 32 && h.tempF > 31 && h.wx.liquid).length;
    const observedWet = obs && (obs.liquidIn >= 0.01 || obs.liquidHours >= 2);
    if (rainBefore >= 0.02 || observedWet || rainAfter) {
      const strong = minBridge <= 30 && (rainBefore >= 0.05 || (obs && obs.liquidIn >= 0.05) || rainAfter);
      add(strong ? 3 : 2, 'refreeze', (observedWet && rainBefore < 0.02 ? 'Rain fell nearby in the last 12 hours' : 'Rain is forecast before temperatures drop') + ', and ' + (refreezeIdx === 0 ? 'roads are already at or below freezing' : 'roads are expected to drop below freezing by about {refreeze}') + ', so wet pavement can refreeze into black ice.');
    }
  }

  // 3. Snow and slush.
  const snowIn = hours.reduce((s, h) => s + (h.snowIn || 0), 0);
  if (snowIn >= 0.1 && freezes) {
    const crosses = hours.some((h) => h.tempF > 32.5) && minAir <= 31;
    add(crosses ? 2 : 1, 'snow', 'About ' + (snowIn < 1 ? 'a trace to an inch' : round(snowIn) + ' inch' + (round(snowIn) === 1 ? '' : 'es')) + ' of snow is forecast.' + (crosses ? ' Slush that falls near freezing and then refreezes turns into hard, rutted ice.' : ' Expect snow-covered spots more than clear ice.'));
  }

  // 4. Frost on bridges and overpasses.
  const frostHours = hours.filter((h) => h.bridgeF <= 32 && finite(h.dewF) && h.tempF - h.dewF <= 3 && (h.sky === null || h.sky <= 50) && (h.windMph === null || h.windMph <= 8)).length;
  if (frostHours >= 2) add(2, 'frost', 'Clear skies, light wind and moist air favor frost on bridges and overpasses for about ' + frostHours + ' hours. It looks like a dry road and grips like ice.');

  // 5. Meltwater from snowbanks.
  const high = finite(dayHighF) ? dayHighF : obs && finite(obs.highF) ? obs.highF : null;
  if (freezes && finite(high) && high >= 34) {
    if (snowOnGround === true) add(high >= 40 && minBridge <= 28 ? 3 : 2, 'melt', 'It reached about ' + round(high) + '°F in the past day, so meltwater from snowbanks can run across roads and freeze wherever it pools while temperatures are below freezing.');
  }
  const hint = freezes && finite(high) && high >= 36 && minBridge <= 31 && snowOnGround === null
    ? 'It reached about ' + round(high) + '°F in the past day. If there is snow beside the roads where you are, meltwater can run across them and refreeze.' : null;

  // 6. Baselines.
  if (!ways.some((w) => w.level >= 1)) {
    if (freezes) add(1, 'cold-dry', 'Roads drop below freezing, but no rain, snow or frost is expected to wet them. Watch for leftover wet spots, shaded curves and runoff.');
    else if (minBridge <= 35) add(0, 'near-freezing', 'Temperatures stay above freezing, about ' + round(minAir) + '°F at the coldest, with bridges a few degrees colder. Bridges are the first place ice would form if it gets colder than forecast.');
    else add(0, 'mild', 'Temperatures stay above freezing all night, about ' + round(minAir) + '°F at the coldest.');
  }

  const af = alertFloor(alerts);
  if (af.level >= 2) add(af.level, 'alert', 'The National Weather Service has issued a ' + af.reasons.join(' and ') + ' for this area.');
  ways.sort((a, b) => b.level - a.level);
  let level = ways.length ? ways[0].level : 0;
  if (!freezes && minAir > 33 && af.level < 3 && !ways.some((w) => w.id.startsWith('freezing'))) level = Math.min(level, 0);
  return {level, ways, hint, alertLevel: af.level, freezeIdx, refreezeIdx, minBridgeF: minBridge, minAirF: minAir, frostHours, snowIn: round(snowIn, 1), iceIn: round(iceIn, 2)};
}

function localMs(date, hour, tz) {
  const want = Date.parse(date + 'T' + String(hour).padStart(2, '0') + ':00:00Z');
  let guess = want;
  for (let i = 0; i < 3; i++) guess += want - Date.parse(g.localStamp(guess, tz) + ':00Z');
  return guess;
}

// Window: now until 10 a.m. tomorrow (or 10 a.m. today before 9 a.m.).
function windowFor(now, tz) {
  const today = g.localDate(now, tz);
  const hour = g.localHour(now, tz);
  // Before 9 a.m. the question is this morning's drive; after that it is tonight.
  const endDate = hour < 9 ? today : g.addDays(today, 1);
  return {from: now, to: localMs(endDate, 10, tz), morning: endDate, label: hour < 9 ? 'this morning' : 'tonight'};
}

async function alertsFor(lat, lon, opts) {
  const json = await g.getJson(g.NWS + '/alerts/active?point=' + (+lat).toFixed(4) + ',' + (+lon).toFixed(4), {fetchFn: opts.fetchFn, timeout: 6000});
  return ((json && json.features) || []).map((f) => f && f.properties || {}).map((p) => ({
    event: String(p.event || '').slice(0, 80), onset: p.onset || p.effective || null, ends: p.ends || p.expires || null,
    headline: String(p.headline || '').slice(0, 200), description: String(p.description || '').slice(0, 1500)
  })).filter((a) => /winter|snow|ice|freez|frost|fog|special weather|hazardous weather/i.test(a.event));
}

async function observationsFor(lat, lon, opts) {
  const stations = (await g.nearbyStations(lat, lon, opts)).filter((s) => s.km <= 40).slice(0, 2);
  const start = new Date(opts.now - 24 * HOUR).toISOString().slice(0, 19) + 'Z';
  for (const s of stations) {
    try {
      const json = await g.getJson(g.NWS + '/stations/' + s.id + '/observations?start=' + encodeURIComponent(start), {fetchFn: opts.fetchFn, timeout: 7000});
      const sum = summarizeObservations(json && json.features, opts.now);
      if (sum.latest && opts.now - sum.latest.ts <= 3 * HOUR) return {station: s, ...sum};
    } catch { /* next station */ }
  }
  return null;
}

async function blackIce(lat, lon, {now = Date.now(), fetchFn, snowOnGround = null} = {}) {
  const opts = {fetchFn, now};
  const [gridR, alertsR, obsR] = await Promise.allSettled([g.grid(lat, lon, opts), alertsFor(lat, lon, opts), observationsFor(lat, lon, opts)]);
  if (gridR.status !== 'fulfilled') throw new Error('FORECAST_UNAVAILABLE');
  const {info, props} = gridR.value;
  const tz = info.timeZone || g.TZ;
  const win = windowFor(now, tz);
  const hours = hoursFromGrid(props, win.from, win.to);
  if (hours.length < 1) throw new Error('FORECAST_TOO_SHORT');
  const obs = obsR.status === 'fulfilled' ? obsR.value : null;
  const alerts = (alertsR.status === 'fulfilled' ? alertsR.value : []).filter((a) => {
    const on = Date.parse(a.onset || ''), end = Date.parse(a.ends || '');
    return (!Number.isFinite(end) || end > win.from) && (!Number.isFinite(on) || on < win.to);
  });
  // Warmest reading in the past day at the station, for meltwater.
  const dayHighF = obs && finite(obs.highF) ? obs.highF : null;
  const r = assess({hours, obs, alerts, snowOnGround, dayHighF});
  const fmtT = (t) => new Date(t).toLocaleTimeString('en-US', {timeZone: tz, hour: 'numeric'}).replace(' AM', ' a.m.').replace(' PM', ' p.m.');
  const freezeAt = r.freezeIdx >= 0 ? hours[r.freezeIdx].t : null;
  const refreezeAt = r.refreezeIdx >= 0 ? hours[r.refreezeIdx].t : freezeAt;
  for (const w of r.ways) w.text = w.text.replace('{freeze}', freezeAt ? fmtT(freezeAt) : 'tonight').replace('{refreeze}', refreezeAt ? fmtT(refreezeAt) : 'tonight');
  const coldest = hours.reduce((a, b) => (b.bridgeF < a.bridgeF ? b : a), hours[0]);
  const thaw = freezeAt ? hours.find((h) => h.t > coldest.t && h.bridgeF > 33) : null;
  const level = LEVELS[r.level];
  return {
    model: MODEL_VERSION,
    location: {latitude: round(+lat, 2), longitude: round(+lon, 2), timeZone: tz, office: info.office},
    window: {from: new Date(win.from).toISOString(), to: new Date(win.to).toISOString(), morning: win.morning, label: win.label},
    risk: {level, label: LABELS[level], ways: r.ways.filter((w) => w.level >= 1 || r.level === 0).slice(0, 4).map(({level: l, id, text}) => ({level: LEVELS[l], id, text}))},
    timing: {
      freezeStarts: freezeAt ? new Date(freezeAt).toISOString() : null,
      coldest: {at: new Date(coldest.t).toISOString(), airF: round(coldest.tempF), bridgeF: round(coldest.bridgeF)},
      thawsBy: thaw ? new Date(thaw.t).toISOString() : null
    },
    hours: hours.map((h) => ({t: new Date(h.t).toISOString(), airF: round(h.tempF), bridgeF: round(h.bridgeF), precip: h.wx.freezing ? 'freezing' : h.wx.solid || h.snowIn > 0 ? 'snow' : h.wx.liquid ? 'rain' : null})),
    observed: obs ? {station: obs.station.name, km: obs.station.km, rainLast12hIn: obs.liquidIn, freezingRainSeen: obs.freezingSeen, snowSeen: obs.snowSeen, latestF: round(obs.latest.tempF), latestText: obs.latest.text} : null,
    alerts: alerts.map((a) => ({event: a.event, headline: a.headline})),
    // 'unavailable' means the alert lookup failed: an empty list then is not an all-clear.
    alertsStatus: alertsR.status === 'fulfilled' ? 'ok' : 'unavailable',
    snowOnGroundHint: r.hint,
    forecastUpdated: props.updateTime || null,
    degraded: alertsR.status !== 'fulfilled' || !obs,
    sources: {nws: g.SOURCES.nws, forecastPage: 'https://forecast.weather.gov/MapClick.php?lat=' + (+lat).toFixed(4) + '&lon=' + (+lon).toFixed(4), roads: 'https://highways.dot.gov/traffic-info'}
  };
}

module.exports = {MODEL_VERSION, LEVELS, LABELS, blackIce, assess, hoursFromGrid, summarizeObservations, alertFloor, bridgeCooling, windowFor, kinds};
