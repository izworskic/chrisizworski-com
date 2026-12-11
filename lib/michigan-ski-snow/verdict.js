'use strict';
const NOHRSC_MAX_AGE_MS=24*60*60*1000;
const NWS_MAX_AGE_MS=6*60*60*1000;
function time(value){
  const n=typeof value==='number'?value:Date.parse(value||'');
  return Number.isFinite(n)?n:null;
}
function downgrade(grade){
  if(grade==='GO')return 'CAUTION';
  if(grade==='CAUTION')return 'NO-GO';
  return grade;
}
function evaluateVerdict(input,now=Date.now()){
  const nohrsc=input.nohrsc||{},era5=input.era5||{},observation=input.observation||{},forecast=input.forecast||{};
  const validAt=time(nohrsc.validTime),obsAt=time(observation.timestamp);
  const nohrscAgeMs=validAt===null?null:now-validAt,nwsAgeMs=obsAt===null?null:now-obsAt;
  const nohrscFuture=nohrscAgeMs!==null&&nohrscAgeMs< -60*60*1000;
  const nwsFuture=nwsAgeMs!==null&&nwsAgeMs< -60*60*1000;
  const nohrscUsable=nohrsc.available===true&&Number.isFinite(nohrsc.depthMeters)&&nohrsc.depthMeters>=0&&validAt!==null&&!nohrscFuture;
  const nohrscStale=nohrscUsable&&nohrscAgeMs>NOHRSC_MAX_AGE_MS;
  const nwsStale=nwsAgeMs!==null&&!nwsFuture&&nwsAgeMs>NWS_MAX_AGE_MS;
  const observationUsable=obsAt!==null&&!nwsFuture;
  const era5Evidence=era5.available===true&&((Number.isFinite(era5.depthMeters)&&era5.depthMeters>0)||(Number.isFinite(era5.snowfallCmLast3d)&&era5.snowfallCmLast3d>0));
  const forecastSnow=Number(forecast.snowHours||0)>0;
  const warmRain=forecast.warmRain===true||(observationUsable&&Number.isFinite(observation.temperatureC)&&observation.temperatureC>0&&/rain|drizzle/i.test(String(observation.description||'')));
  let grade='UNVERIFIED';
  const reasons=[];
  if(nohrscUsable&&!nohrscStale){
    if(nohrsc.depthMeters>0){grade='GO';reasons.push('Fresh NOHRSC snow-depth analysis shows natural snow at the resort location.');}
    else if(era5Evidence||forecastSnow){grade='CAUTION';reasons.push('Fresh NOHRSC analysis shows no natural depth; recent ERA5 reanalysis or forecast snowfall is supporting evidence only.');}
    else{grade='NO-GO';reasons.push('Fresh NOHRSC analysis shows no natural snow depth at the resort location.');}
  }else if(nohrscStale){
    if(nohrsc.depthMeters>0){grade='GO';reasons.push('The last NOHRSC analysis showed snow, but it is older than 24 hours.');}
    else if(era5Evidence||forecastSnow){grade='CAUTION';reasons.push('The last NOHRSC analysis is stale; ERA5 or forecast snow is not a current observation.');}
    else{grade='UNVERIFIED';reasons.push('The last NOHRSC analysis showed no depth but is stale; current natural snow cover is unverified.');}
  }else if(era5Evidence||forecastSnow){
    grade='CAUTION';reasons.push('NOHRSC depth is unavailable, invalid or has no valid timestamp; ERA5 reanalysis or forecast snowfall is not an observation.');
  }else{reasons.push('No usable, timestamped NOHRSC depth analysis is available. Missing data is not zero.');}
  if(warmRain&&grade!=='UNVERIFIED'){grade=downgrade(grade);reasons.push('Above-freezing rain or rain showers in current/next-24-hour NWS conditions downgrade the snowpack verdict.');}
  if(nohrscStale&&grade!=='UNVERIFIED'){grade=downgrade(grade);reasons.push('NOHRSC analysis is older than 24 hours; verdict lowered one grade.');}
  if(nwsStale&&grade!=='UNVERIFIED'){grade=downgrade(grade);reasons.push('Nearest NWS observation is older than six hours; verdict lowered one grade.');}
  if(!observation.timestamp||nwsFuture)reasons.push('A current NWS station observation was not available; no current-condition inference is made.');
  if(nohrscFuture)reasons.push('NOHRSC valid time is unexpectedly in the future; that raster value is not used.');
  return {grade,reasons,freshness:{
    nohrscAgeHours:nohrscAgeMs===null||nohrscFuture?null:Math.max(0,nohrscAgeMs/3600000),nohrscStale,nohrscFuture,
    nwsAgeHours:nwsAgeMs===null||nwsFuture?null:Math.max(0,nwsAgeMs/3600000),nwsStale,nwsFuture
  },signals:{warmRain,forecastSnow,era5Evidence},policy:{
    nohrscMaxAgeHours:24,nwsObservationMaxAgeHours:6,forecastCanProduceGo:false,era5CanProduceGo:false
  }};
}
module.exports={evaluateVerdict,NOHRSC_MAX_AGE_MS,NWS_MAX_AGE_MS};
