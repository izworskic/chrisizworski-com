// A what-if for shore watching. The caller supplies a verified route to a
// viewpoint, never a straight-line distance, AIS destination or official ETA.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ais-movement'));
  else root.ShipPassageWindow = factory(root.GreatLakesAisEvidence);
})(typeof window === 'object' ? window : this, function (ais) {
  'use strict';
  const minute = 60000;
  const step = 5 * minute;
  const kmPerNauticalMile = 1.852;

  function project(report, route, now) {
    if (!ais || !report || !route || !Number.isFinite(now)) return {kind:'unknown'};
    const seen = ais.utcMs(report.seen);
    const expires = seen + step;
    if (!Number.isFinite(seen) || seen > now || now >= expires) return {kind:'stale'};
    const motion = ais.motion(report, now);
    if (motion.state === 'low-reported-speed') return {kind:'stopped'};
    if (!motion.approachEligible || !Number.isFinite(route.maxKnots) ||
        report.speedKnots > route.maxKnots) return {kind:'unknown'};
    if (route.status !== 'ahead' || !Number.isFinite(route.distanceKm) || route.distanceKm <= 0)
      return {kind:'off-route'};
    if (route.conflict) return {kind:'changing'};

    const speed = report.speedKnots;
    // Signed progress toward the selected point, when a comparable pair exists.
    const progress = route.progressKnots;
    if (progress != null && (!Number.isFinite(progress) || progress < 0.7 ||
        progress > route.maxKnots || Math.max(progress,speed) > 2 * Math.min(progress,speed)))
      return {kind:'changing'};

    // Show sensitivity to a fifth faster/slower pace, widened to include
    // recent progress. These are two scenarios, never probability bounds.
    const fast = Math.min(route.maxKnots, Math.max(speed * 1.2, progress ?? speed));
    const slow = Math.min(speed * 0.8, progress ?? speed);
    const at = knots => seen + route.distanceKm / kmPerNauticalMile / knots * 60 * minute;
    if (at(slow) - seen > 90 * minute) return {kind:'distant'};
    if (at(speed) <= now) return {kind:'elapsed'};
    const start = Math.floor(at(fast) / step) * step;
    const end = Math.ceil(at(slow) / step) * step;
    return {kind:'window', start, end, seen, expires:Math.min(expires,at(speed)), speed,
      progress:progress ?? null};
  }

  // The time to walk and park belongs to the visitor. Never save it or infer
  // a user's location. Round the suggested departure down to the minute.
  function visit(window, travel, now) {
    if (window?.kind !== 'window' || !Number.isFinite(now) || now < window.seen ||
        now >= window.expires || now >= window.end) return {kind:'unavailable'};
    if (!Number.isInteger(travel) || travel < 0 || travel > 180) return {kind:'invalid'};
    const arrival = now + travel * minute;
    if (arrival >= window.end) return {kind:'miss'};
    if (arrival > window.start) return {kind:'partial'};
    return {kind:'fits',leave:window.start - travel * minute};
  }
  return Object.freeze({project,visit});
});
