import test from 'node:test';
import assert from 'node:assert/strict';
import {
  waterKey, usgsRiverName, waterTypeFromDnr, parseDnrFeature, osmRole, parseOverpass, mergeSites,
  parseUsgsGauges, matchGauge, parseWaterTrails, checkFloors, overpassQuery, inMichiganBox, summarize,
} from '../scripts/paddle-sites/lib.mjs';

test('water names from USGS and DNR meet on one key', () => {
  assert.equal(waterKey('N BR AU SABLE R'), waterKey('North Branch Au Sable River'));
  assert.equal(waterKey('AuSable River'), waterKey('Au Sable River'));
  assert.equal(waterKey('ST. CLAIR RIVER'), waterKey('Saint Clair River'));
  assert.equal(waterKey('Pere Marquette River'), waterKey('PERE MARQUETTE R'));
  assert.notEqual(waterKey('Manistee River'), waterKey('Little Manistee River'));
});

test('USGS station names give the river before the place word', () => {
  assert.equal(usgsRiverName('MANISTEE RIVER NEAR SHERMAN, MI'), 'MANISTEE RIVER');
  assert.equal(usgsRiverName('AU SABLE RIVER AT GRAYLING, MI'), 'AU SABLE RIVER');
  assert.equal(usgsRiverName('S BR AU SABLE R NR LUZERNE, MI'), 'S BR AU SABLE R');
  assert.equal(usgsRiverName('PINE RIVER BL TIPPY DAM'), 'PINE RIVER');
  assert.equal(usgsRiverName(''), null);
});

test('DNR water body types sort into river, lake and Great Lake', () => {
  assert.equal(waterTypeFromDnr('River'), 'river');
  assert.equal(waterTypeFromDnr('Great Lake'), 'great-lake');
  assert.equal(waterTypeFromDnr('Inland Lake'), 'lake');
  assert.equal(waterTypeFromDnr(null), 'unknown');
});

const dnrFeature = (over = {}) => ({ attributes: {
  OBJECTID: 7, facilityid: 'BAS-1', name: 'Mio Pond Access', waterbody: 'Au Sable River', waterbodytype: 'River',
  latitude: 44.65, longitude: -84.13, nlanes: 1, carrydown: 'No', ncarrydownlaunches: 0, nvaulttoilets: 1, ...over,
} });

test('DNR records become ramps or carry-down launches', () => {
  const ramp = parseDnrFeature(dnrFeature());
  assert.equal(ramp.id, 'dnr:BAS-1');
  assert.equal(ramp.kind, 'ramp');
  assert.equal(ramp.water.type, 'river');
  assert.equal(ramp.details.toilets, 1);
  const carry = parseDnrFeature(dnrFeature({ nlanes: 0, carrydown: 'Yes', ncarrydownlaunches: 1 }));
  assert.equal(carry.kind, 'carry-down');
  assert.equal(carry.carryDown, true);
});

test('DNR records outside Michigan or without a name are dropped, not guessed', () => {
  assert.equal(parseDnrFeature(dnrFeature({ latitude: 0, longitude: 0 })), null);
  assert.equal(parseDnrFeature(dnrFeature({ name: '', labelname: null })), null);
  assert.equal(parseDnrFeature(dnrFeature({ latitude: null })), null);
});

test('OSM tags map to put-in, take-out or both', () => {
  assert.deepEqual(osmRole({ canoe: 'put_in' }), { kind: 'put-in', putIn: true, takeOut: false });
  assert.deepEqual(osmRole({ canoe: 'egress' }), { kind: 'take-out', putIn: false, takeOut: true });
  assert.deepEqual(osmRole({ canoe: 'put_in;egress' }), { kind: 'put-in-take-out', putIn: true, takeOut: true });
  assert.deepEqual(osmRole({ waterway: 'access_point' }), { kind: 'put-in-take-out', putIn: true, takeOut: true });
  assert.equal(osmRole({ leisure: 'slipway' }).kind, 'ramp');
  assert.equal(osmRole({ highway: 'path' }), null);
});

