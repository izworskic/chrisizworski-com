'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {project,visit} = require('../public/assets/ship-passage-window.js');
const river = require('../public/assets/saginaw-river-passage.js');
const geometry = require('../public/saginaw-river-ship-watch/corridor.json');
const now = Date.parse('2026-12-17T15:00Z'), minute = 60000;
const ago = n=>new Date(now-n*minute).toISOString();
const report = {seen:ago(1),mmsi:'366101001',source:'aishub',name:'TEST SHIP',shipType:70,
  lat:43.6085,lon:-83.8835,speedKnots:4,course:230};
const route = {status:'ahead',distanceKm:1.852,maxKnots:16};
const run = (r={},t={},at=now)=>project({...report,...r},{...route,...t},at);
function feed(vessels=[report],changes={}){
  return {data:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:ago(0),
    attribution:[{source:'aishub',credit:'Synthetic test'}],vessels,...changes}};
}

test('single fresh fix gives a bounded local scenario anchored to report time',()=>{
  const w=run();
  assert.equal(w.kind,'window');
  assert.deepEqual([w.start,w.end],[now+10*minute,now+20*minute]);
  assert.deepEqual(run({},{},now+2*minute),w);
  assert.ok(run({speedKnots:2}).start>w.start);
  assert.equal(run({},{},now+4*minute).kind,'stale');
  assert.equal(run({seen:ago(4.99)}).kind,'window');
  assert.equal(run({},{distanceKm:0.05}).kind,'elapsed');
  assert.equal(run({},{distanceKm:18.52}).kind,'distant');
  assert.equal(run({},{progressKnots:2}).end,now+30*minute);
  assert.equal(run({},{progressKnots:5.9}).start,now+5*minute);
});
test('withhold on missing, ambiguous, implausible, stopped, future or conflicting reports',()=>{
  for(const r of [{course:null},{course:360},{speedKnots:0},{speedKnots:null},{speedKnots:1.4},
    {speedKnots:NaN},{speedKnots:17},{seen:ago(-1)},{seen:'bad'},{seen:ago(5)}])
    assert.notEqual(run(r).kind,'window',JSON.stringify(r));
  for(const t of [{status:'behind'},{status:'unclear'},{status:'near'},{distanceKm:0},
    {distanceKm:NaN},{distanceKm:null},{progressKnots:0},{progressKnots:-1},
    {progressKnots:1.9},{progressKnots:9},{conflict:true}])
    assert.notEqual(run({},t).kind,'window',JSON.stringify(t));
  assert.equal(run({speedKnots:0}).kind,'stopped');
});
test('travel changes the decision, while the window remains fixed',()=>{
  const w=run();
  assert.deepEqual(visit(w,5,now),{kind:'fits',leave:now+5*minute});
  assert.equal(visit(w,0,now).kind,'fits');
  assert.equal(visit(w,10,now).kind,'fits');
  assert.equal(visit(w,10,now+minute).kind,'partial');
  assert.equal(visit(w,20,now).kind,'miss');
  for(const travel of [null,-1,0.5,NaN,181])assert.equal(visit(w,travel,now).kind,'invalid');
  assert.equal(visit(w,0,w.expires).kind,'unavailable');
});
test('Saginaw uses the channel, correct bank direction and intervening bridges and docks',()=>{
  const e=river.create(geometry);
  const [s]=e.read(feed(),now).ships;
  const east=e.target(s,'wenonah'),west=e.target(s,'veterans'),lower=e.target(s,'smith');
  const w=e.passage(s,east,now);
  assert.equal(east.checkpoints.length,2);
  assert.equal(east.intervening.length,1);
  assert.deepEqual([w.start,w.end],[now+5*minute,now+15*minute]);
  assert.ok(e.passage(s,west,now).end>w.end);
  assert.equal(e.passage(s,lower,now).kind,'off-route');
  const same=e.read(feed(),now+minute).ships[0];
  assert.deepEqual(e.passage(same,e.target(same,'wenonah'),now+minute),w);
  const e2=river.create(geometry),down=e2.read(feed([{...report,course:50}]),now).ships[0];
  assert.equal(e2.passage(down,e2.target(down,'smith'),now).kind,'window');
  assert.equal(e2.passage(down,e2.target(down,'wenonah'),now).kind,'off-route');
});
test('fresh progress widens the range, and motion against the course suppresses it through refresh',()=>{
  const a={...report,lat:43.61152,lon:-83.88273}, b={...report,lat:43.61087,lon:-83.88398};
  const check=(e,v)=>{
    const s=e.read(feed([v]),now).ships[0];
    return e.passage(s,e.target(s,'wenonah'),now);
  };
  const e=river.create(geometry);
  check(e,{...a,seen:ago(3)});
  const w=check(e,b);
  assert.ok(w.progress>1.99 && w.progress<2.3);
  assert.ok(w.end>check(river.create(geometry),b).end);
  assert.deepEqual(check(e,b),w);
  for(const prior of [b,a]){
    const reverse=river.create(geometry);
    check(reverse,{...prior,seen:ago(3)});
    assert.equal(check(reverse,a).kind,'changing');
    assert.equal(check(reverse,a).kind,'changing');
  }
  assert.notEqual(check(e,{...b,course:50}).kind,'window');
  assert.equal(check(e,{...b,seen:ago(.3),speedKnots:0}).kind,'stopped');
});
test('bay destinations, duplicate conflicts, unsupported sources and outages cannot create a watch',()=>{
  const e=river.create(geometry);
  const bay={...report,lat:43.86,lon:-83.62,destination:'BAY CITY MI'};
  const x=e.read(feed([bay]),now);
  assert.equal(x.inbound.length,1);
  assert.deepEqual(x.ships,[]);
  for(const state of [feed([report,{...report,speedKnots:3}]),feed([{...report,source:'unknown'}]),
    feed([report],{attribution:[]}),feed([report],{checkedAt:ago(3)}),
    {...feed(),failed:true},{...feed(),blocked:true},feed([report],{displayPolicy:'none'})]){
    assert.equal(e.read(state,now).ships.length,0);
  }
});
