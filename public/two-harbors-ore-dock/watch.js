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
 const a=node('a','Location source ↗');a.href=p.source;detail.replaceChildren(node('h3',p.name),node('p',p.kind),node('p',p.detail),a);
 if(map){for(const [key,m] of markers)m.setStyle({weight:key===id?4:2,radius:key===id?9:6});if(pan){map.panTo(p.point,{animate:false});markers.get(id)?.openTooltip();}}
}
buttons.forEach(b=>{b.disabled=false;b.addEventListener('click',()=>select(b.dataset.place,true));});
function note(s){status.textContent=s+' · Geographic references, not vessel positions. Not for navigation.';}
function startMap(){
 if(!window.L){note('Interactive map unavailable; use the landmark descriptions');return;}
 try{
 host.replaceChildren();map=L.map(host,{scrollWheelZoom:false,keyboard:true,dragging:true,touchZoom:true,zoomAnimation:false,fadeAnimation:false,maxZoom:19});
 map.fitBounds(places.map(p=>p.point),{padding:[32,32],maxZoom:15,animate:false});L.control.scale({imperial:true,metric:false}).addTo(map);
 for(const p of places){const m=L.circleMarker(p.point,{radius:6,weight:2,color:'#fff',fillColor:p.kind.startsWith('Industrial')?'#955728':'#216751',fillOpacity:1}).addTo(map);
 const label=node('span',p.name);m.bindTooltip(label);m.on('click',()=>select(p.id,false));markers.set(p.id,m);}
 select(selected,false);
 host.addEventListener('focusin',()=>map.scrollWheelZoom.enable());host.addEventListener('focusout',e=>{if(!host.contains(e.relatedTarget))map.scrollWheelZoom.disable();});
 const fail=()=>note('Base map unavailable or incomplete; landmark references and descriptions remain');
 fetch('/api/carto-basemap-config',{signal:AbortSignal.timeout(5000)}).then(r=>{if(!r.ok)throw Error('config');return r.json();}).then(c=>{
 if(c.provider!=='CARTO'||typeof c.key!=='string'||!c.key.trim())throw Error('config');
 layer=L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(c.key.trim()),{maxZoom:19,keepBuffer:1,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'});
 let timeout;layer.on('loading',()=>{clearTimeout(timeout);note('Loading CARTO base map');timeout=setTimeout(fail,6500);});layer.on('tileerror',()=>{clearTimeout(timeout);fail();});layer.on('load',()=>{clearTimeout(timeout);const tiles=[...host.querySelectorAll('.leaflet-tile-current')];if(tiles.length&&tiles.every(t=>t.complete&&t.naturalWidth>0))note('CARTO base map');else fail();});layer.addTo(map);}).catch(fail);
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
})();
