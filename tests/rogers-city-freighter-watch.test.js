const test=require('node:test'),assert=require('node:assert/strict'),E=require('../public/rogers-city-freighter-watch/evidence.js');
const now=Date.parse('2026-12-05T16:00:00Z'),seen=new Date(now-60000).toISOString(),v={mmsi:'123456789',name:'Fixture cargo',lat:E.PORT[0],lon:E.PORT[1],seen,source:'aishub',shipType:70,speedKnots:0,course:0,destination:'CALCITE'},p={ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:seen,attribution:[{source:'aishub',credit:'Fixture'}],vessels:[v]};
test('local evidence only; no loading or berth claim',()=>{const a=E.observations(p,now);assert.equal(a.length,1);assert.equal(a[0].local,true);assert.equal(a[0].approach,false);assert.equal(a[0].motion.state,'low-reported-speed');assert.equal(a[0].eta,undefined);});
test('unapproved, stale, future, missing credit and conflict rejected',()=>{assert.equal(E.observations({...p,displayPolicy:'other'},now),null);assert.equal(E.observations({...p,checkedAt:new Date(now-1800001).toISOString()},now),null);assert.deepEqual(E.observations({...p,vessels:[{...v,seen:new Date(now+1000).toISOString()}]},now),[]);assert.deepEqual(E.observations({...p,attribution:[]},now),[]);assert.deepEqual(E.observations({...p,vessels:[v,{...v,lat:v.lat+.001}]},now),[]);assert.deepEqual(E.observations({...p,vessels:[{...v,source:'other'}]},now),[]);});
test('approach requires explicit Calcite destination and fresh aligned motion',()=>{const a={...v,lat:E.PORT[0]+.1,course:180,speedKnots:10};assert.equal(E.observations({...p,vessels:[a]},now)[0].approach,true);for(const edit of [{destination:'ROGERS CITY'},{destination:'CALCITE VIA OTHER'},{course:0},{speedKnots:0},{seen:new Date(now-16*60000).toISOString()},{shipType:60}])assert.deepEqual(E.observations({...p,vessels:[{...a,...edit}]},now),[]);});
test('distinct landmarks and strict destination aliases',()=>{assert.notDeepEqual(E.places[0].point,E.places[1].point);assert.equal(E.destination('PORT CALCITE MI'),true);assert.equal(E.destination('USMI3'),true);assert.equal(E.destination('NOT CALCITE'),false);});

test('towing reports are not mislabeled as cargo or attached barge',()=>{for(const t of [31,32,52]){const r=E.observations({...p,vessels:[{...v,shipType:t}]},now);assert.equal(r[0].kind,'Towing/tug');assert.equal(r[0].barge,undefined);}assert.equal(E.observations(p,now)[0].kind,'Cargo');});

test('distant explicit destination reports do not become approach or port evidence',()=>{const far={...v,lat:42.33,lon:-83,course:180,speedKnots:12},near={...v,lat:E.PORT[0]+.1,course:180,speedKnots:10};assert.deepEqual(E.observations({...p,vessels:[far]},now),[]);const a=E.destinationReports({...p,vessels:[far]},now);assert.equal(a.length,1);assert.equal(a[0].calciteDestination,true);assert.equal(a[0].approach,false);assert.ok(a[0].distance>45);assert.equal(a[0].eta,undefined);assert.deepEqual(E.destinationReports({...p,vessels:[near]},now),[]);assert.deepEqual(E.destinationReports({...p,vessels:[v]},now),[]);assert.deepEqual(E.destinationReports({...p,vessels:[{...far,destination:'OTHER'}]},now),[]);assert.equal(E.destinationReports({...p,displayPolicy:'revoked'},now),null);assert.deepEqual(E.destinationReports({...p,vessels:[{...far,seen:new Date(now-1800001).toISOString()}]},now),[]);});

test('both historical view images have bounded local WebP bytes and complete Creative Commons credit', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const crypto = require('node:crypto');
  const dir = path.resolve(__dirname, '../public/rogers-city-freighter-watch');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const credits = JSON.parse(fs.readFileSync(path.join(dir, 'photo-credits.json'), 'utf8'));
  assert.deepEqual(credits.map(x => x.viewpoint), ['harbor', 'quarry']);
  for (const credit of credits) {
    const bytes = fs.readFileSync(path.join(dir, credit.file));
    assert.ok(bytes.length > 0 && bytes.length <= 80 * 1024);
    assert.equal(bytes.length, credit.assetBytes);
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), credit.assetSha256);
    assert.ok(html.includes('data-source="./'+credit.file+'"'));
    assert.ok(html.includes(credit.source) && html.includes(credit.creator) && html.includes(credit.photographed) && html.includes(credit.license));
    assert.match(credit.alterations, /Resized without cropping.*WebP/);
  }
});
