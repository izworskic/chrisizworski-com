// Welland shore visits. An observed position, a visitor-entered Seaway time
// and a published order of turn are separate inputs. Never derive one from another.
(function (root, build) {
  if (typeof module === 'object' && module.exports) {
    module.exports = build(require('./ais-movement'), require('./welland-viewing-intelligence'));
  } else root.WellandWatch = build(root.GreatLakesAisEvidence, root.WellandViewingIntelligence);
})(typeof window === 'object' ? window : this, function (ais, viewing) {
  'use strict';
  const minute = 60000;
  const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  function local(ms) {
    const parts = Object.fromEntries(calendar.formatToParts(ms).map(p=>[p.type,p.value]));
    return { day: parts.year+'-'+parts.month+'-'+parts.day, time: parts.hour+':'+parts.minute };
  }
  function visit(now, {lock, day, time, travel, stay}) {
    if (!['3','7','8'].includes(lock) || ![0,1].includes(day) ||
        !Number.isFinite(now) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
        !Number.isInteger(travel) || travel<0 || travel>1440 ||
        !Number.isInteger(stay) || stay<1 || stay>720) return {status:'invalid'};
    // Advance a local date label. Test both Ontario offsets against the actual
    // timezone so nonexistent and repeated clock times cannot silently move.
    const date = new Date(Date.parse(local(now).day+'T00:00Z')+day*86400000).toISOString().slice(0,10);
    const times = [4,5].map(h=>Date.parse(date+'T'+time+'Z')+h*60*minute)
      .filter(ms=>local(ms).day===date && local(ms).time===time);
    if (times.length!==1) return {status:'clock-change'};
    const eta=times[0], start=Math.floor(now/minute)*minute+travel*minute,end=start+stay*minute;
    const latest=eta-travel*minute, earliest=latest-stay*minute;
    return {lock,eta,start,end,earliest,latest,
      status:eta<start-travel*minute?'past':eta<start?'before':eta>end?'after':'within'};
  }

  // Only keep the last two distinct reports for the same vessel, in this tab.
  // Never restore a position after an error or extend freshness on a cache hit.
  function observations(data, now, previous = new Map(), lastCheck = -Infinity) {
    const checked = ais.utcMs(data?.checkedAt);
    if (!Number.isFinite(now) || data?.ok!==true || !Array.isArray(data.vessels) || data.vessels.length>4096 ||
        !Number.isFinite(checked) || checked>now || now-checked>viewing.CHECK_AGE ||
        checked<lastCheck) return null;
    const current = new Map();
    const rows=data.vessels.filter(v=>typeof v?.mmsi==='string' && /^\d{9}$/.test(v.mmsi));
    const newest=new Map(ais.latestReports(rows).map(v=>[v.mmsi,v]));
    // The common movement filter handles conflicting positions and speeds.
    // Also disallow contradictory identities or ship types at that instant.
    for (const row of rows) {
      const v=newest.get(row.mmsi);
      if (v && ais.utcMs(row.seen)===ais.utcMs(v.seen) &&
          (row.name!==v.name || row.shipType!==v.shipType)) newest.delete(row.mmsi);
    }
    for (const v of newest.values()) {
      if (v.name!=null && (typeof v.name!=='string'||v.name.length>100)) continue;
      if (!ais.positionFresh(v,now) || ais.utcMs(v.seen)>checked ||
          v.lat<42.83 || v.lat>43.28 || v.lon< -79.34 || v.lon> -79.10) continue;
      const prev = previous.get(v.mmsi);
      const at = ais.utcMs(v.seen);
      let before = null;
      if (prev) {
        if (at<prev.at || (at===prev.at && ['lat','lon','name','shipType','course','speedKnots','heading']
            .some(key=>v[key]!==prev.v[key]))) continue;
        if (v.name && prev.v.name===v.name) before=at===prev.at?prev.before:prev.v;
      }
      current.set(v.mmsi,{v,at,before});
    }
    return {current,checked};
  }
  function change(pair, lock, now) {
    if (!pair?.before || !lock) return null;
    const {v,before,at}=pair;
    const prior=ais.utcMs(before.seen), elapsed=at-prior;
    if (prior>now || at>now || elapsed<minute || now-prior>viewing.REPORT_AGE ||
        !ais.positionFresh(before,now) || !ais.positionFresh(v,now)) return null;
    const previous=viewing.distanceKm(lock,before), distance=viewing.distanceKm(lock,v);
    const delta=previous-distance;
    // Suppress tiny differences, large jumps and comparisons outside the 5 km board.
    if (Math.max(previous,distance)>5 || Math.abs(delta)<0.15 ||
        viewing.distanceKm(v,before)/(elapsed/minute)>1) return null;
    return {previous,distance,prior,at,delta};
  }
  return Object.freeze({visit,observations,change,local});
});
