'use strict';

const engine = require('../public/assets/heat-index-engine.js');

const NWS_HEADERS = {
  'User-Agent': '(chrisizworski.com, chris@chrisizworski.com)',
  Accept: 'application/geo+json',
};

function parseWindSpeedMph(str) {
  const nums = String(str || '').match(/\d+/g);
  if (!nums || !nums.length) return 5;
  return Math.max(...nums.map(Number));
}

async function fetchJson(url, timeoutMs = 6500) {
  const res = await fetch(url, {
    headers: NWS_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchHeatIndexSafety(lat, lon) {
  const ptData = await fetchJson(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
  const props = ptData?.properties;
  if (!props?.forecastHourly) throw new Error('NO_HOURLY_FORECAST');
  const fcData = await fetchJson(props.forecastHourly);
  const periods = (fcData?.properties?.periods || []).slice(0, 24);

  const hours = periods.map((p) => {
    const tempF = typeof p.temperature === 'number' ? p.temperature : 65;
    const rh = typeof p.relativeHumidity?.value === 'number' ? p.relativeHumidity.value : 55;
    const windMph = parseWindSpeedMph(p.windSpeed);
    const sunny = Boolean(p.isDaytime) && !/rain|cloud|overcast|storm|snow/i.test(p.shortForecast || '');
    const safety = engine.classifyOutdoorSafety({ tempF, rh, windMph, sunny });
    return {
      startTime: p.startTime,
      tempF,
      rh,
      windMph,
      shortForecast: p.shortForecast || '',
      ...safety,
    };
  });

  const current = hours[0] || null;
  const maxTempHour = hours.reduce((best, h) => (!best || h.tempF > best.tempF ? h : best), null);
  const minFeelsHour = hours.reduce((best, h) => (!best || h.feelsLikeF < best.feelsLikeF ? h : best), null);

  return {
    checkedAt: new Date().toISOString(),
    location: {
      lat: Math.round(lat * 100) / 100,
      lon: Math.round(lon * 100) / 100,
      gridId: props.gridId || null,
    },
    current,
    peakHeatHour: maxTempHour,
    coldestWindChillHour: minFeelsHour,
    hours: hours.slice(0, 12),
  };
}

module.exports = {
  ...engine,
  parseWindSpeedMph,
  fetchHeatIndexSafety,
};
