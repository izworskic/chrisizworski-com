const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sky=require('../public/assets/michigan-night.js');
const {MICHIGAN_REGIONS}=require('../lib/aurora.js');
const {hour,minute}=sky;
const now=Date.parse('2026-12-22T00:17:00Z');
const at=n=>new Date(now-17*minute+n*hour).toISOString();
function forecast(){
  return {
    fetched_at:new Date(now).toISOString(),
    forecast:{peak_24h:7,periods:[{time_tag:at(0),kp:7},{time_tag:at(3),kp:2}]},
    ovation:{regions:[{id:'bay-city',sky_cover:{
      updated_at:at(0),periods:[95,15,65,0].map((percent,i)=>({start_time:at(i),end_time:at(i+1),percent}))
    }}]}
  };
}
test('Eight reference points and thresholds stay aligned with regional forecasts',()=>{
  assert.deepEqual(Object.keys(sky.places),MICHIGAN_REGIONS.map(r=>r.id));
  for(const r of MICHIGAN_REGIONS){
    assert.deepEqual(sky.places[r.id].slice(1),[r.latitude,r.longitude,r.planning_kp]);
    const p=sky.plan(r.id,now);
    assert.equal(p.span.start,now);
    assert.ok(p.rows.every(r=>Number.isFinite(r.alt)&&r.az&&r.lit>=0&&r.lit<=100));
  }
  assert.equal(sky.plan('__proto__',now),null);
});
test('Find a clearing inside a three-hour NOAA block without borrowing the next one',()=>{
  const p=sky.plan('bay-city',now,forecast());
  const pick=sky.best(p,'aurora');
  assert.equal(pick.row.start,Date.parse(at(1)));
  assert.equal(pick.cloud,15);
  assert.equal(pick.level,2);
  assert.equal(p.rows.find(r=>r.start===Date.parse(at(3))).kp,2);
  assert.equal(p.rows.at(-1).kp,null);
  const d=forecast();
  for(const c of d.ovation.regions[0].sky_cover.periods.slice(0,3))c.percent=100;
  assert.equal(sky.best(sky.plan('bay-city',now,d),'aurora').label,'Mostly cloudy');
});
test('Stale data, stale clouds, absent Kp and a real zero remain distinct',()=>{
  const d=forecast();
  assert.equal(sky.best(sky.plan('bay-city',now+21*minute,d),'aurora'),null);
  d.ovation.regions[0].sky_cover.updated_at=at(-13);
  assert.equal(sky.best(sky.plan('bay-city',now,d),'aurora'),null);
  d.ovation.regions[0].sky_cover.updated_at=at(0);
  d.forecast.peak_24h=null;
  const p=sky.plan('bay-city',now,d);
  assert.equal(sky.best(p,'aurora'),null);
  assert.ok(sky.best(p,'moon'));
  d.forecast.peak_24h=0;
  for(const period of d.forecast.periods)period.kp=0;
  assert.equal(sky.best(sky.plan('bay-city',now,d),'aurora').level,0);
});
test('Regional meteor fallback checks the place, age, darkness and radiant',()=>{
  const h={time:at(1),sky:'dark',score:81,cloud:7,radiantAlt:32};
  const met={location:{lat:43.59,lon:-83.89},generatedAt:at(0),status:'ok',forecast:{updated:at(-3),hours:[h]}};
  const read=(id='bay-city')=>sky.best(sky.plan(id,now,null,met),'meteors');
  assert.equal(read().level,2);
  assert.equal(read('marquette'),null);
  h.radiantAlt=-3;assert.equal(read().level,0);
  h.radiantAlt=18;h.sky='twilight';assert.equal(read(),null);
  h.sky='dark';met.forecast.updated=at(-19);assert.equal(read(),null);
});
test('First minute of darkness, midnight and both clock changes stay on one night',()=>{
  for(const date of ['2026-12-21','2027-03-13','2027-11-06']){
    const start=Date.parse(date+'T18:00Z');
    const p=sky.plan('marquette',start);
    for(const offset of [minute,7*hour]){
      const remaining=sky.plan('marquette',p.span.start+offset);
      assert.equal(remaining.span.end,p.span.end);
      assert.equal(remaining.span.start,p.span.start+offset);
      assert.ok(remaining.rows.every((r,i)=>r.end>r.start&&(!i||r.start===remaining.rows[i-1].end)));
    }
  }
});
test('Only compare simultaneous dark time after arrival. Do not ignore a better option at home',()=>{
  const row=(n,cloud)=>({start:now+n*hour,end:now+(n+1)*hour,cloud,up:false,lit:20});
  const home={rows:[row(0,95),row(1,65)]};
  const away={rows:[row(0,2),row(1,15)]};
  const diff=sky.compare(home,away,'stars',now+hour+500);
  assert.equal(diff.start,now+hour+minute);
  assert.equal(diff.there.cloud,15);
  assert.equal(diff.worth,true);
  home.rows.push(row(2,5));
  assert.equal(sky.compare(home,away,'stars',now+hour).worth,false);
  home.rows[1].cloud=null;
  assert.equal(sky.compare(home,away,'stars',now+hour),null);
  assert.equal(sky.compare(home,away,'stars',now+2*hour),null);
});
test('Existing search entry points keep a single self-canonical and usable static links',()=>{
  for(const slug of ['michigan-dark-sky-field-guide','full-moon','northern-lights-michigan']){
    const html=fs.readFileSync('public/'+slug+'/index.html','utf8');
    assert.equal(html.match(/rel="canonical"/g)?.length,1);
    assert.ok(html.includes('href="https://chrisizworski.com/'+slug+'/"'));
    assert.equal(html.match(/<h1\b/g)?.length,1);
    assert.ok(html.includes('/michigan-dark-sky-field-guide/'));
  }
});

