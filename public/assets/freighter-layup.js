/* Great Lakes Freighter Winter Layup Explorer — source-first historical release.
   Deliberately does not query AIS or infer any present-day position from historical records.
   Map markers represent APPROXIMATE HARBOR reference points, NEVER a dock or navigation waypoint. */
(() => {
 'use strict';
 const $ = id => document.getElementById(id);
 const state = {archive:null,biographies:null,season:null,liveLedger:null,aisActivity:[],aisCheckedAt:null,aisLoaded:false,aisPartial:false,aisMonitoredHarbors:null,aisExpanded:false,query:'',berth:'all',selected:null,activeHarbor:'all',map:null,markerLayer:null,markers:[],tiles:null,locMarker:null};
 const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const text = (tag,content) => {const el=document.createElement(tag);el.textContent=content;return el};
 // Detroit November 1 is the live shipping winter boundary. This is a
 // calendar label only; it never implies any vessel is laid up.
 const winterForDate=(date=new Date())=>{
  const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',year:'numeric',month:'2-digit'}).formatToParts(date);
  const year=Number(p.find(x=>x.type==='year')?.value),month=Number(p.find(x=>x.type==='month')?.value);
  const first=year-(month<11?1:0);
  return first+'-'+String((first+1)%100).padStart(2,'0');
 };
 const winterLabel=id=>'Winter '+id.slice(0,4)+'–20'+id.slice(-2);
 const latestArchive=()=>state.archive?.seasons.filter(s=>s.state==='historical_snapshot'&&s.records?.length)
  .sort((a,b)=>b.id.localeCompare(a.id))[0]||null;
 function ensureCurrentSeason(id){
  let s=state.archive.seasons.find(x=>x.id===id);
  if(s&&s.state==='historical_snapshot')return false;
  if(!s){
   s={id,label:winterLabel(id),state:'upcoming_unconfirmed',records:[],
      note:'Current winter is awaiting its source ledger, not proof of empty harbors.'};
   state.archive.seasons.push(s);
  }
  return true;
 }
 const seasonData = () => state.archive.seasons.find(x=>x.id===state.season);
 const allSeasonRecords = () => seasonData()?.records || [];
 const records = () => allSeasonRecords().filter(v=>v.status!=='departed_current');
 const harbor = id => state.archive.harbors.find(h=>h.id===id);
 const policy=()=>window.FreighterLayupModel;
 const filtered = () => records().filter(v=>(state.activeHarbor==='all'||v.harborId===state.activeHarbor) &&
   (state.berth==='all'||v.berth===state.berth) && policy().matchesSearch(v,state.query));

 const fmtAIS = timestamp => {const d=new Date(timestamp);return Number.isFinite(d.valueOf())?d.toLocaleString('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}):'time unavailable'};
 const fmt = date => {if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return 'date not recorded';return new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})};
 const shipSVG = '<svg class="ship-illustration" viewBox="0 0 300 120" aria-hidden="true"><path fill="#234c59" d="M14 65h25l8 15h195l32-30h14l-24 44H56z"/><path fill="#457e87" d="M48 58V29h37v29z"/><path fill="#2f6370" d="M57 20h10v9H57z"/><path fill="#9dbfc0" d="M55 36h10v7H55zm16 0h8v7h-8z"/><path stroke="#497782" stroke-width="4" d="M105 68h115M90 60h151"/><path stroke="#bed6d7" stroke-width="3" d="M30 102h244"/></svg>';
 function photoHTML(v,detail=false){
   const p=v.photo;
   if(!p)return shipSVG;
   const url=p.thumbUrl||('https://commons.wikimedia.org/wiki/Special:Redirect/file/'+encodeURIComponent(p.file)+'?width=960');
   return '<span class="fallback-ship" hidden>'+shipSVG+'</span><img loading="lazy" decoding="async" src="'+esc(url)+'" alt="'+esc(p.alt)+'" onerror="this.hidden=true;this.previousElementSibling.hidden=false">';
 }
 function vesselCard(v){
   const selected=v.id===state.selected,h=harbor(v.harborId),biog=state.biographies?.profiles?.some(p=>p.id===v.id);
   const words=v.name.replace(/[^A-Za-z0-9 ]/g,' ').trim().split(/\s+/).filter(Boolean);
   const initials=(words.length>1?words[0][0]+words.at(-1)[0]:v.name.slice(0,2)).toUpperCase();
   const facility=(v.berth||'').split(' — ')[0].trim();
   const genericBerth=/^(Milwaukee harbor|Owen Sound harbor|Port of Toledo|Harbor report|Harbor area)$/i.test(facility);
   const cardBerth=genericBerth||!facility?h.name:facility+' · '+h.name;
   // To-scale silhouette from the fleet specs file when the experience layer is present; the monogram stays as the hull mark.
   const fleet=window.WinterFleet,spec=fleet?.specFor(v.id),art=fleet?fleet.cardArt(v):'';
   const specLine=spec?'<p class="spec">'+esc(spec.lengthFt.toLocaleString()+' ft · '+spec.beamFt+' ft beam · built '+spec.built+(spec.fleet?' · '+spec.fleet:''))+'</p>':'';
   const cardPhoto=v.photo?'<div class="ship-card-photo">'+photoHTML(v)+'<span class="ship-photo-credit">'+esc(v.photo.creator)+'</span></div>':'';
   return '<article class="ship-card'+(selected?' is-selected':'')+'" data-card="'+esc(v.id)+'">'+cardPhoto+'<div class="ship-art">'+art+'<span class="ship-monogram" aria-hidden="true">'+esc(initials)+'</span></div><div class="ship-card-copy"><h3>'+esc(v.name)+'</h3><p class="berth">'+esc(cardBerth)+'</p>'+specLine+'<button type="button" data-ship="'+esc(v.id)+'" aria-label="Read '+esc(v.name)+' layup history">Explore vessel record →</button>'+(biog?'<a class="ship-biography-link" href="/great-lakes-freighter-winter-layup/vessels/'+esc(v.id)+'/">Full biography ↗</a>':'')+'</div></article>';
 }

 function activeRecordsFromLedger(ledger,archive){
   const prior=archive.seasons.flatMap(s=>s.records||[]);
   const latest=new Map();
   for(const ev of ledger.events||[]){
     if(!ev?.vessel?.key||!archive.harbors.some(h=>h.id===ev.harborId))continue;
     if(!latest.has(ev.vessel.key))latest.set(ev.vessel.key,[]);
     latest.get(ev.vessel.key).push(ev);
   }
   return [...latest.entries()].map(([key,events])=>{
     events.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
     const last=events.at(-1),old=prior.find(r=>r.id===key);
     const arrival=[...events].reverse().find(e=>e.kind==='arrival');
     const latestLocation=[...events].reverse().find(e=>e.kind==='arrival'||e.kind==='berth_change');
     const source=latestLocation?.source||last.source,confirmed=Boolean(latestLocation&&latestLocation.confidence==='confirmed'&&latestLocation.harborId===last.harborId&&['port_authority','operator','operator_statement','official_agency','maritime_historical_society','local_maritime_museum'].includes(latestLocation.source?.class));
     const named=latestLocation?.harborId===last.harborId&&typeof latestLocation.berth==='string'&&latestLocation.berth.trim()&&
       ['facility_reported','dock_documented'].includes(latestLocation.berthPrecision);
     return {id:key,name:last.vessel.name,aliases:old?.aliases||[],identity:old?.identity||{key,imo:null,mmsi:null},
       harborId:last.harborId,berth:named?latestLocation.berth:'Harbor report — specific berth not verified',
       berthPrecision:named?(confirmed&&latestLocation.berthPrecision==='dock_documented'?'dock_documented':'facility_reported'):'berth_unverified',
       locationDate:latestLocation?.date||last.date,status:last.kind==='departure'?'departed_current':confirmed?'confirmed_current':'reported_current',
       statusAsOf:last.date,evidenceClass:source.class,evidence:{url:source.url,title:source.title,publisher:source.publisher,published:latestLocation?.date||last.date},
       summary:last.summary+(last.kind==='departure'?' The winter berth is no longer current.':' Dated evidence; no live position is implied.'),
       events:events.map(e=>({date:e.date,type:e.kind,text:e.summary,source:e.source.url,sourceClass:e.source.class})),
       storyFacts:old?.storyFacts||[],photo:old?.photo||null};
   });
 }
 function mountLedger(data){
   if(data?.schemaVersion!==1||!/^\d{4}-\d{2}$/.test(data.season)||!Array.isArray(data.events)||!Array.isArray(data.previousSeasons))return false;
    if(data.events.some(e=>!e?.id||!e?.vessel?.key||!e?.vessel?.name||!/^\d{4}-\d{2}-\d{2}$/.test(e.date||'')||!['arrival','berth_change','maintenance','departure','status_update'].includes(e.kind)||!['confirmed','reported'].includes(e.confidence)||!/^https:\/\//.test(e.source?.url||'')||!e.source?.publisher|| (e.confidence==='confirmed'&&!['port_authority','operator','operator_statement','official_agency','maritime_historical_society','local_maritime_museum'].includes(e.source?.class))))return false;
   const candidate={...state.archive,seasons:state.archive.seasons.map(s=>({...s,records:s.records.slice()}))};
   if(data.season!==winterForDate())return false; // stale ledger never becomes live
   let season=candidate.seasons.find(s=>s.id===data.season);
   if(!season){
    season={id:data.season,label:winterLabel(data.season),state:'upcoming_unconfirmed',
      records:[],note:'Awaiting source-dated winter reports.'};
    candidate.seasons.push(season);
   }
   if(season.state==='historical_snapshot')return false;
   // A new winter can show live sourced reports without mutating last winter's archive.
   const stories=activeRecordsFromLedger(data,candidate);
   season.records=stories;
   season.state=stories.length?'active_current':'upcoming_unconfirmed';
   season.note=stories.length?'Live season: source-dated winter reports only, separate from AIS activity.':'No source-confirmed layup arrivals in the new-season ledger yet. AIS harbor traffic does not prove layup.';
   const historic=data.previousSeasons||[];
   for(const past of historic){
    if(!/^\d{4}-\d{2}$/.test(past.season)||!Array.isArray(past.events)||past.season>=data.season)continue;
    const existing=candidate.seasons.find(s=>s.id===past.season);
    if(existing?.state==='historical_snapshot')continue;
    if(existing?.records?.length)return false;
    const records=activeRecordsFromLedger({...data,events:past.events},candidate).map(v=>({...v,status:v.status==='confirmed_current'?'confirmed_historical':'reported_historical'}));
    const snapshot={id:past.season,label:winterLabel(past.season),state:'historical_snapshot',
      asOf:past.season,records,note:'No documented reports do not establish empty harbors.'};
    if(existing)Object.assign(existing,snapshot);else candidate.seasons.push(snapshot);
   }
   if(policy().validateRegistry(candidate).length)return false;
   state.archive=candidate;
   state.liveLedger=data;
   // Tell the experience layer which ships the dated ledger currently places in winter berths.
   document.dispatchEvent(new CustomEvent('layup:fleet',{detail:{season:data.season,ships:stories.filter(v=>v.status!=='departed_current').map(v=>({id:v.id,name:v.name,harborId:v.harborId,confirmed:v.status==='confirmed_current'})),departed:stories.filter(v=>v.status==='departed_current').length,updatedAt:data.updatedAt||null}}));
   return true;
 }
 function renderLiveDesk(){
   const nowActive=Boolean(state.liveLedger);
   const view=$('winter-live');
   if(!view)return;
   view.hidden=!nowActive;
   if(!nowActive)return;
   const events=(state.liveLedger.events||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
   // Preseason or unreported winter: keep the desk visible but lead readers
   // to the sourced archive instead of repeating large empty-state messages.
   view.classList.toggle('is-preseason',events.length===0);
   const starts=Date.parse(state.liveLedger.startedAt||'');
   const beforeStart=Number.isFinite(starts)&&Date.now()<starts;

   const arrival=events.filter(e=>e.kind==='arrival'),departures=events.filter(e=>e.kind==='departure');
   $('live-season').textContent='Winter '+state.liveLedger.season.replace('-', '–20');
   $('live-arrivals').textContent=new Set(arrival.map(e=>e.vessel.key)).size;
   $('live-departures').textContent=new Set(departures.map(e=>e.vessel.key)).size;
   if(state.liveLedger.provisional)$('live-arrivals').textContent=$('live-departures').textContent='—';
   $('live-update-status').textContent=state.liveLedger.provisional
     ?'Current winter source-ledger update pending; no berths can be confirmed or denied yet.'
     :events.length?'Latest sourced update: '+fmt(events[0].date)+'. A dated report, not continuous vessel positioning.':
     (beforeStart?'Winter '+state.liveLedger.season.replace('-', '–20')+' begins November 1. No layups are forecast from last winter; explore the dated archive below.':'No verified arrivals reported in this winter yet. Source checks run seasonally; an empty record is not evidence of empty harbors.');
   $('winter-feed').innerHTML=events.length?events.slice(0,18).map(e=>
     '<article class="winter-update"><span class="winter-date">'+esc(fmt(e.date))+'</span><div><span class="tag'+(e.confidence==='reported'?' tag-reported':'')+'">'+esc(e.confidence==='confirmed'?'Confirmed source':'Reported source')+'</span><h3>'+esc(e.vessel.name)+'</h3><p>'+esc(e.summary)+'</p><a href="'+esc(e.source.url)+'" target="_blank" rel="noopener">Source: '+esc(e.source.publisher)+' ↗</a></div></article>').join(''):
      '<div class="live-empty"><h3>The winter story is about to begin.</h3><p>New ship arrivals will appear here as dated reporting is collected. Past winter berths are not carried over and AIS silence is not evidence of layup.</p><a href="#winter-ais">Watch harbor traffic while the season develops ↓</a></div>';
   if(state.liveLedger.provisional)$('winter-feed').replaceChildren(text('p','The current report list could not be loaded. Try again later or explore a completed winter.'));
   renderAIS();
 }
 function renderAIS(){
   if(!$('ais-watch-list'))return;
   if(!state.aisLoaded){$('ais-watch-status').textContent='AIS harbor activity is loading. These are not confirmed layup records.';return}
   const rows=state.aisExpanded?state.aisActivity:state.aisActivity.slice(0,8);
   const harborScope=state.aisMonitoredHarbors?state.aisMonitoredHarbors+' monitored harbor areas':'monitored harbor areas';
   $('ais-watch-status').textContent=state.aisCheckedAt?'AIS checked '+new Date(state.aisCheckedAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})+(state.aisPartial?' · Partial regional coverage':'')+'. Positions may be delayed.':'AIS is currently unavailable. Dated reporting remains available above.';
   const more=$('ais-show-more');if(more){more.hidden=state.aisActivity.length<=8;more.textContent=state.aisExpanded?'Show fewer AIS vessels':state.aisActivity.length>8?'Show '+(state.aisActivity.length-8)+' more AIS vessels':'';more.setAttribute('aria-expanded',String(state.aisExpanded))}
   $('ais-watch-list').innerHTML=rows.length?rows.map(v=>
    '<li><strong>'+esc(v.name)+'</strong><span>'+esc(harbor(v.harborId)?.name||v.harborId)+'</span><small>'+esc(v.behavior==='moving'?'Under way':v.behavior==='movement_unknown'?'Movement not reported':'Slow/stationary signal')+' · last heard '+esc(fmtAIS(v.seen))+'</small></li>').join(''):
    '<li class="ais-empty">'+(state.aisCheckedAt?'No recent signals returned across '+harborScope+'. This does not mean the winter docks are empty.':'Live AIS feed unavailable. No conclusion can be drawn about '+harborScope+'.')+'</li>';
 }
 async function refreshAIS(){
   if(!$('ais-watch-status'))return;
   $('ais-watch-status').textContent='Checking current harbor AIS signals…';
   try{
     const r=await fetch('/api/freighter-layup-live',{signal:AbortSignal.timeout(15000)});
     if(!r.ok)throw new Error('AIS temporarily unavailable');
     const data=await r.json();
     if(!data.ok||data.notLayupConfirmations!==true||!Array.isArray(data.activity))throw new Error('AIS provider unavailable');
     state.aisActivity=data.activity;
     state.aisCheckedAt=typeof data.checkedAt==='string'&&Number.isFinite(Date.parse(data.checkedAt))?data.checkedAt:null;
     state.aisMonitoredHarbors=Array.isArray(data.harbors)?data.harbors.length:null;
     state.aisPartial=Boolean(data.partial);
   }catch{state.aisActivity=[];state.aisCheckedAt=null;state.aisPartial=false;state.aisMonitoredHarbors=null}
   state.aisExpanded=false;state.aisLoaded=true;renderAIS();
 }
 function populateHarborFilter(){
   const ids=new Set(records().map(v=>v.harborId));
   const harbors=[{id:'all',name:'All harbors'},...state.archive.harbors.filter(h=>ids.has(h.id))];
   $('harbor-filter').replaceChildren(...harbors.map(h=>{const option=document.createElement('option');option.value=h.id;option.textContent=h.name;return option}));
   if(state.activeHarbor!=='all'&&!ids.has(state.activeHarbor))state.activeHarbor='all';
   $('harbor-filter').value=state.activeHarbor;
 }
 function populateBerths(){
   const list=records().filter(r=>state.activeHarbor==='all'||r.harborId===state.activeHarbor);
   const options=['all',...new Set(list.map(r=>r.berth))];
   if(!options.includes(state.berth))state.berth='all';
   $('berth-filter').replaceChildren(...options.map(s=>{const o=document.createElement('option');o.value=s;o.textContent=s==='all'?'All berths':s;return o}));
   $('berth-filter').value=state.berth;
 }
 function renderCards(){
   const list=filtered(),total=policy().totals({...seasonData(),records:records()});
   const scope=state.activeHarbor==='all'?'all sampled harbors':harbor(state.activeHarbor)?.name||'selected harbor';
   $('count-note').textContent=seasonData().state==='upcoming_unconfirmed'||(seasonData().state==='active_current'&&!records().length)?'No confirmed '+seasonData().label+' layups yet. Previous-season docks are not forecasts.':
    'Showing vessels for '+scope+'.';
   $('ship-grid').innerHTML=seasonData().state==='upcoming_unconfirmed'||(seasonData().state==='active_current'&&!records().length)?
     '<div class="current-empty"><h3>'+esc(seasonData().label)+' is still being written.</h3><p>No active winter berth is documented in this season. Departed ships remain in the dated story feed but do not appear as occupied harbor pins. AIS silence does not prove layup.</p>'+(latestArchive()?'<button type="button" id="view-archive" class="small-button">Explore '+esc(latestArchive().label)+' documented records →</button>':'')+'</div>':
     list.length?list.map(vesselCard).join(''):'<div class="empty">No ships match those filters. Clear your search or choose another harbor or berth.</div>';
   const archiveBtn=$('view-archive');if(archiveBtn)archiveBtn.addEventListener('click',()=>{const last=latestArchive();if(last){$('season').value=last.id;setSeason(last.id)}});
   $('ship-grid').querySelectorAll('[data-ship]').forEach(b=>b.addEventListener('click',()=>selectShip(b.dataset.ship,true)));
 }
 function renderStats(){
   const s=seasonData(),count=policy().totals({...s,records:records()});
   $('stat-ships').textContent=count.documented;
   $('stat-harbors').textContent=count.harbors;
   $('stat-year').textContent=count.confirmed+' / '+count.reported;
   const hasActiveRecords=count.documented>0,hasDatedReports=allSeasonRecords().length>0;
   $('season-note').textContent=hasActiveRecords?s.label+' selected.':hasDatedReports
     ?s.label+' selected · no active winter berths remain; dated reports are preserved below.'
     :s.label+' selected · no dated layup records reported yet.';
   if(state.liveLedger?.provisional&&s.id===state.liveLedger.season){
     for(const key of ['stat-ships','stat-harbors','stat-year','live-arrivals','live-departures'])$(key).textContent='—';
     $('season-note').textContent=s.label+' · source list unavailable.';
     $('map-intro').textContent='This winter’s reports could not be loaded. Choose a completed winter to explore the archive.';
     return;
   }
   $('map-intro').textContent=hasActiveRecords
     ?'Select a harbor marker to see its documented vessels.'
     :hasDatedReports
       ?'No active winter berths remain. Dated reports remain in the story feed; this does not mean harbors are empty.'
       :'No dated layup records have been reported for this winter yet. Choose a completed winter to explore the archive.';
 }
 function selectShip(id,scroll){
   const v=records().find(x=>x.id===id);if(!v)return;
   state.selected=id;renderCards();
   const panel=$('ship-detail');
   panel.hidden=false;
   $('detail-title').textContent=v.name;
   const h=harbor(v.harborId),report=policy().classify(v,seasonData());
   const items=(v.events||[]).slice().sort((a,b)=>a.date.localeCompare(b.date)).map(e=>
     '<li><time datetime="'+esc(e.date)+'">'+esc(fmt(e.date))+' · '+esc(e.type.replace(/_/g,' '))+'</time>'+esc(e.text)+' <a href="'+esc(e.source)+'" target="_blank" rel="noopener">Evidence ↗</a></li>').join('');
   const facts=(v.storyFacts||[]).map(f=>'<li>'+esc(f.text)+' <a href="'+esc(f.source)+'" target="_blank" rel="noopener">Source ↗</a></li>').join('');
   const figure=v.photo?'<figure>'+photoHTML(v,true)+'<figcaption>'+esc(v.photo.alt)+' Photo: <a href="'+esc(v.photo.page)+'" target="_blank" rel="noopener">'+esc(v.photo.creator)+'</a> · '+esc(v.photo.license)+(v.photo.licenseUrl?' (<a href="'+esc(v.photo.licenseUrl)+'" target="_blank" rel="noopener">license ↗</a>)':'')+'. Not a photo of this winter’s layup.</figcaption></figure>':
      '<div class="empty"><strong>No rights-verified photograph yet.</strong><p>We would rather show a plain illustration than the wrong ship or an unlicensed image.</p></div>';
   const otherWinters=state.archive.seasons.filter(s=>s.id!==state.season&&s.records.some(rec=>rec.id===v.id)).sort((a,b)=>b.id.localeCompare(a.id));
   const links=otherWinters.map(s=>'<button type="button" class="winter-jump" data-winter="'+esc(s.id)+'" data-vessel="'+esc(v.id)+'">'+esc(s.label)+' · view recorded layup</button>').join('');
   const biography=state.biographies?.profiles?.some(p=>p.id===v.id)?'<p><a class="button small-button" href="/great-lakes-freighter-winter-layup/vessels/'+esc(v.id)+'/">Read '+esc(v.name)+' full ship biography ↗</a></p>':'';
   const warning=report.reported?'<p class="evidence-warning"><strong>Layup reported, not independently confirmed.</strong> '+(v.evidenceClass==='community_report'?'This report is based on local observers.':'This source describes a planned or reported arrival without confirming the final berth.')+' Check the cited source for scope and date.</p>':'';
   $('detail-body').innerHTML='<div class="detail-grid"><div><p class="tag'+(report.reported?' tag-reported':'')+'">'+esc(report.label)+'</p><p><b>Winter berth or facility:</b> '+esc(v.berth)+' · '+esc(h.name)+'</p>'+warning+'<p>'+esc(v.summary)+'</p><p class="note">Source as of '+esc(fmt(v.statusAsOf))+'. Berth precision: '+esc((v.berthPrecision||'unverified').replace(/_/g,' '))+'. This is not the vessel’s current position or proof it remained at that dock afterward.</p><h4>Winter timeline</h4><ol class="timeline">'+items+'</ol>'+(facts?'<h4>From this ship’s story</h4><ul class="fact-list">'+facts+'</ul>':'')+'<p><a href="'+esc(v.evidence.url)+'" target="_blank" rel="noopener">Read the documented source ↗</a></p>'+biography+(links?'<h4>This ship in other winters</h4><div class="winter-links">'+links+'</div>':'')+'</div><div>'+figure+'</div></div>';
   const timelineLink=text('a','Follow this ship across winters ↑');
   timelineLink.href='#'+new URLSearchParams({ship:v.name,winter:state.season});
   timelineLink.addEventListener('click',e=>{
     if(timelineLink.hash===location.hash){e.preventDefault();$('wake').scrollIntoView({block:'start'})}
   });
   $('detail-body').prepend(timelineLink);
   panel.querySelectorAll('[data-winter]').forEach(b=>b.addEventListener('click',()=>{$('season').value=b.dataset.winter;setSeason(b.dataset.winter);selectShip(b.dataset.vessel,true)}));
   $('ship-grid').querySelectorAll('[data-card]').forEach(x=>x.classList.toggle('is-selected',x.dataset.card===id));
   if(state.map){const m=state.markers.find(m=>m.id===v.harborId);if(m){state.map.setView([h.lat,h.lon],Math.max(state.map.getZoom(),9),{animate:false});m.marker.openPopup()}}
   if(scroll){panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});panel.focus({preventScroll:true})}
 }
 function setSeason(id){
   state.season=id;state.selected=null;state.berth='all';state.query='';state.activeHarbor='all';$('ship-search').value='';
   $('ship-detail').hidden=true;
   populateHarborFilter();populateBerths();renderStats();renderCards();renderMapPins();renderHarborPanel();renderLiveDesk();
   if(state.map)fitLakes();
 }
 function renderHarborPanel(){
  const aside=document.querySelector('.atlas-harbor-column'),box=$('harbor-panel'),workspace=document.querySelector('.atlas-workspace');box.replaceChildren();
  if(state.activeHarbor==='all'||!records().length){if(aside)aside.hidden=true;workspace?.classList.remove('has-harbor');return}
  const h=harbor(state.activeHarbor),ships=records().filter(v=>v.harborId===state.activeHarbor);
  if(aside)aside.hidden=false;workspace?.classList.add('has-harbor');
  const top=document.createElement('div');top.className='harbor-panel-heading';top.append(text('h3',h.name),text('span',h.lake));
  const reset=text('button','×');reset.type='button';reset.setAttribute('aria-label','Clear harbor selection');reset.addEventListener('click',()=>setHarbor('all',true));top.append(reset);box.append(top);
  // Dock drawing: the harbor's recorded ships side by side at one scale, from hull data, not positions.
  if(window.WinterFleet){const dock=document.createElement('div');dock.className='harbor-dock';dock.innerHTML=window.WinterFleet.dockSVG(ships,h.name);
    dock.querySelectorAll('.dock-ship').forEach(g=>{const open=()=>selectShip(g.getAttribute('data-dock-ship'),true);g.addEventListener('click',open);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}})});box.append(dock)}
  const list=document.createElement('ul');list.className='harbor-vessels';
  for(const v of ships){const li=document.createElement('li'),button=text('button',v.name+' ↗');button.type='button';button.addEventListener('click',()=>selectShip(v.id,true));li.append(button);list.append(li)}
  box.append(list);
 }

 function setHarbor(id,zoom){
   if(id!=='all'&&!harbor(id))return;
   state.activeHarbor=id;state.berth='all';state.selected=null;
   $('harbor-filter').value=id;$('ship-detail').hidden=true;populateBerths();renderCards();renderHarborPanel();
   for(const p of state.markers)p.marker.getElement()?.classList.toggle('is-selected',p.id===id);
   if(zoom&&state.map){if(id==='all')fitLakes();else{const h=harbor(id);state.map.setView([h.lat,h.lon],10,{animate:false})}}
 }
 function shipIcon(count){
   // A laid-up laker seen from the shore: dark hull, lit deckhouse windows, a sodium glow on the ice.
   const symbol='<svg viewBox="0 0 90 36" width="62" height="30" aria-hidden="true"><path d="M5 20h8l7 6h51l13-10h3L76 33H22Z" fill="#132a3c" stroke="#f2b24a" stroke-width="2"/><path d="M17 17V7h16v12" fill="#132a3c" stroke="#f2b24a" stroke-width="1.5"/><path d="M24 3h4v4" fill="#f2b24a"/><rect x="20" y="10" width="3" height="3" fill="#ffe7a8"/><rect x="26" y="10" width="3" height="3" fill="#ffe7a8"/><path d="M38 23h30" stroke="#ffe7a8" stroke-width="1.2" stroke-dasharray="2 3"/></svg>';
   return L.divIcon({className:'layup-pin',html:'<span class="pin-body"><i class="pin-glow"></i>'+symbol+'<span class="pin-count">'+count+'</span></span>',iconSize:[66,48],iconAnchor:[33,34]});
 }
 function renderMapPins(){
   if(!state.map||!state.markerLayer)return;
   state.markerLayer.clearLayers();state.markers=[];
   const ids=[...new Set(records().map(x=>x.harborId))];
   for(const id of ids){
     const h=harbor(id),list=records().filter(v=>v.harborId===id),verified=list.filter(v=>policy().classify(v,seasonData()).confirmed).length;
     const marker=L.marker([h.lat,h.lon],{icon:shipIcon(list.length),title:h.name+' · '+list.length+' dated winter reports; approximate harbor point',keyboard:true}).addTo(state.markerLayer);
     marker.on('click',()=>setHarbor(id,true));state.markers.push({id,marker});marker.getElement()?.classList.toggle('is-selected',state.activeHarbor===id);
   }
   const hasDatedReports=allSeasonRecords().length>0;
   $('map-status').textContent=ids.length?'Select a harbor marker to inspect its vessels.':hasDatedReports
     ?'No active winter berths remain; dated reports are preserved in the story feed.'
     :'No harbor records for this season; choose an archive winter.';
 }
 function fitLakes(){
   if(!state.map||!state.archive)return;
   // Fit to source-dated harbors; for an empty/live or single-port winter preserve a five-lake context.
   const current=records(),reference=latestArchive()?.records||[];
   const selected=[...new Set(current.map(v=>v.harborId))];
   const footprint=(selected.length>=2?current:reference).map(v=>harbor(v.harborId)).filter(Boolean);
   const lat=footprint.map(h=>h.lat),lon=footprint.map(h=>h.lon);
   const bounds=footprint.length?
     [[Math.max(40.7,Math.min(...lat)-.7),Math.max(-93.6,Math.min(...lon)-1.05)],
      [Math.min(49.1,Math.max(...lat)+.8),Math.min(-71.6,Math.max(...lon)+1.05)]]:
     [[41.1,-93.1],[48.9,-78.0]];
   state.map.fitBounds(bounds,{padding:[24,24],maxZoom:6,animate:false});
   $('layup-map').dataset.initialBounds=bounds.map(p=>p.join(',')).join('|');
 }
 function focusHarbor(){if(!state.map)return;const selected=state.markers.find(m=>m.id===state.activeHarbor);if(selected){state.map.setView(selected.marker.getLatLng(),10,{animate:false});return}const pins=state.markers;if(pins.length===1)state.map.setView(pins[0].marker.getLatLng(),10,{animate:false});else if(pins.length>1)state.map.fitBounds(pins.map(m=>m.marker.getLatLng()),{padding:[35,35],maxZoom:8,animate:false});else fitLakes()}
 async function addTiles(){
   if(!state.map)return;
   let key='';
   try{const r=await fetch('/api/carto-basemap-config',{signal:AbortSignal.timeout(6000)});if(r.ok){const d=await r.json();if(d.provider==='CARTO'&&typeof d.key==='string')key=d.key.trim()}}catch{}
   if(!state.map)return;
   let failed=false;
   const add=(carto)=>{
     // Night basemap: CARTO dark_matter when a key is configured; otherwise OSM, which the home stylesheet darkens with a CSS filter.
     const url=carto?'https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(key):'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
     $('layup-map').classList.toggle('tiles-osm',!carto);
     const layer=L.tileLayer(url,{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'+(carto?' &copy; <a href="https://carto.com/attributions">CARTO</a>':'')}).addTo(state.map);
     state.tiles=layer;
     layer.on('tileerror',()=>{if(carto&&!failed){failed=true;state.map.removeLayer(layer);add(false)}});
     layer.on('load',()=>{
       const hasPins=state.markers.length>0,hasDatedReports=allSeasonRecords().length>0;
       $('map-status').textContent=(carto?'CARTO':'OpenStreetMap')+' basemap ready'+
         (hasPins?' · choose a harbor marker.':hasDatedReports
           ?' · no active winter berths remain; dated reports are in the story feed.'
           :' · no harbor markers for this winter yet; choose a documented winter above.');
     });
   };
   add(Boolean(key));
 }
 function initMap(){
   if(!window.L){$('map-status').textContent='Map library unavailable. All verified ship and harbor records remain accessible below.';return}
   try{
     state.map=L.map('layup-map',{scrollWheelZoom:false,worldCopyJump:true,zoomControl:true}).setView([45.2,-85.3],5);
     const loadingHint=$('layup-map').querySelector('.map-loading');
     if(loadingHint)loadingHint.remove();
     state.markerLayer=L.layerGroup().addTo(state.map);
     fitLakes();addTiles();renderMapPins();
     $('reset-map').addEventListener('click',()=>setHarbor('all',true));
     $('focus-harbor').addEventListener('click',focusHarbor);
     $('locate').addEventListener('click',()=>{
       if(!navigator.geolocation){$('map-status').textContent='Location unavailable in this browser.';return}
       navigator.geolocation.getCurrentPosition(p=>{
         if(!state.map)return;
         const ll=[p.coords.latitude,p.coords.longitude];
         if(state.locMarker)state.map.removeLayer(state.locMarker);
         state.locMarker=L.circleMarker(ll,{radius:7,color:'#fff',weight:2,fillColor:'#a64b29',fillOpacity:1}).addTo(state.map).bindPopup('Your approximate location; not a verified ship-viewing site.');
         state.map.setView(ll,9,{animate:false});
       },()=>{$('map-status').textContent='Location not shared. You can use All Great Lakes or the harbor button.'},{enableHighAccuracy:false,timeout:10000,maximumAge:300000});
     });
   }catch(e){$('map-status').textContent='Map could not load; the documented vessel list below is still available.'}
 }
 function detectLayupSeasonPhase(date = new Date()){
   const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'numeric',day:'numeric'}).formatToParts(date);
   const m=+parts.find(p=>p.type==='month').value,d=+parts.find(p=>p.type==='day').value;
   if(m>=11||(m===1&&d<=15))return {id:'closing',label:'Closing Rush (Nov 1 – Jan 15)'};
   if((m===1&&d>=16)||m===2)return {id:'winter',label:'Deep Winter Layup (Jan 16 – Feb 28)'};
   if(m===3||(m===4&&d<=15))return {id:'breakout',label:'Fit-Out & Breakout (Mar 1 – Apr 15)'};
   return {id:'navigation',label:'Open Navigation (Apr 16 – Oct 31)'};
 }
 function initSeasonalMaritimeEngine(){
   const engine=$('layup-season-engine');if(!engine)return;
   const auto=detectLayupSeasonPhase(new Date());
   const badge=$('layup-auto-season-badge');
   if(badge)badge.textContent='Current phase today: '+auto.label;
   const tabs=[...engine.querySelectorAll('[data-layup-phase-btn]')];
   const panels=[...engine.querySelectorAll('[data-layup-phase-panel]')];
   tabs.forEach(t=>{const on=t.dataset.layupPhaseBtn===auto.id;t.classList.toggle('is-active',on)});
   panels.forEach(p=>{
     p.hidden=false;
     p.classList.toggle('is-current-phase',p.dataset.layupPhasePanel===auto.id);
   });
 }
 function initPortViewingGuide(){
   const guide=$('layup-port-guide');if(!guide)return;
   const btns=[...guide.querySelectorAll('[data-port-filter]')];
   const cards=[...guide.querySelectorAll('.port-guide-card')];
   btns.forEach(b=>b.addEventListener('click',()=>{
     const region=b.dataset.portFilter;
     btns.forEach(x=>x.classList.toggle('is-active',x===b));
     cards.forEach(c=>{c.hidden=region!=='all'&&c.dataset.portRegion!==region});
   }));
   guide.querySelectorAll('[data-port-select-harbor]').forEach(btn=>btn.addEventListener('click',()=>{
     if(!state.archive)return;
     const harborId=btn.dataset.portSelectHarbor;
     const evidence=policy().harborEvidenceOptions(state.archive,harborId,winterForDate(),state.season);
     if(!evidence)return;
     const card=btn.closest('.port-guide-card');
     if(!card)return;
     guide.querySelectorAll('[data-port-select-harbor]').forEach(button=>button.setAttribute('aria-expanded',String(button===btn)));
     guide.querySelectorAll('[data-harbor-evidence-choices]').forEach(node=>{node.hidden=true});
     let panel=card.querySelector('[data-harbor-evidence-choices]');
     if(!panel){
       panel=document.createElement('div');
       panel.className='harbor-evidence-choices';
       panel.dataset.harborEvidenceChoices='';
       panel.setAttribute('role','group');
       panel.setAttribute('aria-label','Choose dated evidence for this harbor');
       panel.tabIndex=-1;
       card.querySelector('.port-card-body')?.append(panel);
     }
     panel.hidden=false;panel.replaceChildren();
     panel.append(text('h4','Choose your winter evidence'));
     const current=evidence.current;
     panel.append(text('p',current.count
       ?current.label+': '+current.count+' dated harbor '+(current.count===1?'record':'records')+
         ' ('+current.confirmed+' confirmed, '+current.reported+' reported). Latest report: '+fmt(current.latestAsOf)+'.'
       :current.label+': no sourced arrivals in this harbor in our ledger yet. Berth status remains unknown; this does not establish an empty harbor.'));
     const options=document.createElement('div');options.className='harbor-evidence-actions';
     const chooseSeason=(seasonId,kind)=>{
       if(!$('season').querySelector('option[value="'+seasonId+'"]'))return;
       $('season').value=seasonId;
       setSeason(seasonId);
       setHarbor(harborId,true);
       document.dispatchEvent(new CustomEvent('layup:harbor-evidence-choice',{detail:{harborId,seasonId,kind}}));
       window.gtag?.('event','layup_harbor_evidence_choice',{harbor_id:harborId,season_id:seasonId,evidence_kind:kind});
       $('fleet')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
     };
     if(current.count){
       const currentButton=text('button','Open '+current.label+' roster ('+current.count+')');
       currentButton.type='button';currentButton.addEventListener('click',()=>chooseSeason(current.id,'current'));options.append(currentButton);
     }else{
       const read=text('a','Read current winter source ledger');
       read.href='#winter-live';read.addEventListener('click',()=>{
         document.dispatchEvent(new CustomEvent('layup:harbor-evidence-choice',{detail:{harborId,seasonId:current.id,kind:'current-ledger'}}));
         window.gtag?.('event','layup_harbor_evidence_choice',{harbor_id:harborId,season_id:current.id,evidence_kind:'current-ledger'});
       });
       options.append(read);
     }
     evidence.history.slice(0,3).forEach(s=>{
       const button=text('button','Explore '+s.label+' archive ('+s.count+')');
       button.type='button';button.addEventListener('click',()=>chooseSeason(s.id,'historical'));options.append(button);
     });
     panel.append(options);
     panel.append(text('p',evidence.history.length
       ?'Archive ships were documented in those past winters only. This does not confirm their location today. AIS harbor signals are not winter layup confirmation.'
       :'No historical layup records have been collected for this harbor either. The public shore-viewing guidance above is not a ship-location report.'));
     panel.focus({preventScroll:true});
   }));
 }
 // Keep winter lookup independent of the map filters until the visitor opens a record.
 function mountShipFinder(notes){
   const model=policy(), current=winterForDate(), seasons=state.archive.seasons;
   const ships=model.passageIndex(state.archive,notes), byId=id=>ships.find(v=>v.id===id);
   const input=$('wake-search'), result=$('wake-result'), picks=$('wake-picks'), saved=$('wake-saved');
   const feedback=$('wake-feedback'), memory=window.SooWatchlist&&window.CizMemory?.createSavedList({
     key:'ciz:soo-locks:ships:v1',maxItems:8,maxIdLength:64,normalizeId:window.SooWatchlist.normalizeShipName
   });
   const memoryKey=name=>model.normalizeName(name).replace(/ /g,'');
   const button=(label,action)=>{
     const b=text('button',label);b.type='button';b.addEventListener('click',action);return b;
   };
   const sourceLink=(label,url)=>{
     const a=text('a',label);a.href=url;a.target='_blank';a.rel='noopener';return a;
   };
   const metric=(name,fields)=>{
     try{window.gtag?.('event',name,fields)}catch{}
   };
   const seasonName=id=>id.replace('-','–');
   const urlFor=(ship,id)=>'#'+new URLSearchParams({ship:ship.name,winter:id});
   const updateHash=hash=>{try{history.replaceState(history.state,'',location.pathname+location.search+hash)}catch{}};
   function renderSaved(){
     saved.replaceChildren();
     const items=memory?.read()||[];
     if(items.length)saved.append(text('span','My ships'));
     items.forEach(item=>saved.append(button(item.id,()=>lookup(item.id,'saved',true))));
   }
   function saveButton(ship){
     const find=items=>items.find(item=>[ship.name,...ship.aliases].some(n=>memoryKey(n)===memoryKey(item.id)));
     const caption=()=>find(memory.read())?'Remove from my ships':'Save ship';
     const b=button(caption(),()=>{
       const list=memory.read(), item=find(list);
       if(!item&&list.length>=8){feedback.textContent='Your eight ship slots are full. Remove a saved ship first.';return}
       const written=memory.write(item?memory.remove(list,item.id):memory.add(list,ship.name,new Date().toISOString()));
       b.textContent=caption();renderSaved();
       feedback.textContent=!written.ok?'Device storage unavailable. Changes apply to this tab only.':
          item?'Removed from My ships.':'Saved on this device. Find this ship here and on the live tracker.';
     });
     return b;
   }
   function show(ship,year,origin){
     const season=seasons.find(s=>s.id===year)||seasons.find(s=>s.id===current);
     const story=model.passageStory(ship,season,!!state.liveLedger.provisional&&season.id===current);
     const {record,steps,historic,harborId}=story, port=harbor(harborId);
     const scope=historic?'archive':'current';
     const fields={entry_point:origin,winter_scope:scope,evidence_kind:story.state,passage_linked:story.linked?'yes':'no'};
     input.value=ship.name;result.replaceChildren();feedback.textContent='';
     result.dataset.outcome=story.state;
     const winters=seasons.filter(s=>s.id===current||ship.records[s.id]||ship.notes[s.id]).sort((a,b)=>b.id.localeCompare(a.id));
     const head=text('div','');head.className='wake-heading';
     const name=text('h2',ship.name);head.append(name);
     if(memory)head.append(saveButton(ship));
     result.append(head);
     const switcher=text('div','');switcher.className='wake-winters';
     winters.forEach(s=>{
       const b=button((s.id===current?'This winter · ':'Archive · ')+seasonName(s.id),()=>show(ship,s.id,'winter'));
       b.setAttribute('aria-pressed',String(s.id===season.id));b.disabled=s.id===season.id;switcher.append(b);
     });
     result.append(switcher);
     const summary=text('p',story.label+(port?' · '+port.name:''));
     summary.className='wake-verdict';result.append(summary);
     if(!record){
       const message=story.state==='unavailable'?'The current list could not be checked. Try again later.':
         story.state==='transfer'?'No new winter arrival counted.':
         'No dated winter berth for this ship in our records. A gap in AIS cannot tell us where it tied up.';
       result.append(text('p',message));
     }
     if(steps.length){
       const list=text('ol','');
       for(const step of steps){
         const item=text('li',''), time=text('time',fmt(step.date));time.dateTime=step.date;
         const detail=text('div','');detail.append(text('strong',step.label),document.createTextNode(' · '+step.text+' '),
           sourceLink(step.publisher||'Source',step.source));
         item.append(time,detail);list.append(item);
       }
       result.append(list);
     }
     if(record&&!story.linked&&!steps.some(s=>s.kind==='layup_date'||s.label==='Winter arrival')){
       result.append(text('p','No separate final passage verified for this winter.'));
     }
     if(historic)result.append(text('p','This archive describes a past winter only.'));
     const actions=text('div','');actions.className='wake-actions';
     if(record&&!story.historic&&story.state==='departed'){
       const feed=text('a','Read winter updates ↓');feed.href='#winter-live';actions.append(feed);
     }else if(record){
       const choose=()=>{$('season').value=season.id;setSeason(season.id);setHarbor(harborId,true)};
       actions.append(button('Harbor map ↓',()=>{choose();$('layup-map').scrollIntoView({block:'center'});$('reset-map').focus({preventScroll:true})}),
         button('Ship record ↓',()=>{choose();selectShip(ship.id,true)}));
     }
     const tracker=text('a','Check recent AIS →');
     tracker.href='/great-lakes-freighter-tracking/#'+new URLSearchParams({ship:ship.name});
     actions.append(tracker);result.append(actions);
     updateHash(urlFor(ship,season.id));
     result.focus({preventScroll:true});result.scrollIntoView({block:'nearest'});
     // Count a submitted ambiguous query once. Its choice completes that request.
     // The aggregate event feed must keep archive visits out of current outcomes.
     const prefix=historic?'layup_archive_':'layup_ship_';
     if(origin!=='choice')metric(prefix+'lookup',fields);
     if(record)metric(prefix+'resolved',fields);
     if(story.linked)metric(prefix+'linked',fields);
     if(story.known)metric(prefix+'location_confirmed',fields);
   }
   function lookup(value,origin,exactOnly=false,year=current){
     const matches=model.passageLookup(ships,value,exactOnly);
     if(matches.length===1){show(matches[0],year,origin);return}
     input.value=value;result.replaceChildren();feedback.textContent='';updateHash('');
     result.dataset.outcome=matches.length?'ambiguous':'unmatched';
     const message=matches.length?'Choose the ship you mean.':'No matching ship in these records. Try a surname or check recent AIS reports.';
     result.append(text('p',message));
     const options=text('div','');options.className='wake-buttons';
     for(const ship of matches)options.append(button(ship.name,()=>show(ship,current,'choice')));
     if(!matches.length){
       const a=text('a','Search the live tracker →');a.href='/great-lakes-freighter-tracking/#'+new URLSearchParams({ship:value});options.append(a);
       metric('layup_ship_lookup',{entry_point:origin,winter_scope:'current',evidence_kind:'unmatched',passage_linked:'no'});
     }else metric('layup_ship_lookup',{entry_point:origin,winter_scope:'current',evidence_kind:'ambiguous',passage_linked:'no'});
     result.append(options);
     result.focus({preventScroll:true});result.scrollIntoView({block:'nearest'});
   }
   function fromHash(){
     const params=new URLSearchParams(location.hash.slice(1)),q=params.get('ship')?.trim();
     if(!q||q.length>64)return;
     lookup(q,'link',true,params.get('winter')||current);
     $('wake').scrollIntoView({block:'start'});
   }
   const names=text('datalist','');names.id='wake-names';
   ships.forEach(ship=>{const option=document.createElement('option');option.value=ship.name;names.append(option)});
   input.after(names);input.setAttribute('list',names.id);
   $('wake-form').addEventListener('submit',e=>{e.preventDefault();if(input.value.trim())lookup(input.value.trim(),'search')});
   input.addEventListener('input',()=>{result.replaceChildren();feedback.textContent='';if(location.hash.startsWith('#ship='))updateHash('')});
   const live=seasons.find(s=>s.id===current);
   const latest=live.records.slice().sort((a,b)=>b.statusAsOf.localeCompare(a.statusAsOf))[0];
   if(latest){
     const teaser=button('',()=>show(byId(latest.id),current,'latest'));
     teaser.className='wake-latest';
     const label=latest.status==='departed_current'?'Departure':latest.status==='confirmed_current'?'Confirmed layup':'Reported layup';
     teaser.append(text('span',label+' · '+fmt(latest.status==='departed_current'?latest.statusAsOf:latest.locationDate||latest.statusAsOf)),text('strong',latest.name+' · '+harbor(latest.harborId).name.split(',')[0]+' →'));
     picks.append(teaser);
   }
   const transfer=ships.find(s=>s.notes[current]?.some(n=>n.kind==='yard_move')&&!s.records[current]);
   if(transfer){
     const move=button('',()=>show(transfer,current,'example'));
     move.append(text('span','Yard transfer'),text('strong',transfer.name));picks.append(move);
   }
   const examples=[['american-spirit','Last Soo passage'],['lee-a-tregurtha','Fraser arrival']];
   for(const [id,label] of examples){
     const ship=byId(id);
     const s=seasons.filter(s=>s.state==='historical_snapshot'&&ship?.records[s.id]&&
        (id==='american-spirit'?ship.notes[s.id]?.some(n=>n.kind==='lock_passage'):ship.records[s.id].events.some(e=>e.type==='arrival')))
        .sort((a,b)=>b.id.localeCompare(a.id))[0];
     if(s){
       const example=button('',()=>show(ship,s.id,'example'));
       example.append(text('span',label+' · '+seasonName(s.id)),text('strong',ship.name));picks.append(example);
     }
   }
   renderSaved();$('wake').hidden=false;
   window.addEventListener('hashchange',fromHash);
   fromHash();
 }

 async function boot(){
   initSeasonalMaritimeEngine();
   initPortViewingGuide();
   const passages=fetch('/assets/freighter-layup-passages.json',{signal:AbortSignal.timeout(4500)})
     .then(response=>response.ok?response.json():[]).catch(()=>[]);
   let archive;
   try{
     const res=await fetch('/assets/freighter-layup-registry.json',{signal:AbortSignal.timeout(9000)});
     if(!res.ok)throw new Error('Archive not available');
     archive=await res.json();
     if(archive.schemaVersion!==2||!Array.isArray(archive.seasons)||!Array.isArray(archive.harbors))throw new Error('Unexpected archive format');
     if(!policy()||policy().validateRegistry(archive).length)throw new Error('Layup integrity check failed');
     state.archive=archive;
     const currentId=winterForDate();
     if(!ensureCurrentSeason(currentId))throw new Error('Current winter cannot be historical');
     state.season=currentId;
     try{
       const lr=await fetch('/assets/freighter-layup-live-season.json',{cache:'no-store',signal:AbortSignal.timeout(7000)});
       if(lr.ok){const live=await lr.json();if(!mountLedger(live))console.warn('Live layup ledger ignored due to validation failure')}
     }catch{ /* Archive remains available even when season data is offline. */ }


   }catch{
     $('count-note').textContent='Historical archive could not be loaded. The source names below are retained as a static reference; check the official roster.';
     $('map-status').textContent='Layup data unavailable; no new locations can be confirmed.';
     $('harbor-panel').append(text('p','Archive data temporarily unavailable. Read the linked Duluth port authority roster for verification.'));
     return;
   }
   archive=state.archive;
   const expected=winterForDate();
   state.season=expected;
   // A delayed scanner is not permission to display last winter as live.
   if(!state.liveLedger)state.liveLedger={season:expected,events:[],startedAt:null,updatedAt:null,provisional:true};
   $('season').replaceChildren(...archive.seasons.slice().sort((a,b)=>b.id.localeCompare(a.id)).map(season=>{
     const option=document.createElement('option');option.value=season.id;
     option.textContent=season.label+(season.id===expected?' · current winter':season.state==='historical_snapshot'?' · historical archive':' · archive pending');
     return option;
   }));
   $('season').value=state.season;
   // Filter includes only harbors with a record in the selected season.
   $('harbor-filter').addEventListener('change',e=>setHarbor(e.target.value,true));
   $('season').addEventListener('change',e=>setSeason(e.target.value));
   // The experience layer loads hull dimensions separately; redraw the roster and harbor dock when they arrive.
   document.addEventListener('fleetspecs:ready',()=>{renderCards();renderHarborPanel()});
   $('ship-search').addEventListener('input',e=>{state.query=e.target.value;state.selected=null;$('ship-detail').hidden=true;renderCards()});
   $('berth-filter').addEventListener('change',e=>{state.berth=e.target.value;state.selected=null;$('ship-detail').hidden=true;renderCards()});
   $('clear-filters').addEventListener('click',()=>{state.query='';state.berth='all';state.activeHarbor='all';$('ship-search').value='';$('harbor-filter').value='all';$('ship-detail').hidden=true;populateBerths();renderCards();renderHarborPanel();fitLakes()});
   $('detail-close').addEventListener('click',()=>{state.selected=null;$('ship-detail').hidden=true;renderCards();$('ship-search').focus()});
   $('ais-refresh')?.addEventListener('click',refreshAIS);
     $('ais-show-more')?.addEventListener('click',()=>{state.aisExpanded=!state.aisExpanded;renderAIS()});
   setSeason(state.season);initMap();
   refreshAIS();
   fetch('/assets/freighter-vessel-biographies.json',{signal:AbortSignal.timeout(7000)})
     .then(response=>response.ok?response.json():null).then(data=>{
       if(data?.schemaVersion===1&&Array.isArray(data.profiles)){state.biographies=data;renderCards()}
     }).catch(()=>{});
   mountShipFinder(await passages);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!state.aisCheckedAt||Date.now()-Date.parse(state.aisCheckedAt)>180000))refreshAIS()});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
