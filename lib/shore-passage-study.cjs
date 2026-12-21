'use strict';

// Offline observation replay. Both projections in a pair are shared by every reference
// on the same path. The result describes a change between two recorded positions.
const { utcMs, positionFresh } = require('./ais-movement');
const { distanceMeters, MAX_CHORD_KNOTS } = require('./vessel-passage-intelligence.cjs');

const coord = p => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 &&
  Number.isFinite(p.lon) && Math.abs(p.lon) <= 180;
const positive = n => Number.isFinite(n) && n > 0;
const knots = (km, ms) => Math.abs(km) * 3600000 / (1.852 * ms);

function createStudy({ locationId, geometryVersion, mode, references, project, maxGapSeconds, maxAgeSeconds,
  minKnots, maxKnots, minChangeKm, minGapSeconds = 30 }) {
  if (![locationId, geometryVersion].every(v => typeof v === 'string' && v.trim()) ||
      !['range', 'along'].includes(mode) || typeof project !== 'function' ||
      !Array.isArray(references) || !references.length ||
      new Set(references.map(r => r.id)).size !== references.length ||
      references.some(r => typeof r.id !== 'string' || !r.id.trim() || !Number.isFinite(r.km)) ||
      (mode === 'range' && (references.length !== 1 || references[0].km !== 0)) ||
      ![minGapSeconds, maxGapSeconds, maxAgeSeconds, minKnots, maxKnots, minChangeKm].every(positive) ||
      minGapSeconds > maxGapSeconds || minKnots >= maxKnots || maxKnots > MAX_CHORD_KNOTS) {
    throw Error('Invalid passage study configuration');
  }
  const targets = references.map(({ id, km }) => ({ id, km }));

  const scope = Object.freeze({ locationId, geometryVersion, access: 'offline-study-only', forecastEnabled: false });

  // Call with consecutive observations only. A missing, conflicting or rejected
  // observation interrupts the sequence even if the surrounding fixes look good.
  function compare(a, b, asOf) {
    const skip = reason => ({ ...scope, decision: 'abstain', reason, observations: [] });
    if (!coord(a) || !coord(b) || a.conflict || b.conflict) return skip('invalid-fix');
    if (!/^[1-9]\d{8}$/.test(String(a.mmsi)) || a.mmsi !== b.mmsi) return skip('identity');
    if (!['NOAA historical', 'synthetic'].includes(a.source) || a.source !== b.source) return skip('source');
    const start = utcMs(a.seen), end = utcMs(b.seen), gap = end - start;
    if (!Number.isSafeInteger(asOf) || !positionFresh(b, asOf) || asOf - end > maxAgeSeconds * 1000 ||
        !Number.isFinite(start) || gap < minGapSeconds * 1000 || gap > maxGapSeconds * 1000) {
      return skip('time');
    }
    if (![a,b].every(v => Number.isInteger(v.shipType) && v.shipType >= 70 && v.shipType <= 89 &&
        Number.isFinite(v.speedKnots) && v.speedKnots >= minKnots && v.speedKnots <= maxKnots)) {
      return skip('motion');
    }
    const chord = distanceMeters(a, b) / 1000;
    if (knots(chord, gap) > maxKnots) return skip('jump');
    const x = project(a), y = project(b);
    if (![x,y].every(Number.isFinite) || (mode === 'range' && Math.min(x,y) < 0)) return skip('outside');
    const change = y - x;
    if (Math.abs(change) < minChangeKm || chord < minChangeKm ||
        knots(change, gap) < minKnots || knots(change, gap) > maxKnots) return skip('progress');
    const observations = targets.map(({ id, km }) => {
      const from = x - km, to = y - km;
      const delta = Math.abs(to) - Math.abs(from);
      // A range minimum alone never establishes crossing a line. Strict
      // opposite sides provide a time bracket, never an exact passage time.
      const state = mode === 'along' && from * to < 0 ? 'bracketed' :
        Math.abs(delta) < minChangeKm ? 'unresolved' : delta < 0 ? 'closer' : 'farther';
      return { id, mode, state, previousSeenMs: start, latestSeenMs: end, distanceKm: Math.abs(to),
        direction: mode === 'along' ? Math.sign(change) : null };
    });
    return { ...scope, decision: 'observation-only', observations, source: a.source, asOfMs: asOf, reason: null };
  }
  return Object.freeze({ compare });
}

// Offshore comparison to a fixed point is only a change in straight-line range.
function rangeStudy({ id, lat, lon, radiusKm }, limits) {
  if (!coord({lat, lon}) || !positive(radiusKm)) throw Error('Invalid range reference');
  return createStudy({ ...limits, mode: 'range', references: [{ id, km: 0 }],
    project(fix) {
      const km = distanceMeters(fix, {lat, lon}) / 1000;
      return km <= radiusKm ? km : null;
    }
  });
}

module.exports = { createStudy, rangeStudy };
