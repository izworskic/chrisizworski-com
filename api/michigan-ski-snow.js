'use strict';
const {RESORTS}=require('../lib/michigan-ski/resorts');
const {evaluateVerdict}=require('../lib/michigan-ski-snow/verdict');
const {fixtureResponse}=require('../lib/michigan-ski-snow/fixtures');
const CACHE_MS=20*60*1000;
const FAILED_CACHE_MS=2*60*1000;
const USER_AGENT='Chris Izworski Michigan Ski Snowpack Verdict (https://chrisizworski.com/)';
const NOHRSC_ROOT='https://mapservices.weather.noaa.gov/raster/rest/services/snow/NOHRSC_Snow_Analysis/MapServer';
let cached=null,expires=0,inFlight=null;
async function fetchJson(url,timeout=8000){
  const u=new URL(url);
  if(!['api.weather.gov','mapservices.weather.noaa.gov','archive-api.open-meteo.com'].includes(u.hostname))throw Error('UNTRUSTED_SOURCE');
  const response=await fetch(u.href,{headers:{Accept:'application/geo+json, application/json','User-Agent':USER_AGENT},signal:AbortSignal.timeout(timeout)});
  if(!response.ok)throw Error(u.hostname+'_HTTP_'+response.status);
  return response.json();
}
function isoDate(ms){return new Date(ms).toISOString().slice(0,10);}
function identifyUrl(resort){
  const geometry=JSON.stringify({x:resort.lon,y:resort.lat,spatialReference:{wkid:4269}});
  const extent=[resort.lon-0.4,resort.lat-0.4,resort.lon+0.4,resort.lat+0.4].join(',');
  const p=new URLSearchParams({
    geometry,geometryType:'esriGeometryPoint',sr:'4269',layers:'all:0',
    mapExtent:extent,imageDisplay:'400,400,96',tolerance:'3',
    returnGeometry:'false',returnUnformattedValues:'true',f:'pjson'
  });
  return NOHRSC_ROOT+'/identify?'+p.toString();
}
function epoch(value){
  if(typeof value==='number'&&Number.isFinite(value))return value>1e12?value:value*1000;
  if(typeof value==='string'){
    const n=Number(value);
    if(Number.isFinite(n)&&value.trim()!=='')return n>1e12?n:n*1000;
    const d=Date.parse(value);
    return Number.isFinite(d)?d:null;
  }
  return null;
}
function parseNohrsc(json){
  const results=Array.isArray(json?.results)?json.results:[];
  const hit=results.find(x=>x?.attributes&&Object.prototype.hasOwnProperty.call(x.attributes,'Raster.ServicePixelValue'));
  if(!hit)return {available:false,depthMeters:null,validTime:null,reason:'NO_RASTER_VALUE'};
  const raw=hit.attributes['Raster.ServicePixelValue'];
  if(raw===null||raw===undefined||String(raw).trim()==='')return {available:false,depthMeters:null,validTime:null,reason:'EMPTY_RASTER_VALUE'};
  const depthMeters=typeof raw==='number'?raw:Number(String(raw).trim());
  if(!Number.isFinite(depthMeters)||depthMeters<0)return {available:false,depthMeters:null,validTime:null,reason:'INVALID_RASTER_VALUE'};
  const attrs=hit.attributes;
  // ArcGIS Identify returns mosaic metadata and the raster pixel as separate results.
  // Use the pixel's own time when present; otherwise join the dataset valid time.
  const validTimeRaw=[
    attrs.idp_validtime,attrs.validTime,attrs.ValidTime,
    ...results.filter(x=>x!==hit).flatMap(x=>[
      x?.attributes?.idp_validtime,x?.attributes?.validTime,x?.attributes?.ValidTime
    ])
  ].find(value=>value!==null&&value!==undefined&&String(value).trim()!=='');
  const validTime=epoch(validTimeRaw??null);
  if(validTime===null)return {available:false,depthMeters:null,validTime:null,reason:'MISSING_ANALYSIS_TIME'};
  return {available:true,depthMeters,validTime:new Date(validTime).toISOString(),reason:null};
}
function nohrscFailureReason(error){
  const message=String(error?.message||error||'');
  if(/timeout|timed out|aborted/i.test(message))return 'NOHRSC_TIMEOUT';
  if(message.includes('HTTP_'))return 'NOHRSC_HTTP_ERROR';
  return 'NOHRSC_REQUEST_FAILED';
}
async function fetchNohrsc(resort){
  try{return parseNohrsc(await fetchJson(identifyUrl(resort),7000));}
  catch(e){return {available:false,depthMeters:null,validTime:null,reason:nohrscFailureReason(e)};}
}
function observationSummary(json){
  const p=json?.properties||{};
  const rawTemperature=p.temperature?.value;
  const c=rawTemperature===null||rawTemperature===undefined?NaN:Number(rawTemperature);
  const timestamp=p.timestamp||null;
  return {
    timestamp:timestamp&&Number.isFinite(Date.parse(timestamp))?new Date(timestamp).toISOString():null,
    stationId:p.stationId||p.stationIdentifier||null,
    stationName:p.stationName||p.name||null,
    temperatureC:Number.isFinite(c)?c:null,
    temperatureF:Number.isFinite(c)?Math.round(c*9/5+32):null,
    description:String(p.textDescription||'').slice(0,90),
    source:'National Weather Service'
  };
}
function forecastSummary(json,href,now){
  const p=json?.properties||{};
  const periods=Array.isArray(p.periods)?p.periods:[];
  const horizon=periods.filter(x=>{
    const start=Date.parse(x.startTime||'');
    return Number.isFinite(start)&&start>=now-30*60*1000&&start<now+24*60*60*1000;
  });
  const selected=horizon.filter(x=>typeof x.shortForecast==='string'&&x.shortForecast.trim());
  if(!selected.length)return {available:false,snowHours:null,rainHours:null,maxTemperatureF:null,minTemperatureF:null,warmRain:false,href:href||null,updatedAt:null,source:'National Weather Service hourly forecast',reason:'FORECAST_UNAVAILABLE'};
  let snowHours=0,rainHours=0,maxTemperatureF=null,minTemperatureF=null;
  for(const x of selected){
    const desc=String(x.shortForecast||'');
    const rawTemperature=x.temperature;
    const temp=rawTemperature===null||rawTemperature===undefined||String(rawTemperature).trim()===''?NaN:Number(rawTemperature);
    if(/snow|flurries|blowing snow/i.test(desc))snowHours++;
    if(/rain|drizzle/i.test(desc))rainHours++;
    if(Number.isFinite(temp)){
      maxTemperatureF=maxTemperatureF===null?temp:Math.max(maxTemperatureF,temp);
      minTemperatureF=minTemperatureF===null?temp:Math.min(minTemperatureF,temp);
    }
  }
  return {
    available:true,updatedAt:p.updateTime||p.generatedAt||null,
    snowHours,rainHours,maxTemperatureF,minTemperatureF,
    warmRain:rainHours>0&&maxTemperatureF!==null&&maxTemperatureF>32,
    href:href||null,
    source:'National Weather Service hourly forecast'
  };
}
async function fetchNws(resort,now){
  try{
    const point=await fetchJson('https://api.weather.gov/points/'+resort.lat+','+resort.lon,6000);
    const props=point.properties||{};
    const hourlyUrl=props.forecastHourly;
    const stationsUrl=props.observationStations;
    if(!hourlyUrl||!stationsUrl)throw Error('NWS_POINT_MISSING_ENDPOINT');
    const settled=await Promise.allSettled([fetchJson(hourlyUrl,7000),fetchJson(stationsUrl,7000)]);
    let forecast={available:false,snowHours:null,rainHours:null,maxTemperatureF:null,minTemperatureF:null,warmRain:false,href:hourlyUrl,updatedAt:null,source:'National Weather Service hourly forecast',reason:'FORECAST_UNAVAILABLE'};
    let observation={timestamp:null,stationId:null,stationName:null,temperatureC:null,temperatureF:null,description:'',source:'National Weather Service',reason:'OBSERVATION_UNAVAILABLE'};
    if(settled[0].status==='fulfilled')forecast=forecastSummary(settled[0].value,hourlyUrl,now);
    if(settled[1].status==='fulfilled'){
      const station=settled[1].value.features?.[0];
      const stationProps=station?.properties||{};
      const stationId=stationProps.stationIdentifier||String(station?.id||'').split('/').pop();
      if(stationId){
        try{
          const latest=await fetchJson('https://api.weather.gov/stations/'+encodeURIComponent(stationId)+'/observations/latest',6500);
          observation=observationSummary(latest);
          if(!observation.stationId)observation.stationId=stationId;
          if(!observation.stationName)observation.stationName=stationProps.name||stationId;
        }catch(e){observation.reason=String(e.message||e).slice(0,80);observation.stationId=stationId;observation.stationName=stationProps.name||stationId;}
      }
    }
    return {observation,forecast,gridId:props.gridId||null,gridX:props.gridX??null,gridY:props.gridY??null};
  }catch(e){
    return {
      observation:{timestamp:null,stationId:null,stationName:null,temperatureC:null,temperatureF:null,description:'',source:'National Weather Service',reason:String(e.message||e).slice(0,80)},
      forecast:{available:false,snowHours:null,rainHours:null,maxTemperatureF:null,minTemperatureF:null,warmRain:false,href:null,updatedAt:null,source:'National Weather Service hourly forecast',reason:'NWS_GRID_UNAVAILABLE'},
      gridId:null,gridX:null,gridY:null
    };
  }
}
function unitFactor(unit,kind){
  const u=String(unit||'').toLowerCase();
  if(kind==='depth'){
    if(u==='m')return 1;
    if(u==='cm')return 0.01;
    if(u==='mm')return 0.001;
  }else{
    if(u==='cm')return 1;
    if(u==='mm')return 0.1;
    if(u==='m')return 100;
  }
  return null;
}
function era5Summary(json,index){
  const entry=Array.isArray(json)?json[index]:index===0?json:null;
  const daily=entry?.daily||{};
  const dates=Array.isArray(daily.time)?daily.time:[];
  const depths=Array.isArray(daily.snow_depth_max)?daily.snow_depth_max:[];
  const snowfalls=Array.isArray(daily.snowfall_sum)?daily.snowfall_sum:[];
  const depthFactor=unitFactor(entry?.daily_units?.snow_depth_max,'depth');
  const snowFactor=unitFactor(entry?.daily_units?.snowfall_sum,'snow');
  if(!dates.length||depthFactor===null||snowFactor===null)return {available:false,depthMeters:null,snowfallCmLast3d:null,lastAvailableDate:null,source:'Open-Meteo ERA5 reanalysis'};
  let latestDepth=null,latestDate=null,snowfallCmLast3d=0,hasSnowfall=false;
  const cutoff=Date.parse(dates[dates.length-1]+'T00:00:00Z')-2*86400000;
  for(let i=0;i<dates.length;i++){
    const d=Date.parse(dates[i]+'T00:00:00Z');
    if(Number.isFinite(depths[i])){latestDepth=depths[i]*depthFactor;latestDate=dates[i];}
    if(Number.isFinite(d)&&d>=cutoff&&Number.isFinite(snowfalls[i])){
      snowfallCmLast3d+=snowfalls[i]*snowFactor;hasSnowfall=true;
    }
  }
  return {
    available:latestDepth!==null||hasSnowfall,
    depthMeters:latestDepth,
    snowfallCmLast3d:hasSnowfall?snowfallCmLast3d:null,
    lastAvailableDate:latestDate||dates[dates.length-1],
    source:'Open-Meteo ERA5 reanalysis (modelled; not a gauge reading)'
  };
}
async function fetchEra5(now){
  const start=isoDate(now-7*86400000),end=isoDate(now-86400000);
  const latitude=RESORTS.map(r=>r.lat).join(',');
  const longitude=RESORTS.map(r=>r.lon).join(',');
  const params=new URLSearchParams({latitude,longitude,start_date:start,end_date:end,daily:'snow_depth_max,snowfall_sum',timezone:'UTC'});
  try{return await fetchJson('https://archive-api.open-meteo.com/v1/archive?'+params.toString(),12000);}
  catch(e){return {error:String(e.message||e).slice(0,90)};}
}
async function mapLimit(items,limit,fn){
  const out=new Array(items.length);let next=0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    while(next<items.length){const i=next++;try{out[i]=await fn(items[i],i);}catch(e){out[i]={error:String(e.message||e).slice(0,90)};}}
  }));
  return out;
}
async function collect(now=Date.now()){
  const [nohrsc,nws,era5Raw]=await Promise.all([
    mapLimit(RESORTS,9,r=>fetchNohrsc(r)),
    mapLimit(RESORTS,6,r=>fetchNws(r,now)),
    fetchEra5(now)
  ]);
  const resorts=RESORTS.map((r,i)=>{
    const n=nohrsc[i]||{available:false,reason:'NO_DATA'};
    const w=nws[i]||{};
    const era5=era5Raw?.error?{available:false,depthMeters:null,snowfallCmLast3d:null,lastAvailableDate:null,source:'Open-Meteo ERA5 reanalysis'}:era5Summary(era5Raw,i);
    const observation=w.observation||{};
    const forecast=w.forecast||{};
    const verdict=evaluateVerdict({nohrsc:n,era5,observation,forecast},now);
    return {
      slug:r.slug,name:r.name,location:r.location,lat:r.lat,lon:r.lon,kind:r.kind,
      verdict:verdict.grade,reasons:verdict.reasons,freshness:verdict.freshness,signals:verdict.signals,
      nohrsc:{...n,source:'NOHRSC National Snow Analyses — Snow Depth (Layer 0 mosaic / Layer 3 raster child)'},
      era5,observation,forecast,grid:{id:w.gridId,x:w.gridX,y:w.gridY}
    };
  });
  const available=resorts.filter(r=>r.nohrsc.available).length;
  const fresh=resorts.filter(r=>r.nohrsc.available&&r.freshness.nohrscStale===false).length;
  const nwsObservations=resorts.filter(r=>!!r.observation.timestamp).length;
  const nwsHourlyForecasts=resorts.filter(r=>!!r.forecast.href&&!!r.forecast.updatedAt).length;
  const era5Available=resorts.filter(r=>r.era5.available).length;
  return {
    ok:true,mode:'live',generatedAt:new Date(now).toISOString(),
    disclosure:'NOHRSC is a daily snow-depth analysis, not a resort snow stake or gauge. NWS observations are from the nearest reporting station, not the ski slope. Forecast snowfall and ERA5 reanalysis are supporting model/forecast evidence, never an observed resort base. This verdict describes natural snowpack at the approximate resort coordinate; it does not confirm lift operation, grooming, terrain or safe travel.',
    sources:{
      nohrsc:NOHRSC_ROOT,
      nws:'https://api.weather.gov/',
      era5:'https://open-meteo.com/en/docs/historical-weather-api'
    },
    health:{
      nohrscAvailable:available,nohrscTotal:RESORTS.length,nohrscFresh:fresh,
      nwsObservations,nwsHourlyForecasts,era5Available,
      sourceAvailable:available+nwsObservations+nwsHourlyForecasts+era5Available
    },
    resorts
  };
}
function get(){
  const now=Date.now();
  if(cached&&now<expires)return Promise.resolve(cached);
  if(inFlight)return inFlight;
  inFlight=collect(now).then(value=>{
    cached=value;expires=Date.now()+((value.health?.sourceAvailable||0)>0?CACHE_MS:FAILED_CACHE_MS);return value;
  }).catch(e=>{
    cached={ok:false,mode:'live',generatedAt:new Date().toISOString(),reason:'SOURCES_UNAVAILABLE',resorts:[],health:{errors:[String(e.message||e).slice(0,80)]}};
    expires=Date.now()+FAILED_CACHE_MS;return cached;
  }).finally(()=>{inFlight=null;});
  return inFlight;
}
module.exports=async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  if(req.method!=='GET'&&req.method!=='HEAD'){
    res.setHeader('Allow','GET, HEAD');res.setHeader('Cache-Control','no-store');
    return res.status(405).json({error:'METHOD_NOT_ALLOWED'});
  }
  const query=req.query||{};
  const fixture=typeof query.fixture==='string'?query.fixture:null;
  const rawUrl=req.url||'';
  if(fixture){
    const value=fixtureResponse(fixture);
    res.setHeader('Cache-Control','no-store');
    if(!value)return res.status(400).json({error:'UNKNOWN_FIXTURE',allowed:['go','warm-rain','stale','missing','timeout','positive-adverse','unknown-adverse']});
    return res.status(200).json(value);
  }
  if(rawUrl.includes('?')){
    res.setHeader('Cache-Control','no-store');
    return res.status(400).json({error:'UNSUPPORTED_PARAMETERS'});
  }
  const value=await get();
  const ttl=value.ok?900:120;
  res.setHeader('Cache-Control','public, max-age=30');
  res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage='+ttl+', stale-while-revalidate=900');
  res.setHeader('CDN-Cache-Control','public, s-maxage='+ttl+', stale-while-revalidate=900');
  return res.status(value.ok?200:503).json(value);
};
module.exports.config={maxDuration:60};
module.exports._test={collect,fetchNohrsc,fetchNws,parseNohrsc,nohrscFailureReason,observationSummary,forecastSummary,era5Summary,identifyUrl,unitFactor};
