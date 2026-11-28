'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/garden-seasonal-heat.js');
test.beforeEach(t=>t.mock.timers.enable({apis:['Date'],now:new Date('2026-11-28T18:00:00Z')}));
function response(){return{statusCode:200,headers:{},body:null,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(x){this.body=x;return this;}};}
function yesterday(){
 const d=new Date(Date.now()-24*3600000);
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function provider(loc){return{schema:'seasonal-heat-v1',provider:'USA National Phenology Network',status:'AVAILABLE',
 asOfDate:yesterday(),location:{latitude:loc.lat,longitude:loc.lon},totalGdd50F:2805.3,
 comparison:{anomalyGdd50F:237.4,referencePeriod:'1991-2020'},modelNotObservation:true,
 weekChangeGdd50F:87.4};}
test('reject out-of-state ZIP and arbitrary city before network',async()=>{
 const invalid=response();await handler({method:'GET',query:{zip:'90210',site:'bay-city'}},invalid);
 assert.equal(invalid.statusCode,400);assert.equal(invalid.body.code,'INVALID_ZIP');
 const unknown=response();await handler({method:'GET',query:{site:'nowhere'}},unknown);
 assert.equal(unknown.statusCode,400);
});
test('ZIP exact match is used for official phenology grid without city-centre fallback',async()=>{
 const old=global.fetch,calls=[];
 try{
 global.fetch=async url=>{
  calls.push(String(url));
  if(String(url).includes('tigerweb.geo.census.gov'))return{ok:true,json:async()=>({features:[{attributes:{ZCTA5:'48706',INTPTLAT:'+43.6038047',INTPTLON:'-83.9554112'}}]})};
  const u=new URL(url);
  assert.equal(u.hostname,'phenology.chrisizworski.com');
  assert.equal(u.pathname,'/api/seasonal-heat');
  assert.equal(u.searchParams.get('lat'),'43.6038');
  assert.equal(u.searchParams.get('lon'),'-83.9554');
  return {ok:true,json:async()=>provider({lat:43.6038,lon:-83.9554})};
 };
 const r=response();await handler({method:'GET',query:{zip:'48706',site:'detroit'}},r);
 assert.equal(r.statusCode,200);assert.equal(r.body.site.id,'zip:48706');assert.equal(r.body.site.zip,'48706');
 assert.equal(r.body.provider,'USA National Phenology Network');assert.equal(r.body.totalGdd50F,2805.3);
 assert.equal(r.body.consumerScope,'seasonal-context-only');assert.equal(calls.length,2);
 }finally{global.fetch=old;}
});
test('NPN city reference and upstream invalid schema fail independently',async()=>{
 const old=global.fetch;
 try{
  global.fetch=async url=>{
   const u=new URL(url);
   assert.equal(u.hostname,'phenology.chrisizworski.com');
   return {ok:true,json:async()=>({...provider({lat:43.5945,lon:-83.8889}),provider:'Bogus'})};
  };
  const no=response();await handler({method:'GET',query:{site:'bay-city'}},no);
  assert.equal(no.statusCode,503);
  assert.equal(no.body.scope,'no-seasonal-claim');
 }finally{global.fetch=old;}
});
test('Census unmapped, upstream errors never pass a made-up seasonal total',async()=>{
 const old=global.fetch;
 try{
  global.fetch=async url=>({ok:true,json:async()=>({features:[]})});
  const no=response();await handler({method:'GET',query:{zip:'48707'}},no);
  assert.equal(no.statusCode,404);assert.equal(no.body.code,'ZIP_NOT_MAPPED');assert.equal(no.body.status,'UNAVAILABLE');
  global.fetch=async()=>({ok:false,status:503});
  const fail=response();await handler({method:'GET',query:{site:'bay-city'}},fail);
  assert.equal(fail.statusCode,503);assert.ok(!('totalGdd50F' in fail.body));
 }finally{global.fetch=old;}
});

test('valid northern heat survives missing reference anomaly without fake comparison',async()=>{
 const old=global.fetch;
 try{
  global.fetch=async url=>{
   const u=new URL(url);assert.equal(u.hostname,'phenology.chrisizworski.com');
   const lat=Number(u.searchParams.get('lat')),lon=Number(u.searchParams.get('lon'));
   return {ok:true,json:async()=>({...provider({lat,lon}),status:'PARTIAL',comparison:null,
      reason:'Reference anomaly not mapped at this point.'})};
  };
  const r=response();await handler({method:'GET',query:{site:'bay-city'}},r);
  assert.equal(r.statusCode,200);
  assert.equal(r.body.status,'PARTIAL');
  assert.ok(Number.isFinite(r.body.totalGdd50F));
  assert.equal(r.body.comparison,null);
  assert.equal(r.body.consumerScope,'seasonal-context-only');
 }finally{global.fetch=old;}
});
test('reject missing base-temperature warmth even if source says PARTIAL',async()=>{
 const old=global.fetch;
 try{
  global.fetch=async url=>{
   const u=new URL(url),lat=Number(u.searchParams.get('lat')),lon=Number(u.searchParams.get('lon'));
   return {ok:true,json:async()=>({...provider({lat,lon}),status:'PARTIAL',totalGdd50F:null,comparison:null})};
  };
  const r=response();await handler({method:'GET',query:{site:'bay-city'}},r);
  assert.equal(r.statusCode,503);assert.equal(r.body.scope,'no-seasonal-claim');
 }finally{global.fetch=old;}
});

test('calendar freshness rejects invalid dates, today, future, stale and previous season',()=>{
 const valid=handler._test.validSourceDate,now=new Date('2026-11-28T02:00:00Z');
 assert.equal(valid('2026-11-26',now),true);
 for(const d of ['2026-11-27','2026-11-28','2026-11-21','2026-02-30',null])assert.equal(valid(d,now),false,String(d));
 assert.equal(valid('2026-12-31',new Date('2027-01-01T18:00:00Z')),false);
 assert.equal(valid('2027-01-01',new Date('2027-01-02T05:01:00Z')),true);
});
test('reject nonfinite or foreign source coordinates, negative heat and wrong reference',async()=>{
 const old=global.fetch;
 try{
  for(const change of [{location:{}},{location:{latitude:43.5945,longitude:null}},{location:{latitude:44,longitude:-83.8889}},{totalGdd50F:-1},{comparison:{anomalyGdd50F:2,referencePeriod:'1981-2010'}},{asOfDate:'2020-05-10'}]){
   global.fetch=async()=>({ok:true,json:async()=>({...provider({lat:43.5945,lon:-83.8889}),...change})});
   const r=response();await handler({method:'GET',query:{site:'bay-city'}},r);
   assert.equal(r.statusCode,503,JSON.stringify(change));assert.ok(!('totalGdd50F' in r.body));
  }
 }finally{global.fetch=old;}
});
