import test from 'node:test';
import assert from 'node:assert/strict';
import {policy,assessCreative as assess} from '../design-systems/experience-os-v1/lib/creative-acceptance.mjs';
const head='a'.repeat(40), evidence=['synthetic fixture only'];
const context={expectedHead:head,ownerAuthorizationVerified:true};
const assessCreative=(r,c=context)=>assess(r,c);
const good=()=>({head,implementer:'builder',creativeReview:{head,independence:'INDEPENDENT',reviewer:'reviewer',status:'ACCEPTED',evidence},engineeringReview:{head,independence:'INDEPENDENT',reviewer:'engineer',status:'ACCEPTED',evidence},scores:Object.fromEntries(Object.keys(policy.dimensions).map(id=>[id,{score:90,evidence,reason:'fixture'}])),vetoes:Object.fromEntries(policy.vetoes.map(v=>[v.id,{status:'CLEAR',evidence,reason:'fixture'}])),screens:policy.benchmarks.viewports.map(width=>({head,width,inspected:true,evidence:'fixture'})),references:['external','internal'].flatMap(kind=>[1,2].map(n=>({kind,url:'https://'+kind+n+'.example/',evidence:'fixture',principle:'fixture'}))),concepts:[1,2,3].map(n=>({id:'concept-'+n,artifact:'fixture',composition:'concept '+n,tradeoffs:'fixture'})),selectedConcept:'concept-1',selectionRationale:'fixture',fiveSecond:{head,blind:true,evaluator:'reviewer',kind:'synthetic',answers:['a','b','c','d','e'],status:'PASS',evidence},behavior:[1,2,3].map(n=>({head,kind:'automated',scenario:String(n),status:'PASS',evidence})),ownerApproval:'AUTHORIZED'});
test('weights and exact thresholds',()=>{assert.equal(Object.values(policy.dimensions).reduce((a,b)=>a+b),100);assert.equal(assessCreative(good()).evs,90);assert.equal(assessCreative(good()).status,'STRUCTURALLY_COMPLETE');});
test('no compensation, no missing scores, no rounding up',()=>{let x=good();x.scores.U.score=84;x.scores.D.score=100;assert.equal(assessCreative(x).status,'HOLD');x=good();delete x.scores.R;assert.equal(assessCreative(x).evs,null);x=good();x.scores.R.score=89.99;assert.equal(assessCreative(x).status,'HOLD');});
test('veto, self-review, stale SHA, missing screens and unapproved release fail',()=>{for(const change of [x=>x.vetoes.purpose.status='NOT_APPLICABLE',x=>x.vetoes['map-afterthought'].status='VIOLATION',x=>x.creativeReview.reviewer=x.implementer,x=>x.engineeringReview.head='b'.repeat(40),x=>x.screens.pop(),x=>x.concepts.pop(),x=>x.fiveSecond.blind=false]){const x=good();change(x);assert.equal(assessCreative(x).status,'HOLD');}});
test('engineering points cannot substitute for visitor evidence',()=>{const x=good();delete x.scores.V;x.testsPassed=10000;assert.equal(assessCreative(x).status,'HOLD');});

