'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const ski=require('../public/assets/snow-ski-places');
const core=require('../public/assets/snow-totals-core');
const places=require('../public/assets/michigan-places.json').places;
const check=name=>ski.options(core.findTown(name,[],places).place,places);
test('the snow lookup can open a particular hill and Nordic trail without a snowfall observation',()=>{
  assert.deepEqual(check('Gaylord').map(r=>r.url),['/michigan-ski-hills/?hill=treetops#myHills','https://xcski.chrisizworski.com/trails/aspen/']);
  assert.equal(check('Grayling')[1].name,'Hanson Hills Recreation Area');
  assert.equal(check('Marquette')[0].name,'Marquette Mountain');
  for(const row of check('Marquette'))assert.ok(row.miles>0 && row.miles<6);
});
test('do not locate ambiguous towns, counties, unsupported places or remote destinations',()=>{
  for(const name of ['Bear Lake','Marquette County','Unknown Town','Bay City'])assert.deepEqual(check(name),[]);
  assert.deepEqual(ski.options({lat:NaN,lon:-84}),[]);
  assert.deepEqual(ski.options(null),[]);
});
test('ski destinations use real inventory and fixed, distinct route IDs',()=>{
  const resorts=require('../lib/michigan-ski/resorts').RESORTS;
  assert.deepEqual(ski.downhill,resorts.filter(t=>t.slug!=='garland-lodge').map(t=>[t.slug,t.name,t.lat,t.lon]));
  assert.equal(ski.nordic.length,61);
  for(const list of [ski.nordic,ski.downhill]){
    assert.equal(new Set(list.map(x=>x[0])).size,list.length);
    for(const [id,name,lat,lon] of list){
      assert.match(id,/^[a-z0-9-]+$/);assert.ok(name && lat>41 && lat<49 && lon>-91 && lon< -82);
    }
  }
});
