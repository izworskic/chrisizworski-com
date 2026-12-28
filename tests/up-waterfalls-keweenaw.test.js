const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sun=require('../public/assets/up-waterfalls-adventure.js');
const {assess}=require('../public/assets/up-waterfalls-keweenaw.js');
const db=require('../data/up-waterfalls.json').waterfalls;
const read=path=>fs.readFileSync('public/upper-peninsula-waterfalls/'+path+'index.html','utf8');
const html=read('');
const stops=[...html.matchAll(/data-kw-stop="([^"]+)" data-route="([^"]+)" data-approach="([^"]+)"/g)];
const inputs={day:'2027-07-10',start:'',budget:180};
function evaluate(id,options={},extra={},engine=sun){
  const data=db.find(f=>f.id===id),row=stops.find(r=>r[1]===id);
  return assess({kind:row[3],status:data.status,verified:true,point:{lat:data.lat,lon:data.lng},
    minutes:sun.timeMax(data.minutes),...extra},{...inputs,...options},engine);
}
test('12 distinct Keweenaw points, six approaches and original regional membership',()=>{
  const ids=stops.map(x=>x[1]);
  assert.equal(ids.length,12);assert.equal(new Set(ids).size,12);
  assert.equal(new Set(stops.map(r=>r[2])).size,6);
  assert.equal((html.match(/data-peninsula="Keweenaw Peninsula"/g)||[]).length,12);
  for(const [,id,route,kind] of stops){
    const card=html.split('data-fall data-id="'+id+'"')[1].split('>')[0];
    assert.ok(card.includes('data-region="'+db.find(f=>f.id===id).region+'"'));
    assert.ok(card.includes('data-peninsula="Keweenaw Peninsula" data-kw-kind="'+kind+'"'));
    assert.ok(read(id+'/').includes('href="/upper-peninsula-waterfalls/#kw-'+route+'"'));
    assert.ok(html.includes('id="kw-'+route+'"'));
  }
  assert.match(read('silver-river-falls/'),/noindex/);
});
test('returning from the gorge requires the entire visit, even at the last minute',()=>{
  const upper='upper-hungarian-falls';
  assert.equal(evaluate(upper,{start:'19:30'}).offer,true);
  for(const id of ['middle-hungarian-falls','lower-hungarian-falls'])assert.equal(evaluate(id,{start:'19:30'}).offer,false);
  const {latest}=evaluate(upper);
  const t=ms=>new Intl.DateTimeFormat('en-GB',{timeZone:'America/Detroit',hour:'2-digit',minute:'2-digit'}).format(ms);
  assert.equal(evaluate(upper,{start:t(latest)}).offer,true);
  assert.equal(evaluate(upper,{start:t(latest+60000)}).offer,false);
  assert.equal(evaluate('haven-falls',{budget:30}).offer,false);
  assert.equal(evaluate('haven-falls',{budget:45}).offer,true);
  assert.equal(evaluate('boston-creek-cascades',{budget:60}).offer,false);
  assert.equal(evaluate('boston-creek-cascades',{budget:90}).offer,true);
});
test('access, winter and spring thaw override spare time',()=>{
  for(const [,id,,kind] of stops){
    if(['hold','check','hike'].includes(kind))assert.equal(evaluate(id).offer,false);
    if(kind!=='park')assert.equal(evaluate(id,{day:'2027-01-07'}).offer,false);
    if(kind==='hungarian')for(const d of ['04-30','11-01'])assert.equal(evaluate(id,{day:'2027-'+d}).offer,false);
  }
  assert.equal(evaluate('conglomerate-falls-gratiot',{day:'2027-05-23'}).offer,false);
  assert.equal(evaluate('eagle-river-falls',{day:'2027-01-07'}).message.includes('winter parking'),true);
});
test('missing, invalid and changed evidence cannot produce a timed recommendation',()=>{
  const key='haven-falls';
  for(const option of [{day:''},{day:'2027-02-29'},{start:'bad'},{start:'06:00',day:'2027-01-14'},{start:'23:15'},{budget:999}])
    assert.equal(evaluate(key,option).offer,false);
  for(const extra of [{minutes:null},{status:'restricted'},{status:'closed'},{verified:false},{excluded:true},{point:{lat:0,lon:0}},{kind:'missing'}])
    assert.equal(evaluate(key,{},extra).offer,false);
  assert.equal(evaluate(key,{}, {},null).offer,false);
});
