// Shared primary Beach Day Forecast for Michigan, U.S. and Ontario detail pages,
// plus the selected-place panel in the Shoreline Conditions Atlas.
const HOUR=3600000;
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const directions=/^(N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW)$/;
const normalizeLake=value=>{const s=String(value||'').toLowerCase();if(s.includes('superior'))return 'Lake Superior';if(/michigan|green bay|grand traverse bay|little traverse bay|sturgeon bay/.test(s))return 'Lake Michigan';if(/huron|saginaw bay|georgian bay|thunder bay|north channel/.test(s))return 'Lake Huron';if(/erie|maumee bay|sandusky bay|presque isle bay/.test(s))return 'Lake Erie';if(/ontario|bay of quinte|hamilton harbour|toronto harbour|presqu.?ile bay/.test(s))return 'Lake Ontario';return null;};
let serial=0;
export function legacyRow(region,a){
 if(a?.status!=='forecast-based')return {status:'unavailable',provider:region==='ca'?'ECCC':'NWS',reason:a?.reason||'The source did not return a current forecast.'};
 const ca=region==='ca';
 return {
  status:ca&&a.isUpcoming?'upcoming':'forecast-based',provider:ca?'ECCC':'NWS',
  validAt:ca?a.validAt:a.asOf,issuedAt:ca?a.forecastIssueAt:a.issuedAt,lake:a.lake||null,
  airF:ca&&finite(a.temperatureC,-60,55)?a.temperatureC*9/5+32:a.airF,
  feelsLikeF:ca&&finite(a.apparentC,-70,60)?a.apparentC*9/5+32:a.feelsLikeF,
  windMph:ca&&finite(a.windKmh,0,180)?a.windKmh/1.609344:a.windMph,
  windFrom:ca?a.windDirection:a.windFrom,method:a.method,
  timezone:a.timezone||a.timeZone||a.forecastTimezone||(ca?'America/Toronto':null),
  forecastReference:ca?{kind:'city-area',name:a.forecastPlace,distanceKm:a.forecastDistanceKm}:a.forecastReference||null,
  sourceUrl:a.forecastUrl||a.gridUrl||a.sourceUrl||null,
  water:a.shorelineRealFeel?.water||a.water||null,
  hours:Array.isArray(a.hours)?a.hours:[]
 };
}
export function plannerModel(row,now=Date.now()){
 const issued=Date.parse(row?.issuedAt||''),limit=row?.provider==='ECCC'?24:18;
 const ready=['forecast-based','upcoming'].includes(row?.status)&&['NWS','ECCC'].includes(row?.provider)&&
  Number.isFinite(issued)&&issued<=now+HOUR&&issued>=now-limit*HOUR;
 const water=row?.water,age=(now-Date.parse(water?.analysisAt||''))/HOUR;
 const expectedLake=normalizeLake(row?.lake);
 const qualified=water?.kind==='satellite'&&water.dataset==='GLSEA_ACSPO_GCS'&&water.waterbodyVerified===true&&
  expectedLake&&normalizeLake(water.waterbody)===expectedLake&&finite(water.tempF,28.4,96.8)&&
  finite(water.distanceKm,0,4)&&finite(age,0,36)&&finite(water.sampleLat,40,50)&&finite(water.sampleLon,-93,-75)?water:null;
 const seen=new Set(),hours=[];
 if(ready&&Array.isArray(row.hours))for(const h of [...row.hours].sort((a,b)=>Date.parse(a?.validAt)-Date.parse(b?.validAt))){
  const t=Date.parse(h?.validAt||'');
  if(!Number.isFinite(t)||t+HOUR<=now||t>now+12*HOUR||seen.has(t)||
   !finite(h.airF,-60,131)||!finite(h.feelsLikeF,-103,149)||typeof h.method!=='string'||!h.method)continue;
  seen.add(t);hours.push({validAt:new Date(t).toISOString(),airF:h.airF,feelsLikeF:h.feelsLikeF,
   method:h.method,windMph:finite(h.windMph,0,112)?h.windMph:null,
   windFrom:typeof h.windFrom==='string'&&directions.test(h.windFrom.toUpperCase())?h.windFrom.toUpperCase():null});
  if(hours.length===12)break;
 }
 const warmer=hours.reduce((best,h)=>!best||h.airF>best.airF?h:best,null);
 const lighter=hours.filter(h=>h.windMph!==null).reduce((best,h)=>!best||h.windMph<best.windMph?h:best,null);
 // Rank the available visit window on two observed forecast dimensions, not on either shortcut alone.
 // Use within-window relative standing so units and arbitrary comfort thresholds are not invented.
 const windComplete=hours.length>0&&hours.every(h=>h.windMph!==null);
 const minFeel=hours.length?Math.min(...hours.map(h=>h.feelsLikeF)):0;
 const maxFeel=hours.length?Math.max(...hours.map(h=>h.feelsLikeF)):0;
 const winds=windComplete?hours.map(h=>h.windMph):[];
 const minWind=winds.length?Math.min(...winds):0,maxWind=winds.length?Math.max(...winds):0;
 const ranked=hours.map(h=>{
  const airScore=maxFeel===minFeel ? 0.5 : (h.feelsLikeF-minFeel)/(maxFeel-minFeel);
  const windScore=!windComplete ? 0.5 : (maxWind===minWind ? 0.5 : (maxWind-h.windMph)/(maxWind-minWind));
  return {...h,balanceScore:windComplete?(airScore+windScore)/2:airScore};
 }).sort((a,b)=>b.balanceScore-a.balanceScore||b.feelsLikeF-a.feelsLikeF||
  (a.windMph??Infinity)-(b.windMph??Infinity)||Date.parse(a.validAt)-Date.parse(b.validAt));
 const bestBalance=ranked[0]||null;
 return {ready,hours,warmer,lighter,bestBalance,windComplete,water:qualified,provider:row?.provider,issuedAt:ready?row.issuedAt:null,
  reference:row?.forecastReference,timezone:row?.timezone,sourceUrl:row?.sourceUrl||null,
  reason:row?.reason||'No source-qualified hourly forecast is available.'};
}
const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n;};
const temp=(f,unit)=>Math.round(unit==='C'?(f-32)*5/9:f)+'°'+unit;
const speed=(mph,unit)=>mph===0?'Calm':Math.round(unit==='C'?mph*1.609344:mph)+(unit==='C'?' km/h':' mph');
function localTime(iso,timezone){
 const opts={month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'};
 try{return new Intl.DateTimeFormat(undefined,{...opts,...(timezone?{timeZone:timezone}:{})}).format(new Date(iso));}
 catch{return new Intl.DateTimeFormat(undefined,opts).format(new Date(iso));}
}
const utc=iso=>Number.isFinite(Date.parse(iso))?new Date(iso).toISOString().replace('T',' ').slice(0,16)+' UTC':'Unavailable';
function style(){
 if(document.getElementById('sf-day-style'))return;
 const n=document.createElement('link');n.id='sf-day-style';n.rel='stylesheet';n.href='/assets/shorefeel-day-planner.css?v=20261210-evs16';document.head.append(n);
}
function officialUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}}
export function mountInto(container,row,{unit='F',title='Beach Day Forecast',selectedAt=null,compact=false,now=Date.now(),consolidatedQualifications=false}={}){
 if(!container||!container.isConnected)return null;
 style();container.classList.add('sf-day-host');container.setAttribute('data-shorefeel-mount','');container.replaceChildren();
 const panel=el('section',undefined,'sf-day');panel.setAttribute('data-sf-day-planner','');panel.dataset.compact=String(!!compact);
 const heading=el('h3',title);heading.id='sf-day-heading-'+(++serial);panel.setAttribute('aria-labelledby',heading.id);
 const model=plannerModel(row,now);
 const status=row?.status==='loading'?'loading':model.ready&&model.hours.length?'forecast':'unavailable';
 container.dataset.status=status;
 const primary=container.closest('.shorefeel-primary');if(primary)primary.dataset.status=status;
 const top=el('div',undefined,'sf-day-head');
 const left=el('div');left.append(heading);
 const intro=el('p','Choose a visit hour to compare air comfort and wind.','sf-day-intro');
 const providerLabel=row?.status==='loading'?'Checking source':(!model.ready||!model.hours.length)?'Forecast unavailable':row.provider==='ECCC'?'Environment and Climate Change Canada · '+(row.status==='upcoming'?'Upcoming forecast':'Hourly forecast'):'National Weather Service · Hourly forecast';
 const provider=el('span',providerLabel,'sf-day-provider');
 top.append(left,provider);panel.append(top);
 if(row?.fixture&&!consolidatedQualifications)panel.append(el('p','Deterministic July 15, 2026 fixture. Synthetic source values, not live weather or observed beach conditions. The July NWS hindcast research file is not intended for publication as a beach forecast and is not corrected for beach conditions.','sf-day-fixture'));
 if(!model.ready||!model.hours.length){
  const empty=el('div',undefined,'sf-day-empty');
  empty.append(el('strong',row?.status==='loading'?'Checking the hourly forecast': 'No current hourly forecast'),
   el('p',model.reason||'The source did not provide a recent, usable hourly forecast. Check the official weather and beach links below.'));
  const source=officialUrl(model.sourceUrl);
  if(source){const a=el('a','Open official forecast');a.href=source;a.target='_blank';a.rel='noopener';empty.append(a);}
  panel.append(empty,intro);
  const unavailableVerdict=el('section',undefined,'sf-day-verdict');unavailableVerdict.setAttribute('aria-label','ShoreFeel visit verdict');
  const unavailableBrand=el('div',undefined,'sf-day-brand');unavailableBrand.append(el('span','≈','sf-day-brand-mark'),el('span','SHOREFEEL','sf-day-brand-name'),el('span','AIR / WIND / WATER','sf-day-brand-signals'));
  unavailableVerdict.append(unavailableBrand,el('h4','No visit-hour verdict yet','sf-day-verdict-heading'),
   el('p','A current, source-qualified hourly forecast is not available.','sf-day-verdict-reason'));
  if(row?.fixture)unavailableVerdict.append(el('p','July example · synthetic values, not live weather or observations at this beach.','sf-day-fixture-warning'));
  panel.append(unavailableVerdict);
  panel.append(el('p','Forecasts describe a nearby area, not conditions measured on the beach.','sf-day-context'));
  panel.append(waterNote(model.water,unit,row?.lake,now,consolidatedQualifications&&row?.fixture,row?.status));
  if(!(consolidatedQualifications&&row?.fixture)){
   const method=el('details',undefined,'sf-day-method');method.append(el('summary','How the forecast is measured'));
   method.append(el('p','The National Weather Service or Environment and Climate Change Canada supplies the nearby-area forecast. It is not adjusted for sand, shade, shelter, beach direction or lake-breeze effects. Swimming safety is not assessed.'));
   panel.append(method);
  }
  container.append(panel);return panel;
 }
 const verdict=el('section',undefined,'sf-day-verdict');verdict.setAttribute('aria-label','ShoreFeel visit verdict');
 const brand=el('div',undefined,'sf-day-brand');
 brand.append(el('span','≈','sf-day-brand-mark'),el('span','SHOREFEEL','sf-day-brand-name'),el('span','AIR / WIND / WATER','sf-day-brand-signals'));
 verdict.append(brand);
 if(model.bestBalance){
  const recommended=model.bestBalance;
  const time=localTime(recommended.validAt,model.timezone);
  const heading=el('h4','Best overall visit hour','sf-day-verdict-heading');
  const timeLabel=el('strong',time,'sf-day-verdict-time');
  const airWindReason=model.windComplete?
   'Best balance across the available hours: '+temp(recommended.feelsLikeF,unit)+' apparent air + '+speed(recommended.windMph,unit)+(recommended.windFrom?' '+recommended.windFrom:'')+'.':
   'Best available air-comfort hour. Wind coverage is incomplete, so it is not included in the comparison.';
  const waterReason=model.water?' Nearby lake estimate '+temp(model.water.tempF,unit)+'.':' Nearby water estimate unavailable.';
  const explanation=el('p',airWindReason+waterReason,'sf-day-verdict-reason');
  const signals=el('div',undefined,'sf-day-verdict-signals');
  signals.append(metric('AIR',temp(recommended.feelsLikeF,unit)+' feels-like','At the recommended hour'),
   metric('WIND',recommended.windMph===null?'Unavailable':speed(recommended.windMph,unit)+(recommended.windFrom?' '+recommended.windFrom:''),'At the recommended hour'),
   metric('WATER',model.water?temp(model.water.tempF,unit):'Unavailable',model.water?'Daily lake estimate · '+Number(model.water.distanceKm).toFixed(1)+' km from shoreline reference':'No qualified nearby estimate'));
  verdict.append(heading,timeLabel,explanation,signals);
  verdict.append(el('p',model.water?'Water is lake context, not a measurement at the beach.':'No qualified water estimate is available; this recommendation uses forecast air and wind only.','sf-day-verdict-water-note'));
  verdict.append(el('p','Nearby-area forecast, not a measurement at the beach.','sf-day-context'));
 }else{
  verdict.append(el('h4','No visit-hour verdict yet','sf-day-verdict-heading'),
   el('p','A current, source-qualified hourly forecast is not available.','sf-day-verdict-reason'));
 }
 if(row?.fixture)verdict.append(el('p','July example · synthetic values, not live weather or observations at this beach.','sf-day-fixture-warning'));
 const controls=el('div',undefined,'sf-day-controls');
 const label=el('label','Visit time','sf-day-label'),select=el('select');select.id=heading.id+'-hour';label.htmlFor=select.id;
 for(const h of model.hours){const o=el('option',localTime(h.validAt,model.timezone)+' · '+temp(h.feelsLikeF,unit)+' apparent');o.value=h.validAt;select.append(o);}
 if(selectedAt&&model.hours.some(h=>h.validAt===selectedAt))select.value=selectedAt;
 else if(model.bestBalance)select.value=model.bestBalance.validAt;
 const actions=el('div',undefined,'sf-day-actions');
 function choice(caption,h){if(!h)return;const b=el('button',caption);b.type='button';b.addEventListener('click',()=>{select.value=h.validAt;render();});actions.append(b);}
 choice('Warmest forecast air',model.warmer);choice('Lightest forecast wind',model.lighter);
 const field=el('div');field.append(label,select);controls.append(field,actions);
 const reading=el('div',undefined,'sf-day-reading');reading.setAttribute('aria-live','polite');
 function metric(labelText,value,detail,cls){const n=el('div',undefined,'sf-day-metric'+(cls?' '+cls:''));n.append(el('span',labelText),el('strong',value),el('small',detail||''));return n;}
 function render(){
  const fresh=plannerModel(row,now),h=fresh.hours.find(x=>x.validAt===select.value);reading.replaceChildren();
  if(!h){reading.append(el('p','This forecast hour has expired. Reload this page for a fresh outlook.','sf-day-empty'));return;}
  reading.append(metric('Forecast air comfort',temp(h.feelsLikeF,unit),h.method,'sf-day-primary-metric'));
  reading.append(el('p','Forecast air '+temp(h.airF,unit)+' · Forecast wind '+
   (h.windMph===null?'Unavailable':speed(h.windMph,unit)+(h.windFrom?' from '+h.windFrom:''))+
   ' · valid '+localTime(h.validAt,fresh.timezone),'sf-day-secondary'));
 }
 select.addEventListener('change',render);
 const source=el('p','');source.className='sf-day-source';
 source.append(document.createTextNode((model.provider==='ECCC'?'ECCC city-area forecast':'NWS land-area forecast')+
  ' · issued '+utc(model.issuedAt)+' · times shown in '+(model.timezone?'the beach area time zone':'your device time zone')+'. '));
 if(model.reference?.kind==='city-area'&&typeof model.reference.name==='string'){
  source.append(document.createTextNode(model.reference.name+(finite(model.reference.distanceKm,0,500)?' · '+Math.round(model.reference.distanceKm)+' km from the shoreline reference.':'.')+' '));
 }
 const url=officialUrl(model.sourceUrl);if(url){const a=el('a','Official forecast');a.href=url;a.target='_blank';a.rel='noopener';source.append(a);}
 const provenance=el('details',undefined,'sf-day-method');provenance.append(el('summary','Forecast source and limits'),source);
 if(!(consolidatedQualifications&&row?.fixture))provenance.append(el('p','This is a nearby-area forecast, not a beach measurement. It is not adjusted for sand, shade, shelter, beach direction or lake-breeze effects. Swimming safety is not assessed.'));
 const water=waterNote(model.water,unit,row?.lake,now,consolidatedQualifications&&row?.fixture,row?.status);
 panel.append(intro,verdict,controls,reading,water,provenance);container.append(panel);render();return panel;
}
function waterNote(w,unit,lake,now=Date.now(),compactFixture=false,rowStatus=''){
 const wrap=el('div',undefined,'sf-day-water');
 const analysis=Date.parse(w?.analysisAt||''),age=(now-analysis)/HOUR;
 const expectedLake=normalizeLake(lake);
 const qualified=w?.kind==='satellite'&&w.dataset==='GLSEA_ACSPO_GCS'&&w.waterbodyVerified===true&&
  normalizeLake(w.waterbody)===expectedLake&&expectedLake&&finite(w.tempF,28.4,96.8)&&
  finite(w.distanceKm,0,4)&&finite(age,0,36)&&finite(w.sampleLat,40,50)&&finite(w.sampleLon,-93,-75);
 if(rowStatus==='loading'){
  wrap.append(el('p','Checking nearby lake-water context.','sf-day-water-answer'));
  return wrap;
 }
 if(!qualified){
  wrap.append(el('p',compactFixture?'No qualified water context is available.':'No nearby lake-water estimate passed the checks. Water temperature unavailable.','sf-day-water-answer'));
 }else if(compactFixture&&w.fixture){
  wrap.append(el('p','Water context (fixture): '+temp(w.tempF,unit)+' · '+Number(w.distanceKm).toFixed(1)+' km from shoreline reference · analysis date '+utc(w.analysisAt)+'.','sf-day-water-answer'));
 }else{
  wrap.append(el('p',(w.fixture?'Fixture lake-water context: ':'Nearby lake-water context: ')+temp(w.tempF,unit)+' · '+Number(w.distanceKm).toFixed(1)+' km from shoreline reference.','sf-day-water-answer'));
 }
 if(!compactFixture){
  const method=el('details',undefined,'sf-day-method');method.append(el('summary','How this is measured'));
  const explanation=qualified?
   'A daily NOAA GLSEA satellite analysis is shown only when the lake identity matches, the sample is within 4 km of the shoreline reference and the analysis is no more than 36 hours old. The report date is not the exact satellite observation time; imagery may be composited or gap-filled from nearby places or dates. This is lake context away from shore, not shallow beach water or a swimming-safety reading.':
   'A daily NOAA GLSEA satellite analysis must match the lake, fall within 4 km of the shoreline reference and be no more than 36 hours old. If it fails those checks, no water value is shown. A whole-lake average is never substituted. This does not assess swimming safety.';
  method.append(el('p',explanation));wrap.append(method);
 }
 return wrap;
}
export function clear(container){if(container?.isConnected)container.replaceChildren();}
export async function mountRegistered(container,id,options={}){
 if(!container||!container.isConnected)return null;
 const finish=panel=>{
  const section=container.closest('.shorefeel-primary');
  if(section&&panel){section.classList.add('shorefeel-unified-active');document.body.classList.add('shorefeel-unified-detail');const label=panel.getAttribute('aria-labelledby');if(label)section.setAttribute('aria-labelledby',label);}
  return panel;
 };
 if(id==='mi:wenonah-park')return finish(mountInto(container,{status:'unavailable',provider:'NWS',reason:'Wenonah Park is a riverfront park, not a Great Lakes swimming beach. The beach-day forecast is not applicable here.'},{...options,title:'Waterfront weather'}));
 try{
  const response=await fetch('/api/shorefeel-us?id='+encodeURIComponent(id),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(11000)});
  if(!response.ok)throw Error('Forecast unavailable');
  const packet=await response.json(),guide=id.startsWith('mi:')?'/great-lakes-beaches/'+id.slice(3)+'/':null;
  const row=Array.isArray(packet.results)?packet.results.find(x=>x.id===id||(guide&&x.guide===guide)):null;
  if(packet.version!=='shorefeel-2.0'||packet.mode!=='detail'||packet.results?.length!==1||!row)throw Error('Unexpected forecast contract');
  return finish(mountInto(container,row,options));
 }catch{return finish(mountInto(container,{status:'unavailable',provider:'NWS',reason:'The shared NWS hourly forecast could not be retrieved. Use the official weather and beach-advisory links below.'},options));}
}
