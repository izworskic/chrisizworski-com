import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildGraph, snap, walkDownstream, computeFloats, riversQuery, riverNames, chunk, parseOplWays, geometryBucket, geometryShards } from '../scripts/paddle-sites/floats.mjs';

const require = createRequire(import.meta.url);
const P = require('../public/assets/paddle-float-planner.js');

// A river drawn west to east (the way it flows) in two ways, with a tributary of another name
// joining at node 3, and a second river nearby that must never be confused with the first.
const g = (lat, lon) => ({ lat, lon });
const elements = [
  { type: 'way', id: 1, tags: { waterway: 'river', name: 'Au Sable River' }, nodes: [1, 2, 3], geometry: [g(44.6, -84.60), g(44.6, -84.55), g(44.6, -84.50)] },
  { type: 'way', id: 2, tags: { waterway: 'river', name: 'Au Sable River' }, nodes: [3, 4, 5], geometry: [g(44.6, -84.50), g(44.6, -84.45), g(44.6, -84.40)] },
  { type: 'way', id: 3, tags: { waterway: 'river', name: 'Big Creek' }, nodes: [9, 3], geometry: [g(44.65, -84.50), g(44.6, -84.50)] },
  { type: 'way', id: 4, tags: { waterway: 'river', name: 'Pine River' }, nodes: [20, 21], geometry: [g(44.6012, -84.60), g(44.6012, -84.40)] },
  { type: 'way', id: 5, tags: { waterway: 'river' }, nodes: [30, 31], geometry: [g(44.7, -84.6), g(44.7, -84.5)] },
];
const graph = buildGraph(elements);
const site = (id, lon, extra = {}) => ({ id, name: id, lat: 44.6003, lon, water: { name: 'Au Sable River', type: 'river' }, putIn: true, takeOut: true, ...extra });

test('river lines join end to end in the direction OSM draws them, by name, ignoring unnamed lines', () => {
  assert.equal(graph.edges.length, 6);
  assert.equal(graph.out.get(3).length, 1, 'node 3 leads on only along the Au Sable');
  assert.equal(snap(graph, { lat: 44.6003, lon: -84.58 }, 'ausableriver', 150).edge, 0);
  assert.equal(snap(graph, { lat: 44.6009, lon: -84.58 }, 'pineriver', 150).edge, 5, 'the Pine is found only by its own name');
  assert.equal(snap(graph, { lat: 44.62, lon: -84.58 }, 'ausableriver', 150), null, 'beyond 150 m is not on the river');
});

test('take-outs and dams downstream are listed in order with river distance; upstream ones are not', () => {
  const sites = [site('A', -84.58), site('B', -84.52), site('C', -84.42), site('UP', -84.59), site('PINE', -84.50, { lat: 44.6011, water: { name: 'Pine River', type: 'river' } })];
  const hazards = [{ id: 'osm:way:99', kind: 'dam', name: 'Mio Dam', lat: 44.6, lon: -84.47 }];
  const { floats, stats } = computeFloats(sites, hazards, graph);
  const a = floats.A.legs;
  assert.deepEqual(a.map((l) => l.to), ['B', 'C']);
  assert.ok(Math.abs(a[0].km - 4.8) < 0.2, String(a[0].km));
  assert.deepEqual(a[0].hazards, []);
  assert.deepEqual(a[1].hazards.map((h) => h.name), ['Mio Dam'], 'the dam sits between B and C');
  assert.equal(floats.C, undefined, 'nothing downstream of the last site');
  assert.ok(!a.some((l) => l.to === 'UP' || l.to === 'PINE'));
  assert.equal(stats.hazardsPlaced, 1);
  assert.equal(floats.UP.legs[0].to, 'A');
});

test('a take-out only site is a destination, never a start; a put-in only site is never a destination', () => {
  const sites = [site('A', -84.58), site('OUT', -84.52, { putIn: false }), site('IN', -84.45, { takeOut: false })];
  const { floats } = computeFloats(sites, [], graph);
  assert.deepEqual(floats.A.legs.map((l) => l.to), ['OUT']);
  assert.equal(floats.OUT, undefined);
});

