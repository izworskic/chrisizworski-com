import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {quoteShipping,optimizeDeliveredOrder} from '../scripts/seed-finder/delivered-order.mjs';
const offer=(id,store,cents,key=store+'-'+cents,extra={})=>({varietyId:id,store,key,cents,count:20,traits:'verified-equivalent',traitsVerified:true,fresh:true,available:true,standardSeedPacket:true,destinationEligible:true,...extra});
const line=(id,options,extra={})=>({id,qty:1,selected:options[0],options,allowAlternatives:true,...extra});
const policy=(store,tiers,extra={})=>({store,status:'tiered',autoApply:true,reviewStatus:'approved',checkedOn:'2026-12-01',region:'contiguous-us',minimumOrderCents:0,priceBasis:'undiscounted-seed-subtotal',source:'https://example.com/shipping',tiers,...extra});
const tier=(minCents,maxCents,shippingCents)=>({minCents,maxCents,shippingCents});
const ctx=(policies,extra={})=>({asOf:'2026-12-01',region:'contiguous-us',policies,...extra});
const get=(r,kind)=>r.plans.find(p=>p.kind===kind)?.plan;
test('free shipping cliff makes a higher priced packet the cheapest delivered basket',()=>{
 const a=line('tomato',[offer('tomato','A',450),offer('tomato','A',550)]);
 const b=line('pepper',[offer('pepper','A',450)]);
 const r=optimizeDeliveredOrder([a,b],ctx([policy('A',[tier(1,999,600),tier(1000,null,0)])]));
 assert.equal(get(r,'lowest-merchandise').merchandise,900);
 assert.equal(get(r,'lowest-merchandise').delivered,1500);
 assert.equal(get(r,'lowest-estimated-delivered').merchandise,1000);
 assert.equal(get(r,'lowest-estimated-delivered').delivered,1000);
 assert.equal(get(r,'best-single-retailer').delivered,1000);
 assert.equal(r.search.exhaustive,true);
});
test('multi-store can require three retailers and cheapest merchandise need not be cheapest delivered',()=>{
 const rows=['a','b','c'].map((id,i)=>line(id,[offer(id,'ABC'[i],200),offer(id,'D',400)]));
 const r=optimizeDeliveredOrder(rows,ctx([], {assumptions:{A:100,B:100,C:100,D:100}}));
 assert.equal(get(r,'lowest-merchandise').merchandise,600);
 assert.equal(get(r,'best-multi-retailer').stores,3);
 assert.equal(get(r,'lowest-estimated-delivered').delivered,900);
 assert.equal(get(r,'best-single-retailer').delivered,1300);
});
test('unknown fees and blocked policies never become free; dated and geographic gates apply',()=>{
 const o=offer('a','A',100);
 const p=policy('A',[tier(1,999,500),tier(1000,null,0)]);
 for(const changed of [{autoApply:false},{reviewStatus:'changed'},{checkedOn:'2026-10-01'},{checkedOn:'2026-12-02'},{minimumOrderCents:null},{priceBasis:'unknown'},{status:'conflict'},{status:'checkout'},{minimumOrderCents:200}]){
   assert.equal(quoteShipping('A',100,[o],ctx([{...p,...changed}])).known,false);
 }
 assert.equal(quoteShipping('A',100,[o],ctx([p],{region:'alaska'})).known,false);
 assert.equal(quoteShipping('A',100,[{...o,destinationEligible:false}],ctx([p])).known,false);
 assert.equal(quoteShipping('A',100,[o],ctx([],{assumptions:{A:0}})).basis,'visitor assumption');
 assert.equal(quoteShipping('A',1000,[o],ctx([p])).cents,0);
 assert.equal(quoteShipping('A',999,[o],ctx([p])).cents,500);
 assert.equal(quoteShipping('A',999,[o],ctx([policy('A',[tier(1000,null,0)])])).known,false);
 const r=optimizeDeliveredOrder([line('a',[o])],ctx([]));
 assert.equal(get(r,'lowest-estimated-delivered'),null);
 assert.match(r.plans[1].proof,/unpriced alternatives/);
});
test('unknown traits, wrong crop identity, expired stock, unapproved swaps and ordered lines excluded',()=>{
 const o=offer('a','A',500);
 const candidates=[o,offer('other','B',1),offer('a','B',2,'unknown',{traitsVerified:false}),offer('a','B',3,'stale',{fresh:false}),offer('a','B',4,'sold',{available:false}),offer('a','B',5,'count',{count:10})];
 const r=optimizeDeliveredOrder([line('a',candidates),line('b',[offer('b','B',1)],{ordered:true})],ctx([]));
 assert.equal(get(r,'lowest-merchandise').merchandise,500);
 assert.equal(optimizeDeliveredOrder([line('a',[o,offer('a','B',1)],{allowAlternatives:false})],ctx([])).plans[0].plan.merchandise,500);
 assert.equal(optimizeDeliveredOrder([line('a',[{...o,fresh:false}])],ctx([])).complete,false);
});
test('bounded search labels incomplete proof and retains exact merchandise answer',()=>{
 const rows=['a','b','c','d'].map(id=>line(id,[offer(id,'A',100),offer(id,'B',200)]));
 const r=optimizeDeliveredOrder(rows,ctx([],{assumptions:{A:10,B:10}}),{maxNodes:2});
 assert.equal(r.search.exhaustive,false);
 assert.equal(r.plans[0].plan.merchandise,400);
 assert.match(r.plans[1].proof,/not proven optimal/);
});
test('research registry is entirely quarantined',()=>{
 const registry=JSON.parse(fs.readFileSync(new URL('../data/seed-finder/shipping-policy-research.json',import.meta.url)));
 assert.equal(registry.policies.length,19);
 for(const p of registry.policies) assert.equal(quoteShipping(p.store,10000,[offer('a',p.store,10000)],ctx(registry.policies)).known,false);
});
test('deterministic small exhaustive oracle agrees across mixed thresholds',()=>{
 let seed=12345;
 function rand(n){seed=(seed*1664525+1013904223)>>>0;return seed%n;}
 for(let t=0;t<60;t++){
   const rows=Array.from({length:4},(_,i)=>{const id='v'+i;return line(id,['A','B','C'].map(s=>offer(id,s,100+rand(600))));});
   const policies=['A','B','C'].map(s=>policy(s,[tier(1,999,100+rand(500)),tier(1000,null,0)]));
   let best=Infinity, single=Infinity,multi=Infinity;
   for(let n=0;n<81;n++){
     let v=n;const sums={};for(const x of rows){const o=x.options[v%3];v=Math.floor(v/3);sums[o.store]=(sums[o.store]||0)+o.cents;}
     let total=0;for(const [s,sub] of Object.entries(sums)){const p=policies.find(p=>p.store===s);total+=sub+(sub>=1000?0:p.tiers[0].shippingCents);}
     best=Math.min(best,total);if(Object.keys(sums).length===1)single=Math.min(single,total);else multi=Math.min(multi,total);
   }
   const r=optimizeDeliveredOrder(rows,ctx(policies));
   assert.equal(get(r,'lowest-estimated-delivered').delivered,best);
   assert.equal(get(r,'best-single-retailer').delivered,single);
   assert.equal(get(r,'best-multi-retailer').delivered,multi);
 }
});
