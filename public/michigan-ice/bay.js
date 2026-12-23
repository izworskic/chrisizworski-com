// The same report is embedded in the statewide picker and each regional page.
// Reuse the water chart that feeds the map. Keep each station independent.
import {BAYS,bayReadings,weatherWeek,sinceReport} from './bay-readings.mjs';
import {stamp,label,day} from '../assets/winter-trip-core.mjs';
import {sitesFor,siteFor,closestSample,currentNote,reportMoment,compareMinute} from './shore-check.mjs';
import {satelliteView,satelliteTiming,satellitePanel,bindImages,paintSatellite,coverage} from './satellite.mjs';
import {radarPanel,radarViewer} from './radar.mjs';
import {passesFor,radarTiming,searchRadar} from './radar-core.mjs';
import {locator} from './chart-locators.mjs';
import {dailyChange,sampleChange} from './daily-change.mjs';
import {NOTES} from './shore-notes.mjs';
const root=document.getElementById('bay-report');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(t,opts)=>new Date(t).toLocaleString('en-US',{timeZone:'America/Detroit',...opts});
const clock=t=>fmt(t,{hour:'numeric',hour12:true,weekday:'short'});
const shortDay=d=>fmt(d+'T12:00:00Z',{month:'short',day:'numeric'});
const wire=async (url,timeout=14000)=>{
  try{
    const reply=await fetch(url,{signal:AbortSignal.timeout(timeout)});
    return reply.ok?await reply.json():null;
  } catch { return null; }
};
let radarRequest,paintRadar;
function readRadar(){
  radarRequest??=wire('/api/ice-radar').finally(()=>{radarRequest=null});
  return radarRequest;
}
// A reader opening radar can recover a failed site lookup directly. Never
// request this catalog for a closed panel or forward the selected location.
let backupRequest,backupPacket;
function backupRadar(){
  if(backupPacket&&Date.now()-backupPacket.checked<20*60000)return Promise.resolve(backupPacket);
  backupRequest??=searchRadar().then(packet=>backupPacket=packet)
    .catch(()=>({unavailable:true})).finally(()=>{backupRequest=null});
  return backupRequest;
}
let chartRequest,comparison;
function readChartPair(){
  chartRequest??=wire('/api/ice-change',18000).finally(()=>{chartRequest=null});
  return chartRequest;
}
let satelliteRequest;
function readSatellite(){
  // All mapped waters share one fetch, even when a visitor switches bays.
  satelliteRequest??=wire('/api/ice-satellite',18000).finally(()=>{satelliteRequest=null});
  return satelliteRequest;
}
const chartUrl=id=>'/api/ice-now?region='+id;
const historyUrl=id=>'/api/ice?view=bay&region='+id;
const windUrl=id=>'/api/buoy/'+BAYS[id].buoy;
const page=id=>BAYS[id].url+'#bay-report';
const mapLink=b=>b.lake?'<button type="button" data-bay="map">See ice map</button>':
  '<a href="https://www.michigan.gov/dnr/things-to-do/fishing/where/inland-lake-maps/counties/'+b.county+'-county">DNR lake maps</a>';
