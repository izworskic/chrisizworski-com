/* ShoreFeel UI: data provenance first, no numeric "feels-like" invention. */
(()=>{'use strict';
const body=document.body,place=body.dataset.place||'',lake=body.dataset.lake||'michigan';
const root='/lake-michigan-water-temperature/';
const positions=[{label:'Grand Haven',lat:43.0631,lon:-86.2284,url:root+'grand-haven/'},{label:'Traverse City',lat:44.7631,lon:-85.6206,url:root+'traverse-city/'}];
const get=id=>document.getElementById(id);
const write=(id,value)=>{const n=get(id);if(n)n.textContent=value;};
const format=n=>Number.isFinite(n)?n.toFixed(1)+'°F':'Unavailable';
const day=s=>{const d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())?d.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):s;};
const time=s=>{if(!s)return 'time unavailable';const d=new Date(s);return Number.isFinite(d.getTime())?d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'}):'time unavailable';};
let payload=null,activity='swim';
// Source-specific dependencies, not a universal freshness threshold.
// The four legacy ShoreFeel pages consume the same existing API response.
const HOUR=3600000;
function projectEvidence(data,now=Date.now()){
 if(!data||typeof data!=='object')return null;
 const age=now-Date.parse(data.generatedAt||'');
 const packet=Number.isFinite(age)&&age>=-5*60000&&age<=30*60000;
 const recent=(m,kind)=>{
  if(!Number.isFinite(m?.tempF))return false;
  const stamp=kind==='satellite'?(m.analysisAt||m.observedAt):m.observedAt;
  const elapsed=now-Date.parse(stamp||'');
  return Number.isFinite(elapsed)&&elapsed>=(kind==='satellite'?-HOUR:0)&&elapsed<=(kind==='satellite'?72:6)*HOUR;
 };
 const hour=p=>{const t=Date.parse(p?.startsAt||'');return Number.isFinite(t)&&t<=now&&now<t+HOUR;};
 const validWater=['satellite','buoy'].includes(data.water?.kind)&&recent(data.water,data.water.kind)?data.water:null;
 const local=data.local?{...data.local,measurement:recent(data.local.measurement,'buoy')?data.local.measurement:null}:null;
 const cells=(Array.isArray(data.regionalSatellite?.cells)?data.regionalSatellite.cells:[]).map(c=>({...c,measurement:recent(c.measurement,'satellite')?c.measurement:null}));
 const satellite=data.regionalSatellite?{...data.regionalSatellite,cells}:null;
 const weather=packet&&hour(data.weatherNow)?data.weatherNow:null;
 const lakeDate=Date.parse(new Date(now).toISOString().slice(0,10)+'T00:00:00Z');
 const lakes=Object.fromEntries(Object.entries(data.lakes||{}).map(([key,v])=>{
  const elapsed=(lakeDate-Date.parse((v?.latest?.date||'')+'T00:00:00Z'))/86400000;
  return [key,{...v,status:v?.status==='recent'&&Number.isFinite(v?.latest?.tempF)&&elapsed>=0&&elapsed<=3?'recent':v?.latest?'stale':'unavailable'}];
 }));
 const windowValid=w=>{const t=Date.parse(w?.startsAt||'');return packet&&Number.isFinite(t)&&t+HOUR>now&&Number.isFinite(w.tempF)&&Number.isFinite(w.windMph);};
 const windows=Object.fromEntries(Object.entries(data.weatherWindows||{}).map(([key,w])=>[key,windowValid(w)?w:null]));
 const bf=data.beachForecast;
 const cycleAge=now-Date.parse(bf?.cycle||'');
 // Existing model tries three 6-hour cycles after a 5-hour publication lag.
 const modelCurrent=packet&&Number.isFinite(cycleAge)&&cycleAge>=0&&cycleAge<=23*HOUR;
 const keys={'clinch-park':'west-bay','tc-state-park':'east-bay','grand-haven-state-park':'open-shore'};
 const beaches=modelCurrent&&bf?.status==='available'&&Array.isArray(bf.beaches)?bf.beaches.filter(b=>{
  const level=cells.find(c=>c.key===keys[b.key])?.measurement;
  return b.levelKind==='satellite'&&level&&b.levelObservedAt===level.observedAt&&Number.isFinite(b.levelTempF)&&Math.abs(b.levelTempF-level.tempF)<=0.1&&
   Array.isArray(b.points)&&b.points.some(p=>p.leadH===0)&&b.points.every(p=>Number.isFinite(p.tempF)&&Number.isFinite(p.low)&&Number.isFinite(p.high)&&p.low<=p.tempF&&p.tempF<=p.high);
 }):[];
 // Assessments contain distinct air, water and combined text. Preserve only
 // fields that still have their original evidence; never substitute a lake mean.
 const assessments=Object.fromEntries(Object.entries(data.assessments||{}).filter(([,v])=>v&&typeof v==='object').map(([key,v])=>[key,{
  ...v,beach:weather?v.beach:'Current shoreline weather is unavailable. Check the official forecast.',
  water:validWater?v.water:'No current location-specific water reading is verified.',
  after:weather?v.after:'Wind and wet skin can increase cooling.',
  decision:packet&&weather&&validWater?v.decision:'Check official beach hazards and prepare for the conditions independently.',
  band:validWater?v.band:null
 }]));
 return {...data,water:validWater,local,regionalSatellite:satellite,weatherNow:weather,lakes,assessments,
  weatherWindow:windowValid(data.weatherWindow)?data.weatherWindow:null,weatherWindows:windows,
  beachForecast:bf?{...bf,status:beaches.length?'available':'unavailable',beaches}:null};
}

/* Water temperature is the product. The lead shows the destination's own water
   (buoy, else nearest valid satellite pixel in that water). The whole-lake daily
   average is context on the page, never promoted to a beach or bay reading. */
function setLead(value,label,when,caveat){
 write('lead-temp',value);write('lead-temp-label',label);
 write('lead-temp-when',when);write('lead-temp-caveat',caveat);
}
const SCALE_MIN=45,SCALE_MAX=80;
const pct=t=>Math.max(0,Math.min(100,(t-SCALE_MIN)/(SCALE_MAX-SCALE_MIN)*100));
/* Cold-water safety bands: under 60, 60-70, 70-77, 77 and up. */
const BANDS=[
 {max:60,key:'shock',name:'Cold-shock water',note:'Most people gasp on entry. Wade in slowly and stay close to shore.'},
 {max:70,key:'cold',name:'Cold',note:'Brisk for the acclimated. Most people are out within minutes.'},
 {max:77,key:'cool',name:'Cool',note:'Comfortable for an active swim.'},
 {max:Infinity,key:'warm',name:'Warm for the Great Lakes',note:'Comfortable for most people.'}];
const bandOf=t=>BANDS.find(b=>t<b.max);
function setMarker(t){
 const box=get('lead-answer'),hero=document.querySelector('.hero'),num=get('lead-temp');if(!box)return;
 if(Number.isFinite(t)){
  const b=bandOf(t);
  box.dataset.band=b.key;if(hero)hero.dataset.band=b.key;
  write('lead-band',b.name);write('lead-band-note',b.note);
  const m=get('lead-marker'),fl=get('lead-fill');
  if(m)m.style.left=pct(t)+'%';if(fl)fl.style.width=pct(t)+'%';
  if(num)num.classList.remove('is-empty');
 }else{
  box.dataset.band='none';if(hero)hero.dataset.band='none';
  write('lead-band','');write('lead-band-note','');
  if(num)num.classList.add('is-empty');
 }
}
function renderLead(){
 if(!place||!payload||!get('lead-temp'))return;
 const water=payload.water,buoy=payload.local,sat=payload.regionalSatellite,whole=payload.lakes?.[lake];
 const upper=s=>String(s||'');
 if(water&&Number.isFinite(water.tempF)){
  if(water.kind==='buoy'){
   setLead(format(water.tempF),upper(water.where),
    'Buoy '+buoy.stationId+' · '+time(water.observedAt),
    buoy.stationName+'. '+water.caveat);
  }else{
   setLead(format(water.tempF),upper(water.where),
    'NOAA GLSEA daily analysis · '+time(water.analysisAt||water.observedAt),
    water.label+'. '+water.caveat);
  }
 }else{
  setLead('No current reading',upper(buoy?.waterBody||'Water temperature')+' · not verified',
   'No buoy report in 6 hours, no valid satellite pixel in 3 days',
   'The lake average below is NOT the measured temperature at this beach.');
 }
 setMarker(water&&Number.isFinite(water.tempF)?water.tempF:NaN);
 const bm=buoy?.measurement;
 write('lead-bay-status',bm?format(bm.tempF)+' · '+time(bm.observedAt)
  :buoy?.measurementStatus==='offline'?'Not deployed · seasonal buoy recovered for winter'
  :'Not reporting · station '+(buoy?.stationId||''));
 const cells=(sat?.cells||[]).filter(c=>Number.isFinite(c.measurement?.tempF));
 write('lead-grid-status',cells.length
  ?cells.map(c=>(cells.length>1?(c.short||c.key)+' ':'')+format(c.measurement.tempF)).join(' · ')+' · '+time(cells[0].measurement.analysisAt||cells[0].measurement.observedAt)
  :'No valid pixel in the past 3 days');
 if(whole?.latest){
  const fallback=payload.source?.mode==='dated-official-fallback';
  const normal=payload.normal;
  write('lead-lake-context','Lake Michigan daily average '+format(whole.latest.tempF)+' on '+day(whole.latest.date)
   +(normal&&Number.isFinite(normal.deltaF)?' · '+(normal.deltaF>=0?'+':'')+normal.deltaF.toFixed(1)+'°F vs the long-term normal for this date':'')
   +(fallback?' · last independently verified NOAA report':''));
 }
}
/* Kept name for older integrations/tests. */
function renderTraverseLead(){renderLead();}

function drawChart(points){
 const container=get('history');if(!container)return;
 if(!Array.isArray(points)||points.length<2){container.textContent='Not enough valid lakewide observations to show a trend.';return;}
 const p=points.filter(x=>Number.isFinite(x.tempF));if(p.length<2){container.textContent='Recent lakewide temperatures unavailable.';return;}
 const lo=Math.floor(Math.min(...p.map(x=>x.tempF))-2),hi=Math.ceil(Math.max(...p.map(x=>x.tempF))+2);
 const x=i=>48+i*(660/Math.max(1,p.length-1)),y=v=>200-((v-lo)/Math.max(1,hi-lo))*165;
 const d=p.map((o,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(o.tempF).toFixed(1)).join(' ');
 const first=p[0],last=p.at(-1);const labels=[lo,Math.round((lo+hi)/2),hi];
 const s='<svg class="chart" viewBox="0 0 735 250" role="img" aria-label="NOAA lakewide surface temperature trend from '+first.date+' through '+last.date+'">'
   +labels.map(t=>'<line x1="48" y1="'+y(t).toFixed(1)+'" x2="710" y2="'+y(t).toFixed(1)+'"/><text x="3" y="'+(y(t)+4).toFixed(1)+'">'+t+'°F</text>').join('')
   +'<path d="'+d+'"/><circle cx="'+x(p.length-1).toFixed(1)+'" cy="'+y(last.tempF).toFixed(1)+'" r="5" fill="#0b7c88"/><text x="47" y="239">'+first.date+'</text><text x="615" y="239">'+last.date+'</text></svg>';
 container.innerHTML=s;
}
function renderLakes(){
 if(!payload)return;
 const selected=payload.lakes[lake]||{},l=selected.latest;
 write('lake-temp',selected.status==='recent'?format(l?.tempF):'Unavailable');
 write('lake-observed',l?(l.date+' · '+(selected.status==='recent'?'recent':'stale; not used as current')):'No current lakewide report');
 const normal=payload.normal&&payload.normal.date===l?.date?payload.normal:null;
 write('lake-trend',(selected.trend7===null||selected.trend7===undefined?'Seven-day comparison unavailable':(selected.trend7>0?'+':'')+selected.trend7.toFixed(1)+'°F over seven days')
  +(normal?' · '+(normal.deltaF>=0?'+':'')+normal.deltaF.toFixed(1)+'°F vs the long-term normal for '+day(normal.date):''));
 drawChart(selected.history||[]);
 const status=get('data-status');
 if(status)status.textContent='NOAA GLERL lakewide analysis: '+(l?l.date:'unavailable')+'. '+(selected.status==='recent'?'Recent surface average; not a beach measurement.':'Latest lakewide data is unavailable or stale; no current value shown.');
 for(const [name,v] of Object.entries(payload.lakes||{})){
  const el=get('lake-'+name);if(el)el.textContent=v.status==='recent'?format(v.latest?.tempF):'Unavailable';
  // Great Lakes hub tiles: whole number, band word, tile coloured by band.
  const ok=v.status==='recent'&&Number.isFinite(v.latest?.tempF);
  document.querySelectorAll('[data-lake-temp="'+name+'"]').forEach(n=>{n.textContent=ok?Math.round(v.latest.tempF)+'\u00b0':'\u2013';n.setAttribute('aria-label',ok?Math.round(v.latest.tempF)+' degrees Fahrenheit':'no reading');});
  document.querySelectorAll('[data-lake-band="'+name+'"]').forEach(n=>n.textContent=ok?(bandOf(v.latest.tempF).key==='shock'?'Cold shock':bandOf(v.latest.tempF).name):'No reading');
  document.querySelectorAll('[data-lake-tile="'+name+'"]').forEach(n=>n.dataset.band=ok?bandOf(v.latest.tempF).key:'none');
 }
 const dates=Object.values(payload.lakes||{}).filter(v=>v.status==='recent'&&v.latest).map(v=>v.latest.date).sort();
 write('hub-when',dates.length?'NOAA GLERL satellite analysis · '+day(dates[dates.length-1]):'No current NOAA lakewide report. Nothing has been estimated.');
 // Lake Michigan hub: the lakewide number is the lead, labelled as an average, never a beach reading.
 const box=get('lead-answer');
 if(box&&box.dataset.scope==='lake'){
  const ok=selected.status==='recent'&&Number.isFinite(l?.tempF);
  write('lead-temp',ok?format(l.tempF):'No current reading');
  write('lead-temp-label','Whole-lake average'+(normal?', '+(normal.deltaF>=0?'+':'')+normal.deltaF.toFixed(1)+'\u00b0F vs normal for the date':''));
  write('lead-temp-when',ok?'NOAA GLERL satellite analysis · '+day(l.date):'No current NOAA lakewide report. Nothing has been estimated.');
  setMarker(ok?l.tempF:NaN);
 }
}
function applyActivity(a){
 activity=a;document.querySelectorAll('[data-activity]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.activity===a)));
 if(!payload?.assessments){write('feel-title','Current evidence unavailable');return;}
 const v=payload.assessments[a];if(!v){write('feel-title','Current evidence unavailable');write('feel-beach','Current shoreline weather is unavailable.');write('feel-water','No current location-specific water reading is verified.');write('feel-after','Wind and wet skin can increase cooling.');write('feel-decision','Check official beach hazards before entering the lake.');write('weather-window','No reliable daylight weather window can be selected.');return;}
 write('feel-title',v.heading);
 write('feel-beach',v.beach);
 write('feel-water',v.water);
 write('feel-after',v.after);
 write('feel-decision',v.decision);
 const win=payload.weatherWindows?.[a]||payload.weatherWindow;
 write('weather-window',win?'Best air-and-wind hour for '+({swim:'a swim',family:'the family',paddle:'paddling',relax:'the sand'})[a]+': '+time(win.startsAt)
  +(Number.isFinite(win.tempF)?' · '+Math.round(win.tempF)+'°F':'')+(Number.isFinite(win.windMph)?', '+win.windMph+' mph':'')+(win.summary?', '+win.summary.toLowerCase():'')
  +'. Weather comfort only; not a water or swimming-safety prediction.':'No reliable daylight weather window can be selected.');
}
function renderPlace(){
 const d=payload?.local;if(!d)return;
 const station=d.measurement;
 write('local-temp',station?format(station.tempF):d.measurementStatus==='offline'?'Not deployed':'No recent reading');
 write('local-source',station?'Buoy '+d.stationId+' · '+time(station.observedAt)
  :d.measurementStatus==='offline'?'Station '+d.stationId+' is seasonal and has been recovered for winter'
  :'No buoy observation from the past six hours');
 write('station-note',d.caveat);
 const w=payload.weatherNow||null;
 write('air-temp',Number.isFinite(w?.tempF)?Math.round(w.tempF)+'°F':'Unavailable');
 write('wind-now',Number.isFinite(w?.windMph)?w.windMph+' mph':'Unavailable');
 write('weather-detail',w?'NWS hourly forecast · '+time(w.startsAt)+' · '+w.summary:'NWS forecast currently unavailable');
 applyActivity(activity);
}
/* Beach water forecast: a range with a stated error, never a single number.
   Built with textContent only. Absent or unavailable forecast hides the whole block. */
/* Beach water forecast: a range ribbon over a best-guess line, never a lone number. DOM-built (textContent only). */
const SVGNS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs,text){const n=document.createElementNS(SVGNS,tag);for(const k in attrs)n.setAttribute(k,attrs[k]);if(text!==undefined)n.textContent=text;return n;}
const wk=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleDateString('en-US',{weekday:'short',timeZone:'America/Detroit'}):'';};
const hr=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleTimeString('en-US',{hour:'numeric',timeZone:'America/Detroit'}):'';};
function forecastChart(b){
 const W=640,H=230,L=10,R=10,T=34,B=44,pts=b.points;
 const lo=Math.min(...pts.map(p=>p.low)),hi=Math.max(...pts.map(p=>p.high));
 let y0=Math.floor(lo-1),y1=Math.ceil(hi+1);if(y1-y0<8){const m=(y0+y1)/2;y0=Math.floor(m-4);y1=y0+8;}
 const X=h=>L+h/48*(W-L-R),Y=t=>T+(y1-t)/(y1-y0)*(H-T-B);
 const svg=svgEl('svg',{class:'bf-chart',viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.name+' water temperature, range and best guess, now to 48 hours ahead'});
 [60,70].filter(t=>t>y0&&t<y1).forEach(t=>{
  svg.appendChild(svgEl('line',{class:'ref',x1:L,x2:W-R,y1:Y(t),y2:Y(t)}));
 });
 const up=pts.map(p=>X(p.leadH)+','+Y(p.high)),dn=pts.slice().reverse().map(p=>X(p.leadH)+','+Y(p.low));
 svg.appendChild(svgEl('polygon',{class:'ribbon',points:up.concat(dn).join(' ')}));
 svg.appendChild(svgEl('polyline',{class:'line',points:pts.map(p=>X(p.leadH)+','+Y(p.tempF)).join(' ')}));
 pts.forEach(p=>svg.appendChild(svgEl('circle',{class:'dot',cx:X(p.leadH),cy:Y(p.tempF),r:7})));
 [0,24,48].forEach(h=>{const p=pts.find(q=>q.leadH===h);if(!p)return;
  const anchor=h===0?'start':h===48?'end':'middle';
  svg.appendChild(svgEl('text',{x:X(h)+(h===0?2:h===48?-2:0),y:Y(p.high)-12,'text-anchor':anchor,style:'fill:var(--ink);font-size:24px'},Math.round(p.tempF)+'°'));});
 [0,12,24,36,48].forEach(h=>{const p=pts.find(q=>q.leadH===h);
  const anchor=h===0?'start':h===48?'end':'middle',x=X(h)+(h===0?2:h===48?-2:0);
  svg.appendChild(svgEl('text',{x,y:H-30,'text-anchor':anchor},h===0?'Now':'+'+h+' h'));});
 return svg;
}
function renderBeachForecast(){
 const sec=get('beach-forecast'),host=get('bf-body');if(!sec||!host)return;
 const bf=payload?.beachForecast;
 host.textContent='';
 if(!bf){sec.hidden=true;return;}
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 if(bf.status!=='available'||!bf.beaches?.length){
  write('bf-lede','');write('bf-method','');
  host.appendChild(el('p','bf-down','A current beach-water forecast cannot be verified from the required NOAA water reading and lake model. Any independently verified water reading remains above. Nothing has been estimated in its place.'));
  sec.hidden=false;return;
 }
 const v=bf.validation||{};
 write('bf-lede','');
 bf.beaches.forEach(b=>{
  const card=el('article','bf-card');
  card.appendChild(el('h3','',b.name));
  card.appendChild(el('p','bf-basis','Estimated from the NOAA '+(b.levelKind==='buoy'?'buoy':'satellite')+' reading of '+b.levelTempF.toFixed(1)+'°F.'));
  const heads=el('div','bf-heads');
  [[0,'Now'],[24,'In a day'],[48,'In two days']].forEach(([h,label])=>{
   const p=b.points.find(q=>q.leadH===h);if(!p)return;
   const c=el('div','bf-head');c.appendChild(el('div','bf-when',label));
   c.appendChild(el('div','bf-temp',Math.round(p.tempF)+'°'));
   c.appendChild(el('div','bf-range',p.low+'–'+p.high+'°F'));
   heads.appendChild(c);
  });
  card.appendChild(heads);
  card.appendChild(forecastChart(b));
  card.appendChild(el('p','bf-key','Shaded band is the range. Dashed lines mark 60°F and 70°F; below 60°F is cold-shock water.'));
  const lst=el('ul','sr-only');lst.setAttribute('aria-label',b.name+' water temperature forecast');
  b.points.forEach(p=>lst.appendChild(el('li','',(p.leadH===0?'Now':'In '+p.leadH+' hours')+': best guess '+Math.round(p.tempF)+'\u00b0F, range '+p.low+' to '+p.high+'\u00b0F')));
  card.appendChild(lst);
  if(b.cooling){const c=el('div','bf-callout');c.setAttribute('role','note');const cut=b.cooling.text.indexOf('. ');c.appendChild(el('strong','',cut>0?b.cooling.text.slice(0,cut+1):b.cooling.text));if(cut>0)c.appendChild(document.createTextNode(b.cooling.text.slice(cut+2)));card.appendChild(c);}
  host.appendChild(card);
 });
 write('bf-method','Typical error in Sept–Oct 2026 tests: '+v.error24hF+'°F at a day, '+v.error48hF+'°F at two days; ranges are wider on purpose. '+bf.method+' '+bf.caveat+' Source: NOAA LMHOFS model run '+time(bf.cycle)+'. '+(v.caveats||[]).join(' '));
 sec.hidden=false;
}
function initMap(){
 const mapEl=get('shore-map');if(!mapEl)return;
 if(!window.L){mapEl.innerHTML='<div class="map-fallback"><strong>Explore the Lake Michigan shoreline</strong><p>The interactive map is unavailable, but the destination guides still work.</p><div class="fallback-places"><a href="/lake-michigan-water-temperature/grand-haven/">Grand Haven →</a><a href="/lake-michigan-water-temperature/traverse-city/">Traverse City →</a></div><small>For source locations, <a href="/great-lakes-buoys/">see NOAA buoy stations</a>.</small></div>';return;}
 const center=place==='grand-haven'?[43.07,-86.25]:place==='traverse-city'?[44.85,-85.63]:[44.5,-86.55];
 const map=L.map(mapEl,{scrollWheelZoom:false}).setView(center,place?9:6);
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:17}).addTo(map);
 positions.forEach(pt=>L.circleMarker([pt.lat,pt.lon],{radius:9,color:'#093e52',fillColor:'#24a2ab',fillOpacity:1,weight:2}).addTo(map).bindPopup('<strong>'+pt.label+'</strong><div>Destination guide</div><a href="'+pt.url+'">Explore ShoreFeel</a>'));
 if(payload?.local){L.circleMarker([payload.local.lat,payload.local.lon],{radius:6,color:'#874f22',fillColor:'#ffcc87',fillOpacity:1,weight:2}).addTo(map).bindPopup('Buoy '+payload.local.stationId+' — offshore observation location, not the beach');}
}

