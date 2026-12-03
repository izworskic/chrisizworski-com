import {PLOT, ORE_FACE, OTHER_FACE, SHORE_VIEW, frame, openingFrame, inPlot} from './watch-core.mjs';
const byId=id=>document.getElementById(id);
const work=byId('replay-workbench'), status=byId('replay-status'), select=byId('replay-day'), slider=byId('replay-time'), clock=byId('clock'), ships=byId('vessels'), svg=byId('plot-ships'), reference=byId('plot-reference'), earlier=byId('earlier'), later=byId('later');
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const easternTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
const dates=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'});
let days=[];
const examples={ore:byId('example-ore'),other:byId('example-other')};
const xy=([lat,lon])=>[30+540*(lon-PLOT.minLon)/(PLOT.maxLon-PLOT.minLon),324-294*(lat-PLOT.minLat)/(PLOT.maxLat-PLOT.minLat)];
function item(type, attrs, label) {
 const node=document.createElementNS('http://www.w3.org/2000/svg',type);
 for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
 if(label)node.textContent=label;
 return node;
}
function background(){
 for(let x=30;x<=600;x+=60)reference.append(item('line',{x1:x,y1:0,x2:x,y2:354,stroke:'#b0cccc','stroke-width':1}));
 for(let y=30;y<=354;y+=60)reference.append(item('line',{x1:0,y1:y,x2:600,y2:y,stroke:'#b0cccc','stroke-width':1}));
 const dock=[ORE_FACE.start,ORE_FACE.end,OTHER_FACE.end,OTHER_FACE.start].map(p=>xy(p).join(',')).join(' ');
 reference.append(item('polygon',{points:dock,fill:'#93513a',stroke:'#492b23','stroke-width':3}));
 const [sx,sy]=xy(SHORE_VIEW), [dx,dy]=xy(ORE_FACE.end);
 reference.append(item('circle',{cx:sx,cy:sy,r:9,fill:'#146963',stroke:'white','stroke-width':2}),item('text',{x:sx+14,y:sy-13},'Public park view'),item('text',{x:dx+24,y:dy+25},'Working ore dock'),item('text',{x:530,y:327},'N ↑'));
}
function render(){
 const sample=days[Number(select.value)], i=Number(slider.value);
 const f=frame(sample,i);
 if(!f)return null;
 clock.textContent=eastern.format(f.start*1000);
 slider.setAttribute('aria-valuetext',clock.textContent+' — 15-minute historical interval');
 earlier.disabled=i<=0; later.disabled=i>=95;
 svg.replaceChildren(); ships.replaceChildren();
 if(f.ships.length===0){
  const li=document.createElement('li'); li.textContent='No qualifying report in this interval. This is not proof the harbor was empty.'; ships.append(li);
 }
 for(const boat of f.ships){
  const li=document.createElement('li'), name=document.createElement('strong'), label=document.createElement('span');
  name.textContent=boat.name;
  label.textContent=boat.label+' · '+easternTime.format((boat.latest?.[0]??boat.conflictAt)*1000)
    +(boat.latest?' · '+boat.reports+' usable reports in this interval':'');

  li.append(name,label); ships.append(li);
  if(!boat.latest)continue;
  const [,lat,lon]=boat.latest;
  if(inPlot(lat,lon)){
   const [x,y]=xy([lat,lon]);
   const fill=boat.state==='ore'?'#8e3b20':boat.state==='other'?'#2e3c65':'#153e43';
   const marker=item('circle',{cx:x,cy:y,r:9,fill,stroke:'white','stroke-width':2.5});
   marker.append(item('title',{},boat.name+' — '+boat.label)); svg.append(marker);
  }
 }
 return f;
}
function announce(f=frame(days[Number(select.value)],Number(slider.value))){
 if(!f)return;
 const labels=f.ships.map(v=>v.name+': '+v.label);
 const text=labels.length?labels.slice(0,3).join('. ')+(labels.length>3?'. Plus '+(labels.length-3)+' more in the list.':'.'):'No qualifying reports, not proof the harbor was empty.';
 byId('replay-announcement').textContent=eastern.format(f.start*1000)+'. '+text;
}
function prepareDay(notify=false){
 const day=days[Number(select.value)];
 slider.value=openingFrame(day);
 for(const [side,button] of Object.entries(examples)){
  const index=[...Array.from({length:48},(_,i)=>i+48),...Array.from({length:48},(_,i)=>i)].find(i=>frame(day,i)?.ships.some(v=>v.state===side));
  button.disabled=index===undefined;
  button.onclick=index===undefined?null:()=>{slider.value=String(index);announce(render());};
 }
 const current=render();
 if(notify)announce(current);
}
select.addEventListener('change',()=>prepareDay(true));
slider.addEventListener('input',render);
slider.addEventListener('change',()=>announce());
function step(n){slider.value=String(Number(slider.value)+n);announce(render());}
earlier.addEventListener('click',()=>step(-1));
later.addEventListener('click',()=>step(1));
try{
 const response=await fetch(new URL('./replay-2025.json',import.meta.url),{signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw Error('Archive unavailable');
 const body=await response.json();
 if(body?.version!==2||body?.license!=='CC0-1.0'||!Array.isArray(body.days)||!body.days.length||body.days.length>8)throw Error('Archive shape changed');
 days=body.days.filter(d=>frame(d,0)&&typeof d.sha256==='string'&&/^[a-f0-9]{64}$/.test(d.sha256));
 if(!days.length)throw Error('Archive has no verified dates');
 for(const [i,day] of days.entries()){
  const option=document.createElement('option'); option.value=String(i);
  option.textContent=dates.format(Date.parse(day.utcDay+'T00:00:00Z'))+' UTC file'; select.append(option);
 }
 const first=days.findIndex(d=>d.vessels.length>0);
 select.value=String(Math.max(0,first));
 background(); prepareDay(); work.hidden=false; byId('replay-fallback').hidden=true;
 status.textContent='Select a day and move through 15-minute windows. The time shown is Eastern; archive files start at midnight UTC.';
}catch{
 status.textContent='The recorded ship replay is unavailable. You can still open the passage log and the City of Marquette’s park information above.';
}
