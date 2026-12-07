'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {probe,readPayload}=require('../scripts/ais-coverage-paired-probe.cjs');
const now=Date.parse('2026-12-07T12:00:00Z');
const seen='2026-12-07T11:55:00Z';
const feature=(lon=-79.21,lat=43.05,source='aishub',mmsi='900000001')=>({type:'Feature',id:mmsi,geometry:{type:'Point',coordinates:[lon,lat]},properties:{kind:'vessel',source,mmsi,seen,name:'NOT_FOR_REPORTING',sog:6}});
const collection=(features=[],attribution={aishub:'AIS Hub',aisstream:'AIS Stream'})=>({type:'FeatureCollection',features,attribution});
const response=(payload,status=200)=>({ok:status===200,status,json:async()=>payload});
test('no credential means no provider traffic',async()=>{
 const p=await probe({token:' ',fetcher:()=>assert.fail('unexpected call')});
 assert.equal(p.state,'CREDENTIAL_NOT_AVAILABLE');
});
test('two authenticated requests per area; clipping, exact scope and aggregate-only outcomes',async()=>{
 const calls=[];
 const p=await probe({token:'token-not-for-reporting',now:()=>now,fetcher:(url,options)=>{
  calls.push([url,options]);
  if(calls.length===1)return response(collection([feature(),feature(-80.8,42,'aishub','900000003')]));
  if(calls.length===2)return response(collection([feature(),feature(-79.11,43.1,'aishub','900000002')]));
  return response(collection([]));
 }});
 assert.equal(calls.length,4);
 for(const [url,o] of calls){
  assert.equal(url.origin,'https://ais.openwaters.io');
  assert.equal(url.pathname,'/v1/vessels');
  assert.deepEqual([...url.searchParams.keys()].filter(x=>!['bbox','kind','max_age'].includes(x)),[]);
  assert.equal(url.searchParams.get('max_age'),'30m');
  assert.equal(o.redirect,'error');
  assert.equal(o.headers.Authorization,'Bearer token-not-for-reporting');
 }
 assert.equal(calls[0][0].searchParams.getAll('bbox').length,3);
 const [west,east]=p.regions;
 assert.notEqual(west.wide.requestId,west.focused.requestId);
 assert.equal(west.reference,'existing-lake-wide-footprint');
 assert.equal(east.reference,'separate-seaway-region-not-lake-wide');
 assert.deepEqual(west.sources.aishub,{state:'SHARED_ATTRIBUTED_FIXES_OBSERVED',wideObserved:1,focusedObserved:2,sharedExactFixVessels:1});
 assert.deepEqual(east.sources.aishub,{state:'UPSTREAM_INCLUSION_NOT_VERIFIED',wideObserved:0,focusedObserved:0,sharedExactFixVessels:0});
 assert.equal(west.sources.aisstream.state,'UPSTREAM_INCLUSION_NOT_VERIFIED');
 assert.doesNotMatch(JSON.stringify(p),/90000000|NOT_FOR_REPORTING|token-not-for-reporting|-79\.21/);
});
test('partial and invalid raw payloads cannot certify an empty response',()=>{
 const box=[[42,-80,44,-78]];
 assert.equal(readPayload({...collection([]),truncated:true},box,now).state,'RESPONSE_PARTIAL');
 assert.equal(readPayload({...collection([]),total:1},box,now).state,'RESPONSE_PARTIAL');
 assert.equal(readPayload({...collection([]),total:-1},box,now).state,'INVALID_RESPONSE');
 assert.equal(readPayload(collection([feature()],{}),box,now).state,'ATTRIBUTION_NOT_VERIFIED');
 const anonymous=feature();delete anonymous.properties.source;
 assert.equal(readPayload(collection([anonymous]),box,now).state,'SOURCE_NOT_VERIFIED');
 assert.equal(readPayload(collection(Array.from({length:500},()=>feature())),box,now).state,'RESPONSE_PARTIAL');
});
test('rejected credential stops further regions and does not read reply body',async()=>{
 let calls=0;
 const p=await probe({token:'test',now:()=>now,fetcher:()=>{
  calls++;return {ok:false,status:401,json:()=>assert.fail('unexpected rejection body read')};
 }});
 assert.equal(calls,2);
 assert.equal(p.regions[0].wide.state,'CREDENTIAL_REJECTED');
 assert.equal(p.regions[0].sources.aisstream.state,'NOT_VERIFIED');
});
test('conflicting peers survive per-feature normalization but do not leak identity',async()=>{
 let calls=0;
 const p=await probe({token:'test',now:()=>now,fetcher:()=>response(collection(++calls===1?[feature(),feature(-79.55)]:calls===2?[feature()]:[]))});
 assert.deepEqual(p.regions[0].sources.aishub,{state:'CONTRADICTORY_PAIR',conflictCount:1});
 assert.doesNotMatch(JSON.stringify(p),/900000001|NOT_FOR_REPORTING/);
});

test('portfolio uses one wide and three fixed local queries, without exporting raw fixes',async()=>{
 const {probePortfolio}=require('../scripts/ais-coverage-paired-probe.cjs');
 const scopes=[];
 const f=feature(-83.9);
 f.geometry.coordinates[1]=43.6;
 const p=await probePortfolio({token:'test',now:()=>now,fetcher:(url,options)=>{
   assert.equal(new URL(url).hostname,'ais.openwaters.io');
   assert.equal(options.redirect,'error');
   const b=new URL(url).searchParams.getAll('bbox');
   scopes.push(b);
   return response(collection(b.length===3||b[0].startsWith('43.5,')?[f]:[]));
 }});
 assert.equal(scopes.length,4);
 assert.equal(scopes[0].length,3);
 assert.ok(scopes.slice(1).every(x=>x.length===1));
 assert.equal(p.regions[0].sources.aishub.sharedExactFixVessels,1);
 assert.equal(p.regions[1].sources.aishub.state,'UPSTREAM_INCLUSION_NOT_VERIFIED');
 assert.doesNotMatch(JSON.stringify(p),/900000001|NOT_FOR_REPORTING/);
});
test('portfolio makes no local requests when wide authentication is refused',async()=>{
 const {probePortfolio}=require('../scripts/ais-coverage-paired-probe.cjs');
 let count=0;
 const p=await probePortfolio({token:'test',now:()=>now,fetcher:()=>{
   count++;return {ok:false,status:403,json:()=>assert.fail('unexpected rejection body read')};
 }});
 assert.equal(count,1);
 assert.equal(p.wide.state,'CREDENTIAL_REJECTED');
 assert.equal(p.regions.length,0);
});
