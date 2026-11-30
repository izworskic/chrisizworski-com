'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {assess,receiptStatus,day}=require('../docs/research/watercraft-rules/engine.cjs');
const base={state:'MT',date:'2026-11-30',craft:{kind:'rigid',motorized:false},station:'none-confirmed',ruleEvidence:'reviewed-fixture',lastContact:'2026-11-20',nonresident:true,entering:true,exposure:'none-confirmed',flatheadOutside:false,divideWest:false,ballast:false,localZone:'ordinary'};
const proof={state:'ID',sameCraft:true,authorized:true,receipt:true,prohibited:false,sealRequired:true,sealIntact:true,inspectedOn:'2026-11-21',validThrough:'2026-12-01'};
const run=(p={})=>assess({...base,...p});
const row=(r,id)=>r.rows.find(x=>x.id===id);
const status=(p,id)=>row(run(p),id).status;
const candidate=(p,id='prelaunch-candidate')=>row(run({state:'WY',...p}),id).reason.split(': ').at(-1);
test('MT ordinary entry recognizes documented ID and WY receipts only if no encountered station',()=>{
 for(const state of ['ID','WY']) assert.equal(status({receipt:{...proof,state}},'prelaunch'),'conditional-receipt');
 assert.equal(status({receipt:proof,station:'open-encountered'},'prelaunch'),'required');
 assert.equal(status({receipt:proof,station:'closed-only'},'prelaunch'),'required');
});
test('MT independent watershed and ballast conditions never disappear',()=>{
 assert.equal(status({receipt:proof,flatheadOutside:true},'flathead'),'required');
 assert.equal(status({receipt:proof,flatheadOutside:true},'prelaunch'),'required');
 assert.equal(status({receipt:proof,divideWest:true,ballast:true},'ballast'),'required');
 assert.equal(status({flatheadOutside:null},'flathead'),'unknown');
});
test('receipt expiry and future inspection, wrong craft, broken seal and post-inspection water contact',()=>{
 assert.equal(receiptStatus(proof,'2026-12-02',base.lastContact),'expired');
 assert.equal(receiptStatus(proof,'2026-12-01',base.lastContact),'usable');
 for(const p of [{sameCraft:false},{sealIntact:false},{authorized:false},{receipt:false},{inspectedOn:'2026-12-01'},{prohibited:true}])
  assert.equal(receiptStatus({...proof,...p},base.date,base.lastContact),'invalid');
 assert.equal(receiptStatus(proof,base.date,'2026-11-22'),'invalid');
 assert.equal(receiptStatus(proof,base.date,'2026-11-21'),'invalid');
 assert.equal(receiptStatus({...proof,afterLastContact:true},base.date,'2026-11-21'),'usable');
 assert.equal(receiptStatus(proof,base.date,null),'unknown');
});
test('ID no automatic MT reciprocity and distinct local containment',()=>{
 assert.equal(status({state:'ID',receipt:{...proof,state:'MT'}},'prelaunch'),'required');
 assert.equal(status({state:'ID',localZone:'mid-snake-common'},'local-decontamination'),'required');
 assert.equal(status({state:'ID',localZone:'mid-snake-conflict'},'local-decontamination'),'unknown');
 assert.equal(status({state:'ID',station:'open-encountered',craft:{kind:'paddleboard',motorized:false}},'roadside'),'required');
});
test('WY revised seasonal boundary for rigid craft: candidate only',()=>{
 for(const [date,expected] of [['2026-11-30','required'],['2026-12-01','not-triggered'],['2027-02-28','not-triggered'],['2027-03-01','required']]) {
  assert.equal(candidate({date}),expected);
  assert.equal(status({state:'WY',date},'prelaunch-candidate'),'unknown');
 }
 assert.equal(candidate({date:'2026-12-01',exposure:'within-30-days'}),'required');
 assert.equal(candidate({date:'2026-12-01',exposure:'unknown'}),'unknown');
});
test('WY revision cutoff and vessel length boundaries are not universal exemptions',()=>{
 assert.equal(candidate({date:'2026-10-31',lastContact:'never',craft:{kind:'paddleboard',motorized:false}}),'unknown');
 assert.equal(candidate({date:'2026-11-01',lastContact:'never',craft:{kind:'paddleboard',motorized:false}}),'not-triggered');
 assert.equal(candidate({craft:{kind:'inflatable',motorized:false,lengthFt:10}}),'not-triggered');
 assert.equal(candidate({craft:{kind:'inflatable',motorized:false,lengthFt:10.01}}),'required');
 assert.equal(candidate({craft:{kind:'inflatable',motorized:true,lengthFt:9}}),'required');
 assert.equal(status({state:'WY',station:'open-encountered',craft:{kind:'paddleboard',motorized:false}},'roadside-exemption-conflict'),'unknown');
 assert.equal(status({state:'WY',station:'open-encountered'},'roadside'),'unknown');
});
test('WY foreign reciprocity and unavailable stations never establish clearance',()=>{
 assert.equal(candidate({receipt:proof}),'unknown');
 assert.equal(candidate({receipt:{...proof,state:'WY'}}),'conditional-receipt');
 assert.equal(candidate({station:'closed-only',date:'2026-12-01'}),'unknown');
 assert.equal(status({state:'WY',station:'unknown'},'station-alternative'),'unknown');
});
test('source failure, stale, conflict and indexed-only cannot certify launch',()=>{
 for(const state of ['MT','ID','WY']) for(const ruleEvidence of ['reviewed-fixture','indexed-only','unavailable','conflict','stale']) {
  const r=run({state,ruleEvidence});
  assert.equal(r.visitorClearance,false);assert.equal(r.productionEligible,false);
  if(ruleEvidence!=='reviewed-fixture') {
    assert.equal(row(r,'authority').status,'unknown');
    assert.ok(r.rows.every(x=>x.status==='unknown'));
  }
 }
});
test('strict calendar, unknown facts, and unsupported inputs',()=>{
 for(const d of ['2026-02-30','2026-2-01','2026-13-01']) assert.throws(()=>day(d));
 assert.equal(day('2028-02-29')-day('2028-02-28'),1);
 assert.throws(()=>run({state:'UT'}));
 assert.throws(()=>run({station:false}));
 assert.throws(()=>run({lastContact:'2026-12-01'}));
 assert.equal(status({date:'2027-03-01'},'rule-date'),'unknown');
 assert.equal(status({nonresident:null},'pass'),'unknown');
});
test('deterministic replay',()=>assert.deepEqual(run({receipt:proof}),run({receipt:proof})));

