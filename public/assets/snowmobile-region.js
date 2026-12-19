const $=s=>document.querySelector(s);
let ORIGIN_SEARCH=null;
let DATA=null,MAP=null,LAYER=null,CLOSURE_LAYER=null,SNOW_LAYER=null,CLOSURES=null,JUNCTION_LAYER=null;
let RESTRICTION_FOCUS=null;
let ROUTE_MODE=false,ROUTE_POINTS=[],ROUTE_MARKERS=[],ROUTE_LINE=null;
let JUNCTIONS_BY_ID=new Map();
const ROUTE_CLICK_EVENTS=new WeakSet();
let ROUTE_REQUEST_ID=0,ROUTE_ABORT=null;
let LAST_ROUTE_EXPORT=null;
let REGION_EXPIRED=false,REGION_TIMER=null,ROUTE_EVIDENCE_AT=null;
function regionFresh(){return !REGION_EXPIRED&&window.SnowmobileComparison?.bundleFresh(DATA)===true;}
function expireRegion(){
 if(REGION_EXPIRED)return;
 REGION_EXPIRED=true;
 window.SledTrailhead?.expire();
 const stamp=$('#trail-stamp');if(stamp)stamp.textContent='Map report expired.';
 const match=$('#parking-match');if(match)match.hidden=true;
 $('.trail-actions a[href="#ride-alerts"]')?.classList?.remove('has-alerts');
 const town=$('#k-town');if(town)town.disabled=true;
 removeTrailLabels?.();removeTrailLabels=null;
 clearRestrictionFocus();
 for(const id of ['#segment-notices','#restriction-detail','#map-reset','#depth-key']){
   const item=$(id);if(item)item.hidden=true;
 }
 mapStatus('Trail data expired. Refresh to check the latest restrictions.');
 mapFallback('The last report expired.');
 if(REGION_TIMER!==null)clearTimeout(REGION_TIMER);
 REGION_TIMER=null;
 clearRoutePoints();ROUTE_MODE=false;
 for(const layer of [LAYER,CLOSURE_LAYER,JUNCTION_LAYER,SNOW_LAYER])layer?.remove?.();
 LAYER=CLOSURE_LAYER=JUNCTION_LAYER=SNOW_LAYER=null;CLOSURES=[];MAP?.closePopup?.();
 JUNCTIONS_BY_ID.clear();
 DATA={...DATA,routeJunctions:{type:'FeatureCollection',features:[]},scoredGeometry:null,operational:{...DATA.operational,dataState:'stale-last-known'}};
 const messages={status:'DATA STALE',score:'',best:'Evidence too old',risk:'Current risk unverified',confidence:'Not current',grooming:'Not current',forecastSnow:'Not current',routeStatus:'Closure data stale',closureVerify:'Official DNR closure evidence expired. Verify current restrictions.',personalDrive:'Previous trip decision expired. Refresh conditions before deciding to ride.',reports:'Regional condition reports are no longer current. Check dated club reports and official sources.',segments:'Current trail scores withheld.'};
 for(const [id,copy] of Object.entries(messages)){const el=$('#'+id);if(el)el.textContent=copy;}
 $('#status').className='status warn';
 $('#drive').innerHTML='<strong>Current evidence unavailable or too old.</strong> No riding recommendation. ';
 const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh conditions';refresh.addEventListener('click',()=>location.reload());$('#drive').append(refresh);
 renderTrustReceipt(DATA);renderSections(DATA);renderOutlook(DATA);renderWhy(DATA);
 const conflicts=$('#conflictNotice');if(conflicts){conflicts.hidden=true;conflicts.textContent='';}
 const snow=$('#toggleSnowDepth');if(snow){snow.disabled=true;snow.textContent='Snow depth not current';snow.setAttribute('aria-pressed','false');}
 updateRouteAvailability();setRouteHint('Regional evidence expired. Refresh before planning a new route; use the official DNR map.');
}
function checkRegionFreshness(){
 if(!DATA||REGION_EXPIRED)return;
 if(!regionFresh()){expireRegion();return;}
 if(ROUTE_EVIDENCE_AT&&!window.SnowmobileComparison.bundleFresh({generatedAt:ROUTE_EVIDENCE_AT})){
   invalidateRoute();setRouteMode(false);setRouteHint('Computed route evidence expired. Build a new route and verify restrictions before riding.');
 }
 if(REGION_TIMER!==null)clearTimeout(REGION_TIMER);
 const deadlines=[Date.parse(DATA.generatedAt)+1200000];
 if(ROUTE_EVIDENCE_AT)deadlines.push(Date.parse(ROUTE_EVIDENCE_AT)+1200000);
 REGION_TIMER=setTimeout(checkRegionFreshness,Math.max(1,Math.min(60000,Math.min(...deadlines)-Date.now()+1)));
}

