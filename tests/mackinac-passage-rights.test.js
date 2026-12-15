'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),handler=require('../api/freighter-ais');
test('Mackinac passage metadata defaults off and cannot broaden existing display approval',async()=>{
 const env=['SHIP_WATCH_AIS_DISPLAY_APPROVED','SHIP_WATCH_AIS_APPROVED_SOURCES','MACKINAC_SHORE_AIS_RIGHTS_APPROVED','MACKINAC_SHORE_AIS_APPROVED_SOURCES'],previous=Object.fromEntries(env.map(k=>[k,process.env[k]])),fetcher=global.fetch;
 try{
  global.fetch=async()=>({ok:true,json:async()=>({type:'FeatureCollection',features:[]})});
  for(const k of env)delete process.env[k];
  const run=async query=>{let code,body;const res={setHeader(){},status(n){code=n;return res;},json(x){body=x;return res;}};await handler({method:'GET',query,headers:{}},res);return {code,body};};
  const req={shipWatch:'1',passage:'mackinac'};let result=await run(req);assert.equal(result.code,200);assert.deepEqual(result.body.mackinacPassageSources,[]);
  process.env.MACKINAC_SHORE_AIS_RIGHTS_APPROVED='true';process.env.MACKINAC_SHORE_AIS_APPROVED_SOURCES=' AISHUB, aisstream, other ';process.env.SHIP_WATCH_AIS_APPROVED_SOURCES='aishub';
  result=await run(req);assert.deepEqual(result.body.mackinacPassageSources,['aishub']);assert.equal((await run({shipWatch:'1'})).body.mackinacPassageSources,undefined);assert.equal((await run({passage:'mackinac'})).body.mackinacPassageSources,undefined);
  process.env.SHIP_WATCH_AIS_DISPLAY_APPROVED='false';assert.equal((await run(req)).code,403);
 }finally{global.fetch=fetcher;for(const k of env)if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}
});
