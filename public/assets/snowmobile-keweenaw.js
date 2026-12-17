// Stable sponsor IDs from the Michigan DNR regional response. Names are for
// choosing a map extent, not an assertion that a club endorsed this page.
(function(){
 const clubs={
   1149:['Keweenaw','https://www.keweenawsnowmobileclub.com/trail-conditions/'],
   1105:['North Country','https://www.ncsc-up.com/'],
   1133:['Superior','https://www.superiorsnowmobileclub.org/'],
   1128:['Sno Valley Riders','https://www.snovalleyriders.com/'],
   1179:['Gogebic Area Grooming','https://www.gogebicareagrooming.com/'],
   1208:['Iron Range','https://ironrangetrailclub.com/'],
   1146:['UP Thunder Riders','https://misorva.org/region-1-district-1-sponsors/'],
   1363:['Moose Country','https://moosecountrysc.com/']
 };
 const clubFor=f=>String(f.properties?.groomingSponsor||'').match(/^(\d{4}) Snow /)?.[1];
 const trailFor=f=>String(f.properties?.trailNetwork||'').match(/^UP (\d{1,3}[A-Z]{0,2})$/)?.[1];
 function choice(search){
   const q=new URLSearchParams(search);
   if(q.has('club'))return 'club-'+q.get('club');
   if(q.has('trail'))return 'trail-'+q.get('trail');
   return q.get('town')||'';
 }
 function matches(features,key){
   if(!/^(?:club-\d{4}|trail-\d{1,3}[A-Z]{0,2})$/.test(key))return [];
   return features.filter(f=>key==='club-'+clubFor(f)||key==='trail-'+trailFor(f));
 }
 function populate(select,features){
   const add=(label,kind,entries)=>{
     const group=document.createElement('optgroup');group.label=label;
     for(const [value,name] of entries)group.append(new Option(name,kind+'-'+value));
     if(group.children.length)select.append(group);
   };
   const numbers=[...new Set(features.map(trailFor).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
   const ids=new Set(features.map(clubFor));
   add('DNR trail numbers','trail',numbers.map(id=>[id,'UP '+id]));
   add('Club areas in this region','club',Object.entries(clubs).filter(([id])=>ids.has(id)).map(([id,[name]])=>[id,name]));
 }
 // Anchor shields to actual line vertices, never a town or a route centroid.
 // Keep controls, place names and nearby shields clear on a narrow screen.
 function labelTrails(map,features){
   const layer=L.layerGroup().addTo(map);
   const candidates=features.filter(f=>trailFor(f)&&f.geometry?.type==='LineString')
    .sort((a,b)=>(Number(b.properties.miles)||0)-(Number(a.properties.miles)||0));
   function draw(){
     layer.clearLayers();
     const used=new Set(),size=map.getSize(),host=map.getContainer();
     const bounds=host.getBoundingClientRect();
     const avoid=[...host.querySelectorAll('.sled-place span,.place,.leaflet-control')].map(el=>{
       const r=el.getBoundingClientRect();
       return {x:r.left-bounds.left,y:r.top-bounds.top,w:r.width||el.scrollWidth,h:r.height||el.scrollHeight};
     });
     for(const feature of candidates){
       const number=trailFor(feature);
       if(used.has(number))continue;
       const points=feature.geometry.coordinates;
       for(const fraction of [.5,.25,.75]){
         const point=points[Math.floor(points.length*fraction)];
         if(!point)continue;
         const pos=[point[1],point[0]],{x,y}=map.latLngToContainerPoint(pos);
         if(x<25||y<22||x>size.x-25||y>size.y-25)continue;
         if(avoid.some(r=>x>r.x-24&&x<r.x+r.w+24&&y>r.y-14&&y<r.y+r.h+14))continue;
         const icon=L.divIcon({className:'sled-number',html:number,iconSize:[34,18]});
         L.marker(pos,{icon,interactive:false,keyboard:false,zIndexOffset:-200}).addTo(layer);
         avoid.push({x:x-23,y:y-20,w:46,h:40});used.add(number);
         break;
       }
       if(used.size>=Math.max(4,Math.floor(size.x*size.y/13000)))break;
     }
   }
   draw();map.on('moveend',draw);
   return ()=>{map.off('moveend',draw);map.removeLayer(layer);};
 }
 window.KeweenawMap={clubs,matches,choice,populate,labelTrails};
})();
