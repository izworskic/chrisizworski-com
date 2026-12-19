/* Pictured Rocks V5: dated tour commitment and ranger-grade itinerary truth gates.
   Published schedules are never ticket inventory or a marine-safety decision.
   Standalone pure API is testable without a browser. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PicturedRocksV5=api;
  if(root&&root.document)api.mount(root.document);
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const CRUISE_URL='https://picturedrocks.com/fares-schedule/';
const NPS_KAYAK='https://www.nps.gov/piro/planyourvisit/kayak-tours.htm';
const NPS_SAFETY='https://www.nps.gov/piro/planyourvisit/safety.htm';
const SLOTS=Object.freeze([
  {time:'10:00',type:'Spray Falls'},
  {time:'11:00',type:'Spray Falls'},
  {time:'13:00',type:'Spray Falls'},
  {time:'14:00',type:'Spray Falls'},
  {time:'15:30',type:'Spray Falls'},
  {time:'17:15',type:'Sunset Spray Falls'}
]);
const NOTES={
  minersCastle:['The viewpoint that explains the geology','The upper overlook gives you the sculpted sandstone cliff without committing to a long trail. The lower view uses stairs; avoid treating both as equally accessible.','https://www.nps.gov/places/miners-castle.htm'],
  minersBeach:['Walk beneath the cliff country','Miners Beach trades panoramic cliffs for the scale of the lake itself. It complements Miners Castle; it is not a replacement for a cruise along the main cliff wall.','https://www.nps.gov/places/miners-beach.htm'],
  minersFalls:['The forest before the waterfall','Budget the roughly 1.2-mile return walk and steps to the lower viewing platform. This is not a drive-up waterfall.','https://www.nps.gov/places/miners-falls.htm'],
  chapel:['Let Chapel own the day','The roughly 10.5-mile loop is a long hike with limited parking and no pets on Chapel trails and beaches. Do not tack a fixed boat departure onto it.','https://www.nps.gov/piro/planyourvisit/hikes.htm'],
  hurricane:['The lighthouse is a walk, not a pull-off','Hurricane River is the beach stop. Reaching Au Sable Light extends it into a roughly three-mile return outing; carry time for the walk back.','https://www.nps.gov/places/hurricane-river-beach.htm'],
  sable:['The landscape turns into dunes','Grand Sable is a different Pictured Rocks experience from the colored cliffs near Munising. The sandy trail has no pet access.','https://www.nps.gov/places/grand-sable-dunes-trail.htm'],
  cruise:['The cliffs face the water','On the Spray Falls route, the fast catamaran continues past the main cliffs toward Spray Falls. The operator—not a shore forecast—decides whether it sails.','https://picturedrocks.com/fares-schedule/'],
  kayak:['Stay within an authorized guided departure','Lake Superior is cold and exposed. Only trained sea kayakers with appropriate equipment should go independently; a guided tour is the better choice for most visitors.','https://www.nps.gov/piro/planyourvisit/kayaking-boating.htm']
};
function todayDetroit(now=new Date()){
  const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get=k=>p.find(x=>x.type===k).value;
  return get('year')+'-'+get('month')+'-'+get('day');
}
function validDate(s){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;
  const d=new Date(s+'T12:00:00Z');
  return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===s;
}
// Munising local dates and 24-hour clocks. Each row is inclusive. Keep holes
// unknown, even between two published periods. Source and refresh instructions:
// docs/PICTURED_ROCKS_V5_RELEASE.md. Never extend the final row to another year.
const season2027={
  checked:'2026-12-18', adultFare:60, childFare:23, infantFare:1,
  rows:[
    ['2027-05-08', '2027-05-14', '14:00 17:00'],
    ['2027-05-15', '2027-05-28', '10:00 13:00 14:00 17:00'],
    ['2027-05-29', '2027-05-30', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:00 18:30 19:00 19:45'],
    ['2027-05-31', '2027-06-18', '10:00 11:00 13:00 14:00 16:00 17:00 20:00'],
    ['2027-06-19', '2027-07-16', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:00 18:30 19:30 20:00'],
    ['2027-07-17', '2027-08-06', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:15 18:30 19:15 19:45'],
    ['2027-08-07', '2027-08-13', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:00 18:30 19:00 19:30'],
    ['2027-08-14', '2027-08-20', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 18:45 19:15'],
    ['2027-08-21', '2027-08-27', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 18:30 19:00'],
    ['2027-08-28', '2027-09-03', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 18:15 18:45'],
    ['2027-09-04', '2027-09-05', '09:00 10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:00 18:15 18:45'],
    ['2027-09-06', '2027-09-12', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 18:30'],
    ['2027-09-13', '2027-09-19', '10:00 11:00 12:00 13:00 14:00 15:00 16:15 18:15'],
    ['2027-09-20', '2027-09-26', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 18:00'],
    ['2027-09-27', '2027-10-03', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:45'],
    ['2027-10-04', '2027-10-10', '10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:30'],
    ['2027-10-11', '2027-10-17', '10:00 11:00 13:00 14:00 15:30 17:15'],
    ['2027-10-18', '2027-10-24', '10:00 11:00 13:00 14:00 15:30 17:00']
  ]
};
const first2027=season2027.rows[0][0];
const last2027=season2027.rows[season2027.rows.length-1][1];
function nowDetroit(now=new Date()){
  return new Intl.DateTimeFormat('en-GB',{timeZone:'America/Detroit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
}
function dateLabel(date){
  return new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
}
function cruiseTruth(date,today=todayDetroit(),localTime=''){
  const empty=(code,label,sourceChecked)=>({code,slots:[],label,source:CRUISE_URL,sourceChecked});
  if(!validDate(date))return empty('DATE_REQUIRED','Choose a valid visit date.');
  if(date<today)return empty('PAST_DATE','That date has passed. Choose a future date.');
  if(date>='2026-10-12'&&date<='2026-10-18')return {
    code:'PUBLISHED_NOT_BOOKED',slots:SLOTS.map(x=>({...x})),
    label:'Published Oct 12–18, 2026 departure pattern — NOT seat availability',
    source:CRUISE_URL,sourceChecked:'2026-10-13',adultFare:56,childFare:19,infantFare:1
  };
  if(date>'2026-10-18'&&date<first2027)
    return empty('SEASON_ENDED','No cruise listed for this date. The 2027 schedule starts May 8.',season2027.checked);
  if(date>last2027&&date<'2028-01-01')
    return empty('SEASON_ENDED','The last published sailing date for 2027 is October 24.',season2027.checked);
  const row=season2027.rows.find(([first,last])=>first<=date&&date<=last);
  if(!row)return empty('TIMETABLE_UNVERIFIED','No verified date-specific published departure list. Check the operator directly.');
  const slots=row[2].split(' ').filter(time=>date!==today||time>localTime).map(time=>({time}));
  if(!slots.length)return empty('DAY_ENDED','The listed departures for today have passed. Choose another day.',season2027.checked);
  const count=slots.length+' published departure'+(slots.length===1?'':'s');
  return {code:'PUBLISHED_NOT_BOOKED',slots,source:CRUISE_URL,sourceChecked:season2027.checked,
    adultFare:season2027.adultFare,childFare:season2027.childFare,infantFare:season2027.infantFare,
    label:count+(date===today&&localTime?' still ahead':'')+' for '+dateLabel(date)+'. Times are Eastern.'};
}
function formatTime(v){
  const match=/^(\d{2}):(\d{2})$/.exec(v||'');
  if(!match)return 'Time not selected';
  const h=Number(match[1]),m=Number(match[2]);
  return ((h+11)%12+1)+':'+String(m).padStart(2,'0')+(h>=12?' PM':' AM');
}
function shiftTime(v,minutes){
  if(!/^\d{2}:\d{2}$/.test(v||''))return '';
  const parts=v.split(':').map(Number),t=parts[0]*60+parts[1]+minutes;
  if(t<0||t>=1440)return '';
  return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
}
function commitment(date,departure,today=todayDetroit(),localTime=''){
  const truth=cruiseTruth(date,today,localTime);
  const slot=truth.slots.find(x=>x.time===departure)||null;
  if(truth.code!=='PUBLISHED_NOT_BOOKED')return {code:truth.code,truth,slot:null};
  if(!slot)return {code:'DEPARTURE_NEEDED',truth,slot:null};
  const checkIn=shiftTime(slot.time,-45);
  return {code:'SCHEDULE_SELECTED_NOT_BOOKED',truth,slot,checkIn,
    boarding:shiftTime(slot.time,-15),shortNotice:date===today&&localTime>checkIn,
    returnEstimate:date.startsWith('2026-')?shiftTime(slot.time,120):null,
    adultFare:truth.adultFare,childFare:truth.childFare,infantFare:truth.infantFare};
}
function safe(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function mount(doc){
  const $=id=>doc.getElementById(id),form=$('tripForm'),result=$('result');
  if(!form||!result||!$('tripDate')||!$('tourDeparture'))return;
  const date=$('tripDate'),time=$('tourDeparture'),state=$('v5ScheduleState');
  if(!date.value)date.value=todayDetroit();
  date.min=todayDetroit();
  const sourceLink='<a href="'+CRUISE_URL+'" target="_blank" rel="noopener">Official schedule and ticket booking ↗</a>';
  let busy=false,initialized=false;
  const cancel=$('v5Canceled'),jump=$('v5First'),dock=$('v5Dock');
  const beforeCruise=window.PicturedRocksBeforeCruise?.mount(doc);
  cancel.disabled=false;
  function refreshFalls(){
    const now=new Date(),today=todayDetroit(now),clock=nowDetroit(now);
    beforeCruise?.refresh(commitment(date.value,time.value,today,clock),date.value,today,clock,cancel.checked);
  }
  function current(){
    const now=new Date();
    return commitment(date.value,time.value,todayDetroit(now),nowDetroit(now));
  }
  function refreshSlots(){
    const now=new Date(),today=todayDetroit(now);
    date.min=today;
    const previous=time.value,truth=cruiseTruth(date.value,today,nowDetroit(now));
    time.replaceChildren();
    const option=doc.createElement('option');
    option.value='';
    option.textContent=truth.slots.length?'Choose a time':'No listed times';
    time.appendChild(option);
    for(const slot of truth.slots){
      const o=doc.createElement('option');
      o.value=slot.time;
      o.textContent=formatTime(slot.time);
      time.appendChild(o);
    }
    if(truth.slots.some(x=>x.time===previous))time.value=previous;
    time.disabled=!truth.slots.length||cancel.checked;
    jump.hidden=today>=first2027||!validDate(date.value)||date.value>=first2027;
    state.textContent=cancel.checked?'You marked the sailing canceled. Your route will stay on land.':
      truth.label+(truth.sourceChecked?' Schedule checked '+dateLabel(truth.sourceChecked)+'.':'');
    state.dataset.state=cancel.checked?'CANCELED':truth.code;
    const value=current();
    lastClockState=clockState();
    beforeCruise?.refresh(value,date.value,today,nowDetroit(now),cancel.checked);
    dock.hidden=cancel.checked||!value.slot;
    if(dock.hidden){dock.replaceChildren();return;}
    const metric=(label,t)=>'<span>'+label+'<strong>'+formatTime(t)+'</strong></span>';
    dock.innerHTML='<div class="v5-metrics">'+metric('Aim to arrive',value.checkIn)+
      metric('Boarding',value.boarding)+metric('Departure',value.slot.time)+'</div>'+
      '<p>Munising City Dock · 100 City Park Drive</p>'+
      '<p>$'+value.adultFare+' age 13+ · $'+value.childFare+' age 4–12 · $'+value.infantFare+' under 4</p>'+
      (value.shortNotice?'<p><strong>The arrival target has passed. Call the operator before relying on this sailing.</strong></p>':'');
  }
  function showPanel(html){
    let box=$('v5Commitment');
    if(!box){box=doc.createElement('section');box.id='v5Commitment';box.className='v5-commitment';box.setAttribute('aria-label','Trip commitment and source checks');result.insertBefore(box,result.querySelector('.action-row'));}
    box.innerHTML=html;
  }
  function notes(ids){
    let box=$('v5PlaceRead');
    if(!box){box=doc.createElement('section');box.id='v5PlaceRead';box.className='v5-places';result.insertBefore(box,result.querySelector('.action-row'));}
    const unique=[...new Set(ids.filter(x=>NOTES[x]))].slice(0,3);
    box.hidden=!unique.length;
    box.innerHTML='<p class="eyebrow">Why these stops earned their place</p><div class="v5-place-grid">'+unique.map(id=>{
      const n=NOTES[id];
      return '<article><h3>'+safe(n[0])+'</h3><p>'+safe(n[1])+'</p><a href="'+safe(n[2])+'" target="_blank" rel="noopener">Check source ↗</a></article>';
    }).join('')+'</div>';
  }
  function updateResult(){
    if(busy||result.hidden)return;
    busy=true;
    try{
      const cruiseRow=[...$('timeline').querySelectorAll('.stop')].find(s=>s.querySelector('h3')?.textContent.includes('Pictured Rocks boat cruise'));
      const kayakRow=[...$('timeline').querySelectorAll('.stop')].find(s=>s.querySelector('h3')?.textContent.includes('Authorized guided kayak tour'));
      const ids=[...$('timeline').querySelectorAll('.stop h3')].map(h=>Object.entries(window.PicturedRocksPlannerEngine?.PLACES||{}).find(([,p])=>p.title===h.textContent)?.[0]).filter(Boolean);
      notes(ids);
      const value=current();
      const dateHuman=validDate(date.value)?dateLabel(date.value):'Unverified date';
      const heading='<p class="eyebrow">Before you leave</p>';
      // The waterfall planner accepts the visit day, not a guaranteed dock ETA.
      const falls=validDate(date.value)&&date.value>=todayDetroit()?
        '<a href="https://chrisizworski.com/upper-peninsula-waterfalls/munising-falls/?day='+date.value+'#mu-title">Compare Munising waterfall stops for '+dateHuman+' ↗</a>':'';
      if(cancel.checked){
        showPanel(heading+'<h3>Your land alternative</h3><p>You marked the cruise canceled. Check roads, trail access and daylight before heading out. Clear the cancellation to compare other sailings.</p><p>'+falls+'</p>'+sourceLink);
        $('fitBadge').textContent='Land plan';
      }else if(cruiseRow){
        const clock=cruiseRow.querySelector('.stop-time');
        const description=cruiseRow.querySelector('.meta');
        const prefix=form.elements.time.value==='two'?'Day 1 · ':'';
        if(value.slot){
          $('resultTitle').textContent=value.shortNotice?'Confirm the sailing before you go':
            'Reach Munising City Dock by '+formatTime(value.checkIn);
          const late=value.slot.time>='15:30';
          $('resultSummary').textContent=dateHuman+' · '+formatTime(value.slot.time)+' Eastern. '+
            (late?'Plan shore stops earlier or on another day. Check the drive back to the dock first.':
              'Keep shore stops flexible until you know the actual return time.');
          clock.textContent=prefix+formatTime(value.slot.time)+' ET';
          if(late){
            for(const stop of $('timeline').querySelectorAll('[data-flexible] .stop-time')){
              stop.textContent='Earlier or another day';
            }
          }
          description.textContent='Aim for the dock by '+formatTime(value.checkIn)+'. Boarding starts at '+
            formatTime(value.boarding)+'. Allow just over two hours on the water. Confirm the sailing with the operator.';
          showPanel(heading+'<h3>'+safe(dateHuman)+' · '+formatTime(value.slot.time)+' from Munising</h3>'+
            '<p>Arrive by <strong>'+formatTime(value.checkIn)+' ET</strong> at 100 City Park Drive. That allows 45 minutes before departure. Check your ticket for boarding instructions.</p>'+
            (value.shortNotice?'<p><strong>That arrival target has passed. Call the operator before making plans.</strong></p>':'')+
            '<p>Published fares are $'+value.adultFare+' for ages 13+, $'+value.childFare+' for ages 4–12 and $'+value.infantFare+' under 4. Check seats, final prices and sailing status with the operator.</p>'+sourceLink+
            (!value.shortNotice&&falls?'<p>'+falls+'. Allow time to get back to town, park and walk to the dock by '+formatTime(value.checkIn)+'.</p>':''));
          $('fitBadge').textContent='Scheduled example · not booked';
        }else{
          clock.textContent=prefix+'Choose a sailing';
          description.textContent='No departure selected. Leave the rest of this day flexible.';
          showPanel(heading+'<h3>Choose a departure first</h3><p>'+safe(value.truth.label)+'</p><p><a href="#cruise-date">Check your date and departure</a></p>'+sourceLink);
          $('fitBadge').textContent='Needs cruise confirmation';
        }
      }else if(time.value && !kayakRow){
        showPanel(heading+'<h3>This route leaves out the boat</h3><p>Your other trip choices take priority. The selected departure is not part of this route. Review the party, starting point and hiking choices before booking.</p>'+sourceLink);
      }else if(kayakRow){
        const clock=kayakRow.querySelector('.stop-time');if(clock)clock.textContent='Guide sets departure';
        showPanel(heading+'<h3>Guided kayak: confirm the operator and marine window</h3><p>No kayak departure time or guide availability can be verified from this planner. Only experienced sea kayakers with proper equipment should consider independent Lake Superior paddling; avoid recreational kayaks and canoes here.</p><p><a href="'+NPS_KAYAK+'" target="_blank" rel="noopener">NPS guide directory ↗</a> · <a href="'+NPS_SAFETY+'" target="_blank" rel="noopener">NPS safety rules ↗</a></p>');
        $('fitBadge').textContent='Guide confirmation required';
      }else{
        showPanel(heading+'<h3>Land route · suggested order, not live access clearance</h3><p>Time labels are planning estimates, not navigation ETAs. Confirm current trail, parking, pet and road notices with NPS; H-58 travel and walk durations vary. Download the official map before leaving service.</p>');
      }
      doc.dispatchEvent(new CustomEvent('pictured-rocks:booking'));
      result.dataset.v5='enhanced';
      if(typeof window.gtag==='function')window.gtag('event','pictured_rocks_v5_decision',{commitment_state:cruiseRow?value.code:kayakRow?'GUIDE_REQUIRED':'LAND_PLAN',trip_date:validDate(date.value)?'selected':'missing'});
    }finally{busy=false;}
  }
  function changed(){
    refreshSlots();
    if(!result.hidden)doc.dispatchEvent(new CustomEvent('pictured-rocks:replan'));
  }
  function dateChanged(){
    time.value='';
    cancel.checked=false;
    changed();
  }
  date.addEventListener('change',dateChanged);
  jump.addEventListener('click',()=>{
    date.value=first2027;
    dateChanged();
    time.focus();
  });
  time.addEventListener('change',()=>{
    if(time.value)form.elements.water.value='cruise';
    changed();
  });
  cancel.addEventListener('change',changed);
  form.addEventListener('change',e=>{
    if(e.target.name==='water'){
      if(e.target.value!=='cruise'){time.value='';cancel.checked=false;}
      changed();
    }else if(e.target.type==='radio'&&time.value){
      refreshFalls();
      if(!result.hidden)doc.dispatchEvent(new CustomEvent('pictured-rocks:replan'));
    }
  });
  form.addEventListener('submit',refreshSlots,true);
  doc.addEventListener('click',e=>{
    const mode=e.target.closest('[data-preset],[data-trip-shape]');
    if(!mode)return;
    if(form.elements.water.value!=='cruise'){time.value='';cancel.checked=false;}
    refreshSlots();
  });
  $('resetBtn')?.addEventListener('click',()=>{
    date.value=todayDetroit();time.value='';cancel.checked=false;refreshSlots();
  });
  // Refresh only at the local minute when the visible answer would change.
  let lastClockState='';
  function clockState(){
    const v=current();
    return [todayDetroit(),v.code,v.truth.slots.length,v.shortNotice].join('/');
  }
  function tick(){
    if(doc.hidden)return;
    if(lastClockState!==clockState())changed();
    else if(date.value===todayDetroit()&&time.value)refreshFalls();
  }
  // Re-evaluate a tab brought back after an overnight stay or a past sailing.
  doc.addEventListener('visibilitychange',tick);
  window.addEventListener('pageshow',e=>{if(e.persisted)changed();});
  refreshSlots();
  window.setInterval(tick,30000);
  const target=$('timeline');
  // Re-apply only after the original renderer replaces the timeline.
  const observer=new MutationObserver(changes=>{
    if(busy||!initialized||result.hidden)return;
    if(changes.some(c=>c.target===target&&c.type==='childList'))setTimeout(updateResult,0);
  });
  observer.observe(target,{childList:true});
  initialized=true;
  if(!result.hidden)updateResult();
}
return {todayDetroit,validDate,cruiseTruth,commitment,formatTime,shiftTime,mount,SLOTS,NOTES,season2027,nowDetroit};
});
