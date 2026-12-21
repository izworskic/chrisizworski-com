(function(){
'use strict';
const roots=[...document.querySelectorAll('[data-ski-snow-verdict]')];
if(!roots.length)return;
const $=(root,selector)=>root.querySelector(selector);
const NOHRSC_URL='https://mapservices.weather.noaa.gov/raster/rest/services/snow/NOHRSC_Snow_Analysis/MapServer';
const ERA5_URL='https://open-meteo.com/en/docs/historical-weather-api';
const fixture=new URLSearchParams(window.location.search).get('snowFixture');
const validFixtures=new Set(['go','warm-rain','stale','missing','timeout','positive-adverse','unknown-adverse']);
const selectedFixture=validFixtures.has(fixture)?fixture:null;
if(selectedFixture){let robots=document.querySelector('meta[name="robots"]');if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.appendChild(robots);}robots.content='noindex,nofollow';}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
function dateTime(value){
 const date=new Date(value||'');
 if(!Number.isFinite(date.getTime()))return 'time unavailable';
 return new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(date);
}
function ageLabel(hours){
 if(!Number.isFinite(hours))return 'age unavailable';
 if(hours<1)return 'under 1 hour old';
 const rounded=Math.round(hours);
 return rounded+' hour'+(rounded===1?'':'s')+' old';
}
function depthLabel(meters){
 if(!Number.isFinite(meters))return 'not available';
 const inches=meters*39.37007874,rounded=Math.round(inches);
 return rounded===0&&inches>0?'0 in (positive trace)':rounded+' in';
}
function depthState(item){
 const n=item.nohrsc||{},f=item.freshness||{};
 if(n.available!==true||!n.validTime||!Number.isFinite(n.depthMeters)||n.depthMeters<0||f.nohrscFuture)return 'unknown';
 return f.nohrscStale?(n.depthMeters===0?'stale-zero':'stale-positive'):(n.depthMeters===0?'zero':'positive');
}
function forecastAvailable(forecast){
 return forecast?.available===true&&Number.isFinite(forecast.snowHours)&&Number.isFinite(forecast.rainHours)&&!forecast.reason;
}
function statusLabel(item){
 const state=depthState(item),grade=item.verdict;
 if(grade==='GO')return 'Natural snow present';
 if(grade==='NO-GO'){
  if(state==='zero')return 'No natural base indicated';
  if(state==='positive')return 'Natural snow present · adverse evidence';
  return 'Current natural base unverified';
 }
 return grade==='CAUTION'?'Mixed or uncertain evidence':'Natural base unverified';
}
function statusCopy(item){
 const state=depthState(item),grade=item.verdict;
 const adverse=[];
 if(item.signals?.warmRain)adverse.push('Above-freezing rain is indicated.');
 if(item.freshness?.nwsStale)adverse.push('The nearest station observation is stale.');
 const qualification=adverse.length?' '+adverse.join(' '):'';
 const recentMissing=item.era5?.available!==true&&!forecastAvailable(item.forecast);
 if(state==='stale-zero')return 'The last NOHRSC analysis showed no natural depth but is more than 24 hours old. Current natural snow cover cannot be confirmed from that stale zero.'+qualification;
 if(state==='stale-positive')return 'The last NOHRSC analysis showed natural snow, but it is more than 24 hours old. Current natural depth is uncertain; confirm current conditions with the resort.'+qualification;
 if(state==='positive'){
  if(grade==='GO')return 'Fresh NOHRSC snow-depth analysis shows natural snow at this resort location. This is a snowpack signal, not confirmation of open lifts, groomed terrain or safe travel.';
  return 'Fresh NOHRSC snow-depth analysis shows natural snow at this resort location. The lower verdict reflects adverse or stale supporting evidence, not confirmed absence of snow.'+qualification+(recentMissing?' Recent modelled snowfall and hourly forecast evidence are unavailable.':'');
 }
 if(state==='zero'){
  if(grade==='CAUTION')return 'Fresh NOHRSC analysis shows no natural depth. ERA5 reanalysis or forecast snow is supporting evidence only, not an observation of a current base.'+qualification;
  return 'Fresh NOHRSC analysis shows no natural snow depth at this approximate resort location.'+qualification;
 }
 if(grade==='CAUTION')return 'Some snow evidence exists, but current natural depth is uncertain or supported only by forecast/reanalysis. Forecast snow is not an observation.'+qualification;
 return 'No usable, timestamped NOHRSC depth analysis is available. Missing data is not zero.'+qualification;
}
function staleNote(item){
 const f=item.freshness||{},notes=[];
 if(f.nohrscStale)notes.push('NOHRSC analysis is '+ageLabel(f.nohrscAgeHours)+'; verdict lowered one grade.');
 if(f.nwsStale)notes.push('Nearest NWS observation is '+ageLabel(f.nwsAgeHours)+'; verdict lowered one grade.');
 if(f.nohrscFuture)notes.push('NOHRSC timestamp is future-dated; raster value was not used.');
 if(f.nwsFuture)notes.push('NWS observation timestamp is future-dated; observation was not used.');
 return notes.length?'<p class="ski-snow-stale-note">'+escapeHtml(notes.join(' '))+'</p>':'';
}
function nohrscUnavailableLabel(nohrsc){
  const reason=nohrsc?.reason;
  if(reason==='MISSING_ANALYSIS_TIME')return 'NOHRSC analysis time unavailable';
  if(reason==='NOHRSC_TIMEOUT')return 'NOHRSC source request timed out';
  if(reason==='NOHRSC_HTTP_ERROR')return 'NOHRSC service request failed';
  if(reason==='NOHRSC_REQUEST_FAILED')return 'NOHRSC source request failed';
  if(reason==='NO_RASTER_VALUE'||reason==='EMPTY_RASTER_VALUE')return 'NOHRSC raster value unavailable';
  if(reason==='INVALID_RASTER_VALUE')return 'NOHRSC raster value invalid';
  return 'NOHRSC source unavailable';
}
function sourceAgeLine(item){
 const nohrsc=item.nohrsc||{},obs=item.observation||{};
 const primary=nohrsc.validTime?'NOHRSC analysis · '+ageLabel(item.freshness?.nohrscAgeHours):nohrscUnavailableLabel(nohrsc);
 const station=obs.timestamp?'NWS observation · '+ageLabel(item.freshness?.nwsAgeHours):'NWS station observation unavailable';
 return '<p class="ski-snow-source-age"><span>'+escapeHtml(primary)+'</span><span>'+escapeHtml(station)+'</span></p>';
}
function sourceLine(item,links){
 const nohrsc=item.nohrsc||{},obs=item.observation||{},forecast=item.forecast||{},era5=item.era5||{};
 const nohrscTime=nohrsc.validTime?'NOHRSC analysis valid '+dateTime(nohrsc.validTime)+' · '+ageLabel(item.freshness?.nohrscAgeHours):nohrscUnavailableLabel(nohrsc);
 const obsTime=obs.timestamp?'NWS observation '+dateTime(obs.timestamp)+' · '+ageLabel(item.freshness?.nwsAgeHours):'NWS station observation unavailable';
 const forecastTime=forecastAvailable(forecast)&&forecast.updatedAt?'NWS hourly forecast updated '+dateTime(forecast.updatedAt):'NWS hourly forecast update unavailable';
 const era5Time=era5.lastAvailableDate?'ERA5 through '+escapeHtml(era5.lastAvailableDate):'ERA5 archive unavailable';
 return '<details class="ski-snow-provenance"><summary>Source times &amp; official links</summary><div class="ski-snow-source-times"><span>'+escapeHtml(nohrscTime)+'</span><span>'+escapeHtml(obsTime)+'</span><span>'+escapeHtml(forecastTime)+'</span><span>'+era5Time+'</span></div>'+links+'</details>';
}
function reportDateLabel(value){
 if(!value)return 'date unavailable';
 const raw=String(value);
 return /^\d{4}-\d{2}-\d{2}$/.test(raw)?raw:dateTime(raw);
}
function operatorInfo(item,operator,fixtureMode,hub){
 const nohrsc=item.nohrsc||{},fixtureOperator=fixtureMode?item.fixtureOperator:null;
 const official=operator?.official||{};
 const open=fixtureOperator?.status==='OPEN_PER_OPERATOR'||official.status==='OPEN_PER_OPERATOR';
 const base=fixtureOperator?.baseDepthInches??operator?.weather?.baseDepthInches;
 const baseSource=fixtureOperator?.source||operator?.weather?.baseSource;
 const reportAt=fixtureOperator?.checkedAt||official.reportUpdatedAt||official.checkedAt;
 const reportUrl=official.url;
 const sourceMarkup=reportUrl?'<a href="'+escapeHtml(reportUrl)+'" target="_blank" rel="noopener noreferrer">operator report</a>':escapeHtml(fixtureOperator?.source||'operator-published report');
 const naturalZero=nohrsc.available===true&&!!nohrsc.validTime&&nohrsc.depthMeters===0&&item.freshness?.nohrscStale===false&&item.freshness?.nohrscFuture!==true&&Number.isFinite(item.freshness?.nohrscAgeHours);
 let html='';
 if(base!==null&&base!==undefined&&Number.isFinite(Number(base))&&baseSource&&baseSource!=='Not verified'){
  html+='<p class="ski-snow-operator-claim"><strong>Separate resort-reported base:</strong> '+escapeHtml(Math.round(Number(base)))+' in <span>('+escapeHtml(baseSource)+')</span></p>';
 }
 if(open&&!hub&&!fixtureMode&&item.slug==='nubs-nob'){
  return html+'<p class="ski-snow-operator-claim">The '+sourceMarkup+' listed lifts on '+escapeHtml(reportDateLabel(reportAt))+'. <a href="#lift-window">Check today’s lift hours</a>.</p>';
 }
 if(open){
  html+='<p class="ski-snow-operator-claim">Operator status: open per '+sourceMarkup+' ('+escapeHtml(reportDateLabel(reportAt))+'). Lift status is separate from natural snowpack.</p>';
  if(naturalZero)html+='<p class="ski-snow-manmade">Open on manmade snow — no natural base.</p>';
  else if(!nohrsc.available||!nohrsc.validTime||item.freshness?.nohrscFuture)html+='<p class="ski-snow-operator-claim">The operator reports open; natural base is unverified.</p>';
 }
 return html;
}
function renderCard(item,operator,fixtureMode,hub){
 const grade=item.verdict||'UNVERIFIED',name=escapeHtml(item.name),location=escapeHtml(item.location),slug=escapeHtml(item.slug);
 const nohrsc=item.nohrsc||{},obs=item.observation||{},forecast=item.forecast||{},era5=item.era5||{};
 const natural=nohrsc.available===true&&!!nohrsc.validTime&&Number.isFinite(nohrsc.depthMeters)&&item.freshness?.nohrscFuture!==true;
  const depth=natural?depthLabel(nohrsc.depthMeters):'not available';
  const depthTitle=natural&&item.freshness?.nohrscStale===true?'Last NOHRSC depth (stale)':'Natural snow depth';
 const stationHref=obs.stationId?'https://api.weather.gov/stations/'+encodeURIComponent(obs.stationId)+'/observations/latest':'https://api.weather.gov/';
 const obsText=obs.timestamp
  ?'<a href="'+escapeHtml(stationHref)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(obs.stationName||obs.stationId||'Nearest NWS station')+'</a> · '+(Number.isFinite(obs.temperatureF)?escapeHtml(Math.round(obs.temperatureF)+'°F'):'temperature unavailable')+(obs.description?' · '+escapeHtml(obs.description):'')+' · '+escapeHtml(ageLabel(item.freshness?.nwsAgeHours))
  :'Nearest NWS station observation unavailable';
 const forecastText=forecastAvailable(forecast)
  ?(forecast.snowHours+' snow hours · '+forecast.rainHours+' rain hours · '+(Number.isFinite(forecast.maxTemperatureF)?Math.round(forecast.maxTemperatureF)+'°F high':'temperature unavailable'))
  :'Hourly forecast unavailable';
 const eraText=era5.available
  ?(Number.isFinite(era5.depthMeters)?depthLabel(era5.depthMeters)+' modelled depth':'depth unavailable')+(Number.isFinite(era5.snowfallCmLast3d)?' · '+Math.round(era5.snowfallCmLast3d/2.54)+' in modelled snowfall in recent days':'')
  :'No recent ERA5 archive value';
 const link=hub?'<a class="ski-snow-card-link" href="/michigan-ski-hills/'+slug+'/">Open resort page <span aria-hidden="true">→</span></a>':'';
 const forecastLink=forecastAvailable(forecast)&&forecast.href?'<a href="'+escapeHtml(forecast.href)+'" target="_blank" rel="noopener noreferrer">NWS hourly forecast for travel planning</a>':'<span>NWS hourly forecast unavailable</span>';
 const nohrscLink='<a href="'+NOHRSC_URL+'" target="_blank" rel="noopener noreferrer">NOHRSC Snow Depth Analysis</a>';
 const eraLink='<a href="'+ERA5_URL+'" target="_blank" rel="noopener noreferrer">Open-Meteo / ERA5 reanalysis (modelled)</a>';
 return '<article tabindex="-1" data-snow-slug="'+slug+'" class="ski-snow-card ski-snow-'+grade.toLowerCase().replace(/[^a-z-]/g,'')+'">'+
  '<div class="ski-snow-card-head"><div><p class="ski-snow-location">'+location+'</p><h3>'+name+'</h3></div><span class="ski-snow-grade" data-grade="'+escapeHtml(grade)+'">'+escapeHtml(grade)+'</span></div>'+
  '<p class="ski-snow-status">'+escapeHtml(statusLabel(item))+'</p><p class="ski-snow-explanation">'+escapeHtml(statusCopy(item))+'</p>'+staleNote(item)+
  '<dl class="ski-snow-metrics"><div><dt>'+escapeHtml(depthTitle)+'</dt><dd>'+escapeHtml(depth)+'</dd></div>'+
  '<div><dt>Nearest station</dt><dd>'+obsText+'</dd></div><div><dt>Next 24 hours</dt><dd>'+escapeHtml(forecastText)+'</dd></div>'+
  '<div><dt>ERA5 reanalysis</dt><dd>'+escapeHtml(eraText)+'</dd></div></dl>'+
  operatorInfo(item,operator,fixtureMode,hub)+sourceAgeLine(item)+
  sourceLine(item,'<div class="ski-snow-links">'+nohrscLink+' · '+forecastLink+' · '+eraLink+'</div>')+link+
  '</article>';
}
function renderHubNavigator(root,target,items){
 let nav=$(root,'[data-snow-navigator]');
 if(!nav){nav=document.createElement('div');nav.className='ski-snow-navigator';nav.setAttribute('data-snow-navigator','');target.before(nav);}
 const counts=Object.fromEntries(['GO','CAUTION','NO-GO','UNVERIFIED'].map(g=>[g,items.filter(i=>i.verdict===g).length]));
 nav.innerHTML='<p class="ski-snow-counts" aria-label="Snowpack verdict counts">'+
 Object.entries(counts).map(([grade,count])=>'<span><strong>'+count+'</strong> '+grade+'</span>').join('')+'</p>'+
 '<label class="ski-snow-jump"><span>Find a resort</span><select data-snow-jump><option value="">Select resort</option>'+
 items.map(item=>'<option value="'+escapeHtml(item.slug)+'">'+escapeHtml(item.name)+' · '+escapeHtml(item.verdict)+'</option>').join('')+'</select></label>';
 const select=$(nav,'[data-snow-jump]');
 select.addEventListener('change',()=>{
  const card=[...target.querySelectorAll('[data-snow-slug]')].find(el=>el.dataset.snowSlug===select.value);
  if(card){card.focus({preventScroll:true});card.scrollIntoView({block:'start',behavior:'instant'});}
 });
}
function render(root,payload,operatorPayload){
 const hub=root.hasAttribute('data-ski-snow-hub'),slug=root.getAttribute('data-ski-snow-resort');
 const target=$(root,'[data-ski-snow-results]'),status=$(root,'[data-ski-snow-status]');
 if(!target||!status)return;
 const fixtureMode=payload.mode==='fixture',operatorRows=new Map((operatorPayload?.resorts||[]).map(x=>[x.slug,x]));
 const items=(payload.resorts||[]).filter(x=>!slug||x.slug===slug);
 target.dataset.count=String(items.length);
 if(!items.length){status.textContent='Snowpack evidence is not available for this destination yet. Missing data is not zero.';target.innerHTML='';return;}
 if(fixtureMode){
  const label=payload.fixtureLabel||'Deterministic fixture';
  status.innerHTML='<p class="ski-snow-fixture-banner"><strong>FIXTURE MODE · '+escapeHtml(label)+'</strong> Synthetic test inputs only. These are not live resort conditions or a historical claim.</p><p>Fixed scenario date: '+escapeHtml(dateTime(payload.asOf))+'</p>';
  root.classList.add('is-fixture');
 }else{
  root.classList.remove('is-fixture');
  status.textContent='Live source check · '+dateTime(payload.generatedAt)+'.';
 }
 target.innerHTML=items.map(item=>renderCard(item,operatorRows.get(item.slug),fixtureMode,hub)).join('');
 if(hub)renderHubNavigator(root,target,items);
}
async function load(root){
 const status=$(root,'[data-ski-snow-status]'),target=$(root,'[data-ski-snow-results]');
 if(status)status.textContent='Checking NOAA snow-depth analysis, nearest NWS station and hourly forecast…';
 if(target)target.innerHTML='';
 const endpoint='/api/michigan-ski-snow'+(selectedFixture?'?fixture='+encodeURIComponent(selectedFixture):'');
 try{
  const tasks=[fetch(endpoint,{cache:selectedFixture?'no-store':'default'}).then(r=>{if(!r.ok)throw Error('SNOWPACK_API_'+r.status);return r.json();})];
  if(!selectedFixture)tasks.push(fetch('/api/michigan-ski',{cache:'default'}).then(r=>r.ok?r.json():null).catch(()=>null));
  const results=await Promise.all(tasks);render(root,results[0],selectedFixture?null:results[1]);
 }catch(error){
  if(status)status.textContent='Live snowpack evidence is temporarily unavailable. The page does not substitute a forecast or a zero value.';
  if(target)target.innerHTML='<p class="ski-snow-unavailable">NOHRSC or supporting source request failed. Try again later, and check the official resort report before travelling.</p>';
 }
}
roots.forEach(root=>load(root));
})();
