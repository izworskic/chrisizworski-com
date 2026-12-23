'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../public/assets/snow-totals-core');
const now=Date.parse('2026-12-15T18:00:00Z');
const bay={name:'Bay City',lat:43.5901,lon:-83.8884};
const auburn={name:'AUBURN 2NE',lat:43.6252,lon:-84.0188,days:[[0,0],[4,3.8]]};
const packet={dates:['2026-12-14','2026-12-15'],checked:'2026-12-15T17:45:00Z',rows:[auburn]};
const local=(rows)=>C.stationDepth({...packet,rows},bay,now);

test('town ground is the nearest available daily depth within 25 miles, never daily snowfall',()=>{
  const rows=[{...auburn,days:[[0,0],[10,5]],lon:-84.1},auburn,{...auburn,lon:bay.lon,days:[[5,0],[null,9]]}];
  const answer=local(rows);
  assert.equal(answer.reading,4);
  assert.equal(answer.date,'2026-12-15');
  assert.ok(answer.miles>6.9&&answer.miles<7.2);
  assert.equal(C.stationDepth(packet,{lat:46.54,lon:-87.40},now).reading,null);
  assert.equal(C.stationDepth(packet,null,now),null);
});

test('missing, trace and zero are distinct and a station outage cannot turn into bare ground',()=>{
  for(const bad of [false,'','4',null,-1,301,NaN])assert.equal(local([{...auburn,days:[[5,1],[bad,7]]}]).reading,null);
  for(const good of [0,'T',2.5])assert.equal(local([{...auburn,days:[[null,null],[good,8]]}]).reading,good);
  assert.equal(local([{...auburn,lat:null}]).reading,null);
  assert.equal(C.stationDepth(null,bay,now),null);
});
test('invalid, expired, future and previous-day feeds never appear in today’s town answer',()=>{
  for(const checked of ['bad','2026-12-15T15:00:00Z','2026-12-15T18:10:00Z'])
    assert.equal(C.stationDepth({...packet,checked},bay,now),null);
  assert.equal(C.stationDepth({...packet,checked:'2026-12-16T04:55:00Z'},bay,Date.parse('2026-12-16T05:01:00Z')),null);
});
