/* Munising, Michigan. Times are editorial upper bounds for planning at each stop.
   Weather never changes an access rule. No geolocation or third-party calls. */
(function () {
  'use strict';
  const zone = 'America/Detroit';
  const dayAt = time => new Intl.DateTimeFormat('sv-SE', {timeZone:zone}).format(time);
  const stamp = time => new Intl.DateTimeFormat('en-US', {timeZone:zone, month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}).format(time) + ' ET';
  const durations = {wagner:30, miners:80, chapel:150};
  const choices = {short:['wagner'], forest:['miners'], long:['chapel'], pair:['wagner','miners']};
  const totals = [60,120,240,480], reserves = [15,30,60,90,120,180,240];
  function plan(day,total,reserve,style){
    const t = Date.parse(day+'T12:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(t) || dayAt(t)!==day ||
        !totals.includes(total) || !reserves.includes(reserve) || reserve>=total ||
        (style!=='auto' && !Object.hasOwn(choices,style))){
      return {ids:[],note:'Choose a date and leave some of your time for the walk.'};
    }
    const budget = total-reserve, month = Number(day.slice(5,7));
    const winter = month<=3 || month===12;
    const season = winter
      ? 'Dec 1 – Mar 31 • Unplowed park roads close to cars. Leave Miners and Chapel for another trip. Check snow and parking at Wagner.'
      : [4,5,11].includes(month)
        ? 'Check first • Snow and mud can linger on park roads. Confirm the approach before counting on a regular trailhead.'
        : 'Check road and trail notices before you drive. Parking can fill early.';
    const mode = style==='auto' ? (winter || budget<80 ? 'short' : budget>=110 ? 'pair' : 'forest') : style;
    const ids = choices[mode];
    const cost = ids.reduce((sum,id)=>sum+durations[id],0);
    const warning = winter && mode!=='short' ? 'The usual parking lots are out of reach by car. Try the short walk instead.'
      : cost>budget ? 'Allow '+cost+' minutes on site. You have '+budget+'. Choose more time or a shorter walk.' : '';
    return {ids:warning?[]:ids,budget,cost,season,mode,note:warning};
  }
  const recent = (time,now,hours) => typeof time==='string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(time) &&
    now-Date.parse(time)>=-300000 && now-Date.parse(time)<=hours*3600000;
  function snow(data,now){
    if(!recent(data?.checked,now,24)||!Array.isArray(data.rows)||!Array.isArray(data.dates))return null;
    const match = data.rows.filter(r=>r?.id===10155 && r.name==='MUNISING' && Math.abs(r.lat-46.4121)<0.01 && Math.abs(r.lon+86.6625)<0.01);
    if(match.length!==1 || !Array.isArray(match[0].days) || match[0].days.length!==data.dates.length)return null;
    const today=dayAt(now);
    for(const day of [today,dayAt(Date.parse(today+'T12:00:00Z')-86400000)]){
      const i=data.dates.indexOf(day);
      if(i<0 || i!==data.dates.lastIndexOf(day))continue;
      const cell=match[0].days[i];
      if(!Array.isArray(cell))continue;
      const depth=cell[0];
      if(depth==='T'||(Number.isFinite(depth)&&depth>=0&&depth<300))return {day,depth};
    }
    return null;
  }
  function outlook(data,now){
    const west=data?.weather?.west;
    if(data?.ok!==true || !recent(data.generatedAt,now,3) || !recent(west?.updatedAt,now,12) ||
       !(Math.abs(west.lat-46.4237)<0.03 && Math.abs(west.lon+86.6238)<0.03) || !Array.isArray(west.periods))return null;
    const periods=west.periods.filter(p=>p && Date.parse(p.endTime)>now && Date.parse(p.startTime)<now+12*3600000);
    if(periods.length<2 || Date.parse(periods[0].startTime)>now+300000 ||
       !periods.every((p,i)=>p.temperatureUnit==='F' && Number.isFinite(p.temperature) &&
          p.temperature>=-70 && p.temperature<=125 && Date.parse(p.endTime)-Date.parse(p.startTime)===3600000 &&
          (!i||Date.parse(p.startTime)===Date.parse(periods[i-1].endTime))))return null;
    const temps=periods.map(p=>p.temperature);
    const wet=periods.map(p=>p.precipProbability).filter(p=>Number.isFinite(p)&&p>=0&&p<=100);
    const alerts=Array.isArray(data.alerts)? data.alerts.filter(a=>typeof a?.event==='string' && Date.parse(a.ends)>now).map(a=>a.event):[];
    return {low:Math.min(...temps),high:Math.max(...temps),end:periods.at(-1).endTime,issued:west.updatedAt,
      pop:wet.length===temps.length?Math.max(...wet):null,alerts:[...new Set(alerts)].slice(0,3)};
  }
  function interpret(s,w){
    const depth=s ? (s.depth==='T'?'Trace of snow':s.depth+' in of snow on the ground')+' at Munising station · '+s.day+'.' : 'Recent Munising snow depth unavailable.';
    let forecast='Hourly forecast unavailable. Check the National Weather Service before leaving.';
    let meaning='Snow at the station can differ from snow under the trees. There is no current flow reading here.';
    if(w){
      forecast=w.low+'–'+w.high+'°F through '+stamp(Date.parse(w.end))+'. '+(w.pop===null?'':'Highest hourly chance of precipitation '+w.pop+'%. ')+'NWS update '+stamp(Date.parse(w.issued))+'.';
      if(w.low<=32 && w.high>32)meaning='The forecast crosses freezing. Check for ice on the walk back, especially on shaded stairs.';
      else if(w.high<=32)meaning='Temperatures stay at or below freezing in this forecast. Look for ice on the boardwalk even if town reports little snow.';
      else if(s?.depth>0)meaning='Snow on the ground and temperatures above freezing make some melt possible. The river response is unknown.';
      else if(w.pop>=50)meaning='Allow extra time for wet steps and a muddy approach. The forecast cannot tell us how much water is going over the falls.';
      if(w.alerts.length)forecast+=' Area notices include '+w.alerts.join(', ')+'. Check coverage at NWS.';
    }
    return [depth,forecast,meaning];
  }
  if(typeof module!=='undefined')module.exports={plan,snow,outlook,interpret,dayAt};
  if(typeof document==='undefined')return;
  const el=id=>document.getElementById('mu-'+id);
  const form=el('form');
  if(!form)return;
  const params=new URLSearchParams(location.search);
  const today=dayAt(Date.now());
  const valid=plan(params.get('day'),120,30,'auto').ids.length;
  el('day').value=valid?params.get('day'):today;
  for(const [key,options] of [['total',totals],['reserve',reserves]]){
    if(options.includes(+params.get(key)))el(key).value=params.get(key);
  }
  let active=null;
  function render(){
    const day=el('day').value;
    const total=+el('total').value, reserve=+el('reserve').value;
    const r=plan(day,total,reserve,el('style').value);
    const id=r.ids.join(',');
    el('season').textContent=r.season||'';
    el('save').hidden=!id;
    if(id){
      const q=new URLSearchParams({falls:r.ids.map(k=>k+'-falls').join(','),day});
      el('save').href='/upper-peninsula-waterfalls/?'+q+'#shortlist';
    }else el('save').removeAttribute('href');
    el('result').textContent=r.note || r.ids.map(k=>k[0].toUpperCase()+k.slice(1)+' Falls').join(' then ')+
      ' · '+r.cost+' min on site + '+reserve+' min set aside = '+(r.cost+reserve)+' of '+total+' min.';
    const trip=window.UPTripAccess;
    if(trip){
      const route=trip.muTrip(r.ids,day);
      trip.update(el('drive'),route);
      el('drive-note').hidden=!route;
      const pair=r.ids.length===2;
      el('drive').textContent=pair?'Open round trip in Google Maps ↗':'Directions to parking ↗';
      const caution=trip.policy(r.ids.at(-1)+'-falls',day).note;
      el('drive-note').textContent=route?(pair?'From Munising to Wagner and Miners parking, then back to town. Set your actual start and return in Maps. ':'')+caution:'';
      for(const a of document.querySelectorAll('[data-guide]')){
        a.href='/upper-peninsula-waterfalls/'+a.dataset.guide+'-falls/'+(trip.month(day)?'?day='+day+'#visitor-parking':'');
      }
    }
    const check=el('access-check');
    check.hidden=!r.ids.some(k=>k!=='wagner')||!!trip?.muTrip(r.ids,day);
    if(active!==id){
      active=id;
      for(const item of document.querySelectorAll('[data-walk]'))item.hidden=!r.ids.includes(item.dataset.walk);
    }
    el('preview').hidden=!!id;
    el('weather-day').textContent=day===today?'For the next few hours in town':'Current conditions only. Check again on your travel date.';
  }
  form.hidden=false;
  form.addEventListener('input',render);
  form.addEventListener('change',render);
  form.addEventListener('submit',e=>{e.preventDefault();render();});
  window.addEventListener('pageshow',render);
  for(const img of document.querySelectorAll('.mu-photo img,.mu-intro figure img')){
    img.addEventListener('error',()=>{img.parentElement.hidden=true;});
    if(img.complete&&!img.naturalWidth)img.parentElement.hidden=true;
  }
  render();
  const button=el('refresh');
  async function refresh(){
    button.disabled=true;
    button.textContent='Checking…';
    const request=async url=>{
      const signal=new AbortController();
      const timer=setTimeout(()=>signal.abort(),6500);
      try{const res=await fetch(url,{signal:signal.signal,credentials:'omit'});return res.ok?await res.json():null;}
      catch{return null;}finally{clearTimeout(timer);}
    };
    try{
      const [a,b]=await Promise.all([request('/api/michigan-snow-depth'),request('/api/pictured-rocks-live')]);
      const now=Date.now();
      const parts=interpret(snow(a,now),outlook(b,now));
      ['snow','forecast','read'].forEach((k,i)=>{el(k).textContent=parts[i];});
    }finally{button.textContent='Refresh local report';button.disabled=false;}
  }
  button.hidden=false;
  button.addEventListener('click',refresh);
  refresh();
  let lastReport=Date.now();
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden && Date.now()-lastReport>30*60000 && !button.disabled){
      lastReport=Date.now();
      refresh();
    }
  });
})();
