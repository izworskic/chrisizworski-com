(function(){
'use strict';
const places=[{"id":"shore","name":"Agate Bay waterfront","kind":"Public shore reference","point":[47.01593,-91.66618],"detail":"Watch across Agate Bay toward the ore docks. This is the published water-monitoring reference near the boat landing, not a surveyed parking entrance. Use the DNR access page for arrival information.","source":"https://waterqualitydata.epa.gov/provider/STORET/MNPCA/MNPCA-16-0001-00-B039/"},{"id":"entrance","name":"East breakwater light","kind":"Harbor entrance landmark","point":[47.0105556,-91.6694444],"detail":"Ships enter between the breakwaters. The east walkway is public recreation; stay on shore if waves, ice or spray make the walkway unsafe. The light pin is a landmark, not a recommendation to walk to its end.","source":"https://www.lrd.usace.army.mil/Missions/Projects/Article/3639864/two-harbors-minnesota/"},{"id":"dock1","name":"Ore Dock 1","kind":"Industrial reference · no public access","point":[47.0166,-91.67439],"detail":"One of the two operating ore-loading structures identified in the Minorca technical filing. Approximate mapped structure center, not a berth boundary or current occupancy.","source":"https://www.openstreetmap.org/way/1382019814"},{"id":"dock2","name":"Ore Dock 2","kind":"Industrial reference · no public access","point":[47.01613,-91.67534],"detail":"The second operating ore dock described in the technical filing. Approximate mapped structure center, not a berth boundary or current occupancy.","source":"https://www.openstreetmap.org/way/1382019815"}];
const cameras={launch:{name:'Two Harbors Boat Launch',id:'sThx7mQM3Uc'},depot:{name:'Two Harbors Depot',id:'rCec9HDbFwA'}};
const by=id=>document.getElementById(id), node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const detail=by('place-detail'), host=by('harbor-map'), status=by('map-status'), buttons=[...document.querySelectorAll('[data-place]')];
let selected='shore',map=null,markers=new Map(),layer=null;
function select(id,pan){
 const p=places.find(x=>x.id===id);if(!p)return;
 selected=id;buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.place===id)));
 const a=node('a','Location source ↗');a.href=p.source;detail.replaceChildren(node('h3',p.name),node('p',p.kind),node('p',p.detail),a);if(id==='shore'){const external=node('a','Find the public waterfront on Google Maps ↗');external.href='https://www.google.com/maps/search/?api=1&query=Agate%20Bay%20waterfront%2C%20Two%20Harbors%2C%20Minnesota';const line=node('p');line.append(external);detail.append(line);}
 if(map){for(const [key,m] of markers){m.closeTooltip();m.setStyle({weight:key===id?4:2,radius:key===id?9:6});}if(pan){map.panTo(p.point,{animate:false});}}
}
buttons.forEach(b=>{b.disabled=false;b.addEventListener('click',()=>select(b.dataset.place,true));});
function note(s){status.textContent=s+' · Geographic references and recent reported vessel positions. Not for navigation.';}
function startMap(){
 if(!window.L){note('Interactive map unavailable; use the landmark descriptions');return;}
 try{
 host.replaceChildren();map=L.map(host,{scrollWheelZoom:false,keyboard:true,dragging:true,touchZoom:true,zoomAnimation:false,fadeAnimation:false,maxZoom:19});
 map.fitBounds([...places.map(p=>p.point),...(window.TwoHarborsEvidence?.OUTLINES.flat()||[])],{padding:[32,32],maxZoom:15,animate:false});L.control.scale({imperial:true,metric:false}).addTo(map);
 for(const p of places){const m=L.circleMarker(p.point,{radius:6,weight:2,color:'#fff',fillColor:p.kind.startsWith('Industrial')?'#955728':'#216751',fillOpacity:1}).addTo(map);
 const label=node('span',p.name);m.bindTooltip(label,{permanent:false,direction:'top'});m.on('click',()=>select(p.id,false));markers.set(p.id,m);}
 if(window.TwoHarborsEvidence)window.TwoHarborsEvidence.OUTLINES.forEach((points,i)=>{const shape=L.polygon(points,{color:'#78451f',weight:2,fillColor:'#b88950',fillOpacity:.38,interactive:true});shape.on('click',()=>select('dock'+(i+1),false));shape.addTo(map);});
 select(selected,false);
 host.addEventListener('focusin',()=>map.scrollWheelZoom.enable());host.addEventListener('focusout',e=>{if(!host.contains(e.relatedTarget))map.scrollWheelZoom.disable();});
 const fail=()=>note('Base map unavailable or incomplete; landmark references and descriptions remain');
 fetch('/api/carto-basemap-config',{signal:AbortSignal.timeout(5000)}).then(r=>{if(!r.ok)throw Error('config');return r.json();}).then(c=>{
 if(c.provider!=='CARTO'||typeof c.key!=='string'||!c.key.trim())throw Error('config');
 layer=L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(c.key.trim()),{maxZoom:19,keepBuffer:1,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'});
 // Leaflet 1.9.4 retains buffered tiles marked current. Compute required tiles from
 // the actual viewport at the active tile zoom; buffered errors must not poison it.
 let timer=null,raf=null,lastRange='',timedOut=false;
 function assessTiles(){
  const zoom=map.getZoom(),bounds=map.getPixelBounds(),size=layer.getTileSize();
  const minX=Math.floor(bounds.min.x/size.x),maxX=Math.ceil(bounds.max.x/size.x)-1,minY=Math.floor(bounds.min.y/size.y),maxY=Math.ceil(bounds.max.y/size.y)-1;
  const range=[zoom,minX,maxX,minY,maxY].join(':');
  if(range!==lastRange){clearTimeout(timer);timer=null;timedOut=false;lastRange=range;}
  const records=new Map(Object.values(layer._tiles||{}).map(t=>[[t.coords.x,t.coords.y,t.coords.z].join(':'),t.el])),tiles=[];
  for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
   const coords=L.point(x,y);coords.z=zoom;
   // Use the pinned Leaflet layer's own validity rules, including its
   // non-wrapping latitude limits and wrapping longitude at world zoom.
   if(layer._isValidTile(coords))tiles.push(records.get([x,y,zoom].join(':')));
  }
  if(tiles.length&&tiles.every(t=>t&&t.classList.contains('leaflet-tile-loaded')&&t.complete&&t.naturalWidth>0)){
   clearTimeout(timer);timer=null;timedOut=false;note('CARTO base map');return;
  }
  if(timedOut||tiles.some(t=>t&&t.complete&&t.naturalWidth===0)){clearTimeout(timer);timer=null;fail();return;}
  note('Loading CARTO base map');
  if(timer===null)timer=setTimeout(()=>{timer=null;timedOut=true;scheduleTiles();},6500);
 }
 function scheduleTiles(){if(raf!==null)return;raf=requestAnimationFrame(()=>{raf=null;assessTiles();});}
 layer.on('loading tileloadstart tileload tileerror load',scheduleTiles);map.on('moveend zoomend resize',scheduleTiles);layer.addTo(map);scheduleTiles();}).catch(fail);
 }catch{note('Interactive map unavailable; use the landmark descriptions');}
}
const panel=by('camera-player'),close=by('close-camera'),cameraNote=by('camera-note'),cameraButtons=[...document.querySelectorAll('[data-camera]')];
function camera(key){
 const c=cameras[key];panel.replaceChildren();panel.hidden=!c;close.hidden=!c;
 cameraButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.camera===key)));
 if(!c){cameraNote.textContent='No camera loaded.';return;}
 const frame=node('iframe');frame.title=c.name+' — provider video';frame.src='https://www.youtube-nocookie.com/embed/'+c.id+'?rel=0&playsinline=1';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;panel.append(frame);
 cameraNote.textContent='Selected: '+c.name+'. Player availability is not verified; use the original camera link if it cannot play.';
}
cameraButtons.forEach(b=>{b.disabled=false;b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>camera(b.dataset.camera));});
close.addEventListener('click',()=>{const previous=cameraButtons.find(b=>b.getAttribute('aria-pressed')==='true');camera(null);previous?.focus();});
startMap();

