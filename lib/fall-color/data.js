// Shared live-data layer (keyless): NWS and NOAA climate-center weather + NASA MODIS NDVI via ORNL.
const { REGIONS } = require("./regions.js");
const gov = require("../gov-weather.cjs");
const { getSeasonOffset } = require("./phenocam.js");
const {dateMs,localDay}=require("../../public/assets/fall-color-freshness.js");

function modisDate(d) {
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 0, 0);
  const doy = Math.floor((d.getTime() - start) / 86400000);
  return "A" + y + String(doy).padStart(3, "0");
}

// Government weather only (the Open-Meteo free API used before is for
// non-commercial sites). Per region, in the daily shape normalizeWeather reads:
//  - the 14 completed days before today: NRCC interpolated daily max/min
//    (NOAA Regional Climate Centers' ACIS, grid 1)
//  - today: the lowest and highest of NWS station observations since local
//    midnight and the NWS forecast for the rest of the day
//  - the next six days: NWS gridpoint forecast highs, lows, rain chance and sky
async function regionWeather(r, now = Date.now()) {
  const today = gov.localDate(now);
  const sdate = gov.addDays(today, -14), edate = gov.addDays(today, -1);
  const [hist, fc, obs] = await Promise.allSettled([
    gov.gridDailyTemps(r.lat, r.lon, sdate, edate),
    gov.grid(r.lat, r.lon, { now }),
    gov.observedHourly(r.lat, r.lon, { hours: 26, minHours: 1, maxKm: 80, now }),
  ]);
  if (hist.status !== "fulfilled" && fc.status !== "fulfilled") throw (hist.reason || fc.reason);
  const dates = Array.from({ length: 21 }, (_, i) => gov.addDays(today, i - 14));
  const hours = fc.status === "fulfilled" ? gov.hourlyFromGrid(fc.value.props, now - 12 * gov.HOUR, now + 8 * gov.DAY) : [];
  const days = fc.status === "fulfilled" ? gov.dailyFromGrid(fc.value.props, hours, dates.slice(14), { lat: r.lat, lon: r.lon }) : [];
  const todayRest = hours.filter((h) => h.t > now && gov.localDate(h.t) === today).map((h) => h.tempF);
  const todaySoFar = obs.status === "fulfilled" && obs.value
    ? obs.value.rows.filter((h) => h.t <= now && gov.localDate(h.t) === today).map((h) => h.tempF)
    : [];
  const sinceMidnight = todaySoFar.filter(Number.isFinite);
  // Today's low needs the observed overnight hours; without them it stays empty,
  // so the 15-day summary stays unavailable rather than missing a cold morning.
  const hourNow = gov.localHour(now);
  const overnight = obs.status === "fulfilled" && obs.value
    ? obs.value.rows.filter((h) => h.t <= now && gov.localDate(h.t) === today && gov.localHour(h.t) <= 8 && Number.isFinite(h.tempF)).length
    : 0;
  const needOvernight = hourNow >= 9 ? 6 : Math.max(0, hourNow - 2);
  const todayVals = overnight >= needOvernight ? sinceMidnight.concat(todayRest.filter(Number.isFinite)) : [];
  const daily = { time: dates, temperature_2m_min: [], temperature_2m_max: [], weather_code: [], precipitation_probability_max: [] };
  dates.forEach((date, i) => {
    let lo = null, hi = null, code = null, pop = null;
    if (i < 14) {
      const h = hist.status === "fulfilled" ? hist.value.get(date) : null;
      lo = h ? h.lo : null; hi = h ? h.hi : null;
    } else {
      const d = days[i - 14] || {};
      code = Number.isFinite(d.code) ? d.code : null;
      pop = Number.isFinite(d.popMax) ? d.popMax : null;
      if (i === 14) {
        lo = todayVals.length ? Math.min(...todayVals) : null;
        hi = todayVals.length ? Math.max(...todayVals) : (Number.isFinite(d.hi) ? d.hi : null);
      } else {
        lo = Number.isFinite(d.lo) ? d.lo : null;
        hi = Number.isFinite(d.hi) ? d.hi : null;
      }
    }
    daily.temperature_2m_min.push(lo);
    daily.temperature_2m_max.push(hi);
    daily.weather_code.push(code);
    daily.precipitation_probability_max.push(pop);
  });
  return { latitude: r.lat, longitude: r.lon, daily };
}

async function getWeatherAll(now = Date.now()) {
  const rows = await gov.mapLimit(REGIONS, 4, (r) => regionWeather(r, now), { deadlineMs: 30000 });
  if (!rows.some((row) => row.status === "fulfilled")) {
    const reason = String(rows[0] && rows[0].reason && rows[0].reason.message || "no data");
    throw new Error("Weather provider returned " + reason.replace(/^UPSTREAM_/, ""));
  }
  return rows.map((row) => (row.status === "fulfilled" ? normalizeWeather(row.value, now) : { summary: null, forecast: null }));
}

