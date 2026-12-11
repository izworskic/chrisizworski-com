'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {evaluateVerdict}=require('../lib/michigan-ski-snow/verdict');
const {fixtureResponse}=require('../lib/michigan-ski-snow/fixtures');
const {RESORTS}=require('../lib/michigan-ski/resorts');
const { _test:apiTest }=require('../api/michigan-ski-snow');
test('deterministic fixtures cover GO, warm-rain NO-GO and stale CAUTION',()=>{
 const go=fixtureResponse('go'),warm=fixtureResponse('warm-rain'),stale=fixtureResponse('stale'),missing=fixtureResponse('missing'),timeout=fixtureResponse('timeout');
 assert.equal(go.resorts.length,RESORTS.length);
 assert.ok(go.resorts.every(r=>r.verdict==='GO'));
 assert.ok(warm.resorts.every(r=>r.verdict==='NO-GO'));
 assert.ok(stale.resorts.every(r=>r.verdict==='CAUTION'));
 assert.ok(missing.resorts.every(r=>r.verdict==='UNVERIFIED'));
 assert.ok(missing.resorts.every(r=>r.nohrsc.depthMeters===null&&r.nohrsc.validTime===null));
 assert.ok(timeout.resorts.every(r=>r.verdict==='UNVERIFIED'));
 assert.ok(timeout.resorts.every(r=>r.nohrsc.depthMeters===null&&r.nohrsc.validTime===null&&r.nohrsc.reason==='NOHRSC_TIMEOUT'));
 assert.equal(warm.resorts.find(r=>r.slug==='boyne-mountain').fixtureOperator.status,'OPEN_PER_OPERATOR');
 assert.equal(fixtureResponse('unknown'),null);
});
test('fresh positive NOHRSC is the only path to GO',()=>{
 const now=Date.parse('2026-02-15T12:00:00Z');
 const base={nohrsc:{available:true,depthMeters:.2,validTime:'2026-02-15T12:00:00Z'},era5:{available:true,depthMeters:.2,snowfallCmLast3d:1},observation:{timestamp:'2026-02-15T11:00:00Z',temperatureC:-4,description:'Clear'},forecast:{snowHours:3,rainHours:0,warmRain:false}};
 assert.equal(evaluateVerdict(base,now).grade,'GO');
 assert.equal(evaluateVerdict({...base,nohrsc:{available:false,depthMeters:null,validTime:null}},now).grade,'CAUTION');
 assert.equal(evaluateVerdict({...base,nohrsc:{available:true,depthMeters:0,validTime:'2026-02-15T12:00:00Z'}},now).grade,'CAUTION');
});
test('missing NOHRSC is UNVERIFIED when no independent snow evidence exists, never zero',()=>{
 const now=Date.parse('2026-02-15T12:00:00Z');
 const result=evaluateVerdict({nohrsc:{available:false},era5:{available:false},forecast:{snowHours:0},observation:{}},now);
 assert.equal(result.grade,'UNVERIFIED');
});
test('above-freezing rain downgrades a fresh positive snowpack one grade',()=>{
 const now=Date.parse('2026-02-15T12:00:00Z');
 const result=evaluateVerdict({nohrsc:{available:true,depthMeters:.3,validTime:'2026-02-15T12:00:00Z'},observation:{timestamp:'2026-02-15T11:00:00Z',temperatureC:3,description:'Rain'},forecast:{snowHours:0,rainHours:2,maxTemperatureF:38,warmRain:true}},now);
 assert.equal(result.grade,'CAUTION');
 assert.equal(result.signals.warmRain,true);
});
test('stale NWS station observation lowers positive NOHRSC GO to CAUTION',()=>{
 const now=Date.parse('2026-02-15T12:00:00Z');
 const result=evaluateVerdict({nohrsc:{available:true,depthMeters:.3,validTime:'2026-02-15T12:00:00Z'},observation:{timestamp:'2026-02-15T05:00:00Z',temperatureC:-3,description:'Clear'},forecast:{snowHours:0,rainHours:0}},now);
 assert.equal(result.grade,'CAUTION');
 assert.equal(result.freshness.nwsStale,true);
});
test('stale zero-depth NOHRSC is not presented as a current zero',()=>{
 const now=Date.parse('2026-02-15T12:00:00Z');
 const result=evaluateVerdict({nohrsc:{available:true,depthMeters:0,validTime:'2026-02-14T06:00:00Z'},era5:{available:false},forecast:{snowHours:0,rainHours:0}},now);
 assert.equal(result.grade,'UNVERIFIED');
});

