import test from 'node:test';
import assert from 'node:assert/strict';
import {fileInfo,collect,fixedCell,classify} from '../lib/michigan-ice/goes-east.mjs';
import {satelliteView,satelliteTiming,coverage,imageSource} from '../public/michigan-ice/satellite.mjs';
import {WATERS} from '../public/michigan-ice/waters.mjs';

const id='saginaw-bay',H=3600000;
const key='ABI-L2-AICEF/2026/035/18/OR_ABI-L2-AICEF-M6_G19_s20260351800204_e20260351809512_c20260351815375.nc';
const now=Date.parse('2026-02-04T19:00:00Z'),start=Date.parse('2026-02-04T18:00:20.400Z');
const ice=(pct,mode='day')=>({pct,mode});
const scene=(hours,cells)=>({start:start-hours*H,end:start-hours*H+571000,
  waters:{[id]:{sampleSet:WATERS[id].sampleSet,cells}}});
const actual=[null,ice(96.2),ice(99.6),ice(100),ice(97.5),ice(37.4),ice(63),ice(51.8)];
const view=(...scans)=>satelliteView(id,{scans},now);

test('NOAA listing requires the correct product, spacecraft, UTC slot and complete publication',()=>{
  const info=fileInfo(key,now);
  assert.equal(info.start,start);
  assert.equal(info.end,Date.parse('2026-02-04T18:09:51.200Z'));
  assert.equal(info.created,Date.parse('2026-02-04T18:15:37.500Z'));
  assert.equal(fileInfo(key,info.created-1),null);
  for(const bad of ['../'+key,key.replace('G19','G18'),key.replace('035/18','035/21'),key.replace('AICEF','AITA')])
    assert.equal(fileInfo(bad,now),null);
});

test('independent PROJ nearest cells, column and row from the February 4 GOES-19 file',()=>{
  const pairs=Object.values(WATERS).flatMap(w=>Object.values(w.sectors||{}).flat());
  assert.equal(pairs.length,36);
  assert.deepEqual(pairs.map(p=>fixedCell(...p).reverse()),[
    [2376,638],[2380,637],[2386,633],[2387,636],[2392,629],[2397,625],[2406,623],[2398,628],
    [2391,621],[2392,621],[2393,622],[2393,621],[2402,594],[2402,595],[2403,594],[2404,595],[2406,595],[2407,596],
    [2412,674],[2414,674],[2413,675],[2409,679],[2412,680],[2414,681],
    [2279,570],[2278,570],[2277,572],[2276,573],[2276,574],[2275,575],
    [2319,603],[2320,601],[2322,599],[2322,604],[2324,602],[2326,599]
  ]);
});

test('concentration is available only for clear, normal, valid ice retrievals',()=>{
  const read=(mask,q,flags,raw=63029)=>classify(mask,q,flags,raw,.00152602);
  assert.deepEqual(read(1,0,4194528),ice(96.2));
  assert.deepEqual(read(2,0,16),ice(96.2,'night'));
  assert.equal(read(0,2,12),'cloud');
  assert.equal(read(-1,2,0),'land');
  for(const args of [[-2,2,0],[-3,2,12],[1,1,0],[2,2,0],[1,3,0],[2,0,4],[1,0,12],[1,0,0,65535],[1,0,0,0]])
    assert.equal(read(...args),null);
});
test('a report must precede the whole observation interval, regardless of upload time',()=>{
  const v=view(scene(0,actual));
  assert.equal(v.current.used,7);
  assert.deepEqual(v.sectors.map(s=>s.range),['96–100%','37–98%']);
  const at=t=>satelliteTiming(v,'2026-02-04',{at:Date.parse('2026-02-04T'+t+':00Z')});
  assert.match(at('17:59'),/After your report/);
  for(const t of ['18:00','18:03','18:09'])assert.match(at(t),/overlaps/);
  assert.match(at('18:10'),/predates/);
  assert.match(satelliteTiming(v,'2026-02-04',null),/Add a time/);
  assert.match(satelliteTiming(v,'2026-02-03',null),/After your report/);
  assert.equal(satelliteTiming(v,'2026-02-04',{error:'ahead'}),'');
});
test('compare the same points within one sector and illumination mode, never fill a cloudy current scan',()=>{
  const prior=scene(24,[ice(15),ice(24),ice(66),ice(70,'night'),null,'cloud','land',ice(55)]);
  const v=view(scene(0,actual),prior);
  assert.deepEqual(v.sectors[0].comparisons,[{hours:24,n:2,then:'24–66%',now:'96–100%'}]);
  assert.deepEqual(v.sectors[1].comparisons,[]);
  const hidden=view(scene(0,Array(8).fill('cloud')),prior);
  assert.match(coverage(hidden),/Clouds hid all 8/);
  assert.match(satelliteTiming(hidden,'2026-02-03',null),/no usable/);
  assert.ok(hidden.sectors.every(s=>s.range==='Unknown'&&!s.comparisons.length));
});
test('reject stale, future, reordered, off-grid, wrong water, duplicated and invalid readings',()=>{
  const r=scene(0,actual),bad=structuredClone(r);
  bad.waters[id].sampleSet='previous';
  assert.equal(satelliteView('tawas-bay',{scans:[r]},now),null);
  assert.equal(satelliteView(id,{scans:[r]},r.start+6*H),null);
  for(const s of [[r,r],[bad],[scene(0,actual.slice(1))],[scene(-3,actual)],[r,scene(6,actual)],
    [r,scene(24,actual),scene(3,actual)],[scene(0,Array(8).fill(ice(101)))],[scene(0,Array(8).fill('0'))]])
    assert.equal(view(...s),null);
});
test('fixed source and view across days on all nine waters, no inland concentration',()=>{
  for(const [slug,w] of Object.entries(WATERS)){
    const a=new URL(imageSource(slug,'2026-02-04').src);
    const b=new URL(imageSource(slug,'2026-02-03').src);
    assert.equal(a.hostname,'gibs.earthdata.nasa.gov');
    assert.equal(a.searchParams.get('BBOX'),b.searchParams.get('BBOX'));
    assert.equal(a.searchParams.get('TIME'),'2026-02-04');
    assert.equal(a.searchParams.get('LAYERS'),'VIIRS_NOAA20_CorrectedReflectance_TrueColor');
    if(!w.lake)assert.equal(satelliteView(slug,{scans:[scene(0,actual)]},now),null);
  }
});
test('offseason does not fetch, partial listing and corrupt file cannot invent a scan',async()=>{
  const calls=[];
  const mock=async url=>{
    calls.push(url);
    if(url.endsWith('035/'))return new Response('<Key>'+key+'</Key>');
    if(url.endsWith('.nc'))return new Response('invalid file');
    throw new Error('offline');
  };
  assert.deepEqual(await collect(Date.parse('2026-08-19T22:00Z'),mock),{scans:[]});
  assert.equal(calls.length,0);
  assert.deepEqual(await collect(now,mock),{scans:[]});
  assert.equal(calls.filter(u=>u.endsWith('.nc')).length,1);
});
