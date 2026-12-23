'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs');
const sky=require('../public/assets/michigan-night.js');
const local=require('../public/assets/michigan-aurora-local.js');
const now=Date.parse('2026-12-15T23:00:00Z');
const stamp=h=>new Date(now+h*sky.hour).toISOString();
function packet(id,early=90,late=15){
  const [,latitude,longitude,planning_kp]=sky.places[id];
  const sky_cover={updated_at:stamp(0),periods:[early,late].map((percent,i)=>({
    start_time:stamp(1+3*i),end_time:stamp(4+3*i),percent
  }))};
  return {fetched_at:stamp(0),forecast:{peak_24h:6,periods:[
    {time_tag:stamp(1),kp:6},{time_tag:stamp(4),kp:4}]},
    ovation:{regions:[{id,latitude,longitude,planning_kp,sky_cover}]}};
}
function result(d){return local.planning(local.snapshot(d,now,'marquette'),now);}
test('Marquette and statewide agree on the late clearing, even with lower Kp',()=>{
  const d=packet('marquette');
  const a=result(d),b=sky.best(sky.plan('marquette',now,d),'aurora');
  assert.equal(a.state,'monitor');
  assert.deepEqual(a.best,b.row);
  assert.equal(a.best.start,Date.parse(stamp(4)));
  assert.equal(a.best.cloud,15);
  assert.equal(result(packet('marquette',90,75)).state,'cloudy');
});
test('unknown or contradictory weather is never a recommended trip',()=>{
  const d=packet('marquette',10,0),weather=d.ovation.regions[0].sky_cover;
  weather.periods.push(...weather.periods);
  assert.equal(result(d).state,'cloud-unknown');
  weather.periods.length=2;
  assert.equal(result(d).best.cloud,10);
  weather.updated_at=null;
  assert.equal(result(d).state,'cloud-unknown');
  assert.equal(sky.best(sky.plan('marquette',now,d),'aurora'),null);
});
for(const [slug,region] of Object.entries({
  marquette:'marquette',munising:'munising',keweenaw:'keweenaw','mackinaw-city':'mackinaw-city',
  'sleeping-bear-dunes':'traverse-city','paradise-whitefish-point':'sault-ste-marie'
}))test(slug+' keeps its region without relying on stored preferences',()=>{
  const html=fs.readFileSync('public/northern-lights-michigan/'+slug+'/index.html','utf8');
  const href='/northern-lights-michigan/?region='+region+'#aurora-decision';
  assert.ok(html.includes('href="'+href+'"'));
  assert.ok(!html.includes('href="/northern-lights-michigan/"'));
  assert.ok(html.indexOf('michigan-night.js')<html.indexOf('michigan-aurora-local.js'));
});
test('peninsula choices distinguish uncertainty from a supported opening',()=>{
 const good=sky.plan('marquette',now,packet('marquette'));
 const cloudy=sky.plan('munising',now,packet('munising',99,95));
 const missing=sky.plan('keweenaw',now,null);
 const comparison=sky.regionalPick([cloudy,missing,good]);
 assert.equal(comparison.pick.plan.id,'marquette');
 assert.equal(comparison.partial,true);
 assert.equal(sky.regionalPick([cloudy,missing]).pick,null);
});
test('a summer planning date cannot silently imply that Presque Isle is open',()=>{
 const night=sky.evening('marquette','2027-07-04');
 assert.match(sky.parkHours('marquette',night),/outside park hours/);
 assert.equal(sky.parkHours('munising',night),'');
 assert.match(sky.parkHours('marquette',{start:Date.parse(stamp(4)),end:Date.parse(stamp(5))}),/past winter hours/);
});
test('Sleeping Bear needs its own fresh clouds and a shared interval after setup',()=>{
 const d=packet('traverse-city',90,90),site={latitude:44.88,longitude:-86.06};
 const town='sleeping-bear-dunes',localSky={town,available:true,fetched_at:stamp(0),sky_cover:packet('traverse-city',10,10).ovation.regions[0].sky_cover};
 const city=sky.plan('traverse-city',now,d);
 const lake=packet=>local.planning(local.snapshot(d,now,'traverse-city',town,packet),now,site).plan;
 const pair=local.compareShore(city,lake(localSky),now+sky.hour);
 assert.equal(pair.worth,true);
 assert.equal(pair.there.cloud,10);
 assert.equal(pair.here.cloud,90);
 assert.equal(local.compareShore(city,lake(null),now),null);
 assert.equal(local.compareShore(city,lake({...localSky,town:'paradise-whitefish-point'}),now),null);
 assert.equal(local.compareShore(city,lake(localSky),now+10*sky.hour),null);
});
test('After Dark distinguishes observatory hours from beach access and keeps access sources available without scripts',()=>{
 const html=fs.readFileSync(require.resolve('../public/michigan-dark-sky-field-guide/index.html'),'utf8');
 const point=html.split('id="whitefish-point-beach"')[1].split('</article>')[0];
 assert.match(point,/href="https:\/\/wpbo.org\/visit\/"/);
 assert.match(point,/dawn to dusk/);
 assert.doesNotMatch(point,/24\/7|24.hour access|unrestricted overnight/i);
 assert.match(html,/href="https:\/\/www.nps.gov\/slbe\/planyourvisit\/conditions.htm"/);
 assert.match(html,/id="nightAccess"/);
 for(const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(match[1]);
});
