'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..','public'),registry=JSON.parse(fs.readFileSync(path.join(root,'assets','freighter-layup-registry.json'),'utf8'));
const model=require('../public/assets/freighter-layup-model.js'),seasons=registry.seasons;
const old=seasons.find(s=>s.id==='2024-25'),hist=seasons.find(s=>s.id==='2025-26'),ledger=JSON.parse(fs.readFileSync(path.join(root,'assets','freighter-layup-live-season.json'),'utf8')),upcoming=seasons.find(s=>s.id===ledger.season);
const app=fs.readFileSync(path.join(root,'assets','freighter-layup.js'),'utf8');
const html=fs.readFileSync(path.join(root,'great-lakes-freighter-winter-layup','index.html'),'utf8');
const secure=s=>/^https:\/\/[^\s]+$/.test(s||'');
test('source model includes the current winter with no historical vessel carryover',()=>{
 assert.deepEqual(model.validateRegistry(registry),[]);
 assert.deepEqual(model.totals(hist),{documented:27,confirmed:10,reported:17,harbors:18});
 assert.deepEqual(model.totals(old),{documented:14,confirmed:2,reported:12,harbors:11});
 assert.deepEqual(upcoming.records,[]);
 assert.equal(upcoming.state,'upcoming_unconfirmed');
 assert.ok(seasons.length>=3);
});
test('empty current season uses explicit numeric zero totals and an honest message',()=>{
 assert.ok(app.includes("$('stat-year').textContent=count.confirmed+' / '+count.reported;"));
 assert.ok(app.includes('No dated layup records have been reported for this winter yet.'));
 assert.ok(app.includes('no harbor markers for this winter yet; choose a documented winter above.'));
 assert.ok(app.includes('No active winter berths remain. Dated arrivals and departures remain in the story feed; this does not mean harbors are empty.'));
 assert.ok(app.includes('No active winter berths remain; dated arrivals and departures are preserved in the story feed.'));
 assert.ok(html.includes('id="stat-ships">0</strong>'));
 assert.ok(html.includes('id="stat-harbors">0</strong>'));
 assert.ok(html.includes('id="stat-year">0 / 0</strong>'));
 const start=html.indexOf('<div class="atlas-stats">'),end=html.indexOf('<p class="evidence-route">',start);
 assert.ok(start>=0&&end>start);
 assert.ok(!html.slice(start,end).includes('Pending'));
});
test('watch harbors include archive ports and are never claimed as precise docks',()=>{
 assert.equal(registry.harbors.length,21);
 for(const id of ['milwaukee','owen-sound','sturgeon-bay','superior','toledo','sarnia','port-colborne','hamilton','thunder-bay','erie-pa','cleveland','buffalo','escanaba','montreal','toronto','goderich','ecorse','port-weller','midland','windsor','ashtabula'])assert.ok(registry.harbors.some(h=>h.id===id),id);
 for(const h of registry.harbors){assert.equal(h.coordinatePrecision,'approximate_harbor_reference_not_dock');assert.ok(Number.isFinite(h.lat)&&Number.isFinite(h.lon));assert.match(h.note,/\b(?:not|no|never|does not)\b/i);}
 assert.equal(registry.harbors.find(h=>h.id==='owen-sound').country,'CA');
});
test('each dated layup has canonical identity, visible confidence and evidence',()=>{
 for(const season of [old,hist])for(const v of season.records){
   assert.equal(v.identity.key,v.id);
   assert.ok(model.validImo(v.identity.imo));
   assert.ok(model.validMmsi(v.identity.mmsi));
   assert.ok(secure(v.evidence?.url),v.id);
   assert.match(v.statusAsOf,/^\d{4}-\d\d-\d\d$/);
   assert.ok(v.events?.length);
   for(const e of v.events){assert.match(e.date,/^\d{4}-\d\d-\d\d$/);assert.ok(secure(e.source));}
   assert.ok(['dock_documented','facility_reported','berth_unverified'].includes(v.berthPrecision));
 }
});
test('American Spirit media report and Manitoulin community report never count as verified',()=>{
 const man=hist.records.find(v=>v.id==='manitoulin'),sp=hist.records.find(v=>v.id==='american-spirit');
 assert.equal(model.classify(man,hist).confirmed,false);
 assert.equal(model.classify(sp,hist).confirmed,false);
 assert.equal(man.evidenceClass,'community_report');
 assert.equal(sp.evidenceClass,'journalistic_report');
 const changed=structuredClone(registry);changed.seasons.find(s=>s.id==='2025-26').records.find(v=>v.id==='manitoulin').status='confirmed_historical';
 assert.match(model.validateRegistry(changed).join(' '),/community report cannot confirm/);
});
test('Algoma Compass has the same hull identity across winters',()=>{
 const v25=old.records.find(v=>v.id==='algoma-compass'),v26=hist.records.find(v=>v.id==='algoma-compass');
 assert.ok(v25&&v26);assert.equal(v25.identity.key,v26.identity.key);
 assert.equal(v25.identity.imo,'7326245');assert.equal(v26.identity.imo,'7326245');
 assert.equal(model.validImo(v25.identity.imo),true);
 assert.equal(model.findVessel(hist.records,'Roger M. Kyes').match.id,'algoma-compass');
 assert.equal(model.findVessel(hist.records,'Roger Kyes').reason,'no_exact_match');
 assert.equal(model.findVessel(hist.records,'James Baker').reason,'no_exact_match');
});
test('duplicate alias across different hulls is forbidden',()=>{
 const changed=structuredClone(registry);changed.seasons.find(s=>s.id==='2025-26').records.find(v=>v.id==='manitoulin').aliases.push('Mesabi Miner');
 assert.match(model.validateRegistry(changed).join(' '),/ambiguous alias/);
 assert.equal(model.validImo('1234568'),false);assert.equal(model.validMmsi('123'),false);
});
test('every reused vessel photo has attribution and a source-scoped date',()=>{
 const seen=new Set();
 for(const v of seasons.flatMap(s=>s.records)){if(!v.photo)continue;
   assert.ok(secure(v.photo.page)&&v.photo.page.includes('commons.wikimedia.org'));
   assert.ok(v.photo.creator&&v.photo.license&&v.photo.date);
   assert.match(v.photo.alt,/not a winter layup|not a winter/i);
   if(!v.photo.license.startsWith('Public domain'))assert.ok(secure(v.photo.licenseUrl));
   seen.add(v.photo.file);
 }
 assert.ok(seen.size>=5);
});
test('atlas supports a third season and links to source-first permanent biographies',()=>{
 for(const id of ['id="season"','id="harbor-filter"','id="ship-search"','id="layup-map"'])assert.ok(html.includes(id));
 for(const id of ['algoma-compass','american-spirit','oakglen','lee-a-tregurtha','stewart-j-cort','james-r-barker'])assert.ok(html.includes('vessels/'+id+'/'),id);
 assert.ok(html.includes('2024-25'));
 for(const v of hist.records)assert.ok(html.includes('<h3>'+v.name+'</h3>'),v.name);
 assert.ok(app.includes('This ship in other winters'));
 assert.ok(app.includes('state.biographies'));
 assert.ok(!app.includes('/api/freighter-ais'));
});
test('both interaction and evidence scripts parse',()=>{
 assert.doesNotThrow(()=>new Function(app));
 assert.doesNotThrow(()=>new Function(fs.readFileSync(path.join(root,'assets','freighter-layup-model.js'),'utf8')));
});