test('NOHRSC Identify parser distinguishes positive, zero and missing raster values',()=>{
 const valid=Date.parse('2026-12-10T12:00:00Z');
 assert.equal(apiTest.nohrscFailureReason(new Error('The operation was aborted due to timeout')),'NOHRSC_TIMEOUT');
 assert.equal(apiTest.nohrscFailureReason(new Error('mapservices.weather.noaa.gov_HTTP_503')),'NOHRSC_HTTP_ERROR');
 assert.equal(apiTest.nohrscFailureReason(new Error('fetch failed')),'NOHRSC_REQUEST_FAILED');
 const positive=apiTest.parseNohrsc({results:[{attributes:{'Raster.ServicePixelValue':'0.47',idp_validtime:valid}}]});
 const zero=apiTest.parseNohrsc({results:[{attributes:{'Raster.ServicePixelValue':0,idp_validtime:valid}}]});
 const blank=apiTest.parseNohrsc({results:[{attributes:{'Raster.ServicePixelValue':'',idp_validtime:valid}}]});
 const missing=apiTest.parseNohrsc({results:[]});
 // NOAA Identify returns dataset valid time and raster pixel value in separate result rows.
 const splitPositive=apiTest.parseNohrsc({results:[
  {attributes:{tag:'Dataset',idp_validtime:valid}},
  {attributes:{'Raster.ServicePixelValue':'0.47','Classify.Pixel Value':'0.470000'}}
 ]});
 const splitZero=apiTest.parseNohrsc({results:[
  {attributes:{tag:'Dataset',idp_validtime:valid}},
  {attributes:{'Raster.ServicePixelValue':'0','Classify.Pixel Value':'0.000000'}}
 ]});
 const splitUntimedZero=apiTest.parseNohrsc({results:[
  {attributes:{tag:'Dataset'}},
  {attributes:{'Raster.ServicePixelValue':'0','Classify.Pixel Value':'0.000000'}}
 ]});
 const untimedZero=apiTest.parseNohrsc({results:[{attributes:{'Raster.ServicePixelValue':0}}]});
 const untimedPositive=apiTest.parseNohrsc({results:[{attributes:{'Raster.ServicePixelValue':'0.47'}}]});
 assert.equal(positive.available,true);
 assert.equal(positive.depthMeters,.47);
 assert.equal(splitPositive.available,true);
 assert.equal(splitPositive.depthMeters,.47);
 assert.equal(splitPositive.validTime,new Date(valid).toISOString());
 assert.equal(splitZero.available,true);
 assert.equal(splitZero.depthMeters,0);
 assert.equal(splitZero.validTime,new Date(valid).toISOString());
 assert.equal(splitUntimedZero.available,false);
 assert.equal(splitUntimedZero.depthMeters,null);
 assert.equal(splitUntimedZero.reason,'MISSING_ANALYSIS_TIME');
 assert.equal(zero.available,true);
 assert.equal(zero.depthMeters,0);
 assert.equal(blank.available,false);
 assert.equal(missing.available,false);
 assert.equal(untimedZero.available,false);
 assert.equal(untimedZero.depthMeters,null);
 assert.equal(untimedZero.reason,'MISSING_ANALYSIS_TIME');
 assert.equal(untimedPositive.available,false);
 assert.equal(untimedPositive.depthMeters,null);
 assert.equal(untimedPositive.reason,'MISSING_ANALYSIS_TIME');
});
test('missing NWS station temperature is not interpreted as zero degrees',()=>{
 const observation=apiTest.observationSummary({properties:{temperature:{value:null},timestamp:'2026-12-10T22:00:00Z',textDescription:'Unknown'}});
 assert.equal(observation.temperatureC,null);
 assert.equal(observation.temperatureF,null);
 const forecast=apiTest.forecastSummary({properties:{updateTime:'2026-12-10T22:00:00Z',periods:[{startTime:'2026-12-10T22:00:00Z',temperature:null,shortForecast:'Rain'}]}},'https://api.weather.gov/hourly',Date.parse('2026-12-10T22:00:00Z'));
 assert.equal(forecast.maxTemperatureF,null);
 assert.equal(forecast.warmRain,false);
});
test('ERA5 snow depth and snowfall retain modelled units and labels',()=>{
 const era5=apiTest.era5Summary([{daily_units:{snow_depth_max:'m',snowfall_sum:'cm'},daily:{time:['2026-12-08','2026-12-09'],snow_depth_max:[.1,.12],snowfall_sum:[1,2]}}],0);
 assert.equal(era5.available,true);
 assert.equal(era5.depthMeters,.12);
 assert.equal(era5.snowfallCmLast3d,3);
 assert.match(era5.source,/modelled/);
});

