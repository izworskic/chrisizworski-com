const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const catalog = require('../public/assets/winter-trip-catalog.json');
const {day, dates, townList, minutes, shortlist, iceReport, changes, snapshot, forecast} = require('../public/assets/winter-trip-core.mjs');
const {tripWeather} = require('../lib/snow-timeline.cjs');
const now=Date.parse('2026-12-18T21:00:00Z');
const iso=hours=>new Date(now+hours*36e5).toISOString();
const find=id=>catalog.find(x=>x.id===id);
const bay=find('fish-saginaw-bay'),inland=find('fish-houghton-lake');
const target=find('xc-tisdale');
const town=townList(require('../public/assets/michigan-places.json').places);
const getTrip=(p,packets={},list=[target])=>shortlist(list,p,town.get('bay city'),packets,now);
const base={mode:'xc',date:'2026-12-19',limit:3};
const depth={checked:iso(-1),dates:['2026-12-17','2026-12-18'],rows:[{name:'Test station',lat:target.lat,lon:target.lon,days:[[2,5],[0,6]]}]};
const station=amount=>({...depth,rows:[{...depth.rows[0],days:[[null,0],[amount,8]]}]});
const c={slug:'saginaw-bay',scope:'local-bay',supported:true,available:true,stale:false,samplesExpected:8,samplesMatched:7,validAt:iso(-2),rangeLabel:'1–3 tenths'};
const ice={generatedAt:iso(-1),ok:true,iceSeason:true,observed:{regions:{'saginaw-bay':c}},forecast:{issuedAt:iso(-2),region:'saginaw-bay',next7Days:[{date:base.date,maxWindMph:14,minTempF:11,maxTempF:34,thawHours:3,hours:24}]}};
const report=(p=bay,data=ice)=>iceReport(p,data,base.date,now);

