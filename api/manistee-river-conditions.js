const modern=require('../lib/manistee-usgs.js');
const field=require('../public/assets/manistee-river-data.js');
const SITES=['04123500','04124000','04124200','04125550','04125460'];
const USGS_IV='https://waterservices.usgs.gov/nwis/iv/';
const USGS_STAT='https://waterservices.usgs.gov/nwis/stat/';

function finite(value){
  if(value===null||value===undefined||typeof value==="boolean"||String(value).trim()==="")return null;
  const n=Number(value);
  return Number.isFinite(n)?n:null;
}
function cToF(c){return c===null?null:Math.round((c*9/5+32)*10)/10;}
function parameterCode(series={}){
  return series.variable?.variableCode?.[0]?.value||null;
}
function siteCode(series={}){
  return series.sourceInfo?.siteCode?.[0]?.value||null;
}
function latest(series={},now=Date.now()){
  const values=series.values?.[0]?.value||[];
  let best=null;
  for(let i=values.length-1;i>=0;i--){
    const point=values[i];
    const value=finite(point?.value);
    const t=Date.parse(point?.dateTime||"");
    if(value!==null&&value!==-999999&&Number.isFinite(t)&&t<=now&&now-t<=180*60000&&(!best||t>Date.parse(best.dateTime)))best={value,dateTime:point.dateTime,qualifiers:point.qualifiers||[]};
  }
  return best;
}
function emptyGauge(id){
  return {id,name:id,latitude:null,longitude:null,measured_at:null,observation_times:{},discharge_cfs:null,water_temp_c:null,water_temp_f:null,gage_height_ft:null,turbidity_fnu:null,dissolved_oxygen_mgl:null};
}
function normalize(payload,now=Date.now()){
  const bySite={};
  for(const series of payload?.value?.timeSeries||[]){
    const id=siteCode(series),code=parameterCode(series);
    if(!id||!code)continue;
    if(!bySite[id]){
      const geo=series.sourceInfo?.geoLocation?.geogLocation||{};
      bySite[id]={...emptyGauge(id),name:series.sourceInfo?.siteName||id,latitude:finite(geo.latitude),longitude:finite(geo.longitude)};
    }
    const point=latest(series,now);
    if(!point||point.value===null)continue;
    if(!bySite[id].measured_at||Date.parse(point.dateTime)<Date.parse(bySite[id].measured_at))bySite[id].measured_at=point.dateTime;
    const field={'00060':'discharge_cfs','00010':'water_temp_f','00065':'gage_height_ft','63680':'turbidity_fnu','00300':'dissolved_oxygen_mgl'}[code];
    if(field)bySite[id].observation_times[field]=point.dateTime;
    if(code==='00060')bySite[id].discharge_cfs=point.value;
    if(code==='00010'){
      bySite[id].water_temp_c=point.value;
      bySite[id].water_temp_f=cToF(point.value);
    }
    if(code==='00065')bySite[id].gage_height_ft=point.value;
    if(code==='63680')bySite[id].turbidity_fnu=point.value;
    if(code==='00300')bySite[id].dissolved_oxygen_mgl=point.value;
  }
  return SITES.map(id=>bySite[id]||emptyGauge(id));
}
function tempContext(f){
  if(f===null)return {key:'unknown',label:'Temperature not reported'};
  if(f>=68)return {key:'thermal-stress',label:'68°F+ — trout thermal-stress context'};
  if(f>=65)return {key:'warm',label:'65–67.9°F — use extra trout-care judgment'};
  return {key:'cool',label:'Below 65°F'};
}
function flowContext(flow,stats={}){
  const median=finite(stats.p50);
  if(flow===null||median===null||median<=0)return {key:'unknown',label:'Seasonal flow comparison unavailable',percent_of_median:null};
  const pct=Math.round((flow/median)*100);
  let key='near-median',label='Near the seasonal median';
  if(pct<70){key='well-below-median';label='Well below the seasonal median';}
  else if(pct<90){key='below-median';label='Below the seasonal median';}
  else if(pct<=110){key='near-median';label='Near the seasonal median';}
  else if(pct<=140){key='above-median';label='Above the seasonal median';}
  else {key='well-above-median';label='Well above the seasonal median';}
  return {key,label,percent_of_median:pct};
}
function parseStatsRdb(text,siteId,date=new Date()){
  const lines=String(text||'').split(/\r?\n/).filter(Boolean);
  const headerIndex=lines.findIndex(line=>!line.startsWith('#')&&line.split('\t').includes('month_nu'));
  if(headerIndex<0)return {gaugeId:siteId,p10:null,p25:null,p50:null,p75:null,p90:null};
  const header=lines[headerIndex].split('\t');
  const month=String(date.getMonth()+1),day=String(date.getDate());
  const monthI=header.indexOf('month_nu'),dayI=header.indexOf('day_nu');
  const get=(parts,name)=>{
    const i=header.indexOf(name);
    return i>=0?finite(parts[i]):null;
  };
  for(const line of lines.slice(headerIndex+2)){
    if(line.startsWith('#'))continue;
    const parts=line.split('\t');
    if(parts[monthI]===month&&parts[dayI]===day){
      return {gaugeId:siteId,p10:get(parts,'p10_va'),p25:get(parts,'p25_va'),p50:get(parts,'p50_va'),p75:get(parts,'p75_va'),p90:get(parts,'p90_va')};
    }
  }
  return {gaugeId:siteId,p10:null,p25:null,p50:null,p75:null,p90:null};
}

