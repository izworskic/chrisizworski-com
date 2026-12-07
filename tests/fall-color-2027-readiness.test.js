const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {REGIONS}=require('../lib/fall-color/regions.js');
const {snapshotFor,isFallReportSeason}=require('../lib/fall-color/model.js');
const {writeModelReport}=require('../lib/fall-color/model-report-writer.js');
const {select}=require('../public/assets/fall-color-freshness.js');
const DAY=86400000;
const profiles=[
 {name:'all sources missing',weather:null,anchor:null},
 {name:'typical',weather:{coolNights:3,lowestRecent:40,frostRecent:false,hardFreezeRecent:false},anchor:{shift:0,confidence:'good'}},
 {name:'early cold',weather:{coolNights:15,lowestRecent:24,frostRecent:true,hardFreezeRecent:true},anchor:{shift:10,confidence:'good'}},
 {name:'late warm',weather:{coolNights:0,lowestRecent:55,frostRecent:false,hardFreezeRecent:false},anchor:{shift:-10,confidence:'good'}},
 {name:'camera outage',weather:{coolNights:8,lowestRecent:30,frostRecent:true,hardFreezeRecent:false},anchor:null},
 {name:'weather outage',weather:null,anchor:{shift:6,confidence:'low'}},
 {name:'malformed camera',weather:null,anchor:{shift:NaN,confidence:'none'}}
];
test('all 365 days of 2027, eight regions, seven no-satellite scenarios',()=>{
 let count=0,active=0,off=0,comparisons=0;
 for(let t=Date.UTC(2027,0,1,17);t<Date.UTC(2028,0,1);t+=DAY){
  const d=new Date(t),iso=d.toISOString().slice(0,10);
  const seasonal=isFallReportSeason(d.getUTCMonth()+1,d.getUTCDate());
  for(const profile of profiles){
   const rows=[];
   for(const r of REGIONS){
    const c={weather:profile.weather,ndvi:null,forecast:null};
    const s=snapshotFor(r,c,profile.anchor,d);
    const old=snapshotFor(r,{...c,ndvi:{ageDays:74,date:'2026-11-30',senescence:.6,canopyPct:65}},profile.anchor,d);
    assert.ok(Number.isInteger(s.pct)&&s.pct>=0&&s.pct<=100,iso+' '+r.id);
    assert.ok(s.label&&s.phase&&s.peakWindow);
    assert.equal(s.source.satelliteWeight,0);assert.equal(s.source.satelliteDate,null);assert.equal(s.canopyPct,null);
    assert.ok(!s.source.drivers.includes('MODIS canopy greenness'));
    assert.deepEqual([s.pct,s.phase,s.peakWindow],[old.pct,old.phase,old.peakWindow]);comparisons++;
    if(!seasonal){assert.equal(s.phase,'offseason');assert.equal(s.pct,0);off++;}else{active++;}
    const bare=Date.UTC(2027,r.bare[0]-1,r.bare[1],17);
    if(seasonal&&t>=bare+10*DAY){assert.ok(s.pct<=2&&['bare','offseason'].includes(s.phase));}
    rows.push(s);count++;
   }
   assert.ok(writeModelReport(rows).length>0);
  }
 }
 assert.equal(count,365*REGIONS.length*profiles.length);
 console.log(JSON.stringify({synthetic:true,days:365,regions:REGIONS.length,profiles:profiles.length,regionScenarios:count,active,off,staleTerraParity:comparisons}));
});
test('weather-only browser contract remains usable; total outage stays unavailable',()=>{
 const t=Date.parse('2027-10-01T17:00:00Z'),id=REGIONS[0].id;
 const weather={throughDate:'2027-10-01',coolNights:5,lowestRecent:37,frostRecent:false,hardFreezeRecent:false};
 const payload={updated:'2027-10-01T16:00:00Z',regions:[{id,weather,ndvi:null}]};
 assert.ok(select(payload,[id],t)[id]);
 assert.deepEqual(select({...payload,regions:[{id,weather:null,ndvi:null}]},[id],t),{});
});
test('live ingestion has no retired Terra requests; numerical input remains explicitly absent',()=>{
 const src=fs.readFileSync('lib/fall-color/data.js','utf8');
 assert.doesNotMatch(src,/MOD13Q1|modis\.ornl\.gov|getNdvi/);
 assert.match(src,/ndvi:\s*null/);
});
