'use strict';

const engine = require('../public/assets/roof-snow-engine.js');
const nws = require('./nws-point-hourly.cjs');

async function fetchRoofSnowRisk(lat, lon) {
  const { forecast } = await nws.fetchPointAndFeed(lat, lon, 'forecast');
  const periods = forecast?.properties?.periods || [];
  const iceDam = engine.analyzeFreezeThawPeriods(periods);
  return {
    checkedAt: new Date().toISOString(),
    location: { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 },
    iceDam,
  };
}

module.exports = {
  ...engine,
  fetchRoofSnowRisk,
};