// Reuse the approved lake-wide feed, shared freshness rules and shared vessel glyphs.
const E=window.TwoHarborsEvidence, icons=window.SeawayVesselIcons, stamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const vesselList=by('ais-vessels'),vesselDetail=by('ais-detail'),refresh=by('ais-refresh');
let payload=null,failed=false,blocked=false,busy=false,selectedShip=null,shipLayer=null,ships=[],priorFixes=new Map(),latestFixes=new Map();
function attributedRows(p,now){
 const credits=new Map(p.attribution.filter(a=>a&&typeof a.source==='string'&&typeof a.credit==='string'&&a.credit.trim()).map(a=>[a.source,a.credit]));
 const checked=window.GreatLakesAisEvidence.utcMs(p.checkedAt);
 return E.classify(p.vessels,now).filter(v=>credits.has(v.source)&&window.GreatLakesAisEvidence.utcMs(v.seen)<=checked).map(v=>({...v,credit:credits.get(v.source)}));
}
function remember(p,now){
 const incoming=attributedRows(p,now),next=new Map(),prior=new Map();
 for(const v of incoming.filter(v=>v.local)){
  const id=String(v.mmsi),old=latestFixes.get(id),oldTime=window.GreatLakesAisEvidence.utcMs(old?.seen),newTime=window.GreatLakesAisEvidence.utcMs(v.seen);
  if(old&&old.source===v.source&&old.credit===v.credit&&newTime>oldTime&&now-oldTime<=15*60000)prior.set(id,old);
  else if(old&&newTime===oldTime&&old.source===v.source&&old.credit===v.credit&&old.lat===v.lat&&old.lon===v.lon&&old.dock===v.dock&&old.side===v.side&&old.speedKnots===v.speedKnots){const p=priorFixes.get(id);if(p&&now-window.GreatLakesAisEvidence.utcMs(p.seen)<=15*60000)prior.set(id,p);}
  next.set(id,v);
 }
 latestFixes=next;priorFixes=prior;
}
function clearFixes(){latestFixes.clear();priorFixes.clear();}
function changeFor(v,now){return !failed&&!blocked?E.dockComparison(priorFixes.get(String(v.mmsi)),v,now):null;}
function changeText(c){return (c.state==='same-face'?'Two low-speed reports beside the same dock face':'Earlier dock-side report; latest report moving elsewhere near Agate Bay')+' · '+c.minutes.toFixed(1)+' min apart · '+c.miles.toFixed(2)+' nautical miles between fixes · '+stamp.format(new Date(c.from))+' to '+stamp.format(new Date(c.to))+'.';}
const label=v=>v.name||'Vessel '+v.mmsi;
function describe(v){return (v.local?'Near Agate Bay':v.distanceNm.toFixed(1)+' nautical miles from entrance')+' · '+(Number.isFinite(v.speedKnots)?v.speedKnots.toFixed(1)+' kn':'Speed not reported')+' · '+(Number.isFinite(v.lengthMeters)?Math.round(v.lengthMeters*3.28084)+' ft':'Length unknown')+' · Reported '+stamp.format(new Date(v.seen));}
function selectShip(id,pan){selectedShip=id;drawVessels(false);const v=ships.find(x=>String(x.mmsi)===id);if(v&&map&&pan)map.panTo([v.lat,v.lon],{animate:false});}
function drawVessels(rebuild=true){
 const active=document.activeElement,focusedMarker=active?.dataset?.shipMarker,focused=active?.dataset?.ship||focusedMarker;
 if(rebuild){const now=Date.now(),age=now-Date.parse(payload?.checkedAt);ships=E&&payload&&Number.isFinite(age)&&age>=0&&age<=30*60000?attributedRows(payload,now):[];if(!ships.length&&(!payload||!Number.isFinite(age)||age<0||age>30*60000))clearFixes();}
 if(!ships.some(v=>String(v.mmsi)===selectedShip))selectedShip=null;
 const local=ships.filter(v=>v.local),approach=ships.filter(v=>v.approach),visible=[...local,...approach.filter(v=>!v.local)];
 by('ais-status').textContent=blocked?'AIS display authorization unavailable.':failed?'Refresh failed; only unexpired last reports are shown.':payload?'Feed checked '+stamp.format(new Date(payload.checkedAt))+' · '+local.length+' recent harbor-area report'+(local.length===1?'':'s')+'. Local coverage is not established by a successful lake-wide response.':'AIS reports unavailable.';
 by('ais-answer').textContent=blocked||!payload||failed&&!ships.length?'Current AIS evidence unavailable. Dock occupancy is unknown, not empty.':local.length?local.length+' recent vessel report'+(local.length===1?'':'s')+' near Agate Bay. Exact berth occupancy is unknown.':approach.length?label(approach[0])+' reports Two Harbors as destination and a course toward the entrance. Arrival is not confirmed.':'No qualifying harbor or approach report. Dock occupancy is unknown, not empty.';
 by('ais-credit').textContent=payload?'Source: '+payload.attribution.map(a=>String(a.credit||a.source)).join(' · '):'';
 const docks=by('dock-evidence');docks.replaceChildren();for(const id of ['dock1','dock2']){const near=ships.filter(v=>v.dock===id);docks.append(node('p',(id==='dock1'?'Dock 1: ':'Dock 2: ')+(near.length?near.map(label).join(', ')+' — low-speed report beside mapped dock structure ('+near.map(v=>v.side).join(', ')+'); berth and loading unconfirmed.':'Occupancy unknown; no qualifying dock-side report.')));}
 const changes=by('dock-changes');changes.replaceChildren();const now=Date.now();
 for(const v of local){const c=changeFor(v,now);if(!c)continue;const b=node('button',label(v));b.type='button';b.addEventListener('click',()=>selectShip(String(v.mmsi),true));const li=node('li');li.append(b,node('p',changeText(c)),node('small',v.credit));changes.append(li);}
 by('dock-change-note').textContent=failed||blocked||!payload?'Current comparison unavailable.':changes.children.length?'Distinct recent reports compared. Check a camera for actual activity.':'No qualifying pair yet; refresh for another distinct position.';
 vesselList.replaceChildren();for(const v of visible){const b=node('button',label(v));b.type='button';b.dataset.ship=String(v.mmsi);b.setAttribute('aria-pressed',String(selectedShip===String(v.mmsi)));b.addEventListener('click',()=>selectShip(String(v.mmsi),true));const li=node('li');li.append(b,node('small',describe(v)));vesselList.append(li);}
 if(!visible.length)vesselList.append(node('li','No qualifying current report; the harbor may still have traffic.'));
 vesselDetail.replaceChildren();const v=ships.find(x=>String(x.mmsi)===selectedShip);if(v){vesselDetail.append(node('h3',label(v)),node('p',describe(v)),node('p','Crew-entered destination: '+(v.destination||'Not reported')+'. A position cannot confirm loading.'));const method=E.loadingMethod(v.dock,v.side),change=changeFor(v,Date.now());if(method)vesselDetail.append(node('p','Nearby dock face: '+method+' (2022 technical filing; not observed loading).'));if(change)vesselDetail.append(node('p',changeText(change)));}
 if(map&&icons){if(!shipLayer)shipLayer=L.layerGroup().addTo(map);shipLayer.clearLayers();for(const x of visible){const g=icons.icon(x,{zoom:map.getZoom(),selected:String(x.mmsi)===selectedShip});const marker=L.marker([x.lat,x.lon],{icon:L.divIcon({className:'live-vessel-marker ship-map-marker soo-ais-symbol type-'+g.kind+' size-'+g.band+(String(x.mmsi)===selectedShip?' is-selected':''),html:'<span class="ship-glyph" aria-hidden="true">'+g.html+'</span>',iconSize:g.size,iconAnchor:g.size.map(n=>n/2)}),title:label(x)}).addTo(shipLayer);marker.getElement().dataset.shipMarker=String(x.mmsi);marker.bindTooltip(node('span',label(x)));marker.on('click',()=>selectShip(String(x.mmsi),false));}}
 if(focused&&active&&!active.isConnected){const replacement=focusedMarker&&[...host.querySelectorAll('[data-ship-marker]')].find(b=>b.dataset.shipMarker===focusedMarker),listButton=[...vesselList.querySelectorAll('button')].find(b=>b.dataset.ship===focused);(replacement||listButton||refresh).focus({preventScroll:true});}
}
async function loadShips(){if(busy||!E)return;busy=true;refresh.disabled=true;try{const r=await fetch('/api/freighter-ais?shipWatch=1',{signal:AbortSignal.timeout(12000),cache:'no-store'});const p=await r.json();if(r.status===403){blocked=true;failed=false;payload=null;clearFixes();return;}if(!r.ok||!p.ok||p.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(p.vessels)||!Array.isArray(p.attribution)||!Number.isFinite(Date.parse(p.checkedAt)))throw Error('Invalid feed');const now=Date.now(),age=now-window.GreatLakesAisEvidence.utcMs(p.checkedAt);if(!Number.isFinite(age)||age<0||age>30*60000){payload=null;clearFixes();failed=true;blocked=false;return;}remember(p,now);payload=p;failed=false;blocked=false;}catch{failed=true;clearFixes();}finally{busy=false;refresh.disabled=false;drawVessels();}}
refresh.addEventListener('click',loadShips);refresh.disabled=!E;loadShips();setInterval(()=>{if(!document.hidden&&!blocked)loadShips();},60000);setInterval(()=>{if(!document.hidden&&payload)drawVessels();},15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){drawVessels();if(!blocked)loadShips();}});

})();