const climateName=b=>b.climateName||b.land;
const area={huron:'Lake Huron',michigan:'Lake Michigan',stclair:'Southeast Michigan'};
const pattern={cold:'Stayed at or below freezing',cross:'Reached both sides of freezing',mild:'Stayed above freezing'};
const windText=w=>w.mph+' mph'+(w.from?' from '+w.from:w.mph?' · direction unknown':'');
const track=name=>{try{window.gtag?.('event','ice_bay_'+name,{page_location:location.origin+location.pathname,page_referrer:''})}catch{}};
let slug,data,version=0,more=false,chosen,refreshed,signature,others,peers;
function phone(office,number){
  return `<a class="br-phone" href="tel:+1${number.replaceAll('-','')}">${esc(office)} <b>${esc(number)}</b></a>`;
}
function checkPanel(b){
  const {office,phone:number,question}=b.localCheck;
  const source='https://www.michigan.gov/dnr/about/contact/'+(slug==='houghton-lake'?'csc':'fisheries');
  const dates=weatherWeek(null,slug,Date.now()).reverse();
  return `<section id="br-check" aria-labelledby="br-check-title" tabindex="-1">
    <div class="br-site">
      <label for="br-site">${esc(b.name)} access point</label>
      <select id="br-site"><option value="">Choose a location</option>
        ${sitesFor(slug).map(site=>`<option value="${site.id}">${esc(site.name)}</option>`).join('')}
      </select>
    </div>
    <div id="br-local" role="status" aria-atomic="true" hidden></div>
    <div class="br-evidence">
      <span class="br-tag">Before you drive · ${esc(b.name)}</span>
      <h3 id="br-check-title">What changed since your ice report?</h3>
      <div class="br-controls">
        <label>Report from<select id="br-date"><option value="">Last 3 full days</option>
          <option value="${day(Date.now())}">Today</option>
          ${dates.map(({date})=>`<option value="${date}">${label(date)}</option>`).join('')}
        </select></label>
        <label id="br-time-label" hidden>Time · ET (optional)<input type="time" id="br-time" autocomplete="off"></label>
      </div>
      <div id="br-since" role="status" aria-atomic="true"></div>
    </div>
    <div class="br-call">
      <div id="br-general"><span class="br-tag">Ask about your shore</span>
        <p>${esc(question)}</p>
        <p id="br-ask"></p>
        ${phone('DNR · '+office,number)}
        <small>Ask for a local fishing contact. The office cannot certify ice safety. <a href="${source}">DNR directory</a></small>
      </div>
    </div></section>`;
}
function showSite(view,r){
  const id=root.querySelector('#br-site').value;
  const site=siteFor(slug,id),local=root.querySelector('#br-local');
  root.querySelector('.br-call').hidden=!!site;
  local.hidden=!site;
  if(!site){local.replaceChildren();delete local._rendered;return}
  const sample=closestSample(slug,id,view);
  const note=currentNote(NOTES,slug,id);
  const primary=note?`<strong>${esc(note.finding)}</strong>
    <small>Observed ${stamp(note.observed)} · <a href="${esc(note.source)}">Original report</a> · Checked ${stamp(note.checked)}</small>`:
    '<strong>No current on-site report here.</strong>';
  let context='This inland lake has no Great Lakes ice chart.';
  if(sample){
    const state=sample.cover==='ice-free water'?'no ice shown':sample.cover?esc(sample.cover):sample.at?'no reading for this point':
      data.ice===undefined?'checking the chart…':'no recent point reading';
    context=`Offshore chart · ${esc(sample.sector)} · ${state}${sample.at?' · '+stamp(sample.at):''}`;
  }
  const link=site.id==='linwood-beach'?`<a href="${esc(site.source)}">Marina reports</a>`:
    '<a href="https://www.michigan.gov/dnr/about/newsroom/closures">DNR closures</a>';
  const followup=r?.lastWarm?' Has anyone checked since '+shortDay(r.lastWarm.date)+'?':' When was it last checked?';
  const html=`<span class="br-tag">At the access · ${esc(site.name)}</span>
    ${primary}
    ${sample?`<p class="br-distance"><b>${sample.distance.toFixed(1)} mi</b> from this launch to the nearest spot we check on the ice chart.</p>`:''}
    <small>${context}</small>
    ${sample&&comparison?.kind==='ice'?'<p class="br-near-change">'+esc(sampleChange(comparison,sample.index))+'</p>':''}
    <p>${esc(site.ask)}${esc(followup)}</p>
    ${phone(site.office,site.phone)}
    <small>Confirm winter access and parking. Ice strength is unknown.</small>
    <div class="br-links"><a href="https://www.google.com/maps/search/?api=1&amp;query=${site.lat},${site.lon}">Map pin</a>${link}
    <a href="tel:+1${BAYS[slug].localCheck.phone.replaceAll('-','')}">DNR fishing contact</a></div>`;
  // Keep focus on a link while the other station requests settle.
  if(local._rendered!==html){
    const focused=local.contains(document.activeElement)?document.activeElement.getAttribute('href'):null;
    local.innerHTML=html;local._rendered=html;
    if(focused)Array.from(local.querySelectorAll('a')).find(a=>a.getAttribute('href')===focused)?.focus({preventScroll:true});
  }
}
function recheckReport(view){
  const date=root.querySelector('#br-date').value||null;
  const r=sinceReport(view,date,Date.now(),true);
  const target=root.querySelector('#br-since');
  root.querySelector('#br-time-label').hidden=!date;
  showSite(view,r);
  const input=root.querySelector('#br-time');
  const moment=reportMoment(date,input.value);
  const error=moment?.error||(date&&input.validity.badInput?'Check the report time.':'');
  input.setAttribute('aria-invalid',String(!!error));
  if(!r||error){
    target.textContent=error||'The date changed. Refresh the water report.';
    root.querySelector('#br-ask').textContent='';
    return;
  }
  let lead,ask='When did someone last check that exact spot?';
  if(r.state==='same-day')lead=date===day(Date.now())?'Today’s station record is still in progress.':'No full days between that report and today.';
  else if(data.weather===undefined)lead='Checking the daily record…';
  else if(!r.observed)lead='No complete station readings for those days.';
  else if(r.state==='above'){
    lead=`Air rose above 32°F on ${r.above} of ${r.observed} recorded ${r.observed===1?'day':'days'}. The high on ${shortDay(r.lastWarm.date)} was ${r.lastWarm.high}°F.`;
    ask='Has anyone checked that spot since the warm weather on '+shortDay(r.lastWarm.date)+'?';
  }else if(r.missing)lead='Recorded highs stayed at or below 32°F. The record has gaps.';
  else lead=r.observed===1?'The daily high was at or below 32°F.':'All '+r.observed+' daily highs stayed at or below 32°F.';
  const latest=passesFor(slug,data.radar)[0];
  const radar=radarTiming(latest,date,moment);
  const sky=satelliteTiming(satelliteView(slug,data.satellite),date,moment);
  const exact=compareMinute(Date.parse(view.chart?.validAt),moment);
  const timing=exact?{
    later:'The chart file is newer than your report.',earlier:'The chart file predates your report.',
    same:'The chart and report have the same minute. Their order is unknown.'
  }[exact]:r.chartOrder?{
    later:'The chart file is newer than your report.',earlier:'The chart file predates your report.',
    same:'The chart file and report share a date. Their order is unknown.'
  }[r.chartOrder]:'';
  const wind=view.wind;
  const recent=compareMinute(wind?.at,moment)==='later'?
    '<p>Later wind at '+esc(wind.source)+' · '+windText(wind)+' · '+stamp(wind.at)+'.</p>':'';
  const f=r.forecast;
  const next=f?.turn?'NWS forecast air '+(f.rising?'rises above':'returns to or below')+' 32°F around '+clock(f.turn)+' ET.':
    f?'NWS forecasts '+f.thaw+' of the next 24 hours above 32°F.':
    data.ice===undefined?'Checking the forecast…':'No complete 24-hour air forecast.';
  const range=r.start?shortDay(r.start)+(r.start===r.end?'':' – '+shortDay(r.end)):'Through yesterday';
  const gaps=data.weather!==undefined&&r.missing?' · '+r.missing+' missing':'';
  target.innerHTML=`<p><strong>${esc(lead)}</strong></p>
    ${r.start?'<small>'+esc(climateName(BAYS[slug]))+' · '+range+gaps+' · ET</small>':''}
    ${recent}
    ${sky?'<p><strong>NOAA · '+sky+'</strong></p>':''}
    ${radar?'<p>'+radar+' <a href="#br-radar" data-open-radar>View radar · '+stamp(latest.start)+'</a></p>':''}
    ${timing?'<p>'+timing+(timing.includes('newer than')?' Its imagery may be older.':'')+'</p>':''}
    <p>${next}</p><small>Air temperatures cannot tell you whether ice formed, held or broke up.</small>`;
  root.querySelector('#br-ask').textContent=ask;
}

