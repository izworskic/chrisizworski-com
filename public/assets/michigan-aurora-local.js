/* Michigan local aurora pilot: source age contract and nighttime overlap.
 * Uses existing NOAA/NWS API fields, no new endpoint or model. */
(function(root){
'use strict';
const H=3600000;
const engine=typeof module==='object' && module.exports ? require('./michigan-night.js') : root.MichiganNight;
function finite(v,min,max){if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return null;const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max?n:null;}
function fresh(v,now,maxAge,tolerance=0){const t=Date.parse(v);return Number.isFinite(t)&&t<=now+tolerance&&now-t<=maxAge;}
function cloudAt(sky,at,now){if(!fresh(sky?.updated_at,now,12*H,10*60000))return null;const rows=(Array.isArray(sky.periods)?sky.periods:[]).filter(p=>p&&Date.parse(p.start_time)<=at&&at<Date.parse(p.end_time));return rows.length===1?finite(rows[0].percent,0,100):null;}
function snapshot(d,now,regionId,town,local){const packetFresh=fresh(d?.fetched_at,now,20*60000,60000);const region=packetFresh&&Array.isArray(d?.ovation?.regions)?d.ovation.regions.find(r=>r?.id===regionId):null;const sky=town?(local?.town===town&&local.available===true&&fresh(local.fetched_at,now,20*60000,60000)?local.sky_cover:null):region?.sky_cover;const s=d?.source_freshness||{};const periods=packetFresh?(Array.isArray(d.forecast?.periods)?d.forecast.periods:[]).map(p=>({start:Date.parse(p?.time_tag),kp:finite(p?.kp,0,9)})).filter(p=>Number.isFinite(p.start)&&p.start+3*H>now&&p.start<=now+72*H&&p.kp!==null):[];const next24=periods.filter(p=>p.start<now+24*H);return {packetFresh,region,regionId,sky,stamp:d?.fetched_at,peak:d?.forecast?.peak_24h,threshold:finite(region?.planning_kp,0,9),peak24:next24.length?Math.max(...next24.map(p=>p.kp)):null,currentKp:packetFresh&&s.kp_observed_fresh===true&&fresh(s.kp_observed_at,now,6*H)?finite(d.forecast?.current?.kp,0,9):null,ovation:packetFresh&&s.ovation_fresh===true&&fresh(s.ovation_observed_at,now,2*H,10*60000)&&fresh(s.ovation_forecast_at,now,2*H,2*H)?finite(region?.ovation_value,0,100):null,wind:packetFresh&&s.solar_wind_fresh===true&&fresh(s.solar_wind_observed_at,now,6*H,10*60000)?finite(d.solar_wind?.speed_km_s,0,Infinity):null,cloudNow:cloudAt(sky,now,now),periods};}
// The statewide forecast, town pages and trip comparison use one ranking function.
function planning(s,now,site){
  if(!engine || !s.packetFresh || s.threshold===null || !engine.isPlace(s.regionId))return {state:'unavailable'};
  const point={
    latitude:site?.latitude??s.region?.latitude,longitude:site?.longitude??s.region?.longitude,
    threshold:s.threshold,sky:s.sky
  };
  const data={fetched_at:s.stamp,forecast:{
    peak_24h:s.peak===undefined?s.peak24:s.peak,
    periods:s.periods.map(p=>({time_tag:new Date(p.start).toISOString(),kp:p.kp}))
  }};
  const plan=engine.plan(s.regionId,now,data,null,0,point);
  if(!plan?.span)return {state:'unavailable'};
  const rows=plan.rows.filter(r=>r.kp!=null && r.end-r.start>=10*engine.minute);
  const choice=engine.best(plan,'aurora');
  const result={plan,choice,rows};
  if(!rows.length)return {...result,state:'unavailable'};
  const possible=rows.filter(r=>r.kp>=s.threshold-1);
  if(!possible.length)return {...result,state:choice?'low':'cloud-unknown'};
  if(!choice?.level){
    if(possible.some(r=>r.cloud==null))return {...result,state:'cloud-unknown'};
    return {...result,state:possible.every(r=>r.cloud===100)?'overcast':'cloudy'};
  }
  return {...result,state:choice.level===2?'monitor':'borderline',best:choice.row};
}
const clockLabel=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',hour:'numeric',minute:'2-digit',weekday:'short'});
function renderHours(doc,p){
  const host=doc.getElementById('localHours');
  if(!host?.replaceChildren)return;
  const key=p.rows?.map(r=>[r.start,r.end,r.kp,r.cloud,r.start===p.best?.start].join()).join('|')||'';
  if(host.dataset.rows===key)return;
  host.dataset.rows=key;
  host.replaceChildren();
  const details=doc.getElementById('localTimeline');
  details.hidden=!p.rows?.length;
  for(const r of p.rows||[]){
    const item=doc.createElement('li');
    const time=doc.createElement('b');
    time.textContent=clockLabel.format(r.start)+' – '+engine.local(r.end);
    const evidence=doc.createElement('span');
    evidence.textContent='Kp '+r.kp.toFixed(1)+' · '+(r.cloud==null?'Clouds unknown':Math.round(r.cloud)+'% clouds');
    item.append(time,evidence);
    if(r.start===p.best?.start){item.className='picked';time.prepend('Best · ');}
    host.append(item);
  }
}
function compareShore(regional,lakeshore,from){
  if(!regional||!lakeshore)return null;
  return engine.compare(regional,lakeshore,'aurora',from);
}
function showShore(doc,data,p,now){
  const delay=doc.getElementById('shoreDelay'),box=doc.getElementById('shoreAdvice');
  if(!delay||!box||!engine)return;
  const city=engine.plan('traverse-city',now,data);
  const pair=compareShore(city,p.plan,now+Number(delay.value)*engine.minute);
  if(!pair){
    box.textContent='No matching dark hours with both cloud forecasts after arrival. Try an earlier time or refresh the forecasts.';
    return;
  }
  const best=pair.localBest;
  const title=doc.createElement('strong');
  title.textContent=pair.worth?'Sleeping Bear has a better forecast.':best.level>0?'Try Traverse City first.':'Neither forecast makes a strong case for driving.';
  const hour=doc.createElement('span');
  hour.textContent=clockLabel.format(pair.start)+' – '+engine.local(pair.end)+' ET · Kp '+pair.there.row.kp.toFixed(1);
  box.replaceChildren(title,hour);
  for(const [label,item] of [['Traverse City',pair.here],['Sleeping Bear',pair.there]]){
    const line=doc.createElement('span');
    line.textContent=label+' · '+Math.round(item.cloud)+'% clouds · '+item.label;
    box.append(line);
  }
  if(best.level>0){
    const home=doc.createElement('span');
    home.textContent='Best at home · '+clockLabel.format(best.row.start)+' – '+engine.local(best.row.end)+' ET';
    box.append(home);
  }
  if([city,p.plan].some(plan=>engine.auroraCoverage(plan)?.partial))box.append('Only part of the night has forecasts.');
}
function startLocal(doc,fetcher,config,clock=Date.now){const put=(id,v)=>{const el=doc.getElementById(id);if(el)el.textContent=v;};const fmt=(v,n=0,suffix='')=>v===null?'—':v.toFixed(n)+suffix;const time=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/Detroit',weekday:'short',hour:'numeric',minute:'2-digit'});let last=null,local=null,seq=0;
function render(){const now=clock(),s=snapshot(last,now,config.region,config.town,local),p=planning(s,now,config.site);put('peak',fmt(s.peak24,1));put('current',fmt(s.currentKp,1));put('ovation',fmt(s.ovation));put('cloud',fmt(s.cloudNow,0,'%'));put('wind',fmt(s.wind,0,' km/s'));const checked=s.packetFresh?' · NOAA API checked '+time(last.fetched_at)+' ET':' · NOAA forecast unavailable';put('updated',checked);put('liveUpdated',checked);put('cloudNote',s.cloudNow===null?'Local NWS cloud forecast unavailable for the current hour. Unknown is not clear.':'NWS grid forecasts '+s.cloudNow+'% clouds in the current hour; forecast, not an observation.');
const headlines={
  monitor:'Look low toward the north',borderline:p.choice?.label==='Watch for cloud breaks'?'Watch for cloud breaks':'Borderline northern lights signal',
  low:'Unlikely here tonight','cloud-unknown':'Local clouds unknown',overcast:'Overcast during the signal',
  cloudy:'Clouds may hide the lights',unavailable:'Nighttime forecast unavailable'
};
const guidance={
  low:'The available dark hours fall short of the usual local signal. Try from home.',
  cloudy:'The strongest usable signals overlap extensive clouds. Recheck before making a drive.',
  overcast:'NWS forecasts full cloud cover during the available signal. Check again if it clears.',
  'cloud-unknown':'There is no confirmed viewing window. Check the actual northern sky before leaving.',
  unavailable:'Check the NOAA forecast and local clouds before making a trip.'
};
put('status',headlines[p.state]);
put('localTime',p.best?time(p.best.start)+' – '+engine.local(p.best.end)+' ET':'');
const partial=p.plan&&engine.auroraCoverage(p.plan)?.partial;
put('detail',(p.best?'NWS forecasts '+Math.round(p.best.cloud)+'% clouds at Kp '+p.best.kp.toFixed(1)+'. '+(p.state==='monitor'?'Check the short-term oval before heading out.':'Try a dark northern horizon close to home.'):guidance[p.state])+(partial?' Some hours lack a forecast.':''));
put('localDark',p.plan?.span?'Full darkness · '+time(p.plan.span.start)+' – '+engine.local(p.plan.span.end)+' ET':'');
if(config.region==='marquette'){
  const note=doc.getElementById('marquetteHours');
  if(note)note.textContent=engine?.parkHours(config.region,p.best)||'Presque Isle Park closes at 8 p.m. in winter and 11 p.m. in summer.';
}
renderHours(doc,p);
if(config.town==='sleeping-bear-dunes')showShore(doc,last,p,now);
}
async function json(url){const res=await fetcher(url,{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('HTTP '+res.status);return res.json();}
async function refresh(){const id=++seq;const results=await Promise.allSettled([json('/api/aurora'),config.town?json('/api/aurora-town-sky?town='+encodeURIComponent(config.town)):Promise.resolve(null)]);if(id!==seq)return;last=results[0].status==='fulfilled'?results[0].value:null;local=results[1].status==='fulfilled'?results[1].value:null;render();}
if(config.town==='sleeping-bear-dunes'){
  const delay=doc.getElementById('shoreDelay');
  const url=new URL(root.location.href);
  if([...delay.options].some(o=>o.value===url.searchParams.get('delay')))delay.value=url.searchParams.get('delay');
  delay.addEventListener('change',()=>{
    try{
      const next=new URL(root.location.href);
      next.searchParams.set('delay',delay.value);
      root.history.replaceState(root.history.state,'',next);
    }catch{}
    render();
  });
}
return {refresh,expire:render};}
const api={compareShore,finite,fresh,cloudAt,snapshot,planning,startLocal};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MichiganAuroraLocal=api;
})(typeof window!=='undefined'?window:globalThis);
