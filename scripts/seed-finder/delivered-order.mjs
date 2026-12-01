// Research-only delivered-order engine. No production/UI integration.
// Policy rates are integer cents. Never infer eligibility or a missing shipping fee.
const cents = n => Number.isSafeInteger(n) && n >= 0 && n <= 100000000000;
const dayMs = 86400000;
export function quoteShipping(store, subtotal, offers, context) {
  if (!cents(subtotal) || !offers.length) return {known:false, reason:'invalid basket'};
  if (offers.some(o=>o.destinationEligible!==true)) return {known:false,reason:'destination eligibility not verified'};
  const assumed = context.assumptions && Object.hasOwn(context.assumptions,store) ? context.assumptions[store] : undefined;
  if (cents(assumed)) return {known:true,cents:assumed,basis:'visitor assumption'};
  const p = context.policies?.find(x=>x.store===store);
  if (!p || p.autoApply!==true || p.reviewStatus!=='approved' || !['flat','tiered','tiered_with_gap','threshold_only'].includes(p.status)) return {known:false,reason:'policy not approved'};
  if (context.region!=='contiguous-us' || p.region!=='contiguous-us' || offers.some(o=>o.standardSeedPacket!==true || o.destinationEligible!==true)) return {known:false,reason:'eligibility not verified'};
  if (p.priceBasis!=='undiscounted-seed-subtotal' || !cents(p.minimumOrderCents)) return {known:false,reason:'order basis or minimum unverified'};
  const now=Date.parse(context.asOf), checked=Date.parse(p.checkedOn);
  if (!Number.isFinite(now)||!Number.isFinite(checked)||checked>now||now-checked>30*dayMs) return {known:false,reason:'policy stale or undated'};
  if (subtotal<p.minimumOrderCents) return {known:false,reason:'minimum order not met'};
  if (!Array.isArray(p.tiers)) return {known:false,reason:'missing rate tiers'};
  const tiers=p.tiers;
  if (tiers.some((t,i)=>!cents(t.minCents)||!cents(t.shippingCents)||(t.maxCents!==null&&(!cents(t.maxCents)||t.maxCents<t.minCents))||(i>0&&(tiers[i-1].maxCents===null||tiers[i-1].maxCents>=t.minCents)))) return {known:false,reason:'invalid rate tiers'};
  const matches=tiers.filter(t=>subtotal>=t.minCents&&(t.maxCents===null||subtotal<=t.maxCents));
  if(matches.length!==1)return {known:false,reason:'rate not established for subtotal'};
  return {known:true,cents:matches[0].shippingCents,basis:'approved published policy',source:p.source,checkedOn:p.checkedOn};
}

