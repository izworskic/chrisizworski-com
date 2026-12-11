'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {evaluateVerdict}=require('../lib/michigan-ski-snow/verdict');
const {fixtureResponse}=require('../lib/michigan-ski-snow/fixtures');
const {RESORTS}=require('../lib/michigan-ski/resorts');
test('deterministic fixtures cover GO, warm-rain NO-GO and stale CAUTION',()=>{
 const go=fixtureResponse('go'),warm=fixtureResponse('warm-rain'),stale=fixtureResponse('stale');
 assert.equal(go.resorts.length,RESORTS.length);
 assert.ok(go.resorts.every(r=>r.verdict==='GO'));
 assert.ok(warm.resorts.every(r=>r.verdict==='NO-GO'));
 assert.ok(stale.resorts.every(r=>r.verdict==='CAUTION'));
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
