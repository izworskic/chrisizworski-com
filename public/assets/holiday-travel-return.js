((r,f)=>{'use strict';const a=f(r);typeof module=='object'&&module.exports?module.exports=a:r.HolidayTravelReturn=a;})(typeof self!='undefined'?self:this,root=>{
'use strict';
const STORAGE_KEY='ciz:holiday-travel:trips:v1',PLAN_ID_RE=/^(th|xm)\|(there|home)\|[A-Z0-9]{3}\|[A-Z0-9]{3}\|(nonstop|[A-Z0-9]{3})\|\d{2,3}\|-?\d{1,2}\.\d{1,2}\|-?\d{1,2}\.\d{1,2}\|\d{4}$/;
const N=Number,M=Math,Dt=Date,nf=N.isFinite,ni=(v,a,b)=>N.isInteger(v)&&v>=a&&v<=b,up=v=>typeof v=='string'?v.trim().toUpperCase():'',dp=s=>Dt.parse(s||''),H={thanksgiving:'th',th:'th',christmas:'xm',xm:'xm'},K=['faaCheckedAt','faaAffected','faaCount','faaSig','wxCheckedAt','wxState'],[FC,FA,FN,FS,WC,WS]=K;
const fnv=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=M.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16);};
const wxBad=w=>Boolean(w?.partial||/unavailable|Incomplete|incomplete coverage/i.test((w?.label||'')+' '+(w?.detail||'')));
function parsePlanId(id){
 const s=typeof id=='string'?id.trim():'';if(!s||s.length>60||!PLAN_ID_RE.test(s))return null;
 const [hc,dir,from,to,via,l,ds,us,y]=s.split('|');if(from===to||(via!=='nonstop'&&(via===from||via===to)))return null;
 const lay=+l,yr=+y,[dd,dh]=ds.split('.').map(N),[ud,uh]=us.split('.').map(N);
 return ni(lay,10,999)&&ni(dd,-6,6)&&ni(dh,0,23)&&ni(ud,-6,7)&&ni(uh,0,23)&&ni(yr,2e3,2100)?{id:s,holiday:hc==='th'?'thanksgiving':'christmas',holCode:hc,dir,from,to,via,layover:lay,depDay:dd,depHour:dh,dueDay:ud,dueHour:uh,year:yr}:null;
}
function buildPlanId(st){
 const p=st?.plan;if(!p||!nf(p.depart)||!nf(p.deadline))return null;
 const dd=M.floor(p.depart/1440),ud=M.floor(p.deadline/1440),id=[H[st.holiday]||'',st.dir,up(p.from),up(p.to),!p.via||p.via==='nonstop'?'nonstop':up(p.via),M.round(+p.layover),dd+'.'+M.round((p.depart-dd*1440)/60),ud+'.'+M.round((p.deadline-ud*1440)/60),+st.year].join('|');
 return parsePlanId(id)?id:null;
}
const planLabel=p=>(p.via&&p.via!=='nonstop'?`${p.from} → ${p.via} → ${p.to}`:`${p.from} → ${p.to}`)+` · ${p.holCode==='th'?'Thx':'Xmas'} ${p.year}`;
const planUrl=p=>{const hm=p.dir==='home'?p.to:p.from,aw=p.dir==='home'?p.from:p.to;return `https://chrisizworski.com/holiday-travel/?h=${p.holCode}&m=fly&d=${p.dir}&from=${hm}&to=${aw}&via=${p.via}&lay=${p.layover}&dep=${p.depDay}.${p.depHour}&due=${p.dueDay}.${p.dueHour}&y=${p.year}#departure-dashboard`;};
function extractTripBaseline(st,nowMs){
 const now=nf(nowMs)?nowMs:Dt.now(),p=st?.plan,cs=p?[p.from,...(p.via?[p.via]:[]),p.to]:[],ok=(m,mx)=>nf(m)&&now-m>=-6e4&&now-m<=mx;
 const f=st?.faaSnapshot,ff=Boolean(f?.status==='available'&&Array.isArray(f.events)&&ok(dp(f.checkedAt),3e5));
 const evs=ff?f.events.filter(e=>e?.airport&&cs.includes(e.airport)&&(!e.end||dp(e.end)>now)):null,af=ff?cs.filter(c=>evs.some(e=>e.airport===c)):null;
 const raw=ff?evs.map(e=>[e.airport,e.type||'',e.label||'',nf(e.averageMinutes)?e.averageMinutes:'',nf(e.minimumMinutes)?e.minimumMinutes:'',nf(e.maximumMinutes)?e.maximumMinutes:'',e.start||'',e.end||'',(e.reason||'').trim()].join(':')).sort().join('|'):null;
 const sig=raw==null?null:raw.length>180?raw.slice(0,180)+'#'+fnv(raw):raw;
 const w=st?.dashboardWeather,wf=Boolean(w?.state==='done'&&w.checkedAt&&ok(dp(w.checkedAt),18e5)&&!wxBad(w));
 return {riskBand:typeof st?.riskBand=='string'?st.riskBand:null,[FC]:ff?f.checkedAt:null,[FA]:ff?af.join(','):null,[FN]:ff?evs.length:null,[FS]:sig,[WC]:wf?w.checkedAt:null,[WS]:!wf?null:/Significant weather warning/i.test(w.label)?'severe':/Weather hazard/i.test(w.label)?'hazard':'clear'};
}
function mergeBaseline(a,b){const p=a||{},n=b||{},o={riskBand:n.riskBand??p.riskBand??null};K.forEach((k,i)=>o[k]=(i<4?n[FC]:n[WC])==null?p[k]??null:n[k]);return o;}
function compareTripDelta(sv,st,nowMs,cd){
 const dl=cd||root.CizDelta;if(!sv||!dl)return null;
 const now=nf(nowMs)?nowMs:Dt.now(),win=dl.windowCheck(sv.lastCheckedAt,now);if(!win||win.status==='invalid'||win.status==='quiet')return null;
 const R='Refresh airport reports',fn='FAA notices ',w7='7-day NWS forecast ',wh='weather hazard',sw='significant weather warning',yr='on your route',s=win.sinceLabel;
 if(win.status==='beyond')return {status:'beyond',text:`Your last check for this trip was more than 7 days ago. Select ${R} for current ${fn}and 7-day NWS forecasts.`};
 const c=extractTripBaseline(st,now),p=sv.baseline||{},f=st?.faaSnapshot,w=st?.dashboardWeather;
 const fB=Boolean(f&&f.status!=='available'),fE=Boolean(!c[FC]&&f?.status==='available');
 const wI=Boolean(w?.state==='done'&&wxBad(w)),wO=Boolean(w&&(w.state==='early'||w.state==='past')),wE=Boolean(!c[WC]&&w?.state==='done'&&!wI),wU=Boolean(!c[WC]&&!wI&&!wO&&!wE);
 if(!c[FC]&&!c[WC]){
  if(fB||wI)return {status:'unverified',text:`Since you last checked ${s}: live FAA or NWS route coverage is currently incomplete or unavailable. Check official sources directly.`};
  if(fE||wE)return {status:'prompt',text:`Since you last checked ${s}: earlier live reports on this page are out of date. Select ${R} to compare current ${fn}and route weather.`};
  return {status:'prompt',text:`Last checked ${s}. Select ${R} to check current ${fn}and route weather.`};
 }
 const ch=[],nt=[];
 if(c[FC]){
  const pa=p[FA],ca=c[FA],ps=p[FS],cs2=c[FS],pn=p[FN],cn=c[FN];
  if(pa==null){ca?ch.push(`${fn}currently listed at ${ca}`):nt.push(`no ${fn}currently listed on route`);}
  else if(pa!==ca)ch.push(!pa?`${fn}now listed at ${ca}`:!ca?`earlier ${fn}at ${pa} are no longer listed`:`FAA notice airports changed from ${pa} to ${ca}`);
  else if(ps!=null&&ps!==cs2)ch.push(`${fn}updated at ${ca||pa}${nf(pn)&&nf(cn)&&pn!==cn?` (${pn} to ${cn} active)`:''}`);
 }
 if(c[WC]){
  const pw=p[WS],cw=c[WS];
  if(!pw)cw!=='clear'?ch.push(`${w7}opened with a ${cw==='severe'?sw:wh} on route`):nt.push(`${w7}shows no named hazards on route`);
  else if(pw!==cw)ch.push(cw==='severe'?`NWS issued a ${sw} ${yr}`:cw==='hazard'?(pw==='severe'?'NWS route status shifted from warning to forecast hazard':`NWS forecast now flags a ${wh} ${yr}`):`earlier NWS route ${wh} is no longer flagged`);
 }
 const fGap=!c[FC]?(fB?'current FAA feed unavailable':fE?`FAA report out of date; select ${R}`:`${fn}not yet checked; select ${R}`):'';
 const wGap=!c[WC]?(wI?'NWS coverage incomplete on at least one airport':wE?`NWS forecast check out of date; select ${R}`:wU?`route weather not yet checked; select ${R}`:''):'';
 if(ch.length){fGap&&nt.push(fGap);wGap&&nt.push(wGap);return {status:'changed',text:`Changed since you last checked ${s}: ${ch.concat(nt).join('; ')}.`};}
 const okPart=c[FC]?(p[FA]==null?nt[0]||'FAA route status checked':'FAA route notices are unchanged'):(p[WS]?`${w7}is unchanged`:nt[0]||'7-day NWS route forecast checked');
 if(fB||wI)return {status:'unverified',text:`Since you last checked ${s}: ${okPart}, but ${[fB&&'current FAA feed is unavailable',wI&&'NWS coverage is incomplete on at least one airport'].filter(Boolean).join(' and ')}. Check official sources directly.`};
 if(fGap||wGap)return {status:'prompt',text:`Since you last checked ${s}: ${okPart}; ${fGap?(fE?'FAA report is out of date':'FAA notices are not yet checked'):(wE?'NWS forecast check is out of date':'route weather is not yet checked')}. Select ${R} to finish comparing your route.`};
 if(w?.state==='early')nt.push('7-day NWS forecast window not open yet');else if(w?.state==='past')nt.push('past departure date; NWS forecast not applicable');
 return {status:'none',text:(p[FA]!=null||Boolean(p[WS]))?`No change in checked route conditions since ${s}${nt.length?' ('+nt.join('; ')+')':''}.`:`Checked since you saved this trip ${s}: ${nt.join('; ')}.`};
}
if(typeof window!='undefined'&&window.document&&document.getElementById('departure-dashboard')&&window.CizMemory&&window.CizDelta){
 const W=window,D=document,g=id=>D.getElementById(id),st0=W.CizMemory.createSavedList({key:STORAGE_KEY,maxItems:5,normalizeId:s=>String(s||'').trim()});
 const rv=()=>st0.read().filter(x=>parsePlanId(x.id)),init=new Map(rv().map(x=>[x.id,x])),host=g('mySavedTrips'),btn=g('dashboard-save'),dT=new Set(),B=()=>W.HolidayTravelReturnBridge;
 let auto=false,foc=null;if(btn)btn.hidden=false;
 const sa=(n,k,v)=>n.setAttribute(k,String(v)),va=(n,d)=>{try{W.va?.('event',{name:'Holiday Trips '+n,data:d||{}});}catch(_){}};
 const mk=(t,c,x,id,fn)=>{const n=D.createElement(t);c&&(n.className=c);x!=null&&(n.textContent=x);id&&(n.id=id);t=='button'&&(n.type='button',fn&&n.addEventListener('click',fn));return n;};
 const act=(m,a,nx)=>{m();va('Save',{action:a});foc=typeof nx=='function'?nx():nx;render();};
 function render(){
  const b=B(),st=b?.getState();if(!b||!host)return;if(!st||st.mode!='fly'){host.hidden=true;btn&&(btn.hidden=true);return;}
  const ae=D.activeElement,inHost=ae&&host.contains(ae)?(ae.getAttribute('data-saved-trip')||ae.id):null;
  const id=st.ready&&st.plan&&st.result?buildPlanId(st):null,sv=rv(),on=Boolean(id&&st0.has(sv,id));
  btn&&(btn.hidden=false,btn.disabled=!id,sa(btn,'aria-pressed',on),btn.textContent=on?'Saved in My trips':'Save trip on this device');
  if(!sv.length){host.hidden=true;host.replaceChildren();}else{
   host.hidden=false;host.replaceChildren();const bar=mk('div','my-trips-bar');bar.append(mk('span','my-trips-label','My saved trips'));
   sv.forEach(it=>{const p=parsePlanId(it.id);if(!p)return;const pl=mk('button','my-trip-pill',planLabel(p)+(it.baseline?.riskBand?' · '+it.baseline.riskBand:''),0,()=>{foc=it.id;va('Switch');b.applySavedPlan(p,true);});sa(pl,'data-saved-trip',it.id);sa(pl,'aria-pressed',it.id==id);bar.append(pl);});
   id&&on&&bar.append(mk('button','my-trips-link','Forget trip','forgetSavedTrip',()=>act(()=>st0.forget(id),'forget',()=>rv()[0]?.id||'__s__')));
   bar.append(mk('button','my-trips-link','Clear my trips','clearSavedTrips',()=>act(()=>st0.clear(),'clear','__s__')));
   host.append(bar);
   if(id&&init.has(id)){const dl=compareTripDelta(init.get(id),st,Dt.now(),W.CizDelta);if(dl){const p=mk('p','my-trip-delta',dl.text,'myTripDelta');sa(p,'data-delta-status',dl.status);host.append(p);dT.has(id)||(dT.add(id),va('Return Line',{status:dl.status}));}}
   if(id&&st.ready&&st.plan&&st.result&&!st.faaPending&&st.dashboardWeather?.state!='loading'){const ex=sv.find(x=>x.id==id),now=Dt.now(),cur=extractTripBaseline(st,now),eb=ex?.baseline||{},fN=Boolean(cur[FC]&&dp(cur[FC])>(dp(eb[FC])||0)),wN=Boolean(cur[WC]&&dp(cur[WC])>(dp(eb[WC])||0));if(ex&&(fN||wN)){const nx=M.max(dp(ex.lastCheckedAt)||0,fN?dp(cur[FC]):0,wN?dp(cur[WC]):0);st0.recordCheck(id,new Dt(nx).toISOString(),mergeBaseline(eb,cur));}}
  }
  const want=foc||inHost;
  if(want){const t=want=='__s__'?btn:(host.querySelector(`[data-saved-trip="${want}"]`)||g(want));if(foc&&(id||!sv.length||foc=='__s__'))foc=null;t?.focus?.({preventScroll:true});}
 }
 function onS(){const b=B(),st=b?.getState();if(!b)return;if(!auto&&st?.ready&&st.example===true&&!location.search){const l=rv();if(l.length){const p=parsePlanId(l[0].id);if(p){auto=true;b.applySavedPlan(p,false);return;}}}render();}
 btn?.addEventListener('click',()=>{const st=B()?.getState(),id=buildPlanId(st);if(!id)return;const now=Dt.now();st0.has(rv(),id)?act(()=>st0.forget(id),'forget'):act(()=>st0.save(id,new Dt(now).toISOString(),extractTripBaseline(st,now)),'save');});
 W.addEventListener('holiday-travel:state',onS);st0.subscribe(render);onS();
}
return {STORAGE_KEY,PLAN_ID_RE,buildPlanId,parsePlanId,planLabel,planUrl,extractTripBaseline,mergeBaseline,compareTripDelta};
});
