// One local itinerary shared by the Michigan pages. No geolocation, account,
// tracking of places, or passing the departure town to weather services.
import {modes,day,dates,label,stamp,townList,shortlist,iceReport,forecast,minutes,drive,amount,snapshot,changes,miles} from './winter-trip-core.mjs';

// The two legacy source guides keep their static, published HTML. Their
// scripts enhance the original selection point after the guide has loaded.
function attachGuide(){
  const first=document.querySelector('.fsa-signpost');
  const anchor=first||document.querySelector('.wf-microguide');
  if(!anchor)return;
  const style=document.createElement('link');
  style.rel='stylesheet';
  style.href='/assets/winter-trip.css';
  document.head.append(style);
  const el=document.createElement('details');
  el.id='winter-trip';
  el.dataset.mode=first?'first':'outing';
  el.dataset.noAds='';
  const question=first?'Which snowbelts have measured snow?':'Find an outing or check fishing waters';
  el.innerHTML='<summary><span><small>Michigan winter · My trip</small><strong>'+question+'</strong></span></summary>'+
    '<div class="wt-body"><a href="/michigan-snow-depth/#best-snow">Check the Michigan snow finder</a></div>';
  anchor.before(el);
  document.querySelector('.wf-story[data-activity="fishing"] h3')?.insertAdjacentHTML('afterend',
    '<p><a href="/michigan-ice/?ice-region=houghton-lake#winter-trip">Check Houghton Lake weather and ice-report limits →</a></p>');
  return el;
}
const root=document.getElementById('winter-trip')||attachGuide();
const $=s=>root.querySelector(s);
const body=$('.wt-body');
const fallback=body.innerHTML;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,text,id='',cls='')=>`<button type="button" class="${cls}" data-wt="${action}" data-key="${esc(id)}">${esc(text)}</button>`;
const opt=(v,name,selected)=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(name)}</option>`;
const link=(href,text)=>`<a href="${esc(href)}" ${href.startsWith('https://')?'target="_blank" rel="noopener noreferrer"':''}>${esc(text)}</a>`;
const savedKey='mi.winter.plan.v1',tabKey='mi.winter.search.v1';
function read(kind,key){
  try{return JSON.parse(window[kind].getItem(key))}catch{return null}
}
function write(kind,key,value){
  try{
    if(!value)window[kind].removeItem(key);
    else window[kind].setItem(key,JSON.stringify(value));
    return true;
  }catch{return false}
}
function count(name){
  try{window.gtag?.('event','winter_trip_'+name,{page_location:location.origin+location.pathname,page_referrer:''})}catch{}
}
let catalog,towns,plan,rows=[],visible=[],saved,controller,version=0,loaded=0,busy=false,activeTab=false;
const here=new URL(location.href);
const path=here.pathname;
const initialMode=root.dataset.mode;
const localSource=id=>catalog.find(p=>p.id===id);
function placeFromPage(){
  const water=window.__selectedIceBay?.slug||document.querySelector('[data-water][aria-pressed="true"]')?.dataset.water;
  const hill=document.body.dataset.resort||here.searchParams.get('hill');
  const current=new URL(location.href);
  const direct=catalog.find(p=>p.url===path+location.hash||p.url===path)||localSource(current.searchParams.get('tripPlace'));
  return direct||localSource('fish-'+water)||localSource('downhill-'+hill);
}
function savedPlan(){
  const s=read('localStorage',savedKey);
  // A pre-split plan cannot tell us which lake the visitor meant.
  if(s?.mode==='fish'&&s.pick==='fish-burt-mullett'&&dates(Date.now()).includes(s.date)&&Number.isFinite(s.when))
    return {...s,name:'Burt or Mullett Lake',pick:'',baseline:null};
  const dest=catalog&&localSource(s?.pick);
  if(!dest||dest.mode!==s.mode||!/^\d{4}-\d\d-\d\d$/.test(s.date)||!Number.isFinite(Date.parse(s.date))||!Number.isFinite(s.when))return null;
  return {...s,name:dest.name};
}
function heading(){
  const s=read('localStorage',savedKey);
  if(!root.dataset.title)root.dataset.title=$('summary strong').textContent;
  $('summary small').textContent=s?.name?'Michigan winter · Saved trip':'Michigan winter · My trip';
  $('summary strong').textContent=root.dataset.title;
}
async function get(url,signal){
  try{
    const r=await fetch(url,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12500)]):AbortSignal.timeout(9000)});
    return r.ok?await r.json():null;
  }catch{return null}
}
const townKey=q=>String(q||'').replace(/,?\s+(mi|michigan)$/i,'').trim().toLowerCase();
function normalize(p){
  const mode=Object.hasOwn(modes,p?.mode)?p.mode:initialMode;
  const pick=localSource(p?.pick);
  const choices=dates(Date.now());
  return {mode,from:towns.get(townKey(p?.from))?.name||'',limit:[0,1,2,3,4,5,6,8].includes(p?.limit)?p.limit:3,
    date:choices.includes(p?.date)?p.date:choices[0],pick:pick?.mode===mode?pick.id:''};
}
function initial(){
  saved=savedPlan();
  const prior=read('sessionStorage',tabKey)||saved;
  const direct=placeFromPage();
  const mode=direct?.mode||(['michigan-snow-totals','michigan-snow-depth','snow-storm-timeline'].includes(path.split('/')[1])&&prior?.mode)||initialMode;
  const previous=normalize(prior);
  const from=previous.from||document.getElementById('goodSnowOrigin')?.value||document.getElementById('townSearch')?.value||'';
  let pick=direct?.id||(mode===previous.mode&&previous.pick)||'';
  if(mode==='fish'&&!direct&&here.searchParams.has('ice-region'))pick='fish-'+here.searchParams.get('ice-region');
  const passDate=document.getElementById('ski-date')?.value;
  return normalize({...previous,mode,pick,from,date:dates(Date.now()).includes(passDate)?passDate:previous.date});
}
function destinationList(){
  const list=catalog.filter(p=>p.mode===plan.mode).sort((a,b)=>a.name.localeCompare(b.name));
  const fish=plan.mode==='fish';
  return opt('',fish?'Choose a water':'Compare the shortlist',plan.pick)+list.map(p=>opt(p.id,p.name,plan.pick)).join('');
}
function tabs(){
  const box=$('[data-wt-tabs]');
  box.innerHTML=(saved?button('restore','My trip · '+saved.name,'','wt-restore'):'')+
    button('refresh','Refresh reports')+(saved?button('clear','Forget trip'):'');
}
function form(message=''){
  const fish=plan.mode==='fish';
  body.innerHTML=`<div data-wt-tabs></div>
    <form class="wt-form">
    <label>Activity<select name="mode">${Object.entries(modes).map(([id,name])=>opt(id,name,plan.mode)).join('')}</select></label>
    <label>Day · ET<select name="date">${dates(Date.now()).map((date,i)=>opt(date,i===0?'Today, '+label(date).slice(5):label(date),plan.date)).join('')}</select></label>
    <label>From Michigan town<input type="search" name="from" maxlength="65" autocomplete="off" list="wt-towns" placeholder="Anywhere in MI" value="${esc(plan.from)}"></label>
    <datalist id="wt-towns"></datalist>
    <label ${fish?'hidden':''}>Drive limit<select name="limit">${[1,2,3,4,5,6,8,0].map(n=>opt(n,n?n+' hr':'Any',plan.limit)).join('')}</select></label>
    <label class="wt-pick">${fish?'Fishing water':'Destination to compare'}<select name="pick">${destinationList()}</select></label>
    <button class="wt-primary" type="submit">${fish?'Check water':'Compare trips'}</button></form>
    <div class="wt-status" role="status"></div><div class="wt-results"></div>`;
  tabs();
  const f=$('form'),input=f.elements.from;
  function suggest(){
    const q=townKey(input.value);
    const list=[...towns.keys()].filter(t=>t.startsWith(q)).slice(0,15);
    $('#wt-towns').innerHTML=list.map(k=>opt(towns.get(k).name,towns.get(k).name)).join('');
  }
  suggest();
  input.addEventListener('input',()=>{
    suggest();
    cancel();
    $('.wt-results').replaceChildren();
    status('Choose a town and apply your changes, or clear the town for statewide results.');
  });
  f.addEventListener('submit',e=>{e.preventDefault();apply()});
  f.addEventListener('change',e=>{
    if(e.target===input)return;
    if(e.target.name==='mode'){
      plan.mode=e.target.value;
      plan.pick='';
      formFromFields(f);
      form();
      $('[name=mode]').focus({preventScroll:true});
    }
    apply();
  });
  run(message);
}
function formFromFields(f){
  const e=f.elements;
  plan.date=e.date.value;
  plan.limit=Number(e.limit.value);
  plan.from=e.from.value.trim();
}
function apply(){
  const f=$('form');
  formFromFields(f);
  const from=towns.get(townKey(plan.from));
  if(plan.from&&!from){
    cancel();
    $('.wt-results').replaceChildren();
    status('Choose a Michigan town from the suggestions or clear the field to compare statewide.');
    f.elements.from.focus();
    return;
  }
  plan.from=from?.name||'';
  plan.pick=f.elements.pick.value;
  if(!plan.pick&&plan.mode==='fish')count('water_picker');
  count('compare');
  run();
}
function status(text){$('.wt-status').textContent=text}
function cancel(){
  controller?.abort();
  controller=new AbortController();
  version++;
  busy=false;
}
const getOrigin=()=>towns.get(townKey(plan.from));
const isSaved=p=>saved?.pick===p.id&&saved.date===plan.date;
function changeText(p){
  if(!isSaved(p))return '';
  const delta=changes(saved.baseline,p);
  return `<p class="wt-change"><b>Since you saved this trip · ${esc(stamp(saved.when))}</b> ${esc(delta.join(' ')||'No comparable change found. Check the dates and missing readings below.')}</p>`;
}
function actions(p){
  const text=isSaved(p)?'Update saved trip':saved?'Replace saved trip':'Save for '+label(plan.date);
  return `<div class="wt-actions">${button('save',text,p.id,'wt-primary')}${button('near','Other activities nearby',p.id)}</div>`;
}
function townLinks(p){
  const q=encodeURIComponent(p.near);
  const pin=p.mode==='fish'?'':'&tripPlace='+encodeURIComponent(p.id);
  return `<div class="wt-links"><b>${esc(p.near)}</b>${link('/michigan-snow-totals/?town='+q+'&window=24h','Snowfall')}${link('/michigan-snow-depth/?near='+q+pin+'#depth','Depth map')}${link('/snow-storm-timeline/?q='+q+'%2C%20MI','Storm timing')}</div>`;
}
function metric(title,value,detail){
  return `<div><span>${esc(title)}</span><b>${esc(value)}</b><small>${esc(detail)}</small></div>`;
}
function water(p){
  const c=p.chart,w=p.weather;
  const context=p.paused?'Outside the November–March reporting season.':p.inland?'Inland water · No regional ice chart.':c?'USNIC · '+c.samplesMatched+' of '+c.samplesExpected+' samples · '+stamp(c.validAt):'No usable current USNIC chart. Missing data does not mean open water.';
  return `<div class="wt-water">
    <p class="wt-eyebrow">Ice fishing · ${label(plan.date)}</p>
    <h2>${esc(p.name)}</h2>
    <p class="wt-warning"><b>Ice thickness and strength are unknown.</b> No ice is safe ice. Surface cover, air temperature and wind cannot verify ice at your fishing spot.</p>
    ${changeText(p)}
    <div class="wt-stats">${metric('Surface cover at sampled points',c?.rangeLabel||'Unknown',context)}
    ${metric('Air temperature',w?w.minTempF+'–'+w.maxTempF+'°F':'Unknown',w?w.thawHours+' of '+w.hours+' forecast hours above 32°F':'No current forecast for this day')}
    ${metric('Peak forecast wind',w?w.maxWindMph+' mph':'Unknown',w?'From '+(w.strongestWindDirection||'unknown direction')+' · NWS':'Wind unavailable')}</div>
    ${w?'<p>NWS · '+label(plan.date)+' · '+w.hours+' hours covered · issued '+esc(stamp(w.issuedAt))+'</p>':''}
    <p><b>Local ice check</b> · No verified on-ice measurement here. Ask a local bait shop or guide for a dated report for this specific area. Fishing reports can pause between seasons.</p>
    <div class="wt-links">${link(p.url+'#bay-report','Full water report')}${link('/michigan-ice/?ice-region='+p.id.slice(5)+'#water-picker','Water chooser')}${link('https://www.michigan.gov/dnr/education/safety-info/ice-safety','DNR ice guidance')}${link('https://www.michigan.gov/dnr/things-to-do/fishing/weekly','DNR fishing reports')}${link('https://www.michigan.gov/dnr/things-to-do/winter/ice-fish','Ice fishing basics')}</div>
    <p>Land reference · ${esc(p.town)}${p.travel&&p.town!==plan.from?' · '+drive(p.travel)+' estimated from '+esc(plan.from):''}. This town is for weather and travel planning only.</p>
    ${townLinks(p)}${actions(p)}</div>`;
}
function activityLinks(p){
  const title={xc:'Trail report',downhill:'Hill report',sled:'Check route',weekend:'Weekend itinerary',outing:'Field guide',snowshoe:'Trail notes',hike:'Trail notes'}[p.mode]||'Open guide';
  return '<div class="wt-links">'+link(p.url,title)+(p.source?link(p.source,p.grooming?'Grooming report':p.mode==='downhill'?'Lift operator':'Official information'):'')+
    (p.mode==='downhill'?link('/epic-ikon-pass/?date='+plan.date+'#pass-form','Check pass dates'):'')+
    (p.mode==='christmas'?link('/white-christmas-michigan/','Christmas odds'):'')+'</div>';
}
function forecastText(p){
  const o=p.outlook;
  if(!o)return 'No current hourly forecast for this day. Check storm timing for the next 72 hours.';
  return 'NWS · '+o.low+'–'+o.high+'°F · '+o.thaw+' of '+o.count+' hours above freezing'+(o.mix?' · rain or drizzle mentioned':'')+
    (o.snow>0?' · ~'+o.snow+'″ new snow forecast':'')+'. Issued '+stamp(o.issued)+'.';
}
function card(p,i){
  const d=p.depth,r=p.snow;
  const name=isSaved(p)?'Saved trip':plan.pick===p.id?'Your choice':i?'Alternative':'First to check';
  const tag=p.ops.blocked?'Closure reported':name;
  return `<div class="wt-card${p.ops.blocked?' wt-closed':''}" data-entry="${esc(p.id)}">
    <p class="wt-eyebrow">${esc(tag)} · ${esc(p.town)}${p.travel?' · '+drive(p.travel):''}</p>
    <h2>${esc(p.name)}</h2>
    <p class="wt-report">${esc(p.ops.text)}</p>
    ${changeText(p)}
    <div class="wt-stats">${metric('Ground depth',amount(d?.amount),d?d.name+' · '+d.distance+' mi · '+label(d.date):'No station reading within 20 mi')}
    ${metric('Snowfall report',amount(r?.amount),r?r.name+' · '+r.distance+' mi · '+stamp(r.time):'No measured report within 20 mi in 24 hours')}</div>
    <div class="wt-forecast"><b>${label(plan.date)} forecast</b> <span>${esc(forecastText(p))}</span></div>
    ${activityLinks(p)}${townLinks(p)}${actions(p)}</div>`;
}
function nearby(p){
  // Close to this destination, keeping the trip's original departure town.
  const list=[];
  for(const mode of ['weekend','xc','hike','snowshoe','downhill','sled','fish']){
    if(mode===p.mode)continue;
    const match=catalog.filter(q=>q.mode===mode&&miles(p,q)<=40).sort((a,b)=>miles(p,a)-miles(p,b))[0];
    if(match)list.push(button('choose',modes[mode]+' · '+match.name,match.id));
  }
  return '<b>Within 40 miles of '+esc(p.name)+'</b><p>Straight-line distances to planning points. Fishing uses a nearby town. Check each activity separately.</p><div class="wt-links">'+(list.join('')||'No other listed activities nearby.')+'</div>';
}
function decision(){
  const [a,b]=visible;
  if(!a)return '';
  if(a.ops.blocked)return b&&!b.ops.blocked?'Check '+b.name+' instead. Your first choice has a closure report.':'Review closures before making a plan.';
  if(a.mode==='sled')return 'Check the exact route. Snowfall alone cannot establish trail conditions.';
  if(a.mode==='outing'||a.mode==='hike')return plan.from?'Compare travel from '+plan.from+' and local reports.':'Choose a starting town to compare travel times.';
  if(b&&a.outlook?.count===24&&b.outlook?.count===24&&!b.ops.blocked&&b.depth?.amount>0&&
     b.depth.amount>=a.depth?.amount&&a.outlook.thaw-b.outlook.thaw>=6){
    return 'Compare '+b.name+' for fewer hours above freezing and at least as much measured snow nearby.';
  }
  if(plan.pick&&b&&b.priority>a.priority)return b.name+' has '+amount(b.depth?.amount)+' on the ground nearby. Your choice stays selected.';
  if(a.ops.confirmed&&plan.date===day(Date.now()))return a.name+' has a dated lift report today.';
  if(a.priority>0)return a.name+' has '+(a.depth.amount==='T'?'a trace of snow':amount(a.depth.amount))+' on the ground at a nearby station. Check conditions at the destination.';
  return 'No positive depth reading for the first option. Review the local reports before choosing.';
}
function method(){
  return `<details class="wt-method"><summary>How these options compare</summary>
    <p>Each destination uses the nearest ACIS station within 20 miles reporting today, then yesterday. A separate NWS report is the nearest measured snowfall reported in the last 24 hours. It can cover a different time period. Neither measures the trail surface.</p>
    <p>For snow trips we group nearby positive depths by date, then by 6″ or more, 3–5.9″ and lighter cover. Today’s operator confirmation takes priority for skiing today. Closures move down. Rides, walks and outings do not use depth to judge access. Ties use shorter travel, then closer stations. The forecast compares the two displayed places only.</p>
    <p>Travel uses straight-line distance at 48 mph plus 12 minutes, via the Mackinac Bridge between peninsulas. Estimates can be low around water. Confirm the road route and parking. All dates use Eastern time.</p></details>`;
}
const nav='<div class="wt-nav">'+[
  ['/michigan-snow-totals/','Snow totals'],['/michigan-snow-depth/#best-snow','Snow finder'],
  ['/lake-effect-snow/','Lake effect'],['/michigan-cross-country-skiing/','XC trails'],
  ['/michigan-ski-hills/','Ski hills'],['/snowmobile/','Snowmobile routes'],
  ['/michigan-ice/#water-picker','Ice reports'],['/michigan-winter-weekends/','Winter weekends']
].map(([href,text])=>link(href,text)).join('')+'</div>';
function render(message=''){
  const target=$('.wt-results');
  const fish=plan.mode==='fish';
  const p=visible[0];
  const expired=saved&&saved.date<day(Date.now());
  const anyOutside=p&&plan.from&&plan.limit&&p.travel>plan.limit*60;
  const notes=[message,expired?'Saved date has passed. Choose a new day to update your trip.':''];
  if(fish){
    target.innerHTML=(p?water(p):'<p>Choose a water above to see dated surface observations where available and the weather for your day. Ice thickness and strength are unknown.</p>'+fallback)+nav;
  }else{
    if(!plan.from)notes.push('Showing statewide results. Enter a town to apply the drive limit.');
    const countText=rows.length+' '+(rows.length===1?'place':'places')+(plan.from&&plan.limit?' within ~'+plan.limit+' hr of '+plan.from:'');
    const list=rows.filter(r=>!visible.includes(r));
    target.innerHTML=(p?`<div class="wt-lead"><p class="wt-eyebrow">${esc(countText)} · ${label(plan.date)}</p>
      <p>${esc(decision())}</p></div>${anyOutside?'<p class="wt-warning">Your selected destination is outside the estimated drive limit. It stays here for comparison.</p>':''}
      <div class="wt-grid">${visible.map(card).join('')}</div>
      ${list.length?`<details class="wt-more"><summary>Compare another destination (${list.length})</summary>
        ${list.map(q=>button('choose',q.name+' · '+(q.ops.blocked?'Closure reported':amount(q.depth?.amount)+' nearby')+(q.travel?' · '+drive(q.travel):''),q.id)).join('')}</details>`:''}`:
      '<p>No matches within this estimated drive. Try a longer limit or switch activities.</p>'+button('all','Show statewide options'))+method()+nav;
  }
  status(notes.filter(Boolean).join(' '));
}
async function run(message=''){
  cancel();
  const ticket=version,signal=controller.signal;
  // A cache miss can produce a report after the request begins. Each reader
  // checks freshness at receipt. Only the date picker uses the start time.
  const started=Date.now();
  const origin=getOrigin();
  const pick=localSource(plan.pick);
  rows=[];visible=[];
  if(!dates(started).includes(plan.date)){
    plan.date=day(started);
    form('Your previous date has passed. Showing today.');
    return;
  }
  busy=true;
  write('sessionStorage',tabKey,plan);
  $('.wt-results').replaceChildren();
  status('Checking dated reports for '+label(plan.date)+'…');
  if(plan.mode==='fish'){
    if(pick){
      const packet=await get('/api/ice-now?region='+pick.id.slice(5),signal);
      if(ticket!==version)return;
      visible=[{...pick,travel:minutes(origin,pick),...iceReport(pick,packet,plan.date)}];
    }
  }else{
    const opsUrl={downhill:'/api/michigan-ski',sled:'/api/snowmobile'}[plan.mode];
    const [depth,totals,ops]=await Promise.all([get('/api/michigan-snow-depth',signal),get('/api/michigan-snow-totals',signal),opsUrl&&get(opsUrl,signal)]);
    if(ticket!==version)return;
    const all=shortlist(catalog,{...plan,limit:0},origin,{depth,totals,ops});
    rows=all.filter(r=>!origin||!plan.limit||r.travel<=plan.limit*60);
    const selected=all.find(p=>p.id===plan.pick);
    visible=selected?[selected,...rows.filter(p=>p!==selected).slice(0,1)]:rows.slice(0,2);
    if(visible.length){
      // Show the evidence immediately. Forecast responses can never replace
      // a later selection, move a focused control, or change the saved trip.
      render(message);
      $('.wt-results').querySelectorAll('.wt-forecast span').forEach(el=>el.textContent='Checking the NWS forecast…');
      const pair=visible;
      await Promise.all(pair.map(async(p,i)=>{
        const q='?trip=1&lat='+p.lat.toFixed(2)+'&lon='+p.lon.toFixed(2);
        const data=await get('/api/snow-timeline'+q,signal);
        if(ticket!==version)return;
        p.outlook=forecast(p,data,plan.date);
        const node=$('[data-entry="'+p.id+'"]');
        node.querySelector('.wt-forecast span').textContent=forecastText(p);
        if(isSaved(p)&&node.querySelector('.wt-change'))node.querySelector('.wt-change').outerHTML=changeText(p);
        $('.wt-lead p:last-child').textContent=decision();
      }));
    }
  }
  if(ticket!==version)return;
  if(plan.mode==='fish'||!visible.length)render(message);
  loaded=Date.now();
  busy=false;
}
function syncFinder(){
  const f=document.getElementById('goodSnowForm');
  if(!f||!plan)return;
  if(plan.from)document.getElementById('goodSnowOrigin').value=plan.from+', MI';
  const set=(id,val)=>{
    const select=document.getElementById(id);
    if([...select.options].some(o=>o.value===String(val)))select.value=val;
  };
  if([2,3,4,5].includes(plan.limit))set('goodSnowDrive',plan.limit);
  const weekday=new Date(plan.date+'T12:00Z').getUTCDay();
  if(plan.date===day(Date.now()))set('goodSnowTrip','today');
  else if(weekday===6||weekday===0)set('goodSnowTrip',weekday?'saturday':'sunday');
  set('goodSnowActivity',['xc','snowshoe'].includes(plan.mode)?plan.mode:'any');
}
function choose(id){
  const picked=localSource(id);
  if(!picked)return;
  plan={...plan,mode:picked.mode,pick:id};
  form();
  $('form [name=pick]').focus({preventScroll:true});
  root.scrollIntoView({block:'start'});
}
root.addEventListener('click',e=>{
  const b=e.target.closest('button[data-wt]');
  if(!b)return;
  const action=b.dataset.wt;
  const p=visible.find(d=>d.id===b.dataset.key);
  if(action==='refresh'){apply();count('refresh')}
  if(action==='choose')choose(b.dataset.key);
  if(action==='all'){plan.limit=0;form()}
  if(action==='restore'&&saved){
    plan=normalize(saved);
    form(saved.pick?'':'Select Burt Lake or Mullett Lake to update your saved trip.');count('return');
  }
  if(action==='clear'){
    if(!write('localStorage',savedKey,null)){status('Browser storage blocked. Cannot remove this saved trip.');return}
    write('sessionStorage',tabKey,null);
    saved=null;
    heading();
    plan=normalize({mode:initialMode});
    form('Saved trip removed from this browser.');
    write('sessionStorage',tabKey,null);
    count('clear');
  }
  if(action==='near'&&p){
    const container=b.closest('.wt-card,.wt-water');
    const box=container.querySelector('.wt-near');
    if(box){box.remove();b.setAttribute('aria-expanded','false');return}
    b.setAttribute('aria-expanded','true');
    container.insertAdjacentHTML('beforeend','<div class="wt-near">'+nearby(p)+'</div>');
  }
  if(action==='save'&&p){
    if(!dates(Date.now()).includes(plan.date)){run();return}
    const next={...plan,pick:p.id,name:p.name,baseline:snapshot(p),when:Date.now()};
    if(!write('localStorage',savedKey,next)){
      status('Storage is blocked. You can still compare reports in this tab.');
      return;
    }
    saved=next;
    plan.pick=p.id;
    $('[name=pick]').value=p.id;
    write('sessionStorage',tabKey,plan);
    heading();tabs();
    syncFinder();
    status('Saved '+p.name+' for '+label(plan.date)+' on this browser. Open My trip to recheck. No automatic alerts.');
    for(const node of root.querySelectorAll('[data-wt=save]')){
      node.textContent=node===b?'Saved on this browser':'Replace saved trip';
      if(node!==b)node.closest('.wt-card,.wt-water').querySelector('.wt-change')?.remove();
    }
    count('save');
  }
});
async function open(){
  if(!root.open)return;
  saved=savedPlan();
  if(!catalog){
    statusOrFallback();
    const [list,data]=await Promise.all([get('/assets/winter-trip-catalog.json'),get('/assets/michigan-places.json')]);
    if(!Array.isArray(list)||!Array.isArray(data?.places)){
      body.innerHTML=fallback+button('retry','Retry trip planner');
      return;
    }
    towns=townList(data.places);catalog=list;
  }
  if(!root.open)return;
  plan=initial();
  if(activeTab&&plan.mode==='fish')plan.pick=placeFromPage()?.id||'';
  activeTab=false;
  form();
  count('open');
}
function statusOrFallback(){
  body.innerHTML='<p role="status">Opening the trip planner…</p>'+fallback;
}
root.addEventListener('toggle',()=>{if(root.open)open();else cancel()});
root.addEventListener('click',e=>{if(e.target.closest('[data-wt=retry]'))open()});
function fragment(){
  if(location.hash==='#winter-trip'){
    root.open=true;
    root.scrollIntoView({block:'start'});
  }
}
function recheck(){
  heading();
  if(!root.open||!plan||busy||document.hidden||!loaded||!visible.length)return;
  const current=savedPlan();
  if(current?.when!==saved?.when){saved=current;tabs();apply();return}
  if(Date.now()-loaded>=15*60000||!dates(Date.now()).includes(plan.date))apply();
}
window.addEventListener('hashchange',fragment);
window.addEventListener('pageshow',recheck);
window.addEventListener('storage',recheck);
document.addEventListener('visibilitychange',recheck);
setInterval(recheck,60000);
heading();
fragment();
// The water picker controls the ice screen. A browser's saved itinerary is
// independent from the existing water, snow-town, hill and route watchlists.
document.getElementById('water-picker')?.addEventListener('click',e=>{
  const tap=e.target.closest('[data-water]');
  if(!tap)return;
  activeTab=true;
  if(root.open&&catalog)choose('fish-'+tap.dataset.water);
});
const prior=read('sessionStorage',tabKey)||read('localStorage',savedKey);
if(prior&&typeof prior.from==='string'&&/^[A-Za-z .'-]{2,65}$/.test(prior.from)&&dates(Date.now()).includes(prior.date)){
  plan=prior;
  syncFinder();
  plan=null;
}
document.getElementById('goodSnowForm')?.addEventListener('submit',()=>{
  const from=document.getElementById('goodSnowOrigin').value;
  if(!/^[A-Za-z .,'-]{2,65}$/.test(from))return;
  const key=document.getElementById('goodSnowTrip').value;
  const target=dates(Date.now()).find((d,i)=>key==='today'?i===0:new Date(d+'T12:00Z').getUTCDay()===(key==='saturday'?6:0));
  const activity=document.getElementById('goodSnowActivity').value;
  const next={from,date:target,mode:['xc','snowshoe'].includes(activity)?activity:'weekend',limit:Number(document.getElementById('goodSnowDrive').value)};
  // Resolve only a catalog town before remembering an origin, never coordinates
  // or unrecognized free text.
  const adopt=t=>{
    const town=t.get(townKey(from));
    if(!town)return;
    next.from=town.name;
    write('sessionStorage',tabKey,next);
    if(root.open&&catalog){plan=normalize(next);form()}
  };
  if(towns)adopt(towns);
  else get('/assets/michigan-places.json').then(d=>{if(d?.places)adopt(townList(d.places))});
});
