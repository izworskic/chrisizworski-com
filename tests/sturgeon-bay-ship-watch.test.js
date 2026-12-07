const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),E=require('../public/sturgeon-bay-ship-watch/evidence.js');
const html=fs.readFileSync(path.join(__dirname,'../public/sturgeon-bay-ship-watch/index.html'),'utf8'),js=fs.readFileSync(path.join(__dirname,'../public/sturgeon-bay-ship-watch/watch.js'),'utf8');
test('bridge seasonal boundaries and cadences',()=>{for(const d of ['2026-01-01','2026-03-14'])assert.deepEqual(E.rules(d).bridges.map(b=>b.advanceHours),[12,12,12]);for(const d of ['2026-03-15','2026-11-30'])assert.deepEqual(E.rules(d).bridges.map(b=>b.advanceHours),[null,null,null]);for(const d of ['2026-12-01','2026-12-31'])assert.deepEqual(E.rules(d).bridges.map(b=>b.advanceHours),[12,null,null]);assert.deepEqual(E.rules('2026-06-15').bridges.map(b=>b.cadence),[null,[15,45],[0,30]]);});
test('rules never claim live span status or notices',()=>{const r=E.rules('2026-12-05');assert.equal(r.liveSpanState,'unavailable');assert.equal(r.noticeState,'not-verified');assert.match(r.exception,/more than 10/);assert.match(r.commercial,/together/);assert.equal(E.rules('2026-02-30'),null);});
test('Central local date and season rollover',()=>{assert.equal(E.localDay(new Date('2026-12-01T05:59:00Z')),'2026-11-30');assert.equal(E.season('2026-10-31'),'2025-26');assert.equal(E.season('2026-11-01'),'2026-27');});
test('current canonical ledger rejects stale season and malformed event',()=>{const d={schemaVersion:1,season:'2026-27',events:[]};assert.deepEqual(E.localEvents(d,'2026-27'),[]);assert.equal(E.localEvents(d,'2025-26'),null);assert.equal(E.localEvents({...d,events:[{}]},'2026-27'),null);});
test('actual canonical history and current ledger contracts',()=>{const history=require('../public/assets/freighter-layup-history.json');assert.ok(E.history(history).some(s=>s.id==='2025-26'&&s.vessels.some(v=>v.name==='James R. Barker')));const ledger=require('../public/assets/freighter-layup-live-season.json');assert.ok(Array.isArray(E.localEvents(ledger,ledger.season)));});
test('search-eligible, authorized shared AIS call and no embed, static official fallback',()=>{assert.doesNotMatch(html,/<meta[^>]+name="robots"[^>]+noindex/i);assert.match(html,/Built by/);assert.match(html,/117\.1101/);assert.match(html,/dcmm.org\/live-video-feeds/);assert.doesNotMatch(html,/<iframe|adsbygoogle/);assert.match(js,/\/api\/freighter-ais\?shipWatch=1/);assert.match(js,/freighter-layup-live-season\.json/);assert.equal(E.places.filter(p=>p.maps).length,1);});

test('owner scope and freshness, source credit, conflicts and geographic filtering',()=>{const policy=require('../data/ship-watch-ais-display-policy.json');assert.match(policy.scope,/Sturgeon Bay/);const now=Date.now(),seen=new Date(now-60000).toISOString();const v={mmsi:'123456789',name:'fixture',lat:44.83,lon:-87.38,source:'aishub',seen,speedKnots:3,course:90};const p={ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:seen,attribution:[{source:'aishub',credit:'AISHub'}],vessels:[v]};assert.equal(E.observations(p,now).length,1);assert.equal(E.observations({...p,vessels:[v,{...v,lat:44.84}]},now).length,0);assert.equal(E.observations({...p,vessels:[{...v,lon:-88}]},now).length,0);assert.equal(E.observations({...p,vessels:[{...v,seen:new Date(now-31*60000).toISOString()}]},now).length,0);assert.equal(E.observations({...p,attribution:[]},now).length,0);assert.equal(E.observations({...p,displayPolicy:'wrong'},now),null);});

test('NOAA movable-span footprints are closed and distinct',()=>{assert.equal(E.spans.length,3);for(const s of E.spans){assert.deepEqual(s.ring[0],s.ring.at(-1));assert.ok(E.places.find(p=>p.id===s.id).point[0]>44.81);}});

test('bridge rule faithfully distinguishes vessel accumulation and summer coordination from winter notice',()=>{const summer=E.rules('2026-06-15');assert.match(summer.exception,/more than 10 accumulated vessels/);assert.match(summer.commercial,/March 15 through December 31/);assert.match(summer.commercial,/January 1 through March 14/);assert.doesNotMatch(html,/more than 10 recreational vessels/);assert.match(html,/NOAA electronic navigation chart movable-span footprints/);});

