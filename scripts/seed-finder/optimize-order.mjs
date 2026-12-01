// Research-only prototype; not connected to Seed Finder UI or production.
export function optimizeSeedOrder(lines, shipping = {}) {
  if (!Array.isArray(lines) || lines.length > 40) throw new Error("Expected at most 40 shopping lines");
  const validCents = n => Number.isSafeInteger(n) && n >= 0 && n <= 10000000;
  const ids = new Set();
  const active = lines.filter(x => x.ordered !== true).map(x => {
    if (!x.id || ids.has(x.id) || !Number.isInteger(x.qty) || x.qty < 1 || x.qty > 99) throw new Error("Invalid shopping line");
    ids.add(x.id);
    const selected = x.selected;
    const valid = o => o && typeof o.store === "string" && o.store && typeof o.key === "string" && o.key && o.fresh === true && o.available === true && validCents(o.cents);
    const candidates = (x.options || []).filter(o => valid(o) && valid(selected) && (
      o.key === selected.key && o.store === selected.store ||
      Number.isSafeInteger(selected.count) && selected.count > 0 && o.count === selected.count &&
      typeof selected.traits === "string" && selected.traits.length > 0 && o.traits === selected.traits
    )).sort((a,b) => a.cents-b.cents || a.store.localeCompare(b.store) || a.key.localeCompare(b.key));
    return {id:x.id, qty:x.qty, candidates};
  });
  const missing = active.filter(x => !x.candidates.length).map(x => x.id);
  if (missing.length || !active.length) return {complete:!missing.length,missing,plans:[],note:missing.length?"Missing eligible packs; no complete basket quoted.":"No remaining purchases."};
  const stores = [...new Set(active.flatMap(x=>x.candidates.map(o=>o.store)))].sort();
  if(stores.length>25) throw new Error("Store limit exceeded");
  function build(allowed) {
    const picks = active.map(x=>({id:x.id,qty:x.qty,offer:x.candidates.find(o=>!allowed || allowed.includes(o.store))}));
    if (picks.some(x=>!x.offer)) return null;
    const used = [...new Set(picks.map(x=>x.offer.store))].sort();
    const subtotal = picks.reduce((s,x)=>s+x.qty*x.offer.cents,0);
    const missingShipping = used.filter(s=>!Object.prototype.hasOwnProperty.call(shipping,s)||!validCents(shipping[s]));
    const shippingCents = missingShipping.length?null:used.reduce((s,k)=>s+shipping[k],0);
    return {picks,stores:used,subtotal,shippingCents,estimatedTotal:shippingCents===null?null:subtotal+shippingCents,missingShipping};
  }
  const cheapest = build(null), constrained=[];
  for(let i=0;i<stores.length;i++){
    const single=build([stores[i]]);if(single)constrained.push(single);
    for(let j=i+1;j<stores.length;j++){const pair=build([stores[i],stores[j]]);if(pair)constrained.push(pair);}
  }
  function best(plans,score){return plans.slice().sort((a,b)=>score(a)-score(b)||a.stores.length-b.stores.length||a.stores.join(",").localeCompare(b.stores.join(",")))[0]||null;}
  const single=best(constrained.filter(x=>x.stores.length===1),x=>x.subtotal);
  const two=best(constrained,x=>x.subtotal);
  const estimated=best(constrained.filter(x=>x.estimatedTotal!==null),x=>x.estimatedTotal);
  return {complete:true,missing:[],plans:[{kind:"lowest-seed-subtotal",plan:cheapest},{kind:"best-single-store",plan:single},{kind:"best-at-most-two-stores",plan:two},{kind:"lowest-estimated-total-at-most-two-stores",plan:estimated}],note:"Exact selected pack count and matching declared traits only; name matching is not genetic equivalence. Flat shipping assumptions supplied by visitor; tax, discounts and checkout rules excluded. No automatic changes."};
}
