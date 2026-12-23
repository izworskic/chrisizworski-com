const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const data=require('../public/saginaw-river-ship-watch/corridor.json');
const archive=require('../public/saginaw-river-ship-watch/replays.json');
const {corridor,MAX_FIX_AGE}=require('../public/assets/saginaw-ship-evidence.js');
const c=corridor(data);
const now=Date.parse('2026-12-03T10:00:00Z');
const base={mmsi:'316043882',name:'Algoma Intrepid',shipType:70,speedKnots:4};
const v=(p,t,course)=>({...base,lat:p[0],lon:p[1],seen:new Date(t).toISOString(),course});

test('USACE channel is oriented from bay toward upper river and places selected docks downriver',()=>{
 assert.equal(c.locate(data.channel[0]).km,0);
 assert.ok(c.locate(data.channel.at(-1)).km>20);
 assert.ok(c.gate>8&&c.gate<9);
 for (const dock of data.docks) assert.ok(c.locate(dock.point).km<c.gate,dock.name);
});
test('NOAA samples bracket crossing in both directions; missing crossing stays unconfirmed',()=>{
 const [up,lower,down]=archive.samples;
 assert.equal(lower.acceptedFixes,104);
 assert.equal(lower.crossing,null);
 for (const [s,dir] of [[up,'upstream'],[down,'downstream']]) {
   assert.equal(s.crossing.direction,dir);
   const a=s.crossing.firstFix,b=s.crossing.secondFix;
   const bearing=c.locate(b.point).bearing;
   const old=v(a.point,Date.parse(a.seen),bearing);
   const fresh=v(b.point,Date.parse(b.seen),dir==='upstream'?bearing:(bearing+180)%360);
   const t=Date.parse(b.seen);
   assert.equal(c.inspect(fresh,old,t).state,'passed-'+dir);
   assert.notEqual(c.inspect(fresh,null,t).state,'passed-'+dir);
 }
});
test('does not assign position or motion to stale, future, malformed, off-corridor or unsuitable ship type',()=>{
 const p=data.channel[10], f=v(p,now,200);
 for(const bad of [
   {...f,seen:new Date(now-MAX_FIX_AGE-1).toISOString()},
   {...f,seen:new Date(now+1).toISOString()},
   {...f,seen:'recent'},
   {...f,lon:-84.01},
   {...f,lat:String(f.lat)},
   {...f,shipType:52},
   {...f,mmsi:'not available'}
 ]) assert.equal(c.inspect(bad,null,now),null);
});
test('dock-area label indicates reported position only, not a confirmed berth',()=>{
 const dock=data.docks.find(d=>d.name==='Bay City Stone Dock');
 const vessel={...v(dock.point,now,90),speedKnots:0};
 assert.equal(c.inspect(vessel,null,now).state,'dock-area');
 assert.equal(c.inspect(vessel,null,now).dock,dock.name);
 assert.notEqual(c.inspect({...vessel,speedKnots:null},null,now).state,'dock-area');
});
test('mismatched identities, same-time fixes, crosswise COG and gaps never infer a downtown crossing',()=>{
 const {firstFix:a,secondFix:b}=archive.samples[0].crossing;
 const p=v(a.point,Date.parse(a.seen),187), q=v(b.point,Date.parse(b.seen),187), t=Date.parse(q.seen);
 for (const old of [{...p,mmsi:'316043880'},{...p,seen:q.seen},{...p,seen:new Date(t-241000).toISOString()}])
   assert.notEqual(c.inspect(q,old,t).state,'passed-upstream');
 assert.notEqual(c.inspect({...q,course:91},p,t).state,'passed-upstream');
});
test('page has a live-first map and keeps source authorization server-side',()=>{
 const html=fs.readFileSync('public/saginaw-river-ship-watch/index.html','utf8');
 const js=fs.readFileSync('public/assets/saginaw-ship-watch.js','utf8');
 assert.doesNotMatch(html, /<meta[^>]+content="noindex(?:,follow)?"/i);
 assert.match(html,/Checking current AIS reports/);
 assert.match(html,/Current passage reports/);
 assert.match(html,/href="https:\/\/chrisizworski\.com\/saginaw-river-ship-watch\//);
 assert.doesNotMatch(js,/freighter-ais|openwaters/); // retained offline research helper, not loaded
 assert.match(html,/ship-watch-live-map\.js/);
 assert.doesNotMatch(html,/id="archive"|track-controls|saginaw-ship-watch\.js/);
});

test('archive ship silhouettes are shaped and sized only from one supported AIS value',()=>{
 const icons=require('../public/assets/seaway-vessel-icons.js');
 assert.equal(archive.schema,2);
 assert.deepEqual(archive.samples.map(s=>s.vessel.lengthMeters),[198,194,207]);
 for (const sample of archive.samples) {
   const graphic=icons.icon(sample.vessel,{selected:true});
   assert.equal(graphic.kind,'cargo');
   assert.equal(graphic.band,'large');
   assert.equal(icons.icon({...sample.vessel,shipType:null,lengthMeters:null}).kind,'unknown');
   assert.equal(icons.icon({...sample.vessel,lengthMeters:null}).band,'unknown');
   assert.equal(sample.fixes.length,sample.acceptedFixes);
   assert.ok(sample.fixes.every((f,i)=>i===0||Date.parse(f.seen)>Date.parse(sample.fixes[i-1].seen)));
   if(sample.crossing) assert.ok(sample.fixes.some(f=>f.seen===sample.crossing.secondFix.seen));
 }
});
test('hydrography and all three public shore labels preserve their evidence boundaries',()=>{
 const html=fs.readFileSync('public/saginaw-river-ship-watch/index.html','utf8');
 assert.ok(data.waterAreas[0][0].length>100);
 assert.equal(data.viewpoints.length,3);
 assert.ok(data.viewpoints[2].point[0]>data.viewpoints[0].point[0]);
 assert.match(html,/does <strong>not<\/strong> show Wenonah Park or a downtown crossing/);
 assert.match(html,/youtube\.com\/watch\?v=zWohYnhiBpg/);
 assert.doesNotMatch(html,/<iframe/);
});

test('map desk leads with existing Leaflet and live shared renderer; archive evidence remains offline',()=>{
 const html=fs.readFileSync('public/saginaw-river-ship-watch/index.html','utf8');
 const js=fs.readFileSync('public/assets/saginaw-ship-watch.js','utf8');
 assert.ok(html.indexOf('id="live-status"')<html.indexOf('id="live-ship-map"'));
 assert.ok(html.indexOf('id="live-ship-map"')<html.indexOf('id="shore-parks"'));
 assert.match(html,/\/assets\/leaflet-1\.9\.4\.js/);
 assert.match(js,/fetch\('\/api\/carto-basemap-config'/);
 assert.match(js,/Local USGS riverbanks/);
 assert.match(js,/CARTO unavailable/);
 assert.doesNotMatch(html,/src="[^"]+\.webp/);
 assert.match(js,/Reference photo/);
 for(const f of ['intrepid','courage','compass'])assert.ok(fs.statSync('public/saginaw-river-ship-watch/'+f+'.webp').size<80000);
});

test('the author note links the bay photograph and shore guide without changing the live watch', () => {
  const html=fs.readFileSync('public/saginaw-river-ship-watch/index.html','utf8');
  const url='https://chrisizworski.com/saginaw-river-ship-watch/';
  const notes=html.match(/<section id="field-note"[\s\S]*?<\/section>/g) || [];
  assert.equal(notes.length,1);
  const [note]=notes;
  assert.ok(html.indexOf(note)>html.indexOf('id="passage-desk"'));
  assert.ok(note.includes('href="#watch"') && html.includes('id="watch"'));
  assert.ok(note.includes('href="/chris-izworski/">Chris Izworski</a>'));
  const nodes=source=>Array.from(source.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    m=>JSON.parse(m[1])).flatMap(n=>n['@graph'] || [n]);
  const story=nodes(html).find(n=>n['@id']===url+'#field-note');
  const gallery=nodes(fs.readFileSync('public/chris-izworski-photos/index.html','utf8')).find(n=>n['@type']==='ImageGallery');
  const frame=gallery.hasPart.flatMap(c=>c.image).find(i=>i.url.endsWith('#frame-102'));
  assert.equal(story.author['@id'],frame.creator['@id']);
  assert.deepEqual(story.image,[frame]);
  const path=new URL(frame.contentUrl).pathname;
  assert.ok(note.includes('href="'+path+'"><img src="'+path+'"'));
  assert.ok(note.includes('width="'+frame.width+'" height="'+frame.height+'"'));
  const entry=fs.readFileSync('public/image-sitemap.xml','utf8').split('<url>')
    .find(block=>block.includes('<loc>'+url+'</loc>')).split('</url>')[0];
  assert.ok(entry.includes('<image:loc>'+frame.contentUrl+'</image:loc>'));
  assert.ok(entry.includes('/assets/tool-images/saginaw-river-ship-watch.jpg'));
});
