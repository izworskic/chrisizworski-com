'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dates, instant, classify, alternative } = require('../public/assets/duluth-visit');
const now = Date.parse('2026-12-17T17:00Z'), min = 60000;
const iso = n=>new Date(now+n*min).toISOString();
const ship = (n,id='A')=>({mmsi:id,seen:iso(-2),window:{start:iso(n),midpoint:iso(n+5),end:iso(n+10)}});
const run = (n,trip,by)=>classify(ship(n),now,trip,by == null ? null : now+by*min);

test('the same Duluth passage can fit, partly overlap, or fall after the visit',()=>{
  for (const [n,trip,by,kind] of [[15,5,35,'full'],[15,30,35,'late'],[40,30,55,'full'],[40,30,35,'early'],
    [40,30,45,'partial'],[15,5,17,'partial'],[15,16,35,'partial'],[15,0,25,'full'],[15,15,25,'full'],
    [15,5,15,'early'],[15,25,40,'late'],[15,20,20,'no-time'],[15,1,0,'expired'],
    [15,5,null,'open'],[15,30,null,'late'],[40,30,null,'open'],[15,5,15.5,'tight']]) {
    assert.equal(run(n,trip,by).kind,kind,[n,trip,by].join('/'));
  }
  const p=run(40,30,45);
  assert.equal(p.to-p.from,5*min);
  assert.equal(p.leave,now+10*min);
  assert.equal(run(40,30,35).leave,now+10*min);
});
test('do not project an old, implausible or malformed passage',()=>{
  for (const s of [null,{},ship(-6),{...ship(15),seen:iso(-16)},{...ship(15),seen:iso(1)},
    {...ship(15),window:{...ship(15).window,end:iso(14)}}]) assert.equal(classify(s,now,5,null).kind,'unknown');
  for(const t of [-1,721,12.4,NaN,null])assert.equal(run(12,t,30).kind,'invalid');
});
test('the clock is Duluth local, including midnight, spring gaps and autumn repeats',()=>{
  assert.deepEqual(dates(Date.parse('2027-01-01T04:30Z')),['2026-12-31','2027-01-01']);
  assert.equal(instant('2026-12-17','11:35'),now+35*min);
  assert.equal(instant('2026-07-01','10:00'),Date.parse('2026-07-01T15:00Z'));
  for (const [d,t] of [['2026-03-08','02:15'],['2026-11-01','01:20'],['2026-02-30','10:00'],['2026-12-17','24:00']])
    assert.equal(instant(d,t),null);
});
test('use an actually reachable ship, prefer complete coverage and never extend the stay',()=>{
  const a=ship(15), b=ship(26,'B'), c=ship(40,'C'), stale={...ship(33,'D'),seen:iso(-20)};
  const best=by=>alternative([a,stale,b,c],a,now,30,now+by*min);
  assert.equal(best(60).ship.mmsi,'C');
  assert.equal(best(39).ship.mmsi,'B');
  assert.equal(best(30),null);
  assert.equal(alternative([a,stale],a,now,5,null),null);
});
