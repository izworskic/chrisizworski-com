// NOAA GOES-East ABI L2+ Ice Concentration and Extent, full disk.
// The NetCDF reader and entire scenes stay on the server. Take the nearest
// fixed-grid sample only, including when that sample is unusable.
import {File,ready} from 'h5wasm';
import {WATERS} from '../../public/michigan-ice/waters.mjs';
import {michiganIceClock} from './season.mjs';

const hour=3600000, step=3*hour;
const origin='https://noaa-goes19.s3.amazonaws.com/';
const product=/^ABI-L2-AICEF\/(\d{4})\/(\d{3})\/(\d{2})\/OR_ABI-L2-AICEF-M6_G19_s(\d{14})_e(\d{14})_c(\d{14})\.nc$/;
const mapped=Object.entries(WATERS).filter(([,w])=>w.lake&&w.sectors);
const attr=(v,k)=>v.attrs[k]?.value;
const number=(v,k)=>Number(attr(v,k));
function check(ok){if(!ok)throw new Error('Unexpected GOES-East ice data')}

function fileDate(digits){
  const d=Date.UTC(+digits.slice(0,4),0,+digits.slice(4,7),+digits.slice(7,9),
    +digits.slice(9,11),+digits.slice(11,13),100*digits[13]);
  return d;
}
function prefix(ms){
  const d=new Date(ms),y=d.getUTCFullYear();
  const doy=Math.floor((ms-Date.UTC(y,0,1))/(24*hour))+1;
  return 'ABI-L2-AICEF/'+y+'/'+String(doy).padStart(3,'0')+'/';
}
export function fileInfo(key,now){
  const m=product.exec(key);
  if(!m)return null;
  const [start,end,created]=m.slice(4).map(fileDate);
  const slot=Math.floor(start/step)*step;
  if(!key.startsWith(prefix(slot)+new Date(slot).toISOString().slice(11,13)+'/')||
     start-slot>60000||end-start<8*60000||end-start>12*60000||created<end||created>now)return null;
  return {slot,start,end,created,key};
}

// Inverse of the GOES-R fixed-grid navigation equations (sweep axis x).
// Use the projection origin in the file, not the nominal orbit longitude.
export function fixedCell(lon,lat){
  const rad=Math.PI/180,a=6378137,b=6356752.31414;
  const phi=lat*rad,lambda=(lon+75)*rad;
  const n=a/Math.sqrt(1-(1-b*b/(a*a))*Math.sin(phi)**2);
  const r=n*Math.cos(phi);
  const x=a+35786023-r*Math.cos(lambda),y=r*Math.sin(lambda),z=n*(b*b/(a*a))*Math.sin(phi);
  const col=Math.round((Math.asin(y/Math.hypot(x,y,z))+.151844)/.000056);
  const row=Math.round((.151844-Math.atan2(z,x))/.000056);
  check(row>=0&&row<5424&&col>=0&&col<5424);
  return [row,col];
}

export function classify(mask,quality,flags,raw,scale){
  if(mask===-1)return 'land';
  if(mask===0)return 'cloud';
  // A water classification with no concentration is not a measured 0%.
  if((mask!==1&&mask!==2)||quality!==0||(flags&15)!==0||raw===65535)return null;
  const percent=raw*scale;
  if(!Number.isFinite(percent)||percent<=0||percent>100.01)return null;
  return {pct:Math.round(percent*10)/10,mode:mask===1?'day':'night'};
}

