((r,f)=>{'use strict';const a=f();if(typeof module==='object'&&module.exports)module.exports=a;else r.CizDelta=a;})(typeof self!=='undefined'?self:this,()=>{
'use strict';
const MIN_GAP_MS=18e5,DEFAULT_MAX_AGE_MS=7*864e5,OPERATOR_MAX_AGE_MS=36*36e5;
const isV=s=>s==='OPEN_PER_OPERATOR'||s==='CLOSED_PER_OPERATOR',iOr=v=>Number.isInteger(v)?v:null,fIn=n=>Number(n).toFixed(1).replace(/\.0$/,'')+' in.';
function formatDetroitTime(v){
 const ms=typeof v==='number'?v:Date.parse(v||'');
 return Number.isFinite(ms)?new Date(ms).toLocaleString('en-US',{timeZone:'America/Detroit',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET':null;
}
function windowCheck(last,now,opts){
 const g=opts?.minGapMs??MIN_GAP_MS,m=opts?.maxAgeMs??DEFAULT_MAX_AGE_MS,p=Date.parse(last||'');
 if(!Number.isFinite(p)||!Number.isFinite(now)||now-p<-6e4)return {status:'invalid'};
 const ageMs=now-p;if(ageMs<g)return {status:'quiet'};
 const sinceIso=new Date(p).toISOString(),sinceLabel=formatDetroitTime(p);
 return ageMs>m?{status:'beyond',sinceIso,sinceLabel}:{status:'eligible',sinceIso,sinceLabel,ageMs};
}
function isVerifiedOperator(o,now){
 if(!o||!isV(o.status)||typeof o.reportUpdatedAt!=='string'||!o.reportUpdatedAt)return false;
 if(Number.isFinite(now)){const t=Date.parse(o.reportUpdatedAt);if(!Number.isFinite(t)||now-t<-108e5||now-t>OPERATOR_MAX_AGE_MS)return false;}
 return true;
}
function extractResortBaseline(res,now,snapshotAt){
 const sMs=Number.isFinite(Date.parse(snapshotAt||''))?Date.parse(snapshotAt):now;
 const o=res?.official||{},v=isVerifiedOperator(o,sMs),r=res?.weather?.report24||null;
 return {
  snapshotAt:typeof snapshotAt==='string'&&Number.isFinite(Date.parse(snapshotAt))?snapshotAt:null,
  status:v?o.status:'UNVERIFIED',reportUpdatedAt:v?o.reportUpdatedAt:null,
  liftsOpen:v?iOr(o.lifts?.open):null,liftsTotal:v?iOr(o.lifts?.total):null,
  trailsOpen:v?iOr(o.trails?.open):null,trailsTotal:v?iOr(o.trails?.total):null,
  report24At:typeof r?.reportedAt==='string'?r.reportedAt:null,
  report24Inches:Number.isFinite(r?.inches)?r.inches:null,
  report24Miles:Number.isFinite(r?.distanceMiles)?r.distanceMiles:null
 };
}
function compareResortDelta(saved,res,now,opts){
 if(!saved||!res?.name)return null;
 const w=windowCheck(saved.lastCheckedAt,now,opts);
 if(w.status==='invalid'||w.status==='quiet')return null;
 if(w.status==='beyond')return {status:'beyond',text:'Your last check for '+res.name+' was more than 7 days ago. Showing the latest resort evidence.'};
 const p=saved.baseline||null,o=res.official||{},sMs=Number.isFinite(Date.parse(opts?.snapshotAt||''))?Date.parse(opts.snapshotAt):now;
 const cV=isVerifiedOperator(o,sMs),pV=Boolean(p&&isV(p.status)&&p.reportUpdatedAt);
 const r=res.weather?.report24,rMs=Date.parse(r?.reportedAt||''),pSnapMs=Date.parse(p?.snapshotAt||''),pMs=Number.isFinite(pSnapMs)?pSnapMs:Date.parse(saved.lastCheckedAt);
 const snow=Boolean(r&&Number.isFinite(rMs)&&rMs>pMs&&rMs<=sMs+36e5&&r.reportedAt!==p?.report24At&&Number.isFinite(r.inches));
 const dist=Number.isFinite(r?.distanceMiles)?r.distanceMiles+' mi':'nearby';
 if(!cV){
  return snow
   ?{status:'changed',text:'Since you last checked '+w.sinceLabel+': NWS logged '+fIn(r.inches)+' of snow '+dist+' from '+res.name+' (nearby observation, not resort base); current lift status is not confirmed by a dated report.'}
   :{status:'unverified',text:'Since you last checked '+w.sinceLabel+': no current dated operator lift report confirms status at '+res.name+'. Check the resort report directly.'};
 }
 const op=o.lifts?.open??'?',tot=o.lifts?.total??'?';
 if(!pV){
  const sum=o.status==='OPEN_PER_OPERATOR'?op+' of '+tot+' lifts open':'0 operating lifts (closed per operator)';
  return {status:'changed',text:'New dated operator report since you last checked '+w.sinceLabel+': '+res.name+' reports '+sum+'.'};
 }
 if(Date.parse(o.reportUpdatedAt)<Date.parse(p.reportUpdatedAt))return null;
 const ch=[],cnt=(label,a,b)=>(Number.isInteger(a)&&Number.isInteger(b?.open)&&a!==b.open)&&ch.push(label+' changed from '+a+' to '+b.open+(b.total!=null?' of '+b.total:''));
 if(p.status!==o.status)ch.push(o.status==='OPEN_PER_OPERATOR'?'operator status changed from closed to open':'operator status changed from open to closed');
 cnt('open lifts',p.liftsOpen,o.lifts);
 cnt('open runs',p.trailsOpen,o.trails);
 if(snow)ch.push('NWS logged '+fIn(r.inches)+' of snow '+dist+' away (nearby report)');
 if(ch.length)return {status:'changed',text:'Changed since you last checked '+w.sinceLabel+' at '+res.name+': '+ch.join('; ')+'.'};
 const cur=o.status==='OPEN_PER_OPERATOR'?op+' of '+tot+' lifts open':'0 lifts open';
 return {status:'none',text:'No change in dated operator lift counts at '+res.name+' since you last checked '+w.sinceLabel+' ('+cur+').'};
}
return {MIN_GAP_MS,DEFAULT_MAX_AGE_MS,OPERATOR_MAX_AGE_MS,formatDetroitTime,windowCheck,isVerifiedOperator,extractResortBaseline,compareResortDelta};
});
