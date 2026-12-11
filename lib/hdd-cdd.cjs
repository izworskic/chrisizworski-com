'use strict';

const gov = require('./gov-weather.cjs');
const engine = require('../public/assets/hdd-cdd-engine.js');

async function fetchHddCdd(lat, lon, opts = {}) {
  const now = opts.now || Date.now();
  const { info, props } = await gov.grid(lat, lon, opts);
  const tz = info.tz || 'America/New_York';
  const today = gov.localDate(now, tz);
  const year = today.slice(0, 4);
  const jan1 = `${year}-01-01`;
  const yesterday = gov.addDays(today, -1);
  const d30Ago = gov.addDays(today, -30);
  const fcDates = Array.from({ length: 7 }, (_, i) => gov.addDays(today, i));

  const acisMap = jan1 <= yesterday
    ? await gov.gridDailyTemps(lat, lon, jan1, yesterday, opts).catch(() => new Map())
    : new Map();

  let ytdHdd65 = 0;
  let ytdCdd65 = 0;
  let last30Hdd65 = 0;
  let last30Cdd65 = 0;
  const observedRows = [];

  for (let d = jan1; d <= yesterday; d = gov.addDays(d, 1)) {
    const obs = acisMap.get(d);
    if (obs && obs.hi !== null && obs.lo !== null) {
      const dd = engine.dailyDegreeDays(obs.hi, obs.lo, 65);
      ytdHdd65 += dd.hdd;
      ytdCdd65 += dd.cdd;
      if (d >= d30Ago) {
        last30Hdd65 += dd.hdd;
        last30Cdd65 += dd.cdd;
      }
      observedRows.push({ date: d, hi: obs.hi, lo: obs.lo, ...dd, kind: 'observed' });
    }
  }

  const hours = gov.hourlyFromGrid(props, now - 6 * gov.HOUR, now + 7.5 * gov.DAY);
  const fcDaily = gov.dailyFromGrid(props, hours, fcDates, { lat, lon, tz });

  let fc7Hdd65 = 0;
  let fc7Cdd65 = 0;
  const fcRows = [];
  for (const row of fcDaily) {
    if (row.hi !== null && row.lo !== null) {
      const dd = engine.dailyDegreeDays(row.hi, row.lo, 65);
      fc7Hdd65 += dd.hdd;
      fc7Cdd65 += dd.cdd;
      fcRows.push({ date: row.date, hi: row.hi, lo: row.lo, ...dd, kind: 'forecast' });
    }
  }

  return {
    checkedAt: new Date(now).toISOString(),
    location: { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, timezone: tz, today, year },
    observedDaysCount: observedRows.length,
    ytdHdd65: Math.round(ytdHdd65 * 10) / 10,
    ytdCdd65: Math.round(ytdCdd65 * 10) / 10,
    last30Hdd65: Math.round(last30Hdd65 * 10) / 10,
    last30Cdd65: Math.round(last30Cdd65 * 10) / 10,
    fc7Hdd65: Math.round(fc7Hdd65 * 10) / 10,
    fc7Cdd65: Math.round(fc7Cdd65 * 10) / 10,
    recentDays: [...observedRows.slice(-5), ...fcRows],
  };
}

module.exports = {
  ...engine,
  fetchHddCdd,
};
