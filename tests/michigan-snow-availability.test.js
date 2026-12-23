'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../api/michigan-snow-totals.js');
const { fromGeoJSON, fromBulk, week } = require('../lib/michigan-snow-reports.js');
const now = Date.parse('2026-12-19T11:45:10Z');
const csv = [
  'VALID,VALID2,LAT,LON,MAG,WFO,TYPECODE,TYPETEXT,CITY,COUNTY,STATE,SOURCE,REMARK,UGC,UGCNAME,QUALIFIER',
  '202612121400,2026/12/12 14:00,46.55,-87.38,37.0,MQT,N,NON-TSTM WND GST,1 SE Marquette,Marquette,MI,Mesonet,Wind,MIC103,Marquette,M',
  '202612181200,2026/12/18 12:00,46.34,-87.21,5.0,MQT,S,SNOW,2 N Carlshend,Marquette,MI,CoCoRaHS,Observation Site ID: COCOMIMQ34,MIC103,Marquette,M',
].join('\r\n');
const filename = 'attachment; filename=lsr_202612121145_202612191145.csv';
const bulk = () => new Response(csv, {headers:{'Content-Disposition':filename}});
const down = () => new Response('offline', {status:503});
const storm = {features:[{properties:{state:'MI',valid:'2026-12-18T12:00:00Z',city:'2 N Carlshend',county:'Marquette',
  lat:46.34,lon:-87.21,typetext:'SNOW',unit:'inch',magnitude:'5',qualifier:'M',wfo:'MQT',source:'CoCoRaHS'}}]};
const live = () => Response.json(storm);
async function request() {
  const result = {};
  await api({method:'GET',query:{}},{
    setHeader(name, value) {result[name] = value;},
    status(status) {result.status = status; return this;},
    json(body) {result.body = body;},
  });
  return result;
}

function setup(t) {
  const orig = process.env.VERCEL;
  delete process.env.VERCEL;
  t.after(() => { if (orig !== undefined) process.env.VERCEL = orig; else delete process.env.VERCEL; });
  const controls = {primary:live, backup:bulk, alerts:() => Response.json({features:[]}), paths:[], now};
  t.mock.method(Date,'now',()=>controls.now);
  t.mock.method(globalThis,'fetch',async url=>{
    const u = new URL(url);
    if (u.host === 'api.weather.gov') return controls.alerts();
    controls.paths.push(u.pathname);
    if (u.host !== 'mesonet.agron.iastate.edu') throw Error('Unexpected host');
    if (u.pathname === '/geojson/lsr.geojson') return controls.primary();
    if (u.pathname === '/cgi-bin/request/gis/lsr.py') return controls.backup();
    throw Error('Unexpected path');
  });
  return controls;
}

test('primary succeeds without requesting a second feed, including when alerts fail',async t=>{
  const c = setup(t);
  c.alerts = down;
  const {status,body} = await request();
  assert.equal(status,200);
  assert.equal(body.reportSource,'geojson');
  assert.equal(body.windows['24h'].largest.inches,5);
  assert.deepEqual(body.errors,['winter-alerts']);
  assert.deepEqual(c.paths,['/geojson/lsr.geojson']);
});

test('an extra observation in the first query minute cannot invalidate the rolling week', async t=>{
  const c=setup(t);
  const earlier={...storm.features[0].properties,valid:'2026-12-12T11:45:00Z',magnitude:'12'};
  c.primary=()=>Response.json({features:[{properties:earlier}, ...storm.features]});
  c.backup=down;
  const r=await request();
  assert.equal(r.status,200);
  assert.equal(r.body.reportSource,'geojson');
  assert.equal(r.body.reports.length,1);
  assert.equal(r.body.windows['168h'].largest.inches,5);
  assert.equal(c.paths.length,1);
  const atBoundary=Date.parse(earlier.valid);
  assert.equal(fromGeoJSON({features:[{properties:earlier}]},atBoundary,now).length,1);
  assert.throws(()=>fromGeoJSON({features:[{properties:earlier}]},atBoundary+60000,now));
});

