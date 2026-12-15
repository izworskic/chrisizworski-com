'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),M=require('../lib/saginaw-multiseason-model.cjs');
test('censored journeys widen bounds rather than becoming negative outcomes',()=>{const b=M.bounds([{outcome:'crossed'},{outcome:'right-censored'},{outcome:'observed-reversal'}]);assert.deepEqual(b,{n:3,observedCrossings:1,censored:1,lower:1/3,upper:2/3});});
test('same-vessel and same-year records cannot supply training evidence',()=>{
 const issue=Date.UTC(2025,6,1),base={key:'a|b|inbound',target:'b',direction:'inbound',mmsi:'123456789',day:'2025-07-01',issue,outcome:'crossed',followMinutes:10,lower:9,upper:10,baselineMinutes:9};
 const rows=[base,...Array.from({length:50},(_,i)=>({...base,issue:Date.UTC(2024,4,1+i),day:new Date(Date.UTC(2024,4,1+i)).toISOString().slice(0,10)})),...Array.from({length:50},(_,i)=>({...base,mmsi:String(100000000+i),issue:Date.UTC(2025,4,1+i),day:new Date(Date.UTC(2025,4,1+i)).toISOString().slice(0,10)}))];
 const r=M.evaluateSamples(rows);assert.ok(r.cohorts.every(c=>c.eligible===0&&c.forecastEnabled===false));
});
test('valid earlier-season groups yield scored challengers without activation',()=>{
 const base={key:'a|b|inbound',target:'b',direction:'inbound',outcome:'crossed',followMinutes:15,lower:9,upper:11,baselineMinutes:10};
 const train=Array.from({length:40},(_,i)=>({...base,mmsi:String(100000000+i%8),issue:Date.UTC(2024,5,1+i),day:new Date(Date.UTC(2024,5,1+i)).toISOString().slice(0,10)}));
 const r=M.evaluateSamples([...train,{...base,mmsi:'999999999',issue:Date.UTC(2025,6,1),day:'2025-07-01'}]);
 assert.equal(r.cohorts[0].eligible,1);assert.equal(r.cohorts[0].pooledResidual.fullBracketCoverage,1);assert.equal(r.forecastEnabled,false);
});
