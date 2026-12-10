'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {attachHourEvidence}=require('../lib/shorefeel/visit-planner.js');
const now=new Date('2026-07-15T12:30:00Z'),at=h=>new Date(now.getTime()+h*3600000).toISOString();
const water={kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,distanceKm:1,analysisAt:at(-6),analysisAgeHours:6,observationAt:null,observationTimeAvailable:false,sampleLat:43,sampleLon:-86.51,waterbodyVerified:true,waterbody:'Lake Michigan'};
const beach={lat:43,lon:-86.5,lake:'Michigan'},hours=[{validAt:at(0),airF:80,feelsLikeF:82,method:'NWS heat index',windMph:8,windFrom:'W'},{validAt:at(1),airF:75,feelsLikeF:75,method:'NWS forecast air',windMph:0,windFrom:'N'}];
test('hour evidence preserves forecast wind but never invents a shoreline normal',()=>{
 const got=attachHourEvidence(hours,beach,water,now);assert.equal(got[0].feelsLikeF,82);assert.equal(got[0].windFrom,'W');assert.equal(got[0].windExposure,'unknown');assert.equal(got[0].exposureBasis,null);assert.equal(got[1].windExposure,'unknown');assert.equal(got[1].windMph,0);
 for(const w of [null,{...water,analysisAt:at(-37)},{...water,distanceKm:0},{...water,analysisAt:at(1)}])assert.equal(attachHourEvidence(hours,beach,w,now)[0].windExposure,'unknown');
});
test('planner compares reported values only and rejects expired, duplicate and stale hours',async()=>{
 const {plannerModel,legacyRow}=await import('../public/assets/shorefeel-day-planner.mjs');
 const row={status:'forecast-based',provider:'NWS',lake:'Michigan',issuedAt:at(-1),water,hours:[...attachHourEvidence(hours,beach,water,now),hours[0],{...hours[0],validAt:at(-2)},{...hours[0],validAt:at(13)}]};
 const m=plannerModel(row,now.getTime());assert.equal(m.hours.length,2);assert.equal(m.warmer.airF,80);assert.equal(m.lighter.windMph,0);assert.equal(m.hours[0].feelsLikeF,82);assert.equal(m.hours[0].windFrom,'W');assert.equal(m.hours[0].windExposure,undefined);assert.equal(m.water.waterbody,'Lake Michigan');assert.equal(m.water.observationTimeAvailable,false);assert.equal(m.water.observedAt,undefined);
 assert.equal(plannerModel({...row,issuedAt:at(-19)},now.getTime()).hours.length,0);
 assert.equal(plannerModel({...row,water:null},now.getTime()).water,null);
 assert.equal(plannerModel({...row,water:{...water,waterbodyVerified:false}},now.getTime()).water,null);
 assert.equal(plannerModel({...row,water:{...water,waterbody:'Lake Huron'}},now.getTime()).water,null);
 const ca=legacyRow('ca',{status:'forecast-based',validAt:at(1),forecastIssueAt:at(-1),temperatureC:20,apparentC:21,windKmh:16.09344,windDirection:'W',method:'ECCC apparent temperature',hours});
 assert.equal(ca.provider,'ECCC');assert.equal(ca.airF,68);assert.equal(ca.feelsLikeF,69.8);assert.equal(ca.windMph,10);assert.equal(ca.windFrom,'W');
});
test('all detail and explorer renderers use the same primary mount API',()=>{
 for(const name of ['shorefeel-beach-detail.js','beach-report.js','shorefeel-cross-border-map.js','shorefeel-ca.js','shorefeel-us.js']){
  const source=fs.readFileSync(path.join(__dirname,'../public/assets',name),'utf8');assert.match(source,/shorefeel-day-planner\.mjs/);
 }
 const module=fs.readFileSync(path.join(__dirname,'../public/assets/shorefeel-day-planner.mjs'),'utf8');
 assert.match(module,/export function mountInto/);assert.doesNotMatch(module,/export function mountAfter/);
 for(const fact of [/surrounding area, not measurements at the beach/,/not adjusted for sand, shade, shelter, the direction the beach faces or breezes off the lake/i,/never substitute a whole-lake average/i,/daily NOAA satellite report verified for the same lake/,/within 4 km/,/no more than 36 hours old/,/analysis date/,/report date, not the time the satellite saw this exact spot/,/10 days before or after/,/within two days/,/fill gaps using nearby locations or other dates/,/lake water away from shore, not shallow water at the beach/,/cannot tell when a lake breeze will arrive/,/do not adjust the air temperature for this beach/,/assess swimming safety/])assert.match(module,fact);
 assert.match(module,/now=Date\.now\(\)/);
 const map=fs.readFileSync(path.join(__dirname,'../public/assets/shorefeel-cross-border-map.js'),'utf8');
 assert.match(map,/fixtureDate/);
 assert.doesNotMatch(module,/onshore wind|offshore wind|alongshore wind|wind.{0,40}(?:onshore|offshore|alongshore)/i);
 const css=fs.readFileSync(path.join(__dirname,'../public/assets/shorefeel-day-planner.css'),'utf8');
 assert.match(css,/\.sf-day\[data-compact="true"\] \.sf-day-controls\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/\.sf-day\[data-compact="true"\] \.sf-day-actions\{grid-template-columns:minmax\(0,1fr\)\}/);
});
