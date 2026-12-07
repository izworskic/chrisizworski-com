'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const R=require('../lib/shed-snow-retreat.cjs');
const E=require('../public/assets/this-week-engine.js');
const now=new Date('2027-03-15T19:00:00Z'),nowMs=+now;
// One synthetic station record: 14 completed days (Mar 1 to 14) of snow depth in inches.
function snow(values,{km=12,name='Test COOP station'}={}){
 return [{name,sid:'TEST1',km,values:values.map((v,i)=>({date:'2027-03-'+String(i+1).padStart(2,'0'),depthIn:v}))}];
}
test('history request asks NOAA ACIS for station snow depth over the 14 completed days before today',async()=>{
 let seen=null;
 const fetchFn=async url=>{seen=new URL(String(url));return {ok:true,json:async()=>({data:[]})};};
 const x=await R.history({lat:43.5945,lon:-83.8889},{fetchFn,now});
 assert.equal(seen.hostname,'data.rcc-acis.org');
 assert.equal(seen.pathname,'/MultiStnData');
 const params=JSON.parse(seen.searchParams.get('params'));
 assert.deepEqual(params.elems,[{name:'snwd'}]);
 assert.equal(params.sdate,'2027-03-01');assert.equal(params.edate,'2027-03-14');
 assert.equal(x.status,'unavailable');
});
test('seven straight bare station days are a persistent station signal only',()=>{
 const x=R.analyze(snow([8,7,4,2,1,1,'T',0,0,0,0,0,0,0].map(v=>v==='T'?0:v)),now);
 assert.equal(x.status,'persistently_bare');assert.equal(x.days.length,14);
 assert.match(x.interpretation,/not snow at your field/i);
 assert.equal(x.throughDate,'2027-03-14');
 assert.equal(x.station.name,'Test COOP station');
});
test('two days bare following snow is recent retreat, one day is not confirmed persistence',()=>{
 const good=R.analyze(snow([8,8,8,7,7,6,6,5,4,3,3,2,0,0]),now);
 assert.equal(good.status,'recent_retreat');assert.notEqual(good.status,'persistently_bare');
 const brief=R.analyze(snow([8,8,6,5,5,4,4,4,4,3,3,1,1,0]),now);
 assert.equal(brief.status,'possible_brief_thaw');
});
test('a thinner still covered station is never declared bare',()=>{
 const x=R.analyze(snow([8,8,7,7,6,6,5,5,5,4,4,3,3,2]),now);
 assert.equal(x.status,'thinning');assert.ok(x.latestDepthM>0);
});
test('missing readings, distant stations, stale records or bad payloads cannot imply zero snow',()=>{
 assert.equal(R.analyze(snow(Array(14).fill(null)),now).status,'unavailable');
 assert.equal(R.analyze(snow(Array(14).fill(0),{km:80}),now).status,'unavailable');
 assert.equal(R.analyze(snow(Array(8).fill(0)),now).status,'unavailable');
 assert.equal(R.analyze(snow([...Array(11).fill(0),null,null,null]),now).status,'unavailable');
 assert.equal(R.analyze({},now).status,'unavailable');
});
test('ACIS station values parse trace as bare and M as missing',()=>{
 const gov=require('../lib/gov-weather.cjs');
 assert.equal(gov.acisNumber('T'),0);assert.equal(gov.acisNumber(['3']),3);
 assert.equal(gov.acisNumber('M'),null);assert.equal(gov.acisNumber('-999'),null);
});
test('weekly shed adapter never promotes persistent model-bare to safe go or predicted antlers',()=>{
 const data={season:'SEARCH_SEASON',forecastUpdatedAt:'2027-03-15T18:00:00Z',
  daily:[{date:'2027-03-15',thawHours:6},{date:'2027-03-16',thawHours:7},{date:'2027-03-17',thawHours:8}],
  snowDepth:{status:'modeled-bare'},snowTrend:R.analyze(snow(Array(14).fill(0)),now)};
 const reading=E.shed(data,nowMs);
 assert.equal(reading.state,'check');assert.doesNotMatch(reading.reason,/confirmed shed|guaranteed/i);
});
test('weekly waterfowl watch separates forecast cold from actual birds and verifies feed dates',()=>{
 const weather={status:'forecast',longestFreezingRunHours:27,forecastColdDegreeHours:240};
 const base={generatedAt:'2027-03-15T18:00:00Z',region:{name:'Saginaw Bay'},
  weather,habitatShift:{status:'lake_refuge_possible',marshPressure:'high',lakeChartStatus:'dated_official_chart'}};
 const promising=E.waterfowl(base,nowMs);
 assert.equal(promising.state,'check');
 assert.match(promising.reason,/forecast/i);
 assert.match(promising.trigger,/dated local counts/i);
 assert.equal(E.waterfowl({...base,generatedAt:'2027-03-11T00:00:00Z'},nowMs).state,'unavailable');
 assert.equal(E.waterfowl({...base,weather:{status:'unavailable'}},nowMs).state,'unavailable');
 const limited=E.waterfowl({...base,habitatShift:{status:'limited_freezing',marshPressure:'limited'}},nowMs);
 assert.equal(limited.state,'context');
 assert.match(limited.reason,/does not indicate birds are absent/i);
});
test('public experience presents the historical chart and fifth independent specialist card',()=>{
 const shed=fs.readFileSync(path.join(__dirname,'../public/michigan-shed-antlers/index.html'),'utf8');
 const app=fs.readFileSync(path.join(__dirname,'../public/michigan-shed-antlers/app.js'),'utf8');
 const api=fs.readFileSync(path.join(__dirname,'../api/shed-antlers.js'),'utf8');
 const hub=fs.readFileSync(path.join(__dirname,'../public/tools/index.html'),'utf8');
 const weekly=fs.readFileSync(path.join(__dirname,'../public/assets/this-week.js'),'utf8');
 assert.match(shed,/id="retreat-chart"/);assert.match(shed,/id="retreat-summary"/);
 assert.match(app,/function renderRetreat/);assert.match(api,/snowTrend,/);
 assert.match(hub,/id="week-waterfowl"/);assert.match(hub,/Five different outdoor questions/);
 assert.match(weekly,/Promise\.allSettled\(requests\)/);
 assert.match(weekly,/mode=region&region=/);assert.match(weekly,/E\.waterfowl\(/);
 assert.match(weekly,/saginaw-bay/);
});