const overpass = { elements: [
  { type: 'node', id: 1, lat: 44.6612, lon: -84.1301, tags: { canoe: 'put_in', name: 'Mio Dam canoe launch' } },
  { type: 'way', id: 10, tags: { natural: 'water', name: 'Mio Pond' } },
  { type: 'way', id: 11, tags: { waterway: 'river', name: 'Au Sable River' } },
  { type: 'marker', id: 1, tags: { ref: '1' } },
  { type: 'node', id: 2, lat: 44.6501, lon: -84.1300, tags: { leisure: 'slipway' } },
  { type: 'marker', id: 2, tags: { ref: '1' } },
  { type: 'node', id: 3, lat: 45.0, lon: -84.0, tags: { canoe: 'egress', access: 'private' } },
  { type: 'marker', id: 3, tags: { ref: '1' } },
  { type: 'way', id: 20, center: { lat: 44.66, lon: -84.13 }, tags: { waterway: 'dam', name: 'Mio Dam' } },
  { type: 'node', id: 21, lat: 46.57, lon: -85.25, tags: { waterway: 'waterfall', name: 'Upper Tahquamenon Falls' } },
] };

test('Overpass output ties each access point to the river beside it, rivers before lakes', () => {
  const { sites, hazards, markersSeen } = parseOverpass(overpass);
  assert.equal(markersSeen, true);
  assert.equal(sites.length, 3);
  assert.deepEqual(sites[0].water, { name: 'Au Sable River', type: 'river' });
  assert.equal(sites[1].water.type, 'unknown');
  assert.deepEqual(hazards.map((h) => h.kind), ['dam', 'waterfall']);
  // A hazard way after a marker is never mistaken for nearby water of the last access point.
  assert.equal(sites[2].water.name, null);
});

test('an OSM slipway beside a DNR ramp folds into the DNR record; private points are dropped', () => {
  const dnr = [parseDnrFeature(dnrFeature({ latitude: 44.6502, longitude: -84.1301 }))];
  const { sites: osm } = parseOverpass(overpass);
  const { sites, foldedIn, privateDropped } = mergeSites(dnr, osm);
  assert.equal(foldedIn, 1);
  assert.equal(privateDropped, 1);
  assert.equal(sites.length, 2);
  assert.deepEqual(sites[0].sources, ['dnr', 'osm']);
  assert.deepEqual(sites[0].osmIds, ['node/2']);
  assert.equal(sites[1].id, 'osm:node:1');
  // The input DNR record is not mutated.
  assert.deepEqual(dnr[0].osmIds, []);
});

const usgsLocations = { type: 'FeatureCollection', features: [
  { id: 'USGS-04137005', properties: { monitoring_location_name: 'AU SABLE RIVER NEAR MIO, MI', state_name: 'Michigan' }, geometry: { type: 'Point', coordinates: [-84.13, 44.66] } },
  { id: 'USGS-04136000', properties: { monitoring_location_name: 'AU SABLE RIVER AT GRAYLING, MI', state_name: 'Michigan' }, geometry: { type: 'Point', coordinates: [-84.71, 44.66] } },
  { id: 'USGS-04125460', properties: { monitoring_location_name: 'PINE RIVER AT HIGH SCHOOL BRIDGE NR HOXEYVILLE, MI', state_name: 'Michigan' }, geometry: { type: 'Point', coordinates: [-85.74, 44.24] } },
  { id: 'USGS-04087000', properties: { monitoring_location_name: 'MILWAUKEE RIVER AT MILWAUKEE, WI', state_name: 'Wisconsin' }, geometry: { type: 'Point', coordinates: [-87.9, 43.0] } },
  { id: 'USGS-04999999', properties: { monitoring_location_name: 'NO FLOW CREEK NEAR NOWHERE, MI', state_name: 'Michigan' }, geometry: { type: 'Point', coordinates: [-84.5, 44.0] } },
] };
const usgsLatest = { type: 'FeatureCollection', features: [
  { properties: { monitoring_location_id: 'USGS-04137005', parameter_code: '00060', time: '2026-12-13T12:00:00Z' } },
  { properties: { monitoring_location_id: 'USGS-04136000', parameter_code: '00060', time: '2026-11-01T12:00:00Z' } },
  { properties: { monitoring_location_id: 'USGS-04125460', parameter_code: '00060', time: '2026-12-13T11:00:00Z' } },
  { properties: { monitoring_location_id: 'USGS-04087000', parameter_code: '00060', time: '2026-12-13T11:00:00Z' } },
  { properties: { monitoring_location_id: 'USGS-04999999', parameter_code: '00010', time: '2026-12-13T11:00:00Z' } },
] };

