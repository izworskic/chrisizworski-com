import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalsByDay,
  waterKey, usgsRiverName, waterTypeFromDnr, parseDnrFeature, osmRole, parseOverpass, mergeSites,
  parseUsgsGauges, matchGauge, parseWaterTrails, checkFloors, overpassQuery, inMichiganBox, summarize, pickWater, pointToLineMeters, reviewSample, overpassIncomplete, priorOsmFromPublished, overpassTooSmall,
} from '../scripts/paddle-sites/lib.mjs';

test('water names from USGS and DNR meet on one key', () => {
  assert.equal(waterKey('N BR AU SABLE R'), waterKey('North Branch Au Sable River'));
  assert.equal(waterKey('AuSable River'), waterKey('Au Sable River'));
  assert.equal(waterKey('ST. CLAIR RIVER'), waterKey('Saint Clair River'));
  assert.equal(waterKey('Pere Marquette River'), waterKey('PERE MARQUETTE R'));
  assert.notEqual(waterKey('Manistee River'), waterKey('Little Manistee River'));
  assert.equal(waterKey('Au Sable River - South Branch'), waterKey('S BR AU SABLE R'));
  assert.equal(waterKey('White River (South Branch)'), waterKey('South Branch White River'));
  assert.notEqual(waterKey('Au Sable River - South Branch'), waterKey('Au Sable River'));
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
  { type: 'node', id: 2, lat: 44.6501, lon: -84.1300, tags: { leisure: 'slipway' } },
  { type: 'node', id: 3, lat: 45.0, lon: -84.0, tags: { canoe: 'egress', access: 'private' } },
  { type: 'node', id: 4, lat: 44.3005, lon: -84.6, tags: { waterway: 'access_point' } },
  { type: 'way', id: 11, tags: { waterway: 'river', name: 'Au Sable River' }, bounds: { minlat: 44.6, minlon: -84.2, maxlat: 44.7, maxlon: -84.1 },
    geometry: [{ lat: 44.6610, lon: -84.14 }, { lat: 44.6612, lon: -84.12 }] },
  { type: 'way', id: 10, tags: { natural: 'water', name: 'Mio Pond' }, bounds: { minlat: 44.64, minlon: -84.16, maxlat: 44.67, maxlon: -84.11 } },
  { type: 'relation', id: 12, tags: { natural: 'water', name: 'Houghton Lake' }, bounds: { minlat: 44.25, minlon: -84.8, maxlat: 44.35, maxlon: -84.55 } },
  { type: 'relation', id: 13, tags: { natural: 'water', name: 'Lake Huron' }, bounds: { minlat: 43.0, minlon: -84.8, maxlat: 46.3, maxlon: -79.7 } },
  { type: 'way', id: 20, center: { lat: 44.66, lon: -84.13 }, tags: { waterway: 'dam', name: 'Mio Dam' } },
  { type: 'node', id: 21, lat: 46.57, lon: -85.25, tags: { waterway: 'waterfall', name: 'Upper Tahquamenon Falls' } },
] };

test('Overpass output ties each access point to its water: on a river first, else the smallest lake around it', () => {
  const { sites, hazards, waterSeen } = parseOverpass(overpass);
  assert.equal(waterSeen, 4);
  assert.equal(sites.length, 4);
  assert.deepEqual(sites[0].water, { name: 'Au Sable River', type: 'river' }, 'right on the river beats the pond around it');
  assert.deepEqual(sites[1].water, { name: 'Mio Pond', type: 'lake' }, 'about 1.2 km off the river, inside the pond');
  assert.deepEqual(sites[3].water, { name: 'Houghton Lake', type: 'lake' }, 'an inland lake beats Lake Huron');
  assert.deepEqual(hazards.map((h) => h.kind), ['dam', 'waterfall']);
});

test('Great Lakes names are typed as Great Lakes', () => {
  assert.deepEqual(pickWater({ lat: 45.5, lon: -83 }, [], [{ name: 'Lake Huron', type: 'great-lake', bounds: { minlat: 43, minlon: -84.8, maxlat: 46.3, maxlon: -79.7 } }]), { name: 'Lake Huron', type: 'great-lake' });
  assert.deepEqual(pickWater({ lat: 45.5, lon: -83 }, [], []), { name: null, type: 'unknown' });
});

test('distance to a river line is measured to the segment, not just its vertices', () => {
  const d = pointToLineMeters({ lat: 44.0, lon: -84.0 }, [{ lat: 44.0005, lon: -84.01 }, { lat: 44.0005, lon: -83.99 }]);
  assert.ok(d > 50 && d < 60, String(d));
});