function prepare(lines) {
  if (!Array.isArray(lines)||lines.length>40) throw Error('Expected at most 40 lines');
  const ids=new Set();
  const valid=o=>o&&typeof o.store==='string'&&o.store.length>0&&typeof o.key==='string'&&o.key.length>0&&o.fresh===true&&o.available===true&&cents(o.cents)&&o.cents<=10000000;
  return lines.filter(x=>x.ordered!==true).map(x=>{
    if(typeof x.id!=='string'||!x.id||ids.has(x.id)||!Number.isInteger(x.qty)||x.qty<1||x.qty>99||!Array.isArray(x.options))throw Error('Invalid shopping line');
    ids.add(x.id);
    const s=x.selected, unique=new Map();
    for(const o of x.options){
      if(!valid(s)||!valid(o)||o.varietyId!==x.id||s.varietyId!==x.id)continue;
      const exact=o.store===s.store&&o.key===s.key;
      // Alternatives require explicit known count and traits, and affirmative permission.
      // Upstream must supply canonical, source-reviewed traits, not false inferred from silence.
      const equivalent=x.allowAlternatives===true&&Number.isSafeInteger(s.count)&&s.count>0&&o.count===s.count&&typeof s.traits==='string'&&s.traits.length>0&&s.traitsVerified===true&&o.traitsVerified===true&&o.traits===s.traits;
      if(!exact&&!equivalent)continue;
      const key=JSON.stringify([o.store,o.key]);
      if(unique.has(key)){
        const old=unique.get(key);
        if(JSON.stringify(old)!==JSON.stringify(o))throw Error('Conflicting duplicate offer identity');
      }else unique.set(key,o);
    }
    const candidates=[...unique.values()].sort((a,b)=>a.cents-b.cents||a.store.localeCompare(b.store)||a.key.localeCompare(b.key));
    return {id:x.id,qty:x.qty,candidates};
  });
}
function plan(picks,context){
  const groups=new Map();
  let merchandise=0;
  for(const x of picks){
    const amount=x.qty*x.offer.cents;
    merchandise+=amount;
    if(!groups.has(x.offer.store))groups.set(x.offer.store,{store:x.offer.store,subtotal:0,offers:[]});
    const g=groups.get(x.offer.store);g.subtotal+=amount;g.offers.push(x.offer);
  }
  const retailers=[...groups.values()].sort((a,b)=>a.store.localeCompare(b.store)).map(g=>({store:g.store,subtotal:g.subtotal,shipping:quoteShipping(g.store,g.subtotal,g.offers,context)}));
  const shippingKnown=retailers.every(g=>g.shipping.known);
  const shipping=shippingKnown?retailers.reduce((a,g)=>a+g.shipping.cents,0):null;
  return {picks:picks.slice(),retailers,merchandise,shipping,delivered:shippingKnown?merchandise+shipping:null,stores:retailers.length};
}
function better(a,b,field){
  if(!a||a[field]===null)return b;
  if(!b||a[field]<b[field]||a[field]===b[field]&&(a.stores<b.stores||a.stores===b.stores&&a.merchandise<b.merchandise))return a;
  return b;
}
export function optimizeDeliveredOrder(lines,context={},options={}){
  const limit=options.maxNodes??100000;
  if(!Number.isSafeInteger(limit)||limit<1||limit>1000000)throw Error('Invalid search budget');
  const active=prepare(lines);
  const missing=active.filter(x=>!x.candidates.length).map(x=>x.id);
  if(missing.length||!active.length)return {complete:!missing.length,missing,plans:[],search:{exhaustive:true,nodes:0},reason:missing.length?'Incomplete basket':'No remaining purchases'};
  const storeIds=[...new Set(active.flatMap(x=>x.candidates.map(o=>o.store)))].sort();
  if(storeIds.length>25)throw Error('Retailer limit exceeded');
  const merchandise=plan(active.map(x=>({id:x.id,qty:x.qty,offer:x.candidates[0]})),context);
  // Search cheapest complete single-retailer merchandise basket independently, even if
  // all shipping is unavailable or the combinatorial search reaches its cap.
  let singleMerch=null;
  for(const store of storeIds){
    const picks=active.map(x=>({id:x.id,qty:x.qty,offer:x.candidates.find(o=>o.store===store)}));
    if(picks.every(x=>x.offer))singleMerch=better(plan(picks,context),singleMerch,'merchandise');
  }
  let single=null,multi=null,delivered=null,nodes=0,exhaustive=true,unknown=0,evaluated=0;
  function consider(p){
    evaluated++;
    if(p.delivered===null){unknown++;return;}
    delivered=better(p,delivered,'delivered');
    if(p.stores===1)single=better(p,single,'delivered');
    else multi=better(p,multi,'delivered');
  }
  // Seed the search with feasible plans, then enumerate all assignments within the
  // deterministic budget. Do not discard higher price offers: a free-shipping cliff
  // can make a higher merchandise subtotal the lower delivered total.
  consider(merchandise);
  if(singleMerch)consider(singleMerch);
  const ordered=active.slice().sort((a,b)=>a.candidates.length-b.candidates.length||a.id.localeCompare(b.id));
  const picks=[];
  function visit(i){
    if(nodes>=limit){exhaustive=false;return;}
    nodes++;
    if(i===ordered.length){consider(plan(picks,context));return;}
    const x=ordered[i];
    for(const o of x.candidates){
      if(nodes>=limit){exhaustive=false;break;}
      picks.push({id:x.id,qty:x.qty,offer:o});
      visit(i+1);
      picks.pop();
    }
  }
  visit(0);
  const proof=exhaustive?(unknown?'exact among priced eligible assignments; unpriced alternatives not compared':'exact among eligible assignments'):'best found within search budget; not proven optimal';
  return {complete:true,missing:[],plans:[
    {kind:'lowest-merchandise',plan:merchandise,proof:'exact eligible merchandise minimum'},
    {kind:'lowest-estimated-delivered',plan:delivered,proof},
    {kind:'best-single-retailer',plan:single??singleMerch,proof:single?proof:singleMerch?'merchandise-only fallback; delivered cost unknown':'no complete eligible single-retailer basket'},
    {kind:'best-multi-retailer',plan:multi,proof}
  ],search:{nodes,exhaustive,evaluated,unpricedEvaluations:unknown},note:'Estimated shipping only. Tax, discounts, promotions and checkout restrictions excluded. Confirm exact variety and pack before applying. No automatic substitutions.'};
}