test('USGS gauges keep only Michigan stream sites that report flow', () => {
  const gauges = parseUsgsGauges(usgsLocations, usgsLatest, Date.parse('2026-12-13T14:00:00Z'));
  assert.deepEqual(gauges.map((g) => g.id), ['04125460', '04136000', '04137005']);
  const grayling = gauges.find((g) => g.id === '04136000');
  assert.equal(grayling.reportingRecently, false);
  assert.equal(grayling.river, 'AU SABLE RIVER');
});

test('a river site reads the nearest gauge on the same river, never a nearer gauge on another', () => {
  const gauges = parseUsgsGauges(usgsLocations, usgsLatest, Date.parse('2026-12-13T14:00:00Z'));
  const site = { lat: 44.65, lon: -84.2, water: { name: 'Au Sable River', type: 'river' } };
  assert.deepEqual(matchGauge(site, gauges), { id: '04137005', distanceKm: 5.6, match: 'same-river' });
  const pineSiteNearAuSableGauge = { lat: 44.66, lon: -84.14, water: { name: 'Pine River', type: 'river' } };
  assert.equal(matchGauge(pineSiteNearAuSableGauge, gauges), null);
  assert.equal(matchGauge({ ...site, water: { name: 'Au Sable River', type: 'lake' } }, gauges), null);
  assert.equal(matchGauge({ ...site, lat: 46.5, lon: -84.2 }, gauges), null, 'beyond 60 km is no match');
});

test('water trails become GeoJSON lines with names', () => {
  const fc = parseWaterTrails({ features: [
    { attributes: { WaterTrailName: 'Huron River Water Trail', SegmentLengthMiles: 3.2 }, geometry: { paths: [[[-83.7, 42.28], [-83.71, 42.29]]] } },
    { attributes: { WaterTrailName: null }, geometry: { paths: [[[-83.7, 42.28], [-83.71, 42.29]]] } },
    { attributes: { WaterTrailName: 'Flint River Water Trail' }, geometry: null },
  ] });
  assert.equal(fc.features.length, 1);
  assert.equal(fc.features[0].geometry.type, 'MultiLineString');
  assert.equal(fc.features[0].properties.miles, 3.2);
});

test('floors refuse a gutted build', () => {
  assert.deepEqual(checkFloors({ dnr: 1154, osm: 400, gauges: 150, trails: 13 }), []);
  assert.equal(checkFloors({ dnr: 0, osm: 400, gauges: 150, trails: 13 }).length, 1);
  assert.equal(checkFloors({ dnr: 1154, osm: 0, gauges: 0, trails: 0 }).length, 3);
});

test('the Overpass query asks for access points, nearby water, markers and hazards in Michigan', () => {
  const q = overpassQuery();
  for (const part of ['US-MI', 'canoe', 'waterway"="access_point', 'leisure"="slipway', 'around.a:150', 'make marker', 'dam|weir|waterfall']) assert.ok(q.includes(part), part);
  assert.equal(inMichiganBox(44.6, -84.1), true);
  assert.equal(inMichiganBox(40, -84.1), false);
});

test('summary counts what a reviewer needs to judge coverage', () => {
  const s = summarize({
    sites: [{ sources: ['dnr'], kind: 'ramp', water: { type: 'river' }, gauge: { id: '1' } }, { sources: ['osm'], kind: 'put-in', water: { type: 'lake' }, gauge: null }],
    hazards: [{ kind: 'dam' }], gauges: [{}], trails: { features: [{ properties: { name: 'A' } }] }, foldedIn: 2, privateDropped: 1,
  });
  assert.equal(s.sites, 2);
  assert.equal(s.riverSitesWithGauge, 1);
  assert.deepEqual(s.byKind, { ramp: 1, 'put-in': 1 });
  assert.deepEqual(s.waterTrailNames, ['A']);
});
