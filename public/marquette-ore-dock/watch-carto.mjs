// CARTO is the existing site provider; the local shoreline remains the fallback.
import {ORE_FACE,OTHER_FACE,SHORE_VIEW} from './watch-core.mjs';

const bounds={
 dock:[[46.57705,-87.39015],[46.58165,-87.38305]],
 harbor:[[46.5675,-87.4006],[46.5930,-87.3350]],
};
export async function startCarto(host,display,onMove=()=>{}) {
 const L=window.L;
 if(!L?.map)return null;
 let conf;
 try{
  const response=await fetch('/api/carto-basemap-config',{credentials:'same-origin',signal:AbortSignal.timeout(4200)});
  if(!response.ok)return null;
  conf=await response.json();
 }catch{return null;}
 if(conf?.provider!=='CARTO'||typeof conf.key!=='string'||!conf.key.trim())return null;
 const parent=host.parentElement;
 let ready=false,arrivals=0,failed=false,timer,lens='dock',initializing=true;
 const map=L.map(host,{
  zoomControl:true,attributionControl:false,scrollWheelZoom:false,dragging:true,keyboard:true,
  touchZoom:true,doubleClickZoom:true,boxZoom:false,zoomAnimation:false,fadeAnimation:false,
  zoomSnap:0.25,maxZoom:17,minZoom:10,
  maxBounds:[[46.53,-87.43],[46.63,-87.29]],maxBoundsViscosity:0.8,
 });
 function expose(show){
  if(ready===show&&!initializing)return;
  initializing=false;ready=show;
  const focused=host.contains(document.activeElement);
  parent.classList.toggle('carto-active',show);
  host.inert=!show;
  host.setAttribute('aria-hidden',String(!show));
  if(!show&&focused)document.getElementById(lens==='dock'?'map-dock':'map-harbor')?.focus({preventScroll:true});
  display(show);
 }
 function suspend(){
  clearTimeout(timer);arrivals=0;failed=false;
  // Keep the current chart visible while another tile batch is loading.
  // Switching to the fixed fallback on every pan interrupts the gesture.
  timer=setTimeout(()=>expose(false),5000);
 }
 const tiles=L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key='+encodeURIComponent(conf.key.trim()),{
  maxZoom:17,keepBuffer:1,referrerPolicy:'strict-origin-when-cross-origin',
 });
 tiles.on('loading',suspend);
 tiles.on('tileload',()=>{arrivals++;});
 tiles.on('tileerror',()=>{failed=true;expose(false);});
 tiles.on('load',()=>{
  clearTimeout(timer);
  const images=Array.from(host.querySelectorAll('.leaflet-tile-current'));
  const loaded=images.length?images:Array.from(host.querySelectorAll('.leaflet-tile-loaded'));
  expose(!failed&&arrivals>0&&loaded.length>0&&loaded.every(img=>img.complete&&img.naturalWidth>0));
 });
 function select(next){
  lens=next==='harbor'?'harbor':'dock';
  map.fitBounds(bounds[lens],{animate:false,padding:[20,26]});
 }
 select(lens);tiles.addTo(map);
 L.control.scale({imperial:false,metric:true,maxWidth:85,position:'bottomleft'}).addTo(map);
 const exact=[ORE_FACE.start,ORE_FACE.end,OTHER_FACE.end,OTHER_FACE.start];
 L.polygon(exact,{interactive:false,color:'#233d48',weight:2,fillColor:'#233d48',fillOpacity:.92}).addTo(map);
 L.polyline([ORE_FACE.start,ORE_FACE.end],{interactive:false,color:'#b45f05',opacity:1,weight:4}).addTo(map);
 L.polyline([OTHER_FACE.start,OTHER_FACE.end],{interactive:false,color:'#71569b',opacity:1,weight:4}).addTo(map);
 const label=(point,word,direction)=>L.circleMarker(point,{interactive:false,radius:0,opacity:0,fillOpacity:0})
  .bindTooltip(word,{permanent:true,direction,offset:direction==='left'?[-8,0]:[8,0],className:'mqt-map-label'}).addTo(map);
 label(ORE_FACE.end,'Working ore dock','left');
 // The colored faces are the mapped geometry, not measured berth occupancy.
 const at=(face,t)=>[face.start[0]+(face.end[0]-face.start[0])*t,face.start[1]+(face.end[1]-face.start[1])*t];
 const faceLabels=L.layerGroup();
 L.circleMarker(at(ORE_FACE,.30),{radius:0,opacity:0,fillOpacity:0,interactive:false}).bindTooltip('NE face',{permanent:true,direction:'right',offset:[7,0],className:'mqt-map-label'}).addTo(faceLabels);
 L.circleMarker(at(OTHER_FACE,.50),{radius:0,opacity:0,fillOpacity:0,interactive:false}).bindTooltip('SW face',{permanent:true,direction:'left',offset:[-7,0],className:'mqt-map-label'}).addTo(faceLabels);
 function syncFaceLabels(){if(lens==='dock'&&map.getZoom()>=14){if(!map.hasLayer(faceLabels))faceLabels.addTo(map);}else if(map.hasLayer(faceLabels))map.removeLayer(faceLabels);}
 map.on('zoomend moveend',syncFaceLabels);syncFaceLabels();
 const park=L.circleMarker(SHORE_VIEW,{interactive:false,radius:7,weight:2,color:'#fff',fillColor:'#146957',fillOpacity:1}).addTo(map);
 park.bindTooltip('Presque Isle shore',{permanent:true,direction:'left',offset:[-9,0],className:'mqt-map-label'});
 map.on('move zoom',()=>{if(ready)onMove();});
 map.on('moveend zoomend',()=>{if(ready)display(true);});
 let resize;
 const ro=new ResizeObserver(()=>{
  clearTimeout(resize);resize=setTimeout(()=>{map.invalidateSize({animate:false,pan:false});display(ready);},120);
 });
 ro.observe(parent);
 return {
  select,
  get active(){return ready;},
  pixel(lat,lon){const p=map.latLngToContainerPoint([lat,lon]);return [p.x,p.y];},
 };
}
