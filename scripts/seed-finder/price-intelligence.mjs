// Price intelligence uses observed packet identity, never a price-per-variety average.
// Without stable variant IDs, the exact product URL + label is only a proxy.
// A duplicate or conflicting identity is quarantined instead of guessed.
const amount=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100000?Math.round(n*100):null;
const validCount=n=>Number.isSafeInteger(n)&&n>0?n:null;
function identity(store,url,label){return JSON.stringify([store,url,label]);}
export function snapshot(index,crops){
 if(!index||!Number.isFinite(Date.parse(index.generatedAt))||!Array.isArray(index.stores)||!Array.isArray(index.crops))throw Error('Invalid index');
 const declared=new Set(index.crops.map(c=>c.crop)),seen=new Set();
 const stores=new Map(index.stores.map(s=>[s.id,s]));
 if(stores.size!==index.stores.length||declared.size!==index.crops.length)throw Error('Duplicate index identity');
 const offers=new Map(),ambiguous=new Set(),bad=[];
 for(const c of crops){
  if(!declared.has(c.crop)||seen.has(c.crop)||!Array.isArray(c.varieties))throw Error('Crop manifest mismatch');
  seen.add(c.crop);
  for(const v of c.varieties)for(const o of v.o||[]){
   if(!stores.has(o.s)||stores.get(o.s).ok!==true||!Array.isArray(o.z))continue;
   let url;try{const u=new URL(o.u);if(u.protocol!=='https:'||u.username||u.password)throw Error();url=u.href;}catch{bad.push({store:o.s,reason:'invalid product URL'});continue;}
   for(const z of o.z){
    if(!Array.isArray(z)||typeof z[0]!=='string'||!z[0]||amount(z[1])===null){bad.push({store:o.s,reason:'invalid packet observation'});continue;}
    const id=identity(o.s,url,z[0]);
    const row={id,store:o.s,url,label:z[0],crop:c.crop,variety:v.n,priceCents:amount(z[1]),seedCount:validCount(z[2]),available:o.a!==0&&z[3]!==0};
    if(offers.has(id)){offers.delete(id);ambiguous.add(id);}
    else if(!ambiguous.has(id))offers.set(id,row);
   }
  }
 }
 if(seen.size!==declared.size)throw Error('Missing declared crop file');
 return {schema:1,observedAt:index.generatedAt,stores:[...stores.values()].map(s=>({id:s.id,ok:s.ok===true,offers:s.offers??null})),offers:[...offers.values()].sort((a,b)=>a.id.localeCompare(b.id)),ambiguous:[...ambiguous].sort(),invalid:bad};
}
export function changes(previous,current){
 if(!previous||Date.parse(current.observedAt)<=Date.parse(previous.observedAt))throw Error('Observation must advance');
 const old=new Map(previous.offers.map(x=>[x.id,x])),now=new Map(current.offers.map(x=>[x.id,x]));
 const stores=new Map(current.stores.map(x=>[x.id,x])),priorStores=new Map(previous.stores.map(x=>[x.id,x])),ambiguous=new Set(current.ambiguous);
 const events=[],alerts=[];
 const unavailableStores=new Set();
 for(const [id,s] of stores){
  const p=priorStores.get(id);
  if(!s.ok){unavailableStores.add(id);alerts.push({store:id,type:'store-read-failed'});}
  else if(p?.ok&&Number.isFinite(p.offers)&&p.offers>0&&Number.isFinite(s.offers)&&s.offers<p.offers*.7){unavailableStores.add(id);alerts.push({store:id,type:'coverage-drop',before:p.offers,after:s.offers});}
 }
 for(const [id,p] of old){
  if(unavailableStores.has(p.store)||!stores.has(p.store)){events.push({id,store:p.store,type:'unconfirmed-source',before:p,after:null});continue;}
  if(ambiguous.has(id)){events.push({id,store:p.store,type:'ambiguous-identity',before:p,after:null});continue;}
  const n=now.get(id);
  if(!n){events.push({id,store:p.store,type:'not-observed',before:p,after:null});continue;}
  if(p.crop!==n.crop||p.variety!==n.variety){events.push({id,store:p.store,type:'identity-review',before:p,after:n});continue;}
  const types=[];
  if(p.priceCents!==n.priceCents)types.push('price');
  if(p.seedCount!==n.seedCount)types.push(p.seedCount===null||n.seedCount===null?'count-evidence':'seed-count');
  if(p.available!==n.available)types.push(n.available?'restock':'sold-out');
  if(!types.length)continue;
  const suspicious=types.includes('price')&&(p.priceCents===0||n.priceCents===0||Math.abs(n.priceCents-p.priceCents)>=Math.max(100,p.priceCents*.5));
  if(suspicious)alerts.push({id,store:p.store,type:'large-price-change',before:p.priceCents,after:n.priceCents});
  events.push({id,store:p.store,type:'changed',fields:types,before:p,after:n,reviewRequired:suspicious});
 }
 for(const [id,n] of now)if(!old.has(id)&&!unavailableStores.has(n.store))events.push({id,store:n.store,type:'newly-observed',before:null,after:n});
 for(const id of current.ambiguous)alerts.push({id,type:'duplicate-packet-identity'});
 for(const x of current.invalid)alerts.push({type:'invalid-observation',...x});
 return {schema:1,from:previous.observedAt,to:current.observedAt,events,alerts,quarantinedStores:[...unavailableStores].sort()};
}
