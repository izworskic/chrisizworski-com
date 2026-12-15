'use strict';

const gov = require('./gov-weather.cjs');

const ALPHA = 0.28;

function round1(v) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;
}

function estimateDailySoilSeries(dailyAirRows) {
  const valid = (Array.isArray(dailyAirRows) ? dailyAirRows : [])
    .filter((r) => r && typeof r.date === 'string' && typeof r.hi === 'number' && typeof r.lo === 'number' && Number.isFinite(r.hi) && Number.isFinite(r.lo))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!valid.length) return [];

  const series = [];
  let soil = Math.max(32, (valid[0].hi + valid[0].lo) / 2);
  for (const row of valid) {
    const meanAir = (row.hi + row.lo) / 2;
    soil = Math.max(32, soil + ALPHA * (meanAir - soil));
    series.push({
      date: row.date,
      kind: row.kind || 'observed',
      airHiF: round1(row.hi),
      airLoF: round1(row.lo),
      airMeanF: round1(meanAir),
      soilEstF: round1(soil),
    });
  }
  return series;
}

function avgSoil(rows) {
  if (!rows.length) return null;
  const sum = rows.reduce((acc, r) => acc + r.soilEstF, 0);
  return round1(sum / rows.length);
}

function classifyThresholds({ current5DayAvgF, projected5DayAvgF }) {
  const cur = typeof current5DayAvgF === 'number' ? current5DayAvgF : null;
  const proj = typeof projected5DayAvgF === 'number' ? projected5DayAvgF : cur;
  if (cur === null) return null;

  let crabgrass;
  if (cur < 48) {
    crabgrass = {
      status: 'WAIT',
      headline: proj !== null && proj >= 50 ? 'Wait a few days — warming toward 50°F soon' : 'Too early for crabgrass pre-emergent',
      detail: `Your 5-day average is ${cur}°F, below the 50–55°F crabgrass germination threshold. Applying too early shortens spring barrier life.`,
    };
  } else if (cur < 55) {
    crabgrass = {
      status: 'APPLY_NOW',
      headline: 'Ideal crabgrass pre-emergent window now (50–55°F)',
      detail: `Your 5-day average is ${cur}°F. Apply pre-emergent before the 5-day average reaches 55°F and water it in.`,
    };
  } else if (cur < 62) {
    crabgrass = {
      status: 'CLOSING',
      headline: 'Window closing — apply immediately if missed',
      detail: `Your 5-day average is ${cur}°F (past 55°F). Early crabgrass may be germinating; apply a pre-emergent ASAP or use a product with early post-emergent action.`,
    };
  } else {
    crabgrass = {
      status: 'PAST',
      headline: 'Past spring pre-emergent window',
      detail: `Your 5-day average is ${cur}°F. Soil is already warm enough for active crabgrass germination; focus on spot post-emergent control or fall overseeding.`,
    };
  }

  const coolVeg =
    cur >= 45
      ? { status: 'READY', headline: 'Ready for cool-season vegetables (45°F+)', detail: `Peas, spinach, lettuce, kale, and radishes germinate at ${cur}°F if soil is dry enough to work.` }
      : { status: 'WAIT', headline: 'Cool-season crops: wait for 45°F+', detail: `At ${cur}°F, outdoor seeds germinate slowly and risk rotting in cold wet soil.` };

  const coolGrass =
    cur >= 55 && cur <= 65
      ? { status: 'IDEAL', headline: 'Prime cool-season grass seed window (55–65°F)', detail: `Fescue, perennial ryegrass, and Kentucky bluegrass germinate well at ${cur}°F (skip pre-emergent if seeding now).` }
      : cur < 55
      ? { status: 'WAIT', headline: 'Cool-season grass seed: wait for 55°F', detail: `At ${cur}°F, turfgrass seed sits dormant and invites bird/washout loss.` }
      : { status: 'LATE', headline: 'Warm for spring seeding (>65°F)', detail: `At ${cur}°F, spring grass seedlings face summer heat and crabgrass pressure; late summer/fall is usually safer.` };

  const warmVeg =
    cur >= 60
      ? { status: 'READY', headline: 'Warm enough for tomatoes & peppers (60°F+)', detail: `Topsoil at ${cur}°F supports warm-season transplants once local frost risk has cleared.` }
      : { status: 'WAIT', headline: 'Hold tomatoes & peppers until 60°F+', detail: `At ${cur}°F, warm-season transplants stall. Wait until soil passes 60°F and frost risk ends.` };

  const warmGrass =
    cur >= 65
      ? { status: 'READY', headline: 'Warm-season turf active (65°F+)', detail: `Bermuda, Zoysia, and St. Augustine actively green up and establish at ${cur}°F.` }
      : { status: 'WAIT', headline: 'Warm-season turf dormant (<65°F)', detail: `Wait until 5-day topsoil reaches 65°F+ before seeding or heavily fertilizing Bermuda/Zoysia.` };

  return { crabgrass, coolVeg, coolGrass, warmVeg, warmGrass };
}