function readScene(f,info){
  const {key,start,end,created}=info;
  check(attr(f,'platform_ID')==='G19'&&attr(f,'dataset_name')===key.split('/').at(-1)&&
    Date.parse(attr(f,'time_coverage_start'))===start&&Date.parse(attr(f,'time_coverage_end'))===end&&
    Date.parse(attr(f,'date_created'))===created);
  const p=f.get('goes_imager_projection');
  check(attr(p,'sweep_angle_axis')==='x'&&number(p,'longitude_of_projection_origin')===-75&&
    number(p,'perspective_point_height')===35786023&&number(p,'semi_major_axis')===6378137&&
    Math.abs(number(p,'semi_minor_axis')-6356752.31414)<.01);
  for(const [axis,sign] of [['x',1],['y',-1]]){
    const v=f.get(axis);
    check(v.shape[0]===5424&&Math.abs(number(v,'scale_factor')-sign*.000056)<1e-11&&
      Math.abs(number(v,'add_offset')+sign*.151844)<1e-8&&v.value[0]===0&&v.value[5423]===5423);
  }
  const layers=['Mask','DQF','PQI','IceConc'].map(k=>f.get(k));
  const [mask,dqf,pqi,conc]=layers,scale=number(conc,'scale_factor');
  check(layers.every(v=>v.shape.join(',')==='5424,5424')&&
    attr(mask,'flag_meanings')==='non_retrieval water land cloud day_ice night_ice'&&
    attr(dqf,'flag_meanings')==='normal nonretrievable uncertain bad_data'&&
    attr(pqi,'flag_meanings')?.startsWith('normal nonretrievable uncertain bad_data cloud_mask_clear ' )&&
    number(conc,'_FillValue')===65535&&number(conc,'add_offset')===0&&Math.abs(scale-.00152602)<1e-8);
  const waters={};
  for(const [id,w] of mapped){
    const seen=new Set();
    const cells=Object.values(w.sectors).flat().map(([lon,lat])=>{
      const [y,x]=fixedCell(lon,lat),index=y*5424+x;
      if(seen.has(index))return null;
      seen.add(index);
      const values=layers.map(v=>v.slice([[y,y+1],[x,x+1]])[0]);
      return classify(...values,scale);
    });
    waters[id]={sampleSet:w.sampleSet,cells};
  }
  return {start,end,waters};
}

export async function decode(bytes,info){
  const {FS}=await ready;
  // Emscripten MEMFS. Keep this section synchronous so requests cannot
  // interleave reads. Never put a path from a listing on the filesystem.
  const path='/ice.nc';
  let f;
  FS.writeFile(path,bytes);
  try{
    f=new File(path,'r');
    return readScene(f,info);
  }finally{
    try{f?.close()}finally{FS.unlink(path)}
  }
}

async function download(path,limit,signal,request){
  const res=await request(origin+path,{signal,redirect:'error'});
  check(res.ok&&Number(res.headers.get('content-length'))<=limit);
  const chunks=[];
  let size=0;
  for await(const c of res.body){
    size+=c.length;
    check(size<=limit);
    chunks.push(c);
  }
  return Buffer.concat(chunks,size);
}

export async function collect(now=Date.now(),request=fetch){
  const season=michiganIceClock(new Date(now));
  const empty={scans:[]};
  if(!season.active)return empty;
  const signal=AbortSignal.timeout(14500);
  const slot=Math.floor(now/step)*step;
  const oldest=slot-17*step;
  const days=new Set([slot,slot-24*hour,slot-48*hour,oldest].map(prefix));
  const available=new Map();
  await Promise.allSettled([...days].map(async date=>{
    const listing=await download('?list-type=2&prefix='+date,128*1024,signal,request);
    for(const [,key] of listing.toString().matchAll(/<Key>([^<]+)<\/Key>/g)){
      const info=fileInfo(key,now);
      if(!info||info.slot<oldest||info.slot>slot||!key.startsWith(date)||
          info.start<Date.parse(season.seasonStart+'T04:00:00Z'))continue;
      if((available.get(info.slot)?.created??0)<info.created)available.set(info.slot,info);
    }
  }));
  const recent=[slot,slot-step].find(t=>available.has(t));
  if(recent===undefined)return empty;
  const requests=[0,3,24,48].map(h=>available.get(recent-h*hour)).filter(Boolean);
  const results=await Promise.allSettled(requests.map(async info=>{
    const buf=await download(info.key,14*1024*1024,signal,request);
    check(buf.subarray(0,8).equals(Buffer.from([137,72,68,70,13,10,26,10])));
    return decode(buf,info);
  }));
  const scans=results.filter(r=>r.status==='fulfilled').map(r=>r.value);
  if(!scans.length||now-scans[0].start>=6*hour)return empty;
  // A failed newest file can leave a recent predecessor. The archived
  // 24h/48h files would then be 21h/45h away from it, so omit them.
  if(scans[0].start-recent<0)return {scans:[scans[0]]};
  return {scans};
}
