'use strict';
// Public planning dates only. Search, usage and revenue evidence stay private.
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../benchmarks/seasonal-investment.json');
const readQueue = () => fs.readFileSync(path.resolve(__dirname, '../docs/GROWTH_QUEUE.md'), 'utf8');
const day = 86400000;

function detroitDay(now = Date.now()) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Detroit'}).format(now);
}

// Treat local date labels as whole days so a daylight saving shift cannot skip a review.
function datesFrom(date) {
  const today = Date.parse(date);
  if (!Number.isFinite(today) || new Date(today).toISOString().slice(0,10) !== date)
    throw Error('Expected a valid YYYY-MM-DD');
  return i => new Date(today+i*day).toISOString().slice(0,10);
}

function within(md, start, end) {
  return start <= end ? md >= start && md <= end : md >= start || md <= end;
}

function windows(date) {
  const at = datesFrom(date);
  const days = Array.from({length: policy.horizons.at(-1)}, (_,i)=>at(i).slice(5));
  return policy.work.map(item=>{
    const active = days.map(md=>within(md,item.start,item.end));
    const lead = active.indexOf(true);
    const remaining = active.indexOf(false);
    const focus = md=>Boolean(item.focusWindow && within(md,...item.focusWindow));
    const closing = remaining > 0 && remaining <= 14;
    return {
      id:item.id, area:item.area, maritime:item.maritime,
      eligible:lead >= 0 && lead <= policy.prepareDays,
      stage:lead === 0 ? 'in season' : 'prepare',
      startsInDays:lead < 0 ? null : lead,
      activeDays:policy.horizons.map(h=>active.slice(0,h).filter(Boolean).length),
      inFocus:focus(days[0]), closing,
      action:closing ? 'small repairs and review' : !lead ? 'maintain' :
        lead > 42 ? 'prepare' : lead >= 28 ? 'finish' : 'check readiness',
      startsThisWeek:lead >= 0 && lead < 7,
      endsThisWeek:remaining > 0 && remaining <= 7,
      focusStartsThisWeek:days.slice(0,7).some(md=>md===item.focusWindow?.[0]),
    };
  });
}

function calendar(date, spent = {}, source = readQueue()) {
  const at = datesFrom(date);
  const month = Number(date.slice(5,7));
  const shares = policy.capacity.find(row => row.months.includes(month)).shares;
  if (!spent || typeof spent !== 'object' || Array.isArray(spent) ||
      Object.entries(spent).some(([k,v]) => !Object.hasOwn(shares,k) || !Number.isFinite(v) || v<0 || v>10000))
    throw Error('Expected nonnegative monthly effort days by area');
  const used = Object.values(spent).reduce((sum,v)=>sum+v,0);
  const rows = new Map(source.split('\n').filter(line => /^\| G-\d{3} \|/.test(line))
    .map(line => line.split('|').map(v => v.trim())).map(row => [row[1],row]));
  const candidates = [], revisit = [];
  for (const item of windows(date)) {
    const row = rows.get(item.id);
    if (!row) throw Error('Missing growth item '+item.id);
    if (!item.eligible) continue;
    if (row[6] !== 'open') {
      // A new season can prompt a review. It never reopens a shipped change.
      if (['shipped','won','no-effect','hurt'].includes(row[6]) &&
          (item.focusStartsThisWeek || item.startsThisWeek)) revisit.push(item.id);
      continue;
    }
    const share = shares[item.area];
    candidates.push({...item, focus:row[4], targetPercent:share,
      gap:(used+1)*share/100 - (spent[item.area] || 0)});
  }
  candidates.sort((a,b)=>b.gap-a.gap || a.closing-b.closing ||
    b.inFocus-a.inFocus || a.startsInDays-b.startsInDays);
  const shortlist = candidates.map(({gap,eligible,...row})=>row);
  const work = shortlist.filter(r=>r.area!=='yield');
  const first = match => work.find(match)?.id ?? null;
  const ids = match => work.filter(match).map(t=>t.id);
  return {date, horizons:policy.horizons, capacity:shares,
    firstResearch:shortlist.find(r=>r.targetPercent>0 && !r.closing)?.id ?? null,
    weekly:{
      through:at(6), nextReview:at(7),
      current:first(r=>r.startsInDays===0 && !r.closing),
      prepare:first(r=>r.startsInDays>=28),
      startNow:ids(r=>r.startsInDays>=60),
      finish:ids(r=>r.action==='finish'),
      checkReadiness:ids(r=>r.action==='check readiness'),
      starts:ids(r=>r.startsThisWeek), ends:ids(r=>r.endsThisWeek),
      focusChanges:ids(r=>r.focusStartsThisWeek), maintenanceOnly:ids(r=>r.closing), revisit,
    },
    shortlist,
    guidance:'Check identity, incidents, ownership and evidence first. Use docs/DECISION_VALUE.md to show what combining evidence lets a visitor decide before ranking improvements by revenue. Dates are planning assumptions. Compare current needs with the next season every week. Confirm local conditions before changing work.'};
}

module.exports = {calendar, detroitDay, windows};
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