// Canonical station metadata stays source-owned; latest-continuous features
// describe measurements and need not carry a station name or geometry.
function modernGauges(readings){
 return SITES.map(id=>{
  const g=readings[id]||{},meta=field.gauges.find(x=>x.id===id),times={};
  for(const [key,value] of Object.entries({flow:'discharge_cfs',temp_c:'water_temp_f',gage:'gage_height_ft',turbidity_fnu:'turbidity_fnu',do_mgl:'dissolved_oxygen_mgl'})){
   if(g.observationStates?.[key]==='fresh')times[value]=g.observationTimes[key];
  }
  return {...emptyGauge(id),name:meta?.name||id,latitude:meta?.lat??null,longitude:meta?.lon??null,
   discharge_cfs:g.flow??null,water_temp_c:g.temp_c??null,water_temp_f:cToF(g.temp_c??null),gage_height_ft:g.gage??null,
   turbidity_fnu:g.turbidity_fnu??null,dissolved_oxygen_mgl:g.do_mgl??null,
   observation_times:times,observation_states:g.observationStates||{},
   measured_at:Object.values(times).sort((a,b)=>Date.parse(a)-Date.parse(b))[0]||null};
 });
}
// Legacy fallback is transitional, only for transport failure, never for
// an empty, stale, seasonal, ambiguous, or malformed modern response.
// Reuse the strict latest-observation validator including units/qualifiers.
function legacyFeatures(payload){
 if(!Array.isArray(payload?.value?.timeSeries))throw Error('Invalid legacy USGS collection');
 const units={'00060':{'ft3/s':'ft^3/s','ft^3/s':'ft^3/s'},'00010':{'deg C':'degC','degC':'degC'},'00065':{ft:'ft'},'63680':{FNU:'FNU'},'00300':{'mg/L':'mg/l','mg/l':'mg/l'}};
 const features=[];
 for(const s of payload.value.timeSeries){
  const id=siteCode(s),code=parameterCode(s);
  if(!SITES.includes(id)||!Object.hasOwn(units,code))continue;
  const rawUnit=s.variable?.unit?.unitCode;
  const unit=units[code][rawUnit]||'unverified';
  for(const block of s.values||[])for(const point of block.value||[]){
   features.push({type:'Feature',properties:{monitoring_location_id:'USGS-'+id,parameter_code:code,time:point.dateTime,unit_of_measure:unit,qualifier:point.qualifiers||[],value:point.value}});
  }
 }
 return {type:'FeatureCollection',features,numberReturned:features.length,links:[]};
}
async function loadObservations(fetchImpl=fetch,now=()=>Date.now()){
 let response,source='modern-latest-continuous',fallbackReason=null;
 try{response=await modern.read(modern.latestUrl(SITES),fetchImpl,5000);}
 catch(error){
  // Only a bounded transient transport failure permits the old API.
  // A 4xx other than rate-limit, schema error, or empty valid response
  // does not justify replacing the current evidence with another feed.
  if(/USGS HTTP 4\d\d/.test(String(error.message))&&!/HTTP 429/.test(String(error.message)))throw error;
  fallbackReason=String(error.message||error).slice(0,140);
  const url=new URL(USGS_IV);
  url.searchParams.set('format','json');url.searchParams.set('sites',SITES.join(','));
  url.searchParams.set('parameterCd','00010,00060,00065,63680,00300');url.searchParams.set('siteStatus','all');
  response=await modern.read(url,fetchImpl,5000);
  source='legacy-waterservices-fallback';
 }
 const payload=await response.json();
 const readings=modern.parseLiveObservations(source==='modern-latest-continuous'?payload:legacyFeatures(payload),SITES,now());
 return {gauges:modernGauges(readings),source,fallbackReason};
}
async function loadNormals(fetchImpl=fetch,now=new Date()){
 try{
  const response=await modern.read(modern.normalsUrl(SITES,now),fetchImpl,5000);
  return {stats:modern.parseSeasonalNormals(await response.json(),SITES,modern.localMonthDay(now)),available:true};
 }catch{return {stats:{},available:false};}
}