// Loop finder controller (snowmobile-loop-finder.js). It shares the one map plan and export slot with the stop-by-stop planner.
let LOOPS=null;
function track(name,params={}){try{if(typeof window.gtag==='function')window.gtag('event',name,params)}catch{}}
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function bandClass(b){return b==='CLOSED'||b==='POOR'?'bad':b==='MARGINAL'||b==='OFF_SEASON'||b==='UNKNOWN'?'warn':b==='EXCELLENT'||b==='GOOD'?'good':''}
function weatherPoints(d){
  if(d.legacyCorridor)return [d.weather?.grayling,d.weather?.gaylord].filter(w=>w&&!w.error);
  return d.weather&&!d.weather.error?[d.weather]:[];
}
function snowEvidenceLabel(d){
  const s=d.surfaceEvidence?.observedSnow;
  if(!s?.available)return'Observed snowfall unavailable';
  const fmt=x=>Number(x).toFixed(1).replace(/\.0$/,'');
  if(Number.isFinite(s.largest48hInches))return`Up to ${fmt(s.largest48hInches)}″ in an NWS snowfall report timestamped in this region within 48h (report duration varies; not trail base)`;
  if(Number.isFinite(s.largest168hInches))return`Up to ${fmt(s.largest168hInches)}″ in an NWS snowfall report timestamped within 7d (report duration varies; not trail base)`;
  return'No NWS snowfall report timestamped in this region in the last 7 days';
}
function recentWeatherLabel(d){
  const w=d.surfaceEvidence?.recentWeather;
  if(!w?.available)return'Recent thaw/rain history unavailable';
  if(w.rainObserved)return`Rain/icing observed near ${d.hubTown||'the region hub'} in the last 48h`; 
  if(w.thawRisk==='HIGH')return'High recent thaw/softening risk from NWS station observations';
  if(w.thawRisk==='MODERATE')return'Moderate recent thaw/softening risk from NWS station observations';
  if(w.thawRisk==='LOW')return'Low recent thaw/softening risk from available NWS station observations';
  return'Recent thaw/softening risk unknown';
}
function render(d){
  DATA=d; REGION_EXPIRED=false;
  if(!regionFresh()){
    $('#sources').innerHTML=(d.sources||[]).map(s=>`<li><a href="${esc(s.url)}" target="_blank" rel="noopener" data-source-name="${esc(s.name)}">${esc(s.name)}</a></li>`).join('');
    expireRegion();return;
  }
  JUNCTIONS_BY_ID=new Map((d.routeJunctions?.features||[]).filter(f=>typeof f?.properties?.id==='string'&&f?.geometry?.type==='Point').map(f=>[f.properties.id,f]));
  const r=d.route||{}; const active=d.season?.active; const fresh=window.SnowmobileComparison.bundleFresh(d);
  $('#status').textContent=!fresh?'DATA STALE':active?(r.routeState==='ROUTE_BROKEN'?'SEGMENT RESTRICTIONS':r.band||'UNKNOWN'):'OFF-SEASON';
  $('#status').className='status '+bandClass(fresh&&active?r.band:'UNKNOWN');
  $('#score').textContent=fresh&&active&&r.band!=='CLOSED'&&Number.isFinite(r.score)?`· ${r.score}/100`:'';
  $('#best').textContent=!fresh?'Evidence too old':active?bestWindow(d):'Season opens Dec. 1';
  $('#risk').textContent=!fresh?'Current risk unverified':active?risk(d):'No current riding score';
  $('#confidence').textContent=fresh&&active&&Number.isFinite(r.confidence)?`${r.confidence}/100`:'Not current';
  $('#grooming').textContent=fresh?(d.grooming?.label||'Not verified'):'Not current';
  $('#forecastSnow').textContent=fresh?forecastSnowLabel(d):'Not current';
  $('#routeStatus').textContent=routeStatusLabel(d);
  $('#sourceAge').textContent=formatEvidenceTime(d.generatedAt);
  const stamp=$('#trail-stamp');if(stamp)stamp.textContent='Map report · '+formatEvidenceTime(d.generatedAt);
  $('#sourceLine').textContent=sourceLine(d);
  renderTrustReceipt(d);
  $('#drive').innerHTML=active?driveVerdict(d):'<strong>Not a riding verdict yet.</strong> In-season condition scoring activates Dec. 1.';
  const sn=$('#seasonNote'); if(sn)sn.hidden=active;
  renderSections(d);renderOutlook(d);renderWhy(d);renderContradictions(d);
  let rows=fresh?d.segments||[]:[];
  if($('#k-town')){
    // The same agency bulletin can be attached to multiple geometries.
    const seen=new Set();
    rows=rows.filter(s=>{
      const id=JSON.stringify([s.trailNetwork,s.band,s.reasons?.[0]]);
      if(seen.has(id))return false;
      seen.add(id);return true;
    });
  }
  const segs=rows.filter(s=>Number.isFinite(s.score)||s.veto||s.band==='UNKNOWN').sort((a,b)=>Number(!!b.veto)-Number(!!a.veto)||(a.score??999)-(b.score??999)).slice(0,10);
  const segHead=$('#segments');
  if(segHead)segHead.innerHTML=segs.length?segs.map(s=>`<div class="segment"><div><span class="badge ${bandClass(s.band)}">${esc(s.band)}</span> <strong>${esc(s.trailNetwork||s.id)}</strong></div><div class="small">${esc(s.groomingSponsor||'Grooming sponsor not stated')} · ${s.miles?esc(s.miles.toFixed(1))+' mi':'length not stated'} · ${esc(s.surface||'surface unknown')}</div><div>${esc((s.reasons||[])[0]||'No condition explanation available.')}</div></div>`).join(''):(active?'<p>No verified segment condition is available.</p>':'<p>Off-season: segments are listed by DNR status only.</p>');
  const evidence=$('#reports');
  if(evidence){
    if(d.legacyCorridor){
      evidence.innerHTML=['grayling','gaylord'].map(k=>{const x=d.reports?.[k];if(!x)return'';const hazards=(x.hazards||[]).length?`<div class="hazard-line"><strong>Report hazards:</strong> ${esc(x.hazards.join(', '))}</div>`:'';const j=d.jev?.[k];const cross=j?.accepted&&j?.condition?`<div class="small">JEV narrative cross-check: ${esc(j.condition)} · confidence ${Math.round((Number(j.confidence)||0)*100)}%. Supplemental only; structured club fields control.</div>`:'';return `<div class="segment"><strong>${esc(x.name)}</strong><div>${esc(x.condition||'Condition not stated')}</div><div class="small">Report: ${esc(x.reportedRaw||'unknown')} · Grooming field: ${esc(x.lastGroomedRaw||'not verified')}</div>${hazards}${cross}<a href="${esc(x.url)}" target="_blank" rel="noopener" data-source-name="${esc(x.name)}">Verify source ↗</a></div>`}).join('');
    }else{
      evidence.innerHTML=`<p class="no-evidence-note"><strong>No current local surface-report feed is configured for this region-wide score. The dated club reports below cover particular club areas, not all of these trails.</strong> The tool therefore withholds a ride-quality score instead of inferring conditions from an open DNR trail, snowfall or favorable weather.</p><div class="segment"><strong>Observed snow context</strong><div class="small">${esc(snowEvidenceLabel(d))}</div></div><div class="segment"><strong>Recent weather-damage context</strong><div class="small">${esc(recentWeatherLabel(d))}</div></div>`;
    }
  }
  $('#sources').innerHTML=(d.sources||[]).map(s=>`<li><a href="${esc(s.url)}" target="_blank" rel="noopener" data-source-name="${esc(s.name)}">${esc(s.name)}</a> — ${esc(s.authority)}</li>`).join('');
  const cv=$('#closureVerify');
  if(cv){const matched=d.closures?.matched?.features?.length||0;cv.textContent=d.closures?.verified?`Official DNR closure feed checked statewide · ${matched} record${matched===1?'':'s'} matched to this region's trails`:'Official closure feed unavailable — legal status is not confirmed';}
  CLOSURES=d.closures?.matched?.features||[];drawMap(d);updateRouteAvailability();checkRegionFreshness();
  track('snowmobile_region_decision_rendered',{region:d.key,season_active:Boolean(active),condition:r.band||'unknown',route_state:r.routeState||'unknown',confidence:r.confidence??null});
}
function formatDuration(min){const h=Math.floor(min/60),m=Math.round(min%60);return h?`${h}h ${m}m`:`${m}m`}
function departureFor(best,driveMinutes){
  if(!best?.startTime||!Number.isFinite(Number(driveMinutes)))return null;
  const d=new Date(new Date(best.startTime).getTime()-(Number(driveMinutes)+30)*60000);
  return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',weekday:'short',hour:'numeric',minute:'2-digit'}).format(d):null;
}
function personalizedVerdict(d,route,maxHours,label){
  if(!window.SnowmobileComparison.bundleFresh(d))return '<strong>Current evidence unavailable or too old.</strong> No riding recommendation.';
  if(d.season?.active&&(d.closures?.verified!==true||d.route?.legalVerification==='UNVERIFIED'))return '<strong>Official closure verification is incomplete.</strong> Check DNR before deciding to ride.';
  const min=route?.driveMinutes,miles=route?.driveMiles,destLabel=d.hubTown||route?.destination?.label?.split(',')[0]||'the region hub';
  if(!Number.isFinite(min))return'<strong>Drive time unavailable.</strong> No trip verdict was generated.';
  const drive=`${formatDuration(min)} · ${Number.isFinite(miles)?miles.toFixed(0)+' mi':'distance unavailable'} to ${esc(destLabel)}`;
  if(!d.season?.active)return `<strong>${esc(label)} → ${esc(destLabel)}: ${drive}.</strong> Riding conditions are off-season, so there is no ride recommendation yet.`;
  if(min>Number(maxHours)*60)return `<strong>NO for your ${esc(maxHours)}-hour limit.</strong> ${esc(label)} → ${esc(destLabel)} is about ${drive}. This limit decision is independent of trail quality.`;
  if(d.route?.routeState==='ROUTE_BROKEN')return `<strong>${drive}.</strong> A DNR restriction affects part of the network. Check your planned route before towing.`;
  const rawScore=d.route?.score,s=Number(rawScore),conf=Number(d.route?.confidence);
  const depart=departureFor(d.timing?.best,min);const timing=depart?` Best weather timing would require leaving around <strong>${esc(depart)}</strong>, but weather timing cannot substitute for trail evidence.`:'';
  if(!Number.isFinite(rawScore))return `<strong>UNKNOWN — do not make the trip decision from this page alone.</strong> ${esc(label)} → ${esc(destLabel)} is ${drive}, but current local trail-surface evidence is missing or too old.${timing}`;
  if(conf<50)return `<strong>UNCERTAIN.</strong> ${esc(label)} → ${esc(destLabel)} is ${drive}, but evidence confidence is only ${Number.isFinite(conf)?conf:'unknown'}/100.${timing}`;
  if(s>=72)return `<strong>STRONGER TARGET.</strong> ${esc(label)} → ${esc(destLabel)} is ${drive}, and verified route evidence currently scores ${s}/100.${timing}`;
  if(s>=58)return `<strong>BORDERLINE.</strong> The drive is within your limit (${drive}), but route quality is only ${s}/100.${timing}`;
  return `<strong>NO for now.</strong> The drive is within your limit (${drive}), but current verified route evidence scores only ${Number.isFinite(s)?s:'unknown'}/100.`;
}
async function checkOrigin(point,label){
  const host=$('#personalDrive'),max=$('#maxDrive')?.value||'3';if(!host||!DATA)return;
  if(!regionFresh()){host.textContent='Current evidence unavailable. Refresh before making a trip decision.';return;}
  const destLabel=DATA.hubTown||'the region hub';host.textContent=`Checking road time to ${destLabel}…`;
  track('snowmobile_origin_check',{origin:label||'location',region:DATA.key,max_hours:Number(max)});
  try{
    const r=await fetch(`/api/snowmobile-drive?region=${encodeURIComponent(DATA.key)}&from=`+encodeURIComponent(point));const j=await r.json();if(!r.ok)throw new Error(j.detail||j.error||String(r.status));
    if(!regionFresh()){checkRegionFreshness();return;}
    host.innerHTML=personalizedVerdict(DATA,j,max,label||'Your location')+` <span class="route-source">${esc(j.source)}. ${esc(j.boundary)}</span>`;
  }catch(e){host.innerHTML='<strong>Drive time unavailable.</strong> The routing service did not return a usable result, so no travel time was guessed.'}
}
function agoTime(iso){
  if(!iso)return'no dated source timestamp';const min=Math.max(0,Math.round((Date.now()-new Date(iso).getTime())/60000));
  if(!Number.isFinite(min))return'timestamp unknown';if(min<2)return'just now';if(min<60)return`${min}m ago`;const h=Math.round(min/60);if(h<48)return`${h}h ago`;return`${Math.round(h/24)}d ago`;
}
function sourceLine(d){
  const s=d.sourceSummary;
  if(!s)return'Source coverage unavailable — check original reports and DNR notices';
  return (s.label||((s.decisionFeedCount||0)+' decision feeds'))+' · A data fetch is not a trail observation';
}
function formatEvidenceTime(iso){
  const value=Date.parse(String(iso||''));
  if(!Number.isFinite(value)||value>Date.now()+300000)return'date unavailable';
  return new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(value));
}
function trustTile(title,state,detail,url,linkText){
  return '<article class="corridor-section"><span>'+esc(title)+'</span><strong>'+esc(state)+'</strong><small>'+esc(detail)+'</small>'+
    (url?'<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(linkText||'Check original source')+'</a>':'')+'</article>';
}
// Independent evidence receipt. Fetch freshness does not imply surface-report freshness.
function renderTrustReceipt(d){
  const host=$('#trustReceipt');if(!host)return;
  const fresh=window.SnowmobileComparison?.bundleFresh(d)===true;
  const active=d.season?.active===true;
  const closure=d.closures?.verified===true;
  const broken=d.route?.routeState==='ROUTE_BROKEN';
  const dnrState=!fresh?'STALE / UNKNOWN':!closure?'NOT VERIFIED':broken?'MATCHED CLOSURE':'DNR FEED CHECKED';
  const dnrDetail=!fresh?'This region bundle is too old to confirm current restrictions.':
    !closure?'The official temporary-closure layer was not confirmed; do not presume an open trail.':
    broken?'A DNR restriction affects part of the network. Avoid the marked segments and check your exact route.':
    'No matched closure in the fetched layer. This does not clear every route, sign or access restriction.';
  const reports=d.legacyCorridor?[['Grayling',d.reports?.grayling],['Gaylord',d.reports?.gaylord]]:[];
  const reportDates=reports.map(function(pair){
    const report=pair[1];
    return pair[0]+': '+(report?.reportedRaw||'date unavailable')+
      ' ('+String(report?.freshness?.state||'freshness unknown').toLowerCase()+')';
  }).join('; ');
  const hasScore=active&&fresh&&closure&&Number.isFinite(d.route?.score)&&!broken;
  const surfaceState=!active?'OUT OF SEASON':!fresh?'STALE / UNKNOWN':hasScore?'LOCAL EVIDENCE SCORED':'NO VERIFIED ROUTE SCORE';
  const surfaceDetail=!active?'Designated season starts December 1. Older club reports do not describe today.':
    !fresh?'The bundle has aged out. Do not reuse its condition score.':
    hasScore?'A local surface report supports the displayed score; verify its date and coverage. '+reportDates:
    d.legacyCorridor?'Current verified surface coverage is incomplete. '+reportDates:
    'This region has local club links, but no current route-wide surface evidence used to score the trails.';
  const weatherAvailable=weatherPoints(d).length>0;
  const weatherState=!fresh?'NOT CURRENT':weatherAvailable?'WEATHER CONTEXT ONLY':'NOT VERIFIED';
  const weatherDetail=weatherAvailable&&fresh?'NWS weather can flag rain, thaw and incoming snow. It cannot verify a groomed trail base.':
    'Current NWS weather evidence is unavailable here. Never infer surface quality from a forecast.';
  host.innerHTML='<h2>What is actually verified?</h2>'+
    '<p class="small">This is a source receipt, not a field inspection. The timestamp above is when our data was assembled, <strong>not</strong> when a club checked the trail. Check individual report dates before towing.</p>'+
    '<div class="corridor-sections">'+
    trustTile('Official DNR restrictions',dnrState,dnrDetail,'https://www.michigan.gov/dnr/things-to-do/snowmobiling/where','Open official trail map')+
    trustTile('Local trail surface',surfaceState,surfaceDetail,'https://www.michigan.gov/dnr/things-to-do/snowmobiling/trail-reports','Check dated club reports')+
    trustTile('Grooming on your exact route','NOT FIELD VERIFIED','A named DNR grooming sponsor is a contact, not proof of recent grooming. Check the dated report covering your actual trail.','https://misorva.org/trail-report/','Find the responsible club')+
    trustTile('Snowfall and thaw',weatherState,weatherDetail,'https://www.weather.gov/','Check NWS')+
    '</div><p class="small"><strong>Still to confirm:</strong> trail signage and local restrictions, actual surface conditions, and whether <a href="#parkingPlanner">trailer parking</a> is plowed, permitted and connected. Recheck when you arrive.</p>';
}
function routeStatusLabel(d){
  if(!window.SnowmobileComparison.bundleFresh(d))return'Closure data stale';
  if(!d.season?.active)return'Off season';
  if(d.route?.routeState==='ROUTE_BROKEN')return'Official closure matched';
  if(d.route?.legalVerification==='CURRENT_LAYER_CHECKED')return'No matched DNR closure';
  return'Closure status unverified';
}
function forecastSnowLabel(d){
  const points=d.legacyCorridor?[['Grayling',d.weather?.grayling],['Gaylord',d.weather?.gaylord]]:[[d.hubTown||'Region',d.weather]];
  const rows=points.filter(([,w])=>w&&!w.error);
  const amounts=rows.filter(([,w])=>Number.isFinite(w.snowHighIn??w.snowIn)).map(([n,w])=>{const lo=Number(w.snowLowIn),hi=Number(w.snowHighIn??w.snowIn);const fmt=x=>x.toFixed(1).replace(/\.0$/,'');return `${n} ${Number.isFinite(lo)&&lo!==hi?fmt(lo)+'–'+fmt(hi):fmt(hi)}″`});
  if(amounts.length)return amounts.join(' · ');
  if(rows.some(([,w])=>w.snowSignal===true))return'Snow forecast; amount unstated';
  return rows.length?'No snow mentioned in current NWS periods':'Not verified';
}
function renderContradictions(d){
  const host=$('#conflictNotice');if(!host)return;const rows=d.contradictions||[];
  if(!rows.length){host.hidden=true;host.innerHTML='';return}
  host.hidden=false;host.innerHTML='<strong>Evidence conflict detected</strong>'+rows.map(x=>`<p>${esc(x.message)}</p>`).join('');
}
function renderWhy(d){
  const host=$('#whyList');if(!host)return;const reasons=[];
  if(!window.SnowmobileComparison.bundleFresh(d)){host.innerHTML='<li>Region data has aged out. Recheck the DNR and dated local club reports; no current verdict is available.</li>';return;}
  if(!d.season?.active)reasons.push('No riding score is issued outside Michigan’s designated Dec. 1–Mar. 31 snowmobile season.');
  else{
    if(d.route?.critical?.reasons?.[0])reasons.push(`Mapped segment: ${d.route.critical.reasons[0]}`);
    if(!Number.isFinite(d.route?.score))reasons.push('Ride-quality score withheld: current local trail-surface evidence is missing or too old. DNR status, snowfall and weather do not fill that gap.');
    if(d.grooming?.label)reasons.push(`Grooming evidence: ${d.grooming.label}.`);
    reasons.push(`Observed snow context: ${snowEvidenceLabel(d)}.`);
    reasons.push(`Recent weather context: ${recentWeatherLabel(d)}.`);
    if(d.timing?.best)reasons.push(`Best forecast period: ${d.timing.best.name}; weather-period score ${d.timing.best.score}/100. This timing score cannot upgrade an unverified trail condition.`);
    if(d.route?.legalVerification==='CURRENT_LAYER_CHECKED')reasons.push('The current DNR temporary-closure layer was checked statewide. No closure match is not the same thing as a guarantee that every segment is legally rideable.');
  }
  for(const x of (d.contradictions||[]))reasons.push(`Conflict: ${x.message}`);
  if(d.trailSource?.provider)reasons.push(`Official trail geometry/status source: ${d.trailSource.provider}${d.trailSource.fallbackReason?' (primary open-data feed fell back)':''}.`);
  if(d.sourceSummary?.newestDatedSource)reasons.push(`Newest dated source evidence: ${agoTime(d.sourceSummary.newestDatedSource)}.`);
  if(!d.legacyCorridor)reasons.push('No current local club/operator condition feed is configured for this region, so the product withholds a ride-quality score rather than rating the surface from DNR status and weather alone.');
  host.innerHTML=reasons.map(x=>`<li>${esc(x)}</li>`).join('')||'<li>No explanation is available.</li>';
}
function renderOutlook(d){
  const host=$('#outlookCards');if(!host)return;
  if(!window.SnowmobileComparison.bundleFresh(d)){host.innerHTML='<article class="outlook-card"><strong>Weather timing unavailable</strong><p>The region data is too old to suggest a current riding window. Check fresh NWS forecasts and trail reports.</p></article>';return;}
  if(!d.season?.active){host.innerHTML='<article class="outlook-card"><strong>Pre-season</strong><p>The 72-hour riding-window rank activates Dec. 1. Weather can still be viewed below without turning off-season conditions into a snowmobile recommendation.</p></article>';return}
  const rows=(d.timing?.windows||[]).slice(0,6);
  const caveat=!Number.isFinite(d.route?.score)?'<div class="small"><strong>Trail surface unverified:</strong> this ranks weather timing only.</div>':'';
  host.innerHTML=(rows.length?rows.map((w)=>{const isBest=Boolean(d.timing?.best?.startTime&&w.startTime===d.timing.best.startTime);return `<article class="outlook-card ${isBest?'best-period':''}"><span>${esc(w.name||'Forecast period')}</span><strong>${w.score}/100 weather window</strong><p>${Number.isFinite(w.maxTempF)?'High '+Math.round(w.maxTempF)+'°F · ':''}${Number.isFinite(w.maxWindMph)?'wind to '+Math.round(w.maxWindMph)+' mph · ':''}${esc((w.reasons||[]).join(', ')||'No major weather penalty identified')}</p>${isBest?'<b>Best forecast timing</b>':''}</article>`}).join(''):'<article class="outlook-card">NWS forecast timing is unavailable.</article>')+caveat;
}
function bestWindow(d){const b=d.timing?.best;if(!b)return'Weather window not verified';const when=b.name||new Date(b.startTime).toLocaleString();const t=Number.isFinite(b.maxTempF)?` · high ${Math.round(b.maxTempF)}°F`:'';return when+t+(Number.isFinite(d.route?.score)?'':' · weather only')}
function renderSections(d){
  const wrap=$('#corridor-sections-wrap');if(!d.legacyCorridor){if(wrap)wrap.hidden=true;return}if(wrap)wrap.hidden=false;
  const host=$('#corridorSections');if(!host)return;
  host.innerHTML=!window.SnowmobileComparison.bundleFresh(d)?'<div class="corridor-section"><strong>Segment conditions stale</strong><small>Check fresh local reports; cached quality scores are withheld.</small></div>':(d.sections||[]).map(s=>{const score=Number.isFinite(s.score)?`${s.score}/100`:'—';const state=s.band||s.routeState||'UNKNOWN';const critical=s.critical?.reasons?.[0]||(!d.season?.active?'Scoring activates Dec. 1.':'No verified surface condition available.');return `<article class="corridor-section"><span>${esc(s.label)}</span><strong class="${bandClass(state)}">${esc(state)}</strong><b>${score}</b><small>${esc(critical)}</small></article>`}).join('')||'<div class="corridor-section">No corridor summary available.</div>';
}
function risk(d){
  const c=d.route?.critical;if(c?.band==='CLOSED')return'DNR restriction on a mapped segment';if(Number.isFinite(c?.score)&&c.score<40)return'Weakest reported segment';
  const recent=d.surfaceEvidence?.recentWeather;if(recent?.rainObserved)return'Recent rain/icing observed';if(recent?.thawRisk==='HIGH')return'High recent thaw risk';if(recent?.thawRisk==='MODERATE')return'Moderate recent thaw risk';
  const wx=weatherPoints(d);if(wx.some(x=>Number(x.maxTempF)>=40))return'Forecast thaw';if(wx.some(x=>x.rainSignal===true))return'Forecast rain-on-snow';
  if(!Number.isFinite(d.route?.score))return'Trail surface unverified';return'No dominant weather risk found';
}
function driveVerdict(d){
  if(!window.SnowmobileComparison.bundleFresh(d))return '<strong>Current evidence unavailable or too old.</strong> No riding recommendation.';
  if(d.season?.active&&d.closures?.verified!==true)return '<strong>Closure check incomplete.</strong> Verify DNR before deciding to ride.';
  const s=d.route?.score,c=d.route?.confidence;
  if(d.route?.routeState==='ROUTE_BROKEN')return'<strong>Check the affected stretches.</strong> A DNR restriction applies to part of the network. Use the marked segments to check your route.';
  if(!Number.isFinite(s))return'<strong>UNKNOWN — not enough evidence to load the sleds.</strong> DNR trail/closure status, observed snow and weather are available as context, but a current local trail-surface report is missing or too old.';
  if(c<50)return `<strong>UNCERTAIN.</strong> Conditions score ${s}, but evidence confidence is only ${c}. Verify a current local source before committing to a long drive.`;
  if(s>=72)return `<strong>STRONGER TARGET.</strong> Verified route evidence currently scores ${s}, with confidence ${c}. Check the weakest segment and report age before committing.`;
  if(s>=58)return `<strong>BORDERLINE ROUTE.</strong> Current evidence supports riding, but the weakest segment keeps this from being an easy long-drive recommendation.`;
  return '<strong>NOT YET.</strong> Current verified route evidence is not strong enough to target this ride.';
}
function mapBandColor(b){return b==='CLOSED'?'#5f2c2a':b==='POOR'?'#a33b32':b==='MARGINAL'?'#b76b1c':b==='FAIR'?'#93641d':b==='GOOD'?'#1f6b46':b==='EXCELLENT'?'#135f3a':'#486f73'}
let lastTileWarning='';
function mapStatus(text){
  const line=$('#map-status');
  if(line){line.textContent=text;line.hidden=!text;}
}
function mapFallback(text){
  const el=$('#map');
  if(!el||MAP)return;
  el.innerHTML='<div class="map-unavailable ui">'+esc(text)+' <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where">Open the official DNR map</a> or <a href="/snowmobile/">see the statewide trail overview</a>.</div>';
}
function setupBase(d){
  const coarse=window.matchMedia?.('(pointer:coarse)')?.matches===true;
  MAP=L.map('map',{scrollWheelZoom:false,dragging:!coarse,zoomSnap:$('#k-town')?0.25:1});
  const dragButton=$('#mapMoveToggle');if(dragButton)dragButton.hidden=!coarse;
  const roads=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  roads.on?.('tileerror',()=>{
    if(!regionFresh())return;
    lastTileWarning='Some roads did not load. The DNR lines and town labels remain. Zoom or reset to retry.';
    const line=$('#map-status');
    if(!line?.textContent||line.textContent.startsWith('Showing the regional'))mapStatus(lastTileWarning);
  });
  roads.on?.('load',()=>{
    const tiles=roads.getContainer()?.querySelectorAll('img.leaflet-tile');
    if(tiles?.length&&[...tiles].every(i=>i.naturalWidth)&&$('#map-status')?.textContent===lastTileWarning)mapStatus('');
  });
  roads.addTo(MAP);
  MAP.on('click',onMapClick);
  MAP.on('zoomend',updateJunctionStyles);
  if(!MAP.createPane){MAP.setView(d.mapCenter||[44.9,-85.6],d.legacyCorridor?9:8);return;}
  // An independent local backdrop. No prefetch of the road layer and no bulk tile storage.
  const pane=MAP.createPane('shoreline');
  pane.style.zIndex=100;pane.style.pointerEvents='none';
  fetch('/assets/michigan-ski-outline.json').then(r=>r.json()).then(shape=>{
    if(shape.type!=='MultiPolygon'||!mapAlive())return;
    L.geoJSON({type:'Feature',properties:{},geometry:shape},{pane:'shoreline',interactive:false,
      style:{weight:1,color:'#71969c',fillColor:'#f9f9ee',fillOpacity:1}}).addTo(MAP);
  }).catch(()=>{});
  function mapAlive(){return Boolean(MAP&&document.body.contains(MAP.getContainer()));}
  const places=[];
  for(const town of window.SLED_MAP_TOWNS||[]){
    const text=document.createElement('span');text.textContent=town.name;
    const icon=L.divIcon({className:'sled-place',html:text,iconSize:[0,0]});
    const pin=L.marker([town.lat,town.lon],{icon,interactive:false,keyboard:false,zIndexOffset:-100}).addTo(MAP);
    places.push({text,pin});
  }
  // Give towns priority over number shields. Keep neighboring names from
  // running together at overview zoom, with the town picker always available.
  // Leaflet's first moveend can precede insertion of the marker elements.
  // Recheck on load with actual label widths, then after every move.
  MAP.on('load moveend',()=>{
    const size=MAP.getSize(),used=[];
    for(const {text,pin} of places){
      const {x,y}=MAP.latLngToContainerPoint(pin.getLatLng());
      const half=(text.offsetWidth||text.textContent.length*8)/2+3;
      const fits=cy=>x>=half&&x<=size.x-half&&cy>=10&&cy<size.y-11&&
        !(x-half<61&&cy<118)&&!used.some(p=>Math.abs(cy-p.cy)<19&&Math.abs(x-p.x)<p.half+half);
      const above=fits(y-10),cy=above?y-10:y+10;
      const show=above||fits(cy);
      text.style.transform=above?'':'translate(-50%,10%)';
      pin.setOpacity(show?1:0);
      if(show)used.push({x,cy,half});
    }
  });
  const reset=$('#map-reset');
  if(reset){
    reset.hidden=false;
    reset.onclick=()=>{
      if(!regionFresh()||!LAYER)return;
      MAP.closePopup();
      if($('#k-town')&&window.KeweenawMap){setTownView('');return;}
      MAP.fitBounds(LAYER.getBounds(),{padding:[18,18]});
      clearRestrictionFocus();
      if(location.hash.startsWith('#restriction-'))history.replaceState(null,'','#map');
      if(!ROUTE_MODE)mapStatus('Showing the regional trail network.');
    };
  }
}
function clearRestrictionFocus(){
  clearKeweenawView();
  window.SledTrailhead?.clearSelection();
  RESTRICTION_FOCUS?.remove();RESTRICTION_FOCUS=null;
  const detail=$('#restriction-detail');
  if(detail){detail.hidden=true;detail.replaceChildren?.();}
  const label=$('#restriction-label');if(label)label.remove?.();
}
function checkRestrictions(d){
  const host=$('#segment-notices');
  if(!host)return;
  const groups=new Map();
  for(const f of d.scoredGeometry?.features||[]){
    const p=f.properties;
    if(!p||p.band!=='CLOSED'||!p.trailNetwork)continue;
    const name=String(p.trailNetwork).trim();
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(f);
  }
  const requested=()=>[...groups.keys()].find(t=>location.hash==='#restriction-'+encodeURIComponent(t));
  const open=trail=>{
    if(!regionFresh()||!groups.has(trail))return;
    const matches=groups.get(trail);
    const select=$('#k-town');if(select)select.value='restriction';
    if(PARKING_RESULTS.length)rankParking();
    const notices=new Map();
    for(const feature of matches){
      const text=feature.properties.reasons?.[0]||'DNR restriction. Check the latest agency notice for details.';
      if(!notices.has(text))notices.set(text,[]);
      notices.get(text).push(feature);
    }
    clearRestrictionFocus();
    const note=$('#restriction-detail');
    const label=document.createElement('strong');
    label.id='restriction-label';label.className='ui';
    $('#trail-selection').prepend(label);
    const focus=(features,part)=>{
      if(!regionFresh())return;
      const lines={type:'FeatureCollection',features};
      // A high-contrast pattern distinguishes the selection without hiding
      // other closures or taking clicks away from the original trail layers.
      const outline=L.geoJSON(lines,{interactive:false,style:{color:'#fff',weight:11}});
      const bounds=outline.getBounds();
      if(!bounds.isValid())return;
      const highlight=L.geoJSON(lines,{interactive:false,style:{color:'#931f0e',weight:8}});
      const dashes=L.geoJSON(lines,{interactive:false,style:{color:'#fff',weight:3,dashArray:'2 7',className:'restriction-focus'}});
      RESTRICTION_FOCUS?.remove();
      RESTRICTION_FOCUS=L.layerGroup([outline,highlight,dashes]).addTo(MAP);
      label.textContent=trail+' · '+(part?'Notice '+part:'Affected segments');
      MAP.closePopup();
      MAP.fitBounds(bounds,{padding:[32,32],maxZoom:13,animate:false});
      $('#map').focus({preventScroll:true});
      ($('#trail-frame')||$('#map')).scrollIntoView({block:'start',behavior:'instant'});
    };
    note.hidden=false;
    note.innerHTML='<strong>'+esc(trail)+' · '+matches.length+' affected segment'+(matches.length===1?'':'s')+'</strong>'+
      '<p>The white dots mark the selected sections in red.</p>';
    let index=0;
    for(const [text,features] of notices){
      const number=++index;
      if(notices.size>1){
        const button=document.createElement('button');button.type='button';
        button.textContent='Show notice '+number+' on map';
        button.onclick=()=>focus(features,number);
        note.append(button);
      }
      const paragraph=document.createElement('p');paragraph.textContent=text;note.append(paragraph);
    }
    const agency=document.createElement('a');
    agency.href='https://www.michigan.gov/dnr/about/newsroom/closures';
    agency.textContent='Verify the latest DNR notices';note.append(agency);
    focus(matches);
  };
  function restore(){
    if(!location.hash.startsWith('#restriction-')||!regionFresh()){
      if(RESTRICTION_FOCUS&&regionFresh())setTownView('',true);
      return;
    }
    const trail=requested();
    if(trail)open(trail);
    else{
      clearRestrictionFocus();
      mapStatus('That restriction was not located in this update. Verify the DNR map before choosing a route.');
      ($('#trail-frame')||$('#map')).scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  if(groups.size){
    host.hidden=false;
    const alert=$('.trail-actions a[href="#ride-alerts"]');
    if(alert)alert.classList.add('has-alerts');
    host.innerHTML='<strong>Locate DNR restrictions</strong><p>Choose a trail to see affected sections.</p>';
    for(const trail of [...groups.keys()].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))){
      const button=document.createElement('button');button.type='button';button.textContent=trail;
      button.onclick=()=>{
        const url=new URL(location.href);
        for(const key of ['town','trail','club'])url.searchParams.delete(key);
        url.hash='restriction-'+encodeURIComponent(trail);
        history.replaceState(null,'',url);
        open(trail);
      };host.append(button);
    }
  }
  restore();
  window.addEventListener('hashchange',restore);
}
let KEWEENAW_FOCUS=null,removeTrailLabels=null;
function clearKeweenawView(){
  KEWEENAW_FOCUS?.remove();KEWEENAW_FOCUS=null;
  const line=$('#k-selection');
  if(line)line.hidden=true;
}
// An area is a camera position, never a route. A named trail only matches
// the complete DNR number, including any directional suffix.
function setTownView(value,initial=false){
  const select=$('#k-town');
  if(!select||!MAP||!LAYER||!regionFresh())return;
  const town=window.SLED_MAP_TOWNS?.find(t=>t.name.toLowerCase().replaceAll(' ','-')===value);
  const valid=Array.from(select.options).some(o=>o.value===value&&!o.disabled);
  const key=valid?value:'';
  const line=$('#k-selection');
  select.value=key;
  clearRestrictionFocus();
  if(PARKING_RESULTS.length)rankParking();
  MAP.closePopup();
  if(town){
    MAP.setView([town.lat,town.lon],11,{animate:false});
    window.SledTrailhead?.selection(line,[],town);
  }else if(key==='region'||(!key&&window.SNOWMOBILE_REGION!=='keweenaw-copper-country')){
    MAP.fitBounds(LAYER.getBounds(),{padding:[24,24],maxZoom:13,animate:false});
    if(value&&!valid){line.hidden=false;line.textContent='No exact match in this update. Showing the full region.';}
  }
  else if(key){
    const features=window.KeweenawMap.matches(DATA.scoredGeometry.features,key);
    const bounds=L.geoJSON({type:'FeatureCollection',features},{interactive:false,style:{color:'#253b76',weight:10,opacity:.65}});
    if(bounds.getBounds().isValid()){
      KEWEENAW_FOCUS=bounds.addTo(MAP).bringToBack();
      MAP.fitBounds(bounds.getBounds(),{padding:[24,24],maxZoom:12,animate:false});
      const count=features.filter(f=>f.properties?.band==='CLOSED').length;
      line.hidden=false;
      line.textContent=select.selectedOptions[0].text+' · '+features.length+' mapped segment'+(features.length===1?'':'s')+
        (count?' · '+count+' restricted':'')+(DATA.closures?.verified?'':' · Closure feed unverified');
      window.SledTrailhead?.selection(line,features);
    }
  }else{
    MAP.fitBounds([[47.02,-88.67],[47.55,-87.77]],{padding:[40,24],maxZoom:11,animate:false});
    if(value){line.hidden=false;line.textContent='No exact match in this update. Showing the peninsula. Check the club map.';}
  }
  const url=new URL(location.href);
  for(const param of ['town','trail','club'])url.searchParams.delete(param);
  if(key.startsWith('club-'))url.searchParams.set('club',key.slice(5));
  else if(key.startsWith('trail-'))url.searchParams.set('trail',key.slice(6));
  else if(key)url.searchParams.set('town',key);
  if(!initial){url.hash='map';history.replaceState(null,'',url);}
  const code=$('.k-share textarea'),preview=$('.k-share a');
  if(code&&preview){
    const suffix=key.startsWith('club-')&&window.KeweenawMap.clubs[key.slice(5)]?'?club='+key.slice(5):key==='ontonagon'?'?town=ontonagon':'';
    preview.href='/embed/keweenaw/'+suffix;
    code.value=code.defaultValue.replace('/embed/keweenaw/','/embed/keweenaw/'+suffix);
    const direct=preview.nextElementSibling;
    if(direct){
      const link=new URL(direct.href);
      link.search=url.searchParams.has('town')?'?town='+key:url.searchParams.has('club')?'?club='+key.slice(5):url.searchParams.has('trail')?'?trail='+key.slice(6):'';
      direct.href=link.href;
    }
  }
}
function drawMap(d){
  const fc=d.scoredGeometry;
  if(!window.L||!fc?.features?.length){
    mapFallback('The interactive map is unavailable. Use junction search if available.');return;
  }
  if(!MAP){
    const canvas=$('#map');if(canvas?.replaceChildren)canvas.replaceChildren();
    setupBase(d);
  }
  if(LAYER)LAYER.remove(); if(CLOSURE_LAYER)CLOSURE_LAYER.remove();
  LAYER=L.geoJSON(fc,{
    style:f=>{const band=f.properties?.band;return {weight:band==='CLOSED'?6:3,opacity:.9,color:mapBandColor(band)};},
    onEachFeature:(f,l)=>{
      const p=f.properties||{};
      const number=window.KeweenawMap?.trailFor(f);
      const follow=number?`<br><button type="button" data-follow-trail="${number}">Show all of ${esc(p.trailNetwork)} in this region</button>`:'';
      const title=p.trailNetwork||p.id||'DNR trail segment';
      const band=p.band||'DNR DESIGNATED';
      const score=Number.isFinite(p.score)?` · ${p.score}/100`:'';
      const why=Array.isArray(p.reasons)&&p.reasons.length?`<br>${esc(p.reasons[0])}`:'';
      const status=p.officialStatus?`<br>DNR snowmobile status: ${esc(p.officialStatus)}`:'';
      const groom=p.groomType?`<br>Grooming type: ${esc(p.groomType)} · ${esc(p.groomingSponsor||'sponsor not stated')}`:`<br>${esc(p.groomingSponsor||'Grooming sponsor not stated')}`;
      l.bindPopup(`<strong>${esc(title)}</strong><br>${esc(band)}${score}${status}${groom}${why}${follow}`,{autoPan:false});
      l.on('click',e=>{if(ROUTE_MODE)onMapClick(e);else track('snowmobile_segment_open',{segment:String(p.id||title),band:String(p.band||'unknown')});});
    }
  }).addTo(MAP);
  const closures=CLOSURES||[];if(closures.length)CLOSURE_LAYER=L.geoJSON({type:'FeatureCollection',features:closures},{style:{weight:7,opacity:1,color:'#9e2e15',dashArray:'7 5'},onEachFeature:(f,l)=>{const p=f.properties||{};l.bindPopup(`<strong>Official DNR temporary closure</strong><br>${esc(p.trailName||p.TrailNameP||p.DNRTrail||'Trail segment')}<br>${esc(p.detail||p.PublicComm||p.OpenClosed||'Closure detail available from DNR')}`)}}).addTo(MAP);
  if(JUNCTION_LAYER)JUNCTION_LAYER.remove();
  JUNCTION_LAYER=L.geoJSON(d.routeJunctions||{type:'FeatureCollection',features:[]},{pointToLayer:(f,latlng)=>L.circleMarker(latlng,{radius:6,color:'#fff',weight:2,fillColor:'#176d9c',fillOpacity:1,className:'route-junction'}),onEachFeature:(f,l)=>{l.bindTooltip?.(esc(f.properties.label)+' · route junction',{direction:'top'});l.on('click',e=>{if(!ROUTE_MODE&&ROUTE_POINTS.length){setRouteHint('Choose Edit stops to change this route, or Start over for a new one.');return;}if(!ROUTE_MODE)toggleRouteMode();onMapClick({...e,latlng:{lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]},junction:f.properties});});}}).addTo(MAP);
  updateJunctionStyles();
  const select=$('#k-town');
  if(select&&MAP.createPane&&window.KeweenawMap){
    window.KeweenawMap.populate(select,fc.features);
    const marker=new Option('Restriction','restriction');
    marker.disabled=true;marker.hidden=true;select.append(marker);
    window.SledTrailhead?.attach(MAP,regionFresh);
    select.disabled=false;
    select.onchange=()=>setTownView(select.value);
    const initial=window.KeweenawMap.choice(location.search);
    const entryTown=window.SLED_MAP_TOWNS?.find(t=>'#'+t.id===location.hash);
    setTownView(initial||entryTown?.name.toLowerCase().replaceAll(' ','-')||'',true);
    removeTrailLabels=window.KeweenawMap.labelTrails(MAP,fc.features);
  }else try{MAP.fitBounds(LAYER.getBounds(),{padding:[20,20],maxZoom:13,animate:false})}catch{MAP.setView(d.mapCenter||[44.9,-85.6],8);}
  MAP.once('movestart',()=>track('snowmobile_map_interaction',{action:'move'}));
  checkRestrictions(d);

}
function toggleSnowDepth(){
  const btn=$('#toggleSnowDepth'); if(!MAP||!btn||!DATA||!regionFresh())return;
  const legend=$('#depth-key');
  if(SNOW_LAYER&&MAP.hasLayer(SNOW_LAYER)){if(legend)legend.hidden=true;MAP.removeLayer(SNOW_LAYER);btn.textContent='Snow depth';btn.setAttribute('aria-pressed','false');track('snowmobile_snow_depth_toggle',{state:'off'});return}
  if(!SNOW_LAYER){
    const b=DATA&&DATA.bbox;const box=b?{minLon:b.minLon,minLat:b.minLat,maxLon:b.maxLon,maxLat:b.maxLat}:(()=>{const c=DATA.mapCenter||[44.9,-85.6],half=0.6;return {minLon:c[1]-half,minLat:c[0]-half,maxLon:c[1]+half,maxLat:c[0]+half};})();
    // Match Leaflet's projection and aspect ratio. ArcGIS expands mismatched extents.
    const sw=L.CRS.EPSG3857.project(L.latLng(box.minLat,box.minLon));
    const ne=L.CRS.EPSG3857.project(L.latLng(box.maxLat,box.maxLon));
    const dx=ne.x-sw.x,dy=ne.y-sw.y,scale=1100/Math.max(dx,dy);
    const size=[Math.round(dx*scale),Math.round(dy*scale)].join(',');
    const bbox=[sw.x,sw.y,ne.x,ne.y].join(','),base='https://mapservices.weather.noaa.gov/raster/rest/services/snow/NOHRSC_Snow_Analysis/MapServer/export';
    const q=new URLSearchParams({bbox,bboxSR:'3857',imageSR:'3857',size,format:'png32',transparent:'true',layers:'show:0',f:'image'});
    SNOW_LAYER=L.imageOverlay(base+'?'+q.toString(),[[box.minLat,box.minLon],[box.maxLat,box.maxLon]],{opacity:.48,interactive:false});
  }
  const layer=SNOW_LAYER;
  if(legend)legend.hidden=false;
  layer.once('error',()=>{
    if(layer!==SNOW_LAYER||!MAP.hasLayer(layer))return;
    if(legend)legend.hidden=true;
    MAP.removeLayer(SNOW_LAYER);SNOW_LAYER=null;
    btn.textContent='Snow depth';btn.setAttribute('aria-pressed','false');
    mapStatus('The NOAA depth layer did not load. Try it again or check the station observations.');
  });
  SNOW_LAYER.addTo(MAP);btn.textContent='Hide snow';btn.setAttribute('aria-pressed','true');SNOW_LAYER.bringToBack();track('snowmobile_snow_depth_toggle',{state:'on'});
}
function routeModeButton(){return $('#routeModeToggle');}
function routeResultHost(){return $('#routeResult');}
const ROUTE_MARK_COLOR='#e8a33d';
let ROUTE_BUSY=false;
function invalidateRoute(){LAST_ROUTE_EXPORT=null;ROUTE_EVIDENCE_AT=null;ROUTE_REQUEST_ID++;if(ROUTE_ABORT)ROUTE_ABORT.abort();ROUTE_ABORT=null;ROUTE_BUSY=false;if(ROUTE_LINE){ROUTE_LINE.remove();ROUTE_LINE=null;}const host=routeResultHost();if(host){host.hidden=true;host.innerHTML='';}LOOPS?.planCleared();}
function clearRoutePoints(){invalidateRoute();for(const m of ROUTE_MARKERS)m?.remove?.();ROUTE_MARKERS=[];ROUTE_POINTS=[];const search=$('#junctionSearch');if(search)search.value='';}
function setRouteHint(text,on=true){for(const id of ['routeHint','mapRouteHint']){const el=$('#'+id);if(el){el.hidden=!on;el.textContent=text;}}}
function routeAvailable(){
  if(!regionFresh())return false;
  if(!JUNCTIONS_BY_ID.size&&DATA?.routeJunctions?.features?.length)JUNCTIONS_BY_ID=new Map(DATA.routeJunctions.features.filter(f=>typeof f?.properties?.id==='string'&&f?.geometry?.type==='Point').map(f=>[f.properties.id,f]));
  return JUNCTIONS_BY_ID.size>0&&!!DATA?.routeJunctions?.features?.length;
}
function renderJunctionMatches(){
  const input=$('#junctionSearch'),host=$('#junctionSearchResults');
  if(!input||!host)return;
  const ready=routeAvailable()&&Boolean(window.SnowmobileRoutePicker);
  input.disabled=!ready;
  if(!ready){host.textContent='Junction search is unavailable until official DNR route points load.';return;}
  const query=input.value.trim();
  if(query.length<2){host.textContent='Enter at least two letters or digits from a trail name or number.';return;}
  const matches=window.SnowmobileRoutePicker.findJunctions(DATA.routeJunctions.features,query,ROUTE_POINTS[0]?.component,8);
  if(!matches.length){host.textContent=ROUTE_POINTS.length?'No matching junction on the connected network of your first stop. Clear the route to choose another network.':'No selectable mapped junction matches. Try a different trail name or number.';return;}
  host.innerHTML='<p class="small junction-count">Showing up to eight matching mapped junctions. Select one to add a stop.</p><div class="junction-choices">'+
    matches.map(f=>{
      const [lon,lat]=f.geometry.coordinates,label=String(f.properties.label||'Mapped trail junction');
      return '<button class="junction-choice" type="button" data-junction-choice="'+esc(f.properties.id)+'"><strong>'+esc(label)+'</strong><span>Near '+esc(lat.toFixed(3))+', '+esc(lon.toFixed(3))+' · Add stop</span></button>';
    }).join('')+'</div>';
}
function selectSearchedJunction(id){
  const f=JUNCTIONS_BY_ID.get(id);
  if(!f||!routeAvailable())return;
  if(ROUTE_POINTS[0]&&f.properties.component!==ROUTE_POINTS[0].component){
    setRouteHint('The requested junction is disconnected from your start. Choose another junction or start a new route.');return;
  }
  if(!ROUTE_MODE){if(ROUTE_POINTS.length)editRoute();else setRouteMode(true);}
  const [lon,lat]=f.geometry.coordinates,latlng={lat,lng:lon};
  if(MAP?.panTo)MAP.panTo([lat,lon],{animate:false});
  onMapClick({latlng,junction:f.properties});
  const input=$('#junctionSearch');if(input)input.value='';
  renderJunctionMatches();
  track('snowmobile_junction_search_select',{region:DATA?.key||'unknown',stop_count:ROUTE_POINTS.length});
}
function updateJunctionStyles(){
  const overview=!ROUTE_MODE&&MAP?.getZoom?.()<=9;
  const component=ROUTE_POINTS[0]?.component;
  JUNCTION_LAYER?.eachLayer?.(l=>{const p=l.feature.properties,connected=component===undefined||p.component===component;l.setRadius?.(ROUTE_MODE?8:overview?1.5:5);l.setStyle?.({weight:overview? .5:2,fillColor:connected?'#176d9c':'#9caaaF',fillOpacity:overview? .54:connected?1:.5});const el=l.getElement?.();if(el){el.setAttribute('role','button');el.setAttribute('tabindex',ROUTE_MODE&&connected?'0':'-1');el.setAttribute('aria-label',p.label+' — '+(connected?'Add route stop':'Not connected to your start'));if(!el.dataset.routeKeyBound){el.dataset.routeKeyBound='1';el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onMapClick({latlng:l.getLatLng(),junction:p,originalEvent:e});}});}}});
}
function syncRouteControls(){
  const n=ROUTE_POINTS.length,available=routeAvailable();
  const btn=routeModeButton();if(btn){btn.disabled=!available;btn.textContent=ROUTE_MODE||n?'Start over':'Plan a route';btn.setAttribute('aria-pressed',String(ROUTE_MODE));}
  const build=$('#buildRoute');if(build){build.disabled=!available||n<2||ROUTE_BUSY||!ROUTE_MODE;build.textContent=ROUTE_BUSY?'Building…':'Build route';}
  const undo=$('#undoRoute');if(undo)undo.disabled=!n||ROUTE_BUSY;
  const edit=$('#editRoute');if(edit)edit.hidden=ROUTE_MODE||!n||ROUTE_BUSY;
  const clear=$('#clearRoute');if(clear)clear.hidden=!n&&!ROUTE_MODE;
  const list=$('#routeStops');if(list){list.hidden=!n;list.innerHTML=ROUTE_POINTS.map((p,i)=>`<li>${i===0?'Start':`Stop ${i+1}`} · ${esc(p.label||`${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`)}</li>`).join('');}
  const loop=$('#closeRouteLoop'),start=ROUTE_POINTS[0],last=ROUTE_POINTS.at(-1);
  if(loop){loop.hidden=n<2;loop.disabled=!ROUTE_MODE||ROUTE_BUSY||n<2||n>=12||start?.junctionId===last?.junctionId;}
  if(MAP)MAP.getContainer().style.cursor=ROUTE_MODE&&!ROUTE_BUSY?'pointer':'';updateJunctionStyles();renderJunctionMatches();
}
function updateRouteAvailability(){syncRouteControls();LOOPS?.refresh();if(!routeAvailable())setRouteHint(DATA?'Current mapped DNR junctions are unavailable. Verify the official DNR trail map before planning.':'Loading DNR junctions…');else if(!ROUTE_POINTS.length)setRouteHint(ROUTE_MODE?'Search a DNR trail junction or tap a blue map dot for your start.':'Search mapped DNR junctions or choose Plan a route to select map dots.');}
function scrollRouteElement(el){el?.scrollIntoView?.({block:'nearest',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
function setRouteMode(on){ROUTE_MODE=on;syncRouteControls();}
// The main button always starts a fresh draft. It never toggles ambiguously.
function toggleRouteMode(){if(!routeAvailable()){updateRouteAvailability();return;}clearRoutePoints();setRouteMode(true);setRouteHint('Search a DNR junction or tap a blue map dot to choose your start.');track('snowmobile_route_mode_start',{region:DATA?.key||'unknown'});}
function clearRoute(){clearRoutePoints();setRouteMode(false);updateRouteAvailability();track('snowmobile_route_cleared',{region:DATA?.key||'unknown'});}
function draftHint(){setRouteHint(ROUTE_POINTS.length<2?(ROUTE_POINTS.length?'Start selected. Search or tap another mapped junction for your next stop.':'Search a DNR junction or tap a blue map dot to choose your start.'):`${ROUTE_POINTS.length} stops selected. Search another junction or choose Build route.`);}
function undoRoute(){if(!ROUTE_POINTS.length||ROUTE_BUSY)return;invalidateRoute();ROUTE_POINTS.pop();ROUTE_MARKERS.pop()?.remove();setRouteMode(true);draftHint();}
function editRoute(){if(!ROUTE_POINTS.length)return;invalidateRoute();setRouteMode(true);draftHint();}
function onMapClick(e){
  if(!ROUTE_MODE||ROUTE_BUSY)return;
  const original=e.originalEvent;if(original&&typeof original==='object'){if(ROUTE_CLICK_EVENTS.has(original))return;ROUTE_CLICK_EVENTS.add(original);}
  MAP?.closePopup?.();
  if(!e.junction){setRouteHint('Tap a blue junction dot, rather than an unmarked spot on the trail. Zoom in to separate nearby dots.');return;}
  if(ROUTE_POINTS[0]&&e.junction.component!==ROUTE_POINTS[0].component){setRouteHint('That gray junction is on a disconnected trail network. Choose a blue dot, or Start over to plan in that network.');return;}
  if(ROUTE_POINTS.at(-1)?.junctionId===e.junction.id){setRouteHint('That is your last selected stop. Choose a different blue junction dot.');return;}
  if(ROUTE_POINTS.length>=12){setRouteHint('12 stops selected. Build route, or undo a stop to change it.');return;}
  invalidateRoute();const marker=MAP&&window.L?L.circleMarker(e.latlng,{radius:9,color:'#2a1c0a',weight:2,fillColor:ROUTE_MARK_COLOR,fillOpacity:.95,interactive:false}).addTo(MAP):null;
  ROUTE_MARKERS.push(marker);ROUTE_POINTS.push({...e.latlng,junctionId:e.junction.id,component:e.junction.component,label:e.junction.label});marker?.bindTooltip?.(String(ROUTE_POINTS.length),{permanent:true,direction:'top',className:'route-stop-label'});syncRouteControls();draftHint();
}
function routeResultHtml(route,verification={}){
  if(!route)return '<p><strong>Route unavailable.</strong> The routing service did not return a usable result.</p>';
  if(!route.routable)return `<p><strong>No complete route drawn.</strong> ${esc(route.reason||'Your stops are not connected by mapped, open trail.')}</p><p class="small">Use Edit stops or Undo last stop to adjust your route.</p>`;
  const worst=route.worstSegmentOnRoute;const worstLine=worst&&Number.isFinite(worst.score)?`<div class="small">Weakest scored segment: <span class="badge ${bandClass(worst.band)}">${esc(worst.band)}</span> ${esc(worst.trailNetwork||worst.segmentId)} · ${esc(worst.score)}/100. Unscored segments remain unverified.</div>`:'<div class="small">Trail conditions are unverified. Mapped distance does not establish ride quality.</div>';
  const closedNote=route.closedSegmentsExcludedFromRegion?`<div class="small">${route.closedSegmentsExcludedFromRegion} known closed segments excluded from routing.</div>`:'';
  const evidence=window.SnowmobileRoutePicker?.routeEvidence(route,{closureVerified:verification.closureVerified===true,seasonActive:verification.seasonActive===true});
  if(evidence?.inconsistentClosedSegment)return '<p><strong>Route rejected.</strong> A closed trail was found in the route response. Verify the official DNR map.</p>';
  const evidenceLine=evidence?`<div class="route-evidence"><strong>Distance planning, not a ride recommendation.</strong><span>${evidence.unverifiedSegments} of ${route.segments?.length||0} traversed parts have no verified condition score.</span><span>${evidence.closureVerified?'Official DNR closure feed checked; other restrictions may still apply.':'Current DNR closure verification unavailable. Do not infer trail access.'}</span><span>${evidence.seasonActive?'In-season dates alone do not establish rideability.':'Outside designated riding season. This is a future-trip plan only.'}</span></div>`:'';
  const legs=(route.legs||[]).map(l=>`<li><strong>Stop ${l.fromStop} → ${l.toStop}:</strong> ${esc(l.distanceMiles)} mi · about ${esc(formatDuration(l.estimatedMinutes))}<br>${esc(l.trailsVia.join(' → '))}<br><span class="small">Junction snap: ${esc(l.startSnapMiles)} mi at start, ${esc(l.endSnapMiles)} mi at finish.</span></li>`).join('');
  const segments=(route.segments||[]).map(s=>`<li>${esc(s.trailNetwork||s.segmentId)} · ${esc(s.band||'UNKNOWN')}${Number.isFinite(s.score)?` · ${esc(s.score)}/100`:' · surface unverified'}</li>`).join('');
  // The route API joins traversed DNR segment IDs to the official DNR
  // TrailGrooming field. It never assigns a club by regional proximity.
  const club=route.clubEvidence,clubSources=Array.isArray(club?.sources)?club.sources.slice(0,12):[];
  const clubLinks=clubSources.filter(s=>/^https:\/\/misorva\.org\/trail-reports\/[a-z0-9-]+\/$/.test(String(s?.url||''))).map(s=>
    '<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener" data-route-club="'+esc(s.name)+'">'+esc(s.name)+'</a> <span class="small">DNR grooming sponsor for '+esc(s.matchedSegmentCount)+' traversed mapped segment'+(s.matchedSegmentCount===1?'':'s')+'</span></li>'
  ).join('');
  const unmapped=Number.isInteger(club?.unmappedSegments)?club.unmappedSegments:0;
  const routeClubLine=club?.method==='OFFICIAL_DNR_GROOMING_SPONSOR'?
    '<section class="route-club-sources ui" aria-label="Official groomer contacts for this mapped route"><h3>Which clubs work on this route?</h3>'+
    '<p>Michigan DNR identifies the grooming sponsor on individual trail segments. These are source links for the segments you actually selected, not a region-wide snow report or a live grooming guarantee.</p>'+
    (clubLinks?'<ul>'+clubLinks+'</ul>':'<p><strong>No monitored club report matched these trail segments.</strong> Use the DNR trail map and the local club directory for this stretch.</p>')+
    (unmapped?'<p class="small">'+esc(unmapped)+' mapped segment'+(unmapped===1?' has':'s have')+' no independently matched club-report link here. Their condition and grooming remain unknown.</p>':'')+
    '<p class="small"><strong>Check report dates.</strong> A groomer assignment does not mean the trail was groomed today, and no club report can override a DNR closure. <a href="https://misorva.org/trail-report/" target="_blank" rel="noopener">All club reports</a>.</p></section>':'';

  return `${evidenceLine}<div class="route-headline"><strong>${esc(route.distanceMiles)} mi total</strong> · about ${esc(formatDuration(route.estimatedMinutes))}</div><div class="small">${route.kind&&window.SnowmobileLoopFinder?.kindLabel(route.kind)?esc(window.SnowmobileLoopFinder.kindLabel(route.kind))+(route.repeatedMiles>=0.05?' · '+esc(route.repeatedMiles)+' mi ridden twice':''):esc(route.stopCount||2)+' stops'} · ${esc(route.segmentsTraversed)} unique DNR segments · assumed ${esc(route.assumedAvgMph)} mph average</div>${worstLine}${closedNote}${routeClubLine}${legs?`<h3>Your route, leg by leg</h3><ol class="route-legs">${legs}</ol>`:''}${segments?`<details><summary>Trail condition evidence along the route</summary><ul>${segments}</ul></details>`:''}<div class="small route-truth-inline">${esc(route.truth||'')}</div>`;
}
// Exports only a successful, currently selected DNR route. Parking assets
// and club staging addresses are intentionally absent from these GPX tracks.
function routeExportUi(){
 return '<div class="route-export-panel ui" aria-label="Save computed trail route"><div><h3>Take your trail plan with you</h3><p>Download the computed DNR trail centerline as GPX for a compatible GPS app, or copy the ride summary. The file does not include an offline map or a connection from trailer parking.</p></div>'+
 '<div class="route-export-actions"><button type="button" id="downloadRouteGpx">Download GPX track</button><button type="button" id="copyRouteSummary" class="secondary-btn">Copy ride summary</button></div>'+
 '<p class="small route-export-warning">Planning only. Recheck official DNR closures, trail signs, snow conditions and permissions before riding. A GPX file is not turn-by-turn guidance or permission to cross a road or property.</p>'+
 '<p class="small" id="routeExportStatus" role="status" aria-live="polite"></p><div id="routeExportFallback"></div></div>';
}
function exportStatus(message){const el=$('#routeExportStatus');if(el)el.textContent=message;}
function downloadRouteGpx(){
 if(!LAST_ROUTE_EXPORT||!window.SnowmobileRouteExport){exportStatus('Build a complete mapped route before exporting.');return;}
 let objectUrl=null;
 try{
  const file=window.SnowmobileRouteExport.createGpx(LAST_ROUTE_EXPORT);
  if(!window.URL?.createObjectURL||!window.Blob)throw new Error('File downloads are unavailable in this browser.');
  const blob=new Blob([file.xml],{type:'application/gpx+xml;charset=utf-8'});
  objectUrl=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=objectUrl;a.download=file.filename;a.style.display='none';document.body.appendChild(a);a.click();a.remove();
  const revokeUrl=objectUrl;setTimeout(()=>URL.revokeObjectURL(revokeUrl),30000);
  exportStatus('GPX download requested. Check your downloads, then import the file in a GPX-compatible map app. Download offline basemaps separately.');
  track('snowmobile_route_gpx_export',{region:LAST_ROUTE_EXPORT.region,vertices:file.vertexCount,stops:file.stopCount});
 }catch(error){
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  exportStatus('GPX could not be exported: '+String(error?.message||error));
 }
}
async function copyRouteSummary(){
 if(!LAST_ROUTE_EXPORT||!window.SnowmobileRouteExport){exportStatus('Build a complete mapped route before copying.');return;}
 try{
  const summary=window.SnowmobileRouteExport.summary(LAST_ROUTE_EXPORT);
  if(navigator.clipboard?.writeText){
   await navigator.clipboard.writeText(summary);
   exportStatus('Ride summary copied. It is a planning note, not a verified riding recommendation.');
  }else{
   const fallback=$('#routeExportFallback');if(!fallback)throw Error('Clipboard unavailable');
   fallback.innerHTML='<label for="routeExportText">Select and copy your ride summary</label><textarea id="routeExportText" readonly rows="6"></textarea>';
   const text=fallback.querySelector('textarea');text.value=summary;text.focus();text.select();
   exportStatus('Use your device Copy command to copy the selected summary.');
  }
  track('snowmobile_route_summary_copy',{region:LAST_ROUTE_EXPORT.region,stops:LAST_ROUTE_EXPORT.stops.length});
 }catch(error){exportStatus('Copy unavailable: '+String(error?.message||error));}
}
async function computeRoute(){
  const host=routeResultHost();if(!host||!DATA||!regionFresh()||ROUTE_POINTS.length<2||ROUTE_BUSY||!ROUTE_MODE)return;
  invalidateRoute();ROUTE_BUSY=true;syncRouteControls();setRouteHint('Building your route through all selected stops…');host.hidden=false;host.innerHTML='<p>Building your route along official DNR trails…</p>';
  const requestId=++ROUTE_REQUEST_ID,controller=new AbortController();ROUTE_ABORT=controller;const timer=setTimeout(()=>controller.abort(),20000);
  const points=ROUTE_POINTS.map(p=>`${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');
  try{
    const r=await fetch(`/api/snowmobile-route?region=${encodeURIComponent(DATA.key)}&points=${encodeURIComponent(points)}`,{signal:controller.signal});const j=await r.json();if(requestId!==ROUTE_REQUEST_ID)return;if(!regionFresh()){checkRegionFreshness();return;}if(!r.ok)throw new Error(j.error||j.detail||String(r.status));
    const routeFresh=window.SnowmobileComparison?.bundleFresh({generatedAt:j.generatedAt})===true;
    const routeClosureVerified=routeFresh&&j.closureVerification===true;
    const routeSeasonActive=j.season?.active===true;
    const exportContext={route:j.route,stops:ROUTE_POINTS.map(p=>({lat:p.lat,lng:p.lng,label:p.label})),region:DATA.key,generatedAt:j.generatedAt,closureVerified:routeClosureVerified,seasonActive:routeSeasonActive};
    const rejected=window.SnowmobileRoutePicker?.routeEvidence(j.route,{closureVerified:routeClosureVerified,seasonActive:routeSeasonActive})?.inconsistentClosedSegment===true;
    const canExport=!rejected&&window.SnowmobileRouteExport?.validate(j.route,exportContext.stops)?.ok===true;
    LAST_ROUTE_EXPORT=canExport?exportContext:null;
    if(routeFresh){ROUTE_EVIDENCE_AT=j.generatedAt;checkRegionFreshness();}
    host.innerHTML=(routeClosureVerified?'':'<p><strong>Distance planning only.</strong> Current closure verification is unavailable, old or failed. Confirm access with DNR before riding.</p>')+(!routeSeasonActive?'<p><strong>Off-season:</strong> this is a future-trip plan, not permission to ride now.</p>':'')+'<p class="small"><strong>Route data assembled:</strong> '+esc(formatEvidenceTime(j.generatedAt))+' (not a trail inspection or club report date).</p>'+routeResultHtml(j.route,{closureVerified:routeClosureVerified,seasonActive:routeSeasonActive})+(canExport?routeExportUi():'');
    if(j.route?.routable&&MAP&&window.L&&!window.SnowmobileRoutePicker?.routeEvidence(j.route,{closureVerified:routeClosureVerified,seasonActive:routeSeasonActive})?.inconsistentClosedSegment&&j.route.geometry?.coordinates?.length>1){const latlngs=j.route.geometry.coordinates.map(([lon,lat])=>[lat,lon]);ROUTE_LINE=L.polyline(latlngs,{color:ROUTE_MARK_COLOR,weight:6,opacity:.95,dashArray:'1 8',lineCap:'round',interactive:false}).addTo(MAP);try{MAP.fitBounds(ROUTE_LINE.getBounds(),{padding:[25,25]});}catch{}}
    ROUTE_BUSY=false;setRouteMode(false);setRouteHint(j.route?.routable?'Route built. Edit stops to adjust it, or Start over for a new route.':'These stops could not form a complete route. Edit stops or undo the last stop.');scrollRouteElement(host);track('snowmobile_route_computed',{region:DATA.key,routable:Boolean(j.route?.routable),stop_count:ROUTE_POINTS.length,miles:j.route?.distanceMiles??null});
  }catch(e){if(requestId!==ROUTE_REQUEST_ID)return;host.innerHTML=`<p><strong>Route unavailable.</strong> ${esc(e.name==='AbortError'?'The request timed out. Your stops are saved; choose Build route to retry.':e.message||'Please try again.')}</p>`;ROUTE_BUSY=false;setRouteMode(true);setRouteHint('Your stops are saved. Choose Build route to retry, or edit your stops.');track('snowmobile_route_error',{region:DATA.key,message:String(e.message||e).slice(0,120)});}
  finally{clearTimeout(timer);if(requestId===ROUTE_REQUEST_ID){ROUTE_ABORT=null;ROUTE_BUSY=false;syncRouteControls();}}
}
// Parking points are independent DNR asset records. In particular, do not
// insert them into ROUTE_POINTS, JUNCTIONS_BY_ID or the Rust/JS trail graph.
let PARKING_LAYER=null,PARKING_RESULTS=[];
function parkingSourceLink(){return '<a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where" target="_blank" rel="noopener">Check the DNR snowmobile map</a>';}
function accessEvidence(site){
  return site.accessEvidence||{grade:'ASSET_ONLY',reason:'No reviewed second-source parking-to-trail association for this location',trailCodes:[],countyMap:null};
}
function accessLabel(site){
  const e=accessEvidence(site);
  if(e.grade==='DNR_MAP_PAIRED')return 'DNR county-map parking / trail pairing';
  if(e.grade==='OPERATOR_PAIRED')return 'Public trailhead independently documented';
  if(e.grade==='SOURCE_CONFLICT')return 'DNR records need reconciliation';
  return 'DNR parking asset only';
}
function drawParkingPins(sites){
  PARKING_LAYER?.remove?.();PARKING_LAYER=null;
  if(!MAP||!window.L||!L.layerGroup||!L.circleMarker)return;
  const group=L.layerGroup();
  for(const site of sites){
    const e=accessEvidence(site),view=window.SnowmobileParking?.locationUrl(site);
    const url=['DNR_MAP_PAIRED','OPERATOR_PAIRED'].includes(e.grade)?window.SnowmobileParking?.directionsUrl(site):null;
    const pin=L.circleMarker([site.lat,site.lon],{radius:9,color:'#fff',weight:2,fillColor:(e.grade==='DNR_MAP_PAIRED'||e.grade==='OPERATOR_PAIRED')?'#245c80':'#70509d',fillOpacity:.97});
    const popup='<strong>'+esc(site.name)+'</strong><p>'+esc(accessLabel(site))+'. Access from this lot to a legal trail has not been field-verified.</p>'+
      (e.countyMap?'<a href="'+esc(e.countyMap)+'" target="_blank" rel="noopener">Official county trail and parking map</a><br>':'')+
      (e.publicSource?'<a href="'+esc(e.publicSource)+'" target="_blank" rel="noopener">City public trailhead inventory</a><br>':'')+
      (view?'<a href="'+view+'" target="_blank" rel="noopener noreferrer">View DNR parking location in Google Maps</a><br>':'')+
      (url?'<a href="'+url+'" target="_blank" rel="noopener noreferrer">Directions toward mapped parking; verify entrance</a>':'');
    pin.bindPopup?.(popup);pin.addTo(group);
  }
  group.addTo(MAP);PARKING_LAYER=group;
}
function parkingCard(site){
  const e=accessEvidence(site),view=window.SnowmobileParking?.locationUrl(site);
  const url=['DNR_MAP_PAIRED','OPERATOR_PAIRED'].includes(e.grade)?window.SnowmobileParking?.directionsUrl(site):null;
  const comment=site.directionsNote?'<p class="parking-location-note">'+esc(site.directionsNote)+'</p>':'';
  const nearby=Number.isFinite(site.nearMiles)?site.nearMiles.toFixed(2)+' mi straight-line from the nearest mapped trail':'Trail proximity not established';
  const code=e.grade==='DNR_MAP_PAIRED'?e.trailCodes.join(', '):'';
  const paired=e.grade==='DNR_MAP_PAIRED';
  const operator=e.grade==='OPERATOR_PAIRED';
  const published=e.published?e.published:'date not recorded';
  const tier='<div class="access-evidence-status '+(paired?'access-paired':e.grade==='SOURCE_CONFLICT'?'access-conflict':'access-unpaired')+'"><strong>'+esc(accessLabel(site))+'</strong>'+
    (paired?'<span>Official county map identifies parking for '+esc(code)+' · map updated '+esc(published)+'</span>':
    operator?'<span>City recreation inventory documents trailer parking; local tourism confirms the downtown trailhead. Not an inspected winter entrance.</span>':
    '<span>'+(e.grade==='SOURCE_CONFLICT'?'Live asset and reviewed map descriptions disagree; use the DNR map directly.':'No second-source parking/trail pairing established for this record.')+'</span>')+'</div>';
  const mapRef=e.countyMap?'<a href="'+esc(e.countyMap)+'" target="_blank" rel="noopener" data-parking-map="'+site.id+'">DNR '+esc(e.county||'county')+' parking map</a>':'';
  const operatorLinks=e.operatorSource&&e.publicSource?'<a href="'+esc(e.publicSource)+'" target="_blank" rel="noopener">City parking facilities</a><a href="'+esc(e.operatorSource)+'" target="_blank" rel="noopener">Gaylord riding and crossing rules</a>':'';
  const trailLookup=paired?'<button type="button" class="parking-trail-search" data-parking-trail="'+esc(e.trailCodes[0])+'">Find '+esc(e.trailCodes[0])+' route junctions</button>':'';
  const checkNote=paired?'<p class="parking-access-note">'+esc(e.locationNote)+'. This is an official parking-to-trail <em>map listing</em>, not a surveyed or legally verified connection from the lot. Confirm signs, current restrictions and a lawful approach on arrival.</p>':
    operator?'<p class="parking-access-note">'+esc(e.locationNote)+' Current plowing, open access, and legal crossings require checks immediately before riding.</p>':
    '<p class="parking-access-note">This is a DNR-listed parking location near a mapped trail, not proof of a trail entrance. Confirm the lot, approach and permissions with DNR or the local groomer.</p>';
  const season=DATA?.season?.active===false?'<p class="parking-season-note">Off-season: not authorization to ride.</p>':
    DATA?.closures?.verified!==true?'<p class="parking-season-note">Current closure checks incomplete; verify directly with DNR.</p>':'';
  return '<article class="parking-card" data-lot="'+site.id+'"><div class="parking-card-top"><strong>'+esc(site.name)+'</strong><span>DNR asset #'+site.id+'</span></div>'+
    tier+'<p class="parking-distance">Approximately '+esc(nearby)+' ('+esc(site.nearTrail||'DNR trail')+')</p>'+
    comment+checkNote+season+
    '<div class="parking-actions">'+(view?'<a href="'+view+'" target="_blank" rel="noopener noreferrer" data-parking-location="'+site.id+'">View DNR parking location in Google Maps</a>':'')+
    (url?'<a href="'+url+'" target="_blank" rel="noopener noreferrer" data-parking-directions="'+site.id+'">Directions toward mapped parking</a>':'')+
    mapRef+operatorLinks+trailLookup+(MAP?'<button type="button" class="parking-map-focus" data-parking-focus="'+site.id+'">Show on map</button>':'')+'</div></article>';
}
// Reorder only the displayed list. An exact county-map listing can come
// first, but distance and access evidence never change with the map choice.
function rankParking(){
  const note=$('#parking-match'),host=$('#parkingResults'),picker=$('#k-town');
  if(!note||!host||!picker||!PARKING_RESULTS.length)return;
  const trail=picker.value.startsWith('trail-')?picker.selectedOptions[0].textContent:'';
  const code=trail.replaceAll(' ','');
  const listed=site=>code&&accessEvidence(site).grade==='DNR_MAP_PAIRED'&&accessEvidence(site).trailCodes.includes(code);
  const ordered=PARKING_RESULTS.slice().sort((a,b)=>Number(!!listed(b))-Number(!!listed(a)));
  const count=ordered.filter(listed).length;
  note.hidden=!trail;
  note.textContent=count?`${trail} · ${count} county-map parking listing${count===1?'':'s'} first. Check plowing and access before towing.`:
    `No exact county-map listing for ${trail} in these results. Showing regional lots.`;
  const cards=[...host.querySelectorAll('.parking-card')];
  if(cards.length!==ordered.length)return;
  const byId=new Map(cards.map(card=>[card.dataset.lot,card]));
  for(const site of ordered.reverse()){
    const card=byId.get(String(site.id));
    if(card){card.classList.toggle('trail-paired',Boolean(listed(site)));host.prepend(card);}
  }
}
async function loadParking(){
  const status=$('#parkingStatus'),host=$('#parkingResults'),button=$('#loadParking');
  if(!status||!host||!DATA||REGION_EXPIRED)return;
  if(!window.SnowmobileParking){status.textContent='Parking finder unavailable. Check the official DNR map.';return;}
  const note=$('#parking-match');if(note)note.hidden=true;
  status.textContent='Checking the Michigan DNR snowmobile parking records…';if(button)button.disabled=true;
  host.innerHTML='';PARKING_LAYER?.remove?.();PARKING_LAYER=null;PARKING_RESULTS=[];
  try{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12500);
    let response;
    try{response=await fetch('/api/snowmobile-parking',{signal:controller.signal});}
    finally{clearTimeout(timer);}
    const body=await response.json();
    if(!response.ok||!Array.isArray(body.sites)||body.accessStatus!=='NOT_VERIFIED')throw Error('The official parking inventory could not be checked.');
    if(!regionFresh()){checkRegionFreshness();return;}
    const result=window.SnowmobileParking.nearParking(body.sites,DATA.scoredGeometry,80,.9);
    const reviewed=window.SnowmobileAccessEvidence?.reconcile(result.matches)||result.matches.map(site=>({...site,accessEvidence:{grade:'ASSET_ONLY',trailCodes:[]}}));
    reviewed.sort((a,b)=>{
      const rank=e=>accessEvidence(e).grade==='OPERATOR_PAIRED'?0:accessEvidence(e).grade==='DNR_MAP_PAIRED'?1:accessEvidence(e).grade==='ASSET_ONLY'?2:3;
      return rank(a)-rank(b)||a.nearMiles-b.nearMiles||a.id-b.id;
    });
    PARKING_RESULTS=reviewed.slice(0,40);
    if(!PARKING_RESULTS.length){
      status.innerHTML='No DNR snowmobile parking records matched within 0.9 straight-line mile of this region’s mapped trail lines. This does not mean there is no parking. '+parkingSourceLink()+'.';
    }else{
      const time=body.sourceCheckedAt?new Date(body.sourceCheckedAt).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}):'source check time unavailable';
      const paired=PARKING_RESULTS.filter(x=>['DNR_MAP_PAIRED','OPERATOR_PAIRED'].includes(accessEvidence(x).grade)).length;
      status.textContent=result.total+' DNR-listed snowmobile parking assets (public-owner) are within 0.9 mi straight-line of mapped trails. '+paired+' of the displayed records have independently corroborated county-map or public-trailhead evidence. Source checked '+time+'. No physical entrance, lot plowing or trailer capacity has been verified.';
      host.innerHTML=PARKING_RESULTS.map(parkingCard).join('');
      if(result.total>PARKING_RESULTS.length)host.innerHTML+='<p class="small">Showing '+PARKING_RESULTS.length+' of '+result.total+' nearby locations, with source-corroborated public trailheads and county-map entries first. '+parkingSourceLink()+' for the full DNR inventory.</p>';
      rankParking();
      drawParkingPins(PARKING_RESULTS);
    }
    track('snowmobile_parking_source_checked',{region:DATA.key,source_records:body.sourceRecords,regional_matches:result.total});
  }catch(e){
    status.innerHTML='<strong>DNR parking data unavailable.</strong> No parking locations have been guessed. '+parkingSourceLink()+' before leaving.';
    host.innerHTML='';track('snowmobile_parking_source_error',{region:DATA.key});
  }finally{if(button)button.disabled=false;}
}

// Loop finder: draw one server-computed closed ride in the same map plan and
// export slot the stop-by-stop planner uses, so only one plan is ever shown.
function showLoopPlan({option,payload,start,halfwayLabel,userInitiated}){
  const host=routeResultHost();if(!host||!DATA||!window.SnowmobileLoopFinder||!regionFresh())return;
  clearRoutePoints();setRouteMode(false);
  const fresh=window.SnowmobileComparison?.bundleFresh({generatedAt:payload.generatedAt})===true;
  const closureVerified=fresh&&payload.closureVerification===true,seasonActive=payload.season?.active===true;
  const stops=window.SnowmobileLoopFinder.exportStops(option,start,halfwayLabel);
  const rejected=window.SnowmobileRoutePicker?.routeEvidence(option,{closureVerified,seasonActive})?.inconsistentClosedSegment===true;
  const canExport=!rejected&&window.SnowmobileRouteExport?.validate(option,stops)?.ok===true;
  LAST_ROUTE_EXPORT=canExport?{route:option,stops,region:DATA.key,generatedAt:payload.generatedAt,closureVerified,seasonActive}:null;
  if(fresh){ROUTE_EVIDENCE_AT=payload.generatedAt;checkRegionFreshness();}
  host.hidden=false;
  host.innerHTML=(closureVerified?'':'<p><strong>Distance planning only.</strong> Current closure verification is unavailable, old or failed. Confirm access with DNR before riding.</p>')+(!seasonActive?'<p><strong>Off-season:</strong> this is a future-trip plan, not permission to ride now.</p>':'')+'<p class="small"><strong>Loop start and finish:</strong> '+esc(start.label)+'. <strong>Route data assembled:</strong> '+esc(formatEvidenceTime(payload.generatedAt))+' (not a trail inspection or club report date).</p>'+routeResultHtml(option,{closureVerified,seasonActive})+(canExport?routeExportUi():'');
  if(MAP&&window.L&&!rejected){
    const latlngs=option.geometry.coordinates.map(([lon,lat])=>[lat,lon]);
    ROUTE_LINE=L.polyline(latlngs,{color:ROUTE_MARK_COLOR,weight:6,opacity:.95,dashArray:'1 8',lineCap:'round',interactive:false}).addTo(MAP);
    const marker=L.circleMarker([start.lat,start.lon],{radius:9,color:'#2a1c0a',weight:2,fillColor:ROUTE_MARK_COLOR,fillOpacity:.95,interactive:false}).addTo(MAP);
    marker.bindTooltip?.('Start',{permanent:true,direction:'top',className:'route-stop-label'});ROUTE_MARKERS.push(marker);
    try{MAP.fitBounds(ROUTE_LINE.getBounds(),{padding:[25,25]});}catch{}
  }
  setRouteHint('Loop drawn on the map. Choose another loop option to compare, or Plan a route to pick your own stops.');
  if(userInitiated)scrollRouteElement($('#map'));
}
function clearLoopPlan(){clearRoutePoints();updateRouteAvailability();}
if(window.SnowmobileLoopFinder)LOOPS=window.SnowmobileLoopFinder.createController({
  doc:document,getData:()=>DATA,esc,track,
  findJunctions:(features,query,component,limit)=>window.SnowmobileRoutePicker?window.SnowmobileRoutePicker.findJunctions(features,query,component,limit):[],
  junctionById:id=>{routeAvailable();return JUNCTIONS_BY_ID.get(id)||null;},
  showPlan:showLoopPlan,clearPlan:clearLoopPlan,
  fetchJson:async(url,signal)=>{const r=await fetch(url,{signal});return {ok:r.ok,json:await r.json()};}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkRegionFreshness();});
window.addEventListener?.('pageshow',checkRegionFreshness);
window.addEventListener?.('focus',checkRegionFreshness);
document.addEventListener('click',checkRegionFreshness,true);
document.addEventListener('keydown',checkRegionFreshness,true);
document.addEventListener('keydown',e=>{LOOPS?.handleKey(e);});

document.addEventListener('input',e=>{if(LOOPS?.handleInput(e))return;if(e.target?.id==='junctionSearch')renderJunctionMatches();});
document.addEventListener('click',e=>{
  const follow=e.target?.closest?.('[data-follow-trail]');
  if(follow&&regionFresh()&&!ROUTE_MODE){setTownView('trail-'+follow.dataset.followTrail);return;}
  const townLink=e.target?.closest?.('[data-town-junction-lat][data-town-junction-lon]');
  if(townLink&&MAP){
    const lat=Number(townLink.dataset.townJunctionLat),lon=Number(townLink.dataset.townJunctionLon);
    if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180){
      e.preventDefault(); MAP.setView([lat,lon],Math.max(12,MAP.getZoom?.()||10));
      $('#map')?.scrollIntoView?.({block:'center',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      track('snowmobile_town_map_focus',{region:DATA?.key||window.SNOWMOBILE_REGION||'unknown'});
    }
    return;
  }
  if(LOOPS?.handleClick(e))return;
  if(e.target?.id==='downloadRouteGpx'){downloadRouteGpx();return;}
  if(e.target?.id==='copyRouteSummary'){copyRouteSummary();return;}
  if(e.target?.id==='loadParking')loadParking();
  const accessSearch=e.target?.closest?.('[data-parking-trail]');
  if(accessSearch){
    const trail=accessSearch.getAttribute('data-parking-trail'),input=$('#junctionSearch');
    if(input&&/^L[ P]*\d|^U[ P]*\d/i.test(trail||'')){
      input.value=trail;renderJunctionMatches();input.focus?.();
      input.scrollIntoView?.({block:'center',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      track('snowmobile_parking_trail_lookup',{region:DATA?.key||'unknown'});
    }
  }

  const parkingFocus=e.target?.closest?.('[data-parking-focus]');
  if(parkingFocus&&MAP){const site=PARKING_RESULTS.find(p=>String(p.id)===parkingFocus.getAttribute('data-parking-focus'));if(site){MAP.setView?.([site.lat,site.lon],Math.max(MAP.getZoom?.()||10,12));$('#map')?.scrollIntoView?.({block:'center',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});track('snowmobile_parking_map_focus',{region:DATA?.key});}}
  if(e.target?.id==='mapMoveToggle'&&MAP?.dragging){const next=e.target.getAttribute('aria-pressed')!=='true';if(next)MAP.dragging.enable();else MAP.dragging.disable();e.target.setAttribute('aria-pressed',String(next));e.target.textContent=next?'Scroll page':'Move map';track('snowmobile_map_drag_toggle',{enabled:next});}
  if(e.target?.id==='closeRouteLoop'&&ROUTE_MODE&&!ROUTE_BUSY&&ROUTE_POINTS.length>=2&&ROUTE_POINTS.length<12){const first=ROUTE_POINTS[0];if(first?.junctionId!==ROUTE_POINTS.at(-1)?.junctionId)onMapClick({junction:{id:first.junctionId,component:first.component,label:first.label},latlng:{lat:first.lat,lng:first.lng}});}
  const choice=e.target?.closest?.('[data-junction-choice]');if(choice){selectSearchedJunction(choice.getAttribute('data-junction-choice'));return;}
  if(e.target?.id==='toggleSnowDepth')toggleSnowDepth();if(e.target?.id==='routeModeToggle')toggleRouteMode();if(e.target?.id==='clearRoute')clearRoute();if(e.target?.id==='buildRoute')computeRoute();if(e.target?.id==='undoRoute')undoRoute();if(e.target?.id==='editRoute')editRoute();
  if(e.target?.id==='checkDrive'){const origin=ORIGIN_SEARCH?.getSelected();if(origin)checkOrigin(origin.point,origin.label);else{const host=$('#personalDrive');if(host)host.textContent='Type a starting town and choose the correct result before checking the trip.';$('#originPreset')?.focus?.();}}
  if(e.target?.id==='useMyLocation'){
    const host=$('#personalDrive');if(!navigator.geolocation){if(host)host.textContent='Browser location is unavailable.'}
    else{if(host)host.textContent='Requesting your location…';navigator.geolocation.getCurrentPosition(pos=>checkOrigin(`${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`,'Your location'),()=>{if(host)host.textContent='Location was not shared. Type a starting town instead.'},{enableHighAccuracy:false,timeout:10000,maximumAge:300000})}
  }
  const a=e.target?.closest?.('[data-source-name]');if(a)track('snowmobile_source_verify',{source:a.getAttribute('data-source-name')||'unknown'});
});
function inheritTrip(){
  const params=new URLSearchParams(window.location.search),id=params.get('origin');
  const max=params.get('maxDrive'),allowed=['2','3','4','6','10'];
  if(allowed.includes(max))$('#maxDrive').value=max;
  if(!id||!ORIGIN_SEARCH)return;
  const legacy=window.SnowmobileComparison.ORIGINS.find(o=>o.id===id);
  if(legacy){
    // Keep existing outbound links operational after removing the seven-city dropdown.
    window.SnowmobileCitySearch.load().then(data=>{
      const named=data.places.find(p=>p.state==='MI'&&window.SnowmobileCitySearch.norm(p.name)===window.SnowmobileCitySearch.norm(legacy.label));
      if(named)return ORIGIN_SEARCH.selectById(named.id).then(()=>checkOrigin(named.point,named.label));
      $('#originPreset').value=legacy.label+', MI';
      checkOrigin(legacy.point,legacy.label);
    }).catch(()=>{const host=$('#personalDrive');if(host)host.textContent='Place index is unavailable; select a verified origin to check this trip.';});
    return;
  }
  if(!/^(?:mi|wi|oh|in|il|mn|pa|ny)-\d{7}$/.test(id)&&!/^mi-trail-[a-z0-9-]+$/.test(id))return;
  ORIGIN_SEARCH.selectById(id).then(origin=>{if(origin)checkOrigin(origin.point,origin.label);})
    .catch(()=>{const host=$('#personalDrive');if(host)host.textContent='Named starting place could not be verified. Type a town to choose again.';});
}
// Keep direct map and parking links in view as the reports above them expand.
// Stop following a link immediately if the visitor starts browsing elsewhere.
function followEntry(){
  const hash=window.location?.hash;
  if(!['#map','#parkingPlanner','#ride-plan'].includes(hash))return;
  const target=hash==='#map'?($('#trail-frame')||$(hash)):$(hash);
  if(!target||!window.ResizeObserver)return;
  const align=()=>{if(location.hash===hash)target.scrollIntoView({block:'start',behavior:'instant'});};
  const observer=new ResizeObserver(align);
  const events=['wheel','keydown','pointerdown','touchstart','hashchange','pagehide'];
  function stop(){
    observer.disconnect();
    for(const name of events)window.removeEventListener(name,stop);
  }
  observer.observe(document.body);
  for(const name of events)window.addEventListener(name,stop,{passive:true});
  setTimeout(stop,26000);
}
window.addEventListener?.('hashchange',()=>{
  if(location.hash==='#parkingPlanner'&&regionFresh()&&!PARKING_RESULTS.length&&!$('#loadParking')?.disabled)loadParking();
});
async function load(){
  const key=window.SNOWMOBILE_REGION;
  followEntry();
  try{const r=await fetch(`/api/snowmobile?region=${encodeURIComponent(key)}&v=20261005-junction-dots-5`,globalThis.AbortSignal?.timeout?{signal:AbortSignal.timeout(25000)}:undefined);const payload=await r.json();if(!r.ok)throw new Error(payload.detail||payload.error||r.status);const d={...payload.region,season:payload.season,sources:payload.sources,generatedAt:payload.generatedAt,truthBoundary:payload.truthBoundary,operational:payload.operational};render(d);inheritTrip();
    if(window.location?.hash==='#parkingPlanner'&&regionFresh())loadParking();
  }
  catch(e){mapFallback('The trail report could not load.');mapStatus('Check the DNR map or refresh this page to try again.');
    const cv=$('#closureVerify');if(cv)cv.textContent='Closure feed unavailable. Verify with DNR before towing.';
    const retry=$('#map-status');if(retry?.append){const btn=document.createElement('button');btn.type='button';btn.textContent='Retry';btn.onclick=()=>location.reload();retry.append(btn);}
    $('#status').textContent='DATA UNAVAILABLE';$('#drive').innerHTML='<strong>No ride recommendation.</strong> Live source verification failed, so the page is not substituting guessed conditions.';updateRouteAvailability();setRouteHint('Trail route planning is unavailable while the source data cannot be loaded. Use the official DNR trail maps below.');const segHead=$('#segments'); if(segHead)segHead.innerHTML='<p>'+esc(e.message)+'</p>';}
}
if(window.SnowmobileCitySearch)ORIGIN_SEARCH=window.SnowmobileCitySearch.attach($('#originPreset'),$('#originPresetResults'),{mode:'places',onClear:()=>{const host=$('#personalDrive');if(host)host.textContent='Choose a matching town, then check the drive.';},onInvalid:message=>{const host=$('#personalDrive');if(host)host.textContent=message;}});
const clubHost=$('#clubStaging');
if(clubHost&&window.SnowmobileClubStaging)window.SnowmobileClubStaging.render(clubHost);
load();