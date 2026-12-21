import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import handler from '../api/ice-radar.js';
import {catalog,frameFor,passesFor,validScene,radarUrl,imageMask,radarTiming,width,height} from '../public/michigan-ice/radar-core.mjs';
import {WATERS} from '../public/michigan-ice/waters.mjs';

const scenes=JSON.parse(readFileSync(new URL('./fixtures/michigan-ice-radar.json',import.meta.url)));
const [latest,wider,same]=scenes;
const id='saginaw-bay',now=Date.parse('2026-12-19T11:00Z'),hour=3600000;
const packet={checked:now,scenes},frame=frameFor(id);
const feature={type:'Feature',collection:'sentinel-1-rtc',id:latest.id,
  geometry:{type:'Polygon',coordinates:[latest.ring]},assets:{vv:{href:'ignored'}},
  properties:{'sar:instrument_mode':'IW','sar:polarizations':['VV','VH'],platform:'sentinel-1c',
    start_datetime:new Date(latest.start).toISOString(),end_datetime:new Date(latest.end).toISOString(),
    'sat:relative_orbit':48,'sat:orbit_state':'ascending'}};

test('Saginaw combines the latest partial pass, wider pass and matched orbit in that order',()=>{
  const rows=passesFor(id,{checked:now,scenes:[same,wider,latest]},now);
  assert.deepEqual(rows.map(s=>s.id),scenes.map(s=>s.id));
  assert.deepEqual(rows.map(s=>s.count),[7,8,7]);
  assert.deepEqual(rows[0].mask,[true,true,true,true,true,true,false,true]);
  for(const change of [{direction:'descending'},{track:50},{ring:wider.ring}]){
    const other=passesFor(id,{checked:now,scenes:[latest,wider,{...same,...change}]},now);
    assert.deepEqual(other.map(s=>s.id),[latest.id,wider.id]);
  }
  assert.deepEqual(passesFor('houghton-lake',packet,now).map(r=>r.count),[1,1]);
  assert.deepEqual(passesFor('mullett-lake',packet,now),[]);
});
test('nine water-specific frames constrain every marker and the anonymous VV render',()=>{
  const frames=Object.keys(WATERS).map(frameFor).filter(Boolean);
  assert.equal(frames.length,9);
  assert.equal(new Set(frames.map(f=>f.box.join(','))).size,9);
  for(const f of frames){
    for(const {x,y} of f.points)assert.ok(x>=0&&x<width&&y>=0&&y<height);
    const url=new URL(radarUrl(f,latest));
    assert.equal(url.origin,'https://planetarycomputer.microsoft.com');
    assert.equal(url.searchParams.get('item'),latest.id);
    assert.equal(url.searchParams.get('assets'),'vv');
    assert.equal(url.searchParams.get('collection'),'sentinel-1-rtc');
    assert.ok(url.pathname.endsWith('/'+f.box.join(',')+'/720x540.png'));
  }
  assert.equal(frameFor('constructor'),null);
  assert.throws(()=>radarUrl(frame,{id:latest.id+'&token=bad'}));
});
test('the radar mask distinguishes dark pixels, invalid alpha and points outside the scene',()=>{
  const s=passesFor(id,packet,now)[0];
  const rgba=new Uint8ClampedArray(width*height*4);
  assert.ok(imageMask(frame,s,rgba).every(v=>!v));
  for(const {x,y} of frame.points)rgba[(y*width+x)*4+3]=255;
  assert.deepEqual(imageMask(frame,s,rgba),s.mask);
  const {x,y}=frame.points[1];
  rgba[(y*width+x)*4+3]=0;
  assert.equal(imageMask(frame,s,rgba).filter(Boolean).length,6);
  assert.deepEqual(imageMask(frame,s,rgba.slice(4)),[]);
});
test('catalog accepts matching Copernicus scenes only, strips assets and drops bad records',()=>{
  const badProperties=['start_datetime','end_datetime','platform','sar:instrument_mode','sar:polarizations','sat:orbit_state','sat:relative_orbit']
    .map(k=>({...feature,properties:{...feature.properties,[k]:null}}));
  const invalid=[null,...badProperties,{...feature,assets:{}},{...feature,collection:'sentinel-1-grd'},
    {...feature,geometry:{type:'Polygon',coordinates:[latest.ring,latest.ring]}}];
  assert.deepEqual(catalog(invalid,now),{checked:now,scenes:[]});
  assert.deepEqual(catalog([feature,feature,...invalid],now),{checked:now,scenes:[latest]});
  for(const row of [{start:latest.start+1000},{ring:latest.ring.slice(1)},{end:latest.start},
    {ring:[[1,4],[0,1],[1,3],[1,4]]},{id:latest.id+'#x'}])assert.equal(validScene({...latest,...row},now),false);
});
test('expired, future, absent, unsupported and excessively old results stay unknown',()=>{
  for(const data of [null,{}, {unavailable:true},{checked:now-2*hour,scenes},{checked:now+61000,scenes},
    {checked:now,scenes:Array(101).fill(latest)}])assert.deepEqual(passesFor(id,data,now),[]);
  assert.deepEqual(passesFor('other',packet,now),[]);
  assert.deepEqual(passesFor(id,{checked:latest.start,scenes:[latest]},latest.start),[]);
  for(const d of [14,28]){
    const checked=latest.start+d*24*hour;
    assert.deepEqual(passesFor(id,{checked,scenes},checked),[]);
  }
});
test('report timing uses the full acquisition interval and a Michigan date or minute',()=>{
  const when=m=>radarTiming(latest,'2026-12-17',{at:Date.parse('2026-12-17T23:'+m+':00Z')});
  assert.match(when(31),/after your report/);
  assert.match(when(32),/overlaps/);
  assert.match(when(33),/predates/);
  assert.match(radarTiming(latest,'2026-12-17'),/same date/);
  assert.equal(radarTiming(null,'2026-12-17'),'');
  assert.equal(radarTiming(latest,'2026-12-17',{error:true}),'');
});
test('server uses one fixed search, never forwards visitor parameters and fails independently',async t=>{
  const clock=t.mock.method(Date,'now',()=>now);
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({type:'FeatureCollection',features:[feature]}));
  const get=async(method='GET')=>{
    const headers=new Headers();
    return handler({method,url:'/api/ice-radar?report=private'},{
      setHeader:(key,value)=>headers.set(key,value),
      status:status=>({json:data=>Response.json(data,{status,headers})})
    });
  };
  assert.equal((await get('POST')).status,405);
  const [res,concurrent]=await Promise.all([get(),get()]);
  assert.deepEqual(await concurrent.json(),{checked:now,scenes:[latest]});
  assert.deepEqual(await res.json(),{checked:now,scenes:[latest]});
  assert.equal(fetch.mock.callCount(),1);
  assert.match(fetch.mock.calls[0].arguments[0],/^https:\/\/planetarycomputer\.microsoft\.com\/api\/stac\/v1\/search\?collections=sentinel-1-rtc&bbox=[\d.,-]+&limit=100$/);
  assert.match(res.headers.get('Vercel-CDN-Cache-Control'),/1200/);
  for(const response of [new Response('oops'),new Response(null,{status:429}),Response.json({features:[]})]){
    fetch.mock.mockImplementationOnce(async()=>response);
    assert.deepEqual(await (await get()).json(),{unavailable:true});
  }
  clock.mock.mockImplementation(()=>Date.parse('2026-07-10T11:00Z'));
  assert.deepEqual((await (await get()).json()).scenes,[]);
  assert.equal(fetch.mock.callCount(),4);
});
