// Compare human-reviewed structured policy evidence. Does not fetch or approve pages.
// A failed or changed check never advances the last independently approved timestamp.
const material = ['status','tiers','geography','minimumOrderCents','promotions','source','additionalSources','limitations','region','priceBasis'];
function canonical(v) {
  if(Array.isArray(v))return v.map(canonical);
  if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
  return v??null;
}
export function assessPolicyReview(previous,observations,asOf) {
  if(!Array.isArray(previous)||!Array.isArray(observations)||!Number.isFinite(Date.parse(asOf)))throw Error('Invalid review inputs');
  const oldIds=new Set(previous.map(p=>p.store)), byId=new Map();
  if(oldIds.size!==previous.length)throw Error('Duplicate baseline retailer');
  for(const o of observations){if(!oldIds.has(o.store)||byId.has(o.store))throw Error('Unexpected or duplicate observation');byId.set(o.store,o);}
  return previous.map(p=>{
    const o=byId.get(p.store);
    const changed=[];
    let reason;
    if(!o||o.result!=='verified'||o.checkedOn!==asOf||!o.policy||o.policy.store!==p.store||material.some(k=>Object.hasOwn(p,k)&&!Object.hasOwn(o.policy,k)))reason='missing, failed or incomplete source check';
    else {
      for(const k of material)if(JSON.stringify(canonical(p[k]))!==JSON.stringify(canonical(o.policy[k])))changed.push(k);
      if(changed.length)reason='material policy change';
    }
    // An expiring promotion is material even if the source text has not changed.
    if((p.promotions||[]).some(x=>x.endsInclusive&&x.endsInclusive<asOf&&x.usable===true)){reason=reason||'active promotion expired';changed.push('promotion expiry');}
    if(reason)return {...p,autoApply:false,reviewStatus:'review-required',lastAttemptOn:asOf,reviewReason:reason,changedFields:changed,proposedEvidence:o?.policy??null};
    return {...p,lastAttemptOn:asOf,lastUnchangedCheckOn:asOf};
  });
}
