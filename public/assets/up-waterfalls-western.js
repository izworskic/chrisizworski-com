/* Western U.P. visitor decisions. Access evidence governs the plan, independently of river data. */
(function(){
  'use strict';
  const areas = {
    bond:{station:'04033000', series:'c192c7725cb54446976fedc56bc0e967', zone:'America/Detroit', snow:[79411,'PAULDING',46.3976,-89.1794], town:'Paulding'},
    porkies:{station:'04032150',series:'89364c6bc8274b6ba599b66e9890b152',zone:'America/Detroit'},
    black:{station:'04031000',series:'5f39d03a885e42ca86e9fe014fbc7ff4',zone:'America/Chicago',snow:[10164,'IRONWOOD',46.4656,-90.1892],town:'Ironwood'}
  };
  const walks = {
    bond:['bond',60],nawadaha:['porkies',75],manido:['porkies',100],manabezho:['porkies',90],
    'great-conglomerate':['black',90],gorge:['black',50],potawatomi:['black',45],rainbow:['black',90],sandstone:['black',60]
  };
  const limits=[30,45,50,60,75,90,100,120,180,300];
  function isDay(day){
    return typeof day==='string' && !day.startsWith('0000-') && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
      new Date(day).toISOString().slice(0,10)===day;
  }
  const dateAt=(zone,now)=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(now);
  function decision(id,day,time,mode='single'){
    const stop=(title,note)=>({title,note,ids:[]});
    if(!Object.hasOwn(walks,id)||!isDay(day)||!limits.includes(time)||!['single','all'].includes(mode)){
      return stop('Choose a valid day and time.','The arrival instructions above still apply.');
    }
    const [area,max]=walks[id];
    const m=Number(day.slice(5,7)),winter=m===12||m<=3;
    const sheet=(title,note,ids=[id])=>({title,note,ids:ids.map(x=>x+'-falls')});
    const tight=stop('Allow more time for this stop.','This guide allows up to '+max+' minutes at the falls. You set aside '+time+'. Driving is extra.');
    if(area==='bond'){
      if(m<5||m>10)return stop('Don’t count on driving to the boardwalk.',
        'The usual vehicle season runs from mid-May to mid-October. The hiking trail is open year-round, but no one monitors or clears snow and ice on the walk. Confirm legal parking before setting out.');
      if(time<max)return tight;
      if(m===5||m===10)return sheet('Call about the gate before you go.',
        'The DNR gives a typical mid-'+(m===5?'May start':'October finish')+', weather permitting. If the lot is open, allow an hour for the six views. A closed gate changes the walk.');
      return sheet('Start from the main lot for the boardwalk.','Allow up to one hour for the six views. Confirm vehicle access first. The upper roadside approach involves steps.');
    }
    if(area==='porkies'){
      const approach=winter||m<=5?'Use County Road 519 from the Wakefield side. Check seasonal closures on South Boundary Road. ':'Follow County Road 519 to the Presque Isle River Scenic Site. ';
      if(mode==='all'){
        if(winter)return stop('Leave the full gorge circuit for another day.',approach+'Road access alone cannot tell you whether the river stairs and bridge are passable. Check the shorter Nawadaha approach.');
        if(time<180)return stop('Give the circuit a larger block of time.','This planner sets aside three hours for a roughly two-mile circuit with stairs and stops. That is a planning allowance. For one overlook, try Nawadaha.');
        return sheet('Three waterfalls, one place to park.',approach+'Allow three hours here. Confirm both river trails, the stairs and bridge before attempting a loop. If the route is interrupted, keep to open sections and return the way you came.',['nawadaha','manido','manabezho']);
      }
      if(winter&&id!=='nawadaha')return stop('Check the river trail before committing.',approach+'The park approach may be available while stairs are icy. Ask the park about the Nawadaha overlook instead.');
      if(time<max)return tight;
      return sheet(id==='nawadaha'?'Start behind the park contact booth.':'Use the Presque Isle day-use area.',approach+(id==='nawadaha'?'Check the gravel path to the overlook. The platform is accessible, but snow or repairs can change the approach.':'Confirm which sections of the river trail and stairways are open. Return on the same signed route if you cannot complete the circuit.'));
    }
    if(id==='sandstone')return stop('Leave Sandstone off the plan.','The Forest Service repair notice lists this trail as closed. Wait for a confirmed reopening. Great Conglomerate has its own approach.');
    if(mode==='all'){
      if(winter)return stop('Skip the multi-stop drive in winter.','Plowing varies by lot. Call the ranger district for a specific trailhead and check the stairs before choosing a stop.');
      if(time<300)return stop('Choose one trailhead instead.','Allow about 4 hours 35 minutes for walking and viewing. Allow five hours on site plus the drive between lots.');
      return sheet('Four stops to check along County Road 513.','From the south, check Great Conglomerate, Potawatomi and Gorge, then Rainbow. Skip Sandstone. Confirm each work zone before driving. Allow a separate driving budget.',['great-conglomerate','potawatomi','gorge','rainbow']);
    }
    if(time<max)return tight;
    if(winter)return stop('Check plowing at this particular lot.','The Forest Service describes year-round day use, but a closed campground gate and an unplowed waterfall lot are separate questions. Call before relying on this walk.');
    if(id!=='great-conglomerate')return sheet('Confirm the work zone before choosing this walk.','Use the day sheet to check the trail and platform notices. The May 2026 project notice cannot establish which views are available on your date. Call the ranger district before driving.');
    return sheet('Check the Great Conglomerate trailhead.','The May 2026 Forest Service notice flags the stairs and trail surface. Allow up to 90 minutes and check for newer restrictions.');
  }
  function snowReport(data,area,now){
    const station=areas[area]?.snow;
    if(!station||!Array.isArray(data?.rows)||!Array.isArray(data.dates)||data.dates.length!==2||
      typeof data.checked!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(data.checked))return null;
    const age=now-Date.parse(data.checked);
    if(!Number.isFinite(age)||age< -300000||age>86400000)return null;
    const hits=data.rows.filter(x=>x?.id===station[0]);
    const r=hits[0];
    if(hits.length!==1||r.name!==station[1]||!Number.isFinite(r.lat)||!Number.isFinite(r.lon)||
      Math.abs(r.lat-station[2])>.01||Math.abs(r.lon-station[3])>.01||!Array.isArray(r.days)||r.days.length!==2)return null;
    const today=dateAt(areas[area].zone,now);
    const yesterday=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
    for(const day of [today,yesterday]){
      const i=data.dates.indexOf(day);
      if(i<0||i!==data.dates.lastIndexOf(day)||!Array.isArray(r.days[i]))continue;
      const depth=r.days[i][0];
      if(depth==='T'||(Number.isFinite(depth)&&depth>=0&&depth<300))return {day,depth};
    }
    return null;
  }
  function field(area,reading,snow,today){
    const station=areas[area];
    const valid=reading?.status==='AVAILABLE'&&reading.series===station.series&&
      Number.isFinite(reading.value)&&reading.value>=0&&isDay(reading.day)&&
      [1,2,3].includes((Date.parse(today)-Date.parse(reading.day))/86400000)&&
      !reading.qualifier&&['Approved','Provisional'].includes(reading.approval);
    let river='No recent unflagged daily mean available.';
    if(valid)river=reading.day+' · '+reading.value+' cubic feet per second ('+reading.approval.toLowerCase()+').';
    else if(reading?.status==='STALE'&&isDay(reading.day))river='The '+reading.day+' reading is too old to use here.';
    else if(reading?.qualifier)river='A USGS qualification prevents a current comparison.';
    const change=reading?.prior;
    const compare=valid&&Number.isFinite(change?.percent)&&change.value>0&&
      Date.parse(reading.day)-Date.parse(change.day)===604800000;
    if(compare)river+=' '+(change.percent===0?'About even with':Math.abs(change.percent)+'% '+(change.percent>0?'above':'below'))+' the reading seven days earlier.';
    let ground='';
    if(station.snow)ground=snow?station.town+' snow depth on '+snow.day+' · '+(snow.depth==='T'?'trace':snow.depth+' in')+'.':'No recent snow depth at '+station.town+'.';
    const note=area==='bond'?'This gauge is above the reservoir. Changes here can’t tell you the release over Bond Falls.':
      area==='porkies'?'The Connorville gauge cannot tell you whether the river stairs are passable.':
      compare&&change.percent>0&&snow?.depth>0?'River discharge is up and there is snow in town. That combination does not establish snowmelt or clear access to the lots.':
      'The gauge is near Bessemer. Check plowing and repairs separately at each trailhead.';
    return {river,ground,note};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={decision,field,snowReport,dateAt,isDay};return;}
  const el=id=>document.getElementById('west-'+id);
  const form=el('form');
  if(!form)return;
  const id=form.dataset.stop;
  if(!Object.hasOwn(walks,id))return;
  const area=walks[id][0],site=areas[area],params=new URLSearchParams(location.search);
  const day=el('date'),time=el('time'),mode=el('mode');
  day.value=isDay(params.get('day'))?params.get('day'):dateAt(site.zone,Date.now());
  time.value=String(limits.includes(+params.get('minutes'))?+params.get('minutes'):walks[id][1]);
  function render(){
    const d=decision(id,day.value,+time.value,mode?.value);
    el('title').textContent=d.title;el('note').textContent=d.note;
    el('save').hidden=!d.ids.length;
    if(d.ids.length){
      el('save').href='/upper-peninsula-waterfalls/?'+new URLSearchParams({falls:d.ids.join(','),day:day.value})+'#shortlist';
      el('save').textContent=area==='black'?(d.ids.length>1?'Review four stops and restrictions →':'Review this stop and restrictions →'):d.ids.length>1?'See all '+d.ids.length+' stops in my day →':'Open in my waterfall day →';
    }else el('save').removeAttribute('href');
    for(const link of document.querySelectorAll('.west a[data-other]')){
      const u=new URL(link.href,location.href);
      if(isDay(day.value))u.searchParams.set('day',day.value);
      else u.searchParams.delete('day');
      u.searchParams.set('minutes',time.value);
      link.href=u.href;
    }
    for(const row of document.querySelectorAll('.west [data-window]')){
      const [m,start,end]=row.dataset.window.split('-').map(Number),date=Number(day.value.slice(8));
      if(m===Number(day.value.slice(5,7))&&date>=start&&date<=end)row.setAttribute('aria-current','date');
      else row.removeAttribute('aria-current');
    }
  }
  form.hidden=false;el('answer').hidden=false;
  form.addEventListener('change',render);form.addEventListener('input',render);
  form.addEventListener('submit',e=>{e.preventDefault();render();});
  window.addEventListener('pageshow',render);render();
  const photo=document.querySelector('.west figure img');
  if(photo){
    const failed=()=>photo.closest('figure').hidden=true;
    if(photo.complete&&!photo.naturalWidth)failed();
    photo.addEventListener('error',failed);
  }
  async function getSnow(){
    if(!site.snow)return null;
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),8500);
    try{
      const res=await fetch('/api/michigan-snow-depth',{credentials:'omit',signal:c.signal});
      return res.ok?snowReport(await res.json(),area,Date.now()):null;
    }catch{return null;}finally{clearTimeout(timer);}
  }
  const refresh=el('check');
  refresh.hidden=false;
  refresh.addEventListener('click',async()=>{
    refresh.disabled=true;
    el('live').textContent='Checking recent observations…';
    const today=dateAt(site.zone,Date.now());
    try{
      const [water,depth]=await Promise.allSettled([window.UPWaterfallDailyRiver?.forGuide('USGS-'+site.station,today),getSnow()]);
      const result=field(area,water.value,depth.value,today);
      el('live').textContent=[result.river,result.ground,result.note].filter(Boolean).join(' ');
    }catch{el('live').textContent='Readings unavailable. Use the station link below.';}
    finally{refresh.disabled=false;refresh.textContent='Refresh observations';}
  });
})();
