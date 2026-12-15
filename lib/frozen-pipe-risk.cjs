'use strict';

const engine = require('../public/assets/frozen-pipe-engine.js');
const nws = require('./nws-point-hourly.cjs');

async function fetchFrozenPipeRisk(lat, lon) {
  const { forecast } = await nws.fetchPointAndFeed(lat, lon, 'forecastHourly');
  const periods = (forecast?.properties?.periods || []).slice(0, 72);
  const hours = periods.map((p) => {
    const tempF = typeof p.temperature === 'number' ? p.temperature : 45;
    const windMph = nws.parseWindSpeedMph(p.windSpeed);
    const windChillF = engine.computeWindChillF(tempF, windMph);
    return {
      startTime: p.startTime,
      tempF,
      windMph,
      windChillF,
      shortForecast: p.shortForecast || '',
    };
  });

  const summary = engine.summarizeFreezeWindow(hours);
  const coldHours = hours.filter((h) => h.tempF <= 34).slice(0, 18);

  return {
    checkedAt: new Date().toISOString(),
    location: { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 },
    summary,
    hours: coldHours.length ? coldHours : hours.slice(0, 12),
  };
}

module.exports = {
  ...engine,
  fetchFrozenPipeRisk,
};
