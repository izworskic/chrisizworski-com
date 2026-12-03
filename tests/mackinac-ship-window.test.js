'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {estimate,createWatch,ORIGIN,MAX_FIX_AGE,project,daytimeShoreWindow,shoreTarget}=require('../public/assets/mackinac-ship-window');
const {createPageHandler}=require('../lib/freighter-page');
const sample=require('./fixtures/mackinac-noaa-passages.json');
const [{prior:westPrior,current:westCurrent}, {prior:eastPrior,current:eastCurrent}]=sample.cases;
const time=x=>Date.parse(x.seen);
const now=time(eastCurrent)+60000;

test('genuine archived tracks yield distinct direction and encompass the future main-span bracket',()=>{
 for(const {prior,current,before,after} of sample.cases){
  const p=estimate(prior,current,time(current)+60000);
  assert.ok(p, current.name);
  assert.ok(project(before).along * project(after).along < 0);
  assert.match(p.direction, project(before).along>0 ? /^Westbound/ : /^Eastbound/);
  assert.ok(p.start<=time(before) && p.end>=time(after));
  assert.ok(time(current)<time(before)); // No crossing observations were inputs to the forecast.
 }
});

test('rejects bad timing, stale and future reports, invalid numeric inputs and no name-derived types',()=>{
 assert.equal(estimate(eastPrior,eastCurrent,time(eastCurrent)+MAX_FIX_AGE+1),null);
 assert.equal(estimate(eastPrior,eastCurrent,time(eastCurrent)-1),null);
 for(const override of [
  {speedKnots:0}, {speedKnots:'9.0'}, {speedKnots:null}, {course:null}, {course:360},
  {course:280}, {shipType:60}, {shipType:52}, {shipType:null}, {source:'different'},
  {mmsi:'123456789'}, {seen:'2025-08-15 12:00:00'}, {lat:ORIGIN.lat+.1}, {lon:NaN}
 ]) assert.equal(estimate(eastPrior,{...eastCurrent,...override},now),null,JSON.stringify(override));
 assert.equal(estimate(eastCurrent,eastCurrent,now),null);
});

test('a north-side track moving east does not qualify and a passed ship does not become the next ship',()=>{
 const offGate = x=>({...x,lat:x.lat+.012});
 assert.equal(estimate(offGate(eastPrior),offGate(eastCurrent),now),null);
 const {before,after}=sample.cases[1];
 assert.equal(estimate(before,after,time(after)),null);
 // Wrong-way report cannot match an approaching westbound course at a western-side position.
 assert.equal(estimate(eastPrior,{...eastCurrent,course:westCurrent.course},now),null);
});

test('watch demands a second actual update; duplicate timestamps, stopped vessel and expiry withhold',()=>{
 const watch=createWatch();
 watch.update([eastPrior],time(eastPrior));
 assert.equal(watch.next([eastPrior],time(eastPrior)),null);
 watch.update([eastPrior],time(eastPrior)+60000);
 assert.equal(watch.next([eastPrior],time(eastPrior)+60000),null);
 watch.update([eastCurrent],now);
 assert.equal(watch.next([eastCurrent],now).mmsi,eastCurrent.mmsi);
 const stop={...eastCurrent,seen:new Date(now).toISOString(),speedKnots:0};
 watch.update([stop],now);
 assert.equal(watch.next([stop],now),null);
 assert.equal(watch.next([eastCurrent],now),null);
 assert.equal(watch.next([stop],now+MAX_FIX_AGE+1),null);
 assert.ok(estimate(westPrior,westCurrent,time(westCurrent)+60000));
});

test('HTML rights capability defaults off and only accepts named sources from the trusted handler',async()=>{
 const html=()=>'<section id="mackinac-ship-window" hidden></section>';
 const load=async()=>{throw Error('fixture outage');};
 for(const rights of [()=>false,()=>'true',()=>true,()=>['unknown','bad value'],()=>[' AisHub ','openwaters']]){
  let body;
  const res={setHeader(){},status(code){assert.equal(code,200);return this;},send(content){body=content;}};
  await createPageHandler(html,load,rights)({method:'GET',query:{rights:'true'}},res);
  assert.equal(body.includes('data-approved-sources="aishub,openwaters"'),Array.isArray(rights())&&rights()[0]===' AisHub ');
 }
});

test('an intervening position is a barrier even when only ten seconds earlier',()=>{
 for(const override of [{speedKnots:0},{course:270},{source:'other'},{shipType:null},{lat:ORIGIN.lat+.15},{}]){
  const watch=createWatch(),justBefore=time(eastCurrent)-10000;
  watch.update([eastPrior],time(eastPrior));
  watch.update([{...eastCurrent,seen:new Date(justBefore).toISOString(),...override}],justBefore);
  watch.update([eastCurrent],now);
  assert.equal(watch.next([eastCurrent],now),null,JSON.stringify(override));
 }
 const watch=createWatch();
 watch.update([eastPrior],time(eastPrior));
 watch.update([eastCurrent],now);
 watch.update([{...eastCurrent,course:280}],now);
 assert.equal(watch.next([eastCurrent],now),null);
});

test('shore deadline reserves five minutes and is withheld when arrival is too close',()=>{
 const now=Date.UTC(2025,7,15,16,0,0); // noon EDT
 const window=start=>({start,end:start+10*60000});
 assert.equal(shoreTarget(window(now+14*60000+42000),now),now+9*60000);
 assert.equal(shoreTarget(window(now+10*60000),now),now+5*60000);
 assert.equal(shoreTarget(window(now+10*60000-1),now),null);
 assert.equal(shoreTarget(window(now),now),null);
 assert.equal(shoreTarget(null,now),null);
});

test('withholds park target for real pre-dawn passage, late endpoint, and winter daylight offset',()=>{
 const nightNow=time(eastCurrent)+60000;
 const arrival=estimate(eastPrior,eastCurrent,nightNow);
 assert.ok(arrival);
 assert.equal(daytimeShoreWindow(arrival),false);
 assert.equal(shoreTarget(arrival,nightNow),null);
 const summer=Date.UTC(2025,7,15,19,50); // 3:50 PM EDT
 assert.equal(daytimeShoreWindow({start:summer,end:summer+10*60000}),true);
 assert.equal(daytimeShoreWindow({start:summer,end:summer+10*60000+1}),false);
 const winter=Date.UTC(2025,11,1,15,0); // 10:00 AM EST
 assert.equal(daytimeShoreWindow({start:winter+5*60000,end:winter+30*60000}),true);
 assert.equal(daytimeShoreWindow({start:winter+4*60000,end:winter+30*60000}),false);
});
