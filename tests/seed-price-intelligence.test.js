import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,changes} from '../scripts/seed-finder/price-intelligence.mjs';
const index=(date,ok=true,offers=10)=>({generatedAt:date,stores:[{id:'a',ok,offers}],crops:[{crop:'tomato'}]});
const crop=(price=3.5,count=25,stock=true,label='Packet')=>({crop:'tomato',varieties:[{n:'Purple',o:[{s:'a',u:'https://example.com/purple',z:[[label,price,count,stock?1:0]]}]}]});
const before='2026-12-01T00:00:00Z',after='2026-12-08T00:00:00Z';
const snap=(date,c,ok=true,offers=10)=>snapshot(index(date,ok,offers),[c]);
test('price and quantity change keep identity, and sold-out is explicit',()=>{
 const r=changes(snap(before,crop()),snap(after,crop(3,12,false)));
 assert.equal(r.events.length,1);
 assert.deepEqual(r.events[0].fields,['price','seed-count','sold-out']);
 assert.equal(r.events[0].before.priceCents,350);
 assert.equal(r.events[0].after.seedCount,12);
 assert.equal(r.events[0].after.available,false);
});
test('failed or partial source is not a stock change',()=>{
 for(const c of [snap(after,crop(),false,0),snap(after,crop(),true,6)]){
  const r=changes(snap(before,crop()),c);
  assert.equal(r.events[0].type,'unconfirmed-source');
  assert.deepEqual(r.quarantinedStores,['a']);
 }
});
test('large changes and duplicate identities require review',()=>{
 const r=changes(snap(before,crop()),snap(after,crop(35)));
 assert.equal(r.events[0].reviewRequired,true);
 assert.equal(r.alerts[0].type,'large-price-change');
 const c=crop();c.varieties[0].o[0].z.push(['Packet',4,25]);
 const d=changes(snap(before,crop()),snap(after,c));
 assert.equal(d.events[0].type,'ambiguous-identity');
 assert.equal(d.alerts[0].type,'duplicate-packet-identity');
});
test('missing listing is unobserved and a renamed label is not equated',()=>{
 const r=changes(snap(before,crop()),snap(after,crop(3.5,25,true,'25 seeds')));
 assert.deepEqual(r.events.map(e=>e.type),['not-observed','newly-observed']);
 const c=crop();c.varieties=[];
 assert.equal(changes(snap(before,crop()),snap(after,c)).events[0].type,'not-observed');
});
test('unknown count is evidence change, not a proven count reduction',()=>{
 const r=changes(snap(before,crop()),snap(after,crop(3.5,null)));
 assert.deepEqual(r.events[0].fields,['count-evidence']);
});
test('manifest completeness and observation ordering fail closed',()=>{
 assert.throws(()=>snapshot(index(before),[]),/Missing declared crop/);
 assert.throws(()=>changes(snap(before,crop()),snap(before,crop())),/advance/);
});
