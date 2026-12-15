'use strict';

const gov = require('./gov-weather.cjs');
const engine = require('../public/assets/gdd-timing-engine.js');

async function fetchGddTiming(lat, lon, opts = {}) {
  const now = opts.now || Date.now();
  const { info, props } = await gov.grid(lat, lon, opts);
  const tz = info.tz || 'America/New_York';
  const today = gov.localDate(now, tz);
  const year = today.slice(0, 4);
  const jan1 = `${year}-01-01`;
  const yesterday = gov.addDays(today, -1);
  const fcDates = Array.from({ length: 7 }, (_, i) => gov.addDays(today, i));

  const acisMap = jan1 <= yesterday
    ? await gov.gridDailyTemps(lat, lon, jan1, yesterday, opts).catch(() => new Map())
    : new Map();

  let ytdGdd50 = 0;
  const recentObserved = [];
  for (let d = jan1; d <= yesterday; d = gov.addDays(d, 1)) {
    const obs = acisMap.get(d);
    if (obs && obs.hi !== null && obs.lo !== null) {
      const g = engine.dailyGdd(obs.hi, obs.lo, 50);
      ytdGdd50 += g;
      recentObserved.push({ date: d, hi: obs.hi, lo: obs.lo, gdd50: g, kind: 'observed' });
    }
  }
  ytdGdd50 = Math.round(ytdGdd50 * 10) / 10;

  const hours = gov.hourlyFromGrid(props, now - 6 * gov.HOUR, now + 7.5 * gov.DAY);
  const fcDaily = gov.dailyFromGrid(props, hours, fcDates, { lat, lon, tz });

  let fcAdd = 0;
  const fcRows = [];
  for (const row of fcDaily) {
    if (row.hi !== null && row.lo !== null) {
      const g = engine.dailyGdd(row.hi, row.lo, 50);
      fcAdd += g;
      fcRows.push({ date: row.date, hi: row.hi, lo: row.lo, gdd50: g, kind: 'forecast' });
    }
  }

  const projected7dGdd50 = Math.round((ytdGdd50 + fcAdd) * 10) / 10;
  const milestones = engine.classifyGddMilestones(ytdGdd50, projected7dGdd50);

  return {
    checkedAt: new Date(now).toISOString(),
    location: {
      lat: Math.round(lat * 100) / 100,
      lon: Math.round(lon * 100) / 100,
      timezone: tz,
      today,
      year,
    },
    observedDaysCount: recentObserved.length,
    ytdGdd50,
    projected7dGdd50,
    milestones,
    recentDays: [...recentObserved.slice(-5), ...fcRows],
  };
}

module.exports = {
  ...engine,
  fetchGddTiming,
};
