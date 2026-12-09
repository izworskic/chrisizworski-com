'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const handler=require('../api/shorefeel.js');

const pad=n=>String(n).padStart(2,'0');
const makeResponse=(body,ok=true)=>({ok,status:ok?200:503,
 text:async()=>typeof body==='string'?body:JSON.stringify(body),
 json:async()=>typeof body==='string'?JSON.parse(body):body});
function hourly(temp,issueOffset=0){
 const date=new Date(),h=new Date(Date.UTC(date.getUTCFullYear(),
   date.getUTCMonth(),date.getUTCDate(),date.getUTCHours()));
 return {properties:{updateTime:new Date(date.getTime()+issueOffset).toISOString(),periods:[{
  startTime:h.toISOString(),temperature:temp,temperatureUnit:'F',
  windSpeed:'8 mph',windDirection:'NE',relativeHumidity:{value:48},
  isDaytime:true,shortForecast:'Mostly Clear'}]}};
}
function buoy(now){
 const stamp=[now.getUTCFullYear(),pad(now.getUTCMonth()+1),
  pad(now.getUTCDate()),pad(now.getUTCHours()),pad(now.getUTCMinutes())].join(' ');
 return '#YY MM DD hh mm ATMP WTMP\n'+stamp+' 14.5 12.6\n';
}
test('NWS points grid identity and NOAA SBLM4 sensor have honest API provenance',async()=>{
 const original=global.fetch;
 let same=false,fixed=true,wrongMarine=false,shoreIssueOffset=0;
 const now=new Date();
 global.fetch=async target=>{
  const u=String(target);
  if(u.includes('api.weather.gov/points/43.6714,-83.9120'))return makeResponse({
   properties:{forecastHourly:'https://api.weather.gov/gridpoints/DTX/100,60/forecast/hourly',
    type:wrongMarine?'marine':'land',gridId:'DTX',gridX:100,gridY:60}});
  if(u.includes('api.weather.gov/points/43.6714,-84.1000'))return makeResponse({
   properties:{forecastHourly:'https://api.weather.gov/gridpoints/DTX/95,60/forecast/hourly',
    type:'land',gridId:'DTX',gridX:same?100:95,gridY:60}});
  if(u.includes('/gridpoints/DTX/100,60/forecast/hourly'))return makeResponse(hourly(82,shoreIssueOffset));
  if(u.includes('/gridpoints/DTX/95,60/forecast/hourly'))return makeResponse(hourly(86));
  if(u.includes('/SBLM4.txt'))return makeResponse(fixed?buoy(now):'',fixed);
  return makeResponse('',false);
 };
 const call=async()=>{
  const res={setHeader(){return this;},status(code){this.code=code;return this;},
   json(value){this.data=value;return this;},end(){return this;}};
  await handler({method:'GET',query:{lake:'huron',place:'saginaw-bay'}},res);
  assert.equal(res.code,200);return res.data;
 };
 try{
  const d=await call();
  assert.equal(d.shorelinePhysics.gridRelationship.status,'distinct-grid');
  assert.equal(d.shorelinePhysics.paired.nwsDifferenceF,-4);
  assert.equal(d.shorelinePhysics.status,'insufficient-data','NOAA water still missing');
  assert.equal(d.shorelinePhysics.independentMarineAir.stationId,'SBLM4');
  assert.equal(d.shorelinePhysics.independentMarineAir.tempF,58.1);
  assert.match(d.shorelinePhysics.independentMarineAir.location,/20 km from the park beach/);
  shoreIssueOffset=-19*3600000;
  const expired=await call();
  assert.equal(expired.weatherNow,null);
  assert.equal(expired.beachFeel.status,'unavailable');
  assert.equal(expired.shorelinePhysics.independentMarineAir.stationId,'SBLM4');
  shoreIssueOffset=0;
  same=true;
  const s=await call();
  assert.equal(s.shorelinePhysics.gridRelationship.status,'same-grid');
  assert.equal(s.shorelinePhysics.paired,null);
  assert.equal(s.shorelinePhysics.noIndependentTemperatureDifference,true);
  fixed=false;
  const m=await call();
  assert.equal(m.shorelinePhysics.independentMarineAir,null);
  assert.equal(m.shorelinePhysics.gridRelationship.status,'same-grid');
  wrongMarine=true;
  const blocked=await call();
  assert.equal(blocked.beachFeel.status,'unavailable','marine forecast is not beach air');
  assert.equal(blocked.shorelinePhysics.status,'unavailable');
  assert.equal(blocked.local.forecastStatus,'unavailable');
 }finally{global.fetch=original;}
});

test('lake normalizer ignores jurisdiction metadata before Great Lakes basin matching',()=>{const {normalizeLake}=require('../lib/shorefeel/nearshore-noaa.js');assert.equal(normalizeLake('Lake Huron (Michigan jurisdiction)'),'Lake Huron');assert.equal(normalizeLake('Lake Erie - Michigan jurisdiction'),'Lake Erie');assert.equal(normalizeLake('Lake Michigan (Michigan jurisdiction)'),'Lake Michigan');assert.equal(normalizeLake('Saginaw Bay'),'Lake Huron');});

test('Port Crescent day-use point is the documented Saginaw Bay / Lake Huron shoreline, not the campground entrance',()=>{
 const b=require('../data/beaches.json').beaches.find(x=>x.slug==='port-crescent-state-park');
 assert.equal(b.lat,44.0018);assert.equal(b.lng,-83.0732);assert.equal(b.lake,'Lake Huron');
 assert.match(b.coordinateSource,/21MICH_WQX-320262/);assert.match(b.coordinatePrecision,/not a park entrance or campground pin/);
});

test('GLSEA pixel exposes daily analysis time without inventing a per-pixel observation time',()=>{
 const {parseGLSEAGridCsv}=require('../lib/shorefeel/engine.js');
 const now=new Date('2026-12-09T12:00:00Z');
 const csv='time,latitude,longitude,sst\\nUTC,degrees_north,degrees_east,degree_C\\n2026-12-09T12:00:00Z,43,-86,18.0';
 const parsed=parseGLSEAGridCsv(csv,[{key:'shore',lat:43,lon:-86,maxKm:4}],now).shore;
 assert.equal(parsed.analysisAt,'2026-12-09T12:00:00.000Z');
 assert.equal(parsed.observationAt,null);
 assert.equal(parsed.observationTimeAvailable,false);
 assert.match(parsed.timeSemantics,/analysis reference time/);
 assert.match(parsed.timeSemantics,/acquisition time unavailable/);
});
