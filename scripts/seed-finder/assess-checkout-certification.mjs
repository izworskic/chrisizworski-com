// Research-only checkout reconciliation. This module cannot enable a production policy.
const validDate=d=>typeof d==='string'&&Number.isFinite(Date.parse(d));
const cents=n=>Number.isSafeInteger(n)&&n>=0;
export function assessCheckoutCases(record,policy,asOf){
  if(record.store!==policy.store||!validDate(asOf)||!Array.isArray(record.cases)||!record.cases.length)throw Error('Invalid certification inputs');
  const results=record.cases.map(c=>{
    const e=c.checkoutEvidence;
    if(!e||c.status!=='observed'||!cents(c.observedShippingCents)||!cents(c.observedSubtotalCents))return {id:c.id,status:'unverified'};
    if(!validDate(e.observedAt)||Date.parse(e.observedAt)>Date.parse(asOf)||Date.parse(asOf)-Date.parse(e.observedAt)>7*86400000||e.destinationZip!=='48706'||e.standardMethod!==true||e.seedPacketsOnly!==true||e.orderPlaced!==false||typeof e.artifactRef!=='string'||!e.artifactRef.trim())return {id:c.id,status:'invalid-evidence'};
    if(!cents(c.basketSubtotalCents)||c.observedSubtotalCents!==c.basketSubtotalCents)return {id:c.id,status:'subtotal-mismatch'};
    const n=c.observedSubtotalCents,t=c.thresholdCents;
    if(c.side==='equal'&&n!==t||c.side==='below'&&!(n<t)||c.side==='above'&&!(n>t))return {id:c.id,status:'boundary-mismatch'};
    const rates=policy.tiers.filter(x=>n>=x.minCents&&(x.maxCents===null||n<=x.maxCents));
    if(rates.length!==1)return {id:c.id,status:'checkout-only-observation'};
    return {id:c.id,status:rates[0].shippingCents===c.observedShippingCents?'matched':'rate-mismatch'};
  });
  // Checkout-only observations do not establish a general rate. They can be
  // reviewed as such but may never be converted to a free or flat shipping tier.
  const allObserved=results.every(x=>['matched','checkout-only-observation'].includes(x.status));
  return {store:record.store,allObserved,results,scope:'Michigan ZIP 48706 only',independentReviewRequired:true,autoApply:false};
}
