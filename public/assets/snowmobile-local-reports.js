/* Source-dated local groomer desk, deliberately outside ride-score/routing. */
(function(){
 'use strict';
 const el=document.getElementById('localClubDesk');
 if(!el)return;
 const region=window.SNOWMOBILE_REGION;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const dateLabel=iso=>{
   if(!/^\d{4}-\d\d-\d\d$/.test(iso||''))return 'Not dated';
   const d=new Date(iso+'T12:00:00Z');
   return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(d):'Not dated';
 };
 const track=(name,params={})=>{try{window.gtag?.('event',name,params)}catch{}};
 const cards=reports=>reports.map(r=>{
   const recent=r.state==='RECENT',aging=r.state==='AGING',stale=r.state==='STALE',conflict=r.state==='DATE_CONFLICT',available=r.state!=='UNAVAILABLE';
   const status=conflict?'Report header and narrative dates disagree — verify directly':recent?'Published within 3 days':aging?'Published 4–7 days ago':stale?'Old report — do not use as current conditions':r.state==='UNDATED'?'No dated report verified':'Source could not be checked';
   const groom=r.groomingFreshness==='RECENT'?'Groomed within 3 days ('+dateLabel(r.lastGroomedAt)+')':
     r.groomingFreshness==='AGING'?'Last grooming report '+dateLabel(r.lastGroomedAt)+' (aging)':
     r.lastGroomedAt?'Last grooming listed '+dateLabel(r.lastGroomedAt)+' — not current':'No current dated grooming evidence';
   const condition=r.condition&&recent?'<p class="club-wire-condition">Club condition: <strong>'+esc(r.condition)+'</strong> (local report only; verify DNR restrictions)</p>':'';
   const conflictDetail=conflict?'<p class="club-wire-groom"><strong>Older narrative date:</strong> '+(r.narrativeAt?dateLabel(r.narrativeAt):'unknown')+'. The source header and first dated groomer note do not agree. No current condition or grooming claim is accepted.</p>':'';
   return '<article class="club-wire-card"><div class="club-wire-header"><strong>'+esc(r.name)+'</strong>'+
      '<span class="club-wire-state '+(recent?'club-wire-recent':aging?'club-wire-aging':'club-wire-old')+'">'+esc(status)+'</span></div>'+
      '<p class="club-wire-scope">'+esc(r.scope)+'</p><p class="club-wire-date">Last club report: '+(r.reportedAt?dateLabel(r.reportedAt):'not verified')+'</p>'+
      (available?'<p class="club-wire-groom">'+esc(groom)+'</p>':'<p class="club-wire-groom">The club page could not be retrieved. Check the source directly.</p>')+conflictDetail+condition+
      '<a href="'+esc(r.url)+'" target="_blank" rel="noopener" data-club-wire="'+esc(r.name)+'">Read the club report</a></article>';
 }).join('');
 const fieldCheck=document.getElementById('keweenawFieldCheck');
 const actions=new Set(['club_report','dnr_map','staging','map']);
 fieldCheck?.addEventListener('click',event=>{
  const action=event.target?.closest?.('[data-keweenaw-action]')?.getAttribute('data-keweenaw-action');
  if(actions.has(action))track('snowmobile_keweenaw_field_check',{action});
 });
 const detroitDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'}).format(new Date());
 function fieldBrief(receipt,reports,today=detroitDay()){
  if(!fieldCheck)return;
  const groom=document.getElementById('keweenawGrooming'),notice=document.getElementById('keweenawNotice');
  if(!groom||!notice)return;
  const i=reports.findIndex(r=>r.kind==='direct-club'&&r.url==='https://www.keweenawsnowmobileclub.com/trail-conditions/');
  const club=i<0?null:reports[i],verified=receipt?.reports[i];
  const clean=x=>x&&dateLabel(x.date)!=='Not dated'&&Array.isArray(x.trailIds)&&x.trailIds.length>0&&x.trailIds.length<=30&&
    x.trailIds.every(s=>typeof s==='string'&&/^\d{1,3}[A-Z]{0,2}$/.test(s));
  const groomed=club?.numberedGrooming;
  const close=club?.numberedSeasonNotice;
  groom.textContent=verified?.state==='RECENT'&&clean(groomed)&&groomed.date===verified.reportedAt?
   dateLabel(groomed.date)+' club note lists Trail '+groomed.trailIds.join(', ')+' as groomed that day. Listed trails only.':
   verified?.reportedAt?'No current numbered grooming verified. Last club conditions note: '+dateLabel(verified.reportedAt)+'.':'No current numbered club grooming observation verified.';
  // Keep three different dates. Even a cached reply can cross local midnight.
  const month=Number(today.slice(5,7)),year=Number(today.slice(0,4));
  const valid=stamp=>verified&&!['DATE_CONFLICT','UNAVAILABLE'].includes(verified.state)&&
    [11,12,1,2,3].includes(month)&&/^\d{4}-\d{2}-\d{2}$/.test(stamp)&&
    Number.isFinite(Date.parse(stamp))&&new Date(stamp).toISOString().slice(0,10)===stamp&&
    stamp>=(month<=3?year-1:year)+'-11-01'&&stamp<=today;
  const temporary=club?.numberedTemporaryNotice,bridge=club?.bridgeClosure;
  const notices=new Map();
  function add(date,line){
    if(!notices.has(date))notices.set(date,[]);
    notices.get(date).push(line);
  }
  if(verified?.state==='RECENT'&&bridge?.date===verified.reportedAt&&valid(bridge?.date))
    add(bridge.date,'Portage Lake Lift Bridge snowmobile crossing reported closed.');
  if(clean(temporary)&&valid(temporary.date)&&Date.parse(today)-Date.parse(temporary.date)<=3*86400000)
    add(temporary.date,'Temporary closure notice for Trail '+temporary.trailIds.join(', ')+'.');
  if(clean(close)&&valid(close.date))add(close.date,'Season closures listed for '+close.trailIds.join(', ')+'.');
  notice.textContent=notices.size?[...notices].map(([date,lines])=>dateLabel(date)+' · '+lines.join(' ')).join(' ')+' Verify separately with DNR.':
   'No dated club closure verified here. This does not mean trails are open.';
 }
 let packet=null,lastSignature=null;
 function check(){
  if(!packet)return;
  const receipt=window.SnowmobileComparison?.clubEvidence(packet,region);
  const today=detroitDay(),signature=today+JSON.stringify(receipt||null);
  if(signature===lastSignature)return;
  fieldBrief(receipt,packet.reports,today);
  lastSignature=signature;
  const status=document.getElementById('localClubStatus'),list=document.getElementById('localClubReports');
  if(!status||!list)return;
  const rows=packet.reports.map((r,i)=>{
    const v=receipt?.reports[i];
    return {...r,state:v?v.state:r.state==='DATE_CONFLICT'?'DATE_CONFLICT':r.state==='UNAVAILABLE'?'UNAVAILABLE':'STALE',
      condition:v?.condition||null,groomingFreshness:v?.grooming?'RECENT':'NOT_CURRENT'};
  });
  list.innerHTML=cards(rows);
  if(!receipt){status.textContent='Club source-check evidence expired. Dated postings and source links are retained; no current condition or grooming claim. A source-check time is not a trail observation date.';}
  else {
    const checked=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'}).format(new Date(receipt.checkedAt));
    status.innerHTML=(receipt.recent===0?'<strong>No recent club condition report verified in these monitored sources.</strong> ':'')+
      esc(receipt.available)+' of '+esc(receipt.monitored)+' local report pages retrieved · sources checked '+esc(checked)+
      '. A source-check time is not a trail observation date.'+(receipt.conflicts?' <strong>'+receipt.conflicts+' report header/narrative date conflict'+(receipt.conflicts===1?'':'s')+' requires manual review.</strong>':'');
  }
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
 window.addEventListener('focus',check);window.addEventListener('pageshow',check);
 setInterval(check,60000);
 async function load(){
  const status=document.getElementById('localClubStatus'),list=document.getElementById('localClubReports');
  if(!status||!list)return;
  if(!region){status.textContent='Local club sources unavailable.';return;}
  const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),13000);
  try{
   const response=await fetch('/api/snowmobile-local-reports?region='+encodeURIComponent(region),{signal:ctrl.signal});
   const data=await response.json();
   if(!response.ok||data.region!==region||!Array.isArray(data.reports))throw Error('source desk unavailable');
   packet=data;lastSignature=null;check();
   window.dispatchEvent(new CustomEvent('snowmobile:local-reports',{detail:data}));
   track('snowmobile_club_desk_loaded',{region,monitored:data.reports.length,recent:window.SnowmobileComparison?.clubEvidence(data,region)?.recent||0});
  }catch{
   status.innerHTML='Local club postings could not be checked. Verify conditions directly in the <a href="https://misorva.org/trail-report/" target="_blank" rel="noopener">MISORVA groomer directory</a>'+ (region==='keweenaw-copper-country'?' or the <a href="https://www.keweenawsnowmobileclub.com/trail-conditions/" target="_blank" rel="noopener">Keweenaw Snowmobile Club trail conditions</a>':'') +' and the <a href="https://www.michigan.gov/dnr/things-to-do/snowmobiling/where" target="_blank" rel="noopener">Michigan DNR official map</a>. No local surface evidence has been inferred.';
   fieldBrief(null,[]);
   list.innerHTML='';track('snowmobile_club_desk_error',{region});
  }finally{clearTimeout(timeout)}
 }
 el.addEventListener('click',event=>{
  const a=event.target?.closest?.('[data-club-wire]');if(a)track('snowmobile_local_report_open',{region,club:a.getAttribute('data-club-wire')});
 });
 load();
})();
