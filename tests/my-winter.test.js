const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const M=require('../public/assets/my-winter-core');
const share=require('../public/assets/tool-share-v1');
const {applyAdSettings}=require('../lib/adsense-eligibility');
const p=M.towns[0], location={latitude:p.lat,longitude:p.lon};
const now=Date.UTC(2026,11,17,10,20), hour=3600000;
const iso=h=>new Date(now-1200000+h*hour).toISOString();
function data(){return {location,forecastUpdated:iso(-1),hours:Array.from({length:48},(_,h)=>({t:iso(h),tempF:0,snowIn:h<3?1:0}))};}
test('winter town handoff resolves all five pilot names and preserves US ZIP codes',()=>{
  assert.equal(new Set(M.towns.map(p=>p.key)).size,5);
  for(const t of M.towns){assert.equal(M.preset(t.name),t);assert.equal(M.preset(t.key),t);}
  assert.equal(M.resolved({...location,stateCode:'MI',timeZone:p.tz,postcode:'48706'}).key,'48706');
  assert.throws(()=>M.resolved({...location,stateCode:'ON',timeZone:p.tz,place:'London'}));
  for(const q of ['<svg>', '42.1,-87.6','john@example.com','', '123 Fake St', '10001%'])assert.ok(!M.valid(q));
});
test('the correct hour and day are used even across gaps and stale edge responses',()=>{
  const f=data(), [a,b]=M.forecast(f,p,now);
  assert.equal(a.total,3);assert.equal(a.peak.from,Date.parse(iso(0)));assert.equal(b.total,0);
  assert.equal(a.parts[0].temp,0);
  f.hours.shift();assert.equal(M.forecast(f,p,now)[0].total,null);
  assert.equal(M.forecast(f,p,now+hour)[0].total,2);
  f.hours[2].snowIn=null;assert.equal(M.forecast(f,p,now+hour)[0].total,null);
  assert.equal(M.forecast(f,M.towns[1],now),null);
  for(const stamp of [iso(-13),iso(1),'bad'])assert.equal(M.forecast({...f,forecastUpdated:stamp},p,now),null);
  assert.equal(M.inches(.028),'<0.1 in');
});
test('station depth has its own distance, time, units and provenance',()=>{
  const s={name:'Test sensor',unit:'in',distance_miles:6.2,observed_at:iso(-2),value:0,elevation_ft:8230};
  const read=x=>M.depth({location,nohrsc:{depth:{...s,...x}}},p,now);
  assert.equal(read({}).value,0);assert.equal(read({}).ft,8230);
  for (const x of [{value:null},{value:-1},{unit:'mm'},{observed_at:iso(-37)},{observed_at:iso(1)},{distance_miles:26}])assert.equal(read(x),null);
  assert.equal(M.depth({location,nohrsc:{swe:s}},p,now),null);
});
test('share API is reusable and keeps other selections out of public links',async()=>{
  const link=share.url('/my-winter/',{place:'Bay City, MI',day:'2'});
  assert.equal(link,'https://chrisizworski.com/my-winter/#place=Bay+City%2C+MI&day=2');
  assert.equal(share.url('/tools/demo/',{item:'A & B'}),'https://chrisizworski.com/tools/demo/#item=A+%26+B');
  assert.throws(()=>share.url('//evil.test/',{}));
  assert.throws(()=>share.embed('/tools/',{},'test'));
  assert.doesNotMatch(share.embed('/embed/demo/',{item:'town'},'"><script>'),/<script>/);
  const field={focus(){},select(){}};
  assert.equal(await share.copy('copy',field),false); assert.equal(field.value,'copy');
});
test('noindex frame and indexable canonical stay separate under the site ad policy',()=>{
  const widget=fs.readFileSync('public/embed/my-winter/index.html','utf8');
  const page=fs.readFileSync('public/my-winter/index.html','utf8');
  assert.match(widget,/noindex,follow/);
  assert.match(widget,/<main>[\s\S]*<h1[\s\S]*<\/main>/);
  assert.doesNotMatch(applyAdSettings(widget,'/embed/my-winter/'),/adsbygoogle|gtag\(/);
  assert.match(applyAdSettings(page,'/my-winter/'),/adsbygoogle/);
  for(const html of [page,widget])assert.match(html,/rel="canonical" href="https:\/\/chrisizworski.com\/my-winter\/"/);
  for(const x of M.towns)assert.ok(page.includes('#place='+x.key));
});
