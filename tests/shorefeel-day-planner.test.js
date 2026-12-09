'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {attachHourEvidence}=require('../lib/shorefeel/visit-planner.js');
const now=new Date('2026-07-15T12:30:00Z'),at=h=>new Date(now.getTime()+h*3600000).toISOString();
const water={kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,distanceKm:1,observedAt:at(-6),sampleLat:43,sampleLon:-86.51};
const beach={lat:43,lon:-86.5},hours=[{validAt:at(0),airF:80,feelsLikeF:82,method:'NWS heat index',windMph:8,windFrom:'W'},{validAt:at(1),airF:75,feelsLikeF:75,method:'NWS forecast air',windMph:0,windFrom:'N'}];
test('hourly interpretation preserves apparent air and abstains from unsupported exposure',()=>{
 const got=attachHourEvidence(hours,beach,water,now);assert.equal(got[0].feelsLikeF,82);assert.equal(got[0].windExposure,'onshore');assert.equal(got[1].windExposure,'unknown');assert.equal(got[1].windMph,0);
 for(const w of [null,{...water,observedAt:at(-37)},{...water,distanceKm:0},{...water,observedAt:at(1)}])assert.equal(attachHourEvidence(hours,beach,w,now)[0].windExposure,'unknown');
});
test('hour planner compares reported values only and rejects expired, duplicate and stale hours',async()=>{
 const {plannerModel}=await import('../public/assets/shorefeel-day-planner.mjs');
 const row={status:'forecast-based',provider:'NWS',issuedAt:at(-1),water,hours:[...attachHourEvidence(hours,beach,water,now),hours[0],{...hours[0],validAt:at(-2)},{...hours[0],validAt:at(13)}]};
 const m=plannerModel(row,now.getTime());assert.equal(m.hours.length,2);assert.equal(m.warmer.airF,80);assert.equal(m.lighter.windMph,0);assert.equal(m.hours[0].feelsLikeF,82);
 assert.equal(plannerModel({...row,issuedAt:at(-19)},now.getTime()).hours.length,0);
 assert.equal(plannerModel({...row,water:null},now.getTime()).hours[0].windExposure,'unknown');
});
test('all detail and explorer renderers reference the same additive planner',()=>{
 for(const name of ['shorefeel-beach-detail.js','beach-report.js','shorefeel-cross-border-map.js','shorefeel-ca.js','shorefeel-us.js']){
  const source=fs.readFileSync(path.join(__dirname,'../public/assets',name),'utf8');assert.match(source,/shorefeel-day-planner\.mjs/);
 }
});
