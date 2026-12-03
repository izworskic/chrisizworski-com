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
 assert.equal(lower.acceptedFixes,105);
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
test('pilot discloses historic status, has canonical identity, and fetches no unapproved live AIS feed',()=>{
 const html=fs.readFileSync('public/saginaw-river-ship-watch/index.html','utf8');
 const js=fs.readFileSync('public/assets/saginaw-ship-watch.js','utf8');
 assert.match(html,/name="robots" content="noindex,follow"/);
 assert.match(html,/No live passage prediction here yet/);
 assert.match(html,/Check current passage reports/);
 assert.match(html,/href="https:\/\/chrisizworski\.com\/saginaw-river-ship-watch\//);
 assert.doesNotMatch(js,/freighter-ais|openwaters/);
});
