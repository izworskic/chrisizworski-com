'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'../public/two-harbors-ore-dock'),html=fs.readFileSync(path.join(dir,'index.html'),'utf8'),js=fs.readFileSync(path.join(dir,'watch.js'),'utf8');
test('Two Harbors is search eligible, fail closed and names schedule sources',()=>{
 assert.doesNotMatch(html,/<meta[^>]+name="robots"[^>]+noindex/i);assert.match(html,/Dock occupancy is unknown, not empty/);assert.match(html,/harborlookout\.com/);assert.match(html,/ais\.boatnerd\.com\/passage\/port\/two-harbors/);assert.match(js,/freighter-ais\?shipWatch=1/);assert.doesNotMatch(js,/ais\.openwaters\.io|\/api\/duluth-canal/);assert.match(html,/LOCAL TIME \(CT\)/);
});
test('Map uses approved existing CARTO config, no parking pin or berth claims',()=>{
 assert.match(js,/\/api\/carto-basemap-config/);assert.match(js,/47\.01593,-91\.66618/);assert.match(js,/47\.0166,-91\.67439/);assert.match(js,/not a berth boundary/);assert.match(html,/no parking pin or walking route is asserted/);assert.match(js,/Base map unavailable/);
});
test('Camera players are explicit opt in, original links survive without JS',()=>{
 assert.match(html,/data-camera="launch" disabled/);assert.match(html,/data-camera="depot" disabled/);assert.match(js,/youtube-nocookie\.com\/embed/);assert.match(js,/panel\.replaceChildren\(\)/);assert.match(html,/two-harbors-depot-cam\.html/);assert.match(html,/<noscript>/);
});
test('Creator and source registration remain coherent',()=>{
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];assert.ok(graph.some(x=>x['@id']==='https://chrisizworski.com/#person'&&x['@type']==='Person'));
 const reg=require('../benchmarks/tool-network-registry.json'),t=reg.tools.find(x=>x.id==='two-harbors-ore-dock');assert.equal(t.searchTreatment.status,'active');assert.ok(reg.relationships.some(x=>x.from===t.id&&x.to==='duluth-canal-park'));
});

const E=require('../public/two-harbors-ore-dock/evidence.js'), now=Date.parse('2026-12-05T12:00:00Z');
const v=(over={})=>({mmsi:'123456789',name:'FIXTURE',lat:46.85,lon:-91.672168,seen:new Date(now-60000).toISOString(),shipType:70,speedKnots:10,course:0,destination:'TWO HARBORS',...over});
test('qualified approach is detected but failed timing model stays disabled',()=>{const x=E.classify([v()],now)[0];assert.equal(x.approach,true);assert.equal(x.scenario,null);assert.equal(E.classify([v({destination:'DULUTH'})],now)[0].approach,false);assert.equal(E.classify([v({course:180})],now)[0].approach,false);});
test('stale and contradictory AIS reports do not produce current evidence',()=>{assert.deepEqual(E.classify([v({seen:new Date(now-31*60000).toISOString()})],now),[]);assert.deepEqual(E.classify([v(),v({lat:46.9})],now),[]);assert.equal(E.classify([v({seen:new Date(now-16*60000).toISOString()})],now)[0].scenario,null);});
test('mapped dock-side proximity is not occupancy; ambiguous or moving reports withheld',()=>{const a=E.classify([v({lat:47.01547,lon:-91.67412,speedKnots:0.2})],now)[0];assert.equal(a.dock,'dock2');assert.equal(a.side,'southwest');assert.equal(E.classify([v({lat:47.0166,lon:-91.67439,speedKnots:6})],now)[0].dock,null);assert.equal(E.faceAt([47.011175,-91.672168]),null);assert.equal(E.classify([v({lat:47.01463,lon:-91.67191,speedKnots:.1})],now)[0].dock,'dock2');});