test('shipped catalog follows source rosters and original guide anchors',async()=>{
  const {buildCatalog}=await import('../scripts/winter-trip-catalog.mjs');
  assert.deepEqual(catalog,buildCatalog());
  assert.equal(new Set(catalog.map(p=>p.id)).size,catalog.length);
  assert.equal(catalog.filter(p=>p.mode==='xc').length,61);
  assert.equal(catalog.filter(p=>p.mode==='downhill').length,17);
  assert.equal(catalog.filter(p=>p.mode==='fish').length,8);
  for(const p of catalog){
    assert.ok(p.lat>41&&p.lat<49&&p.lon>-91&&p.lon<-82);
    assert.ok(town.has(p.near.toLowerCase()),p.near);
    assert.ok(/^\/(?!\/)|^https:\/\/xcski\.chrisizworski\.com\//.test(p.url));
    if(p.source)assert.equal(new URL(p.source).protocol,'https:');
    if(p.url.includes('#')){
      const [url,id]=p.url.split('#');
      assert.ok(fs.readFileSync('public'+url+'index.html','utf8').includes('id="'+id+'"'));
    }
  }
});
test('calendar uses Michigan midnight and preserves Saturday between Friday and Saturday',()=>{
  assert.equal(day(Date.parse('2026-12-19T04:30Z')),'2026-12-18');
  assert.ok(dates(now).includes(base.date)&&dates(now+16*36e5).includes(base.date));
  assert.ok(!dates(now+48*36e5).includes(base.date));
  assert.equal(town.get('marquette').kind,'p');
  assert.ok(minutes(town.get('traverse city'),town.get('marquette'))>220);
  assert.equal(getTrip({...base,limit:1}).length,0);
});
test('snow, trace, zero, missing, distant and stale depth are distinct',()=>{
  assert.equal(getTrip(base,{depth})[0].depth.amount,0);
  assert.equal(getTrip(base,{depth:station('T')})[0].depth.amount,'T');
  for(const d of [station(null),{...depth,checked:iso(1)},{...depth,checked:iso(-4)},{...depth,rows:[{...depth.rows[0],lat:46}]}]){
    assert.equal(getTrip(base,{depth:d})[0].depth,null);
  }
  const totals={ok:true,generatedAt:iso(-1),reports:[{...target,place:'Test',inches:15,reportedAt:iso(-2),measured:true}]};
  const row=getTrip(base,{totals})[0];
  assert.equal(row.priority,0);
  assert.equal(row.snow.amount,15);
  assert.match(row.ops.text,/unknown/);
  assert.equal(getTrip(base,{totals:{...totals,generatedAt:iso(-6)}})[0].snow,null);
});
test('fresh station changes can reorder trips and produce a saved-trip delta',()=>{
  const list=[target,find('xc-huronmeadows')];
  const first=getTrip(base,{depth:station(8)},list)[0];
  const later={...depth,rows:[...station(0).rows,{...station(7).rows[0],lat:list[1].lat,lon:list[1].lon,name:'Other'}]};
  const second=getTrip(base,{depth:later},list);
  assert.equal(first.id,target.id);
  assert.equal(second[0].id,list[1].id);
  assert.match(changes(snapshot(first),second[1]).join(' '),/8″ to 0″/);
});
test('closure reports take precedence and unknown status cannot become open',()=>{
  const p=find('downhill-mt-holly');
  const ops={ok:true,generatedAt:iso(-1),resorts:[{slug:'mt-holly',official:{status:'CLOSED_PER_OPERATOR',checkedAt:iso(-1),reportUpdatedAt:day(now)}}]};
  const run=ops=>getTrip({mode:'downhill'},{ops},[p])[0];
  assert.ok(run(ops).ops.blocked);
  assert.ok(!run({...ops,generatedAt:iso(-3)}).ops.confirmed);
  const sled=find('sled-grayling-gaylord');
  const reports={regions:[{key:'grayling-gaylord',route:{routeState:'ROUTE_BROKEN'}}]};
  assert.ok(getTrip({mode:'sled'},{ops:reports},[sled])[0].ops.blocked);
});
test('no fishing rankings, inland substitutions or inferred ice thickness',()=>{
  assert.deepEqual(getTrip({mode:'fish'},{depth},[inland,bay]),[]);
  assert.equal(report().chart,c);
  assert.equal(report().weather.thawHours,3);
  assert.equal(report(inland).weather,null);
  const fake={...ice,observed:{regions:{'houghton-lake':{...c,slug:'houghton-lake'}}}};
  assert.equal(report(inland,fake).chart,null);
  assert.equal(report(bay,{...ice,observed:{lakeWide:{current:{huron:100}}}}).chart,null);
  assert.equal(report(target),null);
});
test('source time, scope, matched samples, forecast date and stale state checked independently',()=>{
  for(const f of [{stale:true},{scope:'lake-wide'},{slug:'lake-st-clair'},{samplesMatched:0},{samplesMatched:9},{validAt:iso(-49)},{validAt:iso(1)}]){
    const r=report(bay,{...ice,observed:{regions:{'saginaw-bay':{...c,...f}}}});
    assert.equal(r.chart,null);assert.ok(r.weather);
  }
  assert.equal(report(bay,{...ice,forecast:{...ice.forecast,issuedAt:iso(-25)}}).weather,null);
  assert.equal(iceReport(bay,ice,'2026-12-20',now).weather,null);
  assert.equal(iceReport(bay,ice,base.date,Date.parse('2027-06-03')).paused,true);
  const delta=changes(snapshot({...bay,...report()}),{...bay,...report(bay,null)}).join(' ');
  assert.match(delta,/to unknown/);
});
test('NWS comparison uses one destination grid and keeps missing snow unknown across seven days',async()=>{
  const fetchFn=async url=>({ok:true,json:async()=>({properties:url.includes('/points/')?
    {forecastGridData:'https://api.weather.gov/gridpoints/DTX/12,34'}:
    {updateTime:iso(-1),temperature:{uom:'wmoUnit:degC',values:[{validTime:iso(0)+'/P7D',value:2}]}}})});
  const data=await tripWeather(target.lat,target.lon,{fetchFn,now});
  assert.equal(data.hours.length,168);
  const result=forecast(target,data,base.date,now);
  assert.equal(result.thaw,24);assert.equal(result.snow,null);
  assert.equal(forecast(bay,data,base.date,now),null);
  assert.equal(forecast(target,{...data,forecastUpdated:iso(-20)},base.date,now),null);
});

test('first load accepts reports generated in flight but rejects dates beyond receipt',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const generatedAt=new Date(now+150).toISOString();
  const packet={...ice,generatedAt};
  const snow={depth:{...depth,checked:generatedAt}};
  const grid={location:{latitude:target.lat,longitude:target.lon},forecastUpdated:generatedAt,
    hours:[{t:base.date+'T15:00:00Z',tempF:20}]};
  const read=()=>[
    iceReport(bay,packet,base.date).chart?.slug,
    shortlist([target],base,null,snow)[0].depth?.amount,
    forecast(target,grid,base.date)?.low
  ];
  assert.deepEqual(read(),[undefined,undefined,undefined]);
  await Promise.resolve().then(()=>t.mock.timers.tick(300));
  assert.deepEqual(read(),['saginaw-bay',0,20]);
  t.mock.timers.tick(19*36e5);
  assert.deepEqual(read(),[undefined,undefined,undefined]);
});
