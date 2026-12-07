((r,f)=>{'use strict';const a=f(r);if(typeof module==='object'&&module.exports)module.exports=a;else r.FrozenLighthouseReturn=a;})(typeof self!=='undefined'?self:this,root=>{
'use strict';
const STORAGE_KEY='ciz:frozen-lighthouses:lights:v1';
const VALID_IDS=['st-joseph-outer','st-joseph-inner','south-haven','holland','grand-haven','muskegon','ludington','manistee','frankfort'];
const LIGHT_LABELS={'st-joseph-outer':'St. Joseph Outer','st-joseph-inner':'St. Joseph Inner','south-haven':'South Haven','holland':'Holland (Big Red)','grand-haven':'Grand Haven','muskegon':'Muskegon','ludington':'Ludington','manistee':'Manistee','frankfort':'Frankfort'};
const FC_KEYS=['fcCheckedAt','sprayState','windowCount','sprayHours','peakScore'];
const AL_KEYS=['alertCheckedAt','alertCount','alertLabel','alertSig'];
const FRESH_MS=90*60000,FUTURE_MS=-60000;
const nf=Number.isFinite,dp=s=>Date.parse(s||'');
const fnv=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16);};

function lightUrl(id){
 return VALID_IDS.includes(id)?'https://chrisizworski.com/frozen-lighthouses-michigan/?light='+id+'#forecast-desk':null;
}

function extractPierBaseline(data,pierId,nowMs){
 const now=nf(nowMs)?nowMs:Date.now(),genMs=dp(data?.generatedAt);
 const pktOk=Boolean(data&&Array.isArray(data.piers)&&nf(genMs)&&now-genMs>=FUTURE_MS&&now-genMs<=FRESH_MS);
 const pier=pktOk?data.piers.find(p=>p?.id===pierId):null;
 const fcOk=Boolean(pier&&pier.available&&Array.isArray(pier.hours)&&pier.hours.length>0&&pier.hours.every(h=>h&&nf(h.score)));
 let fcCheckedAt=null,sprayState=null,windowCount=null,sprayHours=null,peakScore=null;
 if(fcOk){sprayHours=pier.hours.filter(h=>h.score>0).length;peakScore=pier.hours.reduce((m,h)=>h.score>m?h.score:m,0);windowCount=Array.isArray(pier.windows)?pier.windows.length:(sprayHours>0?1:0);sprayState=sprayHours>0?'spray':'none';fcCheckedAt=data.generatedAt;}
 const alMs=dp(pier?.alerts?.updatedAt),alOk=Boolean(pier&&pier.alerts?.status==='complete'&&Array.isArray(pier.alerts.events)&&nf(alMs)&&now-alMs>=FUTURE_MS&&now-alMs<=FRESH_MS);
 let alertCheckedAt=null,alertCount=null,alertLabel=null,alertSig=null;
 if(alOk){alertCheckedAt=pier.alerts.updatedAt;alertCount=pier.alerts.events.length;alertLabel=[...new Set(pier.alerts.events.map(e=>String(e?.name||'').trim()).filter(Boolean))].sort().join(', ').slice(0,180);const rawAl=pier.alerts.events.map(e=>[String(e?.name||'').trim(),String(e?.endsAt||'').trim(),String(e?.uri||'').trim(),String(e?.headline||'').trim()].join(':')).sort().join('|');alertSig=rawAl.length>180?rawAl.slice(0,180)+'#'+fnv(rawAl):rawAl;}
 return {fcCheckedAt,sprayState,windowCount,sprayHours,peakScore,alertCheckedAt,alertCount,alertLabel,alertSig};
}

function mergePierBaseline(prev,cur){
 const p=prev||{},c=cur||{},out={};
 const useFc=Boolean(c.fcCheckedAt&&(!p.fcCheckedAt||dp(c.fcCheckedAt)>=dp(p.fcCheckedAt)));
 const useAl=Boolean(c.alertCheckedAt&&(!p.alertCheckedAt||dp(c.alertCheckedAt)>=dp(p.alertCheckedAt)));
 for(const k of FC_KEYS)out[k]=useFc?c[k]:(p[k]??null);
 for(const k of AL_KEYS)out[k]=useAl?c[k]:(p[k]??null);
 return out;
}

