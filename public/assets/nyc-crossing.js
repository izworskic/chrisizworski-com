(function(){
  const $=id=>document.getElementById(id);
  const money=c=>c==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
  const form=$('crossingForm'), results=$('results'), answer=$('answer'), status=$('trafficStatus');
  const pairA=$('pairA'), pairB=$('pairB'), pairResult=$('pairResult');
  const pairState={first:'queens-midtown',second:'queensboro'};
  let currentSnapshot=null, pairOptionsKey=null, revision=0, pending=false, dirty=false;
  const presets=$('presets'), settings=$('settings'), example=$('example');
  const choices={
    queens:['queens-midtown','queensboro'],
    brooklyn:['hugh-carey','brooklyn'],
    nj:['lincoln','gwb']
  };
  function choose(key){
    [pairState.first,pairState.second]=choices[key];
    if(currentSnapshot)renderPair(currentSnapshot);
    else if(pairOptionsKey){
      pairA.value=pairState.first;
      pairB.value=pairState.second;
      showPreset();
    }
  }
  function showPreset(){
    if(!presets)return;
    for(const button of presets.querySelectorAll('button')){
      const [a,b]=choices[button.dataset.pair];
      button.setAttribute('aria-pressed',String(pairState.first===a&&pairState.second===b));
    }
  }

  const escapeHtml=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function isTrafficEstimate(route){
    return route.baselineKind==='MAPBOX_TYPICAL_TRAFFIC';
  }
  function measuredSegment(route){
    const label=scopeLabel(route.etaScope);
    return isTrafficEstimate(route) ? label+' estimate' : label;
  }
  function scopeLabel(scope){
    return ({
      CROSSING_ONLY:'crossing',
      CROSSING_APPROACH:'crossing + approach',
      APPROACH_CORRIDOR:'approach corridor + crossing',
      APPROACH_SEGMENT:'approach segment'
    })[scope] || 'live segment';
  }

  function delayText(r){
    if(r.delayMinutes==null) return '';
    const d=Math.round(r.delayMinutes*10)/10;
    const reference=r.baselineKind==='NYCDOT_8_WEEK_HOURLY_AVG'?'8-wk avg':r.baselineKind==='MAPBOX_TYPICAL_TRAFFIC'?'typical':'usual';
    if(Math.abs(d)<0.5) return ' · about '+reference;
    return d>0 ? ' · +'+d+' min vs '+reference : ' · '+Math.abs(d)+' min faster than '+reference;
  }

  // Freshness is checked independently per 511NY source. A valid sign update
  // does not establish that roadway incidents were fetched successfully.
  const current511=stamp=>{
    const time=Date.parse(stamp||'');
    const age=Date.now()-time;
    return Number.isFinite(time)&&age>=-60000&&age<=20*60000;
  };

  function incidentStamp(info){
    if(current511(info?.eventsUpdatedAt)){
      const age=Math.max(0,Math.round((Date.now()-Date.parse(info.eventsUpdatedAt))/60000));
      return '511NY roadway advisories checked '+age+'m ago; coverage may be incomplete.';
    }
    return '511NY incident updates are not verified right now. Check <a href="https://511ny.org/" target="_blank" rel="noopener noreferrer">official 511NY conditions</a> for closures and road restrictions.';
  }

  function disruptionHtml(r,info){
    const d=r.disruption||{};
    const freshEvents=current511(info?.eventsUpdatedAt);
    const freshSigns=current511(info?.signsUpdatedAt);
    const eventItems=freshEvents&&Array.isArray(d.events)?d.events:[];
    const signItems=freshSigns&&Array.isArray(d.signs)?d.signs:[];
    // Empty incident lists are not an all-clear, and missing incident data
    // must not create eleven identical placeholder cards.
    if(!eventItems.length&&!signItems.length)return '';
    const events=eventItems.slice(0,2).map(e=>'<div class="detail">'+escapeHtml(e.category||'Incident')+': '+escapeHtml(e.description||e.code)+'</div>').join('');
    const signs=signItems.slice(0,1).map(s=>'<div class="detail vms">VMS: '+escapeHtml(s.message)+'</div>').join('');
    const labels=[];
    if(eventItems.length)labels.push(d.incidentCount+' nearby 511NY road advisor'+(d.incidentCount===1?'y':'ies'));
    if(signItems.length)labels.push(d.signCount+' active highway sign'+(d.signCount===1?'':'s'));
    return '<div class="disruption"><strong>'+labels.join(' · ')+'</strong>'+events+signs+'</div>';
  }

  function breakdown(c){
    if(!c||c.toll==null||c.total==null)return c?.supported===false
      ? 'Outside the verified rate dates.' : 'Full vehicle toll unavailable. Check the agency schedule.';
    if(c.entersZone===false)return money(c.toll)+' crossing only · zone excluded';
    return money(c.toll)+' toll + '+money(c.zoneBase??c.zone)+' zone'+(c.credit?' − '+money(c.credit)+' credit':'');
  }

  function assumptions(data,first){
    const query=data.query||{};
    const pay={'ny-ezpass':'NY E-ZPass','nj-ezpass':'NJ E-ZPass','other-ezpass':'Other E-ZPass',mail:'Tolls by Mail'};
    const vehicles={car:'Car',motorcycle:'Motorcycle','small-commercial':'Small commercial','small-truck':'Truck','large-truck':'Large truck',bus:'Bus'};
    const stamp=first.cost?.pricedAt;
    const clock=stamp?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date(stamp+'Z'))+' ET':null;
    return [vehicles[query.vehicle],pay[query.payment],query.destinationZone===false?'Crossing only':'First zone entry',
      clock,query.destinationZone!==false?first.cost?.periodLabel+' zone rate':null].filter(Boolean).map(escapeHtml).join(' · ');
  }

  // Crossing IDs come from the same API snapshot as the tolls and travel scope.
  // A/B selection changes the answer locally, without another provider request.
  function renderPair(data){
    if(!pairA||!pairB||!pairResult)return;
    const routes=Array.isArray(data?.routes)?data.routes:[];
    if(routes.length<2){
      pairResult.innerHTML='<p class="notice">Crossing comparison is unavailable. Refer to the published toll table and official 511NY conditions below.</p>';
      return;
    }
    const ids=routes.map(r=>r.id).join(',');
    if(ids!==pairOptionsKey){
      const options=routes.map(r=>'<option value="'+escapeHtml(r.id)+'">'+escapeHtml(r.name)+'</option>').join('');
      pairA.innerHTML=options;
      pairB.innerHTML=options;
      pairOptionsKey=ids;
    }
    if(!routes.some(r=>r.id===pairState.first))pairState.first=routes[0].id;
    if(!routes.some(r=>r.id===pairState.second))pairState.second=routes[1].id;
    pairA.value=pairState.first;
    pairB.value=pairState.second;
    showPreset();
    if(pairState.first===pairState.second){
      pairResult.innerHTML='<p class="notice">Choose two different crossings to compare the modeled charges and evidence.</p>';
      return;
    }
    const first=routes.find(r=>r.id===pairState.first);
    const second=routes.find(r=>r.id===pairState.second);
    const carCard=(r,heading)=>{
      const allowed=r.eligibility?.state==='ELIGIBLE';
      const time=r.etaState==='LIVE'&&Number.isFinite(r.etaMinutes)
        ? escapeHtml(r.etaMinutes)+' min · '+escapeHtml(measuredSegment(r))
        : 'Live measurement unavailable';
      const source=r.etaState==='LIVE'
        ? escapeHtml(r.trafficSourceName||'Live traffic source')+
          (r.approach?' · '+escapeHtml(r.approach):'')+
          (r.direction?' · '+escapeHtml(r.direction):'')+
          (r.reportedAt?' · '+escapeHtml(r.reportedAt):'')
        : escapeHtml(r.trafficPending||'No verified current segment time');
      const advisory=disruptionHtml(r,data.ny511);
      return '<article class="pair-card"><h3><span class="pair-kicker">'+heading+'</span>'+escapeHtml(r.name)+'</h3>'+
        '<p class="pair-charge">'+money(r.cost?.total)+'</p>'+
        '<p class="charge-math">'+breakdown(r.cost)+'</p><div class="evidence">'+
        (allowed?'':'<p class="notice">Vehicle: '+escapeHtml(r.eligibility?.state||'REVIEW')+' · '+escapeHtml(r.eligibility?.reason)+'</p>')+
        '<p class="pair-time">'+time+'</p>'+advisory+
        '<details><summary>Traffic source and vehicle check</summary><p class="detail">'+source+'</p>'+
        (allowed?'<p class="detail">Vehicle: ELIGIBLE · '+escapeHtml(r.eligibility.reason)+'</p>':'')+
        '<a href="https://511ny.org/" target="_blank" rel="noopener noreferrer">Check official 511NY map</a></details></div></article>';
    };
    const canCompare=first.eligibility?.state==='ELIGIBLE'&&second.eligibility?.state==='ELIGIBLE'&&
      Number.isFinite(first.cost?.total)&&Number.isFinite(second.cost?.total);
    let conclusion='Vehicle restrictions or missing road charges prevent a valid price comparison. Review both eligibility notices.';
    if(canCompare){
      const difference=first.cost.total-second.cost.total;
      conclusion=difference===0
        ? 'Both cost '+money(first.cost.total)+' for this comparison.'
        : escapeHtml(difference<0?first.name:second.name)+' saves '+money(Math.abs(difference))+'.';
    }
    const idsInPair=[first.id,second.id];
    const sameApproach=[['lincoln','holland','gwb'],['brooklyn','hugh-carey','manhattan','williamsburg'],['queensboro','queens-midtown']].some(group=>idsInPair.every(id=>group.includes(id)));
    if(canCompare&&!sameApproach)conclusion='Different corridors · '+conclusion;
    const context=!canCompare?'Check vehicle rules and toll schedules before choosing.'
      : data.query?.destinationZone===false
        ? 'Crossing tolls only. The route may still trigger a zone charge.'
      : idsInPair.includes('verrazzano')
        ? 'The Verrazzano ends in Brooklyn. Another crossing is needed for Manhattan and its toll is excluded.'
        : idsInPair.includes('gwb')||idsInPair.includes('rfk')
          ? 'Zone entry included on both trips. If you stay north of 60th via the bridge, check the crossing toll alone.'
          : 'Both trips include the first zone entry of the day.';
    pairResult.innerHTML='<div class="pair-verdict"><strong>'+conclusion+'</strong>'+
      '<p>'+assumptions(data,first)+' · <a href="#settings">Change trip</a></p></div>'+
      '<div class="pair-grid">'+carCard(first,'Option A')+carCard(second,'Option B')+'</div>'+
      '<p class="scope-note">'+context+' Different segment times cannot establish which route is fastest.</p>';
  }

  function renderDeparture(info){
    const target=$('departureIntelligence');
    if(!target)return;
    if(!info||info.state!=='AVAILABLE'||!Array.isArray(info.windows)||info.windows.length!==3){
      const reason=info?.reason||'Historical evidence is currently unavailable.';
      target.innerHTML='<p class="notice"><strong>Timing comparison not available.</strong> '+escapeHtml(reason)+
        ' This does not affect current tolls or measured traffic.</p>'+
        (info?.source?.latestObservationDate?'<p class="detail">Last archived day: '+escapeHtml(info.source.latestObservationDate)+'</p>':'');
      return;
    }
    const names={
      'queens-midtown':'Queens–Midtown Tunnel',
      'hugh-carey':'Hugh L. Carey Tunnel',
      'brooklyn':'Brooklyn Bridge approach corridor',
      'manhattan':'Manhattan Bridge approach corridor',
      'rfk':'RFK Manhattan approach segment',
      'verrazzano':'Verrazzano eastbound span'
    };
    const cards=info.windows.map(w=>{
      const lower=Number(w.lowerMinutes),upper=Number(w.upperMinutes),typical=Number(w.typicalMinutes);
      const title=w.inMinutes===0?'This hour':w.inMinutes===60?'+1 hour':'+2 hours';
      return '<article class="timing-window"><p class="timing-window-label">'+title+
        ' · '+escapeHtml(w.clockLabel)+' ET</p><p class="timing-median">'+typical.toFixed(1)+
        '<span>min typical</span></p><p class="detail">Historical daily-hourly range: '+
        lower.toFixed(1)+'–'+upper.toFixed(1)+' min</p><p class="detail">'+
        escapeHtml(w.trainingDays)+' distinct training days</p></article>';
    }).join('');
    const movement=info.historicallyLighterInMinutes==null
      ? 'No defensible advantage at one time over another.'
      : 'Historically lighter segment near +'+escapeHtml(info.historicallyLighterInMinutes)+
        ' minutes; not a travel recommendation.';
    const holdout=info.holdout||{};
    target.innerHTML='<p class="timing-selected">'+escapeHtml(names[info.crossingId]||info.crossingId)+
      ' · '+escapeHtml(scopeLabel(info.scope))+' · '+escapeHtml(info.direction)+'</p>'+
      '<div class="timing-grid">'+cards+'</div>'+
      '<p class="timing-conclusion"><strong>'+movement+'</strong> Current incidents can reverse this pattern.</p>'+
      '<p class="detail">Independent holdout: '+escapeHtml(holdout.observedHourRows)+
      ' observed date-hours, model MAE '+escapeHtml(holdout.maeMinutes)+
      ' min versus all-hour baseline '+escapeHtml(holdout.naiveMaeMinutes)+
      ' min. Historical range coverage '+Math.round(Number(holdout.intervalCoverage)*100)+
      '%. Archive through '+escapeHtml(info.source?.latestObservationDate||'unknown')+'.</p>'+
      '<p class="detail">'+escapeHtml(info.disclaimer||'Historical segment evidence only.')+'</p>';
  }

  function render(data){
    currentSnapshot=data;
    renderPair(data);
    renderDeparture(data.departure);
    const liveCount=data.routes.filter(r=>r.etaState==='LIVE').length;
    status.textContent=!liveCount||data.trafficState==='UNAVAILABLE'
      ? 'Live times unavailable'
      : 'Live conditions · '+liveCount+' crossings/segments';
    status.className='status '+(!liveCount||data.trafficState==='UNAVAILABLE'?'off':'live');

    if(example)example.hidden=true;
    if(presets)presets.hidden=false;
    if(pairResult)pairResult.style?.removeProperty('min-height');
    // Keep the coverage warning with the live evidence. An unrelated low toll
    // elsewhere in the city is never a recommendation for this pair.
    answer.innerHTML='<p>'+incidentStamp(data.ny511)+'</p>';

    results.innerHTML=data.routes.map(r=>{
      const eta=r.etaMinutes!=null
        ? '<span class="status live">'+r.etaMinutes+' min</span>'
        : '<span class="status off">Unavailable</span>';
      const speed=r.speedMph!=null?' · '+r.speedMph+' mph':'';
      const detail=r.etaMinutes!=null
        ? '<div class="detail">'+escapeHtml(r.direction||'Current direction')+' · '+measuredSegment(r)+speed+delayText(r)+'</div>'+
          '<div class="detail">'+escapeHtml(r.trafficSourceName||'Official traffic source')+(r.approach?' · '+escapeHtml(r.approach):'')+(r.reportedAt?' · '+escapeHtml(r.reportedAt):'')+'</div>'
        : '<div class="detail">'+escapeHtml(r.trafficPending||'No fresh official reading connected')+'</div>';
      return '<tr role="row"><td role="cell" headers="crossing-name"><div class="route-name">'+r.name+'</div><div class="detail">'+r.corridor+' · '+escapeHtml(r.cost.tollPeriodLabel)+'</div></td>'+
        '<td role="cell" headers="crossing-time"><span class="mobile-label" aria-hidden="true">Live crossing / corridor time</span>'+eta+detail+disruptionHtml(r,data.ny511)+'</td>'+
        '<td role="cell" headers="crossing-charge"><span class="mobile-label" aria-hidden="true">Total road charge</span><div class="cost">'+money(r.cost.total)+'</div><div class="detail">'+breakdown(r.cost)+'</div></td>'+
        '<td role="cell" headers="crossing-vehicle"><span class="mobile-label" aria-hidden="true">Vehicle check</span><span class="status '+(r.eligibility.state==='ELIGIBLE'?'live':'off')+'">'+r.eligibility.state+'</span><div class="detail">'+r.eligibility.reason+'</div></td>'+
        '<td role="cell" headers="crossing-camera"><span class="mobile-label" aria-hidden="true">Traffic / camera</span><a href="'+r.cameraUrl+'" target="_blank" rel="noopener">511NY ↗</a></td></tr>';
    }).join('');
  }

  function invalidate(){
    revision++;
    pending=false;
    dirty=true;
    currentSnapshot=null;
    if(pairResult){
      pairResult.style.minHeight=pairResult.offsetHeight+'px';
      pairResult.innerHTML='<p class="notice">Select Compare NYC crossings to update these prices.</p>';
    }
    if(example)example.hidden=true;
    status.textContent='Changes pending';
    status.className='status off';
    answer.innerHTML='';
    results.innerHTML='<tr role="row"><td role="cell" colspan="5">Apply your trip changes to refresh the comparison.</td></tr>';
  }

  async function load(){
    const request=++revision;
    pending=true;
    dirty=false;
    if(!currentSnapshot&&pairOptionsKey)pairResult.innerHTML='<p>Updating prices…</p>';

    const p=new URLSearchParams(new FormData(form));
    p.set('liveBucket',String(Math.floor(Date.now()/60000)));
    try{
      const res=await fetch('/api/nyc-crossing?'+p.toString(),{cache:'no-store'});
      if(!res.ok) throw new Error('decision service '+res.status);
      const data=await res.json();
      if(request!==revision)return;
      if(!Array.isArray(data.routes)||data.routes.length!==11)throw Error('incomplete comparison');
      render(data);
    }catch(e){
      if(request!==revision)return;
      currentSnapshot=null;
      if(presets)presets.hidden=true;
      if(example)example.hidden=false;
      if(pairResult)pairResult.style?.removeProperty('min-height');
      status.textContent='Unable to load decision service';
      status.className='status off';
      if(pairResult)pairResult.innerHTML='<p class="notice">We could not update your trip. The example below uses fixed rates. <a href="#nyc-toll-rates">Check the toll chart</a> or try again.</p>';
      results.innerHTML='<tr role="row"><td role="cell" colspan="5">Current live comparison unavailable. See the published toll table below.</td></tr>';
      answer.innerHTML='<h2>Live crossing comparison unavailable</h2><p>Check the official roadway feeds before driving. The published car toll guide remains available below.</p>';
      renderDeparture({state:'UNAVAILABLE',reason:'The comparison API is unavailable.'});
    }finally{
      if(request===revision)pending=false;
    }
  }

  if(settings)settings.hidden=false;
  if(presets){
    presets.addEventListener('click',e=>{
      const b=e.target.closest('button[data-pair]');
      if(b)choose(b.dataset.pair);
    });
    if(location.hash==='#from-nj')choose('nj');
    window.addEventListener('hashchange',()=>{if(location.hash==='#from-nj')choose('nj')});
  }
  form.addEventListener('input',e=>{
    if(e.target.name&&e.target.name!=='timingCrossing'&&!dirty)invalidate();
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    load();
    const target=e.submitter?.classList.contains('timing-refresh')?$('nyc-departure-timing'):$('crossing-pair');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start'});
  });
  if(pairA)pairA.addEventListener('change',()=>{
    pairState.first=pairA.value;
    if(currentSnapshot)renderPair(currentSnapshot);
    else showPreset();
  });
  if(pairB)pairB.addEventListener('change',()=>{
    pairState.second=pairB.value;
    if(currentSnapshot)renderPair(currentSnapshot);
    else showPreset();
  });
  load();
  setInterval(()=>{if(!document.hidden&&!pending&&!dirty)load()},60000);
})();
