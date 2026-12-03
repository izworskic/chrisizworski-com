// One existing site CARTO configuration lookup per instrument visit. No new API.
import {ORE_FACE,OTHER_FACE,SHORE_VIEW} from './watch-core.mjs';

const bounds = {
 dock:[[46.5755,-87.3918],[46.5840,-87.3778]],
 harbor:[[46.5675,-87.4006],[46.5930,-87.3350]],
};

export async function startCarto(host, display) {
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
 let ready=false, arrivals=0, failed=false, timer, lens='dock', initializing=true;
 const map=L.map(host,{
  zoomControl:false,attributionControl:false,scrollWheelZoom:false,dragging:false,keyboard:false,
  touchZoom:false,doubleClickZoom:false,boxZoom:false,zoomAnimation:false,fadeAnimation:false,
  zoomSnap:0.25,maxZoom:17,minZoom:10,
 });
 function expose(show){
  if(ready===show&&!initializing)return;
  initializing=false;ready=show;
  parent.classList.toggle('carto-active',show);
  display(show);
 }
 function suspend(){
  clearTimeout(timer); arrivals=0; failed=false; expose(false);
  timer=setTimeout(()=>expose(false),4500);
 }
 const tiles=L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key='+encodeURIComponent(conf.key.trim()),{
  maxZoom:17,keepBuffer:0,referrerPolicy:'strict-origin-when-cross-origin',
 });
 tiles.on('loading',suspend);
 tiles.on('tileload',()=>{arrivals++;});
 tiles.on('tileerror',()=>{failed=true;expose(false);});
 tiles.on('load',()=>{
  clearTimeout(timer);
  const images=Array.from(host.querySelectorAll('.leaflet-tile'));
  expose(!failed&&arrivals>0&&images.length>0&&images.every(img=>img.complete&&img.naturalWidth>0));
 });
 function select(next){
  lens=next==='harbor'?'harbor':'dock';
  map.fitBounds(bounds[lens],{animate:false,padding:[8,8]});
 }
 select(lens);tiles.addTo(map);
 const exact=[ORE_FACE.start,ORE_FACE.end,OTHER_FACE.end,OTHER_FACE.start];
 L.polygon(exact,{interactive:false,color:'#294558',weight:2,fillColor:'#294558',fillOpacity:.9}).addTo(map);
 L.polyline([ORE_FACE.start,ORE_FACE.end],{interactive:false,color:'#b45f05',opacity:1,weight:3}).addTo(map);
 L.polyline([OTHER_FACE.start,OTHER_FACE.end],{interactive:false,color:'#71569b',opacity:1,weight:3}).addTo(map);
 const park=L.circleMarker(SHORE_VIEW,{interactive:false,radius:5,weight:2,color:'#fff',fillColor:'#146957',fillOpacity:1}).addTo(map);
 park.bindTooltip('Presque Isle public shore',{permanent:true,direction:'right',offset:[7,0],className:'mqt-map-label'});
 let resize;
 const ro=new ResizeObserver(()=>{
  clearTimeout(resize);resize=setTimeout(()=>{map.invalidateSize({animate:false,pan:false});select(lens);display(ready);},120);
 });
 ro.observe(parent);
 return {
  select,
  get active(){return ready;},
  pixel(lat,lon){const p=map.latLngToContainerPoint([lat,lon]);return [p.x,p.y];},
 };
}
