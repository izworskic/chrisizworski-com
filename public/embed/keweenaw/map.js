// Lightweight club view. No tracking, third-party tiles, location requests or polling.
(async function(){
 'use strict';
 const q=new URLSearchParams(location.search);
 const id=q.get('club');
 const club=/^\d{4}$/.test(id)&&window.KeweenawMap?.clubs[id];
 const west=!club&&q.get('town')==='ontonagon';
 const get=id=>document.getElementById(id);
 if(club){
   document.querySelector('h1').textContent=club[0]+' · regional trail map';
   const link=new URL(get('full').href);
   link.searchParams.set('club',id);
   get('full').href=link.href;
   get('club').href=club[1];
   get('club').textContent=id==='1146'?'Directory':'Club site';
 }else if(west){
   document.querySelector('h1').textContent='Ontonagon snowmobile trails';
   const link=new URL(get('full').href);
   link.searchParams.set('town','ontonagon');
   get('full').href=link.href;
   get('club').href='https://www.ncsc-up.com/';
   get('club').textContent='North Country';
 }
 const stamp=get('stamp'),key=get('key'),canvas=get('map');
 const ctrl=new AbortController();
 const timeout=setTimeout(()=>ctrl.abort(),13000);
 let map;
 function unavailable(){
   map?.remove();map=null;
   canvas.hidden=true;key.hidden=true;
   stamp.textContent='Map update unavailable. Check the full map and local club before riding.';
 }
 const json=async path=>{
   const response=await fetch(path,{credentials:'omit',signal:ctrl.signal});
   if(!response.ok)throw Error('Feed unavailable');
   return response.json();
 };
 try{
   const [packet,outline]=await Promise.all([
     json('/api/snowmobile?region=keweenaw-copper-country&v=20261005-junction-dots-5'),
     json('/assets/michigan-ski-outline.json')
   ]);
   const region=packet.region;
   const current=()=>window.SnowmobileComparison?.bundleFresh(packet)&&region?.key==='keweenaw-copper-country'&&
    region.closures?.verified===true&&region.scoredGeometry?.features?.length>0;
   if(!current()||!window.L)return unavailable();
   map=L.map(canvas,{scrollWheelZoom:false,attributionControl:false,dragging:!matchMedia('(pointer:coarse)').matches,
     minZoom:7,maxZoom:12,zoomSnap:0.25,zoomAnimation:false});
   L.geoJSON({type:'Feature',geometry:outline,properties:{}},{interactive:false,
    style:{fillColor:'#fbf9ed',fillOpacity:1,color:'#759499',weight:1}}).addTo(map);
   const pen=west?[[46.56,-89.83],[47.04,-88.92]]:[[47.04,-88.72],[47.55,-87.78]];
   const lines=region.scoredGeometry;
   let extent=pen;
   if(id&&!club)return unavailable();
   if(club){
    const features=window.KeweenawMap.matches(lines.features,'club-'+id);
    if(!features.length)return unavailable();
    const selected=L.geoJSON({type:'FeatureCollection',features},{interactive:false,style:{color:'#253b76',weight:6,opacity:.65}}).addTo(map);
    extent=selected.getBounds();
    key.textContent='Blue highlights local club segments. Red dashes mark restrictions. Verify access and grooming with the club.';
   }
   const fit=()=>map?.fitBounds(extent,{padding:[12,15],maxZoom:11,animate:false});
   fit();
   L.geoJSON(lines,{interactive:false,style:{weight:2,color:'#275e64'}}).addTo(map);
   L.geoJSON(lines,{filter:f=>f.properties?.band==='CLOSED',interactive:false,
    style:{color:'#a33214',weight:5,dashArray:'6 4'}}).addTo(map);
   const towns=west||id==='1105'?[['Ontonagon',46.8663,-89.3124]]:[
     ['Houghton',47.1118,-88.5672],['Calumet',47.2477,-88.4534],['Copper Harbor',47.4679,-87.8699]];
   for(const [name,lat,lon] of towns){
    const icon=L.divIcon({className:'place',html:name,iconSize:[0,0],iconAnchor:[name==='Copper Harbor'?85:9,17]});
    L.marker([lat,lon],{icon,interactive:false,keyboard:false}).addTo(map);
   }
   window.KeweenawMap.labelTrails(map,lines.features);
   const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
   stamp.textContent='Michigan DNR · checked '+date.format(Date.parse(packet.generatedAt));
   key.hidden=false;
   const expire=()=>{if(map&&!current())unavailable();};
   const resize=new ResizeObserver(()=>{if(map){map.invalidateSize();fit();}});
   resize.observe(canvas);
   document.addEventListener('visibilitychange',expire);
   window.addEventListener('pageshow',expire);
   setTimeout(expire,Math.max(1,Date.parse(packet.generatedAt)+1200001-Date.now()));
 }catch{unavailable();}finally{clearTimeout(timeout);}
})();
