"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {assess}=require("../scripts/benchmark-maritime-program.cjs"),{planProgram}=require("../scripts/lib/maritime-program.cjs");
const root=path.resolve(__dirname,".."),dir="docs/programs/great-lakes-maritime",read=p=>fs.readFileSync(path.join(root,p),"utf8"),json=p=>JSON.parse(read(p)),exists=p=>fs.existsSync(path.join(root,p));
const actualP=json(dir+"/portfolio.json"),r=json("benchmarks/tool-network-registry.json"),rules=json(dir+"/rules.json"),research=json(dir+"/research.json"),history=json(dir+"/history.json"),actualExecution=json(dir+"/execution.json"),copy=x=>JSON.parse(JSON.stringify(x));
// Controller fixtures include an unfinished contract and unclaimed Soo task.
const p=copy(actualP);p.queue.find(x=>x.id==="M-11").state="ready";p.queue.find(x=>x.id==="M-01").state="ready";const execution={version:1,checkpoints:[]},base=assess(p,r,exists,read("public/assets/freighters-waterways.js"));
test("current committed program and evidence ledger reconcile",()=>{const a=assess(actualP,r,exists,read("public/assets/freighters-waterways.js"));assert.deepEqual(planProgram(actualP,r,rules,research,history,actualExecution,a,exists).errors,[]);});
const now=Date.parse("2026-12-14T12:31:00Z"),head="7d2441b08adf0897063424dfc370140eee69ce8a",other="ea3afb5ec896512791061d74daa87fba43b563e9";
const context={checkedAt:"2026-12-14T12:30:00Z",mainHealthy:true,scopeChecked:true,growthEligible:p.queue.map(q=>q.id),openPRs:[],prCap:5};
const run=(o={})=>planProgram(o.p||p,o.r||r,o.rules||rules,o.research||research,o.history||history,o.execution||execution,o.base||base,exists,Object.hasOwn(o,"context")?o.context:context,now);
const cp={id:"test-checkpoint",itemId:"M-01",pr:999,head,asOf:"2026-12-14",phase:"implementation",attempts:1,minutes:15,evidence:["lib/vessel-passage-intelligence.cjs"],next:"finish bounded test",reason:"interrupted"};
const live={...context,openPRs:[{number:999,head,itemId:"M-01"}]},ledger=(x=cp)=>({version:1,checkpoints:[x]}),state=(o,id)=>o.controller.dispositions.find(x=>x.id===id).state;
test("actual source-backed scout enriches existing ideas, flags overlap and proposes research only",()=>{const a=run({context:null});assert.deepEqual(a.errors,[]);assert.ok(a.scout.newCount>=1);assert.ok(a.scout.overlapCount>=1);assert.ok(a.scout.observations.some(x=>x.classification==="enrich-existing"));assert.ok(a.scout.observations.every(x=>x.next.includes("never automatic build")));assert.equal(a.controller.next.state,"advisory");assert.ok(a.capability.every(x=>x.status==="research-not-validated"));});
test("scout detects duplicate and unmapped aliases; registry discovery does not auto-publish",()=>{const x=copy(research);x.observations.push(x.observations[0]);assert.ok(run({research:x}).errors.some(x=>x.includes("duplicate")));const y=copy(r);y.tools.push({id:"new-port",cluster:"great-lakes-shipping",canonical:"https://chrisizworski.com/new-port/"});assert.ok(run({r:y}).scout.unclassified.some(x=>x.id==="new-port"));});
test("shared capability analyzer finds multi-location transfer opportunities without promising outcomes",()=>{const a=run();assert.ok(a.capability.find(x=>x.id==="arrival-contract").transferCount>1);assert.ok(a.capability.find(x=>x.id==="saved-waterway").targets.every(x=>!p.locations.find(l=>l.id===x.id).hubKey));assert.ok(a.capability.every(x=>x.proof));});
test("history compares like metrics, preserves unknown and rejects commercial score",()=>{const a=run();assert.equal(a.history.comparison.find(x=>x.dimension==="commercial").delta,null);const b=copy(base);b.dimensions.geography.points+=0.5;assert.equal(run({base:b}).history.comparison.find(x=>x.dimension==="geography").delta,Math.round((a.history.comparison.find(x=>x.dimension==="geography").delta+0.5)*100)/100);const c=copy(p);c.targets.june+=1;assert.equal(run({p:c}).history.comparison.find(x=>x.dimension==="geography").status,"not-comparable");const h=copy(history);h.entries[0].dimensions.commercial=10;assert.ok(run({history:h}).errors.length);});
test("controller respects dependencies, growth ordering, red main, stale context and cap",()=>{assert.equal(state(run(),"M-04"),"hold");assert.equal(state(run(),"M-07"),"hold");assert.equal(run({context:{...context,mainHealthy:false}}).controller.next,null);assert.equal(run({context:{...context,growthEligible:[]}}).controller.next,null);assert.equal(run({context:{...context,openPRs:Array.from({length:5},(_,i)=>({number:i+1,head,itemId:null}))}}).controller.next,null);assert.equal(run({context:{...context,checkedAt:"2026-12-13T12:30:00Z"}}).controller.next.state,"advisory");});
test("interrupted checkpoint resumes; advanced same-PR head gets reconciliation first, different PR holds",()=>{assert.equal(run({execution:ledger(),context:live}).controller.next.state,"resume");assert.equal(run({execution:ledger(),context:live}).controller.next.checkpoint.next,cp.next);const advanced=run({execution:ledger(),context:{...live,openPRs:[{number:999,head:other,itemId:"M-01"}]}}).controller.next;assert.equal(advanced.state,"reconcile");assert.equal(advanced.id,"M-01");assert.equal(advanced.liveHead,other);assert.equal(advanced.checkpoint.head,head);assert.equal(state(run({execution:ledger(),context:{...live,openPRs:[{number:998,head:other,itemId:"M-01"}]}}),"M-01"),"hold");assert.equal(run({context:live}).controller.next.state,"reconcile");});
test("bounded retry and time limit redirect; cyclic dependencies invalidate planner",()=>{assert.equal(state(run({execution:ledger({...cp,attempts:rules.maxAttempts}),context:live}),"M-01"),"hold");assert.equal(state(run({execution:ledger({...cp,minutes:rules.maxMinutes}),context:live}),"M-01"),"hold");const rr=copy(rules);rr.dependencies["M-01"]=["M-04"];assert.ok(run({rules:rr}).errors.some(x=>x.includes("cycle")));});
test("checkpoint cannot rewind attempts or close without evidence",()=>{const x={version:1,checkpoints:[cp,{...cp,id:"cp-2",attempts:0}]};assert.ok(run({execution:x}).errors.some(x=>x.includes("regression")));assert.ok(run({execution:ledger({...cp,phase:"done",evidence:[]})}).errors.some(x=>x.includes("Completion")));});

