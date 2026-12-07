import {readFileSync} from 'node:fs';
const deepFreeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(deepFreeze);Object.freeze(x);}return x;};
export const policy=deepFreeze(JSON.parse(readFileSync(new URL('../experience-value.json',import.meta.url),'utf8')));
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const hasEvidence=x=>Array.isArray(x)&&x.length>0&&x.every(nonempty);
const normalize=x=>typeof x==='string'?x.trim().toLowerCase():'';
const array=x=>Array.isArray(x)?x:[];
const uniqueStrings=x=>new Set(x.map(normalize).filter(Boolean)).size;
const httpsUrl=x=>{try{return typeof x==='string'&&new URL(x).protocol==='https:';}catch{return false;}};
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
 need(creative?.head===head&&creative?.independence==='INDEPENDENT'&&nonempty(creative?.reviewer)&&normalize(creative.reviewer)!==normalize(record?.implementer)&&creative?.status==='ACCEPTED'&&hasEvidence(creative?.evidence),'independent exact-head creative review required');
 const eng=record?.engineeringReview;
 need(eng?.head===head&&eng?.status==='ACCEPTED'&&eng?.independence==='INDEPENDENT'&&nonempty(eng?.reviewer)&&normalize(eng.reviewer)!==normalize(record?.implementer)&&normalize(eng.reviewer)!==normalize(creative?.reviewer)&&hasEvidence(eng?.evidence),'separate exact-head engineering acceptance required');
 const screens=array(record?.screens);
 for(const width of policy.benchmarks.viewports)need(screens.some(x=>x?.width===width&&x?.head===head&&x?.inspected===true&&nonempty(x?.evidence)),'inspected rendered screen missing '+width);
 const refs=array(record?.references);
 need(new Set(refs.filter(x=>x?.kind==='external'&&nonempty(x?.evidence)&&nonempty(x?.principle)).map(x=>x.url).filter(httpsUrl)).size>=policy.minimumExternalReferences,'two externally evidenced references required');
 need(new Set(refs.filter(x=>x?.kind==='internal'&&nonempty(x?.evidence)&&nonempty(x?.principle)).map(x=>x.url).filter(httpsUrl)).size>=policy.minimumInternalComparisons,'two internally evidenced comparisons required');
 const concepts=array(record?.concepts);
 need(concepts.length>=policy.requiredConcepts&&concepts.every(x=>nonempty(x?.id))&&uniqueStrings(concepts.map(x=>x.id))===concepts.length,'unique nonempty concept identifiers required');
 need(new Set(concepts.filter(x=>nonempty(x?.artifact)&&nonempty(x?.composition)&&nonempty(x?.tradeoffs)).map(x=>x.composition)).size>=policy.requiredConcepts,'three distinct tangible concepts required');
 need(concepts.some(x=>x?.id===record?.selectedConcept&&nonempty(x?.artifact))&&nonempty(record?.selectionRationale),'selection rationale required');
 const five=record?.fiveSecond;
 need(five?.head===head&&five?.blind===true&&nonempty(five?.evaluator)&&normalize(five.evaluator)!==normalize(record?.implementer)&&policy.evidenceKinds.includes(five?.kind)&&Array.isArray(five?.answers)&&five.answers.length===5&&five.answers.every(nonempty)&&uniqueStrings(five.answers)===5&&five?.status==='PASS'&&hasEvidence(five?.evidence),'blind five-second review required');
 let total=0,complete=true;
 for(const [id,weight] of Object.entries(policy.dimensions)){
  const row=scores[id],valid=typeof row?.score==='number'&&Number.isFinite(row.score)&&row.score>=0&&row.score<=100&&hasEvidence(row?.evidence)&&nonempty(row?.reason);
  if(!valid){complete=false;errors.push('dimension not measured: '+id);continue;}
  total+=row.score*weight/100;
  need(row.score>=policy.dimensionMinimum,'dimension below minimum: '+id);
 }
 if(complete)need(total>=policy.overallMinimum,'EVS below minimum');
 for(const v of policy.vetoes){
  const row=vetoes[v.id];
  need(hasEvidence(row?.evidence)&&nonempty(row?.reason)&&(row?.status==='CLEAR'||(v.allowNotApplicable&&row?.status==='NOT_APPLICABLE')),'veto not cleared: '+v.id);
 }
 need(Array.isArray(record?.behavior)&&record.behavior.length>=3&&uniqueStrings(record.behavior.map(x=>x?.scenario))===record.behavior.length&&record.behavior.every(x=>x?.head===head&&policy.evidenceKinds.includes(x?.kind)&&x?.status==='PASS'&&nonempty(x?.scenario)&&hasEvidence(x?.evidence)),'at least three evidenced passing behavior scenarios required');
 need(context?.ownerAuthorizationVerified===true,'owner release authorization must be checked outside the receipt');
 return {status:errors.length?'HOLD':'STRUCTURALLY_COMPLETE',evs:complete?total:null,errors,limitation:'Receipt structure only; authenticate evidence, identities, independent sessions, owner authorization and all engineering/release gates outside this checker. Never use this status as release approval.'};
}
