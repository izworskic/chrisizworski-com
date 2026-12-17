'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const T = require('../public/assets/garden-tools/tomato-plan.js');
const E = require('../lib/plant-now/index.js');
const b = {spring:'2027-05-09',fall:'2027-10-03'};
const plan = {name:'Stupice',station:'bay-city',start:'2027-06-01',goal:'2027-08-01',days:null};
const run = (change={},bounds=b,trip)=>T.compare({...plan,...change},bounds,trip);
test('every tomato uses exactly the days and type printed in its guide',()=>{
  const html=fs.readFileSync('public/heirloom-tomatoes-michigan/index.html','utf8');
  const cards=[...html.matchAll(/<div class="variety-name">([^<]+)<\/div>\s*<div class="variety-meta"><span>(\d+)(?: to (\d+))? days<\/span><span>[^<]+<\/span><span>([^<]+)/g)];
  assert.equal(cards.length,10);
  assert.deepEqual(cards.map(([,name,a,z,type])=>({name,low:+a,high:+(z||a),type})),T.varieties);
  assert.equal(E.frostOf(E.locate('bay-city').station).fallText,'Oct 3');
  assert.equal(E.frostOf(E.locate('adrian').station).fallText,null);
});
test('count from transplant in both directions, inclusive of a target or trip boundary',()=>{
  const a=run({},b,{start:'2027-07-31',end:'2027-08-07'});
  assert.deepEqual([a.first,a.last,a.latest,a.margin,a.status,a.overlap],['2027-07-23','2027-07-31','2027-06-02',1,'fits',true]);
  const late=run({start:T.add(plan.start,14)});
  assert.deepEqual([late.first,late.last,late.status],['2027-08-06','2027-08-14','late']);
  assert.equal(run({goal:a.last}).status,'fits');
  assert.equal(run({goal:a.first}).status,'close');
  assert.equal(run({},b,{start:'2027-08-01',end:'2027-08-02'}).overlap,false);
  assert.equal(run({days:65}).first,'2027-08-05');
  assert.equal(run({name:'Brandywine (Pink)'}).last,'2027-09-09');
  assert.equal(T.add('2028-02-28',1),'2028-02-29');
  assert.equal(T.add('2027-03-13',2),'2027-03-15');
});
test('unknown and conflicting frost evidence stay separate from calendar fit',()=>{
  assert.equal(run({},{...b,fall:null}).status,'unknown');
  assert.equal(run({start:'2027-04-04'}).status,'spring');
  assert.equal(run({start:'2027-08-04',goal:'2027-10-10'}).status,'frost');
  assert.equal(run({},{...b,fall:'2027-07-31'}).status,'frost');
});
test('plans are distinct by season, station and variety, never store trip dates, reject damaged records',()=>{
  const stations=[{s:'bay-city'},{s:'houghton'}];
  let rows=T.upsert([],{...plan,away:'private',bed:'ignore'});
  assert.deepEqual(rows,[plan]);
  for(const change of [{name:'Green Zebra'},{station:'houghton'},{start:'2028-05-30',goal:'2028-08-15'}])rows=T.upsert(rows,{...plan,...change});
  rows=T.upsert(rows,{...plan,days:64});
  assert.equal(rows.length,4);
  assert.equal(T.read(JSON.stringify(rows),stations)[0].days,64);
  for(const change of [{name:'Unknown'},{days:0},{days:2.5},{start:'2027-02-29'},{goal:'2028-08-01'},{station:'missing'}]) {
    assert.throws(()=>T.read(JSON.stringify([{...plan,...change}]),stations));
  }
  assert.throws(()=>T.read('[bad',stations));
  assert.throws(()=>T.read(JSON.stringify([plan,plan]),stations));
});
test('only explicit ripe picks on the same named tomato count, with separate beds',()=>{
  const st={n:'Bay City'};
  const a={id:'a',crop:T.label(plan,st),guideCropId:'tomatoes',date:'2027-06-03'};
  const snapshot={plantings:[a,{...a,id:'b'},{...a,id:'c',crop:'Other tomato'}],
    entries:[{plantingId:'a',kind:'first-green-harvest',date:'2027-07-01'},
      {plantingId:'a',kind:'first-ripe-harvest',date:'2027-08-06'},
      {plantingId:'a',kind:'first-ripe-harvest',date:'2027-08-01'},
      {plantingId:'b',kind:'harvest-weight',date:'2027-07-24'}]};
  assert.deepEqual(T.journalRows(snapshot,plan,st).map(x=>x.elapsed),[59,null]);
  assert.equal(T.journalRows(snapshot,plan,{n:'Houghton'}).length,0);
});
