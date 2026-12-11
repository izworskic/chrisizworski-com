'use strict';

const engine = require('../public/assets/lawn-watering-engine.js');

const NWS_HEADERS = {
  'User-Agent': '(chrisizworski.com, chris@chrisizworski.com)',
  Accept: 'application/geo+json',
};

function mmToInches(mm) {
  return mm / 25.4;
}

function cToF(c) {
  return (c * 9) / 5 + 32;
}

function parseNwsGridForecast(props = {}, nowMs = Date.now()) {
  const windowEnd = nowMs + 7 * 86400 * 1000;
  const qpfList = Array.isArray(props.quantitativePrecipitation?.values) ? props.quantitativePrecipitation.values : [];
  const qpfIsInch = /inch/i.test(props.quantitativePrecipitation?.uom || '');
  const maxList = Array.isArray(props.maxTemperature?.values) ? props.maxTemperature.values : [];
  const maxIsF = /degF|fahrenheit/i.test(props.maxTemperature?.uom || '');

  const daily = new Map();
  let rain7DayInches = 0;

  for (const row of qpfList) {
    const startStr = String(row.validTime || '').split('/')[0];
    const t = Date.parse(startStr);
    if (!Number.isFinite(t) || t < nowMs - 6 * 3600 * 1000 || t > windowEnd) continue;
    const val = typeof row.value === 'number' && Number.isFinite(row.value) ? Math.max(0, row.value) : 0;
    const inches = qpfIsInch ? val : mmToInches(val);
    rain7DayInches += inches;
    const dayKey = new Date(t).toISOString().slice(0, 10);
    const cur = daily.get(dayKey) || { date: dayKey, rainInches: 0, highF: null };
    cur.rainInches += inches;
    daily.set(dayKey, cur);
  }

  const highs = [];
  for (const row of maxList) {
    const startStr = String(row.validTime || '').split('/')[0];
    const t = Date.parse(startStr);
    if (!Number.isFinite(t) || t < nowMs - 24 * 3600 * 1000 || t > windowEnd) continue;
    if (typeof row.value !== 'number' || !Number.isFinite(row.value)) continue;
    const f = Math.round(maxIsF ? row.value : cToF(row.value));
    highs.push(f);
    const dayKey = new Date(t).toISOString().slice(0, 10);
    const cur = daily.get(dayKey) || { date: dayKey, rainInches: 0, highF: null };
    cur.highF = cur.highF === null ? f : Math.max(cur.highF, f);
    daily.set(dayKey, cur);
  }

  const avgHighF = highs.length ? Math.round(highs.reduce((a, b) => a + b, 0) / highs.length) : null;
  const peakHighF = highs.length ? Math.max(...highs) : null;

  const days = [...daily.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 7)
    .map((d) => ({
      date: d.date,
      rainInches: Math.round(d.rainInches * 100) / 100,
      highF: d.highF,
    }));

  return {
    rain7DayInches: Math.round(rain7DayInches * 100) / 100,
    avgHighF,
    peakHighF,
    days,
  };
}

async function fetchJson(url, timeoutMs = 6500) {
  const res = await fetch(url, {
    headers: NWS_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchLawnWateringForecast(lat, lon) {
  const ptData = await fetchJson(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
  const props = ptData?.properties;
  if (!props?.forecastGridData) throw new Error('NO_GRIDPOINT');
  const gridData = await fetchJson(props.forecastGridData);
  const summary = parseNwsGridForecast(gridData?.properties || {});
  return {
    checkedAt: new Date().toISOString(),
    location: {
      lat: Math.round(lat * 100) / 100,
      lon: Math.round(lon * 100) / 100,
      gridId: props.gridId || null,
      timezone: props.timeZone || 'America/New_York',
    },
    ...summary,
  };
}

module.exports = {
  ...engine,
  parseNwsGridForecast,
  fetchLawnWateringForecast,
};
