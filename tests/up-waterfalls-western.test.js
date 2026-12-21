'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {decision,field,snowReport,dateAt,isDay}=require('../public/assets/up-waterfalls-western.js');
const {classify}=require('../public/assets/up-waterfalls-river-conditions.js');
const july='2027-07-10', winter='2026-12-18';
const ids=['bond','nawadaha','manido','manabezho','great-conglomerate','potawatomi','gorge','rainbow','sandstone'];

test('Bond lot, walking budget and the upstream spring signal stay independent',()=>{
  for(const day of [winter,'2027-04-20','2027-11-01'])assert.deepEqual(decision('bond',day,300).ids,[]);
  for(const day of ['2027-05-12','2027-10-19'])assert.match(decision('bond',day,60).title,/Call about the gate/);
  assert.deepEqual(decision('bond',july,50).ids,[]);
  assert.deepEqual(decision('bond',july,60).ids,['bond-falls']);
  assert.match(field('bond',null,null,winter).note,/above the reservoir/);
});

test('one Presque Isle arrival and the circuit require different time and seasonal checks',()=>{
  assert.deepEqual(decision('nawadaha',winter,75).ids,['nawadaha-falls']);
  assert.deepEqual(decision('nawadaha',winter,300,'all').ids,[]);
  assert.deepEqual(decision('manido',july,120,'all').ids,[]);
  assert.deepEqual(decision('manabezho',july,180,'all').ids,['nawadaha-falls','manido-falls','manabezho-falls']);
  assert.match(decision('manabezho',july,180,'all').note,/stairs and bridge/);
});

test('Black River research respects the closed trail, shared lot and individual work zones',()=>{
  for(const id of ids.slice(4)){
    assert.deepEqual(decision(id,winter,300,'all').ids,[]);
    assert.deepEqual(decision(id,july,180,'all').ids,[]);
    assert.deepEqual(decision(id,july,300,'all').ids,id==='sandstone'?[]:['great-conglomerate-falls','potawatomi-falls','gorge-falls','rainbow-falls']);
  }
  assert.deepEqual(decision('sandstone',july,300).ids,[]);
  assert.match(decision('rainbow',july,90).title,/work zone/);
  assert.deepEqual(decision('gorge',july,50).ids,['gorge-falls']);
  assert.match(fs.readFileSync('public/assets/up-waterfalls-day-sheet.js','utf8'),/Potawatomi and Gorge share a parking area/);
});

test('local calendar, invalid inputs and nonexistent days cannot silently select a plan',()=>{
  const instant=Date.parse('2027-05-01T04:20:00Z');
  assert.equal(dateAt('America/Detroit',instant),'2027-05-01');
  assert.equal(dateAt('America/Chicago',instant),'2027-04-30');
  for(const day of [null,'','2027-02-29','0000-01-01','2027-04-31','NaN'])assert.equal(isDay(day),false);
  for(const args of [['constructor',july,90],['bond',july,Infinity],['bond',july,60,'bad'],['bond','',90]])assert.deepEqual(decision(...args).ids,[]);
});

test('USGS comparisons require the exact series, two valid completed days and compatible units',()=>{
  const id='USGS-04031000',series='5f39d03a885e42ca86e9fe014fbc7ff4';
  const row=(time,value,extra)=>({properties:{time,value,monitoring_location_id:id,parameter_code:'00060',statistic_id:'00003',unit_of_measure:'ft^3/s',time_series_id:series,approval_status:'Provisional',qualifier:[],...extra}});
  const latest=row('2026-12-17',53.3),week=row('2026-12-10',79.8);
  const reading=(...features)=>field('black',classify({features},id,winter),null,winter).river;
  assert.match(reading(latest,week),/33% below/);
  for(const extra of [{time_series_id:'x'},{qualifier:['Ice']},{approval_status:'missing'},{unit_of_measure:'m3/s'},{monitoring_location_id:'USGS-04033000'}]){
    assert.doesNotMatch(reading(row('2026-12-17',50,extra),week),/cubic feet per second/);
    assert.doesNotMatch(reading(latest,row('2026-12-10',34,extra)),/%/);
  }
  assert.doesNotMatch(reading(latest,row('2026-12-17',22)),/cubic feet/);
  assert.doesNotMatch(reading(row(winter,99)),/cubic feet/);
  assert.match(reading(week),/too old/);
});

test('a missing or old depth stays unknown and a trace is preserved',()=>{
  const now=Date.parse(winter+'T13:00:00Z');
  const station={id:79411,name:'PAULDING',lat:46.3976,lon:-89.1794,days:[['T',0],[null,0]]};
  const data={checked:winter+'T12:30:00Z',dates:['2026-12-17',winter],rows:[station]};
  assert.deepEqual(snowReport(data,'bond',now),{day:'2026-12-17',depth:'T'});
  assert.equal(snowReport(data,'porkies',now),null);
  assert.equal(snowReport(data,'bond',now+86400000),null);
  assert.equal(snowReport(data,'bond',now-3600000),null);
  for(const rows of [[],[station,station],[{...station,lat:45}],[{...station,days:[[-1,0],[null,0]]}]]){
    assert.equal(snowReport({...data,rows},'bond',now),null);
  }
});

test('nine canonical guides share the decision engine and only two rivers have enough history',()=>{
  for(const id of ids){
    const doc=fs.readFileSync('public/upper-peninsula-waterfalls/'+id+'-falls/index.html','utf8');
    assert.equal((doc.match(/<h1>/g)||[]).length,1);
    assert.ok(doc.includes('rel="canonical" href="https://chrisizworski.com/upper-peninsula-waterfalls/'+id+'-falls/"'));
    assert.ok(doc.includes('data-stop="'+id+'"'));
    assert.match(doc,/up-waterfalls-river-conditions\.js.*up-waterfalls-western\.js/);
    assert.match(doc,/id="west-date"/);
    assert.match(doc,/id="west-check"/);
    const count=(doc.match(/data-window=/g)||[]).length;
    if(['manido','manabezho','nawadaha'].includes(id)){
      assert.equal(count,0);
      assert.match(doc,/too few complete springs/);
    }else{
      assert.equal(count,6);
      assert.ok(doc.includes(id==='bond'?'458 cfs':'789 cfs'));
      assert.match(doc,/USGS-0403/);
    }
  }
});
