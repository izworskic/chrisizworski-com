'use strict';
// Public calendar. Never read private traffic, revenue or search records here.
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../benchmarks/seasonal-investment.json');
const readQueue = () => fs.readFileSync(path.resolve(__dirname, '../docs/GROWTH_QUEUE.md'), 'utf8');
const day = 86400000;

function detroitDay(now = Date.now()) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Detroit'}).format(now);
}

function calendar(date, spent = {}, source = readQueue()) {
  const today = Date.parse(date);
  if (!Number.isFinite(today) || new Date(today).toISOString().slice(0,10) !== date)
    throw Error('Expected a valid YYYY-MM-DD');
  const month = Number(date.slice(5,7));
  const shares = policy.capacity.find(row => row.months.includes(month))?.shares;
  const areas = Object.keys(policy.capacity[0].shares);
  if (!spent || typeof spent !== 'object' || Array.isArray(spent) ||
      Object.entries(spent).some(([k,v]) => !areas.includes(k) || !Number.isFinite(v) || v<0 || v>10000))
    throw Error('Expected nonnegative monthly effort days by area');
  const used = Object.values(spent).reduce((sum,v)=>sum+v,0);
  const rows = new Map(source.split('\n').filter(line => /^\| G-\d{3} \|/.test(line))
    .map(line => line.split('|').map(v => v.trim())).map(row => [row[1],row]));
  const candidates = [];
  for (const item of policy.work) {
    const row = rows.get(item.id);
    if (!row) throw Error('Missing growth item '+item.id);
    if (row[6] !== 'open') continue;
    const active = offset => {
      const md = new Date(today + offset*day).toISOString().slice(5,10);
      return item.start <= item.end ? md >= item.start && md <= item.end :
        md >= item.start || md <= item.end;
    };
    const days = Array.from({length:policy.horizons.at(-1)}, (_,i)=>active(i));
    const lead = days.indexOf(true);
    if (lead < 0 || lead > policy.prepareDays) continue;
    const share = shares?.[item.area] ?? null;
    candidates.push({id:item.id, area:item.area, stage:lead ? 'prepare' : 'in season',
      startsInDays:lead, activeDays:policy.horizons.map(h=>days.slice(0,h).filter(Boolean).length),
      focus:row[4], targetPercent:share, preparationPriority:item.priorityMonths?.includes(month) ?? false,
      // Prefer the largest shortfall after one additional day of effort.
      gap:share === null ? 0 : (used+1)*share/100 - (spent[item.area] || 0)});
  }
  candidates.sort((a,b)=>b.gap-a.gap || b.preparationPriority-a.preparationPriority || a.startsInDays-b.startsInDays);
  const shortlist = candidates.map(({gap,...row})=>row);
  return {date, horizons:policy.horizons, capacity:shares ?? null,
    firstResearch:shares ? shortlist[0]?.id ?? null : null, shortlist,
    guidance: 'Planning only. Apply identity, incident, live ownership and evidence checks first. Use Part A for the complete inventory and any month without an allocation.'};
}

module.exports = {calendar, detroitDay};
if (require.main === module) {
  try {
    const [date = detroitDay(), effort = '{}', ...extra] = process.argv.slice(2);
    if (extra.length) throw Error('Unexpected argument');
    console.log(JSON.stringify(calendar(date,JSON.parse(effort)),null,2));
  } catch {
    console.error('Usage: node scripts/growth-next.cjs [YYYY-MM-DD] [monthly-effort-json] (check calendar and queue)');
    process.exitCode = 1;
  }
}