function comparePierDelta(savedItem,data,pierId,nowMs,cizDelta){
 const dl=cizDelta||root.CizDelta;
 if(!savedItem||!dl)return null;
 const now=nf(nowMs)?nowMs:Date.now();
 const win=dl.windowCheck(savedItem?.lastCheckedAt,now);
 if(!win||win.status==='invalid'||win.status==='quiet')return null;
 if(win.status==='beyond')return {status:'beyond',text:'Your last check for this light was more than 7 days ago. Review the current 72-hour weather signal and official NWS marine forecasts below.'};
 const cur=extractPierBaseline(data,pierId,now),prev=savedItem.baseline||{};
 const fcWin=prev.fcCheckedAt?dl.windowCheck(prev.fcCheckedAt,now):null;
 const alWin=prev.alertCheckedAt?dl.windowCheck(prev.alertCheckedAt,now):null;
 const hadFc=Boolean(prev.sprayState!=null&&fcWin?.status==='eligible');
 const hadAl=Boolean(prev.alertSig!=null&&alWin?.status==='eligible');
 const fcSince=fcWin?.sinceLabel||win.sinceLabel,alSince=alWin?.sinceLabel||win.sinceLabel;
 const fcOlder=Boolean(cur.fcCheckedAt&&prev.fcCheckedAt&&dp(cur.fcCheckedAt)<dp(prev.fcCheckedAt));
 const alOlder=Boolean(cur.alertCheckedAt&&prev.alertCheckedAt&&dp(cur.alertCheckedAt)<dp(prev.alertCheckedAt));
 const fcOk=Boolean(cur.fcCheckedAt&&!fcOlder),alOk=Boolean(cur.alertCheckedAt&&!alOlder);
 const fcMissing=!fcOk,alMissing=!alOk;
 if(fcMissing&&alMissing){
  return {status:'unverified',text:`Since you last checked ${win.sinceLabel}: current 72-hour weather or NWS marine warning coverage for this light is incomplete, unavailable, or older than your saved check. Check official NWS marine forecasts directly.`};
 }
 const fcCh=[],alCh=[],nt=[];
 if(fcOk){
  if(!hadFc){
   nt.push(cur.sprayState==='spray'?`72-hour forecast shows ${cur.sprayHours} possible spray hour(s) (peak signal ${cur.peakScore}/100)`:'72-hour forecast shows no freezing-spray window');
  }else if(prev.sprayState!==cur.sprayState){
   fcCh.push(cur.sprayState==='spray'?`72-hour freezing-spray window opened (${cur.sprayHours} hour(s), peak signal ${cur.peakScore}/100)`:'earlier 72-hour freezing-spray window is no longer in the forecast');
  }else if(cur.sprayState==='spray'){
   if(nf(prev.windowCount)&&nf(cur.windowCount)&&prev.windowCount!==cur.windowCount)fcCh.push(`separate spray stretches changed from ${prev.windowCount} to ${cur.windowCount}`);
   if(Math.abs((cur.sprayHours||0)-(prev.sprayHours||0))>=2)fcCh.push(`forecast spray hours shifted from ${prev.sprayHours} to ${cur.sprayHours}`);
   if(Math.abs((cur.peakScore||0)-(prev.peakScore||0))>=15)fcCh.push(`peak spray signal moved from ${prev.peakScore}/100 to ${cur.peakScore}/100`);
  }
 }
 if(alOk){
  const lbl=cur.alertLabel||'active marine warning';
  if(!hadAl){
   nt.push(cur.alertCount>0?`active NWS marine alert listed (${lbl})`:'no active NWS freezing-spray alert listed');
  }else if(prev.alertSig!==cur.alertSig){
   alCh.push(!prev.alertSig?`NWS issued marine alert: ${lbl}`:!cur.alertSig?'earlier NWS marine alert is no longer listed':prev.alertLabel===cur.alertLabel?`NWS marine alert updated (${lbl})`:`NWS marine alerts updated to ${lbl}`);
  }
 }
 const fcWhy=fcWin?.status==='beyond'?'prior 72-hour forecast baseline is more than 7 days old':'prior 72-hour forecast baseline was unavailable';
 const alWhy=alWin?.status==='beyond'?'prior marine-alert baseline is more than 7 days old':'prior marine-alert baseline was unavailable';
 const fcGap=fcOlder?'72-hour forecast predates your saved check':'72-hour forecast has missing hourly readings';
 const alGap=alOlder?'marine alert observation predates your saved check':'NWS marine warning coverage is incomplete';
 if(fcCh.length||alCh.length){
  const diff=hadFc&&hadAl&&fcSince!==alSince;
  const ch=[...fcCh.map(x=>diff&&alCh.length?`${x} (vs. ${fcSince})`:x),...alCh.map(x=>diff&&fcCh.length?`${x} (vs. ${alSince})`:x)];
  if(fcOk&&!hadFc)nt.push(fcWhy);
  if(alOk&&!hadAl)nt.push(alWhy);
  if(fcMissing)nt.push(fcGap);
  if(alMissing)nt.push(alGap);
  const head=fcCh.length&&!alCh.length?fcSince:!fcCh.length&&alCh.length?alSince:win.sinceLabel;
  return {status:'changed',text:`Changed since ${fcCh.length&&alCh.length&&diff?'your earlier checks':'you last checked '+head}: ${ch.concat(nt).join('; ')}. Weather signals do not confirm ice on the tower.`};
 }
 const sfx=s=>s!==win.sinceLabel?' since '+s:'';
 if(fcMissing||alMissing){
  const okPart=fcOk?(hadFc?`72-hour spray signal is unchanged${sfx(fcSince)}`:`${nt[0]||'72-hour forecast checked'} (${fcWhy})`):(hadAl?`NWS marine alert status is unchanged${sfx(alSince)}`:`${nt[0]||'NWS marine alerts checked'} (${alWhy})`);
  return {status:'unverified',text:`Since you last checked ${win.sinceLabel}: ${okPart}, but ${fcMissing?fcGap:alGap}. Check official NWS marine forecasts directly.`};
 }
 if(hadFc&&hadAl){
  return {status:'none',text:fcSince===alSince?`No change in 72-hour spray-weather or marine-alert status since ${fcSince}.`:`No change in 72-hour spray-weather (since ${fcSince}) or marine-alert status (since ${alSince}).`};
 }
 if(!hadFc&&!hadAl)return {status:'unverified',text:`Since you last checked ${win.sinceLabel}: ${nt.join('; ')} (${fcWhy}; ${alWhy}).`};
 return {status:'unverified',text:`Since you last checked ${win.sinceLabel}: ${hadFc?`72-hour spray signal is unchanged${sfx(fcSince)}`:`NWS marine alert status is unchanged${sfx(alSince)}`}; ${nt.join('; ')} (${hadFc?alWhy:fcWhy}).`};
}

