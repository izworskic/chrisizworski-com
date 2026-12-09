#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const arg=name=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:null;};
const root=path.resolve(arg('--source-root')||process.cwd());
const exists=rel=>fs.existsSync(path.join(root,rel));
const read=rel=>exists(rel)?fs.readFileSync(path.join(root,rel),'utf8'):'';
const results=[];
const add=(id,passed,observed)=>results.push({id,passed:Boolean(passed),observed:String(observed)});
const now=new Date('2026-07-15T12:30:00Z'),H=3600000;
const at=h=>new Date(now.getTime()+h*H).toISOString();
const hours=Array.from({length:12},(_,i)=>({validAt:at(i),airF:60+i,feelsLikeF:62+i,method:'NWS apparent temperature',windMph:Math.max(0,10-i),windFrom:'W'}));
const water={kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,analysisAt:at(-1),analysisAgeHours:1,observationAt:null,observationTimeAvailable:false,distanceKm:1,
 sampleLat:43.0,sampleLon:-86.0,waterbodyVerified:true,waterbody:'Lake Michigan'};
const modulePath=path.join(root,'public/assets/shorefeel-day-planner.mjs');
let planner=null;
if(fs.existsSync(modulePath))planner=await import(pathToFileURL(modulePath).href);
const row={status:'forecast-based',provider:'NWS',lake:'Michigan',issuedAt:at(-1),water,hours};
if(planner){
 const m=planner.plannerModel(row,now.getTime());
 add('hourly-selection',m.hours.length===12&&m.warmer?.airF===71&&m.lighter?.windMph===0&&m.water?.waterbody==='Lake Michigan',
  'hours='+m.hours.length+'; warmestAir='+m.warmer?.airF+'F; lightestWind='+m.lighter?.windMph+'mph; verifiedWater='+m.water?.waterbody);
 const stale=planner.plannerModel({...row,issuedAt:at(-20),water:{...water,analysisAt:at(-37),analysisAgeHours:37}},now.getTime());
 add('stale-forecast-abstention',stale.hours.length===0&&stale.water===null,
  'stale-issuedAt yields '+stale.hours.length+' selectable hours and water='+Boolean(stale.water));
 const us=planner.legacyRow('us',{status:'forecast-based',beach:'us-test',lake:'Superior',asOf:at(0),issuedAt:at(-1),hours});
 const ca=planner.legacyRow('ca',{status:'forecast-based',beach:'ca-test',lake:'Superior',validAt:at(0),forecastIssueAt:at(-1),isUpcoming:true,hours});
 const detail=read('public/assets/shorefeel-beach-detail.js'),report=read('public/assets/beach-report.js'),atlas=read('public/assets/shorefeel-cross-border-map.js');
 add('cross-region-consistency',us.provider==='NWS'&&ca.provider==='ECCC'&&ca.status==='upcoming'&&
  detail.includes('mountInto')&&report.includes('mountRegistered')&&atlas.includes('mountInto'),
  'US='+us.provider+'; Canada='+ca.provider+'/'+ca.status+'; detail/report/atlas share the planner mount');
 const atlasBrowser=read('scripts/verify-shorefeel-every-beach-browser.cjs');
 add('atlas-selection',atlas.includes('plannerRevision')&&atlas.includes('mountInto')&&/A-B-A|A→B→A/i.test(atlasBrowser),
  'Atlas uses a revision-guarded shared planner; 96-page browser acceptance includes A-B-A selection.');
}else{
 add('hourly-selection',false,'Shared hourly planner module is absent from this source snapshot.');
 add('stale-forecast-abstention',false,'Shared hourly planner module is absent from this source snapshot.');
 add('cross-region-consistency',false,'Shared hourly planner module is absent from this source snapshot.');
 add('atlas-selection',false,'Shared hourly planner module is absent from this source snapshot.');
}
try{
 const req=createRequire(path.join(root,'package.json'));
 const identity=req(path.join(root,'lib/shorefeel/nearshore-noaa.js'));
 if(typeof identity.verifyWaterPixel!=='function')add('water-pixel-identity',false,'No lake-identity verifier in the source snapshot.');
 else{
  identity.clearIdentityCache();
  const sample={kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,distanceKm:1,analysisAt:at(-1),analysisAgeHours:1,observationAt:null,observationTimeAvailable:false,sampleLat:44,sampleLon:-85};
  const mock=name=>async()=>({ok:true,json:async()=>({features:[{attributes:{GNIS_Name:name}}]})});
  const good=await identity.verifyWaterPixel(sample,'Michigan',now,mock('Lake Michigan'));
  const wrong=await identity.verifyWaterPixel({...sample,sampleLat:44.01},'Michigan',now,mock('Lake Huron'));
  add('water-pixel-identity',good?.waterbodyVerified===true&&good.waterbody==='Lake Michigan'&&wrong===null,
   'Matching Lake Michigan polygon accepted; mismatched Lake Huron polygon rejected.');
 }
}catch(error){add('water-pixel-identity',false,'Verifier could not execute from captured source: '+error.message);}
const safety=read('public/great-lakes-beaches/index.html');
add('safety-separation',/Planning tool, not a water-safety certification/i.test(safety)&&
 /low NWS risk is not a green posted flag/i.test(safety)&&/Can I use this to decide whether to swim\?/.test(safety)&&
 /weather\.gov\/greatlakes\/beachhazards/.test(safety)&&/mienviro\.michigan\.gov/.test(safety),
 'The beach index retains separate official beach-health and NWS safety sources; weather is not a swim-safety verdict.');
