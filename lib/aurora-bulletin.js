'use strict';
const { parseKpForecast } = require('./aurora');
const url = 'https://services.swpc.noaa.gov/text/3-day-forecast.txt';
const block = 3 * 3600000;
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

// A whole UTC day can be absent from SWPC's JSON during rollover.
// Accept only a recent, complete, explicitly dated UTC table.
function parseBulletin(text, now) {
  if (typeof text !== 'string' || text.length > 65536) return null;
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const issue = /^:Issued:\s+(20\d\d) ([A-Z][a-z]{2}) +(\d{1,2}) (\d\d)(\d\d) UTC$/.exec(lines[1]);
  if (lines[0] !== ':Product: 3-Day Forecast' || !issue) return null;
  const month = months.indexOf(issue[2]);
  const first = Date.UTC(+issue[1], month, +issue[3]);
  if (month < 0 || new Date(first).getUTCDate() !== +issue[3] ||
      +issue[4] > 23 || +issue[5] > 59) return null;
  const at = first + (+issue[4] * 60 + +issue[5]) * 60000;
  if (!Number.isFinite(now) || at > now || now - at > 18 * 3600000) return null;

  const i = lines.findIndex(s => s.startsWith('NOAA Kp index breakdown '));
  if (i < 0) return null;
  const dates = Array.from({length:3}, (_, d) => new Date(first + d * 86400000));
  const columns = (lines[i + 1] || '').split(/\s+/);
  if (columns.length !== 6 || dates.some((date, j) =>
    columns[2*j] !== months[date.getUTCMonth()] || !/^\d{1,2}$/.test(columns[2*j+1]) ||
    +columns[2*j+1] !== date.getUTCDate())) return null;

  const rows = [];
  const pad = n => String(n).padStart(2, '0');
  for (let j = 0; j < 8; j++) {
    const cells = (lines[i+2+j] || '').replace(/\s*\(G[1-5]\)/g, '').split(/\s+/);
    if (cells.length !== 4 || cells[0] !== pad(j*3)+'-'+pad((j*3+3)%24)+'UT') return null;
    for (let d = 0; d < 3; d++) {
      const value = cells[d+1];
      if (!/^\d(?:\.\d{1,2})?$/.test(value) || +value > 9) return null;
      const time = dates[d].getTime() + j * block;
      if (time + block > now && time <= now + 24 * 3600000) {
        rows.push({time_tag:new Date(time).toISOString(), kp:+value, observed:'predicted'});
      }
    }
  }
  return {issued_at:new Date(at).toISOString(), rows};
}

function hasGap(primary, now) {
  const starts = new Set(primary.periods.map(row => Date.parse(row.time_tag)));
  for (let t = Math.floor(now / block) * block; t < now + 24 * 3600000; t += block) {
    if (!starts.has(t)) return true;
  }
  return false;
}

function supplement(primary, text, now) {
  const bulletin = parseBulletin(text, now);
  if (!bulletin) return primary;
  const starts = new Set(primary.periods.map(row => row.time_tag));
  const extra = bulletin.rows.filter(row => !starts.has(row.time_tag));
  if (!extra.length) return primary;
  const merged = parseKpForecast(primary.periods.concat(extra), now);
  const added = new Set(extra.map(row => row.time_tag));
  for (const row of merged.periods) {
    if (added.has(row.time_tag)) row.source = 'swpc_bulletin';
  }
  merged.bulletin = {url, issued_at:bulletin.issued_at, periods_added:extra.length};
  return merged;
}
module.exports = {url, hasGap, supplement};
