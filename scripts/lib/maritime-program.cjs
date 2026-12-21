"use strict";
const {detroitDay,windows}=require("../growth-next.cjs");
function planProgram(p,registry,rules,research,history,execution,baseline,exists,context=null,now=Date.now()){
 const errors=[],check=(ok,msg)=>{if(!ok)errors.push(msg)},arr=x=>Array.isArray(x)?x:[],str=x=>typeof x==="string"&&x.trim().length>0,integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max,sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x),date=x=>typeof x==="string"&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString().slice(0,10)===x;
 const unique=(xs,label)=>{const s=new Set();for(const x of xs){check(str(x)&&!s.has(x),"Invalid/duplicate "+label+" "+x);s.add(x)}return s};
 const strict=(x,keys,label)=>check(x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k)), "Unexpected field in "+label);
 const loc=arr(p.locations),cand=arr(p.candidates),queue=arr(p.queue),locIds=new Set(loc.map(x=>x.id)),candIds=new Set(cand.map(x=>x.id)),qids=new Set(queue.map(x=>x.id)),byId=new Map(queue.map(x=>[x.id,x])),sources=arr(rules.researchSources),sourceIds=unique(sources.map(x=>x.id),"source"),obs=arr(research.observations);
 check(rules.version===1&&research.version===1&&history.version===1&&execution.version===1,"Unsupported program schema version");
 check(integer(rules.maxAttempts,1,10)&&integer(rules.maxMinutes,1,240)&&integer(rules.maxContextAgeMinutes,1,60)&&integer(rules.maxSuggestions,1,20),"Invalid execution bounds");
 const bands=arr(rules.priorityBands),bandByItem=new Map();
 check(bands.length>0,"Missing priority bands");
 unique(bands.map(b=>b.id),"priority band");
 for(const [i,b] of bands.entries()){check(str(b.id)&&Array.isArray(b.items)&&b.items.length>0,"Invalid priority band "+b.id);for(const id of arr(b.items)){check(qids.has(id)&&!bandByItem.has(id),"Invalid/duplicate priority band item "+id);bandByItem.set(id,i)}}
 for(const id of qids)check(bandByItem.has(id),"Missing priority band for "+id);
 for(const s of sources)check(typeof s.url==="string"&&/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(s.url)&&str(s.purpose),"Invalid research source "+s.id);
 unique(obs.map(x=>x.id),"observation");
 const norm=x=>String(x||"").toLowerCase().replace(/[^a-z0-9]/g,"");
 const knownNames=new Set([...loc,...cand].map(x=>norm(x.name))),scout=[],obsNames=new Set();
 for(const o of obs){
  strict(o,["id","name","region","source","asOf","candidateId","relatedLocations","note"],"observation "+o.id);
  check(str(o.name)&&str(o.region)&&sourceIds.has(o.source)&&date(o.asOf)&&str(o.note)&&Array.isArray(o.relatedLocations)&&o.relatedLocations.every(id=>locIds.has(id))&&(!o.candidateId||candIds.has(o.candidateId)),"Invalid observation "+o.id);
  if(!o.candidateId&&!arr(o.relatedLocations).length&&knownNames.has(norm(o.name)))check(false,"Observation needs explicit existing candidate/location mapping "+o.id);
  const classification=o.candidateId?"enrich-existing":arr(o.relatedLocations).length?"overlap-research":"new-candidate";
  if(classification==="new-candidate"){check(!obsNames.has(norm(o.name)),"Duplicate new observation "+o.id);obsNames.add(norm(o.name))}
  scout.push({id:o.id,name:o.name,region:o.region,classification,candidateId:o.candidateId||null,relatedLocations:o.relatedLocations,source:o.source,asOf:o.asOf,next:"Research demand, canonical intent, local reception, rights, viewpoint and season; never automatic build."});
 }
 const registryLeads=arr(registry.expansionOpportunities).filter(x=>arr(x.connectsTo).some(id=>locIds.has(id)||id==="ship-tracker")&&x.status==="candidate").map(x=>({id:x.id,name:x.name,classification:"network-research",next:"Read existing opportunity and verify distinct visitor decision; do not duplicate canonical."}));
 const knownRoutes=new Set([...loc.map(x=>x.route),...arr(p.support).map(x=>x.route)]);
 const unclassified=arr(registry.tools).filter(x=>x.cluster==="great-lakes-shipping"&&!knownRoutes.has(String(x.canonical).replace(/^https:\/\/chrisizworski\.com/,""))).map(x=>({id:x.id,canonical:x.canonical,classification:"inventory-reconciliation"}));
 const patterns=arr(rules.patterns);unique(patterns.map(x=>x.id),"pattern");
 const transfer=[];
 for(const pat of patterns){
  check(str(pat.title)&&str(pat.proof)&&qids.has(pat.work)&&arr(pat.evidence).length>0&&pat.evidence.every(exists)&&arr(pat.donors).length>0&&pat.donors.every(id=>locIds.has(id))&&arr(pat.targets).length>0&&pat.targets.every(x=>["position","schedule","forecast research","historical model"].includes(x)),"Invalid pattern "+pat.id);
  const targets=loc.filter(l=>arr(pat.targets).includes(l.capability)&&!arr(pat.donors).includes(l.id)&&(pat.id!=="saved-waterway"||!l.hubKey)&&(pat.id!=="arrival-contract"||l.prediction?.result!=="pass")).map(l=>({id:l.id,name:l.name,next:l.next}));
  transfer.push({id:pat.id,title:pat.title,work:pat.work,donors:pat.donors,evidence:pat.evidence,targets,transferCount:targets.length,proof:pat.proof,status:"research-not-validated"});
 }
 for(const k of Object.keys(rules.dependencies||{}))check(qids.has(k)&&Array.isArray(rules.dependencies[k])&&rules.dependencies[k].every(x=>qids.has(x)&&x!==k),"Invalid dependency "+k);
 const visiting=new Set(),visited=new Set();function visit(id){if(visiting.has(id)){errors.push("Dependency cycle "+id);return}if(visited.has(id))return;visiting.add(id);for(const dep of arr(rules.dependencies?.[id]))visit(dep);visiting.delete(id);visited.add(id)}for(const id of qids)visit(id);
 for(const id of arr(rules.requiresCandidate))check(qids.has(id),"Invalid candidate dependency "+id);
 for(const [id,prs] of Object.entries(rules.externalBlockers||{}))check(qids.has(id)&&Array.isArray(prs)&&prs.every(n=>integer(n,1,1e9)),"Invalid external dependency "+id);
 for(const id of qids)check(str(rules.scopes?.[id]),"Missing scope "+id);
 const entries=arr(history.entries);unique(entries.map(x=>x.id),"snapshot");check(entries.length>0,"Missing initial benchmark snapshot");
 const dims=["visitor","geography","prediction","shared","commercial","integration"],sum=(o,weights)=>({points:Math.round(dims.reduce((v,k)=>v+(o[k]??0),0)*100)/100,weight:dims.reduce((v,k)=>v+(o[k]===null?0:weights[k]),0)});
 let previousDate="";
 for(const e of entries){
  strict(e,["id","asOf","sourceCommit","metricVersion","targets","weights","counts","dimensions","knownPoints","knownWeight","evidence"],"snapshot "+e.id);
  check(date(e.asOf)&&e.asOf>=previousDate&&sha(e.sourceCommit)&&e.metricVersion===1&&exists(e.evidence),"Invalid snapshot "+e.id);previousDate=e.asOf;
  check(e.dimensions&&Object.keys(e.dimensions).sort().join()===dims.slice().sort().join()&&e.dimensions.commercial===null&&e.weights&&Object.keys(e.weights).sort().join()===dims.slice().sort().join()&&Object.values(e.weights).every(x=>Number.isFinite(x)&&x>0)&&Object.values(e.weights).reduce((a,b)=>a+b,0)===100,"Invalid snapshot dimensions "+e.id);
  if(!e.dimensions||!e.weights)continue;
  for(const k of dims)check(e.dimensions[k]===null||(Number.isFinite(e.dimensions[k])&&e.dimensions[k]>=0&&e.dimensions[k]<=e.weights[k]),"Invalid points "+e.id+" "+k);
  strict(e.counts,["locations","hub","candidates"],"snapshot counts");strict(e.targets,["march","june","longTerm","dailyRevenueUSD"],"snapshot targets");
  check(integer(e.counts?.locations,1,10000)&&integer(e.counts?.hub,0,e.counts?.locations)&&integer(e.counts?.candidates,0,10000)&&integer(e.targets?.june,1,10000)&&integer(e.targets?.march,1,10000)&&integer(e.targets?.longTerm,1,10000)&&Array.isArray(e.targets?.dailyRevenueUSD)&&e.targets.dailyRevenueUSD.length===2&&e.targets.dailyRevenueUSD.every(x=>Number.isFinite(x)&&x>0),"Invalid snapshot counts/targets "+e.id);
  if(e.counts?.locations&&e.targets?.june){check(e.dimensions.geography===Math.round(e.weights.geography*Math.min(1,e.counts.locations/e.targets.june)*100)/100&&e.dimensions.integration===Math.round(e.weights.integration*e.counts.hub/e.counts.locations*100)/100,"Snapshot proxy mismatch "+e.id)}
  const z=sum(e.dimensions,e.weights);check(z.points===e.knownPoints&&z.weight===e.knownWeight,"Snapshot total mismatch "+e.id);
 }
 const current=Object.fromEntries(dims.map(k=>[k,baseline.dimensions[k].points])),last=entries[entries.length-1];
 const compare=last?dims.map(k=>{const compatible=last.metricVersion===1&&last.weights?.[k]===p.weights[k]&&(k!=="geography"||last.targets?.june===p.targets.june);const a=last.dimensions?.[k],b=current[k];return {dimension:k,previous:a,current:b,delta:compatible&&a!==null&&a!==undefined&&b!==null?Math.round((b-a)*100)/100:null,status:!compatible?"not-comparable":a===null||a===undefined||b===null?"unknown":"comparable"}}):[];
 const lastByItem=new Map();const eventIds=unique(arr(execution.checkpoints).map(e=>e.id),"checkpoint");void eventIds;
 for(const e of arr(execution.checkpoints)){
  strict(e,["id","itemId","pr","head","asOf","phase","attempts","minutes","evidence","next","reason"],"checkpoint "+e.id);
  const old=lastByItem.get(e.itemId);
  check(qids.has(e.itemId)&&integer(e.pr,1,1e9)&&sha(e.head)&&date(e.asOf)&&["claimed","research","implementation","verification","blocked","done"].includes(e.phase)&&integer(e.attempts,0,10000)&&integer(e.minutes,0,100000)&&Array.isArray(e.evidence)&&e.evidence.every(exists)&&str(e.next)&&str(e.reason),"Invalid checkpoint "+e.id);
  if(old){check(e.asOf>=old.asOf&&e.attempts>=old.attempts&&e.minutes>=old.minutes,"Checkpoint regression "+e.id);if(old.phase==="done")check(false,"Completed item reopened without new work ID "+e.itemId);if(e.pr!==old.pr)check(false,"Changed owning PR without new work ID "+e.itemId)}
  if(e.phase==="done")check(e.evidence.length>0,"Completion without evidence "+e.id);
  lastByItem.set(e.itemId,e);
 }
 let contextValid=false;const open=arr(context?.openPRs),age=now-Date.parse(context?.checkedAt||"");
 if(context){
  strict(context,["checkedAt","mainHealthy","growthEligible","openPRs","prCap","scopeChecked","investmentOrder"],"live context");
  // Accept only ranked work IDs. Never ingest commercial figures or raw records.
  if(Object.hasOwn(context,"investmentOrder")){
   const order=context.investmentOrder;
   check(Array.isArray(order)&&new Set(order).size===order.length&&order.every(id=>qids.has(id)),"Invalid investment order");
  }
  contextValid=Number.isFinite(age)&&age>=0&&age<=rules.maxContextAgeMinutes*60000&&typeof context.mainHealthy==="boolean"&&context.scopeChecked===true&&integer(context.prCap,1,5)&&Array.isArray(context.growthEligible)&&context.growthEligible.every(x=>qids.has(x))&&Array.isArray(context.openPRs)&&open.every(x=>integer(x.number,1,1e9)&&sha(x.head)&&(x.itemId===null||qids.has(x.itemId)));
  if(new Set(open.map(x=>x.number)).size!==open.length||new Set(open.filter(x=>x.itemId).map(x=>x.itemId)).size!==open.filter(x=>x.itemId).length)contextValid=false;
 }
 const completed=id=>byId.get(id)?.state==="done"&&lastByItem.get(id)?.phase==="done"&&arr(lastByItem.get(id)?.evidence).length>0;
 const seasons=new Map(windows(detroitDay(now)).filter(t=>t.maritime).map(t=>[t.maritime,t]));
 const dispositions=[];
 for(const q of queue){
  const cp=lastByItem.get(q.id),active=open.find(x=>x.itemId===q.id),why=[];
  if(completed(q.id)){dispositions.push({id:q.id,state:"done",reasons:[],priority:0});continue}
  if(q.state==="done"||cp?.phase==="done"){dispositions.push({id:q.id,state:"hold",reasons:["completion mismatch; reconcile reviewed queue and evidence checkpoint"],priority:0});continue}
  if(q.state==="deferred")why.push("deferred by reviewed inventory");
  if(q.state==="blocked")why.push("blocked by reviewed inventory; explicit reassessment required");
  for(const dep of arr(rules.dependencies?.[q.id]))if(!completed(dep))why.push("dependency "+dep+" unfinished");
  if(arr(rules.requiresCandidate).includes(q.id)&&!cand.some(x=>x.state==="qualified"))why.push("no qualified candidate");
  if(arr(rules.externalBlockers?.[q.id]).some(n=>!contextValid||open.some(x=>x.number===n)))why.push("external PR not cleared");
  if(cp?.phase==="blocked")why.push("checkpoint blocked: "+cp.reason);
  if(cp&&(cp.attempts>=rules.maxAttempts||cp.minutes>=rules.maxMinutes))why.push("bounded effort exhausted; preserve blocker and seek new scoped decision");
  if(contextValid){if(!context.mainHealthy)why.push("main not healthy");if(!context.growthEligible.includes(q.id))why.push("not cleared by existing growth priority/scope")}
  if(q.state==="claimed"||cp||active){
   if(!contextValid)why.push("live owning PR/head reconciliation required");
   else if(!active||(cp&&active.number!==cp.pr))why.push("owning PR mismatch; verify ownership, do not restart or duplicate");
   if(why.length===0){
    const needsReconcile=!cp||active.head!==cp.head;
    dispositions.push({id:q.id,state:needsReconcile?"reconcile":"resume",reasons:needsReconcile?["Same owning PR: inspect intervening changes or recover first checkpoint, then continue; no checkpoint-only commit needed."]:[],priority:q.impact*q.confidence/q.effort,priorityBand:bands[bandByItem.get(q.id)]?.id,checkpoint:cp||null,liveHead:active.head,pr:active.number,scope:rules.scopes[q.id]});
   }
   else dispositions.push({id:q.id,state:"hold",reasons:why,priority:0,checkpoint:cp||null});
   continue;
  }
  if(seasons.get(q.id)?.eligible===false &&
     !(contextValid && arr(context.investmentOrder).includes(q.id)))why.push("outside seasonal preparation window");
  if(q.state!=="ready"&&!why.length)why.push("not ready");
  if(contextValid&&open.length>=context.prCap)why.push("PR cap reached");
  dispositions.push({id:q.id,state:why.length?"hold":contextValid?"eligible":"advisory",reasons:why,priority:why.length?0:q.impact*q.confidence/q.effort,priorityBand:bands[bandByItem.get(q.id)]?.id,scope:rules.scopes[q.id]});
 }
 // First enforce ordinary eligibility, ownership and dependencies. An authorized
 // private comparison can then order the survivors without publishing amounts.
 const order=contextValid?arr(context.investmentOrder):[];
 const positions=new Map(order.map((id,i)=>[id,i]));
 const rank=item=>positions.get(item.id)??order.length;
 const active=item=>["resume","reconcile"].includes(item.state)?0:1;
 // Within a band, preserve active work and explicit private ordering.
 // These are preparation priorities. Never infer local vessel conditions.
 const seasonal=item=>{
  if(item.id==="M-01")return -2; // Restore shared arrival contract first if it reopens.
  const timing=seasons.get(item.id);
  if(timing?.closing)return 1;
  return timing?.inFocus?-1:0;
 };
 const ranked=dispositions.filter(x=>["resume","reconcile","eligible","advisory"].includes(x.state))
  .sort((a,b)=>rank(a)-rank(b)||bandByItem.get(a.id)-bandByItem.get(b.id)||
   active(a)-active(b)||seasonal(a)-seasonal(b)||b.priority-a.priority||a.id.localeCompare(b.id));
 if(baseline.errors?.length)errors.push("Base inventory failed reconciliation");
 const next=errors.length?null:ranked[0]||null;
 return {errors,scout:{observations:scout,network:registryLeads,unclassified,newCount:scout.filter(x=>x.classification==="new-candidate").length,overlapCount:scout.filter(x=>x.classification==="overlap-research").length},capability:transfer,history:{entries:entries.length,previous:last?.id||null,comparison:compare,countsDelta:last?{locations:baseline.sourceLocations-last.counts.locations,hub:baseline.hubLocations-last.counts.hub,candidates:baseline.candidates-last.counts.candidates}:null},controller:{context:contextValid?"fresh-input-not-authorization":"advisory-only",next,ranked:ranked.slice(0,rules.maxSuggestions),dispositions,bounds:{attempts:rules.maxAttempts,minutes:rules.maxMinutes},note:"One bounded work item, existing governance, live PR claims and owner authorization still control; no writes or network calls."},continuity:{checkpoints:arr(execution.checkpoints).length,unfinished:[...lastByItem.values()].filter(x=>x.phase!=="done"),note:"Resume the same owning PR; inspect intervening changes if head advanced. Checkpoints identify evidence commits, not the commits that record them."}};
}
module.exports={planProgram};