test('future-dated NOHRSC and NWS evidence are not used as current observations',()=>{
 const now=Date.parse('2026-02-15T12:00:00Z');
 const result=evaluateVerdict({
  nohrsc:{available:true,depthMeters:.4,validTime:'2026-02-15T14:00:00Z'},
  era5:{available:false},
  observation:{timestamp:'2026-02-15T14:00:00Z',temperatureC:5,description:'Rain'},
  forecast:{snowHours:0,rainHours:0,warmRain:false}
 },now);
 assert.equal(result.grade,'UNVERIFIED');
 assert.equal(result.freshness.nohrscFuture,true);
 assert.equal(result.freshness.nwsFuture,true);
 assert.equal(result.signals.warmRain,false);
});
test('fresh NOHRSC zero without model or forecast snow is NO-GO',()=>{
 const now=Date.parse('2026-02-15T12:00:00Z');
 const result=evaluateVerdict({nohrsc:{available:true,depthMeters:0,validTime:'2026-02-15T12:00:00Z'},era5:{available:false},forecast:{snowHours:0,rainHours:0},observation:{}},now);
 assert.equal(result.grade,'NO-GO');
});

test('one accessible shared verdict component is emitted for the hub and all 18 resort pages',()=>{
 const generator=fs.readFileSync(path.join(__dirname,'../scripts/generate-michigan-ski-pages.mjs'),'utf8');
 const hub=fs.readFileSync(path.join(__dirname,'../public/michigan-ski-hills/index.html'),'utf8');
 const verdictPosition=generator.indexOf('snowVerdictSection(readiness||null),');
 const operatorPosition=generator.indexOf('readinessHtml,');
 assert.ok(verdictPosition>=0&&operatorPosition>=0&&verdictPosition<operatorPosition,'resort snowpack answer precedes operator readiness details');
 assert.ok(generator.includes('function snowVerdictSection(resort=null)'));
 assert.ok(generator.includes('data-ski-snow-hub'));
 assert.ok(generator.includes('data-ski-snow-resort'));
 assert.ok(generator.includes('aria-describedby="ski-snow-intro"'));
 assert.ok(generator.includes('michigan-ski-snow-verdict.css'));
 assert.ok(generator.includes('michigan-ski-snow-verdict.js'));
 assert.ok(generator.includes('https://chrisizworski.com/#person'));
 assert.ok(hub.includes('https://chrisizworski.com/#person'));
 assert.ok(generator.includes('dateModified:today'));
 assert.ok(generator.includes("const today='2026-12-10'"));
 assert.ok(hub.includes('data-ski-snow-hub'));
 assert.ok(hub.includes('data-ski-snow-results data-count="18"'));
 assert.ok(hub.includes('Is there actually snow on the ground at Michigan ski resorts today?'));
 assert.ok(hub.includes('"dateModified":"2026-12-10"'));
 assert.equal(RESORTS.length,18);
});

test('compound adverse evidence does not change the measured depth; missing depth is not zero',()=>{
 const positive=fixtureResponse('positive-adverse').resorts[0],unknown=fixtureResponse('unknown-adverse').resorts[0];
 assert.equal(positive.verdict,'NO-GO');
 assert.equal(positive.nohrsc.depthMeters,.46);
 assert.equal(positive.freshness.nohrscStale,false);
 assert.equal(positive.freshness.nwsStale,true);
 assert.equal(positive.forecast.available,false);
 assert.equal(positive.forecast.snowHours,null);
 assert.equal(positive.forecast.rainHours,null);
 assert.equal(unknown.verdict,'NO-GO');
 assert.equal(unknown.nohrsc.depthMeters,null);
});
test('empty, invalid and out-of-window NWS forecasts are unavailable, not zero',()=>{
 const now=Date.parse('2026-12-11T12:00:00Z'),href='https://api.weather.gov/hourly';
 for(const periods of [[],[{startTime:'invalid',shortForecast:'Snow'}],[{startTime:'2026-12-09T12:00:00Z',shortForecast:'Clear'}],[{startTime:'2026-12-11T12:00:00Z'}]]){
  const summary=apiTest.forecastSummary({properties:{periods}},href,now);
  assert.equal(summary.available,false);
  assert.equal(summary.snowHours,null);
  assert.equal(summary.rainHours,null);
 }
 const clear=apiTest.forecastSummary({properties:{periods:[{startTime:'2026-12-11T12:00:00Z',shortForecast:'Clear',temperature:25}]}},href,now);
 assert.equal(clear.available,true);
 assert.equal(clear.snowHours,0);
 assert.equal(clear.rainHours,0);
});
