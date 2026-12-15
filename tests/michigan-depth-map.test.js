'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const depth=require('../api/michigan-snow-depth');
const {reading,daysAt,stations}=depth._test;
const fs=require('node:fs');
const example={meta:{uid:42,state:'MI',ll:[-84.1,43.62],name:'AUBURN 2NE'},data:[['0','0.0'],['4','3.8']]};

test('Station calendar changes at Detroit midnight even over the DST transitions',()=>{
  assert.deepEqual(daysAt(new Date('2026-12-15T04:55:00Z')),['2026-12-13','2026-12-14']);
  assert.deepEqual(daysAt(new Date('2026-12-15T05:00:00Z')),['2026-12-14','2026-12-15']);
  assert.deepEqual(daysAt(new Date('2026-03-09T04:15:00Z')),['2026-03-08','2026-03-09']);
  assert.deepEqual(daysAt(new Date('2026-11-02T04:45:00Z')),['2026-10-31','2026-11-01']);
});
test('Daily snowfall, measured ground depth, trace and unavailable are distinct',()=>{
  for(const value of ['',false,true,null,'M','0A','-1','1e2','999','  ',['1']])assert.equal(reading(value),null);
  assert.deepEqual(stations({data:[example,example]}).map(r=>r.days),[[[0,0],[4,3.8]]]);
  assert.deepEqual(stations({data:[{...example,data:[['T','M'],['M','2.8']]}]})[0].days,[['T',null],[null,2.8]]);
  assert.equal(stations({data:[{...example,data:[['M','8'],['M','4']]}]}).length,0);
  assert.equal(stations({data:[{...example,data:[['4','3.8']]}]}).length,0);
  for(const extra of [{ll:[-84,null]},{state:'OH'},{ll:[43,-85]},{uid:null},{name:''}])
    assert.equal(stations({data:[{...example,meta:{...example.meta,...extra}}]}).length,0);
  assert.throws(()=>stations({error:'unavailable'}));
});
function output(){
  return {headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.code=s;return this},json(d){this.data=d}};
}
test('All visitors use a single fixed Michigan query with no per-user upstream data', async t=>{
  const urls=[];
  t.mock.method(global,'fetch',async url=>{
    urls.push(url);
    return {ok:true,json:async()=>({data:[example]})};
  });
  const res=output();
  await depth({method:'GET',query:{lat:12,lon:15,town:'test'}},res);
  assert.equal(res.code,200);
  assert.equal(urls.length,1);
  const url=new URL(urls[0]);
  assert.equal(url.origin,'https://data.rcc-acis.org');
  const params=JSON.parse(url.searchParams.get('params'));
  assert.deepEqual(params.elems,['snwd','snow']);
  assert.equal(params.state,'MI');
  assert.equal(params.town,undefined);
  assert.match(res.headers['Cache-Control'],/s-maxage=1800/);
  assert.deepEqual(res.data.rows[0].days[1],[4,3.8]);
  await depth({method:'POST'},res);
  assert.equal(res.code,405);
  assert.equal(urls.length,1);
});
test('Station feed failure stays unavailable and permits retry',async t=>{
  t.mock.method(global,'fetch',async()=>({ok:false,status:503}));
  const res=output();
  await depth({method:'GET'},res);
  assert.equal(res.code,503);
  assert.equal(res.data.rows,undefined);
});
test('Depth can be checked without running the trip finder and has an accessible station list',()=>{
  const html=fs.readFileSync('public/michigan-snow-depth/index.html','utf8');
  assert.ok(html.indexOf('id="sdMap"')>0 && html.indexOf('id="sdMap"')<html.indexOf('id="goodSnowForm"'));
  assert.match(html,/id="sdList"/);
  assert.match(html,/id="sdToday"/);
  assert.match(html,/id="sdPrevious"/);
  const js=fs.readFileSync('public/assets/michigan-depth-map.js','utf8');
  assert.doesNotMatch(js,/\.innerHTML|\.submit\(|\.requestSubmit\(/);
  assert.match(js,/gtag\('event','snow_depth_action',\{action\}\)/);
});
