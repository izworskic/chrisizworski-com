(function(){
'use strict';
const L=window.PaddleTripLibrary,$=id=>document.getElementById(id);
let trips=[],removeAction=null;
const statusLabels={bucket:'Bucket list',planned:'Planned',completed:'Completed'};
const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;};
function btn(label,fn){const b=text('button',label);b.type='button';b.addEventListener('click',fn);return b;}
function confirmRemoval(message,fn){removeAction=fn;$('confirm-text').textContent=message;$('confirm').returnValue='cancel';$('confirm').showModal();}
$('confirm').addEventListener('close',async()=>{const fn=removeAction;removeAction=null;if($('confirm').returnValue==='confirm'&&fn){try{await fn();await refresh();}catch(e){$('library-status').textContent=e.message;}}});
async function refresh(){
 try{trips=await L.list();$('library-status').textContent=trips.length+' saved '+(trips.length===1?'trip':'trips')+' on this device.';$('library-controls').hidden=!trips.length;$('export-all').hidden=!trips.length;render();}
 catch(e){$('library-status').textContent='Device storage unavailable. Previously downloaded itineraries remain usable.';}
}
function render(){
 const host=$('trip-list'),filter=$('trip-filter').value;host.replaceChildren();
 const shown=trips.filter(t=>filter==='all'||t.status===filter);
 if(!shown.length){host.append(text('p',trips.length?'No trips in this collection.':'No saved trips yet. Select a float on the paddling map and save it.','empty'));return;}
 for(const t of shown){
  const card=document.createElement('article');card.className='card';
  const summary=document.createElement('div');summary.className='card-summary';
  summary.append(text('p',statusLabels[t.status]||'Planned','kicker'),text('h2',t.river),text('p',t.from.name+' → '+t.to.name),text('p',t.date+' · '+t.time+' Eastern · '+t.miles.toFixed(1)+' mi','fine'));
  const actions=document.createElement('div');actions.className='actions';
  const open=text('a','Reopen live planner');open.href=L.routeLink(t);actions.append(open);
  const select=document.createElement('select');select.setAttribute('aria-label','Collection for '+t.river);
  for(const [value,label] of Object.entries(statusLabels)){const o=text('option',label);o.value=value;select.append(o);}select.value=t.status;select.addEventListener('change',async()=>{try{await L.setStatus(t.id,select.value);$('trip-filter').value='all';await refresh();}catch(e){$('library-status').textContent=e.message;}});
  actions.append(select,btn('Download HTML',()=>L.download([t])),btn('Print',()=>{const href=URL.createObjectURL(new Blob([L.exportHtml([t])],{type:'text/html'}));const w=window.open(href,'_blank');if(!w){URL.revokeObjectURL(href);$('library-status').textContent='Print window blocked. Download the itinerary and print it from your browser.';return;}w.opener=null;w.addEventListener('load',()=>{try{w.focus();w.print();}catch(_){$('library-status').textContent='Use your browser print command in the itinerary tab.';}},{once:true});setTimeout(()=>URL.revokeObjectURL(href),60000);}),btn('Remove',()=>confirmRemoval('Remove this saved trip from this device?',()=>L.remove(t.id))));
  const details=document.createElement('details');details.append(text('summary','View saved itinerary'));const body=document.createElement('div');body.innerHTML=L.itineraryBody(t);details.append(body);
  card.append(summary,actions,details);host.append(card);
 }
}
$('trip-filter').addEventListener('change',render);$('export-all').addEventListener('click',()=>L.download(trips));
$('clear-trips').addEventListener('click',()=>confirmRemoval('Clear all saved trips from this device? Download copies first if needed.',()=>L.clear()));
const offline=$('offline-status');
async function ready(){
 if(!('serviceWorker'in navigator)||!('caches'in window))return false;
 const reg=await navigator.serviceWorker.getRegistration(L.BASE);
 if(!reg?.active||reg.scope!==location.origin+L.BASE)return false;
 const cache=await caches.open('ciz-paddling-library-v1');
 const files=[L.BASE,L.BASE+'library.js',L.BASE+'view.js'];
 return (await Promise.all(files.map(p=>cache.match(p)))).every(Boolean);
}
if('serviceWorker'in navigator&&'caches'in window){
 $('enable-offline').hidden=false;
 ready().then(ok=>{if(ok){offline.textContent='Offline library ready on this device. Saved conditions are snapshots, not live.';$('enable-offline').textContent='Refresh offline library';}}).catch(()=>{});
 $('enable-offline').addEventListener('click',async()=>{
  const b=$('enable-offline');b.disabled=true;offline.textContent='Preparing offline library…';
  try{
   await navigator.serviceWorker.register(L.BASE+'sw.js',{scope:L.BASE});
   await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Offline setup timed out')),15000))]);
   if(!await ready())throw Error('Offline files not available');
   offline.textContent='Offline library ready on this device. Saved conditions are snapshots, not live.';b.textContent='Refresh offline library';
  }catch(e){offline.textContent='Offline setup unavailable. Download HTML itineraries instead.';}finally{b.disabled=false;}
 });
}else offline.textContent='Offline page caching is unavailable in this browser. Download HTML itineraries instead.';
refresh();
})();
