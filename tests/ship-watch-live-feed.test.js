'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/freighter-ais');
const res=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}});
test('new ship watch display fails closed without explicit commercial and per-source approval; original feed behavior unchanged',async t=>{
 const keys=['SHIP_WATCH_AIS_DISPLAY_APPROVED','SHIP_WATCH_AIS_APPROVED_SOURCES'],saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 t.after(()=>{for(const k of keys)if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];});
 delete process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED;delete process.env.SHIP_WATCH_AIS_APPROVED_SOURCES;
 let calls=0;const seen=new Date(Date.now()-60000).toISOString();
 const feature=(id,source)=>({type:'Feature',geometry:{type:'Point',coordinates:[-83.89,43.60]},properties:{mmsi:id,name:'TEST FIXTURE',seen,sog:6,cog:90,type:70,source}});
 t.mock.method(global,'fetch',async()=>{calls++;return {ok:true,json:async()=>({type:'FeatureCollection',features:[feature(123456789,'aishub'),feature(234567890,'aisstream'),feature(345678901,'unknown')],attribution:{aishub:'AISHub',aisstream:'AISStream',unknown:'Unknown'}})};});
 const ask=async(query)=>{const r=res();await handler({method:'GET',query,headers:{}},r);return r;};
 let x=await ask({shipWatch:'1'});assert.equal(x.code,403);assert.equal(x.body.code,'AIS_DISPLAY_NOT_AUTHORIZED');assert.equal(calls,0);
 process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED='true';x=await ask({shipWatch:'1'});assert.equal(x.code,403);assert.equal(calls,0);
 process.env.SHIP_WATCH_AIS_APPROVED_SOURCES='aishub,unknown';x=await ask({shipWatch:'1'});
 assert.equal(x.code,200);assert.equal(x.body.displayPolicy,'authorized-ship-watch-v1');assert.deepEqual(x.body.vessels.map(v=>v.source),['aishub']);assert.deepEqual(x.body.attribution.map(a=>a.source),['aishub']);assert.equal(x.headers['Cache-Control'],'no-store');assert.equal(calls,1);
 x=await ask({});assert.equal(x.code,200);assert.equal(x.body.displayPolicy,undefined);assert.equal(x.body.vessels.length,3);assert.equal(calls,2);
 delete process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED;x=await ask({shipWatch:'1'});assert.equal(x.code,403);assert.equal(calls,2);
});