module.exports=async function handler(req,res){
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  if(req.method!=='GET'&&req.method!=='HEAD'){
    res.setHeader('Allow','GET, HEAD');
    return res.status(405).json({error:'Method not allowed'});
  }
  try{
    const [live,normals]=await Promise.all([loadObservations(),loadNormals()]);
    const now=Date.now();
    const gauges=live.gauges.map(g=>{
      const stats=normals.stats[g.id]||{gaugeId:g.id,p10:null,p25:null,p50:null,p75:null,p90:null};
      return {...g,seasonal_stats:stats,temperature_context:tempContext(g.water_temp_f),flow_context:flowContext(g.discharge_cfs,stats)};
    });
    for(const gauge of gauges){
      const t=Date.parse(gauge.measured_at||'');
      gauge.age_minutes=Number.isFinite(t)?Math.round((now-t)/60000):null;
      gauge.fresh=gauge.age_minutes!==null&&gauge.age_minutes>=0&&gauge.age_minutes<=180;
    }
    const hasLive=gauges.some(g=>g.fresh);
    res.setHeader('Cache-Control',!hasLive?'no-store':live.source==='legacy-waterservices-fallback'?'public, s-maxage=60':'public, s-maxage=600, stale-while-revalidate=1200');
    return res.status(200).json({
      source:'USGS Water Data — provisional instantaneous values plus approved daily normals, subject to revision and availability',
      observation_source:live.source,observation_source_url:live.source==='modern-latest-continuous'?modern.IV:USGS_IV,
      fallback_reason:live.fallbackReason,observations_available:hasLive,normals_available:normals.available,
      statistics_date:modern.localMonthDay(new Date(now)),
      source_url:'https://waterdata.usgs.gov/',
      statistics_source_url:modern.NORMALS,
      fetched_at:new Date().toISOString(),
      gauges,
      disclaimer:'Each gauge describes its measured location. Seasonal flow comparisons use approved USGS daily statistics for this calendar date when available. They are descriptive context, not a fishing-quality or boating-safety score.'
    });
  }catch(error){
    res.setHeader('Cache-Control','no-store');
    return res.status(502).json({error:'USGS Manistee conditions unavailable',detail:String(error?.message||error)});
  }
};

module.exports._test={finite,cToF,parameterCode,siteCode,latest,normalize,tempContext,flowContext,parseStatsRdb,SITES,modernGauges,legacyFeatures,loadObservations,loadNormals};
