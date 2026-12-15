'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {visit,local,observations,change}=require('../public/assets/welland-watch');
const T=Date.parse('2026-11-25T15:00:00Z'), M=60000, iso=t=>new Date(t).toISOString();
const plan=(time,options={},now=T)=>visit(now,{lock:'3',day:0,travel:30,stay:60,time,...options});

test('a visit compares a manually entered time with the entire stay, including the edges',()=>{
  for(const [time,expected] of [['09:59','past'],['10:15','before'],['10:30','within'],
    ['11:30','within'],['11:31','after']])assert.equal(plan(time).status,expected);
  const {earliest,latest}=plan('13:00',{lock:'7'});
  assert.equal(local(earliest).time,'11:30');
  assert.equal(local(latest).time,'12:30');
});
test('Ontario dates advance independently of the browser timezone and UTC midnight',()=>{
  const late=Date.parse('2026-07-01T03:45:00Z');
  assert.equal(local(late).day,'2026-06-30');
  const r=plan('00:15',{day:1,lock:'8'},late);
  assert.equal(r.status,'within');
  assert.equal(iso(r.eta),'2026-07-01T04:15:00.000Z');
  assert.equal(plan('00:15',{},late).status,'past');
  assert.equal(local(plan('00:15',{day:1},Date.parse('2027-01-01T04:45Z')).eta).day,'2027-01-01');
});
test('nonexistent or ambiguous times on a clock change need verification',()=>{
  for(const [time,now] of [['02:15','2026-03-07T21:00Z'],['01:40','2026-10-31T15:00Z']]){
    assert.equal(plan(time,{day:1},Date.parse(now)).status,'clock-change');
  }
  assert.equal(iso(plan('03:00',{day:1},Date.parse('2026-03-07T21:00Z')).eta),'2026-03-08T07:00:00.000Z');
});
test('invalid viewing area, date, travel and stay cannot yield a trip',()=>{
  for (const opts of [{lock:'4'},{lock:''},{travel:NaN},{travel:-1},{stay:0},{stay:0.5},
    {stay:721},{day:2},{day:-1},{time:'25:00'},{time:''}])assert.equal(plan('10:30',opts).status,'invalid');
});
const lock={lat:43.155230,lon:-79.193058};
const ship=(min,offset,fields={})=>({mmsi:'366000001',name:'FIXTURE ONE',shipType:70,
  lat:lock.lat+offset,lon:lock.lon,seen:iso(T+min*M),...fields});
const feed=(vessels,checkedAt=T)=>({ok:true,checkedAt:iso(checkedAt),vessels});
const prior=ship(-6,.012),near=ship(-2,.003);
const history=observations(feed([prior],T-5*M),T).current;
const pair=v=>observations(feed([v]),T,history).current.get(prior.mmsi);
test('only two distinct, nearby reports for one ship support a closer or farther comparison',()=>{
  assert.equal(change(pair(prior),lock,T),null);
  assert.ok(change(pair(near),lock,T).delta>0.9);
  assert.ok(change(pair(ship(-2,.022)),lock,T).delta<0);
  assert.equal(change(pair(near),null,T),null);
  assert.equal(change(pair(near),lock,T+9*M+1),null);
  for(const v of [ship(-2,.0115),ship(-1,.07),ship(-5.5,.01),ship(-5,.032),
    ship(-2,.003,{name:'CHANGED'}),ship(-2,.003,{mmsi:'366000002'})]){
    assert.equal(change(pair(v),lock,T),null);
  }
  const current=observations(feed([near]),T,history).current;
  const repeat=observations(feed([near]),T+M,current).current.get(near.mmsi);
  assert.deepEqual(change(repeat,lock,T+M),change(pair(near),lock,T));
});
test('reject failed, stale, future and regressing checks, and distinguish empty coverage',()=>{
  for(const data of [null,{...feed([]),ok:false},feed(null),feed([],T+1),feed([],T-5*M-1),feed(Array(4097))]){
    assert.equal(observations(data,T),null);
  }
  assert.equal(observations(feed([],T-1),T,history,T),null);
  assert.equal(observations(feed([]),T).current.size,0);
  assert.equal(observations(feed([ship(-30,.001)]),T).current.size,1);
  assert.equal(observations(feed([ship(-30,.001)]),T+1).current.size,0);
});
test('a stale, impossible or contradictory newest report cannot promote an older ship',()=>{
  for(const v of [ship(-2,.002),{...near,shipType:37},{...near,name:'DIFFERENT'},{...near,course:45},
    {...near,lat:44,seen:iso(T-M)},{...near,lat:null,seen:iso(T-M)},ship(1,.001)]) {
    for(const list of [[prior,near,v],[v,near,prior]])assert.equal(observations(feed(list),T).current.size,0);
  }
  assert.equal(observations(feed([near],T-3*M),T).current.size,0);
  assert.equal(pair(ship(-7,.002)),undefined);
  assert.equal(pair(ship(-6,.011)),undefined);
  assert.equal(observations(feed([null,{...near,name:{}},{...near,mmsi:'bad'}]),T).current.size,0);
});
