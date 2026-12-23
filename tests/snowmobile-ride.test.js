import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {restrictionSummary} from '../lib/snowmobile/build-region.mjs';
import {_test as weather} from '../lib/snowmobile/surface-evidence.mjs';
import {REGIONS} from '../lib/snowmobile/regions.mjs';
const require=createRequire(import.meta.url);
const {stationAt,report}=require('../public/assets/snowmobile-ride.js');
const {compare}=require('../scripts/decision-value.cjs');
const now=Date.parse('2026-12-17T13:00Z');
const at=(hours=0)=>new Date(now+hours*36e5).toISOString();
const hub={key:'keweenaw-copper-country',lat:47.12,lon:-88.57};
const row=(depth=7,snow=2,prior=7)=>({...hub,name:'Test hill',days:[[prior,0],[depth,snow]]});
const obs=(...rows)=>({checked:at(),dates:['2026-12-16','2026-12-17'],rows});
function fixture(closure='checked',warm=0){
  const outlook={version:1,scope:'HUB_POINT_ONLY',status:'AVAILABLE',issuedAt:at(-1),startAt:at(),endAt:at(72),
    days:[0,24,48].map(h=>({startAt:at(h),endAt:at(h+24),snowInches:1,temperature:{aboveFreezingHours:warm}}))};
  const restrictions={complete:true,checkedSegments:3,matchedSegments:closure==='matched'?1:0,trails:closure==='matched'?['UP 8']:[]};
  return {generatedAt:at(),season:{active:true},statewide:{closuresVerified:closure!=='unknown'},
    regions:[{key:hub.key,restrictions,route:{legalVerification:'CURRENT_LAYER_CHECKED',confidence:96,score:95},weather:{outlook}}]};
}
const read=(b,d=obs(row()),c=null)=>report(hub,b,d,c,now);

test('pair snow, depth and change at one station. Prefer today and break ties by distance',()=>{
  const old={...row(null,4,13),name:'Yesterday'};
  const two={...row(8,null,9),lat:47.17,name:'Two'};
  const distant={...row(20,6),lat:47.65};
  const result=stationAt(hub,obs(old,distant,two,{...row(20),lat:47.3}),now);
  assert.deepEqual([result.name,result.depth,result.snow,result.change],['Two',8,null,-1]);
  assert.equal(stationAt(hub,obs(distant),now),null);
  assert.equal(stationAt(hub,obs(old),now).change,null);
  assert.equal(stationAt(hub,obs(row(0,'T','T')),now).snow,'T');
  assert.equal(stationAt(hub,obs(row('T',0)),now).change,null);
});
test('reject missing values, impossible/future dates, bad sequence and old cached responses',()=>{
  const sample=obs(row());
  for(const delta of [{checked:at(-2.01)},{checked:at(1)},{dates:'xx'},{dates:['2026-12-17','2026-12-18']},
    {dates:['2026-12-10','2026-12-17']},{dates:['2026-12-17','2026-12-16']},{rows:[null,{...row(),days:{}},row(null,2,null)]}]){
    assert.equal(stationAt(hub,{...sample,...delta},now),null);
  }
  const march=Date.parse('2026-03-02T12:00Z');
  assert.equal(stationAt(hub,{...sample,checked:new Date(march).toISOString(),dates:['2026-02-29','2026-03-02']},march),null);
  const midnight=Date.parse('2026-12-18T05:03Z');
  assert.equal(stationAt(hub,{...sample,checked:'2026-12-18T04:55Z'},midnight).date,'2026-12-17');
});
test('closure matches retain every affected segment and deduplicate numeric trail names',()=>{
  const segments=['UP 121','UP 8','UP 8',null].map(trailNetwork=>({band:'CLOSED',trailNetwork}));
  segments.push({band:'UNKNOWN',trailNetwork:'UP 14'});
  assert.deepEqual(restrictionSummary({segments,segmentCount:5}),{matchedSegments:4,checkedSegments:5,complete:true,trails:['UP 8','UP 121']});
  assert.equal(restrictionSummary({segments,segmentCount:6}).complete,false);
  assert.equal(restrictionSummary({segments:[null],segmentCount:1}).complete,false);
  assert.equal(restrictionSummary({segments,error:'no feed'}),null);
});
test('a matched segment overrides a good score. Suppress stale, missing, partial and out-of-season claims',()=>{
  const b=fixture('matched');
  const good=read(b);
  assert.equal(good.state,'notice');assert.deepEqual(good.trails,['UP 8']);
  assert.equal(read({...b,season:{active:false}}).state,'season');
  for(const bad of [null,{...b,generatedAt:at(-1)},{...b,operational:{dataState:'stale-last-known'}},fixture('unknown')]){
    assert.equal(read(bad).state,'unknown');assert.deepEqual(read(bad).trails,[]);
  }
  const incomplete=fixture();
  incomplete.regions[0].restrictions.complete=false;
  assert.equal(read(incomplete).state,'unknown');
  delete incomplete.regions[0].restrictions;
  assert.equal(read(incomplete).state,'unknown');
});
test('old forecasts, missing club dates and unrelated places cannot supply a ride signal',()=>{
  const b=fixture('checked',3);
  b.regions[0].weather.outlook.issuedAt=at(-7);
  const club={region:hub.key,checkedAt:at(),reports:[{name:'Local',state:'RECENT',reportedAt:'2026-12-17'}]};
  const info=read(b,obs(row(8,1)),club);
  assert.equal(info.outlook,null);assert.ok(!info.groom);assert.equal(info.posting.name,'Local');
  assert.equal(read(b,obs(row()),{...club,region:'eastern-up'}).club,null);
  assert.equal(read(b,obs(row()),{...club,reports:[null]}).club,null);
});
test('snow showers with liquid-equivalent precipitation do not establish rain or thaw',()=>{
  assert.equal(weather.obsRainSignal({textDescription:'Snow showers',precipitationLastHour:{value:0.002}}),false);
  for(const textDescription of ['Freezing rain','Light drizzle','Ice pellets','SHRA'])assert.ok(weather.obsRainSignal({textDescription}));
  assert.equal(weather.cToF(null),null);assert.equal(weather.cToF(0),32);
  const reports=[-1,1,-180].map(h=>({reportedAt:at(h),county:'Houghton',inches:h===-1?1:12}));
  assert.equal(weather.summarizeSnowForRegion({counties:['Houghton']},reports,now).latestAt,at(-1));
});
test('the local atlas covers every regional handoff even with JavaScript off',()=>{
  const file=path=>readFileSync(new URL('../public/'+path,import.meta.url),'utf8');
  const atlas=file('assets/snowmobile-overview.svg'),hubPage=file('snowmobile/index.html');
  assert.ok(!/unpkg\.com/.test(hubPage));assert.ok(hubPage.includes('/assets/snowmobile-overview.svg'));
  assert.equal(REGIONS.length,7);
  for(const {key} of REGIONS){
    assert.ok(atlas.includes('<path id="'+key+'" d="M'));
    assert.ok(hubPage.includes('href="/snowmobile/regions/'+key+'.html"'));
    const region=file('snowmobile/regions/'+key+'.html');
    for(const text of ['/vendor/leaflet/leaflet.js','id="map"','id="parkingPlanner"','id="segment-notices"','id="restriction-detail"'])assert.ok(region.includes(text));
  }
});

