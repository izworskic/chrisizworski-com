import {frame, openingFrame} from './watch-core.mjs';
import {W,H,project,drawMap,fetchShoreline} from './watch-map.mjs';
import {startCarto} from './watch-carto.mjs';
const byId=id=>document.getElementById(id);
const status=byId('replay-status'), select=byId('replay-day'), slider=byId('replay-time'), clock=byId('clock'), ships=byId('vessels'), overlay=byId('plot-ships'), earlier=byId('earlier'), later=byId('later');
const east=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const eastTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
const dates=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'});
const examples={ore:byId('example-ore'),other:byId('example-other')};
const extent={dock:byId('map-dock'),harbor:byId('map-harbor')};
let days=[], current=null, geographic=null, lens='dock', focused=null, carto=null, photoOpen=false, inspectorKey='';
// These exact-vessel reference images are not photographs of the replay interval.
const photos={
 'GREAT REPUBLIC|70|193':['https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Duluth_Trip_-_July_2018_-_MV_Great_Republic_(28633412177).jpg/330px-Duluth_Trip_-_July_2018_-_MV_Great_Republic_(28633412177).jpg','https://commons.wikimedia.org/wiki/File:Duluth_Trip_-_July_2018_-_MV_Great_Republic_(28633412177).jpg','Pete Markham, July 2018','https://creativecommons.org/licenses/by-sa/2.0/','CC BY-SA 2.0'],
 'KAYE E BARKER|70|228':['https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Kaye_E_Barker.jpg/330px-Kaye_E_Barker.jpg','https://commons.wikimedia.org/wiki/File:Kaye_E_Barker.jpg','p.Gordon, July 2011','https://creativecommons.org/licenses/by/2.0/','CC BY 2.0']
};
const stage=byId('map-frame'), inspector=byId('vessel-inspector'), mapStatus=byId('map-state');
function screenPoint(lat,lon){
 const width=stage.clientWidth,height=stage.clientHeight;
 if(carto?.active)return carto.pixel(lat,lon);
 const fit=Math.min(width/W,height/H);
 const [x,y]=project(lat,lon,lens);
 return [(width-W*fit)/2+x*fit,(height-H*fit)/2+y*fit];
}
function reportMap(){
 mapStatus.replaceChildren();
 const credit=(url,label)=>{const a=el('a',label);a.href=url;return a;};
 if(stage.classList.contains('carto-active'))mapStatus.append('Basemap: ',credit('https://carto.com/attributions','CARTO'), ' · ',credit('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors'), ' · drag or pinch; use +/− or arrow keys. Select a ship for its report.');
 else mapStatus.append(geographic?'Census shoreline fallback':'Shoreline unavailable; geographic references remain', ' · ',credit('https://www.openstreetmap.org/copyright','© OpenStreetMap dock outline'));
}
function showInspector(){
 const v=current?.ships[focused];
 const key=v?JSON.stringify([current.start,v.name,v.latest,v.state,photoOpen]):'';
 if(key===inspectorKey)return;
 inspectorKey=key;inspector.replaceChildren();
 inspector.hidden=!v;
 if(!v)return;
 inspector.append(el('strong',v.name),el('span',message(v)),el('span',shipIcon(v).label+' · '+lengthLabel(v)));
 const hint=v.state==='ore'
 ?'Northeast ore-loading side of the mapped dock. Visibility and loading not verified.'
 :v.state==='other'?'Southwest side of the mapped dock. Visibility and loading not verified.'
 :v.state==='conflict'?'Position withheld because the newest reports disagree.'
 :'Reported near the harbor; no qualifying dock-side match.';
 inspector.append(el('span',hint));
 const photo=v.latest&&photos[[v.name,v.shipType,v.lengthMeters].join('|')];
 if(photo){
  const credit=el('a','Reference photo: '+photo[2]);credit.href=photo[1];
  const license=el('a',photo[4]);license.href=photo[3];
  const attribution=el('small');attribution.append(credit,document.createTextNode(' · '),license,document.createTextNode(' · thumbnail, not this replay.'));
  if(photoOpen){
   const image=el('img');image.alt=v.name+' reference photograph';image.width=330;image.height=220;image.loading='lazy';image.referrerPolicy='no-referrer';
   image.addEventListener('error',()=>{image.remove();attribution.append(document.createTextNode(' Image unavailable; open the source link.'));},{once:true});
   image.src=photo[0];inspector.append(image);
  }
  inspector.append(attribution);
 }
}


