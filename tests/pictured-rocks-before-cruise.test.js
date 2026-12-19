'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {commitment,cruiseTruth}=require('../public/assets/pictured-rocks-v5.js');
const {evaluate,route,stops,lightWindow}=require('../public/assets/pictured-rocks-before-cruise.js');
const roads=require('../public/assets/up-waterfalls-trip-access.js');
const sun=require('../public/assets/daylight-core.js');
const guide=require('../public/assets/up-waterfalls-munising.js');
const catalog=require('../data/up-waterfalls.json').waterfalls;
const today='2026-12-19';
const may='2027-05-08',june='2027-06-06';
function sailing(day=may,time='14:00'){
  const value=commitment(day,time,today);
  return {day,today,now:'11:00',checkIn:value.checkIn,active:!!value.slot,walk:'moderate',party:'adults'};
}
// Synthetic checked minutes, never driving defaults.
const sample={start:'11:50',out:'10',park:'5',back:'10',dockWalk:'15',checked:true};
const check=(fields={},trip={},id='wagner')=>evaluate(id,{...sample,...fields},{...sailing(),...trip},roads,sun);

test('opening afternoon holds the dock target on a 35-minute slip',()=>{
  const a=check(),b=check({start:'12:25'});
  assert.equal(a.state,'fits');
  assert.deepEqual([a.latestStart,a.leaveLot,a.arrival,a.target,a.slack],[715,760,780,795,5]);
  assert.equal(b.state,'late');
  assert.equal(b.slack,-30);
  assert.equal(b.leaveLot,undefined);
  assert.equal(check({start:'11:55'}).slack,0);
  assert.equal(check({start:'11:56'}).state,'late');
  assert.equal(check({start:'12:25'},sailing(may,'17:00')).state,'fits');
});
test('both drives, parking at the falls, dock parking and walking remain separate',()=>{
  for(const key of ['out','park','back','dockWalk']){
    for(const value of [null,undefined,'',0,'0','-1','2.5','1e2','721',NaN,'<b>']){
      const answer=check({[key]:value});
      assert.equal(answer.state,'budget',key+' '+value);
      assert.equal(answer.leaveLot,undefined);
    }
    const later=check({[key]:String(+sample[key]+6)});
    assert.equal(later.slack,-1);
  }
  assert.equal(check({checked:false}).state,'unconfirmed');
  assert.equal(check({checked:'true'}).state,'unconfirmed');
  assert.equal(check({out:'',dockWalk:''}).room,45);
  assert.equal(check({out:''}).room,30);
  assert.equal(check({out:'8',back:'12'}).leaveLot,758);
});
test('seasonal, party, access and walking limits outrank an otherwise easy fit',()=>{
  const morning={start:'09:00'};
  for(const day of [may,'2027-05-31','2027-10-01'])
    assert.equal(check(morning,sailing(day),'miners').state,'held');
  for(const day of ['2027-06-01',june,'2027-09-30']){
    const trip=sailing(day);
    assert.equal(check(morning,trip,'miners').state,'fits');
    assert.equal(check(morning,{...trip,walk:'easy'},'miners').state,'held');
    assert.equal(check(morning,{...trip,party:'limited'}).state,'held');
    assert.equal(check({},trip,'miners').state,'late');
    assert.equal(check({},trip).state,'fits');
    assert.equal(evaluate('miners',morning,trip,null,sun).state,'held');
  }
  assert.equal(evaluate('wagner',sample,sailing(),null,sun).state,'held');
  assert.equal(evaluate('wagner',sample,sailing(),roads,null).state,'unknown');
});
test('no planning through midnight, past starts, cancellations, invalid or missing times',()=>{
  for(const start of ['25:00','11:60','',null,'8:00'])assert.equal(check({start}).state,'empty');
  for(const start of ['13:15','15:00','23:59'])assert.equal(check({start}).state,'late');
  assert.equal(check({start:'04:00'}).state,'early');
  assert.equal(check({},{today:may,now:'11:51'}).state,'past');
  for(const trip of [{active:false},{canceled:true},{shortNotice:true},{today:'2027-05-09'},{checkIn:'24:00'}])
    assert.equal(check({},trip).state,'off');
  for(const [day,time] of [['2027-05-07','14:00'],[may,'10:00'],[june,''],['2028-05-08','14:00']])
    assert.equal(evaluate('wagner',sample,sailing(day,time),roads,sun).state,'off');
});
test('route waypoints match public parking evidence and the upper visit times stay in sync',()=>{
  for(const [key,stop] of Object.entries(stops)){
    const row=catalog.find(r=>r.id===key+'-falls');
    assert.equal(row.status,'verify');
    assert.equal(row.publication,'verified-access-guide');
    assert.deepEqual(stop.lot,[row.parkingLocation.lat,row.parkingLocation.lng]);
    assert.notDeepEqual(stop.lot,[row.lat,row.lng]);
    assert.equal(stop.visit,guide.plan(june,120,15,key==='miners'?'forest':'short').cost);
    const url=new URL(route(key));
    assert.equal(url.searchParams.get('waypoints'),stop.lot.join(','));
    assert.equal(url.searchParams.get('destination'),'100 City Park Drive, Munising, MI');
    assert.equal(url.searchParams.get('origin'),'Munising, MI');
    assert.equal(url.searchParams.has('departure_time'),false);
  }
});
test('every 2027 departure respects the dock margin and buffered daylight',()=>{
  let n=0;
  for(let ms=Date.parse(may);ms<=Date.parse('2027-10-24');ms+=86400000){
    const day=new Date(ms).toISOString().slice(0,10);
    const light=lightWindow(day,stops.wagner.lot,sun);
    const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
    for(const slot of cruiseTruth(day,today).slots){
      const trip=sailing(day,slot.time);
      const target=Number(slot.time.slice(0,2))*60+Number(slot.time.slice(3))-45;
      const limit=Math.min(target,light.last);
      const latest=limit-80;
      const a=check({start:time(latest)},trip);
      if(latest>=light.first){
        assert.equal(a.state,'fits',day+' '+slot.time);
        assert.equal(a.arrival+10,limit);
        assert.equal(a.target,target);
        assert.equal(check({start:time(latest+1)},trip).state,'late');
      }else assert.equal(a.state,'early');
      n++;
    }
  }
  assert.equal(n,1416);
});
test('optional controls load with the existing calendar and never store trip minutes',()=>{
  const html=readFileSync('public/labs/pictured-rocks-planner/index.html','utf8');
  const js=readFileSync('public/assets/pictured-rocks-before-cruise.js','utf8');
  for(const file of ['daylight-core','up-waterfalls-trip-access','pictured-rocks-before-cruise']){
    const index=html.indexOf('/assets/'+file+'.js');
    assert.ok(index>0&&index<html.indexOf('/assets/pictured-rocks-v5.js'));
  }
  assert.match(html,/id="beforeCruise"[^>]*hidden/);
  assert.doesNotMatch(js,/localStorage|sessionStorage|fetch\(|gtag\(|geolocation/);
});
