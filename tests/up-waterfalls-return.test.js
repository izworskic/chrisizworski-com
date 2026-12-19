const test=require('node:test');
const assert=require('node:assert/strict');
const sun=require('../public/assets/up-waterfalls-adventure.js');
const gates=require('../public/assets/up-waterfalls-trip-access.js');
const {plan,byTime}=require('../public/assets/up-waterfalls-munising.js');
const settings={day:'2027-07-10',leave:'09:00',back:'13:00',minutes:120,style:'auto'};
const check=(args={})=>byTime({...settings,...args},sun,gates);
test('return by uses Eastern time, checked round-trip minutes and the long end of each visit',()=>{
  const pair=check();
  assert.deepEqual(pair.ids,['wagner','miners']);
  assert.equal(pair.cost,110);
  assert.equal(pair.slack,10);
  assert.equal(pair.finish,Date.parse('2027-07-10T16:50:00Z'));
  assert.equal(pair.finish-pair.start,230*60000);
  assert.match(pair.season,/9:10 AM/);
  assert.equal(check({back:'12:50'}).slack,0);
  assert.match(check({back:'12:50'}).note,/No time to spare/);
  assert.deepEqual(check({back:'12:49'}).ids,['miners']);
  assert.deepEqual(check({back:'12:19'}).ids,['wagner']);
  assert.deepEqual(check({back:'11:29'}).ids,[]);
  assert.equal(check({minutes:131}).mode,'forest');
  assert.equal(check({minutes:65,style:'long'}).cost,150);
  assert.deepEqual(check({style:'pair',back:'12:49'}).ids,[]);
  assert.match(check({style:'pair',back:'12:49'}).note,/1 more minute before/);
  assert.deepEqual(plan(settings.day,240,120,'auto').ids,pair.ids);
});
test('timed choices respect seasonal holds and a daylight limit that can precede the appointment',()=>{
  for(const day of ['2027-01-05','2027-05-31','2027-10-01','2027-12-20']){
    assert.deepEqual(check({day}).ids,['wagner']);
    for(const style of ['forest','pair','long'])assert.deepEqual(check({day,style}).ids,[]);
  }
  for(const day of ['2027-06-01','2027-09-30'])assert.equal(check({day}).mode,'pair');
  const winter={day:'2027-01-01',leave:'15:00',back:'20:30',minutes:30};
  const w=check(winter);
  assert.ok(w.limit<w.end&&w.slack>=0&&w.slack<30);
  assert.match(w.note,/daylight cutoff/);
  assert.deepEqual(check({...winter,leave:'15:30'}).ids,[]);
  assert.deepEqual(check({leave:'04:30'}).ids,[]);
  assert.deepEqual(byTime(settings,{...sun,solarWindow:()=>null},gates).ids,[]);
});
test('incomplete, impossible, overnight and nonexistent local times withhold the plan',()=>{
  for(const bad of [{day:'2027-02-29'},{day:''},{leave:''},{back:'25:00'},{back:'09:00'},{leave:'21:00',back:'02:00'},
    {day:'2027-03-14',leave:'02:15'},{style:'constructor'},...[NaN,null,undefined,'30',0,-1,1.5,1440].map(minutes=>({minutes}))]){
    assert.deepEqual(check(bad).ids,[]);
  }
  assert.deepEqual(byTime(settings,null,gates).ids,[]);
  assert.deepEqual(byTime(settings,sun,null).ids,[]);
});
test('every offered combination fits both the whole-trip clock and the map daylight window',()=>{
  let found=0;
  for(const day of ['2027-03-14','2027-06-10','2027-09-30','2027-11-07']){
    for(const leave of ['06:00','09:00','13:15','16:30','19:00']){
      for(const minutes of [25,65,90,135,180])for(const style of ['auto','pair','short','forest','long']){
        const r=check({day,leave,minutes,style,back:'21:00'});
        if(!r.ids.length)continue;
        found++;
        assert.ok(r.start>=sun.solarWindow(day,{lat:46.4309,lon:-86.6194}).earliest);
        assert.ok(r.finish<=r.limit&&r.limit<=r.end);
        assert.equal(r.slack*60000,r.limit-r.finish);
        assert.ok(r.ids.every(k=>k==='wagner'||gates.policy(k+'-falls',day).allow));
      }
    }
  }
  assert.ok(found>50);
});
test('before a drive estimate show only a limit, and check a round trip even for a single hike',()=>{
  const first=check({minutes:null});
  assert.deepEqual(first.ids,[]);
  assert.deepEqual(first.checkIds,['wagner','miners']);
  assert.equal(first.allowance,130);
  assert.equal(first.finish,undefined);
  assert.equal(check({minutes:null,style:'long'}).allowance,90);
  assert.equal(check({minutes:null,back:'09:30'}).checkIds,undefined);
  for(const key of ['miners','chapel']){
    const solo=new URL(gates.muTrip([key],settings.day,true)).searchParams;
    assert.equal(solo.get('origin'),solo.get('destination'));
    assert.equal(solo.get('waypoints'),new URL(gates.destination(key+'-falls',settings.day)).searchParams.get('destination'));
    assert.equal(gates.muTrip([key],'2027-02-01',true),'');
  }
  assert.equal(gates.muTrip(['wagner,miners'],settings.day,true),'');
  assert.equal(gates.muTrip(['chapel','miners'],settings.day,true),'');
});