// These are deliberately synthetic receipt attacks, not product experience grades.
const attacks=[
 ['duplicate scenarios',x=>{x.behavior=Array(3).fill(x.behavior[0]);}],
 ['same reviewer across disciplines',x=>{x.engineeringReview.reviewer=x.creativeReview.reviewer;}],
 ['case and whitespace self-review',x=>{x.creativeReview.reviewer=' BUILDER ';}],
 ['engineering self-review',x=>{x.engineeringReview.reviewer='builder';}],
 ['duplicate concept identifiers',x=>{x.concepts.forEach(c=>c.id='same');}],
 ['malformed screen collection',x=>{x.screens={};}],
 ['malformed references',x=>{x.references=42;}],
 ['malformed concepts',x=>{x.concepts={};}],
 ['duplicate blind answers',x=>{x.fiveSecond.answers=Array(5).fill('yes');}],
 ['fabricated owner approval',x=>{x.ownerApproval='AUTHORIZED';},{expectedHead:head,ownerAuthorizationVerified:false}],
 ['stale but internally consistent receipt',()=>{},{expectedHead:'b'.repeat(40),ownerAuthorizationVerified:true}],
 ['omitted external context',()=>{},{}],
 ['unqualified reference links',x=>{x.references.forEach((r,i)=>r.url='fake'+i);}],
 ['engineering independent review missing',x=>{delete x.engineeringReview.independence;}],
 ['beautiful but not useful',x=>{x.scores.U.score=60;x.scores.V.score=100;}],
 ['technically flawless ordinary dashboard',x=>{x.scores.V.score=74;x.testsPassed=10000;}],
 ['unresolved mobile veto',x=>{x.vetoes['inferior-mobile'].status='VIOLATION';}],
 ['fabricated confidence veto',x=>{x.vetoes['misleading-certainty'].status='VIOLATION';}],
 ['buried map veto',x=>{x.vetoes['map-afterthought'].status='VIOLATION';}],
 ['missing data dominates veto',x=>{x.vetoes['missing-data-dominance'].status='VIOLATION';}],
 ['generic product veto',x=>{x.vetoes['generic-identity'].status='VIOLATION';}],
 ['missing data evidence',x=>{x.scores.C.evidence=[];}],
 ['NaN score',x=>{x.scores.U.score=NaN;}],
 ['infinite score',x=>{x.scores.D.score=Infinity;}],
 ['non-numeric score',x=>{x.scores.V.score='100';}],
 ['no record',()=>{}]
];
for(const [name,mut,c] of attacks)test('red team: '+name,()=>{const x=good();mut(x);assert.equal(assessCreative(name==='no record'?null:x,c??context).status,'HOLD');});
for(const v of policy.vetoes)test('noncompensable veto: '+v.id,()=>{const x=good();Object.values(x.scores).forEach(s=>s.score=100);x.vetoes[v.id].status='VIOLATION';assert.equal(assessCreative(x).status,'HOLD');});
test('valid no-map product is structurally eligible',()=>{const x=good();x.vetoes['map-afterthought'].status='NOT_APPLICABLE';assert.equal(assessCreative(x).status,'STRUCTURALLY_COMPLETE');});
test('limited coverage or low feature count is not itself a penalty',()=>{const x=good();x.coverage='incomplete but truthfully disclosed';x.featureCount=1;assert.equal(assessCreative(x).status,'STRUCTURALLY_COMPLETE');});
test('nested policy weights and vetoes cannot be mutated',()=>{assert.throws(()=>{policy.dimensions.U=0;},TypeError);assert.throws(()=>{policy.vetoes[0].allowNotApplicable=true;},TypeError);});

test('exact decimal threshold and no rounding of overprecision',()=>{const x=good();[85,85,89,97,96,98].forEach((n,i)=>x.scores[Object.keys(policy.dimensions)[i]].score=n);assert.equal(assessCreative(x).evs,90);assert.equal(assessCreative(x).status,'STRUCTURALLY_COMPLETE');x.scores.R.score=97.99;assert.equal(assessCreative(x).status,'HOLD');x.scores.R.score=98.001;assert.equal(assessCreative(x).evs,null);});
test('fragment aliases are one document, not two examples',()=>{for(const kind of ['external','internal']){const x=good();x.references.filter(r=>r.kind===kind).forEach((r,i)=>r.url='https://'+kind+'.example/#'+i);assert.equal(assessCreative(x).status,'HOLD');}});