test('Idaho infested-water exposure is independent of interstate entry',()=>{
 assert.equal(status({state:'ID',entering:false,exposure:'within-30-days'},'prelaunch'),'required');
 assert.equal(status({state:'ID',entering:false,exposure:'within-30-days'},'decontamination'),'required');
 assert.equal(status({state:'ID',entering:false,exposure:'unknown'},'prelaunch'),'unknown');
 assert.equal(status({state:'ID',entering:false,localZone:'mid-snake-common'},'prelaunch'),'required');
 assert.equal(status({state:'ID',entering:false,localZone:'mid-snake-conflict'},'prelaunch'),'unknown');
 assert.equal(status({state:'ID',entering:false},'drain-plugs'),'required');
});
test('uncertain seal status and prohibition cannot satisfy receipt',()=>{
 assert.equal(receiptStatus({...proof,sealRequired:null},base.date,base.lastContact),'unknown');
 assert.equal(receiptStatus({...proof,prohibited:null},base.date,base.lastContact),'invalid');
});
test('out-of-snapshot results never carry an affirmative status',()=>{
 for(const state of ['MT','ID','WY']) assert.ok(run({state,date:'2027-03-01'}).rows.every(x=>x.status==='unknown'));
});

test('Idaho sticker exemption has strict length and motorization gates independent of roadside inspection',()=>{
 for(const [lengthFt,motorized,expected] of [[9.99,false,'not-triggered'],[10,false,'required'],[9,true,'required'],[9,null,'unknown']]) {
   const p={state:'ID',station:'open-encountered',craft:{kind:'inflatable',lengthFt,motorized}};
   assert.equal(status(p,'sticker'),expected);assert.equal(status(p,'roadside'),'required');
 }
});
test('Wyoming unmodeled classifications and motor registration do not infer decal status',()=>{
 assert.equal(candidate({craft:{kind:'other',motorized:false}}),'unknown');
 assert.equal(candidate({craft:{kind:'rigid',motorized:true}},'decal-candidate'),'unknown');
});

