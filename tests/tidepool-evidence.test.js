'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { coastal } = require('../lib/fieldstate');
const handler = require('../api/fieldstate-live');
const { tideInput } = require('./platform/window-cases.cjs');
const { date, nowMs, forecast } = tideInput();
const spot = coastal.TIDEPOOL_SPOTS.find(s => s.id === 'la-jolla-cove');
const hour = 3600000;
const day = (d = date) => forecast.predictions.map(row => ({ ...row, t:row.t.replace(date,d) }));
const tomorrow = '2026-06-22';
const run = (hourly, time = nowMs, extra = {}) =>
  coastal.analyzeTidepoolSpot(spot, { hourly, station:spot.station, nowMs:time, ...extra });

test('use the site clock even with a missing, old or misleading gauge', () => {
  assert.equal(run(day()).nextWindow.startT, date + ' 11:00');
  assert.equal(run(day(), nowMs + hour + 1).nextWindow.ongoing, true);
  for (const delta of [3*hour,4*hour]) {
    const r = run(day(), nowMs+delta, { observedTime:date+' 10:00', observedFt:0 });
    assert.equal(r.nextWindow, null);
    assert.equal(r.days[0].state,'elapsed');
    assert.equal(r.anomalyFt,null);
  }
  assert.equal(run(day().concat(day(tomorrow)), nowMs+4*hour).nextWindow.date,tomorrow);
});

test('a missing or ambiguous day is unknown, independently of a later intact one', () => {
  for (const bad of [a=>a.splice(12,1),a=>a.push(a[12]),a=>a.reverse(),a=>a[12].t=date+' 12:01',
    a=>a[12].v=' ',a=>a[12].v=null,a=>a[12].v='NaN',a=>a[12].v=false]) {
    const a = day();
    bad(a);
    assert.equal(run(a).nextWindow,null);
    assert.equal(run(a).days[0].state,'unknown');
    const recovery = run(a.concat(day(tomorrow)));
    assert.equal(recovery.days[0].state,'unknown');
    assert.equal(recovery.nextWindow.date,tomorrow);
    assert.ok(run(day()).nextWindow);
  }
  for (const d of ['2026-03-08','2026-11-01']) {
    assert.equal(run(day(d),Date.parse(d+'T17:00Z')).days[0].state,'unknown');
  }
  const split = day();
  split[12].v = '0.80001';
  assert.equal(run(split).days[0].state,'none');
  assert.equal(run(split).nextWindow,null);
  assert.equal(run(day(),nowMs,{station:'8413320'}).nextWindow,null);
});

test('yesterday and past calendar lows stay out, midnight uses local time', () => {
  const hilo = ['09:59','10:00','11:00'].map(t=>({type:'L',t:date+' '+t,v:'0'}));
  assert.equal(run(day(),nowMs,{hilo}).calendar.length,1);
  const r=run(day().concat(day(tomorrow)),Date.parse('2026-06-22T01:00Z'));
  assert.equal(r.days[0].date,date);
  assert.equal(r.nextWindow.date,tomorrow);
  assert.equal(run(day(),Date.parse('2026-06-22T07:00Z')).days[0].state,'unknown');
});

async function request(t, options={}) {
  const urls=[];
  const mock=t.mock.method(global,'fetch',async url=>{
    const q=new URL(url).searchParams;
    urls.push(q);
    const key=q.get('interval') || q.get('product');
    if (options.reject===key) throw Error('offline');
    const data=key==='h' ? {predictions:day().concat(day(tomorrow))} : key==='hilo' ? {predictions:[]} :
      {metadata:{id:'9410230'},data:[{t:date+' 10:00',v:'0',q:'p',f:'0,0,0,0'}]};
    return {ok:true,json:async()=>options[key]??data};
  });
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(b){this.data=b;}};
  try { await handler({query:{domain:'tidepool',id:options.id??spot.id,v:options.version??'2.3'}},res); }
  finally { mock.mock.restore(); }
  return {...res,urls};
}

