'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {decode,verifyWaterPixel,clearIdentityCache,normalizeLake}=require('../lib/shorefeel/nearshore-noaa.js');
const beach={lat:44,lon:-85},now=new Date('2026-07-15T12:00:00Z');
const header='time,latitude,longitude,sst\nUTC,degrees_north,degrees_east,degree_C\n';
const row=(stamp,lat,temp)=>[stamp,lat,-85,temp].join(',');
const fresh='2026-07-15T11:00:00Z';
const csv=(...rows)=>header+rows.join('\n');
test('source freshness is checked before selecting nearest water pixel',()=>{
 for(const bad of ['2026-07-13T23:00:00Z','2026-07-15T12:30:00Z']){
  const result=decode(csv(row(bad,44.001,10),row(fresh,44.01,20)),beach,now);
  assert.equal(result?.tempF,68);
  assert.equal(result?.analysisAt,'2026-07-15T11:00:00.000Z');
 }
 assert.equal(decode(csv(row('2026-07-14T00:00:00Z',44.01,20)),beach,now)?.tempF,68);
 assert.equal(decode(csv(row('2026-07-13T23:59:59Z',44.01,20)),beach,now),null);
 assert.equal(decode(csv(row('2026-07-15T12:00:00Z',44.01,20)),beach,now)?.tempF,68);
});
test('unknown units, missing units, local time and impossible dates are not water evidence',()=>{
 const valid=csv(row(fresh,44.01,20));
 for(const unit of ['degree_F','kelvin',''])assert.equal(decode(valid.replace('degree_C',unit),beach,now),null);
 assert.equal(decode(valid.replace('degrees_east','degrees_west'),beach,now),null);
 assert.equal(decode(valid.replace('UTC,degrees_north,degrees_east,degree_C\n',''),beach,now),null);
 for(const stamp of ['2026-07-15T11:00:00','2026-07-15T12:00:01Z','2026-07-14T24:00:00Z']){
  assert.equal(decode(csv(row(stamp,44.01,20)),beach,now),null);
 }
});
test('conflicting duplicates are quarantined; exact duplicates and valid independent pixels survive',()=>{
 const a=row(fresh,44.001,10),b=row(fresh,44.001,20),c=row(fresh,44.01,15);
 assert.equal(decode(csv(a,b),beach,now),null);
 assert.equal(decode(csv(a,a),beach,now)?.tempF,50);
 for(const rows of [[a,b,c],[c,b,a],[b,a,c]])assert.equal(decode(csv(...rows),beach,now)?.tempF,59);
});
test('seeded source integrity properties: invalid nearest pixels cannot hide valid water',()=>{
 let seed=0x5a17fe01;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<256;i++){
  const value=Math.floor(rand()*37)-1;
  const good=row(fresh,44.01+rand()*.01,value);
  const bad=[row('2026-07-13T23:59:59Z',44.001,10),
    row('2026-07-15T12:00:01Z',44.002,12),row(fresh,44.003,'NaN'),
    row(fresh,44.004,-9999),row(fresh,44.005,''),
    row(fresh,44.006,5),row(fresh,44.006,6),row(fresh,44.2,22)];
  const rows=[good,...bad];
  for(let j=rows.length-1;j>0;j--){const k=Math.floor(rand()*(j+1));[rows[j],rows[k]]=[rows[k],rows[j]];}
  const result=decode(csv(...rows),beach,now);
  assert.equal(result?.tempF,Math.round((value*9/5+32)*10)/10,'case '+i);
  assert.equal(result?.analysisAt,'2026-07-15T11:00:00.000Z','case '+i);
  assert.ok(result.distanceKm>0&&result.distanceKm<=4);
 }
});