// Three-hat engineering is separate from independent creative acceptance.
// Synthetic records exercise structure only; they do not establish actual eligibility.
const hatContext={...context,engineeringRisk:'moderate',sameAgentEngineeringEligible:true};
function threeHat(){const x=good();x.engineeringReview={head,reviewer:x.implementer,independence:'SAME-AGENT',method:'three-hat-v1',risk:'moderate',riskRationale:'fixture',status:'ACCEPTED',evidence,hats:Object.fromEntries(['white','black','red'].map(h=>[h,{findings:h+' fixture',evidence,disposition:'CLEAR'}]))};return x;}
test('eligible three-hat engineering retains independent creative acceptance',()=>{assert.equal(assessCreative(threeHat(),hatContext).status,'STRUCTURALLY_COMPLETE');});
test('eligible high-risk three-hat requires externally resolved eligibility',()=>{const x=threeHat();x.engineeringReview.risk='high';assert.equal(assessCreative(x,{...hatContext,engineeringRisk:'high'}).status,'STRUCTURALLY_COMPLETE');assert.equal(assessCreative(x,{...hatContext,engineeringRisk:'high',sameAgentEngineeringEligible:false}).status,'HOLD');});
test('eligible low-risk three-hat',()=>{const x=threeHat();x.engineeringReview.risk='low';assert.equal(assessCreative(x,{...hatContext,engineeringRisk:'low'}).status,'STRUCTURALLY_COMPLETE');});
for(const [name,mut,c] of [
 ['missing external risk',()=>{},context],
 ['critical self-review',x=>{x.engineeringReview.risk='critical';},{...hatContext,engineeringRisk:'critical'}],
 ['mismatched declared risk',x=>{x.engineeringReview.risk='low';}],
 ['unknown eligibility',()=>{},{...hatContext,sameAgentEngineeringEligible:undefined}],
 ['false eligibility',()=>{},{...hatContext,sameAgentEngineeringEligible:false}],
 ['receipt cannot self-authorize',x=>{x.sameAgentEngineeringEligible=true;},context],
 ['no method',x=>{delete x.engineeringReview.method;}],
 ['no risk rationale',x=>{delete x.engineeringReview.riskRationale;}],
 ['missing white hat',x=>{delete x.engineeringReview.hats.white;}],
 ['missing black evidence',x=>{x.engineeringReview.hats.black.evidence=[];}],
 ['unresolved red finding',x=>{x.engineeringReview.hats.red.disposition='BLOCKING';}],
 ['empty findings',x=>{x.engineeringReview.hats.red.findings=' ';}],
 ['incorrect reviewer identity',x=>{x.engineeringReview.reviewer='another';}],
 ['stale engineering review',x=>{x.engineeringReview.head='b'.repeat(40);}],
 ['creative self-review',x=>{x.creativeReview.reviewer=x.implementer;}],
 ['failed creative veto',x=>{x.vetoes.purpose.status='VIOLATION';}],
 ['missing creative score',x=>{delete x.scores.U;}],
 ['owner not authorized',()=>{},{...hatContext,ownerAuthorizationVerified:false}]
])test('three-hat attack: '+name,()=>{const x=threeHat();mut(x);assert.equal(assessCreative(x,c??hatContext).status,'HOLD');});

// 2.1: separately evidenced same-agent creative and engineering reviews.
const creativeContext={...hatContext,creativeRisk:'moderate',sameAgentCreativeEligible:true};
function creativeHats(){const x=threeHat();x.creativeReview={...x.engineeringReview,hats:Object.fromEntries(['white','black','red'].map(h=>[h,{findings:h+' creative fixture',evidence,disposition:'CLEAR'}]))};x.fiveSecond={...x.fiveSecond,evaluator:'builder',blind:false,kind:'synthetic'};return x;}
test('both three-hat disciplines can use active agent',()=>assert.equal(assessCreative(creativeHats(),creativeContext).status,'STRUCTURALLY_COMPLETE'));
test('same-agent creative plus independent engineering',()=>{const x=creativeHats();x.engineeringReview=good().engineeringReview;assert.equal(assessCreative(x,creativeContext).status,'STRUCTURALLY_COMPLETE');});
for(const [name,mut,c] of [
 ['no external creative eligibility',()=>{},hatContext],
 ['false eligibility',()=>{},{...creativeContext,sameAgentCreativeEligible:false}],
 ['critical risk',x=>{x.creativeReview.risk='critical';},{...creativeContext,creativeRisk:'critical'}],
 ['risk downgrade',x=>{x.creativeReview.risk='low';}],
 ['unresolved veto',x=>{x.vetoes.purpose.status='VIOLATION';}],
 ['missing score evidence',x=>{x.scores.V.evidence=[];}],
 ['missing hat',x=>{delete x.creativeReview.hats.black;}],
 ['unresolved hat',x=>{x.creativeReview.hats.red.disposition='BLOCKING';}],
 ['missing hat evidence',x=>{x.creativeReview.hats.white.evidence=[];}],
 ['wrong reviewer',x=>{x.creativeReview.reviewer='other';}],
 ['forged blind test',x=>{x.fiveSecond.blind=true;}],
 ['forged human test',x=>{x.fiveSecond.kind='human';}],
 ['stale creative head',x=>{x.creativeReview.head='b'.repeat(40);}],
 ['missing engineering evidence',x=>{x.engineeringReview.evidence=[];}],
 ['owner not authorized',()=>{},{...creativeContext,ownerAuthorizationVerified:false}]
])test('creative three-hat attack: '+name,()=>{const x=creativeHats();mut(x);assert.equal(assessCreative(x,c??creativeContext).status,'HOLD');});
