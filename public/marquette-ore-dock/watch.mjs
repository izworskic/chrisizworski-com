import {frame, openingFrame} from './watch-core.mjs';
import {W,H, project, present, drawMap, fetchShoreline} from './watch-map.mjs';
const byId=id=>document.getElementById(id);
const work=byId('replay-workbench'), status=byId('replay-status'), select=byId('replay-day'), slider=byId('replay-time'), clock=byId('clock'), ships=byId('vessels'), overlay=byId('plot-ships'), earlier=byId('earlier'), later=byId('later');
const east=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const eastTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
const dates=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'});
const examples={ore:byId('example-ore'),other:byId('example-other')};
const extent={dock:byId('map-dock'),harbor:byId('map-harbor')};
let days=[], current=null, geographic=null, lens='dock', focused=null;

function shipIcon(v){
 const icons=window.SeawayVesselIcons;
 const visual=icons?.icon({...v,speedKnots:v.latest?.[3]},{zoom:lens==='dock'?14:10});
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
 focused=index;
 for(const b of document.querySelectorAll('.ship-select, .map-ship'))b.setAttribute('aria-pressed',String(Number(b.dataset.ship)===index));
 const boat=current?.ships[index];
 if(boat)announce(boat.name+'. '+message(boat)+'. '+lengthLabel(boat)+'.');
}
function hullMarkup(button,shape){
 if(shape.html)button.innerHTML=shape.html; // Only constant SVG from the shared first-party icon renderer.
 else button.append(el('span','◆'));
}
function renderPositions(){
 overlay.replaceChildren();ships.replaceChildren();
 if(!current)return;
 const near=current.ships.filter(v=>v.state==='ore'||v.state==='other');
 byId('watch-evidence').textContent=near.length
  ?'In this replay window: '+near.map(v=>v.name+' — '+v.label.toLowerCase()).join('; ')+'. That’s the closest usable shore-watch evidence in this interval, not a loading report.'
  :current.ships.length?'In this replay window: no repeated dock-side positions. A nearby ship report alone isn’t a reason to expect a dock sighting.'
  :'In this replay window: no qualifying ship report. The harbor may still have had traffic.';
 if(!current.ships.length)ships.append(el('li','No qualifying report in this interval. This is not proof the harbor was empty.'));
 current.ships.forEach((boat,index)=>{
  const row=el('li'), icon=shipIcon(boat);
  const viewable=boat.latest&&present(boat.latest[1],boat.latest[2],lens);
  const detail=el('span',message(boat)+' · '+icon.label+' · '+lengthLabel(boat));
  if(viewable){
   const b=el('button',boat.name);b.type='button';b.className='ship-select';b.dataset.ship=String(index);
   b.setAttribute('aria-pressed',String(focused===index));b.addEventListener('click',()=>choose(index));row.append(b);
  }else row.append(el('strong',boat.name));
  row.append(detail);ships.append(row);
  if(!viewable)return;
  const [x,y]=project(boat.latest[1],boat.latest[2],lens);
  const b=el('button');b.type='button';b.className='map-ship type-'+icon.kind+' size-'+icon.band;
  b.dataset.ship=String(index);b.style.left=(x/W*100)+'%';b.style.top=(y/H*100)+'%';b.style.setProperty('--icon-width',icon.size[0]+'px');
  b.setAttribute('aria-label',boat.name+', '+icon.label+', '+lengthLabel(boat)+', '+boat.label);
  b.setAttribute('aria-pressed',String(focused===index));b.title=boat.name+' · '+boat.label;hullMarkup(b,icon);
  b.addEventListener('click',()=>choose(index));overlay.append(b);
 });
}
function render(){
 const i=Number(slider.value);
 current=frame(days[Number(select.value)],i);
 if(!current)return;
 focused=null;
 clock.textContent=east.format(current.start*1000);
 slider.setAttribute('aria-valuetext',clock.textContent+' — 15-minute historical interval');
 earlier.disabled=i<=0;later.disabled=i>=95;
 renderPositions();
}
function setExtent(next,notify){
 lens=next;
 for(const [key,button] of Object.entries(extent))button.setAttribute('aria-pressed',String(key===lens));
 drawMap(geographic,lens);renderPositions();
 byId('map-state').textContent=geographic?'Mapped shoreline':'Shoreline unavailable; positions and dock references still shown';
 if(notify)announce((lens==='dock'?'Dock and park view.':'Harbor approach view.')+' '+overlay.children.length+' displayed ship reports.');
}
function prepareDay(notify=false){
 const day=days[Number(select.value)];
 slider.value=openingFrame(day);
 for(const [side,button] of Object.entries(examples)){
  const index=[...Array.from({length:48},(_,i)=>i+48),...Array.from({length:48},(_,i)=>i)].find(i=>frame(day,i)?.ships.some(v=>v.state===side));
  button.disabled=index===undefined;
  button.onclick=index===undefined?null:()=>{slider.value=String(index);render();frameAnnouncement();};
 }
 render();if(notify)frameAnnouncement();
}
for(const [id,button] of Object.entries(extent))button.addEventListener('click',()=>setExtent(id,true));
select.addEventListener('change',()=>prepareDay(true));slider.addEventListener('input',render);slider.addEventListener('change',frameAnnouncement);
function step(n){slider.value=String(Number(slider.value)+n);render();frameAnnouncement();}
earlier.addEventListener('click',()=>step(-1));later.addEventListener('click',()=>step(1));
const shorelinePromise=fetchShoreline().catch(()=>null);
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
 geographic=await shorelinePromise;
 prepareDay();setExtent('dock',false);work.hidden=false;byId('replay-fallback').hidden=true;
 status.textContent='Replay actual NOAA reports in 15-minute windows. Times are Eastern.';
}catch{
 status.textContent='The recorded ship replay is unavailable. You can still open the passage log and City of Marquette park information.';
}