test("resumed work cannot bypass red main or growth scope; existing claim may resume at cap",()=>{assert.equal(run({execution:ledger(),context:{...live,mainHealthy:false}}).controller.next,null);assert.equal(state(run({execution:ledger(),context:{...live,growthEligible:[]}}),"M-01"),"hold");const atCap={...live,openPRs:[...live.openPRs,...Array.from({length:4},(_,i)=>({number:i+1,head,itemId:null}))]};assert.equal(run({execution:ledger(),context:atCap}).controller.next.state,"resume");});
test("dependency cannot unlock from a queue label or checkpoint alone",()=>{const q=copy(p);q.queue.find(x=>x.id==="M-01").state="done";assert.equal(state(run({p:q}),"M-01"),"hold");assert.equal(state(run({p:q}),"M-04"),"hold");const done={...cp,phase:"done"};assert.equal(state(run({execution:ledger(done)}),"M-01"),"hold");assert.equal(state(run({p:q,execution:ledger(done)}),"M-01"),"done");assert.equal(state(run({p:q,execution:ledger(done)}),"M-04"),"eligible");});

test("existing decisions and useful handoffs precede expansion by default",()=>{
 const a=run();
 assert.equal(a.controller.next.id,"M-01");
 const eligible=a.controller.ranked.map(x=>x.id);
 for(const id of ["M-11","M-03","M-09","M-05","M-02"])assert.ok(eligible.includes(id));
 assert.ok(eligible.indexOf("M-11")<eligible.indexOf("M-02"));
 assert.ok(eligible.indexOf("M-03")<eligible.indexOf("M-02"));
 assert.ok(eligible.indexOf("M-09")<eligible.indexOf("M-05"));
 const b=run({context:{...context,growthEligible:["M-02","M-03","M-05"]}});
 assert.equal(b.controller.next.id,"M-03");
});
test("one qualified port unlocks build without closing rolling M-02; absent qualification still holds",()=>{const x=copy(p);assert.equal(state(run({p:x}),"M-07"),"hold");const candidate=x.candidates[0];candidate.state="qualified";candidate.evidence=Object.fromEntries(["demand","rights","coverage","intent","viewpoint","season"].map(k=>[k,"docs/programs/great-lakes-maritime/M02_THUNDER_BAY_EVIDENCE_20261214.md"]));const b=assess(x,r,exists,read("public/assets/freighters-waterways.js"));const a=run({p:x,base:b,context:{...context,growthEligible:["M-07","M-02","M-03","M-05"],investmentOrder:["M-07"]}});assert.deepEqual(a.errors,[]);assert.equal(a.controller.next.id,"M-07");assert.equal(state(a,"M-02"),"eligible");});
test("priority bands are exhaustive and cannot bypass source or release eligibility",()=>{const rr=copy(rules);rr.priorityBands[0].items.push("M-03");assert.ok(run({rules:rr}).errors.some(x=>x.includes("priority band item")));const missing=copy(rules);missing.priorityBands[0].items.pop();assert.ok(run({rules:missing}).errors.some(x=>x.includes("Missing priority band")));const blocked=run({context:{...context,growthEligible:["M-07"]}});assert.equal(blocked.controller.next,null);});