test('summer planner separates sunset, dark intervals and three local nights across Michigan',()=>{
  const t=Date.parse('2027-06-21T20:00Z');
  for(const key of Object.keys(sky.places)){
    const summer=sky.evening(key,'2027-06-21'),winter=sky.evening(key,'2027-12-21');
    assert.ok(summer.start>summer.sunset+hour);
    assert.ok(summer.end-summer.start<winter.end-winter.start);
    for(let i=0;i<3;i++){
      const e=sky.evening(key,'2027-06-'+(21+i));
      const p=sky.plan(key,t,null,null,i);
      assert.ok(Math.abs(p.span.start-e.start)<=minute);
      assert.ok(Math.abs(p.span.end-e.end)<=minute);
      assert.equal(sky.best(p,'aurora'),null);
    }
  }
  assert.equal(sky.evening('marquette','2027-02-29'),null);
  assert.equal(sky.evening('toString','2027-06-21'),null);
});
test('daylight spike cannot win a summer night and forecasts age from now',()=>{
  const t=Date.parse('2027-06-21T20:00Z');
  const iso=h=>new Date(t+h*hour).toISOString();
  const f={fetched_at:iso(0),forecast:{peak_24h:9,periods:[{time_tag:iso(1),kp:9},{time_tag:iso(31),kp:5}]},
    ovation:{regions:[{id:'munising',sky_cover:{updated_at:iso(-1),periods:[{start_time:iso(0),end_time:iso(72),percent:10}]}}]}};
  assert.equal(sky.best(sky.plan('munising',t,f),'aurora'),null);
  assert.equal(sky.best(sky.plan('munising',t,f,null,1),'aurora').row.kp,5);
  f.fetched_at=iso(-1);
  assert.equal(sky.best(sky.plan('munising',t,f,null,1),'aurora'),null);
});
test('a partial meteor interval ends at dawn and never supplies the following clouds',()=>{
  const h={time:at(1),darkUntil:Date.parse(at(1))+20*minute,sky:'dark',score:73,cloud:15,radiantAlt:23};
  const m={status:'ok',generatedAt:at(0),location:{lat:43.59,lon:-83.89},forecast:{hours:[h],updated:at(0)}};
  const plan=sky.plan('bay-city',now,null,m);
  assert.equal(sky.best(plan,'meteors').row.end,h.darkUntil);
  assert.ok(plan.rows.filter(r=>r.start>=h.darkUntil).every(r=>r.cloud===null));
});
test('a third-night cutoff and an interior gap are distinct from a quiet full night',()=>{
  const row=(i,kp)=>({start:now+i*hour,end:now+(i+1)*hour,cloud:0,kp});
  const coverage=(...values)=>sky.auroraCoverage({rows:values.map((kp,i)=>row(i,kp))});
  assert.equal(coverage(null,null),null);
  assert.deepEqual(coverage(0,0),{end:now+2*hour,partial:false,early:false});
  assert.deepEqual(coverage(2,0,null),{end:now+2*hour,partial:true,early:true});
  assert.deepEqual(coverage(0,null,3),{end:now+3*hour,partial:true,early:false});
});
