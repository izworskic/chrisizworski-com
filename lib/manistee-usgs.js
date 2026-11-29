// Modern USGS observation and approved daily-mean normals APIs.
const IV = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items';
const NORMALS = 'https://api.waterdata.usgs.gov/statistics/v0/observationNormals';
const PARAMS = {
  '00060':['flow','ft^3/s'], '00010':['temp_c','degC'], '00065':['gage','ft'],
  '63680':['turbidity_fnu','FNU'], '00300':['do_mgl','mg/l'],
};
const MAX_AGE_MS=3*60*60*1000;
const validNumber=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v));
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
// USGS v1 documents qualifier as a string; accept legacy arrays as well.
const normalizeQualifiers=v=>(Array.isArray(v)?v:typeof v==='string'?[v]:[]).flatMap(s=>s.split(/[,;\s]+/)).map(s=>s.trim().toUpperCase()).filter(Boolean);
const emptyStats=gaugeId=>({gaugeId,p10:null,p25:null,p50:null,p75:null,p90:null});
const localMonthDay=now=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'2-digit',day:'2-digit'}).format(now).replace('/','-');

function parseLiveObservations(payload,gaugeIds,now=Date.now()){
 const ids=new Set(gaugeIds);
 if(payload?.type!=='FeatureCollection'||!Array.isArray(payload.features)||payload.numberReturned!==payload.features.length||!Array.isArray(payload.links)||payload.links.some(x=>x?.rel==='next'))throw Error('Incomplete USGS observation collection');
 const groups=new Map(),readings={};
 for(const f of payload.features){
  const p=f?.properties, id=p?.monitoring_location_id?.replace(/^USGS-/,'');
  if(f?.type!=='Feature'||!record(p)||!ids.has(id)||p.monitoring_location_id!=='USGS-'+id||!Object.hasOwn(PARAMS,p.parameter_code)||typeof p.time!=='string'||typeof p.unit_of_measure!=='string'||!(p.qualifier==null||typeof p.qualifier==='string'||Array.isArray(p.qualifier)&&p.qualifier.every(x=>typeof x==='string')))throw Error('Invalid USGS observation identity');
  const key=id+':'+p.parameter_code;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(p);
 }
 for(const [key,values] of groups){
  const [id,param]=key.split(':'),[field,unit]=PARAMS[param];
  const reading=readings[id]??={siteId:id,siteName:null,flow:null,temp_c:null,gage:null,turbidity_fnu:null,do_mgl:null,timestamp:null,observationTimes:{},observationStates:{},observationQualifiers:{}};
  const parsed=values.map(p=>({...p,at:Date.parse(p.time)})).filter(p=>Number.isFinite(p.at)&&p.at<=now).sort((a,b)=>b.at-a.at);
  if(!parsed.length){reading.observationStates[field]='invalid-time';continue;}
  const last=parsed[0], same=parsed.filter(p=>p.at===last.at);
  const qualifiers=[...new Set(same.flatMap(p=>normalizeQualifiers(p.qualifier)))];
  const observedAt=new Date(last.at).toISOString();
  const status=qualifiers.includes('SEASONAL')?'seasonal':qualifiers.includes('DISCONTINUED')?'discontinued':now-last.at>MAX_AGE_MS?'stale':same.some(p=>p.unit_of_measure.toLowerCase()!==unit.toLowerCase())?'invalid-unit':same.some(p=>!validNumber(p.value)||Number(p.value)<=-9999||field!=='temp_c'&&field!=='gage'&&Number(p.value)<0)?'no-reading':new Set(same.map(p=>Number(p.value))).size!==1?'ambiguous':'fresh';
  reading.observationStates[field]=status;
  reading.observationQualifiers[field]=qualifiers;
  reading.observationTimes[field]=observedAt;
  if(status==='fresh'){
   reading[field]=Number(last.value);
   if(field==='flow')reading.timestamp=observedAt;
  }
 }
 return readings;
}

function parseSeasonalNormals(payload,gaugeIds,monthDay){
 if(payload?.type!=='FeatureCollection'||!Array.isArray(payload.features)||payload.next!==null)throw Error('Incomplete USGS normals collection');
 const ids=new Set(gaugeIds),result=Object.fromEntries(gaugeIds.map(id=>[id,emptyStats(id)])),candidates=new Map();
 for(const f of payload.features){
  const p=f?.properties,id=p?.monitoring_location_id?.replace(/^USGS-/,'');
  if(f?.type!=='Feature'||!record(p)||!ids.has(id)||p.monitoring_location_id!=='USGS-'+id||!Array.isArray(p.data))throw Error('Invalid USGS normals identity');
  for(const series of p.data){
   // Only approved historical daily MEAN discharge, never stage or instantaneous statistics.
   if(series?.parameter_code!=='00060'||series.unit_of_measure!=='ft^3/s'||series.parent_statistic_id!=='00003'||!Array.isArray(series.values))continue;
   for(const row of series.values){
    if(row?.time_of_year!==monthDay||row.time_of_year_type!=='day_of_year'||row.approval_status!=='approved'||!Number.isInteger(row.sample_count)||row.sample_count<1||row.computation!=='percentile'||!Array.isArray(row.percentiles)||!Array.isArray(row.values)||row.percentiles.length!==row.values.length)continue;
    const stats=emptyStats(id);
    for(const n of [10,25,50,75,90]){
     const index=row.percentiles.findIndex(x=>String(x)===String(n));
     const val=row.values[index];
     if(validNumber(val)&&Number(val)>=0)stats['p'+n]=Number(val);
    }
    const vals=[stats.p10,stats.p25,stats.p50,stats.p75,stats.p90];
    if(vals.some(x=>x===null)||vals.some((x,i)=>i>0&&x<vals[i-1]))continue;
    if(!candidates.has(id))candidates.set(id,[]);
    candidates.get(id).push(stats);
   }
  }
 }
 // Multiple incompatible historical series cannot silently select a different baseline.
 for(const [id,values] of candidates)if(new Set(values.map(x=>JSON.stringify(x))).size===1)result[id]=values[0];
 return result;
}

// Same source contract as the Trout Report, with Manistee's three-hour limit.
// Distinguish transport unavailability (bounded legacy fallback permitted)
// from malformed or incomplete evidence (never bypass the modern validator).
async function read(url,fetchImpl=fetch,timeoutMs=5000){
 const response=await fetchImpl(url,{signal:AbortSignal.timeout(timeoutMs),headers:{Accept:'application/json','User-Agent':'ChrisIzworskiManisteeFieldMap/3.0 (https://chrisizworski.com/manistee-river-map/)'}});
 if(!response.ok)throw Error('USGS HTTP '+response.status);
 return response;
}
function latestUrl(ids){
 const url=new URL(IV);url.searchParams.set('f','json');url.searchParams.set('monitoring_location_id',ids.map(id=>'USGS-'+id).join(','));url.searchParams.set('parameter_code',Object.keys(PARAMS).join(','));url.searchParams.set('limit','1000');return url;
}
function normalsUrl(ids,now){
 const day=localMonthDay(now),url=new URL(NORMALS);
 for(const id of ids)url.searchParams.append('monitoring_location_id','USGS-'+id);
 for(const [k,v] of Object.entries({parameter_code:'00060',normal_type:'DOY',start_date:day,end_date:day,computation_type:'percentile',page_size:'1000'}))url.searchParams.set(k,v);
 return url;
}
module.exports={parseLiveObservations,parseSeasonalNormals,localMonthDay,latestUrl,normalsUrl,read,MAX_AGE_MS,IV,NORMALS};
