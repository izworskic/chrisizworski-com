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
  // Use the map's Eastern clocks and daylight model. A fixed appointment
  // never supplies a drive estimate or proves that a seasonal road is open.
  const places={
    town:{lat:46.4309,lon:-86.6194}, wagner:{lat:46.387663,lon:-86.646554},
    miners:{lat:46.4746,lon:-86.5315}, chapel:{lat:46.528877,lon:-86.44429}
  };
  const names=ids=>ids.map(k=>k[0].toUpperCase()+k.slice(1)+' Falls').join(' then ');
  const formatTime=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'});
  const clock=ms=>formatTime.format(ms);
  function byTime({day,leave,back,minutes,style},sun,roads){
    const hold=(note,season='')=>({ids:[],note,season});
    if(!sun||!roads)return hold('The road or daylight check is unavailable. Use the duration planner and check access separately.');
    if(!roads.month(day)||!leave||!back)return hold('Enter a date, a departure and the time you need to be back in town.');
    const start=sun.easternStart(day,leave),end=sun.easternStart(day,back);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||leave>=back){
      return hold('Choose a return after you leave, on the same day in Munising.');
    }
    const checking=minutes===null;
    if(!checking&&(!Number.isInteger(minutes)||minutes<1||minutes>=1440)){
      return hold('Set aside minutes for the round trip, parking and breaks. Check the drive for the suggested stops.');
    }
    if(style!=='auto'&&!Object.hasOwn(choices,style))return hold('Choose a walk.');
    const auto=style==='auto',many=roads.policy('miners-falls',day).allow;
    const warning=many?'Check the actual round trip in Maps.':
      'Check the small Wagner lot. This planner limits Miners and Chapel drives to June through September.';
    const options=auto?['pair','forest','short']:[style];
    let reason;
    for(const mode of options){
      const ids=choices[mode];
      const gated=ids.find(k=>k!=='wagner'&&!roads.policy(k+'-falls',day).allow);
      if(gated){
        if(auto)continue;
        return hold('Leave this drive off the timed plan. Try the short walk at Wagner.',roads.policy(gated+'-falls',day).note);
      }
      const cost=ids.reduce((sum,k)=>sum+durations[k],0);
      const windows=['town',...ids].map(k=>sun.solarWindow(day,places[k]));
      const light=sun.daylightFit(start,windows,checking?cost:minutes+cost);
      if(light.status==='UNAVAILABLE')return hold('Daylight is unavailable for this date. Choose another day.');
      const limit=Math.min(light.latest,end);
      const slack=Math.floor((limit-light.finish)/60000);
      const bound=light.latest<end?'the daylight cutoff at '+clock(light.latest):'your '+clock(end)+' return';
      if(light.status==='EARLY'){
        reason=hold('Start at '+clock(light.earliest)+' or later to allow for daylight.',warning);
        continue;
      }
      // With no driving estimate show a ceiling, never a return or a saved itinerary.
      if(checking){
        if(slack<=0){
          reason=hold('Allow more time. The walk leaves no room for the round trip before '+bound+'.',warning);
          continue;
        }
        return {...hold(names(ids)+' · Up to '+slack+' min for both drives, parking and breaks.',
          'Check the route, then enter your own minutes above. '+(light.latest<end?'Daylight limits the trip to '+clock(limit)+'. ':'')+
          (many?'Allow for a full lot.':warning)),checkIds:ids,allowance:slack};
      }
      if(slack<0){
        const hint=auto||mode==='short'?'Choose another start or allow more time.':'Try Best fit for a shorter walk.';
        reason=hold((auto?'Even Wagner Falls':'This walk')+' needs '+(-slack)+(slack===-1?' more minute':' more minutes')+' before '+bound+'. '+hint,warning);
        continue;
      }
      const note=names(ids)+
        (slack?' · '+slack+' min to spare':' · No time to spare')+(light.latest<end?' before the daylight cutoff.':'.');
      const detail=cost+' min at the falls + '+minutes+' min for driving, parking and breaks. '+
        (slack?'Leave by '+clock(start+slack*60000)+' to meet '+bound+'.':'Allow extra time before counting on this plan.')+' '+warning;
      return {ids,mode,cost,note,season:detail,start,finish:light.finish,end,slack,limit};
    }
    return reason||hold('Check road access before planning a drive.');
  }
  if(typeof module!=='undefined')module.exports={plan,byTime,snow,outlook,interpret,dayAt};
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
  function setTiming(timed){
    el('duration').setAttribute('aria-pressed',String(!timed));
    el('timed').setAttribute('aria-pressed',String(timed));
    form.classList.toggle('mu-timed',timed);
    for(const key of ['leave','back','minutes','total','reserve']){
      const off=['total','reserve'].includes(key)?timed:!timed;
      el(key).disabled=off;
      el(key).parentElement.hidden=off;
    }
    el('how').hidden=!timed;
    render();
  }
  el('duration')?.addEventListener('click',()=>setTiming(false));
  el('timed')?.addEventListener('click',()=>setTiming(true));
  function render(){
    const day=el('day').value;
    const total=+el('total').value, reserve=+el('reserve').value;
    const timed=form.classList.contains('mu-timed'),style=el('style').value;
    const estimate=walk=>byTime({day,style:walk,leave:el('leave').value,back:el('back').value,minutes:el('minutes').value===''&&!el('minutes').validity.badInput?null:el('minutes').valueAsNumber},
      window.UPWaterfallDaylight,window.UPTripAccess);
    const r=timed?estimate(style):plan(day,total,reserve,style);
    if(el('times')){
      el('times').hidden=!timed||!r.ids.length;
      for(const key of ['start','finish','end'])el(key).textContent=Number.isFinite(r[key])?clock(r[key]):'';
      const alt=timed&&!r.ids.length&&style!=='auto'?estimate('auto'):null;
      el('instead').hidden=!alt?.ids.length;
      el('instead').textContent=alt?.ids.length?'Try '+names(alt.ids)+' · back around '+clock(alt.finish):'';
    }
    el('save').textContent=timed?'Open stops and date in my day →':'Open in my waterfall day →';
    const id=r.ids.join(',');
    el('season').textContent=r.season||'';
    el('save').hidden=!id;
    if(id){
      const q=new URLSearchParams({falls:r.ids.map(k=>k+'-falls').join(','),day});
      el('save').href='/upper-peninsula-waterfalls/?'+q+'#shortlist';
    }else el('save').removeAttribute('href');
    el('result').textContent=r.note || names(r.ids)+
      ' · '+r.cost+' min on site + '+reserve+' min set aside = '+(r.cost+reserve)+' of '+total+' min.';
    const trip=window.UPTripAccess;
    if(trip){
      const route=trip.muTrip(r.ids,day,timed);
      const preview=r.checkIds?trip.muTrip(r.checkIds,day,true):'';
      trip.update(el('check-drive'),preview);
      trip.update(el('drive'),route);
      el('drive-note').hidden=!(route||preview);
      const circuit=timed||r.ids.length===2;
      el('drive').textContent=circuit?'Open round trip in Google Maps ↗':'Directions to parking ↗';
      const caution=trip.policy((r.checkIds||r.ids).at(-1)+'-falls',day).note;
      el('drive-note').textContent=(route||preview)?(circuit?'Round trip from central Munising. Set your actual start and return in Maps. ':'')+caution:'';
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
    el('preview').hidden=timed||!!id;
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
  el('instead')?.addEventListener('click',()=>{
    el('style').value='auto';
    render();
    el('result').focus();
  });
  // Keep the visitor's clock inputs on this device when comparing spring dates.
  document.getElementById('spring-bars')?.addEventListener('click',event=>{
    const link=event.target.closest('a[href]');
    if(!form.classList.contains('mu-timed')||!link||event.button!==0||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey)return;
    const into=new URL(link.href);
    if(into.pathname!=='/upper-peninsula-waterfalls/munising-falls/'||!into.searchParams.has('day'))return;
    event.preventDefault();
    el('day').value=into.searchParams.get('day');
    el('day').dispatchEvent(new Event('change',{bubbles:true}));
    el('day').focus({preventScroll:true});
    document.getElementById('walks').scrollIntoView({block:'start'});
  });
  if(el('timed'))setTiming(params.get('timing')==='return');
  else render();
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
