// Two local map extents preserve a common east/north metre scale in each view.
// Land/water geometry is a simplified, clipped copy of Census TIGER/Line 2025 AREAWATER.
import {ORE_FACE,OTHER_FACE,SHORE_VIEW} from './watch-core.mjs';
export const W=720,H=410;
const views=Object.freeze({dock:[46.5796,-87.3866,850],harbor:[46.580,-87.3674,6600]});
const el=(id)=>document.getElementById(id);
const ns='http://www.w3.org/2000/svg';
export function node(tag, attrs, label){
 const n=document.createElementNS(ns,tag);
 for(const [key,value] of Object.entries(attrs))n.setAttribute(key,String(value));
 if(label)n.textContent=label;
 return n;
}
export function project(lat,lon,view){
 const [cy,cx,width]=views[view]||views.dock;
 return [W/2+(lon-cx)*111195*Math.cos(cy*Math.PI/180)*W/width,H/2-(lat-cy)*111195*W/width];
}
export function present(lat,lon,view){
 const [x,y]=project(lat,lon,view);
 return x>=0&&x<=W&&y>=0&&y<=H;
}
function p(coords,view) {return project(coords[0],coords[1],view);}
function xy(points,view){
 return points.map(([lon,lat])=>project(lat,lon,view).map(n=>n.toFixed(1)).join(','));
}
function waterPath(data,view){
 const {type,coordinates}=data?.geometry||{};
 const polys=type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[];
 return polys.flatMap(rings=>rings.map(ring=>'M'+xy(ring,view).join('L')+'Z')).join('');
}
export async function fetchShoreline(){
 const response=await fetch(new URL('./shoreline.json',import.meta.url),{signal:AbortSignal.timeout(3500)});
 if(!response.ok)throw Error('Shoreline unavailable');
 const data=await response.json();
 if(data?.version!==1||!['Polygon','MultiPolygon'].includes(data?.geometry?.type))throw Error('Invalid shoreline');
 return data;
}
export function drawMap(data,view){
 const stage=el('dock-plot'), group=el('plot-reference');
 group.replaceChildren();
 stage.classList.toggle('has-shoreline',Boolean(data));
 if(data)group.append(node('path',{d:waterPath(data,view),fill:'#acd0d3',stroke:'#56898c','stroke-width':2,'fill-rule':'evenodd','vector-effect':'non-scaling-stroke'}));
 else group.append(node('rect',{width:W,height:H,fill:'#dbecee'}));
 const outline=[ORE_FACE.start,ORE_FACE.end,OTHER_FACE.end,OTHER_FACE.start].map(coords=>p(coords,view).join(',')).join(' ');
 const [px,py]=p(SHORE_VIEW,view),[dx,dy]=p(ORE_FACE.end,view);
 const face=(key,style)=>node('polyline',{class:style,points:[key.start,key.end].map(coords=>p(coords,view).join(',')).join(' '),fill:'none'});
 group.append(node('polygon',{class:'dock',points:outline}),face(ORE_FACE,'face-northeast'),face(OTHER_FACE,'face-southwest'), node('circle',{class:'park-dot',cx:px,cy:py,r:view==='dock'?10:8}));
 group.append(node('text',{class:'place','text-anchor':'end',x:px-13,y:py-13},view==='dock'?'Presque Isle shore':'Presque Isle Park'));
 group.append(node('text',{class:'place','text-anchor':'end',x:dx-10,y:Math.min(H-44,dy+27)},'Working ore dock'));
 if(data&&view==='harbor'){
  const [lx,ly]=p([46.5873,-87.3560],view);
  group.append(node('text',{class:'lake',x:lx,y:ly},'LAKE SUPERIOR'));
 }
 const metres=view==='dock'?200:1000, wide=metres*W/views[view][2], x=30,y=H-32;
 group.append(node('path',{class:'scale',d:`M${x},${y-7}v7h${wide}v-7`}),node('text',{class:'scale-label',x,y:y-12},metres===200?'200 m':'1 km'),node('text',{class:'scale-label',x:W-60,y:H-24},'N ↑'));
}
