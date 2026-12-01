import test from 'node:test';
import assert from 'node:assert/strict';
import {assessPolicyReview} from '../scripts/seed-finder/review-shipping-policy.mjs';
const p={store:'A',status:'flat',tiers:[{minCents:1,maxCents:null,shippingCents:300}],checkedOn:'2026-12-01',autoApply:true,reviewStatus:'approved',source:'https://example.com',promotions:[]};
const date='2026-12-08';
const observe=policy=>({store:'A',checkedOn:date,result:'verified',policy});
test('material changes and unsuccessful checks revoke application without refreshing approval date',()=>{
 for(const obs of [[],[{store:'A',checkedOn:date,result:'unreachable'}],[observe({...p,tiers:[{minCents:1,maxCents:null,shippingCents:400}]})]]){
  const x=assessPolicyReview([p],obs,date)[0];
  assert.equal(x.autoApply,false);assert.equal(x.reviewStatus,'review-required');assert.equal(x.checkedOn,p.checkedOn);
 }
});
test('unchanged evidence cannot promote a quarantined rate or silently refresh approval',()=>{
 const held={...p,autoApply:false,reviewStatus:'review-required'};
 const x=assessPolicyReview([held],[observe(held)],date)[0];
 assert.equal(x.autoApply,false);assert.equal(x.reviewStatus,'review-required');assert.equal(x.checkedOn,p.checkedOn);assert.equal(x.lastUnchangedCheckOn,date);
});
test('expiry requires review even without source change',()=>{
 const active={...p,promotions:[{usable:true,endsInclusive:'2026-12-07'}]};
 const x=assessPolicyReview([active],[observe(active)],date)[0];
 assert.equal(x.autoApply,false);assert.equal(x.reviewReason,'active promotion expired');
});
