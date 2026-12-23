'use strict';
// Usage from the site root with both dependencies installed:
// node scripts/verify-platform-rivers.cjs ../national-rivers
const assert = require('node:assert/strict');
const path = require('node:path');
const { fetchLiveRiver } = require('../lib/fieldstate/river-float');
if (!process.argv[2]) throw Error('Pass the trusted national-rivers checkout as argument 1');
const { normalize } = require(path.resolve(process.argv[2], 'api/national-rivers.js'))._test;
const site = '04174500';
const now = Date.parse('2026-12-19T16:00:00Z');
const at = minutes => new Date(now - minutes * 60000).toISOString();
const cases = [];
function add(name, points, cfs, change = null) { cases.push({ name, points, cfs, change }); }
for (const interval of [15, 30, 60]) {
  add(interval + ' min cadence', Array.from({length:720/interval + 1}, (_,i) =>
    [i*interval,220-i*interval/6]), 220,38);
}
add('one sample',[[0,220]],220);
add('short history',[[60,160],[0,220]],220);
add('one minute short',[[359,160],[0,220]],220);
add('conflict',[[360,160],[360,200],[0,220]],220);
add('other station',[[360,160,'04157000'],[0,220]],220);
add('future', [[-1,220]],null);
add('blank', [[0,' ']],null);
add('measured zero', [[0,0]],0);
add('zero denominator', [[360,0],[0,220]],220);
add('repeat and recovery', [[360,160],[0,220],[360,160],[-1,400]],220,38);
add('separate freshness budgets',[[210,220],[570,160]],220,38);
add('stale for both',[[300,220]],220);
add('provider gap', [],null);
add('returned to steady',[[360,200],[0,200]],200,0);

async function compare({name,points,cfs,change}) {
  const features = points.map(([m,value,id=site]) => ({ properties: {
    monitoring_location_id:'USGS-'+id, parameter_code:'00060', time_series_id:'primary',
    unit_of_measure:'ft^3/s', time:at(m), value
  }}));
  const timeSeries = [...new Set(points.map(p=>p[2]||site))].map(id=>({
    sourceInfo:{siteCode:[{value:id}]}, variable:{variableCode:[{value:'00060'}],unit:{unitCode:'ft3/s'}},
    values:[{value:points.filter(p=>(p[2]||site)===id).map(([m,value])=>({dateTime:at(m),value}))}]
  }));
  const national = normalize({features},[{id:site}],now)[0];
  const field = await fetchLiveRiver('huron-mi',{},async url=>({
    ok:true,json:async()=>url.includes('/alerts/')?{features:[]}:{value:{timeSeries}}
  })).catch(e=>{ if (/No live discharge/.test(e.message)) return null; throw e; });
  assert.deepEqual([national?.discharge_cfs ?? null,field?.cfs ?? null],[cfs,cfs],name);
  assert.deepEqual([national?.trend_percent_6h ?? null,field?.surgePct ?? null],[change,change],name);
  if (cfs === 0) assert.equal(field.status,'UNAVAILABLE',name);
  if (cfs > 0) {
    assert.equal(national.measured_at,field.observedAt,name);
    assert.equal(national.flow_6h_at,field.comparedAt,name);
    assert.equal(national.fresh,now-Date.parse(field.observedAt)<=180*60000,name);
    assert.equal(field.isStale,now-Date.parse(field.observedAt)>240*60000,name);
  }
}
(async()=>{
  const previous = Date.now;
  try {
    Date.now = () => now;
    for (const c of cases) await compare(c);
    console.log('PASS',cases.length,'paired cases on USGS',site);
  } finally { Date.now = previous; }
})().catch(e=>{console.error(e);process.exitCode=1;});
