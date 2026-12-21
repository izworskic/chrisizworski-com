import {WATERS} from './waters.mjs';
import {day} from '../assets/winter-trip-core.mjs';

export const provider='https://planetarycomputer.microsoft.com/api';
export const width=720,height=540;
const hour=3600000,dayMs=24*hour;
// Census TIGER/Line 2025 AREAWATER interior points. These locate image
// coverage only. Inland lakes do not inherit a Great Lakes ice sample.
const inland={
  'houghton-lake':{box:[-84.82,44.28,-84.61,44.42],points:[[-84.7284983,44.3429582]]},
  'burt-lake':{box:[-84.75,45.38,-84.60,45.56],points:[[-84.6694824,45.5167735],[-84.6662361,45.4540001]]},
  'mullett-lake':{box:[-84.62,45.42,-84.44,45.60],points:[[-84.5260334,45.5127153]]}
};

export function frameFor(id){
  if(!Object.hasOwn(WATERS,id))return null;
  const w=WATERS[id],local=inland[id];
  if(!local&&!w.sectors)return null;
  const [west,south,east,north]=local?.box||w.bbox;
  const lat=(north+south)/2,lon=(east+west)/2;
  const ratio=Math.cos(lat*Math.PI/180);
  const y=Math.max(north-south,(east-west)*ratio*height/width)/2;
  const x=y*width/height/ratio;
  const box=[lon-x,lat-y,lon+x,lat+y].map(n=>+n.toFixed(5));
  const groups=local?{[w.name]:local.points}:w.sectors;
  const points=Object.entries(groups).flatMap(([name,coords])=>coords.map(([lng,lat])=>({
    name,lng,lat,x:Math.floor(width*(lng-box[0])/(box[2]-box[0])),
    y:Math.floor(height*(box[3]-lat)/(box[3]-box[1]))
  })));
  return {box,points};
}

const sceneId=/^S1[ABCD]_IW_GRDH_1SDV_(\d{8}T\d{6})_(\d{8}T\d{6})_\d{6}_[0-9A-F]{6}_rtc$/;
const compact=t=>new Date(t).toISOString().slice(0,19).replace(/[-:]/g,'');
export function validScene(r,now){
  const match=typeof r?.id==='string'&&sceneId.exec(r.id);
  return !!match&&Number.isSafeInteger(r.start)&&Number.isSafeInteger(r.end)&&
    r.start>now-28*dayMs&&r.end<=now&&r.end>r.start&&r.end-r.start<=60000&&
    compact(r.start)===match[1]&&compact(r.end)===match[2]&&
    Number.isInteger(r.track)&&r.track>0&&r.track<=175&&['ascending','descending'].includes(r.direction)&&
    Array.isArray(r.ring)&&r.ring.length>=4&&r.ring.length<=128&&r.ring.every(p=>Array.isArray(p)&&
      p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=-95&&p[0]<=-75&&p[1]>=36&&p[1]<=52)&&
    r.ring[0].every((n,i)=>n===r.ring.at(-1)[i]);
}

// The scene's rectangular bounding box also contains blank corners.
export function inside({lng,lat},ring){
  let hit=false;
  for(let i=1;i<ring.length;i++){
    const [x,y]=ring[i-1],[a,b]=ring[i];
    if((y>lat)!==(b>lat)&&lng<x+(lat-y)*(a-x)/(b-y))hit=!hit;
  }
  return hit;
}
export function passesFor(id,packet,now=Date.now()){
  const frame=frameFor(id);
  if(!frame||!Number.isSafeInteger(packet?.checked)||packet.checked>now+60000||
    now-packet.checked>=2*hour||!Array.isArray(packet.scenes)||packet.scenes.length>100)return [];
  const rows=packet.scenes.filter(r=>validScene(r,Math.min(now,packet.checked))).map(r=>{
    const mask=frame.points.map(p=>inside(p,r.ring));
    return {...r,mask,count:mask.filter(Boolean).length};
  }).filter(r=>r.count).sort((a,b)=>b.start-a.start);
  const latest=rows[0];
  if(!latest||now-latest.start>=14*dayMs)return [];
  const earlier=rows.filter(r=>latest.start-r.end>dayMs);
  const wider=earlier.find(r=>r.count>latest.count&&latest.mask.every((v,i)=>!v||r.mask[i]));
  const prior=earlier.find(r=>r.track===latest.track&&r.direction===latest.direction&&
    r.mask.every((v,i)=>v===latest.mask[i]));
  return [latest,wider,prior].filter(Boolean);
}

export function radarUrl(frame,scene){
  if(!sceneId.test(scene.id))throw Error('Invalid radar scene');
  return provider+'/data/v1/item/bbox/'+frame.box.join(',')+'/'+width+'x'+height+
    '.png?collection=sentinel-1-rtc&item='+scene.id+'&assets=vv&rescale=0,0.2&color_formula=Gamma%20R%201.65';
}

// Intersect the footprint with the actual no-data mask of the rendered
// crop. Grayscale intensity is never used to classify a sample.
export function imageMask(frame,scene,rgba){
  if(rgba?.length!==width*height*4)return [];
  return frame.points.map(({x,y},i)=>scene.mask[i]&&x>=0&&x<width&&y>=0&&y<height&&
    rgba[4*(y*width+x)+3]===255);
}

export function radarTiming(scene,date,report){
  if(!scene||!date||report?.error)return '';
  const after=report?scene.start>=report.at+60000:day(scene.start)>date;
  const before=report?scene.end<report.at:day(scene.end)<date;
  if(after)return 'A radar pass covered part of this water after your report.';
  if(before)return 'The latest listed radar pass predates your report.';
  return report?'The pass overlaps your report minute.':'The radar pass was on the same date. Add a time to compare.';
}

// One statewide query. Use the same checks for the server and a reader
// explicitly opening radar during a catalog outage.
const search=provider+'/stac/v1/search?collections=sentinel-1-rtc&bbox=-87.2,42.28,-82.4,46.0&limit=100';

export function catalog(features,now){
  const scenes=new Map();
  for(const f of features){
    const p=f?.properties;
    if(f?.type!=='Feature'||f.collection!=='sentinel-1-rtc'||f.geometry?.type!=='Polygon'||
      f.geometry.coordinates?.length!==1||!f.assets?.vv||p?.['sar:instrument_mode']!=='IW'||
      !Array.isArray(p['sar:polarizations'])||!p['sar:polarizations'].includes('VV'))continue;
    const start=p.start_datetime,end=p.end_datetime;
    if(typeof start!=='string'||typeof end!=='string'||!start.endsWith('Z')||!end.endsWith('Z'))continue;
    const row={id:f.id,start:Date.parse(start),end:Date.parse(end),
      track:p['sat:relative_orbit'],direction:p['sat:orbit_state'],ring:f.geometry.coordinates[0]};
    if(validScene(row,now)&&p.platform==='sentinel-1'+row.id[2].toLowerCase())scenes.set(f.id,row);
  }
  return {checked:now,scenes:[...scenes.values()]};
}

export async function searchRadar(now=Date.now()){
  const res=await fetch(search,{
    signal:AbortSignal.timeout(8000),redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
    headers:{Accept:'application/geo+json, application/json'}
  });
  if(!res.ok)throw Error('STAC status '+res.status);
  if(Number(res.headers.get('content-length'))>1500000)throw Error('Unexpected catalog size');
  const body=await res.text();
  if(body.length>1500000)throw Error('Unexpected catalog size');
  const data=JSON.parse(body);
  if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length>100)
    throw Error('Unexpected catalog');
  return catalog(data.features,now);
}
