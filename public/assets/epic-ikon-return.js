((r,f)=>{'use strict';const a=f(r);if(typeof module==='object'&&module.exports)module.exports=a;else r.EpicIkonReturn=a;})(typeof self!=='undefined'?self:this,root=>{
'use strict';
const STORAGE_KEY='ciz:epic-ikon-pass:plans:v1';
const MAX_SAVED_PLANS=5;
const PLAN_URL_KEYS=['pass','resort','date','used','reservation','days','peak','session','intent','origin','ability','arrival','last'];
const PASS_SHORT={epic:'Epic Pass',epicLocal:'Epic Local',epicDay:'Epic Day',ikon:'Ikon Pass',ikonBase:'Ikon Base',ikonSession:'Ikon Session'};
const VALID_INTENTS=['first','family','terrain','flexible'];

function isoSeasonDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';
 const ms=Date.parse(s+'T12:00:00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==s)return '';
 return s>='2026-11-01'&&s<='2027-05-31'?s:'';
}

function validEndDate(start,end,resort){
 if(resort!=='vail'||!end)return '';
 const e=isoSeasonDate(end);
 if(!e||e<start)return '';
 const days=Math.round((Date.parse(e+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000)+1;
 return days>=1&&days<=14?e:'';
}

function evaluatePlan(plan,E,V){
 if(!plan||!E||typeof E.evaluate!=='function')return {status:'UNKNOWN',title:'Unavailable'};
 const base=E.evaluate(plan);
 if(plan.resort==='vail'&&plan.endDate&&V&&typeof V.projectTripDates==='function'){
  const range=V.projectTripDates(E,plan,plan.endDate);
  if(!range||!range.valid)return {status:'UNKNOWN',title:'Invalid range'};
  const blocked=range.rows.filter(d=>d.verdict.status==='NO');
  const unresolved=range.rows.filter(d=>['UNKNOWN','CHECK','ACTION'].includes(d.verdict.status));
  if(blocked.length)return {status:'NO',title:blocked.length+' of '+range.rows.length+' days blocked'};
  if(unresolved.length)return {status:unresolved[0].verdict.status,title:unresolved[0].verdict.title};
 }
 return base;
}

function sanitizePlan(raw,E,V){
 if(!raw||typeof raw!=='object'||!E||!E.PASS_NAMES||!E.byId)return null;
 const pass=typeof raw.pass==='string'&&Object.prototype.hasOwnProperty.call(E.PASS_NAMES,raw.pass)?raw.pass:'';
 if(!pass)return null;
 const rObj=typeof raw.resort==='string'&&Object.prototype.hasOwnProperty.call(E.byId,raw.resort)?E.byId[raw.resort]:null;
 if(!rObj||rObj.brand!==(pass.startsWith('epic')?'epic':'ikon'))return null;
 const date=isoSeasonDate(raw.date);
 if(!date)return null;
 const endRaw=raw.endDate!=null?String(raw.endDate).trim():'';
 if(endRaw&&rObj.id==='vail'&&!validEndDate(date,endRaw,'vail'))return null;
 const endDate=validEndDate(date,endRaw,rObj.id);
 const udStr=raw.usedDays===undefined||raw.usedDays===null?'':String(raw.usedDays).trim();
 if(udStr!==''&&(!/^\d+$/.test(udStr)||Number(udStr)>366))return null;
 const resRaw=raw.reservationMade===undefined||raw.reservationMade===null||raw.reservationMade===''?'unknown':String(raw.reservationMade).trim();
 const reservationMade=['unknown','yes','no'].includes(resRaw)?resRaw:'unknown';
 const edtRaw=pass==='epicDay'&&raw.epicDayTotal!=null?String(raw.epicDayTotal).trim():'';
 const epicDayTotal=/^[1-7]$/.test(edtRaw)?edtRaw:'';
 const epRaw=pass==='epicDay'&&raw.epicPeak!=null?String(raw.epicPeak).trim():'';
 const epicPeak=epRaw==='yes'||epRaw==='no'?epRaw:'';
 const stRaw=pass==='ikonSession'&&raw.sessionTotal!=null?String(raw.sessionTotal).trim():'';
 const sessionTotal=['2','3','4'].includes(stRaw)?stRaw:'';
 const intRaw=raw.intent!=null?String(raw.intent).trim():'first';
 const intent=VALID_INTENTS.includes(intRaw)?intRaw:'first';
 const clean={pass,resort:rObj.id,date,endDate,usedDays:udStr,reservationMade,epicDayTotal,epicPeak,sessionTotal,intent};
 const verdict=evaluatePlan(clean,E,V);
 if(!verdict||verdict.status==='UNKNOWN')return null;
 return clean;
}

function planIdentity(plan){
 return plan?plan.pass+'|'+plan.resort+'|'+plan.date+'|'+(plan.endDate||''):'';
}

function makeIdNormalizer(E){
 return rawId=>{
  if(typeof rawId!=='string')return '';
  const parts=rawId.trim().split('|');
  if(parts.length<3||parts.length>4)return '';
  const [pass,resort,date,endRaw='']=parts;
  if(!E||!Object.prototype.hasOwnProperty.call(E.PASS_NAMES,pass))return '';
  const rObj=Object.prototype.hasOwnProperty.call(E.byId,resort)?E.byId[resort]:null;
  if(!rObj||rObj.brand!==(pass.startsWith('epic')?'epic':'ikon'))return '';
  if(!isoSeasonDate(date))return '';
  if(endRaw&&!validEndDate(date,endRaw,rObj.id))return '';
  return pass+'|'+rObj.id+'|'+date+'|'+(endRaw||'');
 };
}

function planToBaseline(plan,E,V){
 const v=evaluatePlan(plan,E,V);
 return {
  usedDays:plan.usedDays,
  reservationMade:plan.reservationMade,
  epicDayTotal:plan.epicDayTotal,
  epicPeak:plan.epicPeak,
  sessionTotal:plan.sessionTotal,
  intent:plan.intent,
  release:E?.RELEASE||'',
  status:v?.status||''
 };
}

function recordToPlan(rec,E,V){
 if(!rec||typeof rec.id!=='string')return null;
 const [pass,resort,date,endDate='']=rec.id.split('|');
 const b=rec.baseline||{};
 return sanitizePlan({
  pass,resort,date,endDate,
  usedDays:b.usedDays??'',
  reservationMade:b.reservationMade??'unknown',
  epicDayTotal:b.epicDayTotal??'',
  epicPeak:b.epicPeak??'',
  sessionTotal:b.sessionTotal??'',
  intent:b.intent??'first'
 },E,V);
}

function plansEqual(a,b){
 if(!a||!b)return false;
 return a.pass===b.pass&&a.resort===b.resort&&a.date===b.date&&(a.endDate||'')===(b.endDate||'')&&
  (a.usedDays||'')===(b.usedDays||'')&&(a.reservationMade||'unknown')===(b.reservationMade||'unknown')&&
  (a.epicDayTotal||'')===(b.epicDayTotal||'')&&(a.epicPeak||'')===(b.epicPeak||'')&&
  (a.sessionTotal||'')===(b.sessionTotal||'')&&(a.intent||'first')===(b.intent||'first');
}

function shortDate(iso){
 if(!isoSeasonDate(iso))return iso||'';
 const [,m,d]=iso.split('-');
 const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 return months[Number(m)-1]+' '+Number(d);
}

function planLabel(plan,E){
 const mName=E?.byId?.[plan?.resort]?.name||plan?.resort||'';
 const pName=PASS_SHORT[plan?.pass]||E?.PASS_NAMES?.[plan?.pass]||plan?.pass||'';
 const dSpan=plan?.endDate&&plan.endDate!==plan.date?shortDate(plan.date)+'–'+shortDate(plan.endDate):shortDate(plan?.date);
 return mName+' · '+dSpan+' · '+pName;
}

function planUrl(plan){
 if(!plan||!plan.pass||!plan.resort||!plan.date)return null;
 const u=new URL('https://chrisizworski.com/epic-ikon-pass/');
 u.searchParams.set('pass',plan.pass);
 u.searchParams.set('resort',plan.resort);
 u.searchParams.set('date',plan.date);
 if(plan.usedDays)u.searchParams.set('used',plan.usedDays);
 if(plan.reservationMade&&plan.reservationMade!=='unknown')u.searchParams.set('reservation',plan.reservationMade);
 if(plan.epicDayTotal)u.searchParams.set('days',plan.epicDayTotal);
 if(plan.epicPeak)u.searchParams.set('peak',plan.epicPeak);
 if(plan.sessionTotal)u.searchParams.set('session',plan.sessionTotal);
 if(plan.intent&&plan.intent!=='first')u.searchParams.set('intent',plan.intent);
 if(plan.resort==='vail'&&plan.endDate)u.searchParams.set('last',plan.endDate);
 return u.href;
}

function hasExplicitUrlPlan(search){
 if(!search||search.length<=1)return false;
 const p=new URLSearchParams(search);
 return PLAN_URL_KEYS.some(k=>p.has(k));
}

if(typeof window!=='undefined'&&window.document&&document.getElementById('calculator')&&window.CizMemory&&window.PassDecoder){
 const W=window,D=document,E=W.PassDecoder,V=W.EpicIkonV3||null,g=id=>D.getElementById(id);
 const store=W.CizMemory.createSavedList({key:STORAGE_KEY,maxItems:MAX_SAVED_PLANS,maxIdLength:96,normalizeId:makeIdNormalizer(E)});
 const host=g('mySavedPassChecks'),btn=g('save-plan'),note=g('save-plan-note'),app=()=>W.EpicIkonApp;
 let persisted=store.read(),autoRestored=false,focusTarget=null;
 const sa=(n,k,v)=>n.setAttribute(k,String(v));
 const track=(name,data)=>{
  try{W.va?.('event',{name:'Epic Ikon '+name,data:data||{}});}catch(_){}
  try{if(typeof W.gtag==='function')W.gtag('event','epic_ikon_saved_plan',{action:name,...(data||{})});}catch(_){}
 };
 const mk=(t,c,x,id,fn)=>{const n=D.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;if(id)n.id=id;if(t==='button'){n.type='button';if(fn)n.addEventListener('click',fn);}return n;};

 function persistList(nextList){
  const prev=persisted.slice();
  const res=store.write(nextList);
  if(res.ok){
   persisted=res.list.slice();
   return true;
  }
  store.write(prev);
  return false;
 }

 function readValid(){
  const out=[];
  for(const rec of persisted){
   const plan=recordToPlan(rec,E,V);
   if(plan)out.push({rec,plan,id:planIdentity(plan)});
  }
  return out;
 }

 function currentRawPlan(){
  const a=app()?.getInput?.();
  if(!a)return null;
  const endEl=g('v3-end-date');
  return {...a,endDate:a.resort==='vail'&&endEl?endEl.value:''};
 }

 function renderSaved(){
  if(!host||!app())return;
  const ae=D.activeElement,inHost=ae&&host.contains(ae)?(ae.getAttribute('data-open-plan')||ae.getAttribute('data-forget-plan')||ae.id):null;
  const saved=readValid();
  const rawCur=currentRawPlan();
  const curPlan=sanitizePlan(rawCur,E,V);
  const curId=curPlan?planIdentity(curPlan):'';
  const match=curId?saved.find(x=>x.id===curId):null;
  const exact=Boolean(match&&plansEqual(match.plan,curPlan));
  const needsUpdate=Boolean(match&&!exact);
  if(btn){
   btn.hidden=false;
   btn.disabled=!curPlan;
   sa(btn,'aria-pressed',exact);
   btn.textContent=!curPlan?'Complete pass details to save':exact?'Saved on this device':needsUpdate?'Update saved check':'Save check on device';
  }
  if(!saved.length){
   host.hidden=true;host.replaceChildren();
  }else{
   host.hidden=false;host.replaceChildren();
   const head=mk('div','saved-checks-head');
   const titleWrap=mk('div','saved-checks-title');
   titleWrap.append(mk('strong',null,'Saved pass checks on this device ('+saved.length+'/'+MAX_SAVED_PLANS+')'),mk('span','small muted',' · 2026–27 policy only, not live lift or account status'));
   const actions=mk('div','saved-checks-actions');
   if(match)actions.append(mk('button','saved-checks-link','Forget check','forgetCurrentPassCheck',()=>{
    const ok=persistList(store.remove(persisted,match.id));
    if(!ok&&note)note.textContent='Browser storage could not be updated on this device.';
    else if(note)note.textContent='';
    if(ok)track('forget',{resort:match.plan.resort,pass:match.plan.pass});
    focusTarget=readValid()[0]?.id||'__save__';
    renderSaved();
   }));
   actions.append(mk('button','saved-checks-link','Clear all','clearSavedPassChecks',()=>{
    const ok=persistList([]);
    if(!ok&&note)note.textContent='Browser storage could not be cleared on this device.';
    else if(note)note.textContent='';
    if(ok)track('clear',{count:saved.length});
    focusTarget='__save__';
    renderSaved();
   }));
   head.append(titleWrap,actions);
   host.append(head);
   const list=mk('div','saved-checks-list');
   saved.forEach(({rec,plan,id})=>{
    const verdict=evaluatePlan(plan,E,V);
    const chip=mk('div','saved-check-item');
    sa(chip,'data-status',verdict.status);
    if(id===curId)sa(chip,'data-active','true');
    const openBtn=mk('button','saved-check-open',null,null,()=>{
     focusTarget=id;
     if(note)note.textContent='';
     track('switch',{resort:plan.resort,pass:plan.pass,decision:verdict.status});
     app().applyPlan(plan);
    });
    sa(openBtn,'data-open-plan',id);
    sa(openBtn,'aria-pressed',id===curId);
    const lbl=mk('span','saved-check-label',planLabel(plan,E));
    const badge=mk('span','saved-check-badge',verdict.status);
    openBtn.append(lbl,badge);
    const rmBtn=mk('button','saved-check-forget','×',null,()=>{
     const ok=persistList(store.remove(persisted,id));
     if(!ok&&note)note.textContent='Browser storage could not be updated on this device.';
     else if(note)note.textContent='';
     if(ok)track('forget',{resort:plan.resort,pass:plan.pass});
     focusTarget=readValid()[0]?.id||'__save__';
     renderSaved();
    });
    sa(rmBtn,'data-forget-plan',id);
    sa(rmBtn,'aria-label','Forget saved check for '+planLabel(plan,E));
    chip.append(openBtn,rmBtn);
    list.append(chip);
    if(id===curId&&rec.baseline?.release&&rec.baseline.release!==E.RELEASE&&rec.baseline.status&&rec.baseline.status!==verdict.status){
     const rev=mk('p','saved-checks-policy-note','Published rules updated ('+E.RELEASE+'): this saved check changed from '+rec.baseline.status+' to '+verdict.status+'.');
     host.append(rev);
    }
   });
   host.append(list);
  }
  const want=focusTarget||inHost;
  if(want){
   const byAttr=host.querySelectorAll?Array.from(host.querySelectorAll('[data-open-plan]')).find(el=>el.getAttribute('data-open-plan')===want):null;
   const target=want==='__save__'?btn:(byAttr||g(want));
   if(focusTarget)focusTarget=null;
   target?.focus?.({preventScroll:true});
  }
 }

 btn?.addEventListener('click',()=>{
  const cur=sanitizePlan(currentRawPlan(),E,V);
  if(!cur)return;
  const id=planIdentity(cur),now=new Date().toISOString();
  const saved=readValid(),match=saved.find(x=>x.id===id);
  if(match&&plansEqual(match.plan,cur)){
   if(!persistList(store.remove(persisted,id))){
    if(note)note.textContent='Browser storage is unavailable on this device; use Copy this plan to keep a link.';
    renderSaved();
    return;
   }
   if(note)note.textContent='Removed from saved checks on this device.';
   track('forget',{resort:cur.resort,pass:cur.pass});
   renderSaved();
   return;
  }
  const bl=planToBaseline(cur,E,V);
  const added=store.add(persisted,id,now,bl);
  const updated=store.markChecked(added,id,now,bl);
  if(!persistList(updated)){
   if(note)note.textContent='Browser storage is unavailable on this device; use Copy this plan to keep a link.';
   renderSaved();
   return;
  }
  if(note)note.textContent=match?'Updated saved check on this device.':'Saved on this device (no sign-in or pass number stored).';
  track(match?'update':'save',{resort:cur.resort,pass:cur.pass,decision:bl.status});
  renderSaved();
 });

 function boot(){
  if(!autoRestored){
   autoRestored=true;
   if(!hasExplicitUrlPlan(W.location?.search||'')){
    const saved=readValid();
    if(saved.length&&app()?.applyPlan?.(saved[0].plan))return;
   }
  }
  renderSaved();
 }

 W.addEventListener('epicikon:rendered',renderSaved);
 store.subscribe(list=>{persisted=list.slice();renderSaved();});
 boot();
}

return {STORAGE_KEY,MAX_SAVED_PLANS,PASS_SHORT,isoSeasonDate,validEndDate,evaluatePlan,sanitizePlan,planIdentity,makeIdNormalizer,planToBaseline,recordToPlan,plansEqual,planLabel,planUrl,hasExplicitUrlPlan};
});
