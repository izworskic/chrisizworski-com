import {readFileSync} from 'node:fs';
const deepFreeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(deepFreeze);Object.freeze(x);}return x;};
export const policy=deepFreeze(JSON.parse(readFileSync(new URL('../experience-value.json',import.meta.url),'utf8')));
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const hasEvidence=x=>Array.isArray(x)&&x.length>0&&x.every(nonempty);
const normalize=x=>typeof x==='string'?x.trim().toLowerCase():'';
const array=x=>Array.isArray(x)?x:[];
const uniqueStrings=x=>new Set(x.map(normalize).filter(Boolean)).size;
const documentUrl=x=>{try{if(typeof x!=='string')return null;const u=new URL(x);if(u.protocol!=='https:'||u.username||u.password)return null;u.hash='';return u.href;}catch{return null;}};
// Scores are decimal hundredths, converted to integer units before weighting.
const scoreUnits=x=>{if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>100)return null;const n=Math.round(x*100);return n/100===x?n:null;};
// Context must be obtained outside the submitted receipt by the release operator.
// This checker does not authenticate identities, evidence, or owner approval.
export function assessCreative(record,context={}){
 const errors=[];
 const need=(ok,msg)=>{if(!ok)errors.push(msg);};
 const scores=record?.scores||{};
 const vetoes=record?.vetoes||{};
 const head=record?.head;
 need(sha(head)&&sha(context?.expectedHead)&&head===context.expectedHead,'receipt must match externally resolved exact head');
 need(nonempty(record?.implementer),'implementer required');
 const creative=record?.creativeReview;
 const validHats=r=>['white','black','red'].every(h=>{const p=r?.hats?.[h];return nonempty(p?.findings)&&hasEvidence(p?.evidence)&&['CLEAR','RESOLVED'].includes(p?.disposition);});
 const independentCreative=creative?.independence==='INDEPENDENT'&&normalize(creative?.reviewer)!==normalize(record?.implementer);
 const sameAgentCreative=creative?.independence==='SAME-AGENT'&&normalize(creative?.reviewer)===normalize(record?.implementer)&&creative?.method==='three-hat-v1'&&['low','moderate','high'].includes(context?.creativeRisk)&&creative?.risk===context.creativeRisk&&context?.sameAgentCreativeEligible===true&&nonempty(creative?.riskRationale)&&validHats(creative);
 need(creative?.head===head&&nonempty(creative?.reviewer)&&creative?.status==='ACCEPTED'&&hasEvidence(creative?.evidence)&&(independentCreative||sameAgentCreative),'eligible exact-head adversarial creative review required');
 const eng=record?.engineeringReview;
 const commonEngineering=eng?.head===head&&eng?.status==='ACCEPTED'&&nonempty(eng?.reviewer)&&(normalize(eng.reviewer)!==normalize(creative?.reviewer)||(sameAgentCreative&&eng?.independence==='SAME-AGENT'))&&hasEvidence(eng?.evidence);
 const independentEngineering=eng?.independence==='INDEPENDENT'&&normalize(eng.reviewer)!==normalize(record?.implementer);
 // Context is externally checked, not a claim copied from the submitted receipt.
 const sameAgentEngineering=eng?.independence==='SAME-AGENT'&&normalize(eng.reviewer)===normalize(record?.implementer)&&eng?.method==='three-hat-v1'&&['low','moderate','high'].includes(context?.engineeringRisk)&&eng?.risk===context.engineeringRisk&&context?.sameAgentEngineeringEligible===true&&nonempty(eng?.riskRationale)&&['white','black','red'].every(h=>{const p=eng?.hats?.[h];return nonempty(p?.findings)&&hasEvidence(p?.evidence)&&['CLEAR','RESOLVED'].includes(p?.disposition);});
 need(commonEngineering&&(independentEngineering||sameAgentEngineering),'separate exact-head engineering acceptance required');
 const screens=array(record?.screens);
 for(const width of policy.benchmarks.viewports)need(screens.some(x=>x?.width===width&&x?.head===head&&x?.inspected===true&&nonempty(x?.evidence)),'inspected rendered screen missing '+width);
 const refs=array(record?.references);
 need(new Set(refs.filter(x=>x?.kind==='external'&&nonempty(x?.evidence)&&nonempty(x?.principle)).map(x=>documentUrl(x.url)).filter(Boolean)).size>=policy.minimumExternalReferences,'two externally evidenced references required');
 need(new Set(refs.filter(x=>x?.kind==='internal'&&nonempty(x?.evidence)&&nonempty(x?.principle)).map(x=>documentUrl(x.url)).filter(Boolean)).size>=policy.minimumInternalComparisons,'two internally evidenced comparisons required');
 const concepts=array(record?.concepts);
 need(concepts.length>=policy.requiredConcepts&&concepts.every(x=>nonempty(x?.id))&&uniqueStrings(concepts.map(x=>x.id))===concepts.length,'unique nonempty concept identifiers required');
 need(new Set(concepts.filter(x=>nonempty(x?.artifact)&&nonempty(x?.composition)&&nonempty(x?.tradeoffs)).map(x=>x.composition)).size>=policy.requiredConcepts,'three distinct tangible concepts required');
 need(concepts.some(x=>x?.id===record?.selectedConcept&&nonempty(x?.artifact))&&nonempty(record?.selectionRationale),'selection rationale required');
 const five=record?.fiveSecond;
 need(five?.head===head&&nonempty(five?.evaluator)&&((five?.blind===true&&normalize(five.evaluator)!==normalize(record?.implementer)&&policy.evidenceKinds.includes(five?.kind))||(sameAgentCreative&&five?.blind===false&&normalize(five.evaluator)===normalize(record?.implementer)&&['expert','synthetic'].includes(five?.kind)))&&Array.isArray(five?.answers)&&five.answers.length===5&&five.answers.every(nonempty)&&uniqueStrings(five.answers)===5&&five?.status==='PASS'&&hasEvidence(five?.evidence),'evidenced first-screen assessment required; same-agent assessment is not blind or human evidence');
 let numerator=0,complete=true;
 for(const [id,weight] of Object.entries(policy.dimensions)){
  const row=scores[id],units=scoreUnits(row?.score),valid=units!==null&&hasEvidence(row?.evidence)&&nonempty(row?.reason);
  if(!valid){complete=false;errors.push('dimension not measured: '+id);continue;}
  numerator+=units*weight;
  need(row.score>=policy.dimensionMinimum,'dimension below minimum: '+id);
 }
 if(complete)need(numerator>=policy.overallMinimum*10000,'EVS below minimum');
 for(const v of policy.vetoes){
  const row=vetoes[v.id];
  need(hasEvidence(row?.evidence)&&nonempty(row?.reason)&&(row?.status==='CLEAR'||(v.allowNotApplicable&&row?.status==='NOT_APPLICABLE')),'veto not cleared: '+v.id);
 }
 need(Array.isArray(record?.behavior)&&record.behavior.length>=3&&uniqueStrings(record.behavior.map(x=>x?.scenario))===record.behavior.length&&record.behavior.every(x=>x?.head===head&&policy.evidenceKinds.includes(x?.kind)&&x?.status==='PASS'&&nonempty(x?.scenario)&&hasEvidence(x?.evidence)),'at least three evidenced passing behavior scenarios required');
 need(context?.ownerAuthorizationVerified===true,'owner release authorization must be checked outside the receipt');
 return {status:errors.length?'HOLD':'STRUCTURALLY_COMPLETE',evs:complete?numerator/10000:null,errors,limitation:'Receipt structure only; authenticate evidence, identities, independent sessions, owner authorization and all engineering/release gates outside this checker. Never use this status as release approval.'};
}
