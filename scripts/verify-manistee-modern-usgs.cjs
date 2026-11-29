'use strict';
const assert=require('node:assert/strict');
const {loadObservations,loadNormals,SITES}=require('../api/manistee-river-conditions.js')._test;
(async()=>{
 const [live,normals]=await Promise.all([loadObservations(),loadNormals()]);
 console.log(JSON.stringify({stage:'real-modern-usgs-pre-release',source:live.source,fallbackReason:live.fallbackReason,gauges:live.gauges.map(g=>({id:g.id,observation_times:g.observation_times,observation_states:g.observation_states,discharge_cfs:g.discharge_cfs,water_temp_f:g.water_temp_f,gage_height_ft:g.gage_height_ft})),normalsAvailable:normals.available,normalsCount:Object.values(normals.stats).filter(s=>Number.isFinite(s.p50)).length}));
 assert.equal(live.source,'modern-latest-continuous','Primary modern API must succeed independently; a fallback does not prove migration readiness.');
 assert.deepEqual(live.gauges.map(g=>g.id),SITES);
 assert.ok(live.gauges.some(g=>Number.isFinite(g.discharge_cfs)),'At least one actual eligible flow reading required');
 const now=Date.now();
 for(const g of live.gauges)for(const field of ['discharge_cfs','water_temp_f','gage_height_ft','turbidity_fnu','dissolved_oxygen_mgl']){
  if(g[field]===null)continue;
  const age=now-Date.parse(g.observation_times[field]);assert.ok(Number.isFinite(age)&&age>=0&&age<=180*60000);
 }
 console.log('PASS real modern USGS source with independently dated measurements; normals availability separately reported');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
