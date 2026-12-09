(function(){'use strict';const E=window.CalciteEvidence;if(!E)return;const $=id=>document.getElementById(id),make=(tag,t)=>{const el=document.createElement(tag);if(t!==undefined)el.textContent=t;return el;};const buttons=[...document.querySelectorAll('[data-place]')],mapHost=$('harbor-map'),mapStage=$('map-stage'),mapFallback=$('map-fallback'),mapControls=$('map-controls'),viewAccess=$('view-access-link'),viewOfficial=$('view-access-official');if(!viewOfficial||!mapHost||!mapStage||!mapFallback||!mapControls||!viewAccess||!$('ais-passages')||!$('ais-vessel-details'))return;let map=null,selected='harbor',markers=new Map(),mapScope='harbor',autoFramedLocal=false;
const viewContext=document.querySelector('.view-context'),viewPhoto=document.querySelector('.view-photo');
function setViewContext(id){
 if(!viewContext||!viewPhoto)return;
 viewContext.dataset.view=id;
 const photo=viewPhoto.querySelector('[data-view-photo="'+id+'"]');
 if(!photo)return;
 for(const image of viewPhoto.querySelectorAll('[data-view-photo]'))image.hidden=image!==photo;
 for(const caption of viewPhoto.querySelectorAll('[data-view-caption]'))caption.hidden=caption.dataset.viewCaption!==id;
 function setMedia(state){
  photo.dataset.media=state;
  if(viewContext.dataset.view===id)viewPhoto.dataset.media=state;
 }
 viewPhoto.dataset.media=photo.dataset.media;
 if(photo.dataset.media!=='idle')return;
 requestAnimationFrame(()=>{
  if(viewContext.dataset.view!==id||photo.dataset.media!=='idle')return;
  setMedia('pending');
  photo.addEventListener('load',async()=>{try{await photo.decode();setMedia('loaded');}catch{setMedia('unavailable');}},{once:true});
  photo.addEventListener('error',()=>setMedia('unavailable'),{once:true});
  photo.src=photo.dataset.source;
 });
}
function harborFrame(scope){
 if((scope==='destinations'&&ships.length)||(scope==='harbor'&&ships.some(v=>v.local))){
  // Match the CSS tooltip width cap; include its horizontal padding/border and marker clearance.
  const labelHalf=Math.ceil(Math.min(220,innerWidth*.55)/2)+16;
  const horizontal=Math.min(labelHalf,Math.floor(mapHost.clientWidth/2)-20);
  return {paddingTopLeft:[horizontal,58],paddingBottomRight:[horizontal,36],maxZoom:14,animate:false};
 }
 if(scope!=='harbor'||selected!=='quarry'||mapHost.clientWidth>=550)return {padding:[28,28],maxZoom:14,animate:false};
 const box=mapHost.getBoundingClientRect();
 // Fit both stops into the visible upper map when practical, not by moving the document.
 const visibleHeight=Math.max(76,Math.min(box.height-28,innerHeight-box.top-24));
 return {paddingTopLeft:[26,18],paddingBottomRight:[26,Math.max(28,Math.round(box.height-visibleHeight))],maxZoom:14,animate:false};
}
function select(id,pan){const p=E.places.find(x=>x.id===id);if(!p)return;selected=id;mapFallback.dataset.view=id;setViewContext(id);
for(const item of document.querySelectorAll('[data-map-place]')){
 if(item.dataset.mapPlace===id)item.setAttribute('aria-current','location');
 else item.removeAttribute('aria-current');
}
const mapsUrl='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.maps);
$('view-access-name').textContent=p.name;$('view-access-note').textContent=id==='harbor'?'Public platform overlooking the loading docks.':'Public roadside turnout overlooking the quarry.';
viewOfficial.href=p.source;viewOfficial.setAttribute('aria-label','Official visitor info for '+p.name);
viewAccess.href=mapsUrl;viewAccess.setAttribute('aria-label','Open '+p.name+' in Google Maps');
buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.place===id)));const d=$('place-detail');d.replaceChildren(make('p','YOUR VIEWPOINT'),make('h3',p.name),make('p',p.kind),make('p',p.detail));if(map){markers.forEach((m,k)=>{
 const active=k===id;
 m.setStyle({radius:active?9:6,weight:active?4:2});
 m.getTooltip()?.getElement()?.classList.toggle('selected-overlook',active);
});if(pan)setScope('harbor');}}
buttons.forEach(b=>{b.disabled=false;b.addEventListener('click',()=>select(b.dataset.place,true));});
function showBasemap(state,status){
 const unavailable=state==='fallback';
 if(unavailable&&(mapHost.contains(document.activeElement)||mapControls.contains(document.activeElement)))viewOfficial.focus({preventScroll:true});
 mapStage.dataset.basemap=state;
 mapHost.inert=state!=='ready';
 mapControls.hidden=state!=='ready';
 mapFallback.hidden=!unavailable;
 $('map-status').textContent=status;
}
function showMapFallback(){showBasemap('fallback','Basemap unavailable. Landmark diagram and access links remain available.');}
function startMap(){if(!window.L){showMapFallback();return;}try{showBasemap('loading','Loading basemap…');map=L.map(mapHost,{scrollWheelZoom:false,zoomAnimation:false,fadeAnimation:false,maxZoom:19});map.fitBounds([...E.places.map(p=>p.point),E.PORT],{padding:[28,28],maxZoom:14});L.control.scale({imperial:true,metric:false}).addTo(map);for(const p of E.places){const m=L.circleMarker(p.point,{radius:6,color:'#fff',weight:2,fillOpacity:1,fillColor:p.id==='harbor'?'#14664e':'#94602e'}).addTo(map);m.bindTooltip(make('span',p.name),{direction:p.id==='harbor'?'left':'right',offset:[p.id==='harbor'?-8:8,0],className:'public-overlook-label',opacity:1,permanent:true});m.on('click',()=>select(p.id,false));markers.set(p.id,m);}L.circleMarker(E.PORT,{radius:4,color:'#fff',weight:2,fillColor:'#546d7a',fillOpacity:1}).addTo(map).bindTooltip('Calcite Breakwater Light 2; industrial landmark, not public access');select(selected,false);fetch('/api/carto-basemap-config',{signal:AbortSignal.timeout(5000)}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(c=>{if(c.provider!=='CARTO'||typeof c.key!=='string'||!c.key.trim())throw Error();const tile=L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(c.key.trim()),{maxZoom:19,keepBuffer:1,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'});let timer=null,raf=null,lastRange='',timedOut=false;
 function assessTiles(){
  const zoom=map.getZoom(),bounds=map.getPixelBounds(),size=tile.getTileSize();
  const minX=Math.floor(bounds.min.x/size.x),maxX=Math.ceil(bounds.max.x/size.x)-1,minY=Math.floor(bounds.min.y/size.y),maxY=Math.ceil(bounds.max.y/size.y)-1;
  const range=[zoom,minX,maxX,minY,maxY].join(':');
  if(range!==lastRange){clearTimeout(timer);timer=null;timedOut=false;lastRange=range;}
  const records=new Map(Object.values(tile._tiles||{}).map(t=>[[t.coords.x,t.coords.y,t.coords.z].join(':'),t.el])),tiles=[];
  for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
   const coords=L.point(x,y);coords.z=zoom;
   // Use the pinned Leaflet layer's own validity rules, including its
   // non-wrapping latitude limits and wrapping longitude at world zoom.
   if(tile._isValidTile(coords))tiles.push(records.get([x,y,zoom].join(':')));
  }
  if(tiles.length&&tiles.every(t=>t&&t.classList.contains('leaflet-tile-loaded')&&t.complete&&t.naturalWidth>0)){
   clearTimeout(timer);timer=null;timedOut=false;showBasemap('ready','CARTO base map · approximate landmarks; not for navigation.');return;
  }
  if(timedOut||tiles.some(t=>t&&t.complete&&t.naturalWidth===0)){clearTimeout(timer);timer=null;showMapFallback();return;}
  if(mapStage.dataset.basemap!=='fallback')$('map-status').textContent='Loading basemap…';
  if(timer===null)timer=setTimeout(()=>{timer=null;timedOut=true;scheduleTiles();},6500);
 }
 function scheduleTiles(){if(raf!==null)return;raf=requestAnimationFrame(()=>{raf=null;assessTiles();});}
 tile.on('loading tileloadstart tileload tileerror load',scheduleTiles);map.on('moveend zoomend resize',scheduleTiles);tile.addTo(map);scheduleTiles();}).catch(showMapFallback);}catch{showMapFallback();}}

startMap();
const harborButton=$('map-harbor'),destinationButton=$('map-destinations'),reportButton=$('map-report');
function setScope(scope){mapScope=scope;mapHost.dataset.mapScope=scope;harborButton.setAttribute('aria-pressed',String(scope==='harbor'));destinationButton.setAttribute('aria-pressed',String(scope==='destinations'));if(!map)return;const points=[...E.places.map(p=>p.point),E.PORT];for(const v of ships)if(scope==='destinations'||v.local)points.push([v.lat,v.lon]);map.fitBounds(points,harborFrame(scope));}
harborButton.disabled=!map;harborButton.addEventListener('click',()=>setScope('harbor'));destinationButton.addEventListener('click',()=>setScope('destinations'));
const icons=window.SeawayVesselIcons,stamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}),refresh=$('ais-refresh'),list=$('ais-vessels');let payload=null,blocked=false,busy=false,failed=false,ships=[],selectedShip=null,shipLayer=null;
const passages=$('ais-passages'),vesselDetails=$('ais-vessel-details'),signal=passages.closest('.signal');
function presentShipAction(hasShips){
 const usePassages=!hasShips||failed;
 signal.dataset.answer=usePassages?'passages':'reports';
 signal.dataset.hasShips=String(hasShips);
 signal.dataset.observed=String(hasShips);
 vesselDetails.classList.toggle('action-primary',!usePassages);
 if(!hasShips&&document.activeElement===vesselDetails)passages.focus({preventScroll:true});
 vesselDetails.hidden=!hasShips;
}
const name=v=>typeof v.name==='string'&&v.name.trim()?v.name:'Vessel '+v.mmsi;
// The focus action is derived only from the same eligible reports as the list and map.
function focusCandidate(){return ships.find(v=>v.mmsi===selectedShip)||ships[0]||null;}
function updateReportAction(){if(!reportButton)return;const v=focusCandidate();if(!v&&document.activeElement===reportButton)(mapControls.hidden?viewOfficial:harborButton).focus({preventScroll:true});reportButton.hidden=!v;reportButton.disabled=!v||!map;reportButton.textContent=selectedShip&&v?'Locate selected ship':'Locate a ship report';reportButton.setAttribute('aria-label',v?'Locate '+name(v)+' on the map':'Locate a ship report');}
reportButton?.addEventListener('click',()=>{const v=focusCandidate();if(!v||!map||mapControls.hidden)return;chooseShip(v.mmsi,true);});
function describe(v){return v.kind+' · '+(v.local?'Near Calcite area':v.approach?'Possible approach':'Reported Calcite destination')+' · '+v.distance.toFixed(1)+' nm straight-line from Calcite · '+(v.motion.state==='unknown'?'Motion unknown':v.motion.state==='low-reported-speed'?'Low reported speed':v.speedKnots.toFixed(1)+' kn')+' · '+(Number.isFinite(v.lengthMeters)&&v.lengthMeters>0?Math.round(v.lengthMeters*3.28084)+' ft':'Length unknown')+' · Reported '+stamp.format(new Date(v.seen))+' · Source: '+v.credit;}
function chooseShip(id,pan){selectedShip=id;draw();const v=ships.find(x=>x.mmsi===id);if(v&&map&&pan){setScope(v.local?'harbor':'destinations');}}
function draw(){const active=document.activeElement,focusMarker=active?.dataset?.shipMarker,focusId=active?.dataset?.ship||focusMarker;const now=Date.now(),reports=E.observations(payload,now),destinations=E.destinationReports(payload,now)||[];ships=[...(reports||[]),...destinations];if(!ships.some(v=>v.mmsi===selectedShip))selectedShip=null;const local=ships.filter(v=>v.local),approach=ships.filter(v=>v.approach);presentShipAction(ships.length>0);updateReportAction();
const tripAdvice=$('ship-trip-advice');
if(tripAdvice){
 const recommendation=!failed&&local.length
  ?'A ship was reported nearby. Check access first; no sighting is guaranteed.'
  :'Check passages before a ship-only trip.';
 if(tripAdvice.textContent!==recommendation)tripAdvice.textContent=recommendation;
}

const closest=destinations.slice().sort((a,b)=>a.distance-b.distance)[0];
$('signal-title').textContent=(failed&&ships.length?'Last available: ':'')+(local.length?local.length+' recent commercial ship report'+(local.length===1?'':'s')+' near Calcite':approach.length?'Possible inbound ship report':closest?name(closest)+' reports Calcite as destination':reports===null?'Ship reports unavailable':'No qualifying recent ship reports');
$('ais-answer').textContent=local.length?name(local[0])+' · '+local[0].distance.toFixed(1)+' nm from the breakwater light · reported '+stamp.format(new Date(local[0].seen))+'. Nearby position only, not a confirmed dock or sighting.':approach.length?name(approach[0])+' reports Calcite as destination and a course toward the port. No arrival time or loading is confirmed.':destinations.length?'No recent local ship report. A reported destination is not a confirmed arrival.':reports===null?'For a ship-watching trip, check BoatNerd’s Calcite passage reports. Current activity here is unknown.':'The harbor may still have ships. Check BoatNerd’s passage reports, or choose Quarry View if access permits.';
$('ais-status').textContent=blocked?'Display authorization unavailable.':failed?(reports===null?'Refresh failed; no unexpired report set is available.':'Refresh failed; showing the last unexpired report set.'):reports?'Feed checked '+stamp.format(new Date(payload.checkedAt))+' · Continuous local reception unverified.':'Recent AIS evidence unavailable or expired.';
$('ais-credit').textContent=ships.length?'Source: '+[...new Set(ships.map(v=>v.credit))].join(' · '):'';
for(const [id,count] of [['count-local',local.length],['count-approach',approach.length],['count-destinations',destinations.length]])$(id).textContent=reports===null?'—':String(count);
$('destination-summary').textContent=closest?name(closest)+' · '+closest.distance.toFixed(0)+' nm straight-line · reported '+stamp.format(new Date(closest.seen))+'. No arrival time implied.':'';destinationButton.disabled=!map||!ships.some(v=>!v.local);if(mapScope==='destinations'&&destinationButton.disabled)setScope('harbor');if(map&&mapScope==='harbor'&&local.length&&!autoFramedLocal){autoFramedLocal=true;setScope('harbor');}
const destinationList=$('destination-vessels');list.replaceChildren();destinationList.replaceChildren();for(const v of ships){const b=make('button',name(v));b.type='button';b.dataset.ship=v.mmsi;b.setAttribute('aria-pressed',String(v.mmsi===selectedShip));b.addEventListener('click',()=>chooseShip(v.mmsi,true));const li=make('li');li.append(b,make('small',describe(v)));(v.local||v.approach?list:destinationList).append(li);}if(reports===null){list.append(make('li','Recent local reports are unavailable here. Check the BoatNerd passages above.'));destinationList.append(make('li','Recent Calcite destination reports are unavailable.'));}else{if(!reports.length)list.append(make('li','No qualifying report; this is not an empty-port finding.'));if(!destinations.length)destinationList.append(make('li','No additional qualifying Calcite destination report.'));}
const v=ships.find(x=>x.mmsi===selectedShip),d=$('ais-detail');d.replaceChildren();if(v)d.append(make('h3',name(v)),make('p',describe(v)),make('p','Crew-entered destination: '+(v.destination||'Not reported')+'. No verified loading or berth.'));const mapDetail=$('map-ship-detail');if(mapDetail){mapDetail.hidden=!v;mapDetail.replaceChildren();if(v)mapDetail.append(make('strong',name(v)),make('p',describe(v)));}const legend=$('ship-map-legend');if(legend)legend.hidden=!ships.length;
if(map&&icons){if(!shipLayer)shipLayer=L.layerGroup().addTo(map);shipLayer.clearLayers();for(const x of ships){const g=icons.icon({...x,speedKnots:x.motion.state==='unknown'?null:x.speedKnots},{zoom:map.getZoom(),selected:x.mmsi===selectedShip});const marker=L.marker([x.lat,x.lon],{icon:L.divIcon({className:'live-vessel-marker ship-map-marker soo-ais-symbol '+g.className,html:'<span class="ship-glyph" aria-hidden="true">'+g.html+'</span>',iconSize:g.size,iconAnchor:g.size.map(n=>n/2)}),title:name(x)}).addTo(shipLayer);const el=marker.getElement();el.dataset.shipMarker=x.mmsi;el.setAttribute('aria-label',name(x)+' · '+x.kind+' · select report');marker.bindTooltip(make('span',name(x)),{className:'calcite-vessel-label',direction:'top',offset:[0,-12],permanent:x.mmsi===selectedShip});marker.on('click',()=>chooseShip(x.mmsi,false));}}
if(focusId&&active&&!active.isConnected){const repl=focusMarker?[...document.querySelectorAll('[data-ship-marker]')].find(b=>b.dataset.shipMarker===focusId):[...document.querySelectorAll('[data-ship]')].find(b=>b.dataset.ship===focusId);(repl||[...document.querySelectorAll('[data-ship]')].find(b=>b.dataset.ship===focusId)||refresh).focus({preventScroll:true});}}
async function load(){if(busy)return;busy=true;refresh.disabled=true;try{const r=await fetch('/api/freighter-ais?shipWatch=1',{cache:'no-store',signal:AbortSignal.timeout(12000)});if(r.status===403){payload=null;blocked=true;failed=false;return;}const p=await r.json();if(!r.ok||E.observations(p,Date.now())===null)throw Error();payload=p;blocked=false;failed=false;}catch{failed=true;}finally{busy=false;refresh.disabled=false;draw();}}
refresh.disabled=false;refresh.addEventListener('click',load);load();setInterval(()=>{if(!document.hidden&&!blocked)load();},60000);setInterval(()=>{if(!document.hidden&&payload)draw();},15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){draw();if(!blocked)load();}});})();