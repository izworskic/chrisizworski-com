import test from 'node:test';
import assert from 'node:assert/strict';
import {optimizeSeedOrder} from '../scripts/seed-finder/optimize-order.mjs';
const offer=(store,cents,count=20,traits='organic:false|hybrid:false|heirloom:true')=>({store,key:store+'-'+cents+'-'+count,cents,count,traits,fresh:true,available:true});
const a=offer('A',300),b=offer('B',350),c=offer('A',500),d=offer('B',200);
const rows=[{id:'tomato',qty:2,selected:a,options:[a,b,offer('B',1,10),{...offer('C',1),available:false}]},{id:'pepper',qty:1,selected:d,options:[c,d]}];
test('seed subtotal and consolidation are distinct decisions',()=>{
 const r=optimizeSeedOrder(rows,{A:500,B:500});
 assert.equal(r.plans[0].plan.subtotal,800);
 assert.equal(r.plans[1].plan.subtotal,900);
 assert.equal(r.plans[2].plan.subtotal,800);
 assert.equal(r.plans[3].plan.estimatedTotal,1400);
});
test('unknown shipping is not zero; incomplete baskets are withheld',()=>{
 assert.equal(optimizeSeedOrder(rows,{}).plans[3].plan,null);
 const r=optimizeSeedOrder([{...rows[0],selected:{...a,fresh:false}}]);
 assert.equal(r.complete,false);
 assert.equal(r.plans.length,0);
});
test('unknown count cannot justify substitution; ordered items excluded',()=>{
 const unknown=offer('A',300,null);
 assert.equal(optimizeSeedOrder([{id:'x',qty:1,selected:unknown,options:[unknown,offer('B',1,null)]}]).plans[0].plan.subtotal,300);
 assert.equal(optimizeSeedOrder([{...rows[0],ordered:true}]).plans.length,0);
});
test('declared trait mismatch is excluded',()=>{
 const cheaper=offer('C',1,20,'organic:true|hybrid:true');
 const r=optimizeSeedOrder([{...rows[0],options:[a,cheaper]}]);
 assert.equal(r.plans[0].plan.subtotal,600);
});
