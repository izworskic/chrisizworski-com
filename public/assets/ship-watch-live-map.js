(function(){
'use strict';
const root=document.querySelector('[data-ship-watch]');if(!root)return;
const by=id=>document.getElementById(id), E=window.GreatLakesAisEvidence, icons=window.SeawayVesselIcons;
const site=root.dataset.shipWatch, bay=site==='saginaw', mack=site==='mackinac';
const cfg=mack?{local:[[45.772,-84.80],[45.862,-84.645]],region:[[45.6,-85.45],[46.05,-84.25]],park:[['bridge-view','Bridge View Park',[45.84696,-84.72691]],['straits-state','Straits State Park',[45.854132,-84.720086]],['alexander-henry','Alexander Henry Park',[45.786847,-84.727695]],['wawatam','Wawatam Park',[45.78317,-84.72307]]]}:bay?{local:[[43.586,-83.913],[43.655,-83.825]],region:[[43.58,-84.02],[44.18,-83.05]],park:[['wenonah','Wenonah Park',[43.597778,-83.89222]],['veterans','Veterans Memorial Park',[43.595755127707,-83.8986283315992]],['smith','Smith Park',[43.615587961123,-83.8461971282959]]]}:
{local:[[46.5705,-87.400],[46.5905,-87.372]],region:[[46.37,-87.8],[47.1,-86.15]],park:[['presque','Presque Isle public shore',[46.580989,-87.383867]]]};
const lakeBounds=[[41,-93],[49,-76]], host=by('live-ship-map'),list=by('live-vessels'),search=by('live-search'),detail=by('live-inspector'),refresh=by('live-refresh');
const node=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;};
const text=(id,value)=>{by(id).textContent=value;};
const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'});
const stamp=v=>date.format(new Date(v)), name=v=>v.name||'Vessel '+v.mmsi;
const coords=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
const numeric=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
let map=null,layer=null,markers=new Map(),parks=new Map(),data=null,selected=null,failed=false,blocked=false,busy=false,baseState='Map loading',baseLayer=null;
function note(){text('live-map-note',baseState+' · AIS positions are reported, not continuous GPS tracks. For shore viewing, not navigation.');}
function tiles(){
 if(!map)return;
 function osm(){if(baseLayer)map.removeLayer(baseLayer);baseLayer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});baseLayer.on('loading',()=>{baseState='Loading base map';note();});baseLayer.on('load',()=>{const images=[...host.querySelectorAll('.leaflet-tile-current')];baseState=images.length&&images.every(i=>i.complete&&i.naturalWidth>0)?'OpenStreetMap':'Base map incomplete';note();});baseLayer.on('tileerror',()=>{baseState='Base map unavailable or incomplete';note();});baseLayer.addTo(map);}
 fetch('/api/carto-basemap-config',{signal:AbortSignal.timeout(4200)}).then(r=>{if(!r.ok)throw Error('config');return r.json();}).then(c=>{
  if(c.provider!=='CARTO'||typeof c.key!=='string'||!c.key.trim())throw Error('config');
  const tile=L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(c.key.trim()),{maxZoom:19,keepBuffer:1,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'});
  baseLayer=tile;let timeout;
  const fallback=()=>{if(baseLayer!==tile)return;clearTimeout(timeout);osm();};
  tile.on('loading',()=>{clearTimeout(timeout);timeout=setTimeout(fallback,6500);});
  tile.on('tileerror',fallback);
  tile.on('load',()=>{if(baseLayer!==tile)return;clearTimeout(timeout);baseState='CARTO';note();});
  tile.addTo(map);
 }).catch(osm);
}
const riverViewNames={local:'Bay City river overview',region:'Saginaw Bay overview',lakes:'Great Lakes overview'};
function riverView(label,id){
 if(!bay)return;
 const note=by('saginaw-map-view');if(note)note.textContent=label;
 for(const [key,marker] of parks){
  const active=key===id;
  marker.setStyle({color:active?'#fff8df':'#fff',fillColor:active?'#9a421d':'#216751',weight:active?3:2});
  marker.setRadius(active?11:7);
  if(active)marker.bringToFront();
 }
}
function chooseExtent(key){if(!map)return;const bounds=key==='lakes'?lakeBounds:cfg[key];if(!bounds)return;
 if(bay){map.closePopup();riverView(riverViewNames[key]);}
 map.fitBounds(bounds,{padding:[20,20],animate:false,maxZoom:key==='local'?14:12});
}
function focusPark(id,forceScroll){
 if(bay&&cfg.park.some(p=>p[0]===id))document.dispatchEvent(new CustomEvent('saginaw:park-focused',{detail:{id}}));
 const p=parks.get(id);if(!p){if(bay&&by('saginaw-map-view'))riverView('Map unavailable. Directions remain available.');return;}
 if(bay)riverView('Map centered on '+cfg.park.find(x=>x[0]===id)[1],id);
 map.setView(p.getLatLng(),bay?15:14,{animate:false});p.openPopup();
 const rect=host.getBoundingClientRect();
 const center=rect.top+rect.height/2;
 if(forceScroll||center<100||center>window.innerHeight-100)host.scrollIntoView({block:'center',behavior:'auto'});
}
function addPark(id,label,p){if(!map||!coords(p))return;const m=L.circleMarker(p,{radius:7,color:'#fff',weight:2,fillColor:'#216751',fillOpacity:1}).bindTooltip(node('span',label),{direction:'top'}).bindPopup(node('strong',label),{autoPan:false}).addTo(map);parks.set(id,m);if(bay)m.on('click',()=>focusPark(id,false));}
function initMap(){
 if(!window.L||!icons||!E){baseState='Interactive map unavailable';note();return;}
 host.replaceChildren();map=L.map(host,{scrollWheelZoom:false,dragging:true,touchZoom:true,keyboard:true,doubleClickZoom:true,zoomControl:true,minZoom:4,maxZoom:19,zoomAnimation:false,fadeAnimation:false});
 layer=L.layerGroup().addTo(map);chooseExtent('local');L.control.scale({imperial:true,metric:false}).addTo(map);
 for(const p of cfg.park)addPark(...p);
 if(bay)fetch('./corridor.json',{signal:AbortSignal.timeout(5000)}).then(r=>{if(!r.ok)throw Error('geometry');return r.json();}).then(d=>{
   if(Array.isArray(d.channel)&&d.channel.length>1&&d.channel.every(coords))L.polyline(d.channel,{weight:1,color:'#497e94',dashArray:'4 7',interactive:false}).addTo(map);
   for(const p of d.docks||[])if(coords(p.point)&&typeof p.name==='string')L.circleMarker(p.point,{radius:3,color:'#fff',weight:1,fillColor:'#78451f',fillOpacity:1}).bindTooltip(node('span',p.name+' · commercial dock')).addTo(map);
 }).catch(()=>{});
 else if(mack)L.circleMarker([45.815306,-84.728028],{radius:6,color:'#fff',weight:2,fillColor:'#0d3545',fillOpacity:1}).bindTooltip('Mackinac Bridge center span').addTo(map);
 else{const ne=[[46.5806475,-87.3894793],[46.5775844,-87.3856410]],sw=[[46.5805625,-87.3895686],[46.5774832,-87.3858330]];L.polygon([...ne,...sw.slice().reverse()],{color:'#233d48',weight:2,fillOpacity:.85}).bindTooltip('Working ore dock').addTo(map);L.polyline(ne,{color:'#a35c22',weight:3,interactive:false}).addTo(map);}
 map.on('moveend',renderList);map.on('zoomend',()=>{syncMarkers();renderList();});
 if(bay)map.on('dragstart',()=>{map.closePopup();riverView('Exploring the river map');});
 // Enable wheel zoom only when the map has focus; the page remains scrollable.
 host.addEventListener('focusin',()=>map.scrollWheelZoom.enable());host.addEventListener('focusout',e=>{if(!host.contains(e.relatedTarget))map.scrollWheelZoom.disable();});
 tiles();
}
function fresh(){const now=Date.now();return data&&E?data.vessels.filter(v=>E.positionFresh(v,now)&&/^\d{9}$/.test(String(v.mmsi))&&coords([v.lat,v.lon])):[];}
function matches(v){const q=search.value.trim().toLowerCase();return !q||name(v).toLowerCase().includes(q)||String(v.mmsi).includes(q);}
function icon(v){const picked=String(v.mmsi)===selected,g=icons.icon(v,{zoom:map.getZoom(),selected:picked}),m=E.motion(v,Date.now()),state=picked?'selected':m.state==='moving'?'local':m.state==='low-reported-speed'?'stopped':'motion-unknown';return {key:g.key+state,icon:L.divIcon({className:'live-vessel-marker ship-map-marker soo-ais-symbol type-'+g.kind+' size-'+g.band+' is-'+state,html:'<span class="ship-glyph" aria-hidden="true">'+g.html+'</span>',iconSize:g.size,iconAnchor:g.size.map(n=>Math.round(n/2)),popupAnchor:[0,-Math.round(g.size[1]/2)]})};}
function speed(v){return numeric(v.speedKnots,0,102.1)?v.speedKnots.toFixed(1)+' kn':'Not reported';}
function popup(v){const box=node('div');box.append(node('strong',name(v)),node('p',speed(v)+' · '+(v.destination||'Destination not reported')),node('p','Course '+(numeric(v.course,0,359.9)?Math.round(v.course)+'°':'not reported')+' · '+(numeric(v.lengthMeters,1,500)?Math.round(v.lengthMeters*3.28084)+' ft':'Length not reported')),node('p','Reported '+stamp(v.seen)+' · '+(v.source||'Unknown source')));return box;}
function syncMarkers(){
 if(!map)return;
 const current=new Map(fresh().filter(matches).map(v=>[String(v.mmsi),v]));
 for(const [id,m] of markers)if(!current.has(id)){layer.removeLayer(m.marker);markers.delete(id);}
 for(const [id,v] of current){
  const g=icon(v);let entry=markers.get(id);
  if(!entry){const marker=L.marker([v.lat,v.lon],{icon:g.icon,title:name(v),alt:name(v),keyboard:true,zIndexOffset:id===selected?500:0}).addTo(layer);
   marker.bindTooltip(node('span',name(v))).bindPopup(popup(v),{autoPan:false});marker.on('click',()=>select(id,false));marker.on('keypress',()=>select(id,false));
   entry={marker,key:g.key,v};markers.set(id,entry);
  }else{if(entry.v.lat!==v.lat||entry.v.lon!==v.lon)entry.marker.setLatLng([v.lat,v.lon]);if(entry.key!==g.key){entry.marker.setIcon(g.icon);entry.key=g.key;}entry.marker.setZIndexOffset(id===selected?500:0);if(entry.v!==v)entry.marker.setPopupContent(popup(v));entry.v=v;}
 }
}
function renderDetail(){
 const v=fresh().find(x=>String(x.mmsi)===selected);
 const hadFocus=detail.contains(document.activeElement);
 detail.replaceChildren();detail.hidden=!v;if(!v){selected=null;if(hadFocus)search.focus({preventScroll:true});return;}
 const top=node('div');top.className='live-inspector-head';const close=node('button','Close');close.type='button';close.addEventListener('click',()=>{selected=null;map?.closePopup();renderDetail();syncMarkers();renderList();});top.append(node('h2',name(v)),close);
 const facts=node('dl');for(const [k,val] of [['Reported position',v.lat.toFixed(4)+', '+v.lon.toFixed(4)],['Speed',speed(v)],['Course',numeric(v.course,0,359.9)?Math.round(v.course)+'°':'Not reported'],['Destination',v.destination||'Not reported'],['Type',icons?.icon(v).label||'Not reported'],['Length',numeric(v.lengthMeters,1,500)?Math.round(v.lengthMeters*3.28084)+' ft':'Not reported'],['AIS report',stamp(v.seen)],['Source',v.source||'Unknown'],['MMSI',String(v.mmsi)]]){facts.append(node('dt',k),node('dd',val));}
 detail.append(top,facts,node('p','Reported destination and movement do not guarantee a port call or passage time.'));
 if(hadFocus)close.focus({preventScroll:true});
}
function select(id,focus){selected=id;renderDetail();syncMarkers();renderList();const entry=markers.get(id);if(entry&&focus){if(bay)riverView('Map centered on '+name(entry.v));map.panTo([entry.v.lat,entry.v.lon],{animate:false});entry.marker.openPopup();}else if(entry)entry.marker.openPopup();}
function renderList(){
 if(!list)return;const querying=Boolean(search.value.trim());const visible=fresh().filter(matches).filter(v=>querying||!map||map.getBounds().contains([v.lat,v.lon]));
 text('live-list-title',querying?'Matching Great Lakes ships':'Ships in this map view');
 const focused=list.contains(document.activeElement)?document.activeElement.dataset.mmsi:null;
 list.replaceChildren();
 text('live-list-note',blocked?'Current reports cannot be displayed here. Open the existing Great Lakes tracker above.':failed&&!data?'Current reports unavailable.':!data?'Waiting for current AIS reports.':visible.length+' recent '+(visible.length===1?'report':'reports')+(querying?' matching search':' in view')+(!visible.length?'; this does not establish an empty waterway.':'.'));
 for(const v of visible){const b=node('button',name(v));b.type='button';b.dataset.mmsi=String(v.mmsi);b.setAttribute('aria-pressed',String(String(v.mmsi)===selected));b.addEventListener('click',()=>select(String(v.mmsi),true));const li=node('li');li.append(b,node('small',speed(v)+' · '+(v.destination||'Destination not reported')));list.append(li);}
 if(focused){const replacement=[...list.querySelectorAll('button')].find(b=>b.dataset.mmsi===focused);(replacement||search).focus({preventScroll:true});}
}
function update(){
 const count=fresh().length;
 text('live-status',blocked?'Live AIS unavailable on this page':failed?(data?'Refresh failed · retained recent reports':'Live AIS unavailable'):data?count+' recent Great Lakes AIS '+(count===1?'report':'reports'):'Checking current AIS reports…');
 text('live-checked',data?'Feed checked '+stamp(data.checkedAt)+' · reports up to 30 minutes old':'');
 if(data){const credit=by('live-credits');credit.replaceChildren(node('span','Source credits: '));for(const [i,a] of data.attribution.entries()){if(i)credit.append(' · ');if(String(a.source).toLowerCase()==='aishub'){const link=node('a','Data: AISHub contributors');link.href='https://www.aishub.net/';credit.append(link);}else credit.append(node('span',String(a.credit||a.source)));}}
 else text('live-credits','');
 renderDetail();syncMarkers();renderList();
 document.dispatchEvent(new CustomEvent('shipwatch:update',{detail:{site,data,failed,blocked}}));
}
async function load(){
 if(busy)return;busy=true;refresh.disabled=true;
 try{const response=await fetch('/api/freighter-ais?shipWatch=1'+(mack?'&passage=mackinac':''),{signal:AbortSignal.timeout(12000)});
  const payload=await response.json();
  if(response.status===403&&payload.code==='AIS_DISPLAY_NOT_AUTHORIZED'){blocked=true;failed=false;data=null;selected=null;return;}
  if(!response.ok||!payload.ok||payload.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(payload.vessels)||!Array.isArray(payload.attribution)||!Number.isFinite(Date.parse(payload.checkedAt)))throw Error('AIS unavailable');
  data=payload;failed=false;blocked=false;
 }catch{failed=true;}finally{busy=false;refresh.disabled=false;update();}
}
refresh.addEventListener('click',load);
document.addEventListener('shipwatch:select',e=>{const id=String(e.detail?.mmsi||'');if(!fresh().some(v=>String(v.mmsi)===id))return;search.value='';select(id,true);host.scrollIntoView({block:'center',behavior:'auto'});});
search.addEventListener('input',()=>{if(selected&&!fresh().some(v=>String(v.mmsi)===selected&&matches(v)))selected=null;renderDetail();syncMarkers();renderList();});
document.querySelectorAll('[data-live-extent]').forEach(b=>b.addEventListener('click',()=>chooseExtent(b.dataset.liveExtent)));
document.querySelectorAll('[data-live-park]').forEach(b=>b.addEventListener('click',()=>focusPark(b.dataset.livePark,true)));
if(bay)document.addEventListener('saginaw:focus-park',e=>focusPark(e.detail?.id,false));
const camera=by('saginaw-camera-toggle'),cameraBox=by('saginaw-camera-player');if(camera&&cameraBox){camera.hidden=false;camera.addEventListener('click',()=>{const open=camera.getAttribute('aria-expanded')==='true';cameraBox.replaceChildren();cameraBox.hidden=open;camera.setAttribute('aria-expanded',String(!open));camera.textContent=open?'Load camera here':'Close camera';if(!open){const frame=node('iframe');frame.title='City of Essexville lower-river camera at Smith Park';frame.src='https://www.youtube-nocookie.com/embed/zWohYnhiBpg?rel=0&playsinline=1';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;cameraBox.append(frame);}});}
initMap();load();setInterval(()=>{if(!document.hidden&&!blocked)load();},60000);setInterval(()=>{if(!document.hidden&&data)update();},15000);
})();
