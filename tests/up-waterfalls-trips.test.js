const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const access=require('../public/assets/up-waterfalls-trip-access.js');
const {compare,half}=require('../public/assets/up-waterfalls-spring.js');
const summer='2027-07-12',winter='2027-01-12';
const slugs=['miners-falls','chapel-falls','laughing-whitefish-falls'];
const read=f=>fs.readFileSync(f,'utf8');
const base='public/upper-peninsula-waterfalls/';
const map=read(base+'index.html');
const data=JSON.parse(read('data/up-waterfalls.json')).waterfalls;
test('agency approach, aerial evidence and embedded lot coordinates agree across all three entrances',()=>{
  for(const id of slugs){
    const row=data.find(f=>f.id===id),loc=row.parkingLocation;
    const tag=map.split('data-fall data-id="'+id+'"')[1].split('>')[0];
    const d={id,lat:row.lat,lng:row.lng,status:row.status,arrivalVerified:'verified',parkingLat:loc.lat,parkingLng:loc.lng,parkingSource:loc.source};
    assert.ok(access.matches(d));
    assert.ok(tag.includes('data-parking-lat="'+loc.lat+'" data-parking-lng="'+loc.lng+'" data-parking-source="'+loc.source+'"'));
    assert.ok(tag.includes('data-arrival-verified="verified"'));
    assert.equal(new URL(loc.imagery).hostname,'imagery.nationalmap.gov');
    assert.ok(read(base+id+'/index.html').includes('data-lot-guide="'+id+'"'));
    for(const change of [{parkingLat:row.lat,parkingLng:row.lng},{status:'closed'},{arrivalVerified:'pending'},
      {parkingSource:'https://www.nps.gov/places/other.htm'},{parkingSource:loc.source+'?other=1'},{parkingLng:0}]){
      assert.equal(access.matches({...d,...change}),false);
    }
    assert.equal(new URL(access.destination(id,summer)).searchParams.get('destination'),[loc.lat,loc.lng].join(','));
  }
});
test('seasonal directions stay withheld unless both date and destination qualify',()=>{
  for(const id of slugs){
    for(const day of [winter,'2027-04-22','2027-05-31','2027-10-01','2027-12-01','2027-06-31','',null]){
      assert.equal(access.destination(id,day),'');
    }
    for(const day of ['2027-06-01','2027-09-30'])assert.ok(access.destination(id,day));
  }
  assert.equal(access.destination('munising-falls',summer),'');
  assert.equal(access.destination('constructor',summer),'');
  assert.match(access.policy('miners-falls',summer).note,/32 feet/);
  assert.match(access.policy('chapel-falls',summer).note,/9 a.m./);
  assert.match(access.policy('laughing-whitefish-falls',winter).note,/unplowed/);
});
test('Munising pair uses the same approved points as the map and makes a round trip',()=>{
  const ids=['wagner','miners'];
  const q=new URL(access.muTrip(ids,summer)).searchParams;
  const refs=['wagner-falls','miners-falls'].map(k=>data.find(x=>x.id===k).parkingLocation);
  assert.deepEqual(q.get('waypoints').split('|'),refs.map(r=>r.lat+','+r.lng));
  assert.equal(q.get('origin'),q.get('destination'));
  assert.equal(access.muTrip(ids,winter),'');
  assert.equal(access.muTrip(['wagner','unknown'],summer),'');
  assert.equal(access.muTrip(['chapel'],summer),access.destination('chapel-falls',summer));
});
test('spring comparisons match years, reverse correctly and distinguish equal windows',()=>{
  const a='2027-04-17',b='2027-06-12';
  const x=compare('04044755',a,b);
  assert.equal(x.n,8);assert.equal(x.wins,8);assert.equal(x.values[0],109.3);
  for(const code of ['04044755','04033000','04031000']){
    const left=compare(code,a,b),right=compare(code,b,a);
    assert.deepEqual(left.values,right.values.slice().reverse());
    assert.equal(left.wins,right.losses);
    const same=compare(code,a,'2027-04-29');
    assert.equal(same.wins+same.losses,0);
  }
  assert.equal(compare('04044755',a,'2027-04-31'),null);
  assert.equal(compare('04032150',a,b),null);
  assert.equal(half('2027-07-01'),-1);
  assert.equal(half('2027-05-15'),2);assert.equal(half('2027-05-16'),3);
});
test('do not compare sparse or non-overlapping half months',()=>{
  const rows=['04-01','04-16','05-01','05-16','06-01','06-16'].map(md=>'2027-'+md);
  for(const code of ['04044755','04033000','04031000'])for(const a of rows)for(const b of rows){
    const pair=compare(code,a,b);
    if(pair.n<8){assert.equal(pair.short,true);assert.equal(pair.values,undefined);}
    else assert.ok(pair.values.every(v=>Number.isFinite(v)&&v>0));
  }
});
