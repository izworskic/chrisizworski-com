const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const conditions=require('../api/manistee-river-conditions.js')._test;
const weather=require('../api/manistee-river-weather.js')._test;

const depth=fs.readFileSync('public/assets/manistee-river-live-depth.js','utf8');
const data=fs.readFileSync('public/assets/manistee-river-data.js','utf8');
const api=fs.readFileSync('api/manistee-river-conditions.js','utf8');
const wxApi=fs.readFileSync('api/manistee-river-weather.js','utf8');

test('seasonal USGS comparison is descriptive and preserves missing statistics',()=>{
  assert.deepEqual(conditions.flowContext(100,{p50:100}),{key:'near-median',label:'Near the seasonal median',percent_of_median:100});
  assert.equal(conditions.flowContext(150,{p50:100}).key,'well-above-median');
  assert.equal(conditions.flowContext(null,{p50:100}).key,'unknown');
  assert.equal(conditions.flowContext(100,{p50:null}).percent_of_median,null);
});

test('USGS daily-stat RDB parser resolves columns by name instead of brittle offsets',()=>{
  const fixture=[
    '# test',
    'agency_cd\tsite_no\tparameter_cd\tstat_cd\tbegin_yr\tend_yr\tmonth_nu\tday_nu\tp10_va\tp25_va\tp50_va\tp75_va\tp90_va',
    '5s\t15s\t5s\t5s\t4s\t4s\t2s\t2s\t10n\t10n\t10n\t10n\t10n',
    'USGS\t04123500\t00060\t00003\t1990\t2025\t8\t20\t110\t130\t150\t170\t200'
  ].join('\n');
  const out=conditions.parseStatsRdb(fixture,'04123500',new Date('2026-08-20T12:00:00Z'));
  assert.equal(out.p10,110);assert.equal(out.p50,150);assert.equal(out.p90,200);
});

test('Manistee condition endpoint requests Au Sable-depth sensor fields without requiring them',()=>{
  assert.match(api,/00010,00060,00065,63680,00300/);
  assert.match(api,/turbidity_fnu:null/);
  assert.match(api,/dissolved_oxygen_mgl:null/);
  const adapter=fs.readFileSync('lib/manistee-usgs.js','utf8');
  assert.match(adapter,/latest-continuous\/items/);
  assert.match(adapter,/observationNormals/);
  assert.match(adapter,/parent_statistic_id!=='00003'/);
  assert.match(adapter,/\[10,25,50,75,90\]/);
  assert.match(api,/statistics_source_url:modern.NORMALS/);
});

test('selected-access weather is exact-point NWS context with hourly, daily and alerts',()=>{
  assert.equal(weather.validPoint(44.26,-85.94),true);
  assert.equal(weather.validPoint(40,-85),false);
  assert.equal(weather.precipContext([{probabilityOfPrecipitation:80}]).key,'high');
  assert.match(wxApi,/forecastHourly/);
  assert.match(wxApi,/alerts\/active\?point=/);
  assert.match(wxApi,/predict fish activity/);
});

test('river key is explicitly on the left and distinguishes river roles and map points',()=>{
  assert.match(depth,/left:14px/);
  assert.match(depth,/River key/);
  assert.match(depth,/Manistee mainstem/);
  assert.match(depth,/Pine \/ tributaries/);
  assert.match(depth,/Little Manistee companion/);
  assert.match(depth,/River access/);
  assert.match(depth,/USGS gauge/);
});

test('every selected place receives a deeper exact-access intelligence card',()=>{
  for(const token of ['Access type','Best for','Location trust','Reach context','River right now','Weather near this access','Before you go'])assert.match(depth,new RegExp(token));
  assert.match(depth,/nearestGauge\(p,conditions\.gauges\)/);
  assert.match(depth,/manistee-river-weather\?lat=\$\{p\.lat\}&lon=\$\{p\.lon\}/);
  assert.match(depth,/straight-line from the access/);
  assert.match(depth,/A gauge describes its own location, not the entire reach/);
});

test('deep context keeps source and safety boundaries visible',()=>{
  assert.match(depth,/Only shown when this USGS station reports it/);
  assert.match(depth,/does not measure river conditions or determine whether wading, paddling, boating or fishing is safe/);
  assert.doesNotMatch(depth,/Prime|Fishing Well|Blown Out|Drop everything|Stay home/);
  assert.doesNotMatch(depth,/localStorage|sessionStorage/);
});

test('optional depth layer does not become a dependency of the core map',()=>{
  assert.match(data,/Optional decision layers are additive/);
  assert.match(data,/manistee-river-live-depth\.js/);
  assert.match(data,/manistee-river-personas\.js/);
});