test('NOAA pixel identity is verified against a named Great Lake and fails closed on mismatch',async()=>{
 const sample={kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,distanceKm:1,analysisAt:'2026-07-15T11:00:00Z',sampleLat:44,sampleLon:-85};
 const fetchWith=names=>async(url,options)=>({ok:true,json:async()=>({features:names.map(name=>({attributes:{GNIS_Name:name}}))})});
 clearIdentityCache();
 const good=await verifyWaterPixel(sample,'Michigan',now,fetchWith(['Lake Michigan']));
 assert.equal(good.waterbodyVerified,true);assert.equal(good.waterbody,'Lake Michigan');
 assert.equal(normalizeLake('Saginaw Bay'),'Lake Huron');
 const wrong=await verifyWaterPixel({...sample,sampleLat:44.001},'Michigan',now,fetchWith(['Lake Huron']));
 assert.equal(wrong,null);
 const ambiguous=await verifyWaterPixel({...sample,sampleLat:44.002},'Michigan',now,fetchWith(['Lake Michigan','St. Marys River']));
 assert.equal(ambiguous,null);
 const missing=await verifyWaterPixel({...sample,sampleLat:44.003},'Great Lakes',now,fetchWith(['Lake Michigan']));
 assert.equal(missing,null);
});
test('water identity rejects stale samples and service failures; positive results are cached',async()=>{
 const sample={kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,distanceKm:1,analysisAt:'2026-07-15T11:00:00Z',sampleLat:44.1,sampleLon:-85.1};
 let calls=0;clearIdentityCache();
 const fetcher=async()=>{calls++;return {ok:true,json:async()=>({features:[{attributes:{GNIS_Name:'Lake Michigan'}}]})};};
 const good=await verifyWaterPixel(sample,'Michigan',now,fetcher);assert.equal(good.waterbodyVerified,true);
 await verifyWaterPixel(sample,'Michigan',now,async()=>{calls++;return {ok:false};});assert.equal(calls,1);
 const stale={...sample,analysisAt:'2026-07-13T23:00:00Z',sampleLat:44.2};
 assert.equal(await verifyWaterPixel(stale,'Michigan',now,fetcher),null);assert.equal(calls,1);
 const failed=await verifyWaterPixel({...sample,sampleLat:44.3},'Michigan',now,async()=>({ok:false}));
 assert.equal(failed,null);
});

test('off-season decision copy and consolidated July fixture qualifications remain explicit',()=>{
 const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
 const cards=fs.readFileSync(path.join(root,'public/assets/beach-report.js'),'utf8');
 const beach=fs.readFileSync(path.join(root,'public/great-lakes-beaches/index.html'),'utf8');
 const atlas=fs.readFileSync(path.join(root,'public/great-lakes-beaches/around-the-lakes/index.html'),'utf8');
 const planner=fs.readFileSync(path.join(root,'public/assets/shorefeel-day-planner.mjs'),'utf8');
 assert.match(cards,/Daily rankings are paused until/);
 assert.match(cards,/score === "N\/A" && season && !season.active/);
 assert.match(beach,/visit-time selector/);
 assert.match(beach,/Warmest forecast air/);
 assert.match(beach,/Lightest forecast wind/);
 assert.match(beach,/href="\/great-lakes-beaches\/grand-haven-state-park\/"[^>]*>Try the Grand Haven hourly beach planner/);
 assert.match(beach,/href="\/great-lakes-beaches\/around-the-lakes\/"[^>]*>explore the shared Great Lakes map/);
 assert.equal((atlas.match(/id="gl-qualifications"/g)||[]).length,1,'July qualifications appear once in a single note');
 const noteStart=atlas.indexOf('<aside id="gl-qualifications"');
 const noteEnd=atlas.indexOf('</aside>',noteStart)+8;
 const qualifications=atlas.slice(noteStart,noteEnd);
 assert.equal((qualifications.match(/<li>/g)||[]).length,6,'all July qualifications stay in six readable bullets');
 assert.match(qualifications,/July air, wind and water numbers are test values/);
 assert.match(qualifications,/not live weather or measurements taken at the beach/);
 assert.match(qualifications,/July National Weather Service model run uses past weather for internal research only/);
 assert.match(qualifications,/not a beach forecast visitors can use/);
 assert.match(qualifications,/not adjusted for beach conditions such as sand, shade, shelter, which way the beach faces or breezes coming off the lake/);
 assert.match(qualifications,/not checked how exposed this beach is to the wind/);
 assert.match(qualifications,/Water comes from a satellite view of the lake away from shore/);
 assert.match(qualifications,/not a live NOAA reading, a temperature reading from shallow water at the beach, or an hourly measure of breezes coming off the lake/);
 assert.match(qualifications,/daily satellite report is verified for the same lake, within 4 km of the beach and no more than 36 hours old/);
 assert.match(qualifications,/If it does not pass those checks, we show no water value/);
 assert.match(qualifications,/never replace a missing nearby value with an average for the whole lake/);
 assert.match(qualifications,/air and wind forecasts show when they were issued and describe the surrounding area/);
 assert.match(qualifications,/Use them as context only, not as measurements at this beach/);
 assert.match(qualifications,/do not adjust the air temperature to estimate conditions at this beach/);
 assert.doesNotMatch(qualifications,/synthetic source-area values|NWS hindcast|verified same-lake satellite daily analysis|source-dated area forecasts|No local air correction|offshore|lake-breeze effects/i);
 assert.match(planner,/A whole-lake average is never substituted/i); // The visitor-facing wording changed; the no-average-substitution rule remains.
});
