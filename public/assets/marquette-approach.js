(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ais-movement.js'));
  else root.MarquetteApproach = factory(root.GreatLakesAisEvidence);
})(typeof window === 'object' ? window : this, function (ais) {
  'use strict';
  // Dock face lines are copied from public/marquette-ore-dock/watch-core.mjs (OSM way 216267672,
  // side names from NOAA Coast Pilot 6). A test keeps them identical.
  const ORE_FACE = [[46.5806475, -87.3894793], [46.5775844, -87.3856410]];
  const OTHER_FACE = [[46.5805625, -87.3895686], [46.5774832, -87.3858330]];
  const DOCK = [(ORE_FACE[0][0] + ORE_FACE[1][0] + OTHER_FACE[0][0] + OTHER_FACE[1][0]) / 4, (ORE_FACE[0][1] + ORE_FACE[1][1] + OTHER_FACE[0][1] + OTHER_FACE[1][1]) / 4];
  const FACE_MIN_M = 3, FACE_MAX_M = 85, DOCK_AREA_KM = 0.6, HARBOR_KM = 4, DIAL_MILES = 60, WATCH_MILES = 150, ALIGN_DEG = 25, MOVING_KNOTS = 3;
  const MARQUETTE_DESTINATION = /\b(MARQUETTE|MQT|PRESQUE\s*ISLE)\b/i;
  // Reference directions from the dock, computed from these coordinates by bearing().
  const PLACES = Object.freeze([
    {id: 'soo', name: 'Soo Locks', point: [46.5034, -84.3511]},
    {id: 'duluth', name: 'Duluth', point: [46.7794, -92.0931]},
    {id: 'thunder-bay', name: 'Thunder Bay', point: [48.4282, -89.2196]}
  ]);
  const R_MI = 3958.8, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  function miles(a, b) {
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R_MI * Math.asin(Math.sqrt(h));
  }
  function bearing(a, b) {
    const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
    const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }
  const angle = (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; };
  const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const compass = b => COMPASS[Math.round(b / 45) % 8];
  // Local metres east/north of the dock.
  const local = p => [(p[1] - DOCK[1]) * 111195 * Math.cos(rad(DOCK[0])), (p[0] - DOCK[0]) * 111195];
  function faceOffset(p, face) {
    const [a, b] = face.map(local), q = local(p), v = [b[0] - a[0], b[1] - a[1]], w = [q[0] - a[0], q[1] - a[1]];
    const len2 = v[0] ** 2 + v[1] ** 2, f = (w[0] * v[0] + w[1] * v[1]) / len2;
    if (f < 0 || f > 1) return null;
    return Math.hypot(w[0] - f * v[0], w[1] - f * v[1]);
  }
  // Which side of the dock a single report sits on, using the dock's own centre line.
  function dockSide(p) {
    const ore = faceOffset(p, ORE_FACE), other = faceOffset(p, OTHER_FACE);
    if (ore === null || other === null) return null;
    const side = ore < other ? 'ore' : 'other', d = Math.min(ore, other);
    return d >= FACE_MIN_M && d <= FACE_MAX_M ? side : null;
  }

  function describe(v, now) {
    if (!finite(v?.lat) || !finite(v?.lon) || !/^\d{9}$/.test(String(v?.mmsi))) return null;
    const t = ais.utcMs(v.seen), age = now - t;
    if (!Number.isFinite(t) || age < 0 || age > ais.MAX_AGE_MS) return null;
    const p = [v.lat, v.lon], dist = miles(p, DOCK), km = dist * 1.609344;
    if (dist > WATCH_MILES) return null;
    const speed = finite(v.speedKnots) && v.speedKnots >= 0 && v.speedKnots < 102.2 ? v.speedKnots : null;
    const motion = ais.motion(v, now), course = motion.courseOverGround;
    const destination = typeof v.destination === 'string' ? v.destination.trim().slice(0, 40) : '';
    const toDock = bearing(p, DOCK), fromDock = bearing(DOCK, p);
    const pointed = motion.approachEligible && speed !== null && speed >= MOVING_KNOTS && course !== null && angle(course, toDock) <= ALIGN_DEG;
    const reportsMarquette = MARQUETTE_DESTINATION.test(destination);
    let status;
    if (km <= DOCK_AREA_KM) status = 'dock';
    else if (km <= HARBOR_KM) status = 'harbor';
    else if (pointed) status = 'inbound';
    else if (reportsMarquette) status = 'destination';
    else status = 'other';
    return {mmsi: String(v.mmsi), name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 60) : 'Unnamed vessel',
      point: p, miles: Math.round(dist * 10) / 10, fromDock: Math.round(fromDock), direction: compass(fromDock), course, speed,
      motion: motion.state, stopped: motion.state === 'low-reported-speed', side: status === 'dock' ? dockSide(p) : null, destination, reportsMarquette, pointed,
      status, ageMinutes: Math.floor(age / 60000)};
  }

  const ORDER = {dock: 0, harbor: 1, inbound: 2, destination: 3, other: 4};
  function classify(vessels, now) {
    const out = ais.latestReports(Array.isArray(vessels) ? vessels : []).map(v => describe(v, now)).filter(Boolean)
      .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.miles - b.miles);
    return {all: out, dock: out.filter(s => s.status === 'dock' || s.status === 'harbor'), coming: out.filter(s => s.status === 'inbound' || s.status === 'destination'),
      dial: out.filter(s => s.miles <= DIAL_MILES || s.status === 'inbound' || s.status === 'destination')};
  }
  const places = PLACES.map(pl => ({...pl, bearing: Math.round(bearing(DOCK, pl.point)), miles: Math.round(miles(DOCK, pl.point))}));
  return Object.freeze({ORE_FACE, OTHER_FACE, DOCK, DIAL_MILES, MARQUETTE_DESTINATION, places, miles, bearing, dockSide, describe, classify, compass});
});
