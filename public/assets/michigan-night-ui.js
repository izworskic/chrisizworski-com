(function () {
  'use strict';
  const sky=window.MichiganNight;
  if (!sky) return;
  const $=id=>document.getElementById(id);
  const labels={aurora:'Northern lights',meteors:'Meteors',moon:'Moon',stars:'Stars'};
  const targets=Object.keys(labels);
  const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',weekday:'short',month:'short',day:'numeric'});
  const range=r=>sky.local(r.start)+' – '+sky.local(r.end);
  const cloudText=n=>Number.isFinite(n)?Math.round(n)+'% clouds':'Clouds unknown';
  const moonText=r=>r.up?r.lit+'% lit · '+r.alt+'° '+r.az:'Moon below horizon';
  const kpText=r=>r.kp==null?'Kp unavailable':'Kp '+r.kp.toFixed(1)+' · local guide '+r.threshold;
  function record(action,target) {
    // Only fixed event names and observing goals. No location or free text.
    try { window.gtag?.('event','michigan_sky_'+action,{sky_target:target}); } catch { /* analytics off */ }
  }
  function link(id,target) {
    if (target==='aurora') return '/northern-lights-michigan/?region='+id;
    if (target==='moon') return '/full-moon/?place='+id;
    if (target==='meteors') return '/national-tools/meteor-shower/?region='+id;
    return '#dark-sky-filters';
  }
  function facts(r,target) {
    const cloud=cloudText(target==='meteors'?r.met?.cloud:r.cloud);
    let context='';
    if(target==='aurora')context=kpText(r)+' · ';
    if(target==='meteors')context=!r.met?'Meteor outlook unavailable · ':
      (r.met.showerName || (r.met.radiantAlt==null?'No major shower listed':'Shower active'))+' · ';
    return context+cloud+' · '+moonText(r);
  }

  // Show the whole night in order. A tap inspects the actual time interval,
  // not an interpolation between two available forecasts.
  function strip(host,plan,target,choice) {
    const list=host.querySelector('.ns-hours'),output=host.querySelector('output');
    const focused=list.contains(document.activeElement);
    const old=list.querySelector('[aria-pressed="true"]');
    const retain=host.dataset.view===plan?.id+'-'+target && old?.dataset.inspected==='yes' && old.dataset.time;
    host.dataset.view=plan?.id+'-'+target;
    list.replaceChildren();
    host.hidden=!plan?.rows?.length;
    if (host.hidden) return;
    const rows=plan.rows;
    const selected=rows.find(r=>String(r.start)===retain) || rows.find(r=>r.start===choice?.row.start) || rows[0];
    function inspect(button,r) {
      for(const child of list.children) child.setAttribute('aria-pressed',String(child===button));
      output.textContent=range(r)+' ET · '+facts(r,target);
    }
    for(const r of rows) {
      const b=document.createElement('button');
      const level=sky.option(r,target).level;
      const cloud=target==='meteors'?r.met?.cloud:r.cloud;
      b.type='button';
      b.dataset.time=r.start;
      b.dataset.level=level??'unknown';
      b.setAttribute('aria-label',range(r)+' Eastern. '+facts(r,target));
      const time=document.createElement('span'),bar=document.createElement('i'),amount=document.createElement('b');
      time.textContent=sky.local(r.start).replace(':00','').replace(' ','').toLowerCase();
      amount.textContent=Number.isFinite(cloud)?Math.round(cloud)+'%':'—';
      bar.style.setProperty('--cloud',Number.isFinite(cloud)?cloud+'%':'0%');
      b.append(time,bar,amount);
      if(String(r.start)===retain)b.dataset.inspected='yes';
      b.addEventListener('click',()=>{b.dataset.inspected='yes';inspect(b,r);record('hour',target);});
      list.append(b);
    }
    const active=list.children[rows.indexOf(selected)];
    inspect(active,selected);
    list.scrollLeft=Math.max(0,active.offsetLeft-(list.clientWidth-active.offsetWidth)/2);
    if (focused) active.focus({preventScroll:true});
  }

  // The specialist page owns forecast refresh, recovery, and its existing
  // share/calendar controls. Use the same local intervals as the field guide.
  window.MichiganAuroraHours=function(id,data) {
    const host=$('auroraHours');
    if (!host || !sky.isPlace(id)) return null;
    $('allNight').href='/michigan-dark-sky-field-guide/?region='+id+'&target=aurora';
    $('moonNight').href=link(id,'moon');
    $('meteorNight').href=link(id,'meteors');
    let p;
    try { p=sky.plan(id,Date.now(),data); } catch { host.hidden=true;return null; }
    const pick=sky.best(p,'aurora');
    strip(host,p,'aurora',pick);
    const row=pick?.row || p.rows.find(r=>r.kp!=null) || p.rows[0];
    if (row) {
      $('localMoonLabel').textContent='Local moon · '+sky.local((row.start+row.end)/2);
      $('selectedMoon').textContent=moonText(row);
    }
    return pick?.row || null;
  };

  if (!$('nightDesk')) return;
  const place=$('nightPlace'),away=$('nightAway'),arrival=$('nightArrival'),drive=$('nightDrive');
  const params=new URLSearchParams(location.search);
  let homeId=params.get('region'),target=params.get('target');
  let forecast=null,request=0,refreshing=false,selected=0,lookup=true;
  const showers=new Map(),pending=new Set();
  if (!target || !targets.includes(target)) target='all';
  if (!sky.isPlace(homeId)) {
    try {homeId=localStorage.getItem('aurora-region-v1');}catch{}
    if(!sky.isPlace(homeId))homeId='mackinaw-city';
  }
  for (const [id,[name]] of Object.entries(sky.places)) {
    place.add(new Option(name,id));away.add(new Option(name,id));
  }
  place.value=homeId;
  const plans=new Map();
  function at(id){
    const stamp=Math.floor(Date.now()/sky.minute);
    if(plans.get(id)?.stamp!==stamp)plans.set(id,{stamp,plan:sky.plan(id,Date.now(),forecast,showers.get(id))});
    return plans.get(id).plan;
  }
  function updateURL(){
    try{
      const url=new URL(location.href);
      url.searchParams.set('region',homeId);
      url.searchParams.set('target',target);
      history.replaceState(history.state,'',url);
    }catch{}
  }
  function readout(plan,goal) {
    const pick=sky.best(plan,goal);
    if(!pick) return {text:goal==='meteors'&&pending.has(plan.id)?'Checking meteors…':'Forecast incomplete',pick:null};
    return {text:pick.level>0?range(pick.row):pick.label,pick};
  }
  function comparison(){
    const result=$('nightResult');
    const goal=$('tripGoal').value;
    result.textContent='';
    $('nightVisit').hidden=true;
    if(!drive.open || !away.value || away.value===homeId)return;
    if(goal==='meteors')loadMeteor(away.value);
    const home=at(homeId),other=at(away.value);
    const from=Date.now()+Number(arrival.value)*sky.minute;
    const diff=sky.compare(home,other,goal,from);
    if(!diff){
      result.textContent=goal==='meteors'&&(pending.has(homeId)||pending.has(away.value))?'Checking both skies…':
        'No shared dark window with both forecasts after your arrival. Try another region or an earlier arrival.';
      return;
    }
    const study=diff.worth?'A better opportunity near '+other.name+'.':
      diff.localBest.level===0?'Neither forecast makes a strong case for a drive.':'The forecast favors trying from home first.';
    const strong=document.createElement('strong');strong.textContent=study;
    result.append(strong,document.createTextNode(range(diff)+' ET · '+labels[goal]));
    for(const [p,o] of [[home,diff.here],[other,diff.there]]){
      const line=document.createElement('span');
      line.textContent=p.name+' · '+cloudText(o.cloud)+' · '+o.label;
      result.append(line);
    }
    const note=document.createElement('span');
    note.textContent=diff.localBest.level>0?'Best at home · '+range(diff.localBest.row)+' ET':'No favorable hour at home in the available forecast.';
    result.append(note);
    const visit=$('nightVisit');
    visit.href='?region='+other.id+'&target='+goal+'#nightDesk';
    visit.textContent='See the night near '+other.name+' →';
    visit.hidden=false;
    if(selected){record('comparison',goal);selected=0;}
  }
  function render(){
    const p=at(homeId);
    const choices=Object.fromEntries(targets.map(k=>[k,readout(p,k)]));
    const strong=targets.find(k=>choices[k].pick?.level===2);
    const mixed=targets.find(k=>choices[k].pick?.level===1);
    const goal=target==='all'?(strong||mixed||'stars'):target;
    const best=choices[goal].pick;
    if(lookup && best && !refreshing && (target!=='all'||!pending.has(homeId))){
      record('lookup',goal);lookup=false;
    }
    for (const a of document.querySelectorAll('[data-tour]')) a.href=link(homeId,a.dataset.tour);
    $('nightWhen').textContent=p.span?dateLabel.format(p.span.start)+' · '+sky.local(p.span.start)+' to '+sky.local(p.span.end)+' ET':'Dark hours unavailable';
    for(const b of document.querySelectorAll('[data-night-target]')){
      const k=b.dataset.nightTarget;
      b.setAttribute('aria-pressed',String(k===target));
      if(k!=='all') b.querySelector('small').textContent=choices[k].text;
    }
    const title=$('nightAnswer'),reason=$('nightReason');
    if(!best){
      title.textContent=(refreshing || (goal==='meteors' && pending.has(homeId)))?'Checking the sky near '+p.name+'…':'No verified window for '+labels[goal].toLowerCase();
      reason.textContent='The time strip shows what is available. A missing forecast tells us nothing about visibility.';
    }else{
      const r=best.row;
      const tips={
        aurora:'Look low over a dark northern horizon. Check NOAA’s short-term oval before leaving.',
        moon:'Face '+r.az+'. The moon should be about '+r.alt+'° up midway through this window.',
        meteors:(r.met?.showerName?r.met.showerName+' are on the calendar. ':'')+'Look high across open sky, away from lights'+(r.up?' and the moon':'')+'.',
        stars:r.up && r.lit>=50?'The bright moon will hide fainter stars. Try looking away from it.':'Give your eyes time to adjust away from artificial lights.'
      };
      title.textContent=best.level===0?(target==='all'?'No strong viewing window yet':best.label):
        labels[goal]+' · '+range(r)+' ET';
      reason.textContent=best.level===0?
        (target==='all'?'Check again as forecasts change.':facts(r,goal)+'. Check again before heading out.'):
        (best.level===1?'A closer look from home may be enough. ':'')+tips[goal];
    }
    const detail=$('nightDetail');
    detail.href=link(homeId,goal);
    detail.textContent=({aurora:'See the regional aurora forecast',meteors:'See shower times and the radiant',moon:'See moonrise and the moon’s path',stars:'Explore 12 dark-sky sites'})[goal]+' →';
    strip($('nightStrip'),p,goal,best);
    $('nightSource').textContent='Eastern time · '+p.name+' reference point. '+
      (p.checked?'Aurora feed checked '+sky.local(Date.parse(p.checked))+'. ':'Aurora feed unavailable. ')+
      (p.meteorAt?'Meteor feed checked '+sky.local(Date.parse(p.meteorAt))+'.':pending.has(homeId)?'Checking meteor forecast…':'Meteor forecast unavailable.');
    $('nightRefresh').disabled=refreshing;
    if(!drive.open || !away.value) $('tripGoal').value=goal;
    comparison();
  }
  async function fetchSky(url) {
    try{
      const r=await fetch(url,{signal:AbortSignal.timeout(18000),headers:{Accept:'application/json'}});
      if(r.ok)return await r.json();
    }catch{}
    return null;
  }
  async function loadMeteor(id){
    if (!id || showers.has(id) || pending.has(id)) return;
    const key=request;
    pending.add(id);
    const [,lat,lon]=sky.places[id];
    const result=await fetchSky('/national-tools/meteor-shower/_api/live?lat='+lat+'&lon='+lon+'&radius=0');
    if(key!==request)return;
    pending.delete(id);
    showers.set(id,result);
    plans.delete(id);
    if(id===homeId || id===away.value)render();
  }
  async function refresh(){
    const key=++request;
    refreshing=true;pending.clear();showers.clear();plans.clear();
    loadMeteor(homeId);render();
    const data=await fetchSky('/api/aurora');
    if(key!==request)return;
    refreshing=false;
    forecast=data;plans.clear();render();
  }
  function choosePlace(){
    homeId=place.value;lookup=true;
    for(const o of away.options)o.disabled=o.value===homeId;
    if(away.value===homeId)away.value='';
    try{localStorage.setItem('aurora-region-v1',homeId);}catch{}
    updateURL();loadMeteor(homeId);render();record('region',target);
  }
  for(const button of document.querySelectorAll('[data-night-target]'))button.addEventListener('click',()=>{
    target=button.dataset.nightTarget;lookup=true;
    if(target!=='all')$('tripGoal').value=target;
    updateURL();render();record('target',target);
  });
  place.addEventListener('change',choosePlace);
  for(const el of [away,arrival,$('tripGoal')])el.addEventListener('change',()=>{selected=1;comparison();});
  drive.addEventListener('toggle',comparison);
  $('nightRefresh').addEventListener('click',refresh);
  $('nightDetail').addEventListener('click',()=>record('detail',target));
  $('nightOptions').hidden=false;
  away.querySelector('option[value="'+homeId+'"]').disabled=true;
  refresh();
  let checkedAt=Date.now();
  function recheck(){
    if(document.hidden)return;
    if(Date.now()-checkedAt>=10*sky.minute){
      checkedAt=Date.now();refresh();
    }else render();
  }
  document.addEventListener('visibilitychange',recheck);
  setInterval(recheck,sky.minute);
})();
