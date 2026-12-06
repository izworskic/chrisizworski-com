'use strict';
// Interpret the last 14 days of measured snow depth at the nearest reporting
// weather station (NWS cooperative and CoCoRaHS observers, served free by NOAA's
// Regional Climate Centers through ACIS). This replaced an Open-Meteo modeled
// series because Open-Meteo's free API is for non-commercial sites only.
// It is a station reading, not the snow on a given field or woodlot.
// NOHRSC latest analysis is deliberately NOT spliced into this different series.
const gov=require('./gov-weather.cjs');
const SOURCE='https://www.rcc-acis.org/';
const SOURCE_LABEL='NOAA Regional Climate Centers (ACIS) station snow depth';
const BARE_IN=0;      // a trace or zero reading counts as effectively bare ground
const SNOW_IN=1;      // at least an inch on the ground counts as snow cover
const MAX_KM=45;
function missing(reason='Snow-depth history unavailable'){
 return {status:'unavailable',reason,days:[],source:SOURCE_LABEL,sourceUrl:SOURCE,unit:'in',interpretation:'Measured snow depth at the nearest reporting station, not the ground at a specific field.'};
}
function window14(now=new Date()){
 const today=gov.localDate(now.getTime());
 return {today,sdate:gov.addDays(today,-14),edate:gov.addDays(today,-1)};
}
// Choose the nearest station with a usable, current record. The station must have
// at least 10 of the 14 completed days and a reading within the last two days.
function pickStation(stations,now=new Date()){
 const {today}=window14(now);
 for(const s of stations||[]){
  if(!(s.km<=MAX_KM))continue;
  const days=(s.values||[]).filter(d=>typeof d.depthIn==='number'&&Number.isFinite(d.depthIn)&&d.depthIn>=0&&d.depthIn<200&&d.date<today);
  const latest=days.at(-1);
  if(days.length<10||!latest)continue;
  const lag=(Date.parse(today+'T12:00:00Z')-Date.parse(latest.date+'T12:00:00Z'))/86400000;
  if(lag>2||lag<0)continue;
  return {station:s,days};
 }
 return null;
}
function analyze(stations,now=new Date()){
 if(!Array.isArray(stations))return missing('Station snow-depth records could not be read.');
 const pick=pickStation(stations,now);
 if(!pick)return missing('No reporting station within '+MAX_KM+' km has a current 10-day snow-depth record.');
 const days=pick.days.map(d=>({date:d.date,depthIn:d.depthIn,depthM:Math.round(d.depthIn*25.4)/1000})).slice(-14);
 const latest=days.at(-1);
 const recent=days.slice(-3),prior=days.slice(0,-3);
 const priorSnow=prior.some(d=>d.depthIn>=SNOW_IN);
 const latestBare=latest.depthIn<=BARE_IN;
 const previousBare=recent.at(-2)?.depthIn<=BARE_IN;
 const lastWeek=days.slice(-7);
 const stableBare=lastWeek.length===7&&lastWeek.every(d=>d.depthIn<=BARE_IN);
 const before=days[0].depthIn,changeIn=Math.round((latest.depthIn-before)*10)/10;
 const station={name:pick.station.name,id:pick.station.sid||null,km:pick.station.km};
 const base={days,status:'covered',reason:'The nearest reporting station still measures snow on the ground; wait for field-verified exposed ground.',
  source:SOURCE_LABEL,sourceUrl:SOURCE,unit:'in',station,
  throughDate:latest.date,latestDepthIn:latest.depthIn,latestDepthM:latest.depthM,changeIn,changeM:Math.round(changeIn*25.4)/1000,
  interpretation:'Daily snow depth measured at '+station.name+' ('+station.km+' km away), not snow at your field, a shaded woodlot, or property-scale bare ground.'};
 if(stableBare)return {...base,status:'persistently_bare',reason:'The nearest station has measured bare ground or a trace for seven straight days; verify shaded woods and any new snow locally.'};
 if(latestBare&&previousBare&&priorSnow)return {...base,status:'recent_retreat',reason:'The station went from snow cover to two straight days of bare ground or a trace. Recent exposure needs a ground check.'};
 if(latestBare)return {...base,status:'possible_brief_thaw',reason:'The latest station day is bare, but persistence is unconfirmed. A one-day thaw is not reliable access.'};
 if(before-latest.depthIn>=SNOW_IN)return {...base,status:'thinning',reason:'Measured snow depth has dropped, but the station still reports snow on the ground.'};
 return base;
}
async function history(site,{fetchFn=fetch,now=new Date()}={}){
 const {sdate,edate}=window14(now);
 const stations=await gov.stationSnowDepth(site.lat,site.lon,sdate,edate,{fetchFn,timeout:8000});
 return analyze(stations,now);
}
module.exports={analyze,history,missing,pickStation,window14,SOURCE,SOURCE_LABEL};