function shipIcon(v){
 const icons=window.SeawayVesselIcons;
 const visual=icons?.icon({...v,speedKnots:v.latest?.[3]},{zoom:lens==='dock'?14:10,selected:current?.ships[focused]===v});
 // Use Duluth's exact shared screen-size bands, not an independent length formula.
 return visual||{kind:'unknown',band:'unknown',label:'Type unknown',size:[44,32]};
}
function lengthLabel(v){
 return v.lengthMeters==null?'Length unknown':v.lengthMeters+' m / '+Math.round(v.lengthMeters*3.28084)+' ft AIS length';
}
function message(v){
 return v.label+' · '+eastTime.format((v.latest?.[0]??v.conflictAt)*1000)+(v.latest?' · '+v.reports+' usable reports':'');
}
function el(tag,text){
 const node=document.createElement(tag);if(text)node.textContent=text;return node;
}
function announce(text){
 byId('replay-announcement').textContent=text;
}
function frameAnnouncement(){
 if(!current)return;
 const labels=current.ships.map(v=>v.name+': '+v.label);
 const content=labels.length?labels.slice(0,3).join('. ')+(labels.length>3?'. Plus '+(labels.length-3)+' more in the list.':'.'):'No qualifying reports, not proof the harbor was empty.';
 announce(east.format(current.start*1000)+'. '+content);
}
function choose(index){
 focused=index;photoOpen=true;
 for(const b of document.querySelectorAll('.ship-select, .map-ship')){const selected=Number(b.dataset.ship)===index;b.setAttribute('aria-pressed',String(selected));if(b.classList.contains('map-ship')){b.classList.toggle('is-selected',selected);const v=current?.ships[Number(b.dataset.ship)];b.classList.toggle('is-stopped',!selected&&v?.latest?.[3]<=.5);b.classList.toggle('is-local',!selected&&v?.latest?.[3]>.5);const shape=shipIcon(v);b.style.setProperty('--icon-width',shape.size[0]+'px');}}
 showInspector();
 const boat=current?.ships[index];
 if(boat)announce(boat.name+'. '+message(boat)+'. '+lengthLabel(boat)+'.');
}
function hullMarkup(button,shape){
 if(shape.html)button.innerHTML='<span class="ship-glyph" aria-hidden="true">'+shape.html+'</span>'; // Shared first-party SVG only.
 else button.append(el('span','?'));
 const dot=el('span');dot.className='fix-dot';dot.setAttribute('aria-hidden','true');button.append(dot);
}
function moveMarkers(){
 for(const b of overlay.querySelectorAll('button[data-ship]')){
  const point=current?.ships[Number(b.dataset.ship)]?.latest;if(!point)continue;
  const [x,y]=screenPoint(point[1],point[2]);
  b.style.left=x+'px';b.style.top=y+'px';
  // CSS clips markers at the frame edge; moveend reconciles the visible list.
 }
}
function renderPositions(){
 const active=document.activeElement;
 const origin=overlay.contains(active)?overlay:ships.contains(active)?ships:null;
 const ownedIndex=origin&&active?.dataset?.ship;
 const ownership=typeof ownedIndex==='string'&&/^\d+$/.test(ownedIndex)?ownedIndex:null;
 const restore=()=>{
  if(ownership===null)return;
  // CARTO and resize can rebuild while a keyboard visitor is on a ship.
  // Prefer its counterpart in the same pane, then the other pane, never the body.
  const other=origin===overlay?ships:overlay;
  const selector='button[data-ship="'+ownership+'"]';
  (origin.querySelector(selector)||other.querySelector(selector)||extent[lens]).focus({preventScroll:true});
 };
 overlay.replaceChildren();ships.replaceChildren();showInspector();
 if(!current){restore();return;}
 const near=current.ships.filter(v=>v.state==='ore'||v.state==='other');
 byId('watch-evidence').textContent=near.length
  ?'Select a reported vessel to inspect its position. Loading not verified.'
  :current.ships.length?'In this replay window: no repeated dock-side positions. A nearby ship report alone isn’t a reason to expect a dock sighting.'
  :'In this replay window: no qualifying ship report. The harbor may still have had traffic.';
 if(!current.ships.length)ships.append(el('li','No qualifying report in this interval. This is not proof the harbor was empty.'));
 current.ships.forEach((boat,index)=>{
  const row=el('li'), icon=shipIcon(boat);
  const coords=boat.latest?screenPoint(boat.latest[1],boat.latest[2]):null;
  const viewable=coords&&coords[0]>=0&&coords[0]<=stage.clientWidth&&coords[1]>=0&&coords[1]<=stage.clientHeight;
  const detail=el('span',message(boat)+' · '+icon.label+' · '+lengthLabel(boat));
  if(boat.latest){
   const b=el('button',boat.name);b.type='button';b.className='ship-select';b.dataset.ship=String(index);
   b.setAttribute('aria-pressed',String(focused===index));b.addEventListener('click',()=>choose(index));row.append(b);
  }else row.append(el('strong',boat.name));
  row.append(detail);ships.append(row);
  if(!viewable)return;
  const [x,y]=coords;
  const b=el('button');b.type='button';b.className='map-ship ship-map-marker soo-ais-symbol type-'+icon.kind+' size-'+icon.band+' '+(focused===index?'is-selected':boat.latest?.[3]<=.5?'is-stopped':'is-local');
  b.dataset.ship=String(index);b.style.left=x+'px';b.style.top=y+'px';b.style.setProperty('--icon-width',icon.size[0]+'px');
  b.setAttribute('aria-label',boat.name+', '+icon.label+', '+lengthLabel(boat)+', '+boat.label);
  b.setAttribute('aria-pressed',String(focused===index));b.title=boat.name+' · '+boat.label;hullMarkup(b,icon);
  const name=el('span',boat.name);name.className='map-ship-name';name.setAttribute('aria-hidden','true');b.append(name);
  b.addEventListener('click',()=>choose(index));overlay.append(b);
 });
 restore();
}
function render(){
 const i=Number(slider.value);
 current=frame(days[Number(select.value)],i);
 if(!current)return;
 focused=current.ships.findIndex(v=>v.latest&&(v.state==='ore'||v.state==='other'));
 if(focused<0)focused=current.ships.findIndex(v=>v.latest);
 if(focused<0)focused=null;
 photoOpen=focused!==null;
 for(const [side,button] of Object.entries(examples))button.setAttribute('aria-pressed',String(current.ships[focused]?.state===side));
 clock.textContent=east.format(current.start*1000);
 slider.setAttribute('aria-valuetext',clock.textContent+' — 15-minute historical interval');
 earlier.disabled=i<=0;later.disabled=i>=95;
 renderPositions();
}
function setExtent(next,notify){
 lens=next;
 for(const [key,button] of Object.entries(extent))button.setAttribute('aria-pressed',String(key===lens));
 drawMap(geographic,lens);carto?.select(lens);renderPositions();reportMap();
 if(notify)announce((lens==='dock'?'Dock and park view.':'Harbor approach view.')+' '+overlay.children.length+' displayed ship reports.');
}
function prepareDay(notify=false){
 const day=days[Number(select.value)];
 slider.value=openingFrame(day);
 for(const [side,button] of Object.entries(examples)){
  const index=[...Array.from({length:48},(_,i)=>i+48),...Array.from({length:48},(_,i)=>i)].find(i=>frame(day,i)?.ships.some(v=>v.state===side));
  const matched=index===undefined?null:frame(day,index)?.ships.find(v=>v.state===side);
  button.textContent=matched?matched.name+' · '+(side==='ore'?'NE face':'SW face'):(side==='ore'?'Northeast example':'Southwest example');
  button.disabled=index===undefined;
  button.onclick=index===undefined?null:()=>{slider.value=String(index);render();const selected=current.ships.findIndex(v=>v.state===side&&v.latest);if(selected>=0)choose(selected);setExtent('dock',false);frameAnnouncement();};
 }
 render();if(notify)frameAnnouncement();
}
for(const [id,button] of Object.entries(extent))button.addEventListener('click',()=>setExtent(id,true));
select.addEventListener('change',()=>prepareDay(true));slider.addEventListener('input',render);slider.addEventListener('change',frameAnnouncement);
function step(n){slider.value=String(Number(slider.value)+n);render();frameAnnouncement();}
earlier.addEventListener('click',()=>step(-1));later.addEventListener('click',()=>step(1));
const onCarto=()=>{reportMap();renderPositions();};
byId('map-actions').hidden=false;
byId('map-placeholder').hidden=true;
setExtent('dock',false);
const observer=new ResizeObserver(()=>renderPositions());observer.observe(stage);
const shorelinePromise=fetchShoreline().then(result=>{geographic=result;drawMap(geographic,lens);reportMap();}).catch(()=>reportMap());
startCarto(byId('carto-map'),onCarto,moveMarkers).then(layer=>{carto=layer;carto?.select(lens);onCarto();}).catch(()=>reportMap());
try{
 const response=await fetch(new URL('./replay-2025.json',import.meta.url),{signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw Error('Archive unavailable');
 const body=await response.json();
 if(body?.version!==3||body?.license!=='CC0-1.0'||!Array.isArray(body.days)||!body.days.length||body.days.length>8)throw Error('Archive shape changed');
 days=body.days.filter(d=>frame(d,0)&&typeof d.sha256==='string'&&/^[a-f0-9]{64}$/.test(d.sha256));
 if(!days.length)throw Error('Archive has no verified dates');
 for(const [i,day] of days.entries()){
  const option=el('option',dates.format(Date.parse(day.utcDay+'T00:00:00Z'))+' UTC file');option.value=String(i);select.append(option);
 }
 select.value=String(Math.max(0,days.findIndex(d=>d.vessels.length>0)));
 byId('replay-controls').hidden=false;
 byId('case-selector').hidden=false;
 prepareDay();
 await shorelinePromise;
 status.textContent='15-minute NOAA intervals · Eastern time';
}catch{
 status.textContent='The recorded ship replay is unavailable. You can still open the passage log and City of Marquette park information.';
}
