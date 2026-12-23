// Read the two dated USNIC Great Lakes analyses at the same fixed positions.
// No station interpolation, backfill from an earlier day or visitor coordinates.
import {crc32,inflateRawSync} from 'node:zlib';
import {WATERS} from '../../public/michigan-ice/waters.mjs';
import {concentration} from '../../public/michigan-ice/concentration.mjs';
import {michiganIceClock} from './season.mjs';

const base='https://usicecenter.gov/File/';
const maxZip=4*1024*1024,maxXml=12*1024*1024;
const dayMs=86400000;
function check(ok){
  if(!ok)throw Error('Unverified USNIC chart');
}

// The KMZ contains doc.kml and an unrelated stylesheet. Read only the one
// named entry in memory. Sizes and CRC are in the central directory even
// on days when the producer streams a ZIP with data descriptors.
export function readDoc(buf){
  const end=buf.length-22;
  check(end>0&&buf.length<=maxZip&&buf.readUInt32LE(end)===0x06054b50);
  const entries=buf.readUInt16LE(end+10),start=buf.readUInt32LE(end+16);
  check(entries>0&&entries<=10&&start+buf.readUInt32LE(end+12)===end);
  let pos=start,xml;
  for(let i=0;i<entries;i++){
    check(pos+46<=end&&buf.readUInt32LE(pos)===0x02014b50);
    const n=buf.readUInt16LE(pos+28),name=buf.toString('utf8',pos+46,pos+46+n);
    if(name==='doc.kml'){
      const offset=buf.readUInt32LE(pos+42),size=buf.readUInt32LE(pos+20),raw=buf.readUInt32LE(pos+24);
      check(!xml&&size>0&&raw>0&&raw<=maxXml&&buf.readUInt16LE(pos+10)===8);
      check(offset+30<=start&&buf.readUInt32LE(offset)===0x04034b50&&buf.readUInt16LE(offset+8)===8);
      const from=offset+30+n+buf.readUInt16LE(offset+28);
      check(from+size<=start&&buf.readUInt16LE(offset+26)===n&&buf.toString('utf8',offset+30,offset+30+n)===name);
      const data=inflateRawSync(buf.subarray(from,from+size),{maxOutputLength:raw});
      check(data.length===raw&&crc32(data)===buf.readUInt32LE(pos+16));
      xml=data.toString('utf8');
    }
    pos+=46+n+buf.readUInt16LE(pos+30)+buf.readUInt16LE(pos+32);
  }
  check(xml&&pos===end);
  return xml;
}

function ring(text){
  const points=text.trim().split(/\s+/).map(token=>{
    const nums=token.split(',');
    check(nums.length>=2&&nums[0]&&nums[1]);
    const x=Number(nums[0]),y=Number(nums[1]);
    check(x>=-96&&x<=-72&&y>=39&&y<=51);
    return [x,y];
  });
  check(points.length>=4&&points[0][0]===points.at(-1)[0]&&points[0][1]===points.at(-1)[1]);
  return points;
}
// Return null for boundary points. A gap or overlapping polygon cannot vote.
function contains([x,y],rings){
  let inside=false;
  for(const line of rings){
    for(let i=1;i<line.length;i++){
      const [a,b]=line[i-1],[c,d]=line[i];
      if(y<Math.min(b,d)||y>Math.max(b,d))continue;
      if(x>=Math.min(a,c)&&x<=Math.max(a,c)&&Math.abs((x-a)*(d-b)-(y-b)*(c-a))<1e-13)return null;
      if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))inside=!inside;
    }
  }
  return inside;
}

export function readChart(xml){
  // Consume the provider's restricted schema as data. Never evaluate XML,
  // load styles or links, or send chart markup to a client.
  const id=xml.match(/<Document id="GL(\d{6})">/)?.[1];
  check(id&&xml.trimEnd().endsWith('</kml>')&&!xml.includes('<!DOCTYPE'));
  const date='20'+id.slice(0,2)+'-'+id.slice(2,4)+'-'+id.slice(4);
  check(new Date(date+'T18:00:00Z').toISOString().startsWith(date));
  const polygons=[];
  const parts=xml.split('<Placemark ');
  check(parts.length>1&&parts.length<=2501);
  for(const part of parts.slice(1)){
    const ct=part.match(/<td>CT<\/td>\s*<td>(\d\d)<\/td>/)?.[1];
    const type=part.match(/<td>POLY_TYPE<\/td>\s*<td>([A-Z])<\/td>/)?.[1];
    const ice=part.match(/<td>ICECODE<\/td>\s*<td>CT(\d\d)/)?.[1];
    const valid=ct&&ice===ct&&concentration(ct).rank!==null&&
      (type==='W'?['00','98','01'].includes(ct):type==='I'&&!['00','98'].includes(ct));
    const shapes=part.split('<Polygon>');
    check(shapes.length>1&&part.includes('</Placemark>'));
    for(const shape of shapes.slice(1)){
      const end=shape.indexOf('</Polygon>');
      check(end>0);
      const body=shape.slice(0,end);
      const rings=Array.from(body.matchAll(/<coordinates>([^<]+)<\/coordinates>/g),m=>ring(m[1]));
      check(rings.length&&body.includes('<outerBoundaryIs>')&&rings.length===body.split('<LinearRing>').length-1);
      polygons.push({rings,code:valid?ct:null});
    }
  }
  function sample(point){
    let hit=false,result=null;
    for(const {rings,code} of polygons){
      const inside=contains(point,rings);
      if(inside===null||inside&&hit)return null;
      if(inside){hit=true;result=code}
    }
    return result;
  }
  const waters={};
  for(const [id,w] of Object.entries(WATERS)){
    if(w.sectors)waters[id]={sampleSet:w.sampleSet,codes:Object.values(w.sectors).flat().map(sample)};
  }
  return {date,waters};
}

async function download(path,signal,request){
  const res=await request(base+path,{signal,redirect:'error'});
  check(res.ok&&Number(res.headers.get('content-length'))<=maxZip);
  const chunks=[];
  let size=0;
  for await(const c of res.body){
    size+=c.length;
    check(size<=maxZip);
    chunks.push(c);
  }
  return readChart(readDoc(Buffer.concat(chunks,size)));
}

export async function collect(now=Date.now(),request=fetch){
  const season=michiganIceClock(new Date(now));
  if(!season.active)return null;
  // The previous request depends on the first file's embedded date. Allow
  // both downloads within one deadline, below the client and function limits.
  const signal=AbortSignal.timeout(14500);
  const latest=await download('DownloadCurrent?pId=45',signal,request);
  const at=Date.parse(latest.date+'T18:00:00Z');
  const previous=new Date(at-dayMs).toISOString().slice(0,10);
  check(previous>=season.seasonStart&&at<=now&&now-at<2*dayMs);
  const [year,month,day]=previous.split('-');
  const before=await download('DownloadArchive?prd=45'+month+day+year,signal,request);
  check(before.date===previous);
  return {checked:now,before,latest};
}
