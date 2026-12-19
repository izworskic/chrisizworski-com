'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { CROSSINGS, chargeFor, buildSnapshot } = require('../lib/nyc-crossing/engine');
const peak = '2026-12-21T08:00';
const price = (id, payment='ny-ezpass', travelAt=peak, type='car', destinationZone=true) =>
  chargeFor(CROSSINGS.find(c=>c.id===id),{vehicle:{type},payment,travelAt,destinationZone});

// MTA, Central Business District toll schedule, phase 1, table A, classes 1 and 5.
test('East River tunnel credits are half the Hudson credit and appear only once', () => {
  for(const id of ['queens-midtown','hugh-carey']){
    const c=price(id);
    assert.deepEqual([c.toll,c.zoneBase,c.credit,c.zone,c.total],[746,900,150,750,1496]);
    assert.equal(price(id,'ny-ezpass',peak,'motorcycle').credit,75);
    assert.equal(price(id,'ny-ezpass','2026-12-21T21:00').total,971);
    assert.equal(price(id,'mail').total,2553);
    assert.equal(price(id,'nj-ezpass').total,1953);
    assert.equal(price(id,'other-ezpass').total,1953);
  }
  for(const id of ['lincoln','holland']){
    assert.equal(price(id,'nj-ezpass').total,2279);
    assert.equal(price(id,'other-ezpass').total,2930);
    assert.equal(price(id,'mail').total,3680);
    assert.equal(price(id,'ny-ezpass',peak,'motorcycle').credit,150);
  }
  for(const {id} of CROSSINGS){
    for(const payment of ['ny-ezpass','nj-ezpass','other-ezpass','mail']){
      for(const type of ['car','motorcycle']){
        for(const when of [peak,'2026-12-21T22:00','2027-01-04T12:00']){
          const c=price(id,payment,when,type);
          assert.equal(c.lines.reduce((n,l)=>n+l.cents,0),c.total);
        }
      }
    }
  }
});

test('compare the same first entry or just the two crossing tolls', () => {
  assert.equal(price('queens-midtown').total-price('queensboro').total,596);
  assert.equal(price('gwb').total-price('lincoln').total,300);
  assert.equal(price('gwb','nj-ezpass',peak,'car',false).total,1679);
  for(const id of ['gwb','rfk','verrazzano']){
    assert.equal(price(id).zone,900);
    assert.equal(price(id,'ny-ezpass',peak,'car',false).zone,0);
  }
  for(const id of ['brooklyn','manhattan','williamsburg','queensboro']){
    assert.equal(price(id,'other-ezpass').total,900);
    assert.equal(price(id,'ny-ezpass',peak,'car',false).total,0);
  }
  assert.equal(price('lincoln','ny-ezpass',peak,'small-commercial').total,null);
  assert.equal(price('queensboro','ny-ezpass',peak,'bus').total,null);
  assert.equal(price('lincoln','ny-ezpass','2028-01-06T08:00').total,null);
});

// PANYNJ 2027 toll chart, NY-bound classes 1 and 11. Check UTC and NY wall clocks.
test('Port Authority rates switch at 12:01 a.m. ET January 3, 2027, separately from zone hours',()=>{
  for(const id of ['lincoln','holland','gwb']){
    assert.equal(price(id,'nj-ezpass','2027-01-03T00:00').toll,1479);
    assert.equal(price(id,'nj-ezpass','2027-01-03T00:01').toll,1617);
    assert.equal(price(id,'ny-ezpass','2027-01-03T05:00:59Z').toll,1479);
    assert.equal(price(id,'ny-ezpass','2027-01-03T05:01:00Z').toll,1617);
    assert.equal(price(id,'ny-ezpass','2027-01-03T10:59').toll,1617);
    assert.equal(price(id,'ny-ezpass','2027-01-03T11:00').toll,1767);
    assert.equal(price(id,'mail','2027-01-03T11:00').toll,2442);
    assert.equal(price(id,'nj-ezpass','2027-01-03T11:00','motorcycle').toll,1667);
    assert.equal(price(id,'ny-ezpass','2027-01-03T10:00','motorcycle').toll,1517);
  }
  const snap=buildSnapshot({travelAt:'2027-01-04T08:00',payment:'nj-ezpass',destinationZone:true});
  assert.equal(snap.routes.find(c=>c.id==='lincoln').cost.total,2367);
  assert.equal(snap.routes.find(c=>c.id==='gwb').cost.total,2667);
  assert.equal(snap.fastest,null);
});

test('crawlable comparison has the correct prices, route exceptions and direct NJ link',()=>{
  const html=fs.readFileSync('public/nyc-crossing/index.html','utf8');
  assert.match(html,/Queensboro Bridge \$9\.00 vs\. Queens–Midtown Tunnel \$14\.96/);
  assert.match(html,/saves \$5\.96/);
  assert.match(html,/\$22\.79.*\$25\.79/);
  for(const text of ['62nd Street','Pearl Street','Trinity Place','2027-tolls.html','document/138931','id="from-nj"'])assert.ok(html.includes(text),text);
  assert.match(fs.readFileSync('public/nj-turnpike-parkway-tolls/index.html','utf8'),/href="\/nyc-crossing\/#from-nj"/);
});

test('only the duplicate NYC calculator on the Pictured Rocks host redirects to the main calculator',async()=>{
  const {stripTypeScriptTypes}=require('node:module');
  const source=stripTypeScriptTypes(fs.readFileSync('middleware.ts','utf8'));
  const {default:middleware,config}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const host='https://picturedrocks.chrisizworski.com';
  for(const path of ['/nyc-crossing','/nyc-crossing/','/nyc-crossing/index.html']){
    assert.ok(config.matcher.includes(path));
    const response=await middleware(new Request(host+path+'?via=nj'));
    assert.equal(response.status,308);
    assert.equal(response.headers.get('location'),'https://chrisizworski.com/nyc-crossing/?via=nj');
    assert.equal(await middleware(new Request('https://chrisizworski.com'+path)),undefined);
  }
  for(const path of ['/nyc-bridges/','/nyc-crossing/other','/api/nyc-crossing']){
    assert.equal(await middleware(new Request(host+path)),undefined);
  }
});
