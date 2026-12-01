// Adapt an already captured Seed Finder harvest to the research optimizer.
// A store-level read and index timestamp are not independent crop observation evidence.
// Caller must establish a consistent captured data revision and explicit offer eligibility.
export function adaptHarvestLine(saved,index,crop,asOf,evidence={}){
  if(!saved||!crop||crop.crop!==saved.crop||!Array.isArray(crop.varieties)||!Array.isArray(index?.stores))throw Error('Crop or shopping identity mismatch');
  const id=JSON.stringify([saved.crop,saved.name]),v=crop.varieties.find(x=>x.n===saved.name);
  const time=Date.parse(index.generatedAt),now=Date.parse(asOf);
  const fresh=evidence.consistentSnapshot===true&&Number.isFinite(time)&&Number.isFinite(now)&&time<=now&&now-time<=14*86400000;
  const stores=new Map(index.stores.map(s=>[s.id,s]));
  const options=[];
  for(const o of v?.o??[]){
    if(o.a===0||stores.get(o.s)?.ok!==true||!Array.isArray(o.z))continue;
    let href;
    try{const u=new URL(o.u);if(u.protocol!=='https:'||u.username||u.password)continue;href=u.href;}catch{continue;}
    for(const z of o.z){
      if(!Array.isArray(z)||z[3]===0||typeof z[0]!=='string'||typeof z[1]!=='number'||!Number.isFinite(z[1])||z[1]<0||z[1]>100000)continue;
      const count=Number.isSafeInteger(z[2])&&z[2]>0?z[2]:null;
      const key=JSON.stringify([o.s,href,z[0],count]);
      const proof=evidence.offers?.[key];
      // Product-level flags can omit variant-specific organic treatment; never
      // equate packs from positive-only flags, labels, or absence of a flag.
      options.push({varietyId:id,store:o.s,key,cents:Math.round(z[1]*100),count,traits:proof?.traits??null,traitsVerified:proof?.traitsVerified===true,fresh,available:true,standardSeedPacket:proof?.standardSeedPacket===true,destinationEligible:proof?.destinationEligible===true,source:href,observedAt:index.generatedAt});
    }
  }
  return {id,qty:saved.qty,ordered:saved.ordered===true,selected:options.find(o=>o.key===saved.choice)??null,options,allowAlternatives:evidence.allowAlternatives===true};
}
