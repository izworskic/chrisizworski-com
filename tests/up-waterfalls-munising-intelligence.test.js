const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {plan,dayAt,snow,outlook,interpret} = require('../public/assets/up-waterfalls-munising.js');
const {seasonalAccess} = require('../public/assets/up-waterfalls-munising-day.js');
const html=fs.readFileSync('public/upper-peninsula-waterfalls/munising-falls/index.html','utf8');
test('Munising takes the vehicle rule ahead of the time budget, including both boundary days',()=>{
  for(const day of ['2026-12-01','2027-01-03','2027-03-31','2027-04-01','2027-11-30','2027-12-01']){
    assert.deepEqual(plan(day,240,60,'auto').ids,seasonalAccess(day).blocked?['wagner']:['wagner','miners']);
    for(const mode of ['forest','long','pair'])assert.equal(!plan(day,240,60,mode).ids.length,seasonalAccess(day).blocked);
  }
  assert.equal(dayAt(Date.parse('2027-04-01T03:40:00Z')),'2027-03-31');
});
test('The long end of every walk must fit after the visitor reserve',()=>{
  for(const day of ['', '2027-04-31','2027-02-29','2027-06-00']){
    assert.equal(seasonalAccess(day).blocked,true);
    assert.deepEqual(plan(day,120,30,'auto').ids,[]);
  }
  const visit=(total,reserve,style)=>plan('2027-07-10',total,reserve,style).ids;
  assert.deepEqual(visit(120,30,'auto'),['miners']);
  assert.deepEqual(visit(120,60,'auto'),['wagner']);
  assert.deepEqual(visit(240,90,'long'),['chapel']);
  for(const args of [[120,30,'pair'],[240,120,'long'],[120,120,'short'],[240,90,'constructor'],[NaN,60,'short']])assert.deepEqual(visit(...args),[]);
});
const now=Date.parse('2026-12-18T15:30:00Z');
const iso=dt=>new Date(now+dt*3600000).toISOString();
const station={id:10155,name:'MUNISING',lat:46.4121,lon:-86.6625,days:[[0,2],[null,null]]};
const source={checked:iso(-1),dates:['2026-12-17','2026-12-18'],rows:[station]};
test('A measured zero, trace, duplicate station and missing record stay distinct',()=>{
  assert.deepEqual(snow(source,now),{day:'2026-12-17',depth:0});
  const read=x=>snow({...source,rows:[{...station,days:[[null],[x]]}]},now);
  assert.equal(read('T').depth,'T');
  for(const bad of [null,NaN,-2,'',999])assert.equal(read(bad),null);
  assert.equal(snow({...source,rows:[station,station]},now),null);
  assert.equal(snow({...source,rows:[{...station,id:123}]},now),null);
  assert.equal(snow({...source,checked:iso(1)},now),null);
  assert.equal(snow(source,now+26*3600000),null);
});
test('Gaps, wrong sites, stale forecasts and unavailable precipitation cannot imply clear conditions',()=>{
  const periods=[31,35].map((temperature,i)=>({startTime:iso(i-.5),endTime:iso(i+.5),temperature,temperatureUnit:'F',precipProbability:i?null:40}));
  const west={lat:46.4237,lon:-86.6238,updatedAt:iso(-2),periods};
  const read=(patch={},generatedAt=iso(-1))=>outlook({ok:true,generatedAt,weather:{west:{...west,...patch}}},now);
  assert.equal(read().pop,null);
  assert.match(interpret(null,read())[2],/freezing/);
  for(const bad of [{lat:41},{updatedAt:iso(-15)},{periods:periods.slice(1)},{periods:[periods[0],periods[0]]},{periods:[periods[0],{...periods[1],temperatureUnit:'C'}]}])assert.equal(read(bad),null);
  assert.equal(read({},iso(-6)),null);
  assert.match(interpret(null,null)[0],/unavailable/);
});
test('Closure first, only the DNR parking point routes, and the archive is labeled',()=>{
  assert.ok(html.indexOf('The trail is closed')>0&&html.indexOf('The trail is closed')<html.indexOf('id="mu-form"'));
  assert.equal((html.match(/google\.com\/maps\/dir\//g)||[]).length,1);
  assert.match(html,/destination=46\.388944%2C-86\.648995/);
  assert.match(html,/04044755/);
  assert.match(html,/2017–2024/);
  assert.equal((html.match(/class="mu-walk"/g)||[]).length,3);
  assert.ok(html.includes('winter-road-closures.htm'));
});
test('The Pictured Rocks alias uses the site’s existing main-domain rule with the trip query intact',()=>{
  const code=fs.readFileSync('middleware.ts','utf8');
  assert.ok(code.includes("'/upper-peninsula-waterfalls/:path*'"));
  const prefixes=code.split('const PICTURED_ROCKS_MAIN_SITE_PREFIXES = [')[1].split(']')[0];
  assert.ok(prefixes.includes("'/upper-peninsula-waterfalls'"));
  assert.ok(code.includes('host === PICTURED_ROCKS_HOST && isPicturedRocksMainSiteLeak(url.pathname)'));
  assert.ok(code.includes('new URL(`${url.pathname}${url.search}`, PRIMARY_SITE_URL)'));
  assert.ok(html.includes('<link rel="canonical" href="https://chrisizworski.com/upper-peninsula-waterfalls/munising-falls/">'));
});
