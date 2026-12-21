(function(){'use strict';const P=window.SaginawRiverPassage,by=id=>document.getElementById(id);if(!P||!by('passage-desk'))return;
let engine=null,state=null,geometryFailed=false,archive=null,saved=false;const select=by('passage-park'),save=by('passage-save'),key='saginaw-watch-park-v1',parkIds=['wenonah','veterans','smith'],names={wenonah:'Wenonah Park',veterans:'Veterans Memorial Park',smith:'Smith Park Boat Launch'},notes={wenonah:'Downtown east bank, upriver of all eight mapped lower-river docks. A ship may stop before reaching downtown.',veterans:'Downtown west bank, just upriver of the Veterans Memorial bridge reference. A ship calling downriver may never reach here.',smith:'Essexville lower river, upriver of the three outer dock references and downriver of downtown. Use the Smith Park camera for this reach.'};
const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'});
const node=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};const setSave=()=>{save.setAttribute('aria-pressed',String(saved));save.textContent=saved?'Forget saved spot':'Remember this spot';};
try{const k=localStorage.getItem(key);if(parkIds.includes(k)){select.value=k;saved=true;}}catch{}setSave();
const spotButtons=[...document.querySelectorAll('[data-spot]')];
for(const b of spotButtons)b.addEventListener('click',()=>{
  document.dispatchEvent(new CustomEvent('saginaw:focus-park',{detail:{id:b.dataset.spot}}));
  if(watch.getBoundingClientRect().top<0)watch.scrollIntoView({block:'start'});
});
document.addEventListener('saginaw:park-focused',e=>{
  if(!parkIds.includes(e.detail?.id))return;
  select.value=e.detail.id;
  select.dispatchEvent(new Event('change'));
});
function updateSpot(){const id=select.value;by('passage-map-spot').dataset.livePark=id;for(const b of spotButtons)b.setAttribute('aria-pressed',String(b.dataset.spot===id));by('passage-spot-detail').textContent=notes[id];by('passage-spot-map').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(names[id]+', '+(id==='smith'?'Essexville':'Bay City')+', Michigan');}
// Keep a fixed reference to the observation. The feed can refresh without a new position.
const watch=by('park-window'), travel=by('watch-travel');
const localDay=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'America/Detroit'});
const zoneClock=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'});
let featured=null,expiry,travelPark=select.value;
function when(ms,now){
  return (localDay.format(ms)===localDay.format(now)?'':localDay.format(ms)+' ')+zoneClock.format(ms);
}
function range(w,now){
  return (w.start<=now?'Now':when(w.start,now))+' – '+when(w.end,now);
}
function plan(){
  const msg=by('watch-plan'), now=Date.now();
  if(!featured){msg.textContent='';return;}
  if(now>=featured.expires){msg.textContent='Waiting for a new position.';return;}
  if(!travel.value&&!travel.validity.badInput){msg.textContent='';return;}
  const result=window.ShipPassageWindow.visit(featured,travel.valueAsNumber,now);
  msg.textContent=result.kind==='invalid'?'Enter 0 to 180 whole minutes.':
    result.kind==='miss'?'You’d miss this window. Check the river camera or another ship.':
    result.kind==='partial'?(travel.valueAsNumber===0?'Watch now. The window has started.':'Only part of the window fits if you leave now. You could miss the ship.'):
    result.kind==='fits'?(travel.valueAsNumber===0?'You’re here. Start watching by '+when(featured.start,now)+'.':
      'Aim to leave by '+when(result.leave,now)+' to catch the start. Recheck before you go.'):'Check for a fresh ship report.';
}
travel.addEventListener('input',plan);
function showWatch(rows,q,now){
  clearTimeout(expiry);
  const report=by('window-report'), park=names[select.value];
  // A drive to a different park may take a different amount of time.
  if(travelPark!==select.value){travel.value='';travelPark=select.value;}
  watch.hidden=false;
  by('window-directions').href=by('passage-spot-map').href;
  const near=rows.find(r=>r.t.status==='near' && r.s.ageMinutes<5);
  const timed=rows.filter(r=>r.w.kind==='window').sort((a,b)=>a.w.start-b.w.start||a.w.end-b.w.end);
  const first=near||timed[0]||rows.find(r=>r.t.status==='ahead')||rows[0];
  featured=first?.w.kind==='window'?first.w:null;
  const bits=[];
  if(featured){
    const {s,t,w}=first;
    const obstacles=[];
    if(t.intervening.length) obstacles.push(t.intervening.length+' dock'+(t.intervening.length===1?'':'s'));
    if(t.checkpoints.length) obstacles.push(t.checkpoints.length+' bridge'+(t.checkpoints.length===1?'':'s'));
    bits.push(node('div',park+' · If the ship keeps moving','watch-kicker'),
      node('strong',range(w,now),'watch-clock'),
      node('div',s.name+' · '+s.direction+' at '+s.speed.toFixed(1)+' kn','watch-name'),
      node('div',t.dist.toFixed(1)+' river mi away at '+when(w.seen,now)+' · '+(s.source==='aishub'?'AISHub':'AISStream'),'watch-fix'),
      node('div',obstacles.length?obstacles.join(' and ')+' ahead. A stop or turn could delay or prevent a pass.':'The ship could slow, stop or turn before it reaches you.','watch-limit'));
  }else{
    const s=first?.s;
    let note='No fresh approach to time. Coverage can be incomplete.';
    if(!q||q.state!=='observed')note=geometryFailed?'River course unavailable. Check the map or camera.':
      state?.blocked?'Live position display unavailable. Check the camera.':
      state?.failed?'Couldn’t refresh the ship reports. Check the camera.':
      'Waiting for fresh river reports. Check the camera in the meantime.';
    else if(near)note=s.name+' reported near this park at '+when(Date.parse(s.seen),now)+'. Check the river now.';
    else if(first){
      const reason=first.w.kind;
      note=s.name+' · '+(reason==='stopped'?'Little or no movement. Watch for a restart.':
        reason==='stale'||reason==='elapsed'?'A new position is needed before we can show a time.':
        reason==='changing'?'Recent movement disagrees with the report. Check the next position.':
        first.t.status==='behind'?'Moving away from this park. Try another spot.':
        reason==='distant'?'Still too far out for a useful window. Check back closer to the park.':
        'Waiting for a clear approach at a steady speed.');
    }else if(q.inbound.length)note='Still in the bay. A river destination alone can’t tell us when a ship will pass.';
    bits.push(node('strong',park,'watch-name'),node('div',note,'watch-limit'));
  }
  const text=bits.map(n=>n.textContent).join('');
  if(text!==report.textContent)report.replaceChildren(...bits);
  watch.dataset.state=featured?'window':'waiting';
  if(!featured && document.activeElement===travel)by('window-directions').focus({preventScroll:true});
  by('window-trip').hidden=!featured;
  plan();
  const deadlines=timed.map(r=>r.w.expires);
  if(featured && featured.start>now)deadlines.push(featured.start);
  for(const r of rows){
    const cutoff=Date.parse(r.s.seen)+300000;
    if(cutoff>now)deadlines.push(cutoff);
  }
  if(deadlines.length)expiry=setTimeout(render,Math.max(1,Math.min(...deadlines)-now));
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
window.addEventListener('pageshow',render);
function render(){updateSpot();const box=by('passage-vessels'),focus=box.contains(document.activeElement)?document.activeElement.dataset.passageShip:null;box.replaceChildren();const now=Date.now(),q=engine&&state?engine.read(state,now):null;
 for(const k of ['bay','lower','middle','upper'])by('passage-'+k).textContent=q?.counts?String(q.counts[k]):'—';
 if(!q||q.state!=='observed'){showWatch([],q,now);box.append(node('p','Check the river map or camera, or explore recorded passages while reports are unavailable.','passage-empty'));if(focus)select.focus({preventScroll:true});by('passage-answer').textContent=geometryFailed?'River geometry unavailable. Use the live map, source reports and park links.':'Current passage reports unavailable or still loading. This does not establish an empty river.';return;}
 const rows=q.ships.map(s=>{const t=engine.target(s,select.value);return {s,t,w:engine.passage(s,t,now)};});const ahead=rows.filter(x=>x.t?.status==='ahead'),near=rows.filter(x=>x.t?.status==='near');
 by('passage-answer').textContent=near.length?near.length+' commercial vessel report'+(near.length===1?' is':'s are')+' near the selected park reference.':ahead.length?ahead.length+' ship report'+(ahead.length===1?' points':'s point')+' toward your selected spot. A passage is not established.':q.ships.length?'Ships report on the river, but none has a recent course toward your selected park.':q.inbound.length?'Ships in the bay report river destinations. None is reported in the mapped river corridor.':'No qualifying commercial reports in the selected river corridor. Coverage may be incomplete.';
 const rank={near:0,ahead:1,unclear:2,behind:3};rows.sort((a,b)=>rank[a.t.status]-rank[b.t.status]||a.t.dist-b.t.dist);
 showWatch(rows,q,now);
 for(const {s,t,w} of rows){const card=node('article',undefined,'passage-card'),b=node('button','Locate ship on live map');b.type='button';b.dataset.passageShip=s.mmsi;b.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('shipwatch:select',{detail:{mmsi:s.mmsi}})));
 card.dataset.status=t.status;const label=t.status==='ahead'?'Selected park lies ahead on the reported course':t.status==='near'?'Reported near the selected park reference':t.status==='behind'?'Selected park is behind the reported course':'Current direction not established';
 card.append(node('p',label,'passage-status'),node('h3',s.name),node('p',t.dist.toFixed(1)+' river mi from your spot','passage-distance'),node('p','Reported river mile '+s.mile.toFixed(1)+' · '+fmt.format(new Date(s.seen))+' · '+s.source+' · destination '+(s.destination||'not reported')));
 if(w.kind==='window'){
   card.append(node('strong','If movement holds · '+range(w,now),'card-window'));
   card.append(node('p',(s.direction==='upriver'?'Upriver':'Downriver')+' at '+s.speed.toFixed(1)+' kn'+(w.progress===null?' · single report.':' · '+w.progress.toFixed(1)+' kn along the river between reports.')+' A stop or turn can change this.'));
 }
 if(t.checkpoints.length){const steps=node('div',undefined,'river-steps');for(const g of t.checkpoints)steps.append(node('span',g.name));card.append(node('p','Drawbridge references between report and park (not opening status):'),steps);}
 if(s.comparison){const d=s.comparison;card.append(node('p','Two distinct recent reports: river mile '+d.from.toFixed(2)+' → '+d.to.toFixed(2)+' over '+d.minutes.toFixed(1)+' min. Observed endpoints only; no continuous track or ETA.'));}
 if(t.intervening.length)card.append(node('p',t.intervening.length+' mapped dock reference'+(t.intervening.length===1?' lies':'s lie')+' before this spot. The ship could stop before reaching you.'));
 card.append(b);box.append(card);}
 if(!rows.length&&!q.inbound.length)box.append(node('p','No qualifying reports to show. The river can still have traffic outside reporting coverage.','passage-empty'));
 for(const s of q.inbound){const card=node('article',undefined,'passage-card'),b=node('button','Locate ship on live map');b.type='button';b.dataset.passageShip=s.mmsi;b.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('shipwatch:select',{detail:{mmsi:s.mmsi}})));card.append(node('h3',s.name),node('p','In Saginaw Bay · reported destination '+s.destination+' · '+s.ageMinutes+' min ago · '+s.source),node('p','No particular dock or downtown passage established.'),b);box.append(card);}
 if(focus)([...box.querySelectorAll('button')].find(b=>b.dataset.passageShip===focus)||select).focus({preventScroll:true});
}
select.addEventListener('change',()=>{if(saved){try{localStorage.setItem(key,select.value);}catch{saved=false;setSave();}}render();});
save.addEventListener('click',()=>{try{if(saved){localStorage.removeItem(key);saved=false;by('passage-save-note').textContent='Saved spot removed.';}else{localStorage.setItem(key,select.value);saved=true;by('passage-save-note').textContent='Only your preferred park is saved on this device.';}}catch{by('passage-save-note').textContent='Device storage unavailable.';}setSave();});
document.addEventListener('saginaw:geometry',e=>{try{engine=P.create(e.detail);geometryFailed=false;}catch{engine=null;geometryFailed=true;}render();});
document.addEventListener('shipwatch:update',e=>{if(e.detail?.site==='saginaw'){state=e.detail;render();}});
const load=by('archive-load'),choice=by('archive-voyage'),out=by('archive-result');
function plot(result){
 if(!result.points.length)return;
 const points=result.points,ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),part=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
 const wrap=node('div',undefined,'archive-plot'),h=node('h3','Recorded position through time'),summary=node('p'),slider=node('input'),label=node('label','Choose an archived position');slider.type='range';slider.min='0';slider.max=String(points.length-1);slider.value='0';slider.id='archive-position';label.htmlFor=slider.id;
 svg.setAttribute('viewBox','0 0 320 160');svg.setAttribute('role','img');svg.setAttribute('aria-label','Archived position reports plotted by time and approximate river mile; dots are observations only');
 const t0=points[0].t,t1=points.at(-1).t,m0=Math.max(0,Math.floor(Math.min(...points.map(p=>p.mile),2.5))),m1=Math.max(m0+1,Math.ceil(Math.max(...points.map(p=>p.mile),5.5))),X=t=>35+270*(t-t0)/Math.max(1,t1-t0),Y=m=>136-116*(m-m0)/(m1-m0);
 for(let i=Math.ceil(m0);i<=m1;i++){svg.append(part('line',{x1:35,x2:305,y1:Y(i),y2:Y(i),stroke:'#d1dfdf'}));const text=part('text',{x:28,y:Y(i)+3,'text-anchor':'end',fill:'#365c60','font-size':9});text.textContent=String(i);svg.append(text);}
 for(const p of engine.parks){if(p.mile<m0||p.mile>m1)continue;svg.append(part('line',{x1:35,x2:305,y1:Y(p.mile),y2:Y(p.mile),stroke:'#8a7040','stroke-dasharray':'3 3'}));}
 for(const p of points)svg.append(part('circle',{cx:X(p.t),cy:Y(p.mile),r:2.1,fill:'#285d62'}));
 const marker=part('circle',{r:5,fill:'#bd581f',stroke:'#fff','stroke-width':1.2});svg.append(marker);const xLabel=part('text',{x:170,y:153,'text-anchor':'middle',fill:'#365c60','font-size':10});xLabel.textContent='Recorded time →';svg.append(xLabel);
 function update(){const p=points[Number(slider.value)];marker.setAttribute('cx',String(X(p.t)));marker.setAttribute('cy',String(Y(p.mile)));summary.textContent=fmt.format(p.t)+' · river mile '+p.mile.toFixed(2)+' · recorded point '+(Number(slider.value)+1)+' of '+points.length;slider.setAttribute('aria-valuetext',summary.textContent);}
 slider.addEventListener('input',update);update();wrap.append(h,node('p','Vertical axis: river mile. Dashed lines mark public shore references; dots are actual archived positions, not a continuous path.','note'),svg,label,slider,summary);out.append(wrap);
}async function showArchive(){if(!engine){out.textContent='River geometry is not available.';return;}load.disabled=true;try{if(!archive){const res=await fetch('./replays.json',{signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error('archive');archive=await res.json();}if(archive.schema!==2||!Array.isArray(archive.samples))throw Error('archive');const sample=archive.samples[Number(choice.value)],result=engine.archive(sample);out.replaceChildren(node('p',sample.title,'archive-result-head'),node('p',sample.explanation));plot(result);const list=node('ol',undefined,'archive-gates');for(const g of result.events)list.append(node('li',g.name+' · '+g.direction+' · '+fmt.format(g.start)+' – '+fmt.format(g.end)));if(result.events.length)out.append(list);else out.append(node('p','No qualified gate-crossing bracket in this selected excerpt.'));for(const x of result.elapsed)out.append(node('p',x.from+' → '+x.to+': '+x.min.toFixed(1)+'–'+x.max.toFixed(1)+' min between observed crossing brackets.','archive-interval'));out.append(node('p',result.accepted+' qualified position fixes in this selected archived excerpt. No inference for missing times.','note'));}catch{archive=null;out.textContent='Archived passage evidence unavailable. The live map and original sources remain available.';}finally{load.disabled=false;}}load.addEventListener('click',showArchive);choice.addEventListener('change',()=>{if(archive)showArchive();});render();
})();