async function soilTempTiming(lat, lon, opts = {}) {
  const now = opts.now || Date.now();
  const { info, props } = await gov.grid(lat, lon, opts);
  const tz = info.tz || 'America/New_York';
  const today = gov.localDate(now, tz);
  const histStart = gov.addDays(today, -12);
  const histEnd = gov.addDays(today, -1);
  const fcDates = Array.from({ length: 7 }, (_, i) => gov.addDays(today, i));

  const [acisMap] = await Promise.all([
    gov.gridDailyTemps(lat, lon, histStart, histEnd, opts).catch(() => new Map()),
  ]);

  const hours = gov.hourlyFromGrid(props, now - 6 * gov.HOUR, now + 7.5 * gov.DAY);
  const fcDaily = gov.dailyFromGrid(props, hours, fcDates, { lat, lon, tz });

  const combinedAir = [];
  for (let d = histStart; d <= histEnd; d = gov.addDays(d, 1)) {
    const obs = acisMap.get(d);
    if (obs && obs.hi !== null && obs.lo !== null) {
      combinedAir.push({ date: d, hi: obs.hi, lo: obs.lo, kind: 'observed' });
    }
  }
  for (const row of fcDaily) {
    if (row.hi !== null && row.lo !== null) {
      combinedAir.push({ date: row.date, hi: row.hi, lo: row.lo, kind: 'forecast' });
    }
  }

  if (combinedAir.length < 4) throw new Error('INSUFFICIENT_TEMP_HISTORY');

  const series = estimateDailySoilSeries(combinedAir);
  const currentWindow = series.filter((r) => r.date <= today).slice(-5);
  const fallbackWindow = currentWindow.length >= 3 ? currentWindow : series.slice(0, 5);
  const projectedWindow = series.slice(-5);

  const current5DayAvgF = avgSoil(fallbackWindow);
  const projected5DayAvgF = avgSoil(projectedWindow);
  const latest = fallbackWindow[fallbackWindow.length - 1] || series[0];
  const decisions = classifyThresholds({ current5DayAvgF, projected5DayAvgF });

  return {
    checkedAt: new Date(now).toISOString(),
    location: {
      lat: Math.round(lat * 100) / 100,
      lon: Math.round(lon * 100) / 100,
      timezone: tz,
      today,
    },
    modelNote: 'Estimated 2–4 inch topsoil temperature derived with thermal-lag damping from NOAA ACIS daily air observations and NWS gridpoint forecasts. Not a buried soil thermometer.',
    current5DayAvgF,
    projected5DayAvgF,
    latestSoilEstF: latest ? latest.soilEstF : null,
    decisions,
    series: series.slice(-12),
    sources: {
      nws: info.forecast || gov.SOURCES.nws,
      acis: gov.SOURCES.acis,
    },
  };
}

module.exports = {
  estimateDailySoilSeries,
  classifyThresholds,
  soilTempTiming,
};
