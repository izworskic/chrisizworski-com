'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),P=require('../lib/saginaw-arrival-research.cjs'),replays=require('../public/saginaw-river-ship-watch/replays.json');
const rows=replays.samples.flatMap(s=>s.fixes.map(f=>({mmsi:s.mmsi,t:Date.parse(f.seen),lat:f.point[0],lon:f.point[1],type:70,sog:null})));
test('issue time is a confirmed origin crossing; future truncation preserves features and censors outcomes',()=>{
 const all=P.samples(rows);assert.ok(all.length>0);
 const found=all.find(x=>x.outcome==='crossed'&&x.upper>1);assert.ok(found);
 const cut=P.samples(rows.filter(x=>x.t<=found.issue));
 const same=cut.find(x=>x.mmsi===found.mmsi&&x.issue===found.issue&&x.key===found.key);assert.ok(same);
 for(const k of ['issue','distanceKm','speedKnots','baselineMinutes'])assert.equal(same[k],found[k]);
 assert.equal(same.outcome,'right-censored');assert.equal(same.upper,null);
});
test('sparse and censored records do not activate forecasts or manufacture calibration',()=>{
 const r=P.evaluate(rows);assert.ok(r.opportunities>0);assert.equal(r.forecastEnabled,false);
 for(const c of r.cohorts){assert.equal(c.evaluated,0);assert.equal(c.fullBracketCoverage,null);assert.equal(c.forecastEnabled,false);}
});
test('retained actual nine-day cohort produces retrospective opportunities, not calibrated forecasts',()=>{
 const r=P.evaluate(require('../scripts/read-saginaw-research-cohort.cjs').read());
 assert.ok(r.opportunities>0);assert.equal(r.forecastEnabled,false);
 for(const c of r.cohorts){assert.equal(c.forecastEnabled,false);assert.equal(c.evaluated,0);}
});
test('quantiles are deterministic and nonmutating',()=>{const a=[3,1,2];assert.equal(P.quantile(a,.5),2);assert.deepEqual(a,[3,1,2]);});