test('station source probe refuses incomplete, duplicate and invalid coordinate evidence',()=>{
 const {points}=require('../docs/research/watercraft-rules/source-probe.cjs');
 const a={spatialReference:{wkid:4326},objectIdFieldName:'OBJECTID',features:[{attributes:{OBJECTID:1},geometry:{x:-110,y:45}}]};
 assert.equal(points(a,1).validatedPoints,1);
 assert.throws(()=>points(a,2));assert.throws(()=>points({...a,features:[...a.features,...a.features]},2));
 assert.throws(()=>points({...a,spatialReference:{wkid:3857}},1));
 assert.throws(()=>points({...a,features:[{attributes:{OBJECTID:1},geometry:{x:200,y:45}}]},1));
 assert.equal(points({features:[]},0).coverage,'empty-unverified');
});

test('route replay distinguishes opposite carriageway, missing access and schedule from a candidate encounter',()=>{
 const {closest,disposition}=require('../docs/research/watercraft-rules/route-replay.cjs');
 const p=[-116,47], east=[[-116.01,47],[-115.99,47]], west=[...east].reverse();
 assert.ok(closest(p,east).distanceM<1); assert.equal(Math.round(closest(p,east).bearing),90);assert.equal(Math.round(closest(p,west).bearing),270);
 const a={near:true,routeDirection:'east',stationDirection:'east',access:'verified',schedule:'verified-open'};
 assert.equal(disposition(a),'candidate-encounter');assert.equal(disposition({...a,routeDirection:'west'}),'opposite-direction');
 assert.equal(disposition({...a,access:'closed'}),'access-closed');assert.equal(disposition({...a,access:'unknown'}),'entrance-unverified');
 assert.equal(disposition({...a,schedule:'closed'}),'seasonally-closed');assert.equal(disposition({...a,schedule:'unknown'}),'schedule-unverified');
 assert.throws(()=>closest(p,[[1,2],[1,2]]));
});

test('station normalization preserves Montana names and role-specific nearby IDs',()=>{
 const {stationFacts}=require('../docs/research/watercraft-rules/route-replay.cjs');
 const {candidatePairs}=require('../docs/research/watercraft-rules/reconcile.cjs');
 const make=(name,id,x,y)=>({attributes:{OBJECTID:id,STATIONNM:name,CREATOR:'not-public',DIRECTION:'Eastbound'},geometry:{x,y}});
 const a=stationFacts([make('St. Regis',1,-115.24,47.32)],'MT-layer-18')[0];
 assert.equal(a.name,'St. Regis');assert.equal(a.facts.CREATOR,undefined);
 const b=stationFacts([make('St Regis',1,-115.24,47.3201)],'MT-layer-19')[0];
 const c=stationFacts([make('Office',2,-115.24,47.3201)],'MT-layer-19')[0];
 const pairs=candidatePairs([a,b,c]);
 assert.ok(pairs.some(p=>p.disposition==='possible-duplicate'&&p.crossLayer));
 assert.ok(pairs.some(p=>p.disposition==='distinct-or-unresolved-roles'));
 assert.ok(pairs.every(p=>!p.merged));
});
test('dated station evidence does not promote future dates or operating-year flags to open now',()=>{
 const {schedule,reconcile}=require('../docs/research/watercraft-rules/reconcile.cjs');
 const s={source:'ID-stations',name:'Huetter',facts:{Open2026:'Yes',Opening_Date:'2026-05-08',Closing_Date:'2026-09-30'}};
 assert.equal(schedule(s,'2026-11-30'),'outside-published-season');
 assert.equal(schedule(s,'2026-09-30'),'in-published-season-hours-unverified');
 assert.equal(schedule(s,'2027-06-01'),'schedule-unverified');
 assert.equal(schedule({...s,facts:{Open2026:'No',Opening_Date:'2024-01-01'}},'2026-11-30'),'not-listed-operating-this-year');
 assert.match(reconcile(s,'I90-west','2026-11-30').access,/closure/);
 assert.equal(reconcile(s,'I90-east','2026-11-30').routeAccepted,false);
 const mt={source:'MT-layer-18',facts:{DIRECTION:'Eastbound',HOURSDAYS:'CLOSED FOR THE SEASON'}};
 assert.equal(reconcile(mt,'I90-west','2026-11-30').directionEvidence,'opposite-direction-candidate');
 assert.equal(schedule(mt,'2027-03-01'),'schedule-unverified');
 assert.equal(schedule({source:'MT-layer-19',facts:{YEAR:'2023',OPERATNAL:'Y'}},'2026-11-30'),'stale-or-undated-partner-record');
});

