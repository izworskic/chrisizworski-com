'use strict';
const fs=require('node:fs'),path=require('node:path'),c=require('./contract.json');
const root=path.resolve(__dirname,'../..');
const ok=(x,m)=>{if(!x)throw Error(m)};
const str=s=>typeof s==='string'&&s.trim().length>0;
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/i.test(s);
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
function doctor(){const missing=c.requiredFiles.filter(p=>!fs.existsSync(path.join(root,p)));return {status:missing.length?'INCOMPLETE':'FILES_PRESENT',missing,providerAccess:'NOT VERIFIED',release:'NOT AUTHORIZED'}}
function route(x){
 ok(obj(x)&&c.modes.includes(x.mode)&&Object.hasOwn(c.routes,x.kind),'classify task');
 const r=c.routes[x.kind],systems=new Set(r.systems),gates=new Set(c.baseGates);
 if(x.analytical===true)systems.add('PY-001');
 if(x.visitorFacing===true&&x.substantial===true){systems.add('EX-001');if(x.existingTool===true)systems.add('EX-002')}
 if(x.searchFacing===true)systems.add('SE-001');
 if(x.liveData===true){systems.add('OP-001');gates.add('freshness');gates.add('sentinel')}
 if(x.interactive===true||systems.has('EX-001'))gates.add('browser');
 if(systems.has('EX-001'))gates.add('experience');
 if(systems.has('EX-002'))gates.add('foundry');
 if(systems.has('PY-001'))gates.add('science');
 return {mode:x.mode,systems:[...systems],lead:r.lead,gates:[...gates],explicitOnly:'NOT AUTHORIZED',status:'ADVISORY_CONFIRM_POLICY'};
}
function score(x){
 ok(obj(x)&&c.tiers.includes(x.tier)&&obj(x.guards)&&obj(x.ratings),'tier, guards and ratings required');
 const blocked=c.hardConstraints.filter(k=>x.guards[k]!=='PASS');if(blocked.length)return {status:'HOLD',blocked};
 ok(Number.isFinite(x.confidence)&&x.confidence>=0&&x.confidence<=1&&Number.isFinite(x.effort)&&x.effort>0,'confidence and lifecycle effort required');
 let low=0,high=0;const unknown=[];
 for(const [k,w] of Object.entries(c.weights)){const v=x.ratings[k];if(v==null||v.rating==null){unknown.push(k);high+=w;continue}ok(obj(v)&&Number.isInteger(v.rating)&&v.rating>=0&&v.rating<=5&&str(v.evidence),'rating requires evidence');low+=w*v.rating/5;high+=w*v.rating/5}
 return {status:unknown.length?'PARTIAL':'ADVISORY',tier:x.tier,range:[low,high],confidenceAdjusted:[low*x.confidence/x.effort,high*x.confidence/x.effort],unknown,release:'NOT AUTHORIZED'};
}
function inspect(r,currentHead){
 ok(obj(r)&&r.schemaVersion===1,'version required');for(const k of ['task','scope','ownerRepo','branch','lead','next'])ok(str(r[k]),'missing '+k);
 ok(Number.isInteger(r.pr)&&r.pr>0&&sha(r.head)&&c.modes.includes(r.mode)&&['low','high'].includes(r.risk),'PR, head, mode, risk required');
 ok(Array.isArray(r.systems)&&r.systems.includes('PE-001')&&obj(r.gates),'systems and gates required');
 if(currentHead!==undefined)ok(sha(currentHead),'current head required');
 const stale=currentHead!==undefined&&currentHead!==r.head;
 const required=new Set([...c.baseGates,...(r.systems.includes('EX-001')?['experience','browser']:[]),...(r.systems.includes('EX-002')?['foundry','browser']:[]),...(r.systems.includes('PY-001')?['science']:[]),...(r.liveData===true?['freshness','sentinel']:[]),...(r.interactive===true?['browser']:[])]);
 const outstanding=[];for(const k of new Set([...required,...Object.keys(r.gates)])){const g=r.gates[k];if(!obj(g)||g.status!=='PASS'||!str(g.evidence)||g.head!==r.head||stale||(k==='review'&&r.risk==='high'&&g.independence!=='INDEPENDENT'))outstanding.push(k)}
 return {status:stale?'STALE':outstanding.length?'INCOMPLETE':'STRUCTURAL_ONLY',outstanding,head:r.head,next:r.next,remoteEvidence:'NOT VERIFIED',release:'NOT AUTHORIZED'};
}
module.exports={doctor,route,score,inspect};
if(require.main===module){try{const cmd=process.argv[2],x=cmd==='doctor'?{}:JSON.parse(fs.readFileSync(0,'utf8'));const result=cmd==='doctor'?doctor():cmd==='route'?route(x):cmd==='score'?score(x):['handoff','resume','status','verify'].includes(cmd)?inspect(x.record||x,x.currentHead):null;ok(result,'unknown command');console.log(JSON.stringify(result,null,2))}catch(e){console.error('Invalid or incomplete input');process.exitCode=1}}