test('visible questions match the FAQ structured data word for word and stand alone',()=>{
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
 assert.equal((html.match(/<script type="application\/ld\+json">/g)||[]).length,1);
 for(const type of ['Person','WebSite','WebApplication','BreadcrumbList','FAQPage'])assert.equal(graph.filter(n=>n['@type']===type).length,1,type);
 const faq=graph.find(n=>n['@type']==='FAQPage').mainEntity;
 const section=html.match(/<section class="faq"[\s\S]*?<\/section>/)[0];
 const decode=t=>t.replace(/&#x27;/g,"'").replace(/&amp;/g,'&');
 const visible=[...section.matchAll(/<h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p>/g)].map(m=>[decode(m[1]),decode(m[2])]);
 assert.ok(faq.length>=5);
 assert.deepEqual(visible,faq.map(q=>[q.name,q.acceptedAnswer.text]));
 for(const [,answer] of visible){assert.doesNotMatch(answer,/\b(?:above|below|this page)\b|[–—]/i);assert.ok(answer.split(/\s+/).length>=60);}
 assert.match(section,/117\.1101/);assert.doesNotMatch(section,/<iframe|data-no-ads/);
});
test('one creator credit and a place search for each public watching spot',()=>{
 assert.match(html,/<footer>Built by <a href="https:\/\/chrisizworski\.com\/chris-izworski\/">Chris Izworski<\/a><\/footer>/);
 for(const place of ['Door%20County%20Maritime%20Museum','West%20Waterfront%20Promenade','Canal%20County%20Park'])assert.match(html,new RegExp('google\\.com/maps/search/\\?api=1&amp;query='+place));
});
test('harbor camera viewer: City streams only, no iframe until reached or chosen, no-JS links, answer jumps to it',()=>{
 const cams=fs.readFileSync(path.join(__dirname,'../public/sturgeon-bay-ship-watch/harbor-cameras.js'),'utf8');
 const section=html.match(/<section class="cams" id="harbor-cameras"[\s\S]*?<\/section>/)[0];
 assert.match(html,/<script defer src="\.\/harbor-cameras\.js(?:\?v=[\w-]+)?"><\/script>/);
 assert.deepEqual([...section.matchAll(/data-camera-video="([^"]+)"/g)].map(m=>m[1]),['ZYKB7IqxMZ4','bUomNllBJRU']);
 for(const id of ['ZYKB7IqxMZ4','bUomNllBJRU'])assert.match(section,new RegExp('href="https://www\\.youtube\\.com/watch\\?v='+id+'"'));
 assert.match(section,/data-no-ads/);assert.match(section,/<div id="cam-viewer" class="cam-viewer" hidden>/);assert.doesNotMatch(html,/<iframe/i);
 assert.match(section,/dcmm\.org\/live-video-feeds/);assert.doesNotMatch(section,/wetmet/i);
 assert.match(html,/<a class="btn" href="#harbor-cameras">/);
 assert.match(cams,/youtube-nocookie\.com\/embed\//);assert.match(cams,/loading = 'lazy'/);assert.doesNotMatch(cams,/eager/);assert.match(cams,/IntersectionObserver/);assert.doesNotMatch(cams,/setInterval|fetch\(/);
 assert.ok(html.indexOf('id="harbor-cameras"')>html.indexOf('id="canal-title"')&&html.indexOf('id="harbor-cameras"')<html.indexOf('id="map-title"'),'cameras follow the canal line and precede the map');
});
test('first-screen bridge line follows the federal rule by date and never claims a live opening',()=>{
 assert.match(E.bridgeSummary('2027-01-10'),/^All three bridges open only with 12 hours' notice until March 14\./);
 assert.match(E.bridgeSummary('2026-12-06'),/^Bayview Bridge needs 12 hours' notice\. Downtown bridges open for recreational boats on request at :15 and :45 \(Maple-Oregon\) and :00 and :30 \(Michigan Street\)/);
 assert.match(E.bridgeSummary('2026-06-15'),/^Bayview Bridge opens on signal\./);
 for(const d of ['2026-03-14','2026-03-15','2026-11-30','2026-12-01','2026-12-31'])assert.match(E.bridgeSummary(d),/Rule only; actual openings are not shown\.$/);
 assert.equal(E.bridgeSummary('2026-02-30'),null);
 assert.match(E.bridgeSummary('2026-03-14'),/^All three/);assert.match(E.bridgeSummary('2026-03-15'),/^Bayview Bridge opens on signal/);assert.match(E.bridgeSummary('2026-11-30'),/^Bayview Bridge opens on signal/);
});
test('winter fleet arrivals come from dated arrival events, not record as-of dates',()=>{
 const past=E.arrivals(E.history(require('../public/assets/freighter-layup-history.json')));
 assert.deepEqual(past.map(a=>[a.name,a.date,a.confirmed]),[['James R. Barker','2026-01-05',true],['Edgar B. Speer','2026-01-18',true],['Manitoulin','2026-01-18',false],['Paul R. Tregurtha','2025-01-21',false]]);
 assert.ok(past.every(a=>/^https:\/\//.test(a.url)));
 assert.equal(E.seasonDay('2026-12-01'),0);assert.equal(E.seasonDay('2027-01-15'),45);assert.equal(E.seasonDay('2027-03-01'),90);
 assert.equal(E.fleetSummary('2026-12-06',[],past),'No Sturgeon Bay arrivals reported yet this winter. Recorded arrivals in past winters came Jan 5 to Jan 21. No public arrival schedule was identified.');
 assert.match(E.fleetSummary('2026-07-01',[],past),/^The winter fleet is not in season\./);
 assert.match(E.fleetSummary('2026-12-06',null,past),/^Current winter reports are unavailable or out of season\./);
 const ev=[{vessel:{name:'X'},kind:'arrival',date:'2027-01-02'},{vessel:{name:'Y'},kind:'arrival',date:'2026-12-28'}];
 assert.equal(E.fleetSummary('2027-01-03',ev,past),'2 dated Sturgeon Bay reports this winter; latest: X, arrival Jan 2.');
 const faq=html.match(/<h3>Which freighters spend the winter in Sturgeon Bay\?<\/h3><p>([^<]+)/)[1];
 for(const a of past.slice(0,2))assert.ok(faq.includes(a.name+' arriving on '+new Date(a.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})),a.name);
 assert.doesNotMatch(html,/January 8, 2026|January 21, 2026/);
});
test('house shell, answer first, then canal line, cameras, map, bridges, fleet and viewpoints, with truthful no-JS defaults',()=>{
 for(const id of ['now-title','canal-title','cams-title','map-title','bridges-title','fleet-title','shore-title','faq-title'])assert.match(html,new RegExp('id="'+id+'"'),id);
 const order=['id="now"','id="canal-title"','id="harbor-cameras"','id="map-title"','id="bridges-title"','id="fleet-title"','id="shore-title"','id="faq-title"'].map(k=>html.indexOf(k));
 assert.deepEqual(order,[...order].sort((x,y)=>x-y),'chapters in visitor order');
 assert.match(html,/<div class="header"><p class="site-title"><a href="\/">Chris Izworski<\/a><\/p><\/div>/);assert.match(html,/<nav class="nav" aria-label="Site">/);assert.match(html,/class="breadcrumb"/);
 const answer=html.match(/<section class="now" id="now" data-no-ads[\s\S]*?<\/section>/)[0];
 for(const id of ['now-ships','ans-bridges','ans-fleet'])assert.match(answer,new RegExp('id="'+id+'"'));
 assert.match(answer,/not live bridge status/);assert.match(answer,/No public arrival schedule exists/);
 assert.match(html,/class="canal-scroll"[^>]*data-no-ads/);assert.equal((html.match(/class="stop bridge"/g)||[]).length,3);
 assert.match(html,/There is no public live bridge-status feed/);assert.match(html,/No public shipyard arrival schedule exists/);
 assert.match(html,/<figure id="fleet-timeline" class="fleet-timeline" hidden/);
 assert.doesNotMatch(html,/watch-nav|landmark-drawer|atlas-grid/,'rejected workspace layout is gone');
 const css=fs.readFileSync(path.join(__dirname,'../public/sturgeon-bay-ship-watch/watch.css'),'utf8');
 assert.doesNotMatch(css,/(?:^|\})\s*(?:main|\.body|section)\s*\{[^}]*display:\s*(?:grid|flex)/,'page sections stay in block flow so Auto ads sit at full width');
});
test('canal line places reported positions in order and names the next bridge only from a moving heading',()=>{
 assert.deepEqual(E.canal.map(c=>E.canalPosition(...c.point).pos),[0,1,2,3,4]);
 assert.equal(E.canalZone(0.05),'at the Lake Michigan entrance to the ship canal');
 assert.equal(E.canalZone(0.6),'in the ship canal, east of the Bayview Bridge');
 assert.equal(E.canalZone(1.5),'between the Bayview Bridge and downtown');
 assert.equal(E.canalZone(2.5),'by the downtown bridges');
 assert.equal(E.canalZone(3.9),'in Sturgeon Bay, west of downtown toward Green Bay');
 const mid=E.canalPosition(44.808,-87.333);assert.ok(mid.pos>0.3&&mid.pos<0.8,'mid-canal position '+mid.pos);
 assert.equal(E.heading(308,mid.bearing),'west');assert.equal(E.heading(128,mid.bearing),'east');assert.equal(E.heading(40,mid.bearing),null);assert.equal(E.heading(null,mid.bearing),null);
 assert.equal(E.nextBridge(0.5,'west'),'Bayview Bridge');assert.equal(E.nextBridge(1.5,'west'),'Maple-Oregon Bridge');assert.equal(E.nextBridge(2.5,'west'),'Michigan Street Bridge');assert.equal(E.nextBridge(3.5,'west'),null);
 assert.equal(E.nextBridge(3.5,'east'),'Michigan Street Bridge');assert.equal(E.nextBridge(1.5,'east'),'Bayview Bridge');assert.equal(E.nextBridge(0.5,'east'),null);assert.equal(E.nextBridge(1.5,null),null);
 assert.equal(E.canalPosition(NaN,-87.3),null);
});