test('reject dock interiors, physical edges and nearer-face ambiguity',()=>{for(const p of [[47.0166,-91.67439],[47.01613,-91.67534],E.OUTLINES[0][0],E.OUTLINES[1][0]]){assert.equal(E.faceAt(p),null);assert.equal(E.classify([v({lat:p[0],lon:p[1],speedKnots:.2})],now)[0].dock,null);}});
test('public waterfront has static and dynamic orientation handoff; no industrial directions',()=>{assert.match(html,/google\.com\/maps\/search/);assert.match(js,/if\(id==='shore'\)/);assert.doesNotMatch(js,/google\.com\/maps\/dir/);});

test('visible questions match the FAQ structured data word for word and stand alone',()=>{
 assert.equal((html.match(/<script type="application\/ld\+json">/g)||[]).length,1);
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
 for(const type of ['Person','WebSite','WebApplication','BreadcrumbList','FAQPage'])assert.equal(graph.filter(n=>n['@type']===type).length,1,type);
 const faq=graph.find(n=>n['@type']==='FAQPage').mainEntity;
 const section=html.match(/<section class="faq"[\s\S]*?<\/section>/)[0];
 const decode=t=>t.replace(/&#x27;/g,"'").replace(/&amp;/g,'&');
 const visible=[...section.matchAll(/<h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p>/g)].map(m=>[decode(m[1]),decode(m[2])]);
 assert.ok(faq.length>=5);
 assert.deepEqual(visible,faq.map(q=>[q.name,q.acceptedAnswer.text]));
 for(const [,answer] of visible){assert.doesNotMatch(answer,/\b(?:above|below|this page)\b|[\u2013\u2014]/i);assert.ok(answer.split(/\s+/).length>=60);}
 assert.match(section,/harborlookout|Harbor Lookout/);assert.doesNotMatch(section,/<iframe|data-no-ads/);
 assert.match(html,/<footer>Built by <a href="https:\/\/chrisizworski\.com\/chris-izworski\/">Chris Izworski<\/a>/);assert.equal(html.split('Built by').length-1,1);
});

test('published dock machinery differs by face without claiming active loading',()=>{assert.equal(E.loadingMethod('dock1','northeast'),'Rail-fed gravity chutes');assert.equal(E.loadingMethod('dock1','southwest'),'Rail-fed gravity chutes');assert.equal(E.loadingMethod('dock2','northeast'),'Rail-fed gravity chutes');assert.equal(E.loadingMethod('dock2','southwest'),'Stockpile-fed conveyor');assert.equal(E.loadingMethod(null,null),null);});
test('two fresh attributed low-speed fixes may support repeated same-face evidence, never elapsed loading',()=>{const a=E.classify([v({lat:47.01547,lon:-91.67412,speedKnots:.2,source:'aisstream',seen:new Date(now-5*60000).toISOString()})],now)[0],b={...a,seen:new Date(now-60000).toISOString()},old={...a,credit:'Fixture'},latest={...b,credit:'Fixture'};const c=E.dockComparison(old,latest,now);assert.equal(c.state,'same-face');assert.equal(c.minutes,4);assert.equal(c.dock,'dock2');assert.equal(c.miles,0);for(const x of [{...latest,seen:old.seen},{...latest,source:'aishub'},{...latest,credit:'Other'},{...latest,mmsi:'234567890'},{...latest,seen:new Date(now+1000).toISOString()},{...latest,side:'northeast'}])assert.equal(E.dockComparison(old,x,now),null);assert.equal(E.dockComparison({...old,seen:new Date(now-16*60000).toISOString()},latest,now),null);});
test('moving after dock-side report is a descriptive pair, not a confirmed departure',()=>{const a=E.classify([v({lat:47.01547,lon:-91.67412,speedKnots:.2,source:'aisstream',seen:new Date(now-5*60000).toISOString()})],now)[0],b=E.classify([v({lat:47.0115,lon:-91.669,speedKnots:4,source:'aisstream'})],now)[0],old={...a,credit:'Fixture'},latest={...b,credit:'Fixture'};assert.equal(E.dockComparison(old,latest,now).state,'moving-after-dock-report');assert.equal(E.dockComparison(old,{...latest,local:false},now),null);assert.equal(E.dockComparison(old,{...latest,lat:47.1},now),null);assert.equal(E.dockComparison(old,{...latest,speedKnots:0},now),null);});
