(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MackinacShipWindow = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';

  // USCG Light List No. 12640, center span fog signal. Gate is a conservative
  // 0.22-nm half-width within the 3,000-ft navigation channel. Local bridge
  // axis 007° is approximated from the USCG center-span notice geometry.
  // This local spectator transect is not a nautical route or a chart.
  const ORIGIN = Object.freeze({lat: 45 + 48 / 60 + 55.1 / 3600, lon: -(84 + 43 / 60 + 40.9 / 3600)});
  const RAD = Math.PI / 180;
  const HALF_GATE_NM = 0.22;
  const MAX_FIX_AGE = 4 * 60000;
  const MAX_PAIR_GAP = 7 * 60000;
  const MAX_LEAD = 35 * 60000;
  const plausible = n => typeof n === 'number' && Number.isFinite(n);
  const stamp = fix => typeof fix?.seen === 'string' && /Z$/.test(fix.seen) ? Date.parse(fix.seen) : NaN;
  const inStudyArea = fix => plausible(fix?.lat) && plausible(fix?.lon) && fix.lat >= 45.77 && fix.lat <= 45.88 && fix.lon >= -84.93 && fix.lon <= -84.50;
  const isCargo = fix => Number.isInteger(fix?.shipType) && fix.shipType >= 70 && fix.shipType <= 89;
  const aligned = (a, b, max) => Math.abs((a - b + 540) % 360 - 180) <= max;
  const angle = (east, north) => (Math.atan2(east, north) / RAD + 360) % 360;

  function project(fix) {
    const north = (fix.lat - ORIGIN.lat) * 60;
    const east = (fix.lon - ORIGIN.lon) * 60 * Math.cos(ORIGIN.lat * RAD);
    const s = Math.sin(7 * RAD), c = Math.cos(7 * RAD);
    return {along: east * c - north * s, cross: east * s + north * c, east, north};
  }

  function estimate(prev, fix, now) {
    if (!inStudyArea(prev) || !inStudyArea(fix) || !isCargo(prev) || !isCargo(fix) ||
      typeof fix.mmsi !== 'string' || !/^\d{9}$/.test(fix.mmsi) || prev.mmsi !== fix.mmsi ||
      typeof fix.source !== 'string' || !fix.source || fix.source === 'unknown' || fix.source !== prev.source) return null;
    const current = stamp(fix), prior = stamp(prev), elapsed = current - prior;
    if (!Number.isFinite(elapsed) || elapsed < 30000 || elapsed > MAX_PAIR_GAP || !Number.isFinite(now) ||
      current > now || now - current > MAX_FIX_AGE) return null;
    if (![prev.speedKnots, fix.speedKnots].every(s => plausible(s) && s >= 5 && s <= 22) ||
      ![prev.course, fix.course].every(c => plausible(c) && c >= 0 && c < 360)) return null;
    const a = project(prev), b = project(fix);
    const stepE = b.east - a.east, stepN = b.north - a.north;
    const movement = Math.hypot(stepE, stepN);
    const measuredSpeed = movement * 3600000 / elapsed;
    if (movement < 0.07 || measuredSpeed < 4 || measuredSpeed > 24 ||
      Math.abs(measuredSpeed - fix.speedKnots) > 4 || Math.abs(prev.speedKnots - fix.speedKnots) > 4) return null;
    const actualCourse = angle(stepE, stepN);
    if (!aligned(actualCourse, fix.course, 12) || !aligned(prev.course, fix.course, 12)) return null;
    const side = Math.sign(b.along), stepX = b.along - a.along;
    if (side === 0 || Math.sign(a.along) !== side || Math.sign(stepX) === side || Math.abs(stepX) < 0.05 ||
      Math.abs(b.along) < 0.14 || Math.abs(b.along) > 6.5 ||
      !aligned(fix.course, side < 0 ? 97 : 277, 22)) return null;
    const ratio = -b.along / stepX;
    const projectedCross = b.cross + (b.cross - a.cross) * ratio;
    const cogAlong = Math.sin((fix.course - 7) * RAD);
    const cogCross = Math.cos((fix.course - 7) * RAD);
    const reportedCross = b.cross - b.along * cogCross / cogAlong;
    if (Math.abs(projectedCross) > HALF_GATE_NM || Math.abs(reportedCross) > HALF_GATE_NM) return null;
    const lead = elapsed * ratio;
    const aisLead = Math.abs(b.along / (fix.speedKnots * cogAlong)) * 3600000;
    if (lead > MAX_LEAD || aisLead > MAX_LEAD || Math.abs(aisLead - lead) > 6 * 60000) return null;
    const midpoint = current + (lead + aisLead) / 2;
    if (midpoint <= now) return null;
    const margin = Math.max(7 * 60000, Math.abs(aisLead - lead) + lead * .22);
    return {source: fix.source, name: fix.name || 'MMSI ' + fix.mmsi, mmsi: fix.mmsi, seen: current,
      direction: side < 0 ? 'Eastbound · toward Lake Huron' : 'Westbound · toward Lake Michigan',
      midpoint, start: Math.max(now, midpoint - margin), end: midpoint + margin};
  }

  function createWatch() {
    const tracks = new Map();
    return {
      update(vessels, now) {
        for (const [mmsi, pair] of tracks) if (now - stamp(pair.at(-1)) > MAX_FIX_AGE + MAX_PAIR_GAP) tracks.delete(mmsi);
        for (const fix of vessels) {
          const seen = stamp(fix);
          if (!Number.isFinite(seen) || seen > now || now - seen > MAX_FIX_AGE ||
            typeof fix?.mmsi !== 'string' || !/^\d{9}$/.test(fix.mmsi)) continue;
          const existing = tracks.get(fix.mmsi) || [];
          if (!existing.length && (!inStudyArea(fix) || !isCargo(fix))) continue;
          const last = existing.at(-1);
          // Preserve recent reported turns, stops, lost classification and provider
          // changes as evidence barriers. Never skip a newer distinct observation.
          if (!last || seen > stamp(last)) tracks.set(fix.mmsi, [...existing.slice(-1), fix]);
          else if (seen === stamp(last) && ['lat','lon','course','speedKnots','shipType','source'].some(k => last[k] !== fix[k])) {
            // Same-time contradictory fixes cannot be resolved by feed order.
            tracks.set(fix.mmsi, [...existing.slice(0,-1), {...fix,course:null,source:null}]);
          }
        }
      },
      next(vessels, now) {
        const arrivals = [];
        for (const fix of vessels) {
          const track = tracks.get(fix.mmsi) || [];
          if (track.length !== 2 || stamp(fix) !== stamp(track[1])) continue;
          const arrival = estimate(track[0], track[1], now);
          if (arrival) arrivals.push(arrival);
        }
        arrivals.sort((a, b) => a.midpoint - b.midpoint || a.mmsi.localeCompare(b.mmsi));
        return arrivals[0] || null;
      }
    };
  }
  const detroitClock = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23', timeZone: 'America/Detroit'
  });
  function detroitMinute(timestamp) {
    const fields = detroitClock.formatToParts(timestamp);
    return Number(fields.find(f => f.type === 'hour').value) * 60 +
      Number(fields.find(f => f.type === 'minute').value);
  }
  // Conservative local daylight planning window (not operating hours).
  // Nothing here verifies the park or its facilities are open.
  function daytimeShoreWindow(window) {
    if (!plausible(window?.start) || !plausible(window?.end) || window.end < window.start ||
      window.end - window.start > 2 * 3600000 ||
      !Number.isFinite(new Date(window.start).getTime()) || !Number.isFinite(new Date(window.end).getTime())) return false;
    const earliestArrival = Math.floor((window.start - 5 * 60000) / 60000) * 60000;
    const latestShown = Math.ceil(window.end / 60000) * 60000;
    return detroitMinute(earliestArrival) >= 10 * 60 && detroitMinute(latestShown) <= 16 * 60 &&
      detroitMinute(latestShown) >= detroitMinute(earliestArrival);
  }
  // Editorial five-minute settling buffer, not a route or parking forecast.
  // Only show a time for people already nearby who still have >=5 minutes
  // before that target. Round towards arriving earlier, never later.
  function shoreTarget(window, now) {
    if (!daytimeShoreWindow(window) || !plausible(now)) return null;
    const target = Math.floor((window.start - 5 * 60000) / 60000) * 60000;
    return target - now >= 5 * 60000 ? target : null;
  }
  return Object.freeze({ORIGIN, HALF_GATE_NM, MAX_FIX_AGE, createWatch, estimate, project, daytimeShoreWindow, shoreTarget});
});
