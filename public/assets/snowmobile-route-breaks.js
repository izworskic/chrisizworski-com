(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const regionEl=$('route-break-region');
  const townEl=$('route-break-town');
  const corridorEl=$('route-break-corridor');
  const form=$('route-break-form');
  const submit=$('route-break-submit');
  const statusEl=$('route-break-status');
  const resultEl=$('route-break-result');
  if(!regionEl||!townEl||!corridorEl||!form||!resultEl)return;

  let townRows=[];
  let optionsRequestId=0;
  let checkRequestId=0;
  const endpointTowns=[
    {name:'Bruce Crossing',region:'keweenaw-copper-country'},
    {name:'Kenton',region:'keweenaw-copper-country'}
  ];

  function esc(value){
    return String(value==null?'':value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function dateLabel(value){
    if(!value)return 'date unavailable';
    const d=new Date(value);
    if(!Number.isFinite(d.getTime()))return 'date unavailable';
    return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}).format(d);
  }
  function checkedAt(value){
    if(!value)return 'time unavailable';
    const d=new Date(value);
    if(!Number.isFinite(d.getTime()))return 'time unavailable';
    return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(d);
  }
  function ageLabel(days,stale=false){
    if(days===null||days===undefined||days===''||!Number.isFinite(Number(days)))return 'age unavailable';
    const n=Number(days);
    if(stale&&n<=14)return 'more than 14 days old';
    if(n<1)return 'less than 1 day old';
    return n.toFixed(1)+' days old';
  }
  function link(url,label){
    if(!url)return '';
    return '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
  }
  function renderResult(data){
    const verdict=data&&data.verdict||'UNVERIFIED';
    const kind=verdict==='ROUTE_INTERRUPTED'?'interrupted':(verdict==='NO_LISTED_CLOSURE'?'none':'unverified');
    const title=data&&data.label||'UNVERIFIED — NO CURRENT VERDICT';
    const freshness=data&&data.freshness&&Array.isArray(data.freshness.sources)?data.freshness.sources:[];
    const sourceRows=freshness.map(s=>'<li><strong>'+esc(s.label)+'</strong>: '+esc(dateLabel(s.lastEditedAt))+' · '+esc(ageLabel(s.ageDays,s.stale))+(s.stale?' · stale':'')+'</li>').join('');
    const evidence=data&&data.evidence||{};
    let detail='';
    if(verdict==='ROUTE_INTERRUPTED'){
      detail+='<p><strong>DNR status:</strong> '+esc(evidence.status||'Temporarily closed')+'.</p>';
      detail+='<p><strong>DNR notice:</strong> published '+esc(dateLabel(evidence.noticePublishedAt))+'; feature-record comment '+esc(dateLabel(evidence.noticeDates&&evidence.noticeDates.lastDate))+'; record last edited '+esc(dateLabel(evidence.recordLastEditedAt))+' ('+esc(ageLabel(evidence.recordAgeDays))+').</p>';
    }
    if(verdict==='NO_LISTED_CLOSURE'){
      detail+='<p><strong>Match:</strong> '+esc(String(evidence.matchedClosureCount||0))+' matched closure records; '+esc(String(evidence.closureCandidateCount||0))+' DNR closure records checked against '+esc(String(evidence.routeSegmentCount||0))+' trail segments in the selected corridor.</p>';
    }
    let detour='';
    if(data&&data.detour&&Array.isArray(data.detour.trails)&&data.detour.trails.length){
      detour='<p class="route-break-detour"><strong>DNR-published reroute:</strong> '+esc(data.detour.trails.join(', '))+'. These trail numbers come from the DNR closure record. This checker does not draw or suggest an unofficial detour.</p>';
    }
    const verdictStatement=data&&data.verdictStatement?'<p class="route-break-verdict-statement">'+esc(data.verdictStatement)+'</p>':'';
    const caveat=data&&data.caveat?'<p class="route-break-caveat">'+esc(data.caveat)+'</p>':'';
    const sources=data&&data.sources||{};
    const links=[
      link(sources.notice,'DNR closure notice'),
      link(sources.map,'Official DNR reroute map'),
      link(sources.wherePage,'DNR trail map and closures'),
      link(sources.closureLayer,'DNR temporary-closure data'),
      link(sources.trailLayer,'DNR designated-trail data')
    ].filter(Boolean).join(' · ');
    const evidenceBlock=(sourceRows||links)?'<div class="route-break-evidence"><h4>Dated DNR evidence</h4>'+(sourceRows?'<ul>'+sourceRows+'</ul>':'<p>No dated source records were returned.</p>')+'<p class="small">Checked '+esc(checkedAt(data&&data.generatedAt))+'. Freshness limit: '+esc(String(data&&data.freshness&&data.freshness.thresholdDays||14))+' days; this is an internal downgrade rule, not a DNR update promise.</p><div class="route-break-links">'+links+'</div></div>':'';
    resultEl.className='route-break-result route-break-result--'+kind;
    resultEl.innerHTML='<h3>'+esc(title)+'</h3><p>'+esc(data&&data.message||'No current route verdict is available.')+'</p>'+verdictStatement+detail+detour+caveat+evidenceBlock;
    resultEl.hidden=false;
    resultEl.setAttribute('data-verdict',verdict);
  }
  function renderUnverified(message){
    renderResult({
      verdict:'UNVERIFIED',
      label:'UNVERIFIED — NO CURRENT VERDICT',
      message:message||'This town does not yet have a verified DNR corridor match. No closure conclusion is being made.',
      caveat:'Missing corridor coverage is not evidence that a trail has no closure.'
    });
  }
  function setStatus(message){if(statusEl)statusEl.textContent=message||'';}
  function invalidateCheck(){checkRequestId+=1;resultEl.hidden=true;}

  function populateTowns(){
    const region=regionEl.value;
    const rows=townRows.filter(t=>t.region===region).map(t=>({name:t.name,region:t.region}));
    for(const extra of endpointTowns){
      if(extra.region===region&&!rows.some(t=>t.name===extra.name))rows.push(extra);
    }
    rows.sort((a,b)=>a.name.localeCompare(b.name));
    townEl.innerHTML='<option value="">Choose a town</option>'+rows.map(t=>'<option value="'+esc(t.name)+'">'+esc(t.name)+'</option>').join('');
    if(region==='keweenaw-copper-country'&&rows.some(t=>t.name==='Bruce Crossing'))townEl.value='Bruce Crossing';
    else if(rows.length)townEl.value=rows[0].name;
    loadCorridors();
  }

  async function loadCorridors(){
    const requestId=++optionsRequestId;
    invalidateCheck();
    const region=regionEl.value;
    const town=townEl.value;
    corridorEl.innerHTML='<option value="">Checking DNR corridor coverage…</option>';
    corridorEl.disabled=true;
    submit.disabled=true;
    if(!town){setStatus('Choose a town to check corridor coverage.');return;}
    setStatus('Checking verified corridor coverage…');
    try{
      const url='/api/snowmobile-route-breaks?mode=options&region='+encodeURIComponent(region)+'&town='+encodeURIComponent(town);
      const response=await fetch(url,{headers:{'Accept':'application/json'},cache:'no-store'});
      if(!response.ok)throw new Error('DNR corridor options unavailable ('+response.status+').');
      const data=await response.json();
      if(requestId!==optionsRequestId||region!==regionEl.value||town!==townEl.value)return;
      const options=Array.isArray(data.options)?data.options:[];
      if(!options.length){
        corridorEl.innerHTML='<option value="">No verified corridor for this town yet</option>';
        renderUnverified(data.message);
        setStatus('This town is outside the checker’s verified corridor coverage.');
        return;
      }
      corridorEl.innerHTML='<option value="">Choose a DNR corridor</option>'+options.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.label)+'</option>').join('');
      corridorEl.disabled=false;
      const preferred=options.find(o=>o.id==='up8-agate-falls')||options[0];
      corridorEl.value=preferred.id;
      submit.disabled=false;
      setStatus('DNR trail-segment matching is available for this selected corridor.');
    }catch(error){
      if(requestId!==optionsRequestId||region!==regionEl.value||town!==townEl.value)return;
      corridorEl.innerHTML='<option value="">Corridor coverage unavailable</option>';
      renderUnverified('The corridor list could not be verified: '+String(error.message||error));
      setStatus('No current route verdict.');
    }
  }

  form.addEventListener('submit',async function(event){
    event.preventDefault();
    const region=regionEl.value;
    const town=townEl.value;
    const corridor=corridorEl.value;
    if(!town||!corridor){renderUnverified('Choose a supported town and DNR corridor. No closure conclusion is being made.');return;}
    const requestId=++checkRequestId;
    const selectionKey=[region,town,corridor].join('|');
    const isCurrent=()=>requestId===checkRequestId&&selectionKey===[regionEl.value,townEl.value,corridorEl.value].join('|');
    submit.disabled=true;
    setStatus('Checking the current DNR trail and temporary-closure records…');
    resultEl.hidden=true;
    try{
      const url='/api/snowmobile-route-breaks?region='+encodeURIComponent(region)+'&town='+encodeURIComponent(town)+'&corridor='+encodeURIComponent(corridor);
      const response=await fetch(url,{headers:{'Accept':'application/json'},cache:'no-store'});
      const data=await response.json();
      if(!isCurrent())return;
      if(!response.ok)throw new Error(data.message||'DNR corridor check failed ('+response.status+').');
      renderResult(data);
      setStatus(data.verdict==='UNVERIFIED'?'DNR evidence is unverified or stale; no current verdict.':'DNR corridor check complete. This is not a grooming or safety assessment.');
    }catch(error){
      if(!isCurrent())return;
      renderUnverified('The DNR corridor check failed: '+String(error.message||error));
      setStatus('No current route verdict.');
    }finally{
      if(isCurrent())submit.disabled=!corridorEl.value||corridorEl.disabled;
    }
  });

  regionEl.addEventListener('change',populateTowns);
  townEl.addEventListener('change',loadCorridors);
  corridorEl.addEventListener('change',function(){invalidateCheck();submit.disabled=!corridorEl.value||corridorEl.disabled;});

  fetch('/data/snowmobile-trail-towns.json',{headers:{'Accept':'application/json'},cache:'no-store'})
    .then(response=>{if(!response.ok)throw new Error('town index unavailable');return response.json();})
    .then(data=>{townRows=Array.isArray(data.towns)?data.towns:[];populateTowns();})
    .catch(()=>{townRows=[];populateTowns();});
})();
