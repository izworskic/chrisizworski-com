#!/usr/bin/env node
import fs from 'node:fs/promises';
import hydro from '../api/manistee-river-hydrography.js';

const sites=['04123500','04124000','04124200','04125550','04125460'];
const names=['Manistee River','Pine River','Bear Creek','Little Manistee River'];
const artifact={checkedAt:new Date().toISOString(),status:'fail',phase:'starting',checks:{}};

import conditions from '../api/manistee-river-conditions.js';

try{
  artifact.phase='Modern USGS Water Data gauges';
  const live=await conditions._test.loadObservations();
  if(live.source!=='modern-latest-continuous')throw new Error('Modern primary unavailable; legacy fallback is not migration acceptance');
  const returnedSites=new Set(live.gauges.filter(g=>Number.isFinite(g.discharge_cfs)).map(g=>g.id));
  const missingSites=sites.filter(id=>!returnedSites.has(id));
  artifact.checks.gauges={source:live.source,expected:sites,returned:[...returnedSites].sort(),missing:missingSites,observations:live.gauges.map(g=>({id:g.id,times:g.observation_times,states:g.observation_states}))};
  if(missingSites.length)throw new Error('Modern USGS missing eligible discharge at configured sites: '+missingSites.join(', '));

  // Exercise all four actual route-API per-waterway retrievals, rather than
  // starting with an expensive basin-wide query the route visitor does not use.
  // Accept slower live USGS responses in CI; the public function still fails
  // closed on its shorter request budget. Never substitute cached geometry.
  artifact.phase='USGS NHD hydrography';
  // Serial requests avoid four concurrent heavy ArcGIS queries during a
  // source outage. Keep the identical official layer, pagination, completeness
  // and geometry validation; the production serverless budget is unchanged.
  const hydroGroups=[];
  artifact.checks.hydrographyRequests=[];
  for(const name of names){
    const started=Date.now();
    try{
      const group=await hydro.fetchHydrography({name,timeoutMs:12000});
      hydroGroups.push(group);
      artifact.checks.hydrographyRequests.push({name,elapsedMs:Date.now()-started,features:group.features.length});
    }catch(error){
      artifact.checks.hydrographyRequests.push({name,elapsedMs:Date.now()-started,error:String(error?.message||error)});
      throw new Error(name+': '+String(error?.message||error));
    }
  }
  for(let i=0;i<hydroGroups.length;i++){
    const group=hydroGroups[i];
    if(group.sourceCompleteness!=='complete-retrieved-set'||
       group.requestedWaterways.length!==1||
       group.requestedWaterways[0]!==names[i]||
       !group.features.length||
       group.features.some(f=>f.properties?.name!==names[i]))
      throw new Error('USGS NHD source-incomplete or wrong river: '+names[i]);
  }
  const hydroPayload={features:hydroGroups.flatMap(group=>group.features),sourceCompleteness:'complete-retrieved-set'};
  const returnedNames=new Set((hydroPayload.features||[]).map(f=>f.properties?.name).filter(Boolean));
  const missingNames=names.filter(name=>!returnedNames.has(name));
  const invalidGeometry=(hydroPayload?.features||[]).filter(f=>!f.geometry||!['LineString','MultiLineString'].includes(f.geometry.type)).length;
  artifact.checks.hydrography={expected:names,returned:[...returnedNames].sort(),featureCount:hydroPayload?.features?.length||0,missing:missingNames,invalidGeometry};
  if(missingNames.length)throw new Error(`NHD missing configured waterways: ${missingNames.join(', ')}`);
  if(invalidGeometry)throw new Error(`NHD returned ${invalidGeometry} non-line feature(s)`);
  if((hydroPayload?.features?.length||0)<20)throw new Error('NHD flowline count unexpectedly small');

  artifact.phase='complete';
  artifact.status='pass';
  console.log(`Manistee live audit PASS — ${returnedSites.size} USGS sites, ${hydroPayload.features.length} NHD flowline features, ${returnedNames.size} named waterways.`);
}catch(error){
  artifact.failedPhase=artifact.phase;
  artifact.error=String(error?.message||error);
  console.error(`Manistee live audit FAIL at ${artifact.failedPhase}: ${artifact.error}`);
  process.exitCode=1;
}finally{
  await fs.mkdir('artifacts',{recursive:true});
  await fs.writeFile('artifacts/manistee-live-audit.json',JSON.stringify(artifact,null,2)+'\n');
}