document.querySelectorAll('[data-activity]').forEach(b=>b.addEventListener('click',()=>applyActivity(b.dataset.activity)));
(async()=>{
 try{
  const url='/api/shorefeel?lake='+encodeURIComponent(lake)+(place?'&place='+encodeURIComponent(place):'');
  // One retry before saying anything is unavailable: a single slow upstream should not blank the page.
  const load=async()=>{const r=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout?AbortSignal.timeout(15000):undefined});if(!r.ok)throw new Error('Data service unavailable');return r.json();};
  try{payload=await load();}catch(first){await new Promise(r=>setTimeout(r,1200));payload=await load();}
  payload=projectEvidence(payload);
  if(!payload)throw Error('No usable source response');
  renderLakes();renderPlace();renderLead();renderBeachForecast();
 }catch(e){
  // A failed refresh is never described as a successful live reading.
  payload=null;
  setMarker(NaN);
  renderBeachForecast();
  write('weather-window','No reliable daylight weather window can be selected.');
  if(get('lead-temp'))setLead('No current reading','WATER TEMPERATURE · NOT VERIFIED',
    'Official lakewide and local water data unavailable',
    'No recent water temperature can be verified; nothing has been estimated.');
  write('lead-bay-status','No verified current reading');write('lead-grid-status','Unavailable');
  write('data-status','Live data is temporarily unavailable. The place guide and source links below are still useful; no readings have been estimated.');
  write('feel-title','Evidence unavailable — not an all-clear');
  write('feel-beach','We cannot assess current shoreline weather. Check the official forecast before traveling.');
  write('feel-water','No current location-specific water temperature is available.');
  write('feel-after','Wind and wet-skin exposure can produce cooling even on warm days.');
  write('feel-decision','Review official water and beach hazard reports before entering the lake.');
 }finally{initMap();}
})();})();

/* Wikimedia is source-backed but network access can fail. Fall back to existing
   first-party regional photography, never label it as a particular beach. */
document.querySelectorAll('img[data-shorefeel-fallback]').forEach(img=>{
 const fallback=img.getAttribute('data-shorefeel-fallback');
 if(!fallback||!fallback.startsWith('/assets/'))return;
 img.addEventListener('error',()=>{
  if(img.dataset.shorefeelFallbackUsed==='1')return;
  img.dataset.shorefeelFallbackUsed='1';
  img.src=fallback;
  img.alt='Regional Lake Michigan shoreline near Sleeping Bear Dunes, not the selected destination';
  const cap=img.closest('figure')?.querySelector('figcaption');
  if(cap)cap.textContent='Destination photograph unavailable. Showing an archival regional Lake Michigan shoreline image instead.';
 });
 // If an image failed before the deferred script executed, still recover.
 if(img.complete && img.naturalWidth===0) img.dispatchEvent(new Event('error'));
});