test('closed Montana overlays group exact ID and point only; roles and ambiguous identities survive',()=>{
 const {inventory}=require('../docs/research/watercraft-rules/reconcile.cjs');
 const mk=(source,id,name,point)=>({source,recordId:source+':'+id,name,point,facts:{}});
 const p=[-115,47],a=mk('MT-layer-18',1,'St. Regis',p),b=mk('MT-layer-17',1,null,p),
 c=mk('MT-layer-17',2,null,p),d=mk('ID-stations',1,'Office',p),e=mk('ID-stations',2,'Roving Crew',p);
 const q=inventory([a,b,c,d,e]);
 assert.equal(q.rawCount,5);assert.equal(q.overlayAssociations,1);assert.equal(q.workingServiceRecords,4);
 assert.deepEqual(q.unresolvedOverlays,[c.recordId]);assert.equal(q.physicalEntranceCount,null);
 assert.equal(inventory([a,b,mk('MT-layer-19',1,'Another role',p)]).overlayAssociations,0);
 assert.equal(inventory([a,mk('MT-layer-17',1,null,[-115,47.000001])]).overlayAssociations,0);
});
test('transportation source marker match never establishes entrance geometry',async()=>{
 const {probeEntrances,references}=require('../docs/research/watercraft-rules/entrance-evidence.cjs');
 const out=await probeEntrances(async url=>({body:references.find(r=>r.source===url).markers.join(' '),started:'2026-11-30',sha256:'fixture'}));
 assert.ok(out.every(x=>x.status==='reference-delivered'&&x.entranceGeometry===null&&!x.entranceAccepted));
 const bad=await probeEntrances(async()=>({body:'access denied',started:'2026-11-30',sha256:'fixture'}));
 assert.ok(bad.every(x=>x.status==='reference-unverified'&&!x.entranceAccepted));
});

test('St Regis encounter requires independent entrance, connectivity, operation and signage',()=>{
 const {acceptance,validateRampResponse}=require('../docs/research/watercraft-rules/st-regis-pilot.cjs');
 const a={identity:'verified',direction:'verified',roadGeometry:'verified',entrance:'verified',connectivity:'verified',operating:'verified',postedDirections:'verified'};
 assert.equal(acceptance(a).encounterVerified,true);
 for(const key of Object.keys(a)) assert.equal(acceptance({...a,[key]:'unknown'}).encounterVerified,false);
 assert.equal(acceptance({...a,operating:'closed'}).disposition,'closed-station-no-inspection-available');
 assert.equal(acceptance(a).visitorClearance,false);
 const j={spatialReference:{wkid:4326},features:[{attributes:{OBJECTID:1,ROUTE_NAME:'Drexel'},geometry:{paths:[[[-115.25,47.32],[-115.24,47.32]]]}}]};
 assert.equal(validateRampResponse(j,[-115.245,47.32])[0].distanceM,0);
 assert.throws(()=>validateRampResponse({...j,exceededTransferLimit:true},[-115.245,47.32]));
 assert.throws(()=>validateRampResponse({...j,spatialReference:{wkid:32100}},[-115.245,47.32]));
});