test('HTTP errors, timeouts and malformed primary collections use the full dated bulk export',async t=>{
  const c = setup(t);
  for (const fail of [down,()=>{throw Error('timeout');},()=>Response.json({}),()=>Response.json({features:[{}]})]) {
    c.primary = fail;
    const {status,body} = await request();
    assert.equal(status,200);
    assert.equal(body.snapshot,false);
    assert.equal(body.reportSource,'bulk');
    assert.equal(body.generatedAt,'2026-12-19T11:45:00.000Z');
    assert.deepEqual(body.errors,['snow-primary']);
    assert.equal(body.reports.length,1);
    const r = body.windows['24h'].largest;
    assert.equal(r.inches,5);
    assert.equal(r.place,'2 N Carlshend');
    assert.equal(r.measured,true);
    assert.equal(r.reportedAt,'2026-12-18T12:00:00.000Z');
    assert.equal(r.productUrl,null);
    assert.equal(body.windows['168h'].reportCount,1);
  }
});

test('reject stale exports, invalid units, wrong states, malformed amounts and shifted columns',()=>{
  const withTrace = csv+'\n'+csv.split('\n').at(-1).replace(',5.0,',',T,');
  assert.equal(fromBulk(withTrace,filename,now).rows.length,1);
  assert.throws(()=>fromBulk(csv,filename,now+360000));
  assert.throws(()=>fromBulk(csv,filename,now-120000));
  for (const bad of ['', filename.replace('121145','131145'),filename.replace('191145','321145')])
    assert.throws(()=>fromBulk(csv,bad,now));
  for (const bad of ['<html>error</html>',csv.replace(',5.0,',',,'),csv.replace('MI,CoCo','WI,CoCo'),
    csv.replace('181200','182560'),csv.replace('5.0','5foo'),csv.slice(0,-9)])
    assert.throws(()=>fromBulk(bad,filename,now));
  for (const bad of [{state:'OH'},{unit:'cm'},{valid:'2026-12-23T00:00:00Z'},{lat:12},{magnitude:null}])
    assert.throws(()=>fromGeoJSON({features:[{properties:{...storm.features[0].properties,...bad}}]},now-604800000,now));
});

test('real quiet weeks remain distinct from an outage on both routes',async t=>{
  const c = setup(t);
  c.primary = () => Response.json({features:[]});
  let r = await request();
  assert.equal(r.status,200);
  assert.equal(r.body.windows['24h'].reportCount,0);
  assert.ok(!c.paths.some(p=>p.endsWith('lsr.py')));
  c.primary = c.backup = down;
  r = await request();
  assert.equal(r.status,503);
  assert.equal(r.body.ok,false);
  assert.equal(r.body.windows,null);
  assert.deepEqual(r.body.errors,['snow-reports']);
});

test('cached observations preserve their original clock, never replay alerts, and expire even on repeat failure',async t=>{
  const c = setup(t);
  const prev = process.env.RUNTIME_CACHE_DISABLE_BUILD_CACHE;
  t.after(()=>{if(prev === undefined) delete process.env.RUNTIME_CACHE_DISABLE_BUILD_CACHE; else process.env.RUNTIME_CACHE_DISABLE_BUILD_CACHE=prev;});
  process.env.RUNTIME_CACHE_DISABLE_BUILD_CACHE = 'true';
  process.env.VERCEL = '1';
  c.alerts=()=>Response.json({features:[{properties:{event:'Winter Storm Warning'}}]});
  const original = await request();
  assert.equal(original.body.alerts.length,1);
  c.primary = c.backup = down;
  c.alerts=()=>Response.json({features:[]});
  for (const minutes of [10,70,104]) {
    c.now=now+minutes*60000;
    const r = await request();
    assert.equal(r.status,200);
    assert.equal(r.body.snapshot,true);
    assert.deepEqual(r.body.errors,['snow-refresh']);
    assert.equal(r.body.generatedAt,original.body.generatedAt);
    assert.deepEqual(r.body.reports,original.body.reports);
    assert.deepEqual(r.body.alerts,[]);
    assert.equal(r['Cache-Control'],'s-maxage=60');
  }
  c.now=now+105*60000;
  assert.equal((await request()).status,503);
  c.primary=live;
  const fresh=await request();
  assert.equal(fresh.body.snapshot,false);
  assert.equal(fresh.body.generatedAt,new Date(c.now).toISOString());
});

test('future or corrupt snapshots are ineligible even if the backing store returns them',async t=>{
  const c=setup(t);
  c.backup=down;
  for(const saved of [{checked:now+1,rows:[]},{checked:now,rows:[{}]},{checked:now-106*60000,rows:[]}]){
    const get=()=>({...saved,source:'bulk'});
    await assert.rejects(week(now,async()=>{throw Error('down');},{},f=>f({get})));
  }
});
