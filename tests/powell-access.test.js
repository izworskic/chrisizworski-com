'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePowell, fetchPowell, endpoint } = require('../lib/fieldstate/powell-access');
const { powellDecision } = require('../public/assets/boat-ramp-app');
const { table } = require('./platform/powell.cjs');
const handler = require('../api/fieldstate-live');
const now = Date.parse('2026-12-19T16:00:00Z');
const expires = Date.parse('2026-12-21T07:00:00Z');
const query = {domain:'reservoir', id:'lake-powell', draft:'bass', access:'v1'};
async function request(q) {
  const res = {
    headers:{},setHeader(k,v) { this.headers[k]=v; },
    status(code) { this.code=code; return this; },json(body) { this.body=body; }
  };
  await handler({method:'GET', query:q}, res);
  return res;
}
function gauge(id,code,value,minutes=5) {
  return Response.json({value:{timeSeries:[{sourceInfo:{siteCode:[{value:id}]},
    variable:{variableCode:[{value:code}]},values:[{value:[{value, dateTime:new Date(Date.now()-minutes*60000).toISOString()}]}]}]}});
}

test('requires a dated complete table with stable source and vessel order', () => {
  const t = table();
  for (const change of [{id:'other'}, {source:{url:'https://example.org'}}, {ramps:t.ramps.slice(0,5)},
    {sourceExcerpt:t.sourceExcerpt.replace('Houseboats','Boats')}, {ok:false}]) {
    assert.equal(parsePowell({...t,...change},now).state,'invalid');
  }
  for (const sourcePublishedDate of ['2026-02-29',null,'', '12/18/26']) {
    assert.equal(parsePowell({...t,sourcePublishedDate},now).state,'undated');
  }
  assert.equal(parsePowell(t,expires-1).state,'reported');
  assert.equal(parsePowell(t,expires).state,'expired');
  assert.equal(parsePowell(t,expires-72*3600000-1).state,'future');
  const check = () => parsePowell(t,now).facilities['stateline-aux'].motor;
  const aux = t.ramps.shift();
  assert.equal(check(),'unknown');
  t.ramps.push({...aux,motorized:'Yes'});
  assert.equal(check(),'unknown');
  t.ramps.push(aux);
  assert.equal(check(),'unknown');
  t.ramps.push({...aux,motorized:'CLOSED'});
  assert.equal(check(),'closed');
});

test('provider failure, incorrect content and excessive payload degrade independently', async () => {
  for (const fail of [() => {throw Error('timeout');},()=>new Response('no'),()=>Response.json(table(),{status:503}),
    ()=>Response.json({ ...table(), pad:'x'.repeat(150000) })]) {
    assert.deepEqual((await fetchPowell(fail)).facilities,{});
  }
  const saved = process.env.POWELL_ACCESS_V1;
  try {
    process.env.POWELL_ACCESS_V1='off';
    let calls=0;
    assert.equal((await fetchPowell(()=>{calls++;})).state,'disabled');
    assert.equal(calls,0);
  } finally {
    if (saved === undefined) delete process.env.POWELL_ACCESS_V1;
    else process.env.POWELL_ACCESS_V1=saved;
  }
});

test('Powell opt-in, expiry, closure with ample water, provider loss and recovery', async t => {
  t.mock.timers.enable({apis:['Date'],now});
  let calls=0, outage=false, gaugeDown=false;
  const data=table();
  t.mock.method(globalThis,'fetch',async url=>{
    if(url===endpoint){calls++;if(outage)throw Error('offline');return Response.json(data);}
    if(url.includes('/dv/'))return Response.json({});
    if(gaugeDown)throw Error('missing gauge');
    return url.includes('08154500')?gauge('08154500','00062',670):gauge('09379900','62614',3600);
  });
  for (const q of [{...query,access:undefined},{...query,id:'lake-travis'}]) {
    const legacy=await request(q);
    assert.equal(legacy.code,200);
    assert.equal(legacy.body.operator,undefined);
  }
  assert.equal(calls,0);
  const d=(await request(query)).body;
  assert.equal(calls,1);
  assert.equal(d.depthStatus,'GO');
  assert.equal(d.status,'CAUTION');
  const pick=(v, stamp=now, body=d)=>powellDecision(body,v,stamp);
  assert.equal(pick('motor').rows[0].matches,true);
  assert.equal(pick('paddle').rows.some(r=>r.matches),false);
  assert.equal(pick('paddle').rows.at(-1).access,'closed');
  assert.equal(pick('motor',now+4*3600000).rows.some(r=>r.matches),false);
  assert.equal(pick('motor',expires).dated,false);
  assert.equal(pick('motor',now,{...d,reservoirId:'other'}).dated,false);
  data.ramps[0].minSafe=3610;
  assert.equal(pick('motor',now,(await request(query)).body).rows.some(r=>r.matches),false);
  data.ramps[0].thresholdConflict=true;
  assert.equal((await request(query)).body.operator.facilities['stateline-aux'].motor,'unknown');
  outage=true;
  const levelOnly=await request(query);
  assert.equal(levelOnly.body.elevationFt,3600);
  assert.equal(levelOnly.body.operator.state,'unavailable');
  assert.match(levelOnly.headers['Cache-Control'],/s-maxage=60,/);
  outage=false;
  gaugeDown=true;
  const closure=await request(query);
  assert.equal(closure.code,502);
  assert.equal(closure.headers['Cache-Control'],'no-store');
  assert.ok(pick('paddle',now,closure.body).rows.some(r=>r.access==='closed'));
  gaugeDown=false;
  data.ramps[0].thresholdConflict=false;
  t.mock.timers.setTime(expires-15000);
  const recovered=await request(query);
  assert.equal(recovered.body.operator.state,'reported');
  assert.match(recovered.headers['Cache-Control'],/s-maxage=15, must-revalidate/);
});

test('a reported zero is distinguishable from a failed float request', async t=>{
  let flow = '0';
  t.mock.method(globalThis,'fetch',async url=>url.includes('/alerts/') ? Response.json({features:[]}) : gauge('04174500','00060',flow));
  const q={domain:'river',id:'huron-mi'};
  const legacy=await request({...q,v:'2.1'});
  assert.equal(legacy.code,502);
  assert.equal(legacy.body.cfs,undefined);
  const result=await request({...q,v:'2.2'});
  assert.equal(result.code,200);
  assert.equal(result.headers['Cache-Control'],'no-store');
  assert.equal(result.body.surgePct,null);
  assert.equal(result.body.cfs,0);
  assert.equal(result.body.status,'UNAVAILABLE');
  assert.equal(result.body.alertStatus,'none');
  assert.equal(result.body.floatMins,undefined);
  flow = '0.03';
  assert.equal((await request({...q,v:'2.2'})).body.cfs,0.03);
  flow = ' ';
  const gap = await request({...q,v:'2.2'});
  assert.equal(gap.code,502);
  assert.equal(gap.body.cfs,undefined);
});
