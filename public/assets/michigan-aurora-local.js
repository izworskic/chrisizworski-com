/* Michigan local aurora pilot: source age contract and nighttime overlap.
 * Uses existing NOAA/NWS API fields, no new endpoint or model. */
(function(root){
'use strict';
const H=3600000;
function finite(v,min,max){if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return null;const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max?n:null;}
function fresh(v,now,maxAge,tolerance=0){const t=Date.parse(v);return Number.isFinite(t)&&t<=now+tolerance&&now-t<=maxAge;}
function cloudAt(sky,at,now){if(!fresh(sky?.updated_at,now,12*H,10*60000))return null;const rows=(Array.isArray(sky.periods)?sky.periods:[]).filter(p=>p&&Date.parse(p.start_time)<=at&&at<Date.parse(p.end_time));return rows.length===1?finite(rows[0].percent,0,100):null;}
function snapshot(d,now,regionId,town,local){const packetFresh=fresh(d?.fetched_at,now,20*60000,60000);const region=packetFresh&&Array.isArray(d?.ovation?.regions)?d.ovation.regions.find(r=>r?.id===regionId):null;const sky=town?(local?.town===town&&local.available===true&&fresh(local.fetched_at,now,20*60000,60000)?local.sky_cover:null):region?.sky_cover;const s=d?.source_freshness||{};const periods=packetFresh?(Array.isArray(d.forecast?.periods)?d.forecast.periods:[]).map(p=>({start:Date.parse(p?.time_tag),kp:finite(p?.kp,0,9)})).filter(p=>Number.isFinite(p.start)&&p.start+3*H>now&&p.start<=now+72*H&&p.kp!==null):[];const next24=periods.filter(p=>p.start<now+24*H);return {packetFresh,region,sky,threshold:finite(region?.planning_kp,0,9),peak24:next24.length?Math.max(...next24.map(p=>p.kp)):null,currentKp:packetFresh&&s.kp_observed_fresh===true&&fresh(s.kp_observed_at,now,6*H)?finite(d.forecast?.current?.kp,0,9):null,ovation:packetFresh&&s.ovation_fresh===true&&fresh(s.ovation_observed_at,now,2*H,10*60000)&&fresh(s.ovation_forecast_at,now,2*H,2*H)?finite(region?.ovation_value,0,100):null,wind:packetFresh&&s.solar_wind_fresh===true&&fresh(s.solar_wind_observed_at,now,6*H,10*60000)?finite(d.solar_wind?.speed_km_s,0,Infinity):null,cloudNow:cloudAt(sky,now,now),periods};}
function sunAltitudeDeg(date, lat, lng) {
  const rad = Math.PI / 180;
  const days = (date.getTime() / 86400000) + 2440587.5 - 2451545.0;
  const meanAnomaly = (357.5291 + 0.98560028 * days) * rad;
  const center = (1.9148 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * rad;
  const eclipticLon = meanAnomaly + center + Math.PI + (102.9372 * rad);
  const obliquity = 23.4397 * rad;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLon));
  const rightAscension = Math.atan2(Math.sin(eclipticLon) * Math.cos(obliquity), Math.cos(eclipticLon));
  const siderealTime = (280.16 + 360.9856235 * days) * rad - (-lng * rad);
  const hourAngle = siderealTime - rightAscension;
  const latRad = lat * rad;
  return Math.asin(
    Math.sin(latRad) * Math.sin(declination) +
    Math.cos(latRad) * Math.cos(declination) * Math.cos(hourAngle)
  ) / rad;
}

// Walk forward in 10-minute steps to find when the sun crosses a threshold.
function findSunCrossing(from, hoursAhead, thresholdDeg, goingDown, lat, lng) {
  const step = 10 * 60 * 1000;
  let previous = sunAltitudeDeg(from, lat, lng);
  for (let t = step; t <= hoursAhead * 3600000; t += step) {
    const when = new Date(from.getTime() + t);
    const altitude = sunAltitudeDeg(when, lat, lng);
    const crossed = goingDown ? (previous > thresholdDeg && altitude <= thresholdDeg)
                              : (previous < thresholdDeg && altitude >= thresholdDeg);
    if (crossed) return when;
    previous = altitude;
  }
  return null;
}


function planning(s,now,site){const lat=finite(site?.latitude??s.region?.latitude,-90,90),lon=finite(site?.longitude??s.region?.longitude,-180,180);if(lat===null||lon===null||s.threshold===null)return {state:'unavailable'};
const current=new Date(now);const start=sunAltitudeDeg(current,lat,lon)<=-18?current:findSunCrossing(current,24,-18,true,lat,lon);const end=start?findSunCrossing(start,24,-18,false,lat,lon):null;if(!start||!end)return {state:'darkness-unknown'};
const lo=+start,hi=+end;const slices=[];for(const p of s.periods){const a=Math.max(lo,p.start),b=Math.min(hi,p.start+3*H);if(a>=b)continue;const edges=new Set([a,b]);for(const q of s.periods){for(const x of [q.start,q.start+3*H])if(x>a&&x<b)edges.add(x);}for(const c of Array.isArray(s.sky?.periods)?s.sky.periods:[]){if(!c)continue;for(const x of [Date.parse(c.start_time),Date.parse(c.end_time)])if(x>a&&x<b)edges.add(x);}const sorted=[...edges].sort((x,y)=>x-y);for(let i=0;i<sorted.length-1;i++){const st=sorted[i],en=sorted[i+1];if(en-st<10*60000)continue;const t=(st+en)/2;if(s.periods.filter(q=>q.start<=t&&t<q.start+3*H).length!==1)continue;slices.push({start:st,end:en,kp:p.kp,cloud:cloudAt(s.sky,t,now)});}}
if(!slices.length)return {state:'unavailable'};const signal=slices.filter(p=>p.kp>=s.threshold-1);if(!signal.length)return {state:'low'};const usable=signal.filter(p=>p.cloud!==null&&p.cloud<100).sort((a,b)=>b.kp-a.kp||a.cloud-b.cloud||a.start-b.start);if(!usable.length)return {state:signal.some(p=>p.cloud===null)?'cloud-unknown':'overcast'};const best=usable[0];return {state:best.kp>=s.threshold?'monitor':'borderline',best};}
function startLocal(doc,fetcher,config,clock=Date.now){const put=(id,v)=>{const el=doc.getElementById(id);if(el)el.textContent=v;};const fmt=(v,n=0,suffix='')=>v===null?'—':v.toFixed(n)+suffix;const time=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/Detroit',weekday:'short',hour:'numeric',minute:'2-digit'});let last=null,local=null,seq=0;
function render(){const now=clock(),s=snapshot(last,now,config.region,config.town,local),p=planning(s,now,config.site);put('peak',fmt(s.peak24,1));put('current',fmt(s.currentKp,1));put('ovation',fmt(s.ovation));put('cloud',fmt(s.cloudNow,0,'%'));put('wind',fmt(s.wind,0,' km/s'));const checked=s.packetFresh?' · NOAA API checked '+time(last.fetched_at)+' ET':' · NOAA forecast unavailable';put('updated',checked);put('liveUpdated',checked);put('cloudNote',s.cloudNow===null?'Local NWS cloud forecast unavailable for the current hour. Unknown is not clear.':'NWS grid forecasts '+s.cloudNow+'% clouds in the current hour; forecast, not an observation.');
const headlines={'monitor':'Aurora signal worth monitoring tonight','borderline':'Borderline nighttime signal','low':'Low nighttime aurora signal','cloud-unknown':'Viewing window not established: clouds unknown','overcast':'Viewing window not established: forecast overcast','darkness-unknown':'Darkness window unavailable','unavailable':'Nighttime forecast unavailable'};
put('status',headlines[p.state]);put('detail',p.best?'Planning interval '+time(p.best.start)+' – '+time(p.best.end)+' ET. NOAA Kp '+p.best.kp.toFixed(1)+'; NWS forecast clouds '+p.best.cloud+'%. Check the actual sky and legal access before driving. This is a forecast, not a sighting probability.':'No recommended viewing time established from available darkness, Kp and local cloud evidence. Check official NOAA and NWS guidance and local access before traveling.');}
async function json(url){const res=await fetcher(url,{cache:'no-store'});if(!res.ok)throw Error('HTTP '+res.status);return res.json();}
async function refresh(){const id=++seq;const results=await Promise.allSettled([json('/api/aurora'),config.town?json('/api/aurora-town-sky?town='+encodeURIComponent(config.town)):Promise.resolve(null)]);if(id!==seq)return;last=results[0].status==='fulfilled'?results[0].value:null;local=results[1].status==='fulfilled'?results[1].value:null;render();}
return {refresh,expire:render};}
const api={finite,fresh,cloudAt,snapshot,planning,startLocal};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MichiganAuroraLocal=api;
})(typeof window!=='undefined'?window:globalThis);
