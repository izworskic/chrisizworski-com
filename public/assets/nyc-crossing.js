(function(){
  const $=id=>document.getElementById(id);
  const money=c=>c==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
  const form=$('crossingForm'), results=$('results'), answer=$('answer'), status=$('trafficStatus');
  const pairA=$('pairA'), pairB=$('pairB'), pairResult=$('pairResult');
  const pairState={first:'queens-midtown',second:'queensboro'};
  let currentSnapshot=null, pairOptionsKey=null, revision=0, pending=false, dirty=false;
  const presets=$('presets'), settings=$('settings'), example=$('example');
  const editTrip=$('editTrip'), tripLabel=$('tripLabel'), more=$('more'), travelAt=$('travelAt');
  const tollOnly=()=>form.elements?.destinationZone.value==='false';
  const choices={
    queens:['queens-midtown','queensboro'],
    brooklyn:['hugh-carey','brooklyn'],
    nj:['lincoln','gwb']
  };
  function choose(key){
    [pairState.first,pairState.second]=choices[key];
    showPreset();
    if(currentSnapshot)renderPair(currentSnapshot);
    else if(pairOptionsKey){
      pairA.value=pairState.first;
      pairB.value=pairState.second;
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
    if(c.entersZone===false)return c.toll===0?'No crossing toll':'Crossing toll only';
    return ['<span>'+money(c.toll)+' toll</span>','<span>+ '+money(c.zoneBase??c.zone)+' zone</span>',
      c.credit?'<span>− '+money(c.credit)+' credit</span>':''].filter(Boolean).join(' ');
  }

  // Keep the complete server quote intact. Switching off the zone simply
  // displays its base toll. An incomplete vehicle quote stays incomplete.
  function tripView(data){
    if(!tollOnly())return data;
    return {...data,query:{...data.query,destinationZone:false},routes:data.routes.map(r=>{
      const c=r.cost;
      return {...r,cost:{...c,entersZone:false,zoneBase:0,zone:0,credit:0,
        total:Number.isFinite(c.total)?c.toll:null}};
    })};
  }

  function tripText(data,includeTime=false){
    const {payment,vehicle,travelAt:stamp}=data.query||{};
    const pay={'ny-ezpass':'NY E-ZPass','nj-ezpass':'NJ E-ZPass','other-ezpass':'Other E-ZPass',mail:'Tolls by Mail'};
    const vehicles={car:'Car',motorcycle:'Motorcycle','small-commercial':'Small commercial','small-truck':'Truck','large-truck':'Large truck',bus:'Bus'};
    // The API supplies a New York wall clock without an offset.
    const date=stamp?new Date(stamp+'Z'):null;
    const planned=Boolean(travelAt?.value);
    const clock=date&&Number.isFinite(date.getTime())?date.toLocaleString('en-US',{
      ...(planned?{month:'short',day:'numeric',year:'numeric'}:{}),hour:'numeric',minute:'2-digit',timeZone:'UTC'
    })+' ET':'';
    return [vehicles[vehicle],pay[payment],planned?clock:includeTime?'Now '+clock:'Now'].filter(Boolean).join(' · ');
  }

  function reportTime(stamp){
    if(!stamp)return '';
    if(!/(Z|[+-]\d\d:\d\d)$/.test(stamp))return stamp;
    const d=new Date(stamp);
    return Number.isFinite(d.getTime())?d.toLocaleString('en-US',{
      timeZone:'America/New_York',hour:'numeric',minute:'2-digit',month:'short',day:'numeric'
    })+' ET':stamp;
  }

  const hasTime=r=>r.etaState==='LIVE'&&Number.isFinite(r.etaMinutes)&&r.etaMinutes>0;
  function trafficHtml(r){
    if(!hasTime(r))return '<span class="unknown">Live measurement unavailable</span>';
    const normal=Number.isFinite(r.baselineMinutes)&&r.baselineMinutes>0;
    const delta=normal&&Number.isFinite(r.delayMinutes)?r.delayMinutes:null;
    const trend=delta==null?'':Math.abs(delta)<0.5?'About usual':
      Math.abs(Math.round(delta*10)/10)+' min '+(delta>0?'slower':'faster')+' than usual';
    return '<span class="minutes">'+escapeHtml(r.etaMinutes)+' min</span> · '+escapeHtml(measuredSegment(r))+
      (trend?'<span class="trend'+(delta>=0.5?' slow':'')+'">'+trend+'</span>':'');
  }

  function rampNote(ids){
    if(ids.includes('verrazzano'))return 'The Verrazzano ends in Brooklyn. The toll for a second crossing to Manhattan is extra.';
    if(ids.includes('queensboro')&&ids.includes('queens-midtown'))
      return 'Queensboro’s upper level exits at 62nd Street. Stay north of the zone and you skip the zone fee. The Midtown Tunnel to the FDR uses local streets and counts as an entry.';
    if(ids.includes('hugh-carey')&&ids.includes('brooklyn'))
      return 'Brooklyn Bridge to the FDR northbound skips the zone fee. Southbound via Pearl Street counts as an entry. From the Carey Tunnel, West Street is excluded and Trinity Place counts.';
    if(ids.includes('gwb')||ids.includes('rfk'))
      return (ids.includes('gwb')?'The GWB':'The RFK')+' lands north of the zone. Include the fee if you continue onto local streets at or below 60th.'+
        (ids.includes('holland')||ids.includes('lincoln')?' The tunnels to the West Side Highway use local streets.':'');
    return 'Local streets at or below 60th Street count as a zone entry. Some direct highway connections are excluded.';
  }

  // Restore disclosures and keyboard focus when a background refresh replaces rows.
  function replaceContent(root,markup){
    const opened=Array.from(root.querySelectorAll?.('details[open]')||[],el=>el.id);
    const focus=root.contains?.(document.activeElement)?document.activeElement.id:'';
    root.innerHTML=markup;
    for(const id of opened)if(id&&$(id))$(id).open=true;
    if(focus)$(focus)?.focus({preventScroll:true});
  }

  // Crossing IDs come from the same API snapshot as the tolls and travel scope.
  // A/B selection changes the answer locally, without another provider request.
  function renderPair(snapshot){
    if(!pairA||!pairB||!pairResult)return;
    const data=tripView(snapshot);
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
      pairResult.innerHTML='<p class="notice">Pick a different second crossing to compare tolls and traffic.</p>';
      return;
    }
    const first=routes.find(r=>r.id===pairState.first);
    const second=routes.find(r=>r.id===pairState.second);
    const carCard=(r,heading)=>{
      const allowed=r.eligibility?.state==='ELIGIBLE';
      const id=escapeHtml(r.id);
      const name=escapeHtml(r.name);
      const source=hasTime(r)
        ? [r.trafficSourceName||'Live traffic source',r.approach,r.direction,reportTime(r.reportedAt),
           Number.isFinite(r.baselineMinutes)&&r.baselineMinutes>0?
             'Usual '+r.baselineMinutes+' min ('+(isTrafficEstimate(r)?'Mapbox typical traffic':r.baselineKind==='NYCDOT_8_WEEK_HOURLY_AVG'?'8-week average':'agency reference')+')':''
          ].filter(Boolean).map(escapeHtml).join(' · ')
        : 'No current time could be verified for this stretch. Check 511NY before leaving.';
      const advisory=disruptionHtml(r,data.ny511);
      return '<article class="pair-card" aria-label="'+heading+'"><h3 aria-label="'+name+'">'+name.replace(/^Ed Koch /,'')+'</h3>'+
        '<p class="pair-charge">'+money(r.cost?.total)+'</p>'+
        '<p class="charge-math">'+breakdown(r.cost)+'</p>'+
        '<div class="time-block"><span class="kicker">Traffic now</span><p class="pair-time">'+trafficHtml(r)+'</p></div>'+
        '<div class="evidence">'+
        (allowed?'':'<p class="notice">Vehicle: '+escapeHtml(r.eligibility?.state||'REVIEW')+' · '+escapeHtml(r.eligibility?.reason)+'</p>')+
        advisory+'<details id="source-'+id+'"><summary id="read-'+id+'">Trip details</summary><p class="detail">'+source+'</p>'+
        '<p class="detail">'+escapeHtml(r.corridor)+' · '+escapeHtml(r.cost?.tollPeriodLabel)+'</p>'+
        (allowed?'<p class="detail">Check posted restrictions along your entire route.</p>':'')+
        '<a id="map-'+id+'" href="https://511ny.org/" target="_blank" rel="noopener noreferrer">Open 511NY map</a></details></div></article>';
    };
    const canCompare=first.eligibility?.state==='ELIGIBLE'&&second.eligibility?.state==='ELIGIBLE'&&
      Number.isFinite(first.cost?.total)&&Number.isFinite(second.cost?.total);
    let conclusion='Vehicle restrictions or missing tolls prevent a valid price comparison.';
    if(canCompare){
      const difference=first.cost.total-second.cost.total;
      conclusion=difference===0
        ? 'Both crossings cost '+money(first.cost.total)+'.'
        : escapeHtml(difference<0?first.name:second.name).replace(/^Ed Koch /,'')+' saves '+money(Math.abs(difference))+'.';
    }
    const idsInPair=[first.id,second.id];
    const sameApproach=[['lincoln','holland','gwb'],['brooklyn','hugh-carey','manhattan','williamsburg'],['queensboro','queens-midtown']].some(group=>idsInPair.every(id=>group.includes(id)));
    if(canCompare&&!sameApproach)conclusion='Different corridors · '+conclusion;
    const zone=data.query?.destinationZone!==false;
    const scope=zone?(first.cost.periodLabel||'')+' zone fee on both trips':'Zone fee excluded on both trips';
    const note=data.query?.vehicle==='car'
      ? zone?'Already paid the zone fee today? Choose “Crossing toll only.” ':''
      : zone?'':'The zone fee may still apply. ';
    replaceContent(pairResult,'<div class="pair-verdict'+(canCompare?'':' caution')+'"><div><strong>'+conclusion+'</strong>'+
      '<p>'+escapeHtml(scope)+'</p></div></div>'+
      '<div class="pair-grid">'+carCard(first,'Option A')+carCard(second,'Option B')+'</div>'+
      '<p class="scope-note">'+(travelAt?.value?'<strong>Only tolls use your selected time.</strong> ':'')+
      'These times cover only part of the drive and cannot establish which route is fastest.</p>'+
      '<p class="ramp-note"><strong>Does the exit count?</strong> '+rampNote(idsInPair)+' '+note+
      ' <a id="ramp-info" href="#nyc-bridge-toll-guide">Check ramps</a></p>');
  }

  function renderDeparture(info){
    const target=$('departureIntelligence');
    if(!target)return;
    if(!info||info.state!=='AVAILABLE'||!Array.isArray(info.windows)||info.windows.length!==3){
      target.innerHTML='<p class="detail">There isn’t enough verified history to suggest a departure time. <a href="#crossing-pair">Check traffic now</a>.</p>'+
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
    if(tripLabel)tripLabel.textContent=tripText(data);
    renderPair(data);
    renderDeparture(data.departure);
    const liveCount=data.routes.filter(hasTime).length;
    status.textContent=!liveCount||data.trafficState==='UNAVAILABLE'
      ? 'Live times unavailable'
      : 'Live conditions · '+liveCount+' crossings/segments';
    status.className='status '+(!liveCount||data.trafficState==='UNAVAILABLE'?'off':'live');

    if(example)example.hidden=true;
    if(more)more.hidden=false;
    // Keep the coverage warning with the live evidence. An unrelated low toll
    // elsewhere in the city is never a recommendation for this pair.
    answer.innerHTML='<p>'+incidentStamp(data.ny511)+'</p>';

    renderTable(tripView(data));
  }

  function renderTable(data){
    const warnings=data.routes.some(r=>r.eligibility.state!=='ELIGIBLE');
    if($('crossing-vehicle'))$('crossing-vehicle').hidden=!warnings;
    if($('tableTrip'))$('tableTrip').textContent=tripText(data,true)+(data.query?.destinationZone===false?' · Tolls only':' · First zone entry');
    replaceContent(results,data.routes.map(r=>{
      const eta=hasTime(r)
        ? '<span class="status live">'+r.etaMinutes+' min</span>'
        : '<span class="status off">Unavailable</span>';
      const speed=r.speedMph!=null?' · '+r.speedMph+' mph':'';
      const detail=hasTime(r)
        ? '<div class="detail">'+escapeHtml(r.direction||'Current direction')+' · '+measuredSegment(r)+speed+delayText(r)+'</div>'+
          '<div class="detail">'+escapeHtml(r.trafficSourceName||'Official traffic source')+(r.approach?' · '+escapeHtml(r.approach):'')+(r.reportedAt?' · '+escapeHtml(reportTime(r.reportedAt)):'')+'</div>'
        : '<div class="detail">Check 511NY for current conditions.</div>';
      return '<tr role="row"><td role="cell" headers="crossing-name"><div class="route-name">'+escapeHtml(r.name)+'</div><div class="detail">'+escapeHtml(r.corridor)+(r.cost.tollPeriodLabel==='Facility toll'?'':' · '+escapeHtml(r.cost.tollPeriodLabel))+'</div></td>'+
        '<td role="cell" headers="crossing-time"><span class="mobile-label" aria-hidden="true">Live crossing / corridor time</span>'+eta+detail+disruptionHtml(r,data.ny511)+'</td>'+
        '<td role="cell" headers="crossing-charge"><span class="mobile-label" aria-hidden="true">Total road charge</span><div class="cost">'+money(r.cost.total)+'</div><div class="detail">'+breakdown(r.cost)+'</div></td>'+
        '<td role="cell" headers="crossing-vehicle"'+(warnings?'':' hidden')+'><span class="mobile-label" aria-hidden="true">Vehicle</span>'+
        (r.eligibility.state==='ELIGIBLE'?'Check signs':'<span class="status off">'+escapeHtml(r.eligibility.state)+'</span><div class="detail">'+escapeHtml(r.eligibility.reason)+'</div>')+'</td>'+
        '<td role="cell" headers="crossing-camera"><span class="mobile-label" aria-hidden="true">Road map</span><a id="road-'+escapeHtml(r.id)+'" href="'+escapeHtml(r.cameraUrl)+'" target="_blank" rel="noopener">511NY ↗</a></td></tr>';
    }).join(''));
  }

  function invalidate(){
    revision++;
    pending=false;
    dirty=true;
    currentSnapshot=null;
    if(pairResult){
      pairResult.innerHTML='<p class="notice">Open Edit trip and select Compare NYC crossings to update your prices.</p>';
    }
    if(example)example.hidden=true;
    if(tripLabel)tripLabel.textContent='Apply your trip changes';
    if($('tableTrip'))$('tableTrip').textContent='';
    status.textContent='Changes pending';
    status.className='status off';
    answer.innerHTML='';
    results.innerHTML='<tr role="row"><td role="cell" colspan="5">Apply your trip changes to refresh the comparison.</td></tr>';
  }

  async function load(){
    const request=++revision;
    pending=true;
    dirty=false;
    if(!currentSnapshot&&tripLabel)tripLabel.textContent='Updating trip…';
    if(!currentSnapshot&&pairResult)pairResult.innerHTML='<p role="status">Checking tolls and traffic…</p>';

    const p=new URLSearchParams(new FormData(form));
    // Get all charge components once. Origin and zone switches stay local.
    p.set('destinationZone','true');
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
      if(more)more.hidden=true;
      if(tripLabel)tripLabel.textContent='Retry or edit your trip';
      if($('tableTrip'))$('tableTrip').textContent='';
      if(example)example.hidden=false;
      status.textContent='Unable to load decision service';
      status.className='status off';
      if(pairResult)pairResult.innerHTML='<p class="notice">We could not update your trip. The example below uses fixed rates. <a href="#nyc-toll-rates">Check the toll chart</a> or <button type="submit">try again</button>.</p>';
      results.innerHTML='<tr role="row"><td role="cell" colspan="5">Current live comparison unavailable. See the published toll table below.</td></tr>';
      answer.innerHTML='<h2>Live crossing comparison unavailable</h2><p>Check the official roadway feeds before driving. The published car toll guide remains available below.</p>';
      renderDeparture({state:'UNAVAILABLE',reason:'The comparison API is unavailable.'});
    }finally{
      if(request===revision)pending=false;
    }
  }

  let announceResult=()=>{};
  if(settings)settings.hidden=false;
  if(presets){
    presets.addEventListener('click',e=>{
      const b=e.target.closest('button[data-pair]');
      if(!b)return;
      choose(b.dataset.pair);
      // Bookmark a starting area without carrying dates, vehicle or payment.
      if(location.protocol!=='file:')history.replaceState(history.state,'','#'+b.id);
    });
    function fromLink(){
      const key=location.hash.match(/^#from-(queens|brooklyn|nj)$/)?.[1];
      if(key)choose(key);
    }
    fromLink();
    window.addEventListener('hashchange',fromLink);
  }
  form.addEventListener('input',e=>{
    if(e.target.name==='destinationZone'){
      if(currentSnapshot){
        renderPair(currentSnapshot);
        renderTable(tripView(currentSnapshot));
      }
      return;
    }
    if(e.target.name&&e.target.name!=='timingCrossing'&&!dirty)invalidate();
  });
  $('priceNow')?.addEventListener('click',()=>{
    // Programmatic changes do not dispatch the input event.
    travelAt.value='';
    invalidate();
    form.requestSubmit();
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(editTrip)editTrip.open=false;
    load().then(announceResult);
    const target=e.submitter?.classList.contains('timing-refresh')?$('nyc-departure-timing'):$('crossing-pair');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start'});
  });
  if(presets){
    // Announce user-initiated changes without re-reading the entire table each minute.
    const note=document.createElement('span');
    note.className='screen-reader';
    note.setAttribute('role','status');
    form.append(note);
    announceResult=()=>{note.textContent=pairResult.querySelector('.pair-verdict,.notice')?.innerText||'';};
    presets.addEventListener('click',announceResult);
    form.addEventListener('change',announceResult);
  }
  function clearOrigin(){
    if(presets&&location.protocol!=='file:'&&location.hash.startsWith('#from-')){
      history.replaceState(history.state,'',location.pathname+location.search);
    }
  }
  if(pairA)pairA.addEventListener('change',()=>{
    clearOrigin();
    pairState.first=pairA.value;
    if(currentSnapshot)renderPair(currentSnapshot);
    else showPreset();
  });
  if(pairB)pairB.addEventListener('change',()=>{
    clearOrigin();
    pairState.second=pairB.value;
    if(currentSnapshot)renderPair(currentSnapshot);
    else showPreset();
  });
  load();
  setInterval(()=>{if(!document.hidden&&!pending&&!dirty)load()},60000);
})();
