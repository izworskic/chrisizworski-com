'use strict';

const engine = require('../public/assets/dew-point-engine.js');
const nws = require('./nws-point-hourly.cjs');

function cToF(c) {
  return typeof c === 'number' && Number.isFinite(c) ? Math.round(((c * 9) / 5 + 32) * 10) / 10 : null;
}

async function fetchDewPointWindow(lat, lon) {
  const { forecast } = await nws.fetchPointAndFeed(lat, lon, 'forecastHourly');
  const periods = (forecast?.properties?.periods || []).slice(0, 48);

  const hours = periods.map((p) => {
    const tempF = typeof p.temperature === 'number' ? p.temperature : 65;
    const rh = typeof p.relativeHumidity?.value === 'number' ? Math.round(p.relativeHumidity.value) : 55;
    const nwsDp = p.dewpoint?.unitCode === 'wmoUnit:degC' ? cToF(p.dewpoint.value) : null;
    const precipChancePct = typeof p.probabilityOfPrecipitation?.value === 'number' ? p.probabilityOfPrecipitation.value : 0;
    const evalRes = engine.evaluatePaintHour({ tempF, rh, dewPointF: nwsDp, precipChancePct });
    return {
      startTime: p.startTime,
      tempF,
      rh,
      precipChancePct,
      shortForecast: p.shortForecast || '',
      ...evalRes,
    };
  });

  const goHoursCount = hours.filter((h) => h.paintStatus === 'GO').length;
  return {
    checkedAt: new Date().toISOString(),
    location: { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 },
    current: hours[0] || null,
    goHoursCount,
    hours: hours.slice(0, 24),
  };
}

module.exports = {
  ...engine,
  fetchDewPointWindow,
};
