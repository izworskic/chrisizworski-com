'use strict';

// Historical inputs only. No calls to live AIS, geolocation, storage or alerts.
const { createStudy, rangeStudy } = require('../lib/shore-passage-study.cjs');
const { read } = require('./read-saginaw-research-cohort.cjs');
const continuous = require('./read-saginaw-continuous-cohort.cjs');
const { create } = require('../lib/river-passage.js');
const local = require('../lib/saginaw-historical-passage.cjs');
const river = require('../public/saginaw-river-ship-watch/corridor.json');
const { locate } = require('../public/assets/saginaw-ship-evidence').corridor(river);
const bridge = require('../public/assets/mackinac-ship-window');
const bridgeCases = require('../tests/fixtures/mackinac-noaa-passages.json').cases;

const riverLimits = { locationId: 'saginaw-river', geometryVersion: river.checked,
  maxGapSeconds: 240, maxAgeSeconds: 240, minKnots: 0.7, maxKnots: 16, minChangeKm: 0.01 };
const saginaw = createStudy({ ...riverLimits, mode: 'along', references: local.gates,
  project(fix) {
    const p = locate([fix.lat, fix.lon]);
    return p && p.offset <= 0.24 ? p.km : null;
  }
});
const [lat, lon] = river.channel[0];
const bay = rangeStudy({ id: 'channel-start', lat, lon, radiusKm: 5 },
  { ...riverLimits, locationId: 'inner-bay-channel-start' });
const mackinac = createStudy({ locationId: 'mackinac', geometryVersion: 'USCG-12640-007-v1',
  mode: 'along', references: [{id:'center-span', km:0}],
  maxGapSeconds: 180, maxAgeSeconds: bridge.MAX_FIX_AGE / 1000,
  minKnots: 5, maxKnots: 22, minChangeKm: 0.07 * 1.852,
  project(fix) {
    const p = bridge.project(fix);
    return Math.abs(p.cross) <= bridge.HALF_GATE_NM && Math.abs(p.along) <= 6.5 ? p.along * 1.852 : null;
  }
});

// Reuse an existing RiverPassage configuration. Test its geometry separately
// from whether a corridor is suitable for live decisions.
function riverStudy(config, limits) {
  const axis = create(config);
  const references = Object.entries(axis.VIEW_KM).map(([id, km]) => ({ id, km }));
  return createStudy({ ...limits, locationId: config.id, mode: 'along', references, project(fix) {
    const p = axis.project(fix.lat, fix.lon);
    if (!p || p.offsetKm > axis.MAX_OFFSET_KM || p.km <= 0 || p.km >= axis.CHANNEL_KM) return null;
    return p.km;
  } });
}

function archiveTracks(rows) {
  const tracks = new Map();
  for (const p of rows) {
    if (!tracks.has(p.mmsi)) tracks.set(p.mmsi, new Map());
    const times = tracks.get(p.mmsi), seen = new Date(p.t).toISOString();
    const old = times.get(p.t);
    if (old) {
      if (old.lat !== p.lat || old.lon !== p.lon || old.speedKnots !== p.sog || old.shipType !== p.type) {
        old.conflict = true;
      }
      continue;
    }
    times.set(p.t, { mmsi: p.mmsi, lat: p.lat, lon: p.lon, speedKnots: p.sog,
      shipType: p.type, seen, source: 'NOAA historical' });
  }
  return Array.from(tracks.values(), times => [...times.values()].sort((a,b) => a.seen.localeCompare(b.seen)));
}

function replay(study, tracks) {
  const brackets = [], counts = {}, skipped = {};
  let pairs = 0;
  for (const track of tracks) {
    for (let i = 1; i < track.length; i++) {
      const a = track[i-1], b = track[i];
      const result = study.compare(a, b, Date.parse(b.seen));
      pairs++;
      if (result.reason) skipped[result.reason] = (skipped[result.reason] || 0) + 1;
      for (const o of result.observations) {
        counts[o.state] = (counts[o.state] || 0) + 1;
        if (o.state === 'bracketed') brackets.push([b.mmsi, o.id, o.direction, o.previousSeenMs, o.latestSeenMs]);
      }
    }
  }
  return { pairs, counts, skipped, brackets };
}

function run({ expanded = false } = {}) {
  const rows = expanded ? continuous.read() : read();
  const tracks = archiveTracks(rows);
  const riverResult = replay(saginaw, tracks);
  // Restrict the distance demonstration to contiguous pairs north of the
  // mapped channel start. Never splice across a return into the river.
  const offshore = [];
  for (const track of tracks) {
    for (let i = 1; i < track.length; i++) {
      if (track[i-1].lat > lat && track[i].lat > lat) offshore.push([track[i-1], track[i]]);
    }
  }
  const bayResult = replay(bay, offshore);
  const bridgeResult = replay(mackinac, bridgeCases.map(c => [c.prior, c.current, c.before, c.after]));
  const reference = local.prepare(rows).tracks.flatMap(t => t.segments.flatMap(s =>
    local.events(s).map(e => [t.mmsi, e.id, e.direction === 'inbound' ? 1 : -1, e.start, e.end])));
  const keyed = rows => new Set(rows.map(row => JSON.stringify(row)));
  const observed = keyed(riverResult.brackets), expected = keyed(reference);
  const omitted = reference.filter(r => !observed.has(JSON.stringify(r)));
  const added = riverResult.brackets.filter(r => !expected.has(JSON.stringify(r)));
  return { rows: rows.length, riverResult, reference, bayResult, bridgeResult, omitted, added };
}

if (require.main === module) {
  const { rows, riverResult, reference, bayResult, bridgeResult, omitted, added } =
    run({ expanded: process.argv.includes('--expanded') });
  const summarize = ({pairs,counts,skipped}) => ({pairs,counts,skipped});
  console.log(JSON.stringify({ kind: 'offline descriptive replay', forecastEnabled: false,
    rows, river: summarize(riverResult), historicalReference: reference.length,
    omitted: omitted.length, additional: added.length,
    bayRange: summarize(bayResult), bridge: summarize(bridgeResult) }, null, 2));
}
module.exports = { run, riverStudy, archiveTracks, replay, bay, saginaw, mackinac };
