const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const p=require('node:path');
const root=p.resolve(__dirname,'../public/marquette-ore-dock');
const replay=JSON.parse(fs.readFileSync(p.join(root,'replay-2025.json')));
const mod=()=>import('../public/marquette-ore-dock/watch-core.mjs');
test('historic NOAA source is bounded, pinned and independently replayable',()=>{
 assert.equal(replay.license,'CC0-1.0');
 assert.equal(replay.version,3);
 assert.ok(replay.days.every(day=>day.vessels.every(v=>Array.isArray(v.conflicts))));
 assert.deepEqual(replay.days.map(d=>[d.utcDay,d.inputRows,d.sha256]),[
  ['2025-08-15',8696714,'653af1f277a299ac557b905b283cde351050f8ae28e250f136cbf609eeaefd52'],
  ['2025-10-15',9057952,'ed88dd3d16caf99fb34391ac6105744eae331e61b5c30f96e3a0bcc08a319ae6']
 ]);
 assert.equal(replay.days[0].vessels.length,0);
 assert.deepEqual(replay.days[1].vessels.map(v=>[v.name,v.points.length]),[['KAYE E BARKER',170],['GREAT REPUBLIC',356]]);
 assert.deepEqual(replay.days[1].vessels.map(v=>[v.shipType,v.lengthMeters]),[[70,228],[70,193]]);
});
test('real ship reports distinguish both sides, wider harbor and empty sample; never says loading',async()=>{
 const {frame,openingFrame}=await mod();
 const day=replay.days[1];
 const actual=Object.fromEntries(day.vessels.map(v=>[v.name,new Set()]));
 for(let i=0;i<96;i++)for(const ship of frame(day,i).ships){actual[ship.name].add(ship.state);assert.doesNotMatch(ship.label,/loading/i);}
 assert.deepEqual([...actual['GREAT REPUBLIC']].sort(),['harbor','near','ore']);
 assert.deepEqual([...actual['KAYE E BARKER']].sort(),['harbor','near','other']);
 const first=frame(day,openingFrame(day));
 assert.equal(first.ships[0].state,'ore');
 assert.deepEqual(frame(replay.days[0],0).ships,[]);
});
test('vessel movement, insufficient record history, and later departures cannot certify a berth',async()=>{
 const {intervalForTrack}=await mod();
 const t=1760493000, lat=46.57892, lon=-87.38712;
 const at=(dt,s=0.2)=>[t+dt,lat,lon,s];
 const base={name:'TEST ONLY',points:[at(0),at(61),at(122)]};
 assert.equal(intervalForTrack(base,t,t+899).state,'ore');
 assert.equal(intervalForTrack(base,t+60,t+899).state,'harbor');
 assert.equal(intervalForTrack({...base,points:[...base.points,at(245,3)]},t,t+899).state,'harbor');
 assert.equal(intervalForTrack({...base,points:[...base.points,[t+245,46.57,-87.35,5]]},t,t+899).state,'near');
 assert.equal(intervalForTrack(base,t+500,t+899),null);
 assert.equal(intervalForTrack({...base,points:[at(0),at(61),at(122),at(122,2)]},t,t+899).state,'conflict');
});
test('a conflicting newest timestamp withholds the position and resets all prior berth evidence',async()=>{
 const {intervalForTrack}=await mod();
 const t=1760493000, lat=46.57892, lon=-87.38712;
 const at=(dt,s=0.2)=>[t+dt,lat,lon,s];
 const name='TEST ONLY', old=[at(0),at(61),at(122)];
 const raw={name,points:[...old,at(185),at(185,4)]};
 const reduced={name,points:old,conflicts:[t+185]};
 for(const track of [raw,reduced]){
  const withheld=intervalForTrack(track,t,t+899);
  assert.equal(withheld.state,'conflict');
  assert.equal(withheld.latest,null);
  assert.equal(withheld.conflictAt,t+185);
  assert.equal(withheld.reports,0);
  const one=intervalForTrack({...track,points:[...track.points,at(246)]},t,t+899);
  assert.equal(one.state,'harbor');
  assert.equal(one.reports,1);
  assert.equal(intervalForTrack({...track,points:[...track.points,at(246),at(307),at(368)]},t,t+899).state,'ore');
 }
 const conflictOnly={name,points:[],conflicts:[t+185]};
 assert.equal(intervalForTrack(conflictOnly,t,t+899).state,'conflict');
 assert.equal(intervalForTrack({...reduced,conflicts:[t+900]},t,t+899).state,'ore');
});
test('malformed observations and archive dates do not create a result',async()=>{
 const {frame,intervalForTrack}=await mod();
 assert.equal(frame({utcDay:'2025-02-31',vessels:[]},0),null);
 assert.equal(frame(replay.days[1],96),null);
 assert.equal(intervalForTrack({points:[[1,null,-87.38,0],[2,46.58,-87.38,null]]},1,2),null);
 assert.equal(intervalForTrack({points:[[1,46.58,-87.38,0]]},1,1000),null);
});
test('static fallback leads with unknown activity, public park and dated photo',()=>{
 const html=fs.readFileSync(p.join(root,'index.html'),'utf8');
 assert.match(html,/Checking current AIS reports/);
 assert.match(html,/ship-watch-live-map\.js/);
 assert.doesNotMatch(html,/NOAA ARCHIVE|replay-controls|case-selector/);
 assert.match(html,/historic Lower Harbor dock/);
 assert.doesNotMatch(html,/<iframe/i);
 assert.doesNotMatch(html, /<meta[^>]+content="noindex(?:,follow)?"/i);
 assert.match(html,/Lakeshore Boulevard/);
 assert.match(html,/creativecommons\.org\/licenses\/by-sa\/4\.0/);
 assert.match(html,/ais\.boatnerd\.com\/passage\/port\/Marquette/);
 assert.match(html,/maps\/search\/\?api=1/);
 assert.doesNotMatch(html,/loading now|dock clear|next arrival in/i);
});

test('the harbor map uses reproducible Census source geometry and moves real geodetic positions',async()=>{
 const shoreline=JSON.parse(fs.readFileSync(p.join(root,'shoreline.json')));
 assert.equal(shoreline.sourceSha256,'045446ec37225959ff5ebba7e1b5dcfdab8149590edf5fd85cb17a13955381ad');
 assert.equal(shoreline.geometry.type,'MultiPolygon');
 const {present,project}=await import('../public/marquette-ore-dock/watch-map.mjs');
 assert.ok(present(46.579,-87.388,'dock'));
 assert.equal(present(46.58,-87.333,'dock'),false);
 assert.ok(present(46.58,-87.333,'harbor'));
 assert.ok(project(46.58,-87.333,'harbor')[0]>project(46.58,-87.346,'harbor')[0]);
});
test('malformed or conflicting vessel metadata never becomes confirmed type or size',async()=>{
 const {intervalForTrack}=await mod();
 const t=1760493000, point=[t,46.57892,-87.38712,0.2];
 const v=intervalForTrack({name:'FIXTURE',shipType:'70',lengthMeters:999,points:[point]},t,t+30);
 assert.equal(v.shipType,null);assert.equal(v.lengthMeters,null);
});
