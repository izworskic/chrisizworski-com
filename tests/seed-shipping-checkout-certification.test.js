import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {assessCheckoutCases} from '../scripts/seed-finder/assess-checkout-certification.mjs';
const asOf='2026-12-01T23:59:00Z';
const registry=JSON.parse(fs.readFileSync(new URL('../data/seed-finder/shipping-policy-research.json',import.meta.url)));
const checkout=JSON.parse(fs.readFileSync(new URL('../data/seed-finder/shipping-checkout-reconciliation.json',import.meta.url)));
test('all real candidate baskets sum exactly but none is a checkout observation',()=>{
 assert.equal(checkout.retailers.length,5);
 const cases=checkout.retailers.flatMap(r=>r.cases);
 assert.equal(cases.length,36);
 assert.equal(cases.filter(c=>c.basketSubtotalCents!==null).length,35);
 for(const c of cases){
   if(c.basketSubtotalCents!==null)assert.equal(c.items.reduce((s,i)=>s+i.unitCents*i.qty,0),c.basketSubtotalCents);
   assert.equal(c.observedShippingCents,null);
 }
 for(const r of checkout.retailers){
   const p=registry.policies.find(x=>x.store===r.store);
   const a=assessCheckoutCases(r,p,asOf);
   assert.equal(a.allObserved,false);
   assert.equal(a.autoApply,false);
   assert.equal(p.autoApply,false);
 }
});
test('exact boundary, wrong rate and incorrect geography cannot pass silently',()=>{
 const policy=registry.policies.find(p=>p.store==='johnnys');
 const c=checkout.retailers.find(r=>r.store==='johnnys').cases.find(c=>c.thresholdCents===20000&&c.side==='equal');
 const e={observedAt:'2026-12-01T23:00:00Z',destinationZip:'48706',standardMethod:true,seedPacketsOnly:true,orderPlaced:false,artifactRef:'synthetic-test-only'};
 const run=(changes)=>assessCheckoutCases({store:'johnnys',cases:[{...c,status:'observed',observedSubtotalCents:20000,observedShippingCents:2350,checkoutEvidence:e,...changes}]},policy,asOf);
 assert.equal(run({}).results[0].status,'matched');
 assert.equal(run({}).autoApply,false);
 assert.equal(run({observedShippingCents:0}).results[0].status,'rate-mismatch');
 assert.equal(run({observedSubtotalCents:20005}).results[0].status,'subtotal-mismatch');
 assert.equal(run({checkoutEvidence:{...e,destinationZip:'99501'}}).results[0].status,'invalid-evidence');
 assert.equal(run({checkoutEvidence:{...e,orderPlaced:true}}).results[0].status,'invalid-evidence');
});
