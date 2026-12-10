'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {attachHourEvidence}=require('../lib/shorefeel/visit-planner.js');
const {timezoneFor}=require('../lib/shorefeel/unified-conditions.js');
const now=new Date('2026-07-15T12:30:00Z'),at=h=>new Date(now.getTime()+h*3600000).toISOString();
const water={kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,distanceKm:1,analysisAt:at(-6),analysisAgeHours:6,observationAt:null,observationTimeAvailable:false,sampleLat:43,sampleLon:-86.51,waterbodyVerified:true,waterbody:'Lake Michigan'};
const beach={lat:43,lon:-86.5,lake:'Michigan'},hours=[{validAt:at(0),airF:80,feelsLikeF:82,method:'NWS heat index',windMph:8,windFrom:'W'},{validAt:at(1),airF:76,feelsLikeF:78,method:'NWS forecast air',windMph:3,windFrom:'N'},{validAt:at(2),airF:79,feelsLikeF:81,method:'NWS forecast air',windMph:4,windFrom:'W'}];
test('unified beach forecasts carry the destination civil timezone',()=>{
 assert.equal(timezoneFor({country:'US',region:'MI',county:'Ottawa'}),'America/Detroit');
 assert.equal(timezoneFor({country:'US',region:'MI',county:'Menominee'}),'America/Menominee');
 assert.equal(timezoneFor({country:'CA',region:'ON'}),'America/Toronto');
 assert.equal(timezoneFor({country:'US',region:'MN'}),'America/Chicago');
 assert.equal(timezoneFor({country:'US',region:'IN',county:'Porter'}),'America/Chicago');
 assert.equal(timezoneFor({country:'US',region:'IN',county:'LaPorte'}),'America/Chicago');
 assert.equal(timezoneFor({country:'US',region:'OH'}),'America/New_York');
});
test('hour evidence preserves forecast wind but never invents a shoreline normal',()=>{
 const got=attachHourEvidence(hours,beach,water,now);assert.equal(got[0].feelsLikeF,82);assert.equal(got[0].windFrom,'W');assert.equal(got[0].windExposure,'unknown');assert.equal(got[0].exposureBasis,null);assert.equal(got[1].windExposure,'unknown');assert.equal(got[1].windMph,3);
 for(const w of [null,{...water,analysisAt:at(-37)},{...water,distanceKm:0},{...water,analysisAt:at(1)}])assert.equal(attachHourEvidence(hours,beach,w,now)[0].windExposure,'unknown');
});
test('planner compares reported values only and rejects expired, duplicate and stale hours',async()=>{
 const {plannerModel,legacyRow}=await import('../public/assets/shorefeel-day-planner.mjs');
 const row={status:'forecast-based',provider:'NWS',lake:'Michigan',issuedAt:at(-1),water,hours:[...attachHourEvidence(hours,beach,water,now),hours[0],{...hours[0],validAt:at(-2)},{...hours[0],validAt:at(13)}]};
 const m=plannerModel(row,now.getTime());assert.equal(m.hours.length,3);assert.equal(m.warmer.airF,80);assert.equal(m.lighter.windMph,3);assert.equal(m.bestBalance.validAt,at(2));assert.notEqual(m.bestBalance.validAt,m.warmer.validAt);assert.notEqual(m.bestBalance.validAt,m.lighter.validAt);assert.equal(m.windComplete,true);assert.equal(m.hours[0].feelsLikeF,82);assert.equal(m.hours[0].windFrom,'W');assert.equal(m.hours[0].windExposure,undefined);assert.equal(m.water.waterbody,'Lake Michigan');assert.equal(m.water.observationTimeAvailable,false);assert.equal(m.water.observedAt,undefined);
 assert.equal(plannerModel({...row,issuedAt:at(-19)},now.getTime()).hours.length,0);
 assert.equal(plannerModel({...row,water:null},now.getTime()).water,null);
 assert.equal(plannerModel({...row,water:{...water,waterbodyVerified:false}},now.getTime()).water,null);
 assert.equal(plannerModel({...row,water:{...water,waterbody:'Lake Huron'}},now.getTime()).water,null);
 const ca=legacyRow('ca',{status:'forecast-based',validAt:at(1),forecastIssueAt:at(-1),temperatureC:20,apparentC:21,windKmh:16.09344,windDirection:'W',method:'ECCC apparent temperature',hours});
 assert.equal(ca.provider,'ECCC');assert.equal(ca.timezone,'America/Toronto');assert.equal(ca.airF,68);assert.equal(ca.feelsLikeF,69.8);assert.equal(ca.windMph,10);assert.equal(ca.windFrom,'W');
});
test('visit verdict abstains from wind weighting when forecast wind coverage is incomplete',async()=>{
 const {plannerModel}=await import('../public/assets/shorefeel-day-planner.mjs');
 const partial={status:'forecast-based',provider:'NWS',issuedAt:at(-1),hours:[
  {validAt:at(0),airF:80,feelsLikeF:82,method:'NWS apparent temperature',windMph:null},
  {validAt:at(1),airF:78,feelsLikeF:80,method:'NWS apparent temperature',windMph:4}
 ]};
 const m=plannerModel(partial,now.getTime());
 assert.equal(m.windComplete,false);
 assert.equal(m.bestBalance.validAt,at(0),'when wind coverage is incomplete, do not imply a combined air-wind comparison');
});
test('all detail and explorer renderers use the same primary mount API',()=>{
 for(const name of ['shorefeel-beach-detail.js','beach-report.js','shorefeel-cross-border-map.js','shorefeel-ca.js','shorefeel-us.js']){
  const source=fs.readFileSync(path.join(__dirname,'../public/assets',name),'utf8');assert.match(source,/shorefeel-day-planner\.mjs/);
 }
 const module=fs.readFileSync(path.join(__dirname,'../public/assets/shorefeel-day-planner.mjs'),'utf8');
 assert.match(module,/export function mountInto/);assert.doesNotMatch(module,/export function mountAfter/);
 for(const fact of [/nearby-area forecast, not a measurement at the beach/i,/How the forecast is measured/,/Forecast source and limits/,/How this is measured/,/daily NOAA GLSEA satellite analysis/,/within 4 km/,/no more than 36 hours old/,/report date is not the exact satellite observation time/,/composited or gap-filled/,/lake context away from shore/,/A whole-lake average is never substituted/,/Swimming safety is not assessed/])assert.match(module,fact);
 assert.match(module,/Checking nearby lake-water context/,'loading state must stay neutral while water validation is pending');
 assert.match(module,/rowStatus==='loading'/,'pending water context must not display a settled rejection');
 assert.match(module,/panel\.append\(intro,verdict,controls,reading,[\s\S]*?water,provenance\)/,'synthesized verdict and visit-hour control precede source methodology');
 assert.match(module,/localTime/,'selected forecast answer uses the destination timezone');
 assert.match(module,/Best overall visit hour/);
 assert.match(module,/sf-day-verdict-signals/);
 assert.match(module,/July example · synthetic values, not live weather or observations at this beach/);
 assert.match(module,/now=Date\.now\(\)/);
 const map=fs.readFileSync(path.join(__dirname,'../public/assets/shorefeel-cross-border-map.js'),'utf8');
 assert.match(map,/fixtureDate/);
 assert.doesNotMatch(module,/onshore wind|offshore wind|alongshore wind|wind.{0,40}(?:onshore|offshore|alongshore)/i);
 const css=fs.readFileSync(path.join(__dirname,'../public/assets/shorefeel-day-planner.css'),'utf8');
 assert.match(css,/\.sf-day\[data-compact="true"\] \.sf-day-controls\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/\.sf-day\[data-compact="true"\] \.sf-day-actions\{grid-template-columns:minmax\(0,1fr\)\}/);
});
