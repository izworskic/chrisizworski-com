'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/freighter-ais');
const res=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}});
test('owner-approved display admits only the reviewed existing sources, supports revocation and preserves original feed',async t=>{
 const keys=['SHIP_WATCH_AIS_DISPLAY_APPROVED','SHIP_WATCH_AIS_APPROVED_SOURCES'],saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 t.after(()=>{for(const k of keys)if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];});
 delete process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED;delete process.env.SHIP_WATCH_AIS_APPROVED_SOURCES;
 let calls=0;const seen=new Date(Date.now()-60000).toISOString();
 const feature=(id,source)=>({type:'Feature',geometry:{type:'Point',coordinates:[-83.89,43.60]},properties:{mmsi:id,name:'TEST FIXTURE',seen,sog:6,cog:90,type:70,source}});
 t.mock.method(global,'fetch',async()=>{calls++;return {ok:true,json:async()=>({type:'FeatureCollection',features:[feature(123456789,'aishub'),feature(234567890,'aisstream'),feature(345678901,'unknown'),feature(456789012,'new-provider')],attribution:{aishub:'AISHub',aisstream:'AISStream',unknown:'Unknown','new-provider':'Unreviewed'}})};});
 const ask=async(query)=>{const r=res();await handler({method:'GET',query,headers:{}},r);return r;};
 let x=await ask({shipWatch:'1'});assert.equal(x.code,200);assert.equal(x.body.displayPolicy,'authorized-ship-watch-v1');assert.deepEqual(x.body.vessels.map(v=>v.source),['aishub','aisstream']);assert.deepEqual(x.body.attribution.map(a=>a.source),['aishub','aisstream']);assert.equal(x.headers['Cache-Control'],'no-store');assert.equal(calls,1);
 process.env.SHIP_WATCH_AIS_APPROVED_SOURCES='aishub,unknown,new-provider';x=await ask({shipWatch:'1'});assert.equal(x.code,200);assert.deepEqual(x.body.vessels.map(v=>v.source),['aishub']);assert.deepEqual(x.body.attribution.map(a=>a.source),['aishub']);assert.equal(calls,2);
 process.env.SHIP_WATCH_AIS_APPROVED_SOURCES='unknown,new-provider';x=await ask({shipWatch:'1'});assert.equal(x.code,403);assert.equal(x.body.code,'AIS_DISPLAY_NOT_AUTHORIZED');assert.equal(calls,2);
 delete process.env.SHIP_WATCH_AIS_APPROVED_SOURCES;
 for(const flag of ['false','invalid','']){process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED=flag;x=await ask({shipWatch:'1'});assert.equal(x.code,403);assert.equal(calls,2);}
 process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED='true';x=await ask({shipWatch:'1',region:'cuyahoga'});assert.equal(x.code,403);assert.equal(calls,2);
 x=await ask({});assert.equal(x.code,200);assert.equal(x.body.displayPolicy,undefined);assert.equal(x.body.vessels.length,4);assert.equal(calls,3);
});

test('Calcite reuses the Soo regional adapter with a bounded authorized query and no anonymous fallback',async t=>{
 const keys=['SHIP_WATCH_AIS_DISPLAY_APPROVED','SHIP_WATCH_AIS_APPROVED_SOURCES','OPEN_WATERS_API_TOKEN'],saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 t.after(()=>{for(const k of keys)if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];});
 delete process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED;delete process.env.SHIP_WATCH_AIS_APPROVED_SOURCES;delete process.env.OPEN_WATERS_API_TOKEN;
 const requests=[],seen=new Date(Date.now()-60000).toISOString();
 const feature=(id,source,lat=45.4173,lon=-83.7733)=>({type:'Feature',geometry:{type:'Point',coordinates:[lon,lat]},properties:{mmsi:id,name:'TEST FIXTURE',seen,sog:6,cog:90,type:70,source,destination:'CALCITE'}});
 t.mock.method(global,'fetch',async(url,opts)=>{requests.push({url:new URL(url),headers:opts.headers});return {ok:true,json:async()=>({type:'FeatureCollection',features:[feature(123456789,'aishub'),feature(234567890,'aisstream'),feature(345678901,'unapproved'),feature(456789012,'aishub',42,-83)],attribution:{aishub:'AISHub',aisstream:'AISStream',unapproved:'Unreviewed'}})};});
 const ask=async(query)=>{const r=res();await handler({method:'GET',query,headers:{}},r);return r;};
 let x=await ask({shipWatch:'1',region:'calcite'});assert.equal(x.code,503);assert.equal(x.body.code,'AIS_REGIONAL_ENTITLEMENT_NOT_VERIFIED');assert.equal(requests.length,0);
 x=await ask({region:'calcite'});assert.equal(x.code,403);assert.equal(requests.length,0);
 process.env.OPEN_WATERS_API_TOKEN='test-fixture-token';
 x=await ask({shipWatch:'1',region:'calcite'});assert.equal(x.code,200);assert.equal(x.body.scope,'calcite-regional-openwaters');assert.equal(x.body.displayPolicy,'authorized-ship-watch-v1');assert.equal(x.headers['Cache-Control'],'no-store');assert.deepEqual(x.body.vessels.map(v=>v.source),['aishub','aisstream']);assert.deepEqual(x.body.attribution.map(a=>a.source),['aishub','aisstream']);assert.equal(requests.length,1);
 assert.equal(requests[0].url.hostname,'ais.openwaters.io');assert.equal(requests[0].url.searchParams.get('bbox'),'44.65,-84.89,46.19,-82.65');assert.equal(requests[0].url.searchParams.get('max_age'),'30m');assert.equal(requests[0].headers.Authorization,'Bearer test-fixture-token');
 process.env.SHIP_WATCH_AIS_APPROVED_SOURCES='aisstream,unapproved';x=await ask({shipWatch:'1',region:'calcite'});assert.equal(x.code,200);assert.deepEqual(x.body.vessels.map(v=>v.source),['aisstream']);assert.equal(requests.length,2);
 process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED='false';x=await ask({shipWatch:'1',region:'calcite'});assert.equal(x.code,403);assert.equal(requests.length,2);
 process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED='true';x=await ask({shipWatch:'1',region:'cuyahoga'});assert.equal(x.code,403);assert.equal(requests.length,2);
});