test("compact planner returns a bounded list and names the commercial decision rule",()=>{
 const {execFileSync}=require("node:child_process");
 const output=JSON.parse(execFileSync(process.execPath,["scripts/maritime-program.cjs","--next"],{cwd:root,encoding:"utf8"}));
 assert.deepEqual(output.errors,[]);
 assert.match(output.objective,/sustained incremental site revenue/i);
 assert.ok(output.alternatives.length<=3);
 for(const row of output.alternatives){
  assert.notEqual(row.id,output.next?.id);
  assert.deepEqual(Object.keys(row).sort(),["id","priority","priorityBand","scope","state"]);
 }
});
test("only fresh eligible ID order can override the existing tool default",()=>{
 const order={...context,investmentOrder:["M-07","M-09","M-11"]};
 assert.equal(run({context:order}).controller.next.id,"M-09"); // unqualified port stays held
 assert.equal(run({context:{...order,mainHealthy:false}}).controller.next,null);
 assert.equal(run({context:{...order,growthEligible:["M-11"]}}).controller.next.id,"M-11");
 assert.equal(run({context:{...order,checkedAt:"2026-12-13T12:30:00Z"}}).controller.next.id,"M-01");
 for(const bad of [["M-09","M-09"],["unknown"],[{"score":1}],42,null]){
  const x=run({context:{...context,investmentOrder:bad}});
  assert.ok(x.errors.some(e=>e.includes("investment order")));
  assert.equal(x.controller.next,null);
 }
});

test('all four seasons reorder only available maritime decisions',()=>{
 const fixture=copy(actualP), ledger=copy(actualExecution);
 const ready=["M-12","M-13","M-14","M-15","M-09"];
 for(const q of fixture.queue)if(ready.includes(q.id))q.state="ready";
 ledger.checkpoints=ledger.checkpoints.filter(c=>!ready.includes(c.itemId));
 const plan=(iso,context=null)=>planProgram(fixture,r,rules,research,history,ledger,base,exists,context,Date.parse(iso)).controller;
 const dec=plan("2026-12-15T12:00:00Z");
 assert.equal(dec.next.id,"M-12");
 assert.ok(dec.ranked.some(row=>row.id==="M-13"));
 assert.equal(dec.dispositions.find(row=>row.id==="M-11").state,"done");
 assert.ok(!plan("2027-07-15T12:00:00Z").ranked.some(row=>row.id==="M-12"));
 assert.equal(plan("2027-02-01T04:00:00Z").next.id,"M-12");
 assert.equal(plan("2027-02-01T05:00:00Z").next.id,"M-13");
 for (const [day,expected] of [["05-15","M-13"],["05-16","M-14"],["07-15","M-14"],
   ["09-15","M-15"],["11-16","M-12"],["12-15","M-12"]])
  assert.equal(plan("2027-"+day+"T12:00:00Z").next.id,expected,day);
 const checkedAt="2027-02-15T10:00:00Z";
 assert.equal(plan(checkedAt,{...context,checkedAt,growthEligible:["M-09"]}).next.id,"M-09");
 assert.equal(plan(checkedAt,{...context,checkedAt,mainHealthy:false}).next,null);
 assert.equal(plan(checkedAt,{...context,checkedAt,investmentOrder:["M-09"]}).next.id,"M-09");
});