function normalizeWeather(loc,now=Date.now()) {
    const d = loc?.daily || {};
    const times = d.time || [];
    const mins = d.temperature_2m_min || [];
    const maxs = d.temperature_2m_max || [];
    const codes = d.weather_code || [];
    const pops = d.precipitation_probability_max || [];
    const todayIdx = 14; // past_days prepended, today sits at index = past_days
    const past = mins.slice(0, todayIdx + 1);
    const future = mins.slice(todayIdx + 1);
    const valid = past.filter(Number.isFinite);
    // The adjustment counts cold nights across a fixed 15-day window. Partial
    // history cannot be treated as fewer cold nights (an invented warm signal).
    const throughDate=localDay(now),through=dateMs(throughDate);
    const dated=times.slice(0,15).length===15&&times.slice(0,15).every((d,i)=>dateMs(d)===through+(i-14)*86400000);
    const summary = dated&&valid.length===15&&valid.every(t=>t>=-80&&t<=130) ? {
      throughDate,
      lowestRecent: valid.length ? Math.round(Math.min(...valid)) : null,
      coolNights: valid.filter((t) => t <= 45).length,
      frostRecent: valid.some((t) => t <= 32),
      hardFreezeRecent: valid.some((t) => t <= 28),
      frostForecast: future.some(Number.isFinite) ? future.some((t) => Number.isFinite(t) && t <= 32) : null,
    } : null;
    const forecast = [];
    for (let i = todayIdx; i < Math.min(times.length, todayIdx + 7); i++) {
      if(dateMs(times[i])!==through+(i-todayIdx)*86400000)continue;
      forecast.push({
        date: times[i],
        hi: Number.isFinite(maxs[i]) ? maxs[i] : null,
        lo: Number.isFinite(mins[i]) ? mins[i] : null,
        code: Number.isFinite(codes[i]) ? codes[i] : null,
        pop: Number.isFinite(pops[i]) ? pops[i] : null,
      });
    }
    return { summary, forecast };
}

// MODIS canopy greenness.
//
// Two changes from the original single-band, single-pixel query, both measured:
//   1. A 1km box (81 pixels at 250m) instead of one pixel. The single pixel at a region's
//      centroid can be water, field or road; on a live comparison it read 8810 against a
//      box mean of 9178, about 4% off its own neighbourhood.
//   2. The pixel_reliability band, fetched in parallel and used to drop cloud and snow
//      contaminated pixels (0 good, 1 marginal, 2 snow or ice, 3 cloudy). The original
//      query asked only for NDVI and filtered nothing.
// ageDays is returned so callers can weight this by freshness and say so honestly. The
// ORNL subset service currently runs 65 to 75 days behind, which is why the model no
// longer treats a stale reading as if it were absent without saying so.
async function getNdvi(r) {
  try {
    const end = new Date();
    const start = new Date(Date.now() - 140 * 86400000); // <= 10 MODIS composites
    const q = `latitude=${r.lat}&longitude=${r.lon}&startDate=${modisDate(start)}&endDate=${modisDate(end)}&kmAboveBelow=1&kmLeftRight=1`;
    const base = "https://modis.ornl.gov/rst/api/v1/MOD13Q1/subset?";
    const [nRes, qRes] = await Promise.all([
      fetch(base + q + "&band=250m_16_days_NDVI", { headers: { Accept: "application/json" } }),
      fetch(base + q + "&band=250m_16_days_pixel_reliability", { headers: { Accept: "application/json" } }).catch(() => null),
    ]);
    if (!nRes || !nRes.ok) return null;
    const nj = await nRes.json();
    let qj = null;
    if (qRes && qRes.ok) { try { qj = await qRes.json(); } catch (e) { qj = null; } }
    const qByDate = {};
    ((qj && qj.subset) || []).forEach((s) => { qByDate[s.calendar_date] = Array.isArray(s.data) ? s.data : [s.data]; });

    const pts = [];
    for (const s of (nj && nj.subset) || []) {
      const vals = Array.isArray(s.data) ? s.data : [s.data];
      const rel = qByDate[s.calendar_date] || null;
      const keep = vals.filter((v, i) => {
        if (!(typeof v === "number" && v > 0 && v <= 10000)) return false;
        if (!rel || typeof rel[i] !== "number") return false; // missing quality evidence cannot validate a pixel
        return rel[i] === 0 || rel[i] === 1;                 // drop snow, ice and cloud
      });
      if (keep.length < 5) continue; // too little clean canopy in the box to trust the date
      pts.push({ v: keep.reduce((a, b) => a + b, 0) / keep.length, date: s.calendar_date, pixels: keep.length, of: vals.length });
    }
    if (!pts.length) return null;
    pts.sort((a,b)=>a.date.localeCompare(b.date));
    const unique=pts.filter((p,i)=>Number.isFinite(dateMs(p.date))&&dateMs(p.date)<=Date.now()&&pts.filter(x=>x.date===p.date).length===1);
    if(unique.length<2)return null;
    const vals = unique.map((p) => p.v);
    const summerMax = Math.max(...vals);
    const winterMin = Math.min(...vals);
    const last = unique[unique.length - 1];
    const denom = Math.max(1, summerMax - winterMin);
    const senescence = Math.min(1, Math.max(0, (summerMax - last.v) / denom));
    return {
      canopyPct: Math.round((100 * last.v) / summerMax),
      senescence: Math.round(senescence * 100) / 100,
      date: last.date,
      ageDays: Math.round((Date.now() - new Date(last.date + "T00:00:00Z").getTime()) / 86400000),
      qualityChecked:true,
      pixelsUsed: last.pixels,
      pixelsTotal: last.of,
    };
  } catch (e) {
    return null;
  }
}

async function getConditions() {
  const results = await Promise.all([
    getWeatherAll().catch(()=>[]),
    getSeasonOffset().catch(() => ({ shift: 0, confidence: "none", sites: [], note: "anchor unavailable" })),
    ...REGIONS.map(getNdvi),
  ]);
  const wx = results[0];
  const anchor = results[1];
  const ndvi = results.slice(2);
  return {
    updated: new Date().toISOString(),
    anchor,
    regions: REGIONS.map((r, i) => ({
      id: r.id, lat: r.lat, lon: r.lon,
      weather: (wx && wx[i] && wx[i].summary) || null,
      forecast: (wx && wx[i] && wx[i].forecast) || null,
      ndvi: ndvi[i] || null,
    })),
  };
}

module.exports = { getConditions, getWeatherAll, getNdvi, normalizeWeather };
