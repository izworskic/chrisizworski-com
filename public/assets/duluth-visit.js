// Visitor time only. The canal engine still owns vessel selection and every
// passage estimate. Compare intervals as at the Soo, never a sighting probability.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.DuluthVisit = make();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  const minute = 60000;
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone:'America/Chicago', year:'numeric', month:'2-digit', day:'2-digit',
    hourCycle:'h23', hour:'2-digit', minute:'2-digit'
  });
  function local(ms) {
    const p = Object.fromEntries(clock.formatToParts(ms).map(x=>[x.type, x.value]));
    return {date:p.year+'-'+p.month+'-'+p.day, time:p.hour+':'+p.minute};
  }
  function dates(now) {
    const today = local(now).date;
    return [today, new Date(Date.parse(today+'T00:00Z')+86400000).toISOString().slice(0,10)];
  }
  // As in Welland, round-trip both possible offsets against the local clock.
  // Never silently move a deadline across midnight or through a DST change.
  function instant(date, time) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
    const wall = Date.parse(date+'T'+time+'Z');
    if (!Number.isFinite(wall)) return null;
    const valid = [5,6].map(offset=>wall + offset*60*minute).filter(ms=>{
      const d = local(ms);
      return d.date === date && d.time === time;
    });
    return valid.length === 1 ? valid[0] : null;
  }
  function classify(ship, now, travel, until) {
    const start = Date.parse(ship?.window?.start);
    const mid = Date.parse(ship?.window?.midpoint);
    const end = Date.parse(ship?.window?.end);
    const age = now - Date.parse(ship?.seen);
    if (!(age >= 0 && age <= 15*minute && mid > now && start <= mid && mid <= end && start < end))
      return {kind:'unknown'};
    if (!Number.isInteger(travel) || travel < 0 || travel > 720 || (until !== null && !Number.isFinite(until)))
      return {kind:'invalid'};
    const arrival = now + travel*minute, leave = start - travel*minute;
    const base = {start,end,arrival,leave,until};
    if (until !== null && until <= now) return {kind:'expired',...base};
    if (until !== null && until <= arrival) return {kind:'no-time',...base};
    if (arrival >= end) return {kind:'late',...base};
    if (until !== null && until <= start) return {kind:'early',...base};
    const from = Math.max(start,arrival), to = until === null ? end : Math.min(until,end);
    // Do not present a window of a few seconds as a useful visit.
    const kind = to-from < minute ? 'tight' :
      until === null ? 'open' : from===start && to===end ? 'full' : 'partial';
    return {kind,...base,from,to};
  }
  function alternative(ships, current, now, travel, until) {
    const options = ships.filter(s=>s.mmsi!==current.mmsi)
      .map(ship=>({ship,fit:classify(ship,now,travel,until)}))
      .filter(({fit})=>fit.kind==='full'||fit.kind==='partial'||(fit.kind==='open' && fit.start>=fit.arrival));
    options.sort((a,b)=>Number(a.fit.kind==='partial')-Number(b.fit.kind==='partial')||a.fit.from-b.fit.from);
    return options[0] || null;
  }
  return {dates,instant,classify,alternative};
});