test('actual gateway scopes the station, dates and TTL, accepts zero and isolates optional outages',async t=>{
  t.mock.timers.enable({apis:['Date'],now:nowMs});
  const wrong=await request(t,{id:'missing'});
  assert.equal(wrong.code,400);
  assert.equal(wrong.urls.length,0);
  const good=await request(t);
  assert.equal(good.code,200);
  assert.equal(good.urls.length,4);
  assert.ok(good.urls.every(q=>q.get('station')===spot.station));
  assert.equal(good.urls.find(q=>q.get('interval')==='h').get('begin_date'),'20260621');
  assert.doesNotMatch(good.headers['Cache-Control'],/stale-while/);
  assert.equal(good.data.observedFt,0);
  assert.equal(good.data.anomalyFt,-3);
  assert.equal(good.data.nextWindow.startT,date+' 11:00');
  for (const which of ['water_level','water_temperature','hilo']) {
    const partial=await request(t,{reject:which});
    assert.equal(partial.code,200);
    assert.ok(partial.data.nextWindow);
    if(which==='water_level') assert.equal(partial.data.anomalyFt,null);
  }
  assert.equal((await request(t,{reject:'h'})).code,502);
  assert.equal((await request(t,{h:{metadata:{id:'8413320'},predictions:day()}})).code,502);
  assert.equal((await request(t)).code,200);
});

test('gauge values require fresh matched station, time, flags and numeric data',async t=>{
  t.mock.timers.enable({apis:['Date'],now:nowMs});
  for (const [id,change] of [['8413320',{}],[undefined,{}],['9410230',{t:date+' 10:01'}],
    ['9410230',{t:date+' 09:41'}],['9410230',{v:''}],['9410230',{f:'0,1,0,0'}],
    ['9410230',{t:'invalid'}],['9410230',{q:'x'}]]) {
    const r=await request(t,{water_level:{metadata:{id},data:[{t:date+' 10:00',v:'0',f:'0,0,0,0',q:'p',...change}]}});
    assert.equal(r.data.observedFt,null);
    assert.equal(r.data.anomalyFt,null);
    assert.equal(r.data.nextWindow.minPredFt,0);
  }
  const r=await request(t,{water_level:{metadata:{id:'9410230'},data:[{t:date+' 09:45',v:'2.1',q:'p',f:'0,0,0,0'}]}});
  assert.equal(r.data.observedFt,2.1);
  assert.equal(r.data.anomalyFt,null); // No prediction at :45
  assert.match(r.headers['Cache-Control'],/s-maxage=180\b/);
});

test('disabled reader and retired scripts withhold claims without contacting NOAA',async t=>{
  const retired=await request(t,{version:'2.1'});
  assert.equal(retired.code,409);
  assert.equal(retired.urls.length,0);
  const previous=process.env.TIDEPOOL_WINDOWS;
  try {
    process.env.TIDEPOOL_WINDOWS='off';
    const disabled=await request(t);
    assert.equal(disabled.code,503);
    assert.equal(disabled.urls.length,0);
  } finally {
    if(previous===undefined) delete process.env.TIDEPOOL_WINDOWS;
    else process.env.TIDEPOOL_WINDOWS=previous;
  }
});

test('the selector binds every spot to its intended station, with no substitute station',()=>{
  const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/tidepool-minus-tide-finder/index.html'),'utf8');
  const options=[...html.matchAll(/<option value="([^"]+)" data-station="(\d+)"/g)].map(m=>[m[1],m[2]]);
  assert.deepEqual(options.sort(),coastal.TIDEPOOL_SPOTS.map(s=>[s.id,s.station]).sort());
  assert.equal(run(day(),nowMs,{checkedMs:nowMs-600000}).nextWindow,null);
  assert.equal(run(day(),nowMs,{checkedMs:nowMs+1}).nextWindow,null);
});
