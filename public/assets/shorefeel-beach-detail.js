(function(){
 'use strict';
 const body=document.body,region=body?.dataset?.shorefeelRegion,slug=body?.dataset?.shorefeelSlug;
 if(!['us','ca'].includes(region)||!/^[a-z0-9-]{3,90}$/.test(slug||''))return;
 const mount=document.querySelector('#shorefeel-live .shore-answer-inner');
 const report=document.getElementById('shorefeel-live'),unit=region==='ca'?'C':'F';
 if(!mount)return;
 const hideLegacy=()=>['feel-guide','feel-lake-effect','feel-evidence'].forEach(id=>{const n=document.getElementById(id);if(n)n.closest('p')?.setAttribute('hidden','');});
 function mountUnavailable(reason){
  import('/assets/shorefeel-day-planner.mjs?v=20261210-evs10').then(m=>{m.mountInto(mount,{status:'unavailable',provider:region==='ca'?'ECCC':'NWS',reason},{unit});hideLegacy();});
  if(report)report.dataset.status='unavailable';
 }
 const endpoint=region==='ca'?'/api/shorefeel-ca?beach=':'/api/shorefeel-us?beach=';
 fetch(endpoint+encodeURIComponent(slug),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10500)})
  .then(r=>{if(!r.ok)throw Error('Weather service unavailable');return r.json();})
  .then(data=>{
   if(!data||data.beach!==slug||data.status!=='forecast-based')throw Error(data?.reason||'The source did not return a verified forecast.');
   return import('/assets/shorefeel-day-planner.mjs?v=20261210-evs10').then(m=>{
    m.mountInto(mount,m.legacyRow(region,data),{unit});hideLegacy();if(report)report.dataset.status='forecast';
   });
  }).catch(()=>mountUnavailable('The '+(region==='ca'?'Environment and Climate Change Canada':'National Weather Service')+
   ' hourly forecast could not be verified. Official park and beach-advisory links remain available below.'));
})();