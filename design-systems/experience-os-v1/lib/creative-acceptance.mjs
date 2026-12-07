import {readFileSync} from 'node:fs';
export const policy=Object.freeze(JSON.parse(readFileSync(new URL('../experience-value.json',import.meta.url),'utf8')));
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const hasEvidence=x=>Array.isArray(x)&&x.length>0&&x.every(nonempty);
export function assessCreative(record){
 const errors=[];
 const need=(ok,msg)=>{if(!ok)errors.push(msg);};
 const scores=record?.scores||{};
 const vetoes=record?.vetoes||{};
 const head=record?.head;
 need(sha(head),'exact commit SHA required');
 need(nonempty(record?.implementer),'implementer required');
 const creative=record?.creativeReview;
 need(creative?.head===head&&creative?.independence==='INDEPENDENT'&&nonempty(creative?.reviewer)&&creative.reviewer!==record?.implementer&&creative?.status==='ACCEPTED'&&hasEvidence(creative?.evidence),'independent exact-head creative review required');
 const eng=record?.engineeringReview;
 need(eng?.head===head&&eng?.status==='ACCEPTED'&&nonempty(eng?.reviewer)&&hasEvidence(eng?.evidence),'separate exact-head engineering acceptance required');
 const screens=record?.screens||[];
 for(const width of policy.benchmarks.viewports)need(screens.some(x=>x?.width===width&&x?.head===head&&x?.inspected===true&&nonempty(x?.evidence)),'inspected rendered screen missing '+width);
 const refs=record?.references||[];
 need(new Set(refs.filter(x=>x?.kind==='external'&&nonempty(x?.evidence)&&nonempty(x?.principle)).map(x=>x.url).filter(nonempty)).size>=policy.minimumExternalReferences,'two externally evidenced references required');
 need(new Set(refs.filter(x=>x?.kind==='internal'&&nonempty(x?.evidence)&&nonempty(x?.principle)).map(x=>x.url).filter(nonempty)).size>=policy.minimumInternalComparisons,'two internally evidenced comparisons required');
 const concepts=record?.concepts||[];
 need(new Set(concepts.filter(x=>nonempty(x?.artifact)&&nonempty(x?.composition)&&nonempty(x?.tradeoffs)).map(x=>x.composition)).size>=policy.requiredConcepts,'three distinct tangible concepts required');
 need(concepts.some(x=>x?.id===record?.selectedConcept&&nonempty(x?.artifact))&&nonempty(record?.selectionRationale),'selection rationale required');
 const five=record?.fiveSecond;
 need(five?.head===head&&five?.blind===true&&nonempty(five?.evaluator)&&five.evaluator!==record?.implementer&&policy.evidenceKinds.includes(five?.kind)&&Array.isArray(five?.answers)&&five.answers.length===5&&five.answers.every(nonempty)&&five?.status==='PASS'&&hasEvidence(five?.evidence),'blind five-second review required');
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
 need(Array.isArray(record?.behavior)&&record.behavior.length>=3&&record.behavior.every(x=>x?.head===head&&policy.evidenceKinds.includes(x?.kind)&&x?.status==='PASS'&&nonempty(x?.scenario)&&hasEvidence(x?.evidence)),'at least three evidenced passing behavior scenarios required');
 need(record?.ownerApproval==='AUTHORIZED','owner release authorization required');
 return {status:errors.length?'HOLD':'STRUCTURALLY_COMPLETE',evs:complete?total:null,errors,limitation:'Receipt structure only; independently authenticate evidence, reviewers and existing engineering/release gates.'};
}