function openReport(id,task){
  const oldRadar=slug===id&&root.querySelector('#br-radar');
  const radarOpen=oldRadar?.open;
  const opened=slug===id&&root.querySelector('#br-sky')?.open;
  const expanded=slug===id&&root.querySelector('#br-change details')?.open;
  const priorImage=opened?root.querySelector('[data-sky-date][aria-pressed="true"]')?.dataset.skyDate:null;
  const priorDate=slug===id?root.querySelector('#br-date')?.value:null;
  const priorTime=priorDate?root.querySelector('#br-time')?.value:'';
  const priorSite=slug===id?root.querySelector('#br-site')?.value:null;
  version++;
  const ticket=version;
  root.hidden=!Object.hasOwn(BAYS,id);
  if(root.hidden){slug=null;return}
  slug=id;
  chosen=null;more=false;others={};data={};signature='';comparison=null;
  refreshed=Date.now();
  const b=BAYS[slug];
  peers=b.peers.slice();
  root.innerHTML=`<div class="br-head"><div><span>${area[b.lake]||'Inland Michigan'} · Ice fishing</span>
    <h2 id="bay-name">${b.name}</h2></div><button type="button" data-bay="refresh">Refresh</button></div>
    <p class="br-limit"><strong>Ice thickness and strength are unknown.</strong> Confirm conditions locally. ${b.lake?'No chart can clear a route onto the ice.':'No Great Lakes ice chart covers this inland lake.'}</p>
    <section id="br-change" tabindex="-1" aria-label="Day-to-day comparison" hidden>
      <div class="br-result" role="status"></div>
      <details${expanded?' open':''} hidden><summary>Map and compare each point</summary><div class="br-points-table"></div></details>
    </section>
    <div id="br-answers" aria-live="polite"></div>
    ${satellitePanel(id)}
    ${radarPanel}
    ${checkPanel(b)}
    <div class="br-actions">${mapLink(b)}
    <a href="#winter-trip">Plan a fishing day</a>
    <button type="button" data-bay="compare" aria-expanded="false" aria-controls="br-other">Compare waters</button></div>
    <div id="br-other" hidden></div>
    <div id="br-forecast"></div><div id="br-days"></div>
    <p class="br-context">${b.detail}</p>
    <details class="br-sources"><summary>Local sources and limits</summary>
    <p>${b.lake?'USNIC chart samples describe surface cover. No sample represents a launch.':'The DNR maps show geography. Local ice cover is unknown.'} Daily temperatures come from ${climateName(b)} (${b.climate||b.airport}). Airport wind comes from ${b.land} (${b.airport}). Directions show where wind comes from. Weather cannot tell you how ice is moving.</p>
    <p>Ask a guide or bait shop when and where someone last checked ice. Michigan fishing reports may pause between seasons.</p>
    ${b.buoy?`<a href="https://www.ndbc.noaa.gov/station_page.php?station=${b.buoy.toLowerCase()}">${b.station} station</a>`:''}
    <a href="https://www.weather.gov/wrh/timeseries?site=${b.airport}">${b.airport} weather</a>
    <a href="https://forecast.weather.gov/MapClick.php?lat=${b.lat}&amp;lon=${b.lon}">NWS local forecast</a>
    <a href="https://www.michigan.gov/dnr/things-to-do/fishing/weekly">DNR fishing reports</a>
    <a href="https://www.michigan.gov/dnr/education/safety-info/ice-safety">DNR ice guidance</a>
    <a href="${page(id)}">Link to this water</a></details>`;
  const radar=root.querySelector('#br-radar');
  paintRadar=radarViewer(radar,id,oldRadar?.dataset?.earlier);
  if(radarOpen||(first&&location.hash==='#br-radar'))radar.open=true;
  const panel=root.querySelector('#br-sky');
  bindImages(panel,id);
  if(opened){
    const prior=Array.from(panel.querySelectorAll('[data-sky-date]')).find(btn=>btn.dataset.skyDate===priorImage);
    if(prior)prior.click();
    panel.open=true;
  }
  const select=root.querySelector('#br-date');
  if(priorDate&&Array.from(select.options).some(o=>o.value===priorDate)){
    select.value=priorDate;
    root.querySelector('#br-time').value=priorTime;
  }
  if(siteFor(slug,priorSite))root.querySelector('#br-site').value=priorSite;
  document.dispatchEvent(new Event('ice-local-ready'));
  const active=bayReadings(id,{});
  paint();
  if(!active)return;
  let triedBackup=false;
  async function recoverRadar(){
    if(ticket!==version||!radar.open||radar.hidden||triedBackup||data.radar===undefined||
      (data.radar&&!data.radar.unavailable))return;
    triedBackup=true;
    data.radar=undefined;
    paintRadar(undefined);
    const packet=await backupRadar();
    if(ticket!==version)return;
    data.radar=packet;
    paint();
  }
  radar.addEventListener('toggle',recoverRadar);
  const requests={radar:readRadar(),ice:task||wire(chartUrl(id)),weather:wire(historyUrl(id)),wind:b.buoy?wire(windUrl(id)):Promise.resolve(null)};
  if(b.lake){
    requests.satellite=readSatellite();
    requests.pair=readChartPair();
  }
  for(const [key,request] of Object.entries(requests)){
    request.then(result=>{
      if(ticket!==version)return;
      data[key]=result;
      if(key==='radar'&&radar.open&&(!result||result.unavailable))recoverRadar();
      else paint();
      if(key==='weather'){
        const row=bayReadings(id,data)?.week.at(-1);
        const daily=row?.state?{...row,station:climateName(b)}:null;
        document.dispatchEvent(new CustomEvent('ice-water-update',{detail:{slug:id,kind:key,daily}}));
      }
      if(key==='ice'&&result?.generatedAt){
        document.dispatchEvent(new CustomEvent('ice-water-update',{detail:{slug:id,packet:result,chart:bayReadings(id,data)?.chart}}));
      }
    });
  }
}
const spotKey=`<div class="br-key" role="group" aria-label="Ice chart key">
  <b>Each circle marks one offshore spot.</b>
  <span><i class="br-dot clear" aria-hidden="true"></i>No ice shown</span>
  <span><i class="br-dot ice" aria-hidden="true"></i>Ice shown</span>
  <span><i class="br-dot gap" aria-hidden="true"></i>No reading</span>
</div>`;
function cover(view){
  const c=view.chart;
  if(!c)return data.ice===undefined?'Checking the USNIC chart…':'No current chart for these samples. Open water cannot be assumed.';
  const {mixed,gaps}=view.summary||{gaps:[]};
  const notes=[];
  if(mixed)notes.push('The amount of ice varied from one spot to another.');
  if(gaps.length)notes.push('The chart had no reading for some spots in '+gaps.join(' and ')+'.');
  const sectors=view.sectors.map(s=>`<div><b>${esc(s.name)}</b>
    <span class="br-points" aria-hidden="true">${s.cells.map(cell=>'<i class="br-dot '+(cell===null?'gap':cell==='ice-free water'?'clear':'ice')+'"></i>').join('')}</span>
    ${s.matched&&s.cover?s.cover==='ice-free water'?'No ice shown':esc(s.cover):'Unknown'}<small>Chart covered ${s.matched} of ${s.total} spots</small></div>`).join('');
  const clear=c.rangeLabel==='ice-free water';
  const spots=c.samplesMatched+' offshore '+(c.samplesMatched===1?'spot':'spots');
  if(clear)notes.push('Ice may still be present near shore or at your launch.');
  return `<strong>${clear?'The chart showed no ice at '+spots+'.':esc(c.rangeLabel)}</strong>
    <small>U.S. National Ice Center · ${stamp(c.validAt)}<br>Chart covered ${c.samplesMatched} of ${c.samplesExpected} offshore spots.</small>
    ${sectors?spotKey+'<div class="br-sectors">'+sectors+'</div>':''}
    ${notes.length?'<p>'+esc(notes.join(' '))+'</p>':''}`;
}
function inland(view){
  if(data.weather===undefined)return 'Checking daily highs and lows…';
  const recorded=view.week.filter(r=>r.state);
  const d=recorded.at(-1),prior=recorded.at(-2);
  if(!d)return 'No complete high and low at '+climateName(BAYS[slug])+' in the past week.';
  const delta=prior&&view.week.indexOf(d)===view.week.indexOf(prior)+1?d.low-prior.low:null;
  const change=delta===null?'':delta===0?'The low was unchanged.':
    'The low was '+Math.abs(delta)+'°F '+(delta>0?'warmer':'colder')+' than on '+shortDay(prior.date)+'.';
  const gap=d!==view.week.at(-1)?' Yesterday’s record is incomplete.':'';
  return `<strong>${d.low}–${d.high}°F</strong><small>${climateName(BAYS[slug])} · ${shortDay(d.date)}</small>
    <p>${pattern[d.state]}. ${change}${gap}</p>`;
}
function windReport(view){
  const w=view.wind,b=BAYS[slug];
  if(b.buoy&&data.wind===undefined)return 'Checking '+b.station+'…';
  if(!w)return data.weather===undefined?'Checking nearby airport…':'No reliable recent wind observation from '+(b.buoy?b.station+' or ':'')+b.land+'.';
  return `<strong>${windText(w)}</strong><small>${w.gust!==null?'Gust '+w.gust+' mph · ':''}${w.source} · ${stamp(w.at)}</small>
    ${w.earlier?'<p>At '+stamp(w.earlier.at)+' the wind was '+windText(w.earlier)+'.</p>':''}
    <p>${w.offWater?'Airport reading on land. '+(b.buoy?b.station+' has no reliable recent wind.':'Wind over the lake may differ.'):'Wind at the station can differ from your shoreline.'}</p>`;
}
function forecast(f){
  if(!f)return '<p>'+(data.ice===undefined?'Checking the local forecast…':'No current hourly forecast here.')+'</p>';
  const change=f.turn?'Air '+(f.turn.temp>32?'rises above':'returns to or below')+' 32°F around '+clock(f.turn.t)+'.':'';
  const title=f.count?f.thaw+' of '+f.count+' forecast hours above 32°F':'Air temperature unavailable';
  return `<h3>${title}</h3><p>${change} ${f.count<24?'Partial data. Missing hours stay unknown.':''}</p>
    <div class="br-hours">${f.blocks.map(s=>`<div><b>${clock(s.at)}</b>
    <span>${s.temps===6?s.low+'–'+s.high+'°F':'Temp unknown'}</span>
    <small>${s.winds===6?windText(s.peak):'Wind unknown'}</small></div>`).join('')}</div>
    <small>Six hours per block · Peak wind · Eastern time · NWS issued ${stamp(f.issued)}</small>`;
}
function week(rows){
  if(data.weather===undefined)return '<p>Checking station history…</p>';
  const recorded=rows.filter(r=>r.state);
  if(!recorded.length)return '<p>Seven-day air history unavailable at '+climateName(BAYS[slug])+'.</p>';
  const id=chosen||recorded.at(-1).date;
  const scale=46/Math.max(8,...rows.flatMap(r=>r.state?[Math.abs(32-r.high),Math.abs(32-r.low)]:[]));
  const parts=rows.map(r=>{
    const name=shortDay(r.date);
    const text=r.state?r.low+' to '+r.high+'°F · '+pattern[r.state]:'Missing observation';
    const place=t=>Math.max(3,Math.min(97,50+(t-32)*scale));
    const bottom=place(r.low),top=place(r.high);
    return `<button type="button" data-day="${r.date}" aria-pressed="${id===r.date}" aria-description="${name} · ${text}">
      <span class="br-high">${r.state?r.high+'°':'—'}</span>
      <span class="br-track">${r.state?`<i style="bottom:${bottom}%;height:${Math.max(3,top-bottom)}%"></i>`:''}</span>
      <span class="br-low">${r.state?r.low+'°':'—'}</span><b>${name.split(' ')[1]}</b></button>`;
  });
  return `<div class="br-week"><div><span class="br-tag">Last seven days · Station air</span>
    <h3>${recorded.filter(r=>r.high>32).length} of ${recorded.length} recorded days above 32°F</h3>
    <p>${climateName(BAYS[slug])} · ACIS · ${shortDay(rows[0].date)} to ${shortDay(rows.at(-1).date)}</p>
    <small>Daily highs and lows. The dashed line marks freezing. Select a day for details.</small></div>
    <div><div class="br-chart">${parts.join('')}</div><div class="br-day" role="status"></div></div></div>`;
}
function detail(rows){
  const el=root.querySelector('.br-day');if(!el)return;
  const row=rows.find(r=>r.date===chosen)||rows.filter(r=>r.state).at(-1);
  el.textContent=label(row.date)+' · '+(row.state?row.low+'–'+row.high+'°F · '+pattern[row.state]:'Observation missing');
  root.querySelectorAll('[data-day]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.day===row.date)));
}
// Retain the disclosure and keyboard focus while unrelated feeds arrive.
const actions=document.querySelector('#water-detail .water-actions');
const jump=document.createElement('a');
jump.id='water-change';
jump.href='#br-change';
jump.hidden=true;
actions?.before(jump);
jump.addEventListener('click',()=>{
  const details=root.querySelector('#br-change details');
  if(details&&!details.hidden)details.open=true;
});
function chartLocator(c){
  const map=locator(slug);
  if(!map)return '';
  const {height,positions,path,miles,pixels}=map;
  const pins=positions.map(([x,y],i)=>{
    const p=c.points[i];
    return `<g class="br-pin-${p?.trend||'unknown'}" transform="translate(${x} ${y})">
      <circle r="11"/><text y="4.5" text-anchor="middle">${i+1}</text></g>`;
  }).join('');
  const key=Object.entries({higher:'Blue ↑ higher',lower:'Amber ↓ lower',same:'White = same',overlap:'Purple = unclear',missing:'Dashed = unknown'})
    .filter(([trend])=>c.counts[trend]).map(([,label])=>label).join(' · ');
  return `<figure><svg viewBox="0 0 320 ${height}" role="img" aria-label="${esc(BAYS[slug].name)} offshore chart points, numbered to match the tables. North is up.">
    <rect width="320" height="${height}" fill="#f4f0e3"/>
    <path d="${path}" fill-rule="evenodd" fill="#bcdfe9" stroke="#5e879a" stroke-width="1.3"/>
    <path d="M20 9l-6 16 6-3 6 3Z" fill="#153c50"/><text x="15" y="39">N</text>
    <g transform="translate(306 ${height-12})"><path d="M0 -4V0H-${pixels}v-4" fill="none" stroke="#153c50" stroke-width="2"/>
    <text text-anchor="end" y="-8">${miles} mi</text></g>${pins}
    </svg><figcaption>${key}<br>Offshore points · Natural Earth shoreline</figcaption></figure>`;
}
function pointTable(sector,c){
  const row=(field,label)=>'<tr><th scope="row">'+label+'</th>'+sector.cells.map(p=>
    '<td>'+esc(p?.[field]||'—')+'</td>').join('')+'</tr>';
  return `<table><caption>${esc(sector.name)}</caption><thead><tr><th scope="col">Chart</th>
    ${sector.cells.map((_,i)=>'<th scope="col">#'+(sector.start+i+1)+'</th>').join('')}</tr></thead>
    <tbody>${row('from',c.from)}${row('to',c.to)}
    <tr><th scope="row">Change</th>${sector.cells.map(p=>{
      const trend=p?.trend||'unknown';
      return '<td class="br-'+trend+'">'+({higher:'↑ Up',lower:'↓ Down',same:'Same',overlap:'Unclear',unknown:'—'})[trend]+'</td>';
    }).join('')}</tr></tbody></table>`;
}
function paintChange(c){
  const box=root.querySelector('#br-change'),details=box.querySelector('details');
  box.hidden=!c;
  jump.hidden=c?.kind!=='ice';
  if(!c)return;
  const result=box.querySelector('.br-result');
  details.hidden=c.kind!=='ice';
  if(c.kind==='missing'){
    result.innerHTML='<small>Day to day · '+esc(c.reason)+'</small>';
    return;
  }
  if(c.kind==='air'){
    const delta=(n)=>n===0?'unchanged':Math.abs(n)+'°F '+(n>0?'warmer':'colder');
    result.innerHTML=`<span class="br-tag">Air temperatures · ${esc(c.dates)}</span>
      <h3>High ${delta(c.b.high-c.a.high)} · Low ${delta(c.b.low-c.a.low)}</h3>
      <small>ACIS · ${esc(c.station)} · ${c.a.low}–${c.a.high}°F → ${c.b.low}–${c.b.high}°F. Ice cover is unknown.</small>`;
    return;
  }
  jump.textContent=c.from+' → '+c.to+' · '+c.compact;
  jump.setAttribute('aria-label',jump.textContent+'. Compare ice charts for '+BAYS[slug].name);
  const missing=c.total-c.used;
  result.innerHTML=`<span class="br-tag">Daily ice charts · ${c.from} → ${c.to}</span>
    <h3>${esc(c.title)}</h3>
    <div class="br-changes">${c.sectors.map(s=>'<div><b>'+esc(s.name)+'</b><span>'+esc(s.summary)+'</span></div>').join('')}</div>
    <small>U.S. National Ice Center · ${c.used} of ${c.total} points compared.${missing?' Gaps stay unknown.':''}</small>`;
  details.querySelector('.br-points-table').innerHTML=chartLocator(c)+
    '<div class="br-table-pair">'+c.sectors.map(s=>pointTable(s,c)).join('')+'</div>'+
    '<small>We check the same offshore spots each day. Each number marks one spot on both charts. Percentages show how much of the water surface was covered by ice there. A dash marks a missing or conflicting reading. Overlapping ranges give no clear direction. Matching readings cannot tell you if ice moved.</small>'+
    '<a href="https://usicecenter.gov/Products/GreatLakesData">View the source charts</a>';
}
function paint(){
  if(!slug)return;
  const view=bayReadings(slug,data);
  const scan=satelliteView(slug,data.satellite);
  const radar=root.querySelector('#br-radar');
  radar.hidden=!view;
  if(view)paintRadar(data.radar);
  const wind=document.querySelector('#water-wind');
  if(wind){
    const w=view?.wind;
    wind.hidden=!view;
    const label=w?'Wind · '+windText(w)+(w.gust!==null?' · Gusts '+w.gust+' mph':''):
      (data.weather===undefined||(BAYS[slug].buoy&&data.wind===undefined)?'Checking wind…':'No recent wind reading');
    const source=w?(w.offWater?'On land · ':'')+w.source+' · '+stamp(w.at):'';
    if(wind.textContent!==label+source){
      const value=document.createElement('b'),note=document.createElement('span');
      value.textContent=label;
      note.textContent=source;
      wind.replaceChildren(value,note);
    }
  }
  const change=dailyChange(slug,view,data.ice===undefined?undefined:data.pair);
  if(!signature||JSON.stringify(change)!==JSON.stringify(comparison)){
    comparison=change;
    paintChange(change);
  }
  const key=JSON.stringify([view,Object.keys(data),scan?.current.start,passesFor(slug,data.radar)[0]?.id]);
  if(key===signature){
    if(view)showSite(view,sinceReport(view,root.querySelector('#br-date').value||null,Date.now(),true));
    return;
  }
  signature=key;
  const answers=root.querySelector('#br-answers'),days=root.querySelector('#br-days');
  root.querySelector('#br-check').hidden=!view;
  const panel=root.querySelector('#br-sky');
  panel.hidden=!view;
  if(view)paintSatellite(panel,BAYS[slug],scan,data.satellite===undefined,view.wind);
  if(!view){
    answers.textContent='Outside the November–March reporting season. Check local sources for conditions.';
    days.replaceChildren();root.querySelector('#br-forecast').replaceChildren();root.querySelector('.br-actions').hidden=true;root.querySelector('#br-other').hidden=true;return;
  }
  recheckReport(view);
  answers.innerHTML=`<div class="br-pair"><div><span class="br-tag">${BAYS[slug].lake?'Surface cover':'Latest daily air report'}</span>${BAYS[slug].lake?cover(view):inland(view)}</div>
    <div><span class="br-tag">Observed wind</span>${windReport(view)}</div></div>
    `;
  root.querySelector('#br-forecast').innerHTML=`<div class="br-forecast"><span class="br-tag">Next 24 hours</span>${forecast(view.forecast)}</div>`;
  if(!days.querySelector('.br-chart')||!view.week.some(d=>d.state)){
    days.innerHTML=week(view.week);
    detail(view.week);
  }
  if(more)compare();
}
// Start with two relevant neighbors. Fetch other waters only on a selection.
// Keep the controls mounted while responses arrive to retain keyboard focus.
function compare(){
  const box=root.querySelector('#br-other');
  if(!BAYS[slug].lake&&peers.some(id=>BAYS[id].lake)&&!Object.hasOwn(data,'satellite')){
    const ticket=version;
    data.satellite=undefined;
    readSatellite().then(result=>{
      if(ticket!==version)return;
      data.satellite=result;
      if(more)compare();
    });
  }
  if(!box.querySelector('select')){
    box.innerHTML='<p>Compare surface cover, hours above freezing and peak wind over the next 24 hours. All times Eastern.</p>'+
      peers.map((id,i)=>`<label>Water ${i+2}<select data-peer="${i}">${Object.entries(BAYS)
        .filter(([k])=>k!==slug).map(([k,b])=>`<option value="${k}" ${k===id?'selected':''}>${b.name}</option>`).join('')}</select></label>`).join('')+
      '<section aria-live="polite" aria-label="Selected water comparison"></section>';
  }
  for(const select of box.querySelectorAll('select')){
    for(const item of select.options)item.disabled=peers.includes(item.value)&&item.value!==select.value;
  }
  box.querySelector('section').innerHTML=[slug,...peers].map(id=>{
    const packet=id===slug?data.ice:others[id],b=BAYS[id];
    const view=bayReadings(id,{ice:packet});
    const f=view?.forecast,c=view?.chart;
    return `<div><a href="${page(id)}">${b.name} →</a>
      <span>${!b.lake?'Inland · No ice chart':packet===undefined?'Checking…':c?esc(c.rangeLabel)+' · '+c.samplesMatched+'/'+c.samplesExpected+' spots · '+stamp(c.validAt):'Cover unknown'}
        ${b.lake&&data.satellite!==undefined?'<small>GOES-19 · '+coverage(satelliteView(id,data.satellite))+'</small>':''}</span>
      <span>${packet===undefined?'Checking…':f?.count?f.thaw+'/'+f.count+' h above 32°F':'Air forecast unknown'}
        ${f?`<small>${f.peak?'Peak '+windText(f.peak)+' · '+clock(f.peak.t):'Peak wind unknown'}</small>
          <small>NWS issued ${stamp(f.issued)}</small>`:''}</span></div>`;
  }).join('');
  const ticket=version;
  for(const id of peers)if(!Object.hasOwn(others,id)){
    others[id]=undefined;
    wire(chartUrl(id)).then(packet=>{
      if(version!==ticket)return;
      others[id]=packet;if(more&&peers.includes(id))compare();
    });
  }
}
root.addEventListener('change',e=>{
  if(slug&&['br-date','br-time','br-site'].includes(e.target.id)){
    if(e.target.id==='br-date')root.querySelector('#br-time').value='';
    recheckReport(bayReadings(slug,data));
    return;
  }
  const {value,dataset}=e.target;
  if(!more||!['0','1'].includes(dataset.peer)||!Object.hasOwn(BAYS,value)||value===slug||peers.includes(value))return;
  peers[Number(dataset.peer)]=value;
  track('compare_change');
  compare();
});
function openImages(id){
  const panel=document.getElementById(id);
  if(!panel||root.hidden||panel.hidden)return;
  panel.open=true;
  if(panel.dataset.earlier)panel.querySelector('.radar-dates button')?.click();
  panel.querySelector('summary').focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
}
document.getElementById('water-radar')?.addEventListener('click',()=>openImages('br-radar'));
document.getElementById('water-sky')?.addEventListener('click',()=>openImages('br-sky'));
root.addEventListener('click',e=>{
  if(e.target.closest('[data-open-radar]')){
    e.preventDefault();
    openImages('br-radar');
    return;
  }
  const button=e.target.closest('button');
  if(!button)return;
  if(!slug||!bayReadings(slug,data))return;
  if(button.dataset.day){
    chosen=button.dataset.day;detail(bayReadings(slug,data).week);return;
  }
  const what=button.dataset.bay;
  if(!what)return;
  track(what);
  if(what==='refresh'){openReport(slug);root.querySelector('[data-bay=refresh]').focus({preventScroll:true});return}
  if(what==='map'){
    const select=document.getElementById('ice-ex-region');
    if(!select){location.href='/michigan-ice/?ice-region='+slug+'#ice-freeze-explorer';return}
    select.value=slug;select.dispatchEvent(new Event('change',{bubbles:true}));
    select.focus({preventScroll:true});select.scrollIntoView({block:'start'});return;
  }
  if(what==='compare'){
    more=!more;
    button.setAttribute('aria-expanded',String(more));
    root.querySelector('#br-other').hidden=!more;
    if(!more)return;
    compare();
  }
});
let first=true;
function pick({slug,task}){
  openReport(slug,task);
  if(first&&!root.hidden&&location.hash.startsWith('#shore-')&&siteFor(slug,location.hash.slice(7))){
    const pick=root.querySelector('#br-site');
    pick.value=location.hash.slice(7);
    pick.dispatchEvent(new Event('change',{bubbles:true}));
    history.replaceState(history.state,'',location.pathname+location.search+'#br-check');
  }
  if(first&&!root.hidden&&['#bay-report','#br-check','#br-radar','#br-change'].includes(location.hash)){
    document.querySelector(location.hash)?.scrollIntoView({block:'start'});
  }
  first=false;
}
document.addEventListener('ice-bay-selected',event=>pick(event.detail));
if(window.__selectedIceBay)pick(window.__selectedIceBay);
function recheck(){
  if(!slug||document.hidden)return;
  if(day(refreshed)!==day(Date.now())||Date.now()-refreshed>=15*60000)openReport(slug);
  else {paint();if(more)compare()}
}
setInterval(recheck,60000);
document.addEventListener('visibilitychange',recheck);
window.addEventListener('pageshow',recheck);
