// Shared, additive Beach Day Forecast presentation. No new source or prediction.
const HOUR=3600000;
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const directions=/^(N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW)$/;
const knownExposure=new Set(['onshore','offshore','alongshore']);
export function legacyRow(region,a){
 if(a?.status!=='forecast-based')return {status:'unavailable',reason:a?.reason};
 const ca=region==='ca',validAt=ca?a.validAt:a.asOf;
 return {status:ca&&a.isUpcoming?'upcoming':'forecast-based',provider:ca?'ECCC':'NWS',
  validAt,issuedAt:ca?a.forecastIssueAt:a.issuedAt,method:a.method,
  forecastReference:ca?{kind:'city-area',name:a.forecastPlace,distanceKm:a.forecastDistanceKm}:null,
  water:a.shorelineRealFeel?.water||null,hours:Array.isArray(a.hours)?a.hours:[]};
}
export function plannerModel(row,now=Date.now()){
 const issued=Date.parse(row?.issuedAt||''),limit=row?.provider==='ECCC'?24:18;
 const ready=['forecast-based','upcoming'].includes(row?.status)&&['NWS','ECCC'].includes(row?.provider)&&
  Number.isFinite(issued)&&issued<=now+HOUR&&issued>=now-limit*HOUR;
 const water=row?.water,age=(now-Date.parse(water?.observedAt||''))/HOUR;
 const qualified=water?.kind==='satellite'&&water.dataset==='GLSEA_ACSPO_GCS'&&finite(water.tempF,28.4,96.8)&&
  finite(water.distanceKm,0,4)&&finite(age,0,36)?water:null;
 const seen=new Set(),hours=[];
 if(ready&&Array.isArray(row.hours))for(const h of [...row.hours].sort((a,b)=>Date.parse(a?.validAt)-Date.parse(b?.validAt))){
  const t=Date.parse(h?.validAt||'');
  if(!Number.isFinite(t)||t+HOUR<=now||t>now+12*HOUR||seen.has(t)||
   !finite(h.airF,-60,131)||!finite(h.feelsLikeF,-103,149)||typeof h.method!=='string'||!h.method)continue;
  seen.add(t);hours.push({validAt:new Date(t).toISOString(),airF:h.airF,feelsLikeF:h.feelsLikeF,
   method:h.method,windMph:finite(h.windMph,0,112)?h.windMph:null,
   windFrom:directions.test(h.windFrom||'')?h.windFrom:null,
   windExposure:qualified&&knownExposure.has(h.windExposure)?h.windExposure:'unknown'});
  if(hours.length===12)break;
 }
 // Compare only the values actually present. No interpolation or comfort/safety score.
 const warmer=hours.reduce((best,h)=>!best||h.airF>best.airF?h:best,null);
 const lighter=hours.filter(h=>h.windMph!==null).reduce((best,h)=>!best||h.windMph<best.windMph?h:best,null);
 return {hours,warmer,lighter,water:qualified,provider:row?.provider,issuedAt:ready?row.issuedAt:null,
  reference:row?.forecastReference,reason:row?.reason||'No source-qualified hourly forecast is available.'};
}
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const temp=(f,unit)=>Math.round(unit==='C'?(f-32)*5/9:f)+'°'+unit;
const speed=(mph,unit)=>Math.round(unit==='C'?mph*1.609344:mph)+(unit==='C'?' km/h':' mph');
const time=iso=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(iso));
const utc=iso=>new Date(iso).toISOString().replace('T',' ').slice(0,16)+' UTC';
const exposure={onshore:'From the direction of nearby water',offshore:'Toward nearby water',alongshore:'Approximately across the water-pixel bearing',unknown:'Local wind exposure not verified'};
let serial=0;
function style(){
 if(document.getElementById('sf-day-style'))return;
 const n=document.createElement('link');n.id='sf-day-style';n.rel='stylesheet';n.href='/assets/shorefeel-day-planner.css';document.head.append(n);
}
export function clearAfter(anchor){
 const next=anchor?.nextElementSibling;if(next?.hasAttribute('data-sf-day-planner'))next.remove();
}
export function mountAfter(anchor,row,{unit='F',title='Beach Day Forecast'}={}){
 if(!anchor||!anchor.isConnected)return null;
 clearAfter(anchor);style();
 const panel=el('section',undefined,'sf-day');panel.setAttribute('data-sf-day-planner','');
 const heading=el('h3',title);heading.id='sf-day-heading-'+(++serial);panel.setAttribute('aria-labelledby',heading.id);
 panel.append(heading,el('p','Choose an hour to compare forecast air comfort and wind. Times below are in your device’s local time.','sf-day-intro'));
 anchor.after(panel);
 const model=plannerModel(row);
 if(!model.hours.length){panel.append(el('p',model.reason,'sf-day-empty'));return panel;}
 const label=el('label','Visit time','sf-day-label'),select=el('select');select.id=heading.id+'-hour';label.htmlFor=select.id;
 for(const h of model.hours){const option=el('option',time(h.validAt)+' · '+temp(h.feelsLikeF,unit));option.value=h.validAt;select.append(option);}
 const readout=el('div',undefined,'sf-day-reading');readout.setAttribute('aria-live','polite');
 const actions=el('div',undefined,'sf-day-actions');
 function choice(caption,h){if(!h)return;const button=el('button',caption+' · '+time(h.validAt));button.type='button';button.addEventListener('click',()=>{select.value=h.validAt;render();});actions.append(button);}
 choice('Warmest forecast air',model.warmer);choice('Lightest forecast wind',model.lighter);
 function render(){
  // Recheck validity when a visitor changes the hour after leaving a page open.
  const fresh=plannerModel(row);const h=fresh.hours.find(x=>x.validAt===select.value);
  readout.replaceChildren();
  if(!h){readout.append(el('p','This forecast hour is no longer current. Reload the page for a fresh outlook.'));return;}
  const a=el('div',undefined,'sf-day-metric');a.append(el('span','Forecast air comfort'),el('strong',temp(h.feelsLikeF,unit)),el('span',h.method));
  const b=el('div',undefined,'sf-day-metric');b.append(el('span','Forecast air'),el('strong',temp(h.airF,unit)),el('span',utc(h.validAt)));
  const c=el('div',undefined,'sf-day-metric');c.append(el('span','Forecast wind'),el('strong',h.windMph===null?'Unavailable':speed(h.windMph,unit)+(h.windFrom?' '+h.windFrom:'')),el('span',exposure[h.windExposure]));
  readout.append(a,b,c);
  if(fresh.water){
   const w=fresh.water;
   const note=el('p','NOAA GLSEA offshore analysis: '+temp(w.tempF,unit)+' · '+w.distanceKm+' km away · '+utc(w.observedAt)+'. This is a dated water reference, not a future water forecast or a swimming-area reading.','sf-day-water');
   readout.append(note);
  }else readout.append(el('p','No recent nearby NOAA water analysis verified. The effect of lake water on the air at the sand is unknown.','sf-day-water'));
 }
 select.addEventListener('change',render);panel.append(label,select,actions,readout);
 const provenance=el('p',(model.provider==='NWS'?'NWS land-area forecast':'ECCC city-area forecast')+' · issued '+utc(model.issuedAt)+
  (model.reference?.kind==='city-area'&&typeof model.reference.name==='string'?' · '+model.reference.name+' ('+model.reference.distanceKm+' km away)':'')+
  '. Wind exposure is only an approximation relative to a nearby offshore water pixel. No calibrated on-sand temperature or swimming-safety verdict. Check official beach advisories.','sf-day-source');
 panel.append(provenance);render();return panel;
}
export async function mountRegistered(anchor,id,options={}){
 if(!anchor||!anchor.isConnected)return;
 if(id==='mi:wenonah-park'){mountAfter(anchor,{reason:'This riverfront viewpoint is not a Great Lakes swimming beach. Use the existing waterfront forecast and official local guidance.'},options);return;}
 try{
  const response=await fetch('/api/shorefeel-us?id='+encodeURIComponent(id),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(11000)});
  if(!response.ok)throw Error('Forecast unavailable');
  const packet=await response.json();
  if(packet.version!=='shorefeel-2.0'||packet.mode!=='detail'||packet.results?.length!==1)throw Error('Unexpected forecast contract');
  mountAfter(anchor,packet.results[0],options);
 }catch{mountAfter(anchor,{reason:'The shared hourly forecast could not be retrieved. Existing beach report and official source links remain available.'},options);}
}