test('paired synthetic tow checks identify the first specific constraint and next action',()=>{
  // Credit the best alternative per case, including someone who can interpret
  // both ACIS observations alone. No inference about general rider behavior.
  const scenarios=[
    // trail check, depth, yesterday, snowfall, hours above freezing, required check
    ['matched',7,7,2,0,'segment'],
    ['unknown',7,7,2,0,'dnr'],
    ['checked',7,7,2,0,'base'],
    ['checked',7,7,0,0,'groomer'],
    ['checked',7,7,0,4,'thaw-with-cover'],
    ['checked',8,7,2,0,'gain'],
    ['checked',8,7,2,4,'thaw-with-cover'],
    ['checked',0,7,2,4,'little-left'],
    ['checked',null,null,2,4,'no-station']
  ];
  const cases=scenarios.map(([closure,depth,prior,snow,warm,expected],i)=>{
    const info=read(fixture(closure,warm),obs(row(depth,snow,prior)));
    const candidate=info.state==='notice'&&info.trails.length?'segment':info.title==='Closure check incomplete'?'dnr':
      /little left/.test(info.change)?'little-left':/without adding/.test(info.change)?'base':
      /time above freezing/.test(info.change)?'thaw-with-cover':/gained/.test(info.change)?'gain':
      /No recent depth/.test(info.change)?'no-station':/last grooming pass/.test(info.change)?'groomer':'unresolved';
    const dnr=closure==='matched'?'segment':closure==='unknown'?'dnr':'no-match';
    const station=depth===null?'no-station':depth===0?'little-left':depth>prior?'gain':snow>0?'base':'steady';
    return {id:'tow-'+(i+1),kind:closure==='unknown'||depth===null?'uncertain':'choice',
      signals:{closure,depth:depth??'missing',prior:prior??'missing',snow,warm},
      baseline:{dnr,station,forecast:warm?'warming':'cold',oldPage:closure==='checked'?'groomer':dnr},expected,candidate};
  });
  const result=compare(cases);
  assert.deepEqual(result.errors,[]);assert.deepEqual(result.losses,[]);
  assert.equal(result.result,'GAIN_ON_CASES');
  assert.deepEqual(result.wins,['tow-5','tow-7']);
});