const modern=require('../lib/manistee-usgs.js');
const now=Date.parse('2026-11-29T23:00:00Z'),H=3600000,id=conditions.SITES[0];
const at=offset=>new Date(now+offset).toISOString();
const obs=(parameter_code,value,offset,unit_of_measure,qualifier=null,station=id)=>({type:'Feature',properties:{monitoring_location_id:'USGS-'+station,parameter_code,value,time:at(offset),unit_of_measure,qualifier}});
const collection=features=>({type:'FeatureCollection',features,numberReturned:features.length,links:[]});
const response=(payload,status=200)=>({ok:status===200,status,json:async()=>payload});
test('modern Manistee preserves independent observation clocks, zero and exact three-hour boundary',()=>{
 const p=collection([obs('00060',0,-3*H,'ft^3/s'),obs('00010',10,-H,'degC'),obs('00065',2,-4*H,'ft'),obs('00300',9,-H,'mg/l')]);
 const g=conditions.modernGauges(modern.parseLiveObservations(p,conditions.SITES,now))[0];
 assert.equal(g.discharge_cfs,0);assert.equal(g.water_temp_f,50);assert.equal(g.gage_height_ft,null);
 assert.equal(g.observation_times.discharge_cfs,at(-3*H));assert.equal(g.observation_times.water_temp_f,at(-H));
 assert.equal(g.dissolved_oxygen_mgl,9);assert.equal(g.measured_at,at(-3*H));
 assert.equal(conditions.modernGauges(modern.parseLiveObservations(p,conditions.SITES,now+1))[0].discharge_cfs,null);
});
test('modern parser rejects truncated/wrong-station collections and withholds conflicting, seasonal or invalid-unit samples',()=>{
 assert.throws(()=>modern.parseLiveObservations({...collection([]),links:[{rel:'next'}]},conditions.SITES,now),/Incomplete/);
 assert.throws(()=>modern.parseLiveObservations(collection([obs('00060',4,-H,'ft^3/s',null,'00000000')]),conditions.SITES,now),/identity/);
 for(const p of [collection([obs('00060',4,-H,'m3/s')]),collection([obs('00060',4,-H,'ft^3/s','seasonal')]),collection([obs('00060',4,-H,'ft^3/s'),obs('00060',5,-H,'ft^3/s')]),collection([obs('00060',4,1,'ft^3/s')])]){
  assert.equal(conditions.modernGauges(modern.parseLiveObservations(p,conditions.SITES,now))[0].discharge_cfs,null);
 }
});
test('transport-only fallback has a two-request budget and explicit provenance; no fallback on stale or malformed data',async()=>{
 const legacy={value:{timeSeries:[{sourceInfo:{siteCode:[{value:id}]},variable:{variableCode:[{value:'00060'}],unit:{unitCode:'ft3/s'}},values:[{value:[{value:'17',dateTime:at(-H),qualifiers:['P']}]}]}]}};
 let urls=[];
 const out=await conditions.loadObservations(async url=>{urls.push(String(url));return urls.length===1?response({},503):response(legacy);},()=>now);
 assert.equal(urls.length,2);assert.match(urls[0],/latest-continuous/);assert.match(urls[1],/waterservices/);
 assert.equal(out.source,'legacy-waterservices-fallback');assert.equal(out.gauges[0].discharge_cfs,17);
 for(const p of [collection([]),collection([obs('00060',9,-4*H,'ft^3/s')])]){
  let count=0;const empty=await conditions.loadObservations(async()=>{count++;return response(p);},()=>now);
  assert.equal(count,1);assert.equal(empty.source,'modern-latest-continuous');assert.equal(empty.gauges[0].discharge_cfs,null);
 }
 let count=0;await assert.rejects(conditions.loadObservations(async()=>{count++;return response({});},()=>now),/Incomplete/);assert.equal(count,1);
 count=0;await assert.rejects(conditions.loadObservations(async()=>{count++;return response({},503);},()=>now),/503/);assert.equal(count,2);
});
test('approved day-of-year mean-discharge normals remain independent and fail closed',async()=>{
 const row={time_of_year:'11-29',time_of_year_type:'day_of_year',approval_status:'approved',sample_count:20,computation:'percentile',percentiles:[10,25,50,75,90],values:[10,20,30,40,50]};
 const payload={type:'FeatureCollection',next:null,features:[{type:'Feature',properties:{monitoring_location_id:'USGS-'+id,data:[{parameter_code:'00060',unit_of_measure:'ft^3/s',parent_statistic_id:'00003',values:[row]}]}}]};
 const out=await conditions.loadNormals(async()=>response(payload),new Date(now));
 assert.equal(out.stats[id].p50,30);
 assert.equal((await conditions.loadNormals(async()=>response({},503),new Date(now))).available,false);
 assert.equal(modern.localMonthDay(new Date('2026-11-30T02:00:00Z')),'11-29');
});
