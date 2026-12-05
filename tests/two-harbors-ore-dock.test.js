'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'../public/two-harbors-ore-dock'),html=fs.readFileSync(path.join(dir,'index.html'),'utf8'),js=fs.readFileSync(path.join(dir,'watch.js'),'utf8');
test('Two Harbors pilot is fail closed and names schedule sources',()=>{
 assert.match(html,/noindex,follow/);assert.match(html,/Dock occupancy is unknown, not empty/);assert.match(html,/harborlookout\.com/);assert.match(html,/ais\.boatnerd\.com\/passage\/port\/two-harbors/);assert.match(js,/freighter-ais\?shipWatch=1/);assert.doesNotMatch(js,/ais\.openwaters\.io|\/api\/duluth-canal/);assert.match(html,/LOCAL TIME \(CT\)/);
});
test('Map uses approved existing CARTO config, no parking pin or berth claims',()=>{
 assert.match(js,/\/api\/carto-basemap-config/);assert.match(js,/47\.01593,-91\.66618/);assert.match(js,/47\.0166,-91\.67439/);assert.match(js,/not a berth boundary/);assert.match(html,/no parking pin or walking route is asserted/);assert.match(js,/Base map unavailable/);
});
test('Camera players are explicit opt in, original links survive without JS',()=>{
 assert.match(html,/data-camera="launch" disabled/);assert.match(html,/data-camera="depot" disabled/);assert.match(js,/youtube-nocookie\.com\/embed/);assert.match(js,/panel\.replaceChildren\(\)/);assert.match(html,/two-harbors-depot-cam\.html/);assert.match(html,/<noscript>/);
});
test('Creator and source registration remain coherent',()=>{
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];assert.ok(graph.some(x=>x['@id']==='https://chrisizworski.com/#person'&&x['@type']==='Person'));
 const reg=require('../benchmarks/tool-network-registry.json'),t=reg.tools.find(x=>x.id==='two-harbors-ore-dock');assert.equal(t.searchTreatment.status,'noindex-pilot');assert.ok(reg.relationships.some(x=>x.from===t.id&&x.to==='duluth-canal-park'));
});

const E=require('../public/two-harbors-ore-dock/evidence.js'), now=Date.parse('2026-12-05T12:00:00Z');
const v=(over={})=>({mmsi:'123456789',name:'FIXTURE',lat:46.85,lon:-91.672168,seen:new Date(now-60000).toISOString(),shipType:70,speedKnots:10,course:0,destination:'TWO HARBORS',...over});
test('qualified approach yields a bounded speed scenario, not a forecast',()=>{const x=E.classify([v()],now)[0];assert.equal(x.approach,true);assert.ok(x.scenario.latest>x.scenario.earliest);assert.equal(E.classify([v({destination:'DULUTH'})],now)[0].scenario,null);assert.equal(E.classify([v({course:180})],now)[0].scenario,null);});
test('stale and contradictory AIS reports do not produce current evidence',()=>{assert.deepEqual(E.classify([v({seen:new Date(now-31*60000).toISOString()})],now),[]);assert.deepEqual(E.classify([v(),v({lat:46.9})],now),[]);assert.equal(E.classify([v({seen:new Date(now-16*60000).toISOString()})],now)[0].scenario,null);});
test('dock center proximity is not occupancy; ambiguous or moving reports withheld',()=>{const a=E.classify([v({lat:47.0166,lon:-91.67439,speedKnots:0.2})],now)[0];assert.equal(a.dock,'dock1');assert.equal(E.classify([v({lat:47.0166,lon:-91.67439,speedKnots:6})],now)[0].dock,null);assert.equal(E.classify([v({lat:47.016365,lon:-91.674865,speedKnots:.1})],now)[0].dock,null);assert.equal(E.classify([v({lat:47.01613,lon:-91.67534,speedKnots:.1})],now)[0].dock,'dock2');});