test('an OSM slipway beside a DNR ramp folds into the DNR record; private points are dropped', () => {
  const dnr = [parseDnrFeature(dnrFeature({ latitude: 44.6502, longitude: -84.1301 }))];
  const { sites: osm } = parseOverpass(overpass);
  const { sites, foldedIn, privateDropped } = mergeSites(dnr, osm);
  assert.equal(foldedIn, 1);
  assert.equal(privateDropped, 1);
  assert.equal(sites.length, 3);
  assert.deepEqual(sites[0].sources, ['dnr', 'osm']);
  assert.deepEqual(sites[0].osmIds, ['node/2']);
  assert.equal(sites[1].id, 'osm:node:1');
  assert.equal(sites[0].publicAccess, 'yes', 'DNR launches are public');
  assert.equal(sites[1].publicAccess, 'unknown', 'an OSM point without an access tag is not promised as public');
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

test('the Overpass query asks for access points, nearby water and hazards in Michigan with set queries only', () => {
  const q = overpassQuery();
  assert.ok(!q.includes('foreach'), 'no per-point loop');
  for (const part of ['US-MI', 'canoe', 'waterway"="access_point', 'leisure"="slipway', 'around.access:150', 'out tags geom', 'out tags bb', 'dam|weir|waterfall']) assert.ok(q.includes(part), part);
  assert.equal(inMichiganBox(44.6, -84.1), true);
  assert.equal(inMichiganBox(40, -84.1), false);
});

test('summary counts what a reviewer needs to judge coverage', () => {
  const s = summarize({
    sites: [{ sources: ['dnr'], kind: 'ramp', publicAccess: 'yes', water: { type: 'river' }, gauge: { id: '1' } }, { sources: ['osm'], kind: 'put-in', water: { type: 'lake' }, gauge: null }],
    hazards: [{ kind: 'dam' }], gauges: [{}], trails: { features: [{ properties: { name: 'A' } }] }, foldedIn: 2, privateDropped: 1,
  });
  assert.equal(s.sites, 2);
  assert.equal(s.riverSitesWithGauge, 1);
  assert.deepEqual(s.byKind, { ramp: 1, 'put-in': 1 });
  assert.deepEqual(s.waterTrailNames, ['A']);
  assert.deepEqual(s.byPublicAccess, { yes: 1, unknown: 1 });
});

test('the review sample lists rivers with no gauge and how known rivers matched', () => {
  const sites = [
    { id: 'a', name: 'Mio', water: { name: 'Au Sable River', type: 'river' }, gauge: { id: '04137005', distanceKm: 1.2 } },
    { id: 'b', name: null, water: { name: 'Rifle River', type: 'river' }, gauge: null },
    { id: 'c', name: 'X', water: { name: 'Rifle River', type: 'river' }, gauge: null },
  ];
  const r = reviewSample(sites, [{ id: '04137005', name: 'AU SABLE RIVER NEAR MIO, MI' }]);
  assert.deepEqual(r.unmatchedRiversTop, [{ name: 'Rifle River', sites: 2 }]);
  assert.equal(r.knownRiverMatches[0].gauge, '04137005 AU SABLE RIVER NEAR MIO, MI (1.2 km)');
});

test('an OSM point nearer than a DNR launch does not stop a later OSM point folding into it, in either order', () => {
  const dnr = [parseDnrFeature(dnrFeature({ latitude: 44.0, longitude: -84.0 }))];
  const outside = { id: 'osm:node:9', lat: 44.0018, lon: -84.0, kind: 'ramp', osmIds: ['node/9'], sources: ['osm'], details: {} };
  const inside = { id: 'osm:node:8', lat: 44.0012, lon: -84.0, kind: 'ramp', osmIds: ['node/8'], sources: ['osm'], details: {} };
  const a = mergeSites(dnr, [outside, inside]);
  const b = mergeSites(dnr, [inside, outside]);
  assert.equal(a.foldedIn, 1);
  assert.equal(b.foldedIn, 1);
  assert.equal(a.sites.length, b.sites.length);
  assert.deepEqual(a.sites[0].osmIds, ['node/8']);
});

test('an Overpass answer with a runtime error remark is treated as incomplete', () => {
  assert.match(overpassIncomplete({ elements: [], remark: 'runtime error: Query timed out in "query" at line 3 after 600 seconds.' }), /timed out/);
  assert.match(overpassIncomplete({ remark: 'runtime error: Query run out of memory using about 2048 MB of RAM.' }), /memory/);
  assert.equal(overpassIncomplete({ elements: [] }), null);
  assert.equal(overpassIncomplete({ remark: 'runtime remark: Timeout is 180 and maxsize is 536870912.' }), null);
});

test('when every Overpass server fails, last week\'s OSM part is reused and DNR records keep their OSM ids', () => {
  const prior = priorOsmFromPublished({ generatedAt: '2026-12-13T15:09:41Z', sites: [
    { id: 'dnr:1', dnrId: '1', sources: ['dnr', 'osm'], osmIds: ['node/2'], carryDown: true },
    { id: 'dnr:2', dnrId: '2', sources: ['dnr'], osmIds: [] },
    { id: 'osm:node:9', sources: ['osm'], osmIds: ['node/9'] },
  ] }, { hazards: [{ id: 'osm:way:20', kind: 'dam' }] });
  assert.deepEqual(prior.osmOnly.map((s) => s.id), ['osm:node:9']);
  assert.deepEqual(prior.folded, [{ dnrId: '1', osmIds: ['node/2'], carryDown: true }]);
  assert.equal(prior.hazards.length, 1);
  assert.equal(prior.generatedAt, '2026-12-13T15:09:41Z');
  assert.equal(priorOsmFromPublished(null, null), null);
});

test('an Overpass server that answers with almost nothing is treated as failed, not as an empty Michigan', () => {
  assert.equal(overpassTooSmall({ elements: [] }), true);
  assert.equal(overpassTooSmall({}), true);
  assert.equal(overpassTooSmall({ elements: Array(1500).fill({}) }), false);
});

test('a gauge that still reports beats a closer one that stopped, and a long-dead gauge is never used', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  const site = { lat: 44.66, lon: -84.6, water: { name: 'Au Sable River', type: 'river' } };
  const grayling = { id: '04135500', river: 'AU SABLE RIVER', lat: 44.6597, lon: -84.7125, lastFlowAt: '1993-10-01T03:00:00Z', reportingRecently: false };
  const redOak = { id: '04136000', river: 'AU SABLE RIVER', lat: 44.677, lon: -84.2925, lastFlowAt: '2026-12-14T11:00:00Z', reportingRecently: true };
  const quiet = { id: '04999999', river: 'AU SABLE RIVER', lat: 44.661, lon: -84.61, lastFlowAt: '2026-11-20T00:00:00Z', reportingRecently: false };
  assert.equal(matchGauge(site, [grayling, redOak], { now }).id, '04136000');
  assert.equal(matchGauge(site, [grayling], { now }), null);
  assert.equal(matchGauge(site, [quiet, redOak], { now }).id, '04136000');
  assert.equal(matchGauge(site, [quiet], { now }).id, '04999999', 'a gauge quiet for weeks is still better than none');
});

test('normalsByDay groups every gauge by calendar date and skips malformed rows', () => {
  const out = normalsByDay({
    '04136000': { days: { '12-14': [10, 20, 30, 40, 50, 30], '12-15': [11, 21, 31, 41, 51, 30], bad: [1, 2, 3, 4, 5, 6] } },
    '04137005': { days: { '12-14': [1, 2, 3, 4, 5, 12], '12-15': [1, 2, 3] } },
  });
  assert.deepEqual(Object.keys(out).sort(), ['12-14', '12-15']);
  assert.deepEqual(out['12-14'], { date: '12-14', gauges: { '04136000': [10, 20, 30, 40, 50, 30], '04137005': [1, 2, 3, 4, 5, 12] } });
  assert.deepEqual(Object.keys(out['12-15'].gauges), ['04136000']);
});

test('logistics source tags remain raw evidence, not a road access promise',()=>{
  const {sites}=parseOverpass({elements:[{type:'node',id:99,lat:44.65,lon:-84.13,tags:{canoe:'egress',access:'yes',motor_vehicle:'no',opening_hours:'sunrise-sunset','access:conditional':'no @ (winter)',seasonal:'yes'}}]});
  assert.equal(sites[0].publicAccess,'yes');assert.equal(sites[0].details.motorVehicle,'no');assert.equal(sites[0].details.openingHours,'sunrise-sunset');assert.equal(sites[0].details.accessConditional,'no @ (winter)');assert.equal(sites[0].details.seasonal,'yes');
});