const noJsPages=['public/great-lakes-beaches/bay-city-state-park/index.html',
 'public/great-lakes-beaches/around-the-lakes/park-point-beach-house/index.html',
 'public/great-lakes-beaches/canada/agawa-bay/index.html'];
const noJs=noJsPages.every(p=>{const h=read(p);return /<noscript/i.test(h)&&/JavaScript/i.test(h)&&/https:\/\//.test(h);});
add('no-javascript-fallback',noJs,'Michigan, U.S. and Ontario detail pages retain no-JavaScript explanations and official HTTPS links.');
const canonical=html=>{const tag=html.match(/<link\\b[^>]*>/i)?.[0]||'';const rel=tag.match(/\\brel=[\"']([^\"']+)[\"']/i)?.[1];const href=tag.match(/\\bhref=[\"']([^\"']+)[\"']/i)?.[1];return rel?.toLowerCase()==='canonical'?href||null:null;};
const atlasPage='public/great-lakes-beaches/around-the-lakes/index.html';
const canonicalSame=canonical(read(atlasPage))==='https://chrisizworski.com/great-lakes-beaches/around-the-lakes/';
add('canonical-preservation',canonicalSame,'Atlas canonical matches the established public /great-lakes-beaches/around-the-lakes/ URL.');
try{
 const req=createRequire(path.join(root,'package.json'));
 const pkg=req(path.join(root,'package.json'));
 const expectedDependencies={"@mapbox/vector-tile":"^2.0.4","@vercel/oidc":"3.8.8","national-ballard-locks":"github:izworskic/national-ballard-locks#c0d0db1726dff6922efd059e3bf4da2091c01108","ontario-fishing-lake-finder":"github:izworskic/ontario-fishing-lake-finder#ac39319686010d5a7e3e0f1fd3422cb9a664aba9","pbf":"^4.0.1"};
 const expectedDevDependencies={esbuild:'^0.25.12'};
 const dependencies=JSON.stringify({dependencies:pkg.dependencies||{},devDependencies:pkg.devDependencies||{}});
 const unchanged=JSON.stringify(pkg.dependencies||{})===JSON.stringify(expectedDependencies)&&JSON.stringify(pkg.devDependencies||{})===JSON.stringify(expectedDevDependencies);
 add('dependencies-preservation',unchanged,'Runtime and development dependency manifests match the original baseline exactly; no new package is introduced.');
}catch(error){add('dependencies-preservation',false,'Could not read package dependencies: '+error.message);}
try{
 const data=JSON.parse(read('data/beaches.json'));
 const wenonah=data.beaches.find(b=>b.slug==='wenonah-park');
 const special=planner&&read('public/assets/shorefeel-day-planner.mjs').includes("id==='mi:wenonah-park'");
 add('waterfront-exception',wenonah?.swimming===false&&(!planner||special),
  'Wenonah swimming='+wenonah?.swimming+'; candidate special-cases the riverfront as a non-swimming waterfront view.');
}catch(error){add('waterfront-exception',false,'Could not verify the Wenonah non-swimming exception: '+error.message);}
const output={schemaVersion:1,cases:results};
process.stdout.write(JSON.stringify(output)+'\n');
// A failed scenario is an expected baseline/candidate observation, not an adapter crash.
// Foundry evaluates each case from the emitted JSON; the adapter exits nonzero only on execution failure.
