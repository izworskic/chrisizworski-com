(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ais-movement.js'));
  else root.MackinacStraits = factory(root.GreatLakesAisEvidence);
})(typeof window === 'object' ? window : this, function (ais) {
  'use strict';
  // Center span and local bridge axis come from the existing mackinac-ship-window.js
  // (USCG Light List No. 12640 center-span fog signal; axis 007 degrees). A test keeps them equal.
  const CENTER = Object.freeze({lat: 45 + 48 / 60 + 55.1 / 3600, lon: -(84 + 43 / 60 + 40.9 / 3600)});
  const AXIS_DEG = 7, RAD = Math.PI / 180, MI_PER_NM = 1.150779;
  const AREA = Object.freeze({south: 45.55, north: 46.15, west: -85.9, east: -83.9});
  // MBA: the navigation channel beneath the bridge is 3,000 ft wide.
  // The longitudinal window labels an observation near the span, not a witnessed crossing.
  const STRIP_MILES = 30, NEAR_SPAN_MILES = 0.6, HALF_CHANNEL_NM = 1500 * 0.3048 / 1852;
  const EAST = 97, WEST = 277; // perpendicular to the bridge axis
  // Public parks from the existing tracker atlas (public/assets/freighter-tracker.js).
  const PARKS = Object.freeze([
    {id: 'bridge-view', name: 'Bridge View Park', point: [45.84696, -84.72691], shore: 'St. Ignace · north shore'},
    {id: 'straits-state', name: 'Straits State Park', point: [45.854132, -84.720086], shore: 'St. Ignace · north shore'},
    {id: 'alexander-henry', name: 'Alexander Henry Park', point: [45.786847, -84.727695], shore: 'Mackinaw City · south shore'},
    {id: 'wawatam', name: 'Wawatam Park', point: [45.78317, -84.72307], shore: 'Mackinaw City · south shore'}
  ]);
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const angle = (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; };
  // Nautical miles east of the bridge axis (along) and north along it (cross).
  function project(lat, lon) {
    const north = (lat - CENTER.lat) * 60, east = (lon - CENTER.lon) * 60 * Math.cos(CENTER.lat * RAD);
    const s = Math.sin(AXIS_DEG * RAD), c = Math.cos(AXIS_DEG * RAD);
    return {along: east * c - north * s, cross: east * s + north * c};
  }
  const milesEast = (lat, lon) => Math.round(project(lat, lon).along * MI_PER_NM * 100) / 100;
  const cargo = t => Number.isInteger(t) && t >= 70 && t <= 89;

  function describe(v, now) {
    if (!finite(v?.lat) || !finite(v?.lon) || !/^\d{9}$/.test(String(v?.mmsi)) || !cargo(v?.shipType)) return null;
    const t = ais.utcMs(v.seen), age = now - t;
    if (!Number.isFinite(t) || age < 0 || age > ais.MAX_AGE_MS) return null;
    if (v.lat < AREA.south || v.lat > AREA.north || v.lon < AREA.west || v.lon > AREA.east) return null;
    const {along, cross} = project(v.lat, v.lon);
    const east = along * MI_PER_NM, dist = Math.abs(east);
    const motion = ais.motion(v, now);
    const speed = motion.state === 'unknown' ? null : v.speedKnots;
    const course = motion.courseOverGround;
    let heading = 'unknown';
    if (motion.state === 'low-reported-speed') heading = 'stopped';
    else if (motion.approachEligible) heading = angle(course, EAST) <= 60 ? 'east' : angle(course, WEST) <= 60 ? 'west' : 'unknown';
    const side = east < 0 ? 'west' : 'east';
    const nearSpan = dist <= NEAR_SPAN_MILES;
    let status;
    if (motion.state === 'unknown') status = 'position';
    else if (heading === 'stopped') status = 'stopped';
    else if (nearSpan && Math.abs(cross) > HALF_CHANNEL_NM) status = 'off-span';
    else if (nearSpan && heading !== 'unknown') status = 'under';
    else if ((side === 'west' && heading === 'east') || (side === 'east' && heading === 'west')) status = 'approaching';
    else if (heading === 'east' || heading === 'west') status = 'leaving';
    else status = 'unclear';
    return {mmsi: String(v.mmsi), name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 60) : 'Unnamed vessel',
      point: [v.lat, v.lon], milesEast: east, miles: Math.round(dist * 10) / 10, side, heading, speed, course, status,
      toward: heading === 'east' ? 'Lake Huron' : heading === 'west' ? 'Lake Michigan' : null,
      destination: typeof v.destination === 'string' ? v.destination.trim().slice(0, 40) : '', ageMinutes: Math.floor(age / 60000)};
  }

  const ORDER = {under: 0, approaching: 1, stopped: 2, leaving: 3, unclear: 4, 'off-span': 4, position: 5};
  function classify(vessels, now) {
    const all = ais.latestReports(Array.isArray(vessels) ? vessels : []).map(v => describe(v, now)).filter(Boolean)
      .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.miles - b.miles);
    return {all, under: all.filter(s => s.status === 'under'), approaching: all.filter(s => s.status === 'approaching'), others: all.filter(s => !['under', 'approaching'].includes(s.status))};
  }
  // Horizontal strip position, 0 (30 mi west) to 100 (30 mi east), bridge at 50.
  const stripPercent = milesE => Math.max(0, Math.min(100, 50 + milesE / STRIP_MILES * 50));
  return Object.freeze({CENTER, AXIS_DEG, PARKS, STRIP_MILES, project, milesEast, describe, classify, stripPercent});
});