if(typeof window!=='undefined'&&window.document&&document.getElementById('forecast-desk')&&window.CizMemory&&window.CizDelta){
 const W=window,D=document,g=id=>D.getElementById(id),st0=W.CizMemory.createSavedList({key:STORAGE_KEY,maxItems:5,validIds:VALID_IDS});
 const init=new Map(st0.read().map(x=>[x.id,x])),host=g('myHarborLights'),btn=g('desk-save-light'),dT=new Set(),B=()=>W.FrozenLighthouseDeskBridge;
 let auto=false,foc=null;
 const sa=(n,k,v)=>n.setAttribute(k,String(v)),va=(n,d)=>{try{W.va?.('event',{name:'Lighthouse Watch '+n,data:d||{}});}catch(_){}};
 const mk=(t,c,x,id,fn)=>{const n=D.createElement(t);c&&(n.className=c);x!=null&&(n.textContent=x);id&&(n.id=id);t==='button'&&(n.type='button',fn&&n.addEventListener('click',fn));return n;};
 const act=(fn,a,nx)=>{fn();va('Save',{action:a});foc=typeof nx==='function'?nx():nx;render();};
 function render(){
  const b=B(),st=b?.getState();if(!b||!host)return;
  const ae=D.activeElement,inH=ae&&host.contains(ae)?(ae.getAttribute('data-saved-light')||ae.id):null;
  const sv=st0.read(),id=st?.id&&VALID_IDS.includes(st.id)?st.id:null,on=Boolean(id&&st0.has(sv,id));
  btn&&(btn.hidden=false,btn.disabled=!st?.data||Boolean(st.failed)||!id,sa(btn,'aria-pressed',on),btn.textContent=on?'Saved in My lights':'Save light on this device');
  if(!sv.length){host.hidden=true;host.replaceChildren();}else{
   host.hidden=false;host.replaceChildren();const bar=mk('div','my-lights-bar');bar.append(mk('span','my-lights-label','My saved lights'));
   sv.forEach(it=>{const pl=mk('button','my-light-pill',LIGHT_LABELS[it.id]||it.id,0,()=>{foc=it.id;va('Switch',{light:it.id});b.selectLight(it.id,true);});sa(pl,'data-saved-light',it.id);sa(pl,'aria-pressed',it.id===id);bar.append(pl);});
   id&&on&&bar.append(mk('button','my-lights-link','Forget light','forgetSavedLight',()=>act(()=>st0.forget(id),'forget',()=>st0.read()[0]?.id||'__s__')));
   bar.append(mk('button','my-lights-link','Clear my lights','clearSavedLights',()=>act(()=>st0.clear(),'clear','__s__')));
   host.append(bar);
   if(id&&init.has(id)){const dl=comparePierDelta(init.get(id),st?.data||null,id,Date.now(),W.CizDelta);if(dl){const p=mk('p','my-light-delta',dl.text,'myLightDelta');sa(p,'data-delta-status',dl.status);host.append(p);dT.has(id)||(dT.add(id),va('Return Line',{status:dl.status}));}}
   if(id&&st?.data&&!st.failed){const ex=sv.find(x=>x.id===id);if(ex){const cur=extractPierBaseline(st.data,id,Date.now()),eb=ex.baseline||{},fN=Boolean(cur.fcCheckedAt&&dp(cur.fcCheckedAt)>(dp(eb.fcCheckedAt)||0)),aN=Boolean(cur.alertCheckedAt&&dp(cur.alertCheckedAt)>(dp(eb.alertCheckedAt)||0));if(fN||aN){const nx=Math.max(dp(ex.lastCheckedAt)||0,fN?dp(cur.fcCheckedAt):0,aN?dp(cur.alertCheckedAt):0);st0.recordCheck(id,new Date(nx).toISOString(),mergePierBaseline(eb,cur));}}}
  }
  const want=foc||inH;if(want){const t=want==='__s__'?btn:(host.querySelector(`[data-saved-light="${want}"]`)||g(want));if(foc&&(id||!sv.length||foc==='__s__'))foc=null;t?.focus?.({preventScroll:true});}
 }
 function onS(){const b=B(),st=b?.getState();if(!b)return;if(!auto&&st?.data&&!st.hasUrlLight){const sv=st0.read();auto=true;if(sv.length&&sv[0].id!==st.id&&b.selectLight(sv[0].id,false))return;}render();}
 btn?.addEventListener('click',()=>{const st=B()?.getState(),id=st?.id;if(!st?.data||st.failed||!id||!VALID_IDS.includes(id))return;const now=Date.now();st0.has(st0.read(),id)?act(()=>st0.forget(id),'forget'):act(()=>st0.save(id,new Date(now).toISOString(),extractPierBaseline(st.data,id,now)),'save');});
 W.addEventListener('frozen-lighthouse:state',onS);st0.subscribe(render);onS();
}

return {STORAGE_KEY,VALID_IDS,LIGHT_LABELS,lightUrl,extractPierBaseline,mergePierBaseline,comparePierDelta};
});
