/* Device-only trip snapshots. No accounts, remote storage, map-tile cache or tracking. */
(function(root){
'use strict';
const DB='ciz:michigan-paddling-map:trips:v1',STORE='trips',MAX=40;
const BASE='/michigan-paddling-map/trips/';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bounded=(v,n=300)=>typeof v==='string'?v.slice(0,n):'';
const finite=v=>Number.isFinite(v)?v:null;
const coord=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=40&&lat<=49&&lon>=-91&&lon<=-81;
const url=v=>typeof v==='string'&&/^https:\/\/(?:www\.michigan\.gov|www\.recreation\.gov|www\.weather\.gov|waterdata\.usgs\.gov)(?:\/|$)/.test(v)?v:null;
const statusValues=['bucket','planned','completed'];
function key(s,t,date,time){return JSON.stringify([s,t,date,time]);}
function endpoint(s,d){
 if(!coord(s.lat,s.lon))throw Error('Invalid endpoint');
 return {id:bounded(s.id),name:bounded(s.name),lat:s.lat,lon:s.lon,launch:bounded(d.launch),access:bounded(d.access),road:bounded(d.road),car:finite(d.car),trailer:finite(d.trailer),toilets:finite(d.toilets),passport:bounded(d.passport),source:bounded(d.source),tags:(d.tags||[]).slice(0,15).map(v=>bounded(v)),note:d.note?{text:bounded(d.note.text,600),url:url(d.note.url)}:null};
}
function snapshot(x){
 if(!x?.from?.id||!x?.to?.id||!Number.isFinite(x.miles)||x.miles<=0||!x.logistics)throw Error('Invalid trip');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))throw Error('Choose a date and start time');
 const from=endpoint(x.from,x.logistics.start),to=endpoint(x.to,x.logistics.end);
 const geometry=Array.isArray(x.geometry)&&x.geometry.length>=2&&x.geometry.length<=20000&&x.geometry.every(p=>Array.isArray(p)&&p.length===2&&coord(p[0],p[1]))?x.geometry.map(p=>[p[0],p[1]]):null;
 return {schema:1,id:key(from.id,to.id,x.date,x.time),river:bounded(x.river),from,to,date:x.date,time:x.time,miles:x.miles,fast:bounded(x.fast),slow:bounded(x.slow),finish:bounded(x.finish),daylight:bounded(x.daylight),savedAt:new Date().toISOString(),routeDate:bounded(x.routeDate),status:statusValues.includes(x.status)?x.status:'planned',logistics:bounded(x.logistics.status),blocked:!!x.logistics.blocked,restrictions:(x.logistics.restrictions||[]).slice(0,10).map(r=>({text:bounded(r.text,600),url:url(r.url),label:bounded(r.label)})),hazards:Array.isArray(x.hazards)?x.hazards.slice(0,100).map(h=>({kind:bounded(h.kind),name:bounded(h.name),miles:finite(h.miles),advice:bounded(h.advice,500)})):null,geometry,weather:x.weather?{text:bounded(x.weather.text,1000),observedAt:bounded(x.weather.observedAt)}:null,flow:x.flow?{text:bounded(x.flow.text,600),observedAt:bounded(x.flow.observedAt),gauge:bounded(x.flow.gauge),band:bounded(x.flow.band)}:null};
}
function openDB(){
 return new Promise((resolve,reject)=>{
  if(!root.indexedDB)return reject(Error('Device storage unavailable'));
  const r=root.indexedDB.open(DB,1);let settled=false;
  const fail=()=>{if(!settled){settled=true;reject(Error('Device storage unavailable'));}};
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'id'});};
  r.onerror=fail;r.onblocked=fail;r.onsuccess=()=>{if(settled){r.result.close();return;}settled=true;resolve(r.result);};
 });
}
async function transact(mode,fn){
 const db=await openDB();return new Promise((resolve,reject)=>{
  let tx,result,reason;try{tx=db.transaction(STORE,mode);}catch(e){db.close();reject(e);return;}
  tx.oncomplete=()=>{db.close();resolve(result);};
  tx.onabort=tx.onerror=()=>{db.close();reject(reason||tx.error||Error('Storage unavailable'));};
  const fail=e=>{reason=e;try{tx.abort();}catch(_){reject(e);}};
  try{fn(tx.objectStore(STORE),v=>{result=v;},fail);}catch(e){fail(e);}
 });
}
const list=()=>transact('readonly',(s,done)=>{const r=s.getAll();r.onsuccess=()=>done(r.result.filter(x=>x?.schema===1&&typeof x.id==='string'&&typeof x.savedAt==='string'&&x.from&&x.to&&coord(x.from.lat,x.from.lon)&&coord(x.to.lat,x.to.lon)&&Number.isFinite(x.miles)&&x.miles>0&&Array.isArray(x.restrictions)).sort((a,b)=>b.savedAt.localeCompare(a.savedAt)));});
const save=trip=>transact('readwrite',(s,done,fail)=>{
 const get=s.get(trip.id);get.onsuccess=()=>{
  const prior=get.result;const count=s.count();count.onsuccess=()=>{
   if(!prior&&count.result>=MAX)return fail(Error('Trip library is full (40 trips). Export or remove a trip first.'));
   s.put(trip);done(trip);
  };
 };
});
const setStatus=(id,status)=>transact('readwrite',(s,done,fail)=>{
 if(!statusValues.includes(status))return fail(Error('Invalid status'));
 const r=s.get(id);r.onsuccess=()=>{if(!r.result)return fail(Error('Trip not found'));s.put({...r.result,status});done(status);};
});
const remove=id=>transact('readwrite',(s,done)=>{s.delete(id);done(true);});
const clear=()=>transact('readwrite',(s,done)=>{s.clear();done(true);});
function coordinateText(s){return s.lat.toFixed(5)+', '+s.lon.toFixed(5);}
function endpointText(s){
 const parking=s.road==='no-vehicle'?'No vehicle access':s.car===null&&s.trailer===null?'Capacity not reported':(s.car===null?'Car spaces unknown':s.car+' vehicle-only spaces')+'; '+(s.trailer===null?'trailer spaces unknown':s.trailer+' trailer spaces')+' (reported capacity, not availability)';
 return [s.launch+' — '+s.access,'Parking: '+parking,s.passport,s.toilets>0?s.toilets+' toilets reported':'',...s.tags,s.note?.text,s.note?.url,'Source: '+s.source+'; coordinate is launch pin, not verified road entrance.'].filter(Boolean);
}
function routeLink(t){return '/michigan-paddling-map/?site='+encodeURIComponent(t.from.id)+'&to='+encodeURIComponent(t.to.id)+'&date='+encodeURIComponent(t.date)+'&time='+encodeURIComponent(t.time);}
function sketch(t){
 const pts=t.geometry;if(!pts||pts.length<2)return '<p>Mapped channel was not available when saved. No route line is inferred.</p>';
 const cos=Math.cos((t.from.lat+t.to.lat)/2*Math.PI/180),xy=pts.map(p=>[p[1]*cos,-p[0]]);
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;for(const p of xy){xmin=Math.min(xmin,p[0]);xmax=Math.max(xmax,p[0]);ymin=Math.min(ymin,p[1]);ymax=Math.max(ymax,p[1]);}
 const w=360,h=220,pad=24,k=Math.min((w-2*pad)/Math.max(xmax-xmin,1e-8),(h-2*pad)/Math.max(ymax-ymin,1e-8));
 const project=p=>[(w-(xmax-xmin)*k)/2+(p[0]-xmin)*k,(h-(ymax-ymin)*k)/2+(p[1]-ymin)*k];
 const points=xy.map(project),a=points[0],b=points.at(-1),path=points.map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ');
 return '<figure><svg viewBox="0 0 360 220" role="img" aria-label="Saved river channel outline, north up"><rect width="360" height="220" rx="8" fill="#eef3e9"/><polyline points="'+path+'" fill="none" stroke="#075a9c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+[[a,'A','#155b53'],[b,'B','#85520d']].map(([p,l,c])=>'<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="9" fill="'+c+'"/><text x="'+p[0].toFixed(1)+'" y="'+(p[1]+4).toFixed(1)+'" font-size="11" text-anchor="middle" fill="white">'+l+'</text>').join('')+'<text x="12" y="18" font-size="12">N ↑</text></svg><figcaption>Saved channel outline only · no basemap or verified navigation/portage route. © OpenStreetMap contributors, ODbL.</figcaption></figure>';
}
function endpointHtml(s,role){return '<section class="endpoint"><h3>'+esc(role)+' · '+esc(s.name)+'</h3><p class="coords">'+esc(coordinateText(s))+'</p><ul>'+endpointText(s).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></section>';}
function itineraryBody(t){
 const evidence=(label,e)=>'<p><strong>'+label+' — saved snapshot:</strong> '+esc(e?.text||'Not checked when saved.')+(e?.observedAt?' · source time '+esc(e.observedAt):'')+'</p>';
 const hazards=t.hazards===null?'<p>Mapped obstacle inventory unknown.</p>':t.hazards.length?'<ul>'+t.hazards.map(h=>'<li>'+esc([h.kind,h.name,h.miles===null?'':h.miles+' mi',h.advice].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>':'<p>No obstacles recorded in saved route data; unmapped obstacles may exist.</p>';
 return '<article class="itinerary"><p class="kicker">MICHIGAN PADDLING ATLAS · SAVED TRIP</p><h1>'+esc(t.river)+'</h1><p class="route">'+esc(t.from.name)+' → '+esc(t.to.name)+'</p><p><strong>'+esc(t.date)+' · '+esc(t.time)+' Eastern</strong> · '+t.miles.toFixed(1)+' river miles · '+esc(t.fast)+'–'+esc(t.slow)+' paddling</p><p>'+esc(t.finish)+' '+esc(t.daylight)+'</p><p class="warning">Saved '+esc(t.savedAt)+' (UTC). Historical snapshot, not live conditions. Check current weather, flow, restrictions and access before leaving. Times exclude stops, portages and shuttle.</p>'+sketch(t)+endpointHtml(t.from,'A / Put-in')+endpointHtml(t.to,'B / Take-out')+'<h2>Shuttle</h2><p>'+esc(t.logistics)+'</p><p>'+ (t.blocked?'Choose an alternate lawful access or arrange onward travel; vehicle retrieval is not possible at the water-only endpoint.':'Confirm both landings and parking rules; stage a retrieval vehicle at the take-out, bring boats and paddlers to the put-in, and retrieve the upstream vehicle after the float. A booked shuttle is an alternative.')+'</p><h2>Restrictions &amp; mapped obstacles</h2>'+t.restrictions.map(r=>'<p>'+esc(r.text)+' '+esc(r.url||'')+'</p>').join('')+hazards+'<h2>Conditions at save time</h2>'+evidence('Weather',t.weather)+evidence('Observed USGS flow',t.flow)+'<p>Future river flow is unknown. NWS endpoint forecasts do not cover the entire channel.</p><h2>Before departure</h2><ul><li>Confirm parking, permits, access roads, weather and water levels.</li><li>Arrange shuttle, life jackets, weather-appropriate clothing and a float plan.</li><li>Download a separate offline navigation map; this itinerary is not a safety or navigation system.</li></ul><p>Official sources: https://www.weather.gov/ · https://www.michigan.gov/dnr/about/newsroom/closures · https://www.michigan.gov/dnr/buy-and-apply/rec-pp</p><p>Route data build: '+esc(t.routeDate||'Not recorded')+'. Michigan DNR; OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright; USGS; NWS. Built by Chris Izworski.</p></article>';
}
const PRINT_CSS='body{font:16px/1.45 system-ui,sans-serif;color:#18362f;max-width:760px;padding:18px;margin:auto;background:#fffefa}h1{font:600 2rem Georgia,serif;margin:.25rem 0}h2{font:600 1.3rem Georgia,serif;margin:1rem 0 .3rem}h3{margin:.35rem 0}.kicker{font-size:.78rem;letter-spacing:.08em}.route{font-weight:700}.warning{border-left:4px solid #9a6413;padding:.5rem;background:#fff7e7}.endpoint{border:1px solid #c6d1c6;padding:.6rem;margin:.6rem 0;border-radius:6px;break-inside:avoid}.coords{font-weight:700;font-variant-numeric:tabular-nums}figure{margin:1rem 0;break-inside:avoid}svg{width:100%;max-width:480px;display:block}figcaption{font-size:.8rem}p,li{overflow-wrap:anywhere}.itinerary+.itinerary{border-top:2px solid #193d35;margin-top:2rem;padding-top:1rem;break-before:page}@media print{body{font-size:11pt;background:white;padding:0}.warning{background:none}}';
function exportHtml(trips){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Michigan paddling itineraries</title><style>'+PRINT_CSS+'</style></head><body>'+trips.map(itineraryBody).join('')+'</body></html>';}
function download(trips){
 const blob=new Blob([exportHtml(trips)],{type:'text/html;charset=utf-8'}),href=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=href;a.download=trips.length===1?'michigan-paddle-'+trips[0].date+'.html':'michigan-paddling-library.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
const api={BASE,DB,MAX,key,snapshot,list,save,setStatus,remove,clear,coordinateText,routeLink,itineraryBody,exportHtml,download};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PaddleTripLibrary=api;
})(typeof window!=='undefined'?window:globalThis);