test('the walk stops at the distance limit and never loops', () => {
  const loop = buildGraph([{ type: 'way', id: 1, tags: { waterway: 'river', name: 'Loop River' }, nodes: [1, 2, 3, 1], geometry: [g(44, -84), g(44, -83.99), g(44.01, -83.99), g(44, -84)] }]);
  const start = snap(loop, { lat: 44, lon: -83.999 }, 'loopriver', 150);
  assert.deepEqual(walkDownstream(loop, start, new Map(), { maxKm: 60 }), []);
  const sites = [site('A', -84.58), site('C', -84.42)];
  assert.equal(computeFloats(sites, [], graph, { maxKm: 5 }).floats.A, undefined);
});

test('the rivers query asks only for rivers that have sites, by exact name, in batches', () => {
  const names = riverNames([site('A', -84.58), site('B', -84.5, { water: { name: 'St. Joseph River (South Branch)', type: 'river' } }), { water: { name: 'Houghton Lake', type: 'lake' } }]);
  assert.deepEqual(names, ['Au Sable River', 'St. Joseph River (South Branch)']);
  const q = riversQuery(names);
  assert.ok(q.includes('US-MI') && q.includes('out body geom'));
  assert.ok(q.includes('St\\. Joseph River \\(South Branch\\)'), 'regex characters in names are escaped');
  assert.ok(new RegExp(q.match(/"name"~"(.*)"\]\(area/)[1].replace(/\\\\/g, '\\')).test('St. Joseph River (South Branch)'));
  assert.throws(() => riversQuery([]));
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test('sunset matches published Grayling times within a minute', () => {
  const set = P.sunset(44.6614, -84.7148, new Date('2026-12-13T18:00:00Z'));
  // sunrise-sunset.org lists 4:58:39 pm EST for Grayling on December 13, 2026.
  assert.ok(Math.abs(set.getTime() - Date.parse('2026-12-13T21:58:39Z')) < 60000, set.toISOString());
  const june = P.sunset(44.6614, -84.7148, new Date('2026-06-21T18:00:00Z'));
  assert.equal(june.toLocaleDateString('en-US', { timeZone: 'America/Detroit' }), '6/21/2026');
});

test('a float plan gives miles, a 2 to 3 mph time range, hazards and the latest start before sunset', () => {
  const putIn = { id: 'A', lat: 44.6614, lon: -84.7148 };
  const entry = { river: 'Au Sable River', legs: [{ to: 'B', km: 16.09344, hazards: [] }, { to: 'C', km: 40, hazards: [{ id: 'h', kind: 'dam', name: 'Mio Dam', km: 30 }] }] };
  const now = new Date('2026-06-21T14:00:00Z'); // 10 a.m. in Michigan
  const plan = P.planFloats({ putIn, entry, sitesById: { B: { name: 'Burtons Landing', kind: 'ramp', publicAccess: 'yes' } }, read: { band: { key: 'high' } }, now });
  assert.equal(plan.river, 'Au Sable River');
  assert.equal(plan.legs[0].miles, 10);
  assert.deepEqual(plan.legs[0].hours, { fast: 3.3, slow: 5 });
  assert.equal(plan.legs[0].name, 'Burtons Landing');
  assert.equal(plan.legs[0].fitsDaylight, true);
  assert.equal(plan.legs[0].latestStart.getTime(), plan.sunset.getTime() - 5 * 3600000);
  assert.match(plan.legs[1].hazards[0].advice, /take out above it/);
  assert.equal(plan.legs[1].publicAccess, 'unknown');
  assert.match(plan.flowNote, /faster end/);
  const late = P.planFloats({ putIn, entry, now: new Date('2026-06-21T23:30:00Z') });
  assert.equal(late.legs[0].fitsDaylight, false, 'at 7:30 p.m. a 5-hour float cannot finish by sunset');
  assert.match(late.flowNote, /No current flow comparison/);
  assert.deepEqual(P.planFloats({ putIn, entry: null }).legs, []);
});

test('river lines read from an osmium OPL extract match the Overpass shape', () => {
  const opl = [
    'n5 v1 dV c1 t2026-01-01T00:00:00Z i1 utest Twaterway=dam x-84.5y44.6',
    'w10 v3 dV c1 t2026-01-01T00:00:00Z i1 utest Twaterway=river,name=Au%20%Sable%20%River Nn1x-84.60y44.66,n2x-84.55y44.65,n3x-84.50y44.64',
    'w11 v1 dV c1 t2026-01-01T00:00:00Z i1 utest Twaterway=stream,name=Kolka%20%Creek Nn7x-84.1y44.1,n8x-84.2y44.2',
    'w12 v1 dV c1 t2026-01-01T00:00:00Z i1 utest Twaterway=river,name=Other%20%River Nn9x-84.1y44.1,n10x-84.2y44.2',
    'w13 v1 dV c1 t2026-01-01T00:00:00Z i1 utest Twaterway=river Nn11x-84.1y44.1,n12x-84.2y44.2',
  ].join('\n');
  const els = parseOplWays(opl, ['Au Sable River']);
  assert.equal(els.length, 1);
  assert.deepEqual(els[0].nodes, [1, 2, 3]);
  assert.deepEqual(els[0].geometry[0], { lat: 44.66, lon: -84.6 });
  assert.equal(els[0].tags.name, 'Au Sable River');
  assert.equal(parseOplWays(opl).length, 2, 'without a name list every named river or canal is kept');
  const graph = buildGraph(els);
  assert.equal(graph.edges.length, 2);
});

test('a bent channel trace follows the traversed river vertices and clips each destination', () => {
  const bent=buildGraph([{type:'way',id:10,tags:{name:'Au Sable River'},nodes:[1,2,3,4],geometry:[g(44.6,-84.60),g(44.61,-84.59),g(44.60,-84.58),g(44.6,-84.56)]}]);
  const a=site('A',-84.60,{lat:44.6}), b=site('B',-84.58,{lat:44.6}), c=site('C',-84.565,{lat:44.6});
  const {floats,geometry}=computeFloats([a,b,c],[],bent);
  const entry={...floats.A,computedAt:'2026-12-14T00:00:00Z'};
  const shards=geometryShards(geometry,entry.computedAt), shard=shards[geometryBucket('A')];
  assert.equal(geometryBucket('A'),P.geometryBucket('A'));
  const short=P.selectedGeometry(shard,a,b,entry,entry.legs.find(l=>l.to==='B'));
  const long=P.selectedGeometry(shard,a,c,entry,entry.legs.find(l=>l.to==='C'));
  assert.deepEqual(short,[[44.6,-84.6],[44.61,-84.59],[44.6,-84.58]]);
  assert.deepEqual(long.slice(0,short.length),short);
  assert.deepEqual(long.at(-1),[44.6,-84.565]);
  assert.equal(P.selectedGeometry(shard,a,b,{...entry,computedAt:'other'},entry.legs[0]),null);
  assert.equal(P.selectedGeometry(shard,a,b,entry,{...entry.legs[0],km:999}),null);
  assert.equal(P.selectedGeometry(shard,a,{...b,lat:45},entry,entry.legs[0]),null);
  assert.equal(P.selectedGeometry(null,a,b,entry,entry.legs[0]),null);
  const bad=structuredClone(shard);bad.routes.A.points[1]=[NaN,-84.59];
  assert.equal(P.selectedGeometry(bad,a,b,entry,entry.legs[0]),null);
  const straight=structuredClone(shard);straight.routes.A.points[1]=[44.6,-84.59];
  assert.equal(P.selectedGeometry(straight,a,b,entry,entry.legs[0]),null);
  assert.equal(Object.keys(geometryShards({},null)).length,32);
});

test('regional discovery uses the put-in, retains uncertain areas statewide and composes filters',()=>{
  const cases=[['Ironwood',46.45,-90.15,'up-west'],['Marquette',46.54,-87.4,'up-central'],['Sault',46.49,-84.35,'up-east'],['Menominee',45.11,-87.61,'up-central'],['Grayling',44.66,-84.71,'north-east'],['Traverse City',44.76,-85.62,'north-west'],['Grand Rapids',42.99,-85.67,'central-west'],['Bay City',43.59,-83.89,'central-east'],['Kalamazoo',42.29,-85.59,'south-west'],['Detroit',42.33,-83.05,'south-east'],['Straits',45.81,-84.73,null]];
  for(const [name,lat,lon,expected] of cases) assert.equal(P.regionFor({lat,lon}),expected,name);
  assert.equal(P.regionFor({lat:null,lon:-84}),null);
  assert.equal(P.regionFor({lat:43,lon:-100}),null);
  assert.equal(P.REGIONS.length,9);
  const a={id:'A',lat:44.66,lon:-84.71,water:{name:'Au Sable River'},publicAccess:'yes'};
  const b={id:'B',lat:44.67,lon:-84.6,publicAccess:'yes'};
  const c={id:'C',lat:44.66,lon:-84.9,publicAccess:'unknown'};
  const d={id:'D',lat:45.81,lon:-84.73,water:{name:'Straits fixture'},publicAccess:'yes'};
  const e={id:'E',lat:45.82,lon:-84.72,publicAccess:'yes'};
  const input={sitesById:{A:a,B:b,C:c,D:d,E:e},floats:{A:{legs:[{to:'B',km:6},{to:'C',km:10}]},D:{legs:[{to:'E',km:2}]}},hours:2};
  assert.deepEqual(P.discoverFloats(input).map(x=>x.to.id),['B','E']);
  assert.deepEqual(P.discoverFloats({...input,region:'north-east'}).map(x=>x.to.id),['B']);
  assert.equal(P.discoverFloats({...input,region:'north-west'}).length,0,'destination does not assign region');
  assert.equal(P.discoverFloats({...input,publicOnly:false,hours:4,region:'north-east'})[0].toRegion,'north-west');
  assert.equal(P.discoverFloats({...input,river:'Not a river'}).length,0);
});

test('endpoint logistics preserves zeros, refuses OSM parking inference, and distinguishes water-only',()=>{
  const a={id:'A',lat:44.6,lon:-84.6,kind:'carry-down',water:{name:'Au Sable River'},sources:['dnr'],publicAccess:'yes',details:{carParking:3,trailerParking:null,recreationPassport:'Yes'}};
  const b={...a,id:'B',details:{carParking:0,trailerParking:8,recreationPassport:'No'}};
  const c={...a,id:'C',sources:['osm'],details:{access:'yes',motorVehicle:'no',carParking:10}};
  const white={...c,id:'osm:node:2925524521',lat:44.65614,lon:-84.47578};
  assert.equal(P.endpointLogistics(a).road,'car-reported');assert.equal(P.endpointLogistics(b).car,0);assert.equal(P.endpointLogistics(b).road,'trailer-reported');
  assert.equal(P.endpointLogistics(c).road,'unknown');assert.equal(P.endpointLogistics(c).car,null);assert.ok(P.endpointLogistics(c).tags.includes('Motor vehicle tag at launch: no'));
  assert.equal(P.endpointLogistics(white).road,'no-vehicle');assert.equal(P.endpointLogistics({...white,lat:45}).road,'unknown');assert.equal(P.tripLogistics(a,white).blocked,true);
  const dest={...a,id:'D'};assert.equal(P.tripLogistics(a,dest).bothCars,true);
  const input={floats:{A:{legs:[{to:'B',km:2},{to:'C',km:3},{to:'D',km:4},{to:white.id,km:5}]}},sitesById:{A:a,B:b,C:c,D:dest,[white.id]:white},hours:4};
  assert.deepEqual(P.discoverFloats({...input,parkingOnly:true}).map(x=>x.to.id),['D']);assert.equal(P.discoverFloats(input).length,4);
  assert.equal(P.tripLogistics({...a,lat:44.3,lon:-85.8,water:{name:'Pine River'}},b).restrictions[0].url,P.ACCESS_SOURCES.pine);
  assert.equal(P.tripLogistics({...a,water:{name:'Pine River'}},b).restrictions.length,0);
  assert.equal(P.tripLogistics({...a,water:{name:'Pere Marquette River'}},b).restrictions[0].url,P.ACCESS_SOURCES.pm);
});

test('planning uses Eastern wall time across DST, date-specific daylight and conservative duration',()=>{
  assert.equal(P.easternTime('2027-03-14','02:30'),null);
  assert.equal(P.easternTime('2027-11-07','01:30').toISOString(),'2027-11-07T05:30:00.000Z');
  assert.equal(P.easternTime('2027-07-03','10:00').toISOString(),'2027-07-03T14:00:00.000Z');
  assert.equal(P.easternTime('2027-02-30','10:00'),null);
  assert.equal(P.nextSaturday(new Date('2026-12-14T20:00:00Z')),'2026-12-19');
  const a={lat:44.66,lon:-84.71},b={lat:44.67,lon:-84.57};
  const winter=P.datePlan(a,b,8,'2026-12-19','14:00'),summer=P.datePlan(a,b,8,'2027-07-03','14:00');
  assert.equal(winter.state,'after-sunset');assert.equal(summer.state,'fits');
  assert.equal(P.datePlan(a,b,2,'2026-12-19','04:00').state,'before-sunrise');
  assert.equal(+summer.finish-+summer.start,4*3600000);
});
test('hourly weather needs full window coverage and both endpoints; missing is not zero',()=>{
  const now=Date.parse('2026-12-14T12:00:00Z'),a={lat:44.66,lon:-84.71};
  const plan=P.datePlan(a,a,4,'2026-12-14','10:00');
  const row=(h,over={})=>({startTime:'2026-12-14T'+h+':00:00Z',endTime:'2026-12-14T'+(Number(h)+1)+':00:00Z',temperature:35,temperatureUnit:'F',windSpeed:'5 to 10 mph',windDirection:'NW',shortForecast:'Rain',probabilityOfPrecipitation:{value:40},...over});
  const payload={properties:{updateTime:'2026-12-14T11:00:00Z',periods:[row('15'),row('16',{temperature:31,shortForecast:'Snow',probabilityOfPrecipitation:{value:70}})]}};
  const w=P.weatherWindow(payload,plan,now);assert.equal(w.state,'complete');assert.equal(w.popMax,70);assert.equal(w.windMax,10);assert.equal(w.adverse,true);
  assert.equal(P.compareWeather(w,w).tempMin,31);assert.equal(P.compareWeather(w,{state:'unavailable'}).state,'incomplete');
  assert.equal(P.weatherWindow({...payload,properties:{...payload.properties,periods:[row('15')]}},plan,now).state,'incomplete');
  assert.equal(P.weatherWindow({...payload,properties:{...payload.properties,periods:[row('15'),row('16',{probabilityOfPrecipitation:{value:null}})]}},plan,now).state,'partial');
  assert.equal(P.weatherWindow(payload,P.datePlan(a,a,4,'2026-12-25','10:00'),now).state,'beyond');
  assert.equal(P.weatherWindow(payload,plan,now+19*3600000).state,'past');
  assert.equal(P.forecastUrl('https://api.weather.gov/gridpoints/APX/30,40/forecast/hourly'),true);
  assert.equal(P.forecastUrl('https://api.weather.gov.evil.test/gridpoints/APX/30,40/forecast/hourly'),false);
});

test('saved trip export is self-contained, preserves parking zero/unknown and escapes external text',()=>{
 const L=require('../public/michigan-paddling-map/trips/library.js');
 const a={id:'A',name:'<script>alert(1)</script>',lat:44.6,lon:-84.6,kind:'carry-down',water:{name:'Au Sable River'},sources:['dnr'],publicAccess:'yes',details:{carParking:0,trailerParking:3,recreationPassport:'Yes'}};
 const b={...a,id:'B',name:'B',lon:-84.58,sources:['osm'],details:{access:'yes'}};
 const trip=L.snapshot({from:a,to:b,river:'Au Sable River',date:'2027-07-03',time:'10:00',miles:2,fast:'40 min',slow:'1 h',finish:'11 AM',daylight:'Daylight margin',logistics:P.tripLogistics(a,b),geometry:[[44.6,-84.6],[44.61,-84.59],[44.6,-84.58]],hazards:[],weather:{text:'Rain',observedAt:'2027-07-01T10:00:00Z'}});
 assert.equal(trip.from.car,0);assert.equal(trip.to.car,null);assert.equal(trip.geometry.length,3);
 const output=L.exportHtml([trip]);assert.match(output,/Historical snapshot, not live conditions/);assert.match(output,/0 vehicle-only spaces/);assert.match(output,/44\.60000, -84\.58000/);assert.match(output,/&lt;script&gt;/);assert.doesNotMatch(output,/<script|<img|<link/i);assert.match(output,/polyline/);assert.match(output,/OpenStreetMap contributors/);
 assert.match(L.routeLink(trip),/date=2027-07-03&time=10%3A00/);
 assert.notEqual(L.key('A','B','2027-07-03','10:00'),L.key('A','B','2027-07-04','10:00'));
 assert.equal(L.snapshot({...trip,from:a,to:b,logistics:P.tripLogistics(a,b),geometry:[[44.6,-84.6],[99,-84.58]]}).geometry,null);
});

test('grounded intent cases parse exact constraints, reject ambiguity and retain unknowns',()=>{
 const I=require('../public/michigan-paddling-map/intent.js');const ctx={rivers:['Au Sable River','North Branch Au Sable River','Manistee River','Pine River','Pere Marquette River'],today:'2026-12-14'};
 const a=I.parse('Find a three-hour scenic float near Grayling',ctx);assert.deepEqual(a.problems,[]);assert.equal(a.hours,3);assert.equal(a.town.name,'Grayling');assert.equal(a.radiusMiles,25);assert.match(a.notes.join(' '),/Scenery/);
 const b=I.parse('Find a northern Michigan river with public parking at both ends',ctx);assert.deepEqual(b.regions,['north-west','north-east']);assert.equal(b.parkingOnly,true);
 const c=I.parse('Find a half-day wilderness float without recorded dams',ctx);assert.equal(c.hours,4);assert.equal(c.obstacles,'none-recorded');assert.match(c.notes.join(' '),/not a guarantee/);
 const d=I.parse('Find a river suitable for my available time this Saturday',ctx);assert.equal(d.date,'2026-12-19');assert.equal(d.hours,null);assert.deepEqual(d.problems,[]);
 assert.equal(I.parse('90 minutes on the Manistee River tomorrow at 9 am',ctx).hours,1.5);
 assert.equal(I.parse('90 minutes on the Manistee River tomorrow at 9 am',ctx).time,'09:00');
 assert.equal(I.parse('North Branch Au Sable River',ctx).river,'North Branch Au Sable River');
 assert.ok(I.parse('near Atlantis',ctx).problems.length);assert.ok(I.parse('near Grayling or Gaylord',ctx).problems.length);assert.ok(I.parse('free parking near Grayling',ctx).problems.length);assert.ok(I.parse('two hour overnight float',ctx).problems.length);assert.ok(I.parse('three to four hours',ctx).problems.length);assert.ok(I.parse('3–4 hours',ctx).problems.length);assert.deepEqual(I.parse('within 3 hours',ctx).problems,[]);assert.equal(I.parse('within 3 hours',ctx).hours,3);assert.ok(I.parse('not near Gaylord',ctx).problems.length);
 const item={from:{lat:44.66,lon:-84.71,publicAccess:'yes'},to:{publicAccess:'yes'},river:'Au Sable River',miles:5,region:'north-east',hazards:0,logistics:{bothCars:true}};
 assert.equal(I.match(item,a,P.distanceKm),true);assert.equal(I.match({...item,miles:6.1},a,P.distanceKm),false);
 assert.equal(I.match({...item,from:{...item.from,lat:46}},a,P.distanceKm),false);
 assert.equal(I.match({...item,hazards:null},c,P.distanceKm),false);assert.equal(I.match({...item,hazards:1},c,P.distanceKm),false);assert.equal(I.match(item,c,P.distanceKm),true);
 assert.equal(I.match({...item,logistics:{bothCars:false}},b,P.distanceKm),false);
});
