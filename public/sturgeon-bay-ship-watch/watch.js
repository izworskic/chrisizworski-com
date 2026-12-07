(function(){
'use strict';
// Sturgeon Bay Ship Watch: one AIS request feeds the answer card, the canal line and the harbor map.
// Bridge lines come from the standing federal rule for the visitor's Central Time date; winter fleet lines
// come from dated ledger and history records. Nothing here claims a live bridge position, berth or arrival time.
const E=window.SturgeonEvidence;if(!E)return;
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined&&text!==null)el.textContent=text;if(cls)el.className=cls;return el;};
const link=(text,url)=>{const a=make('a',text);a.href=url;return a;};
const today=E.localDay();

// Bridges today
const RULES={
 winter:{strip:'All three need 12 hours\' notice until March 14',head:'All three bridges need 12 hours\' notice',detail:'Until March 14, every opening of the Bayview, Maple-Oregon and Michigan Street bridges has to be arranged at least 12 hours ahead. A ship coming in now has called ahead.',col:2},
 december:{strip:'Bayview needs 12 hours\' notice · downtown on schedule',head:'Bayview needs 12 hours\' notice. Downtown bridges still open on schedule.',detail:'Through December 31, Maple-Oregon opens for boats at :15 and :45 and Michigan Street at :00 and :30, and the two open together for larger ships as needed. From January 1 the downtown bridges need 12 hours\' notice too.',col:1},
 open:{strip:'Open on signal and on schedule',head:'Bridges open on signal and on schedule',detail:'Bayview opens on signal. Maple-Oregon opens for boats at :15 and :45, Michigan Street at :00 and :30, and the two open together for larger ships as needed. Winter notice starts at Bayview on December 1.',col:0}
};
function ruleKey(day){const r=E.rules(day);if(!r)return null;const [bay,maple]=r.bridges;return maple.advanceHours?'winter':bay.advanceHours?'december':'open';}
const rk=ruleKey(today);
if(rk){const R=RULES[rk];
 $('strip-status').textContent=R.strip;
 $('ans-bridges').textContent=R.head+' Standing rule, not live bridge status.';
 $('rule-date').textContent='Today, '+new Date(today+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'})+' · 33 CFR 117.1101';
 $('rule-head').textContent=R.head;$('rule-detail').textContent=R.detail;
 for(const id of ['bayview','maple','michigan']){const cells=$('row-'+id)?.querySelectorAll('td');if(cells&&cells[R.col])cells[R.col].classList.add('today');}
 const th=document.querySelectorAll('table.data thead th')[R.col+1];if(th)th.append(make('span',' · today','sans'));
}

// Harbor map
let map=null,shipLayer=null;const places=new Map(E.places.map(p=>[p.id,p]));
function startMap(){
 const host=$('harbor-map');if(!window.L||!host)return;
 try{
  host.replaceChildren();
  map=L.map(host,{scrollWheelZoom:false,zoomSnap:0.25,maxZoom:18});
  map.fitBounds([[44.793,-87.392],[44.845,-87.311]],{padding:[8,8]});
  L.control.scale({imperial:true,metric:false}).addTo(map);
  for(const s of E.spans)L.polygon(s.ring,{color:'#0d3545',weight:3,fillOpacity:.6,interactive:false}).addTo(map);
  const label={bayview:['Bayview Bridge','top'],maple:['Maple-Oregon','left'],michigan:['Michigan St','right']};
  for(const [id,[name,dir]] of Object.entries(label)){const p=places.get(id);L.circleMarker(p.point,{radius:5,color:'#fff',weight:2,fillColor:'#0d3545',fillOpacity:1}).addTo(map).bindTooltip(name,{permanent:true,direction:dir,className:'sb-label',offset:dir==='left'?[-6,0]:dir==='right'?[6,0]:[0,-6]});}
  const museum=places.get('museum');L.circleMarker(museum.point,{radius:7,color:'#fff',weight:2,fillColor:'#2c7a4b',fillOpacity:1}).addTo(map).bindTooltip('Maritime Museum tower',{direction:'left',className:'sb-label'});
  const osm=()=>L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
  fetch('/api/carto-basemap-config',{signal:AbortSignal.timeout(5000)}).then(r=>{if(!r.ok)throw Error('config');return r.json();}).then(c=>{
   if(c.provider!=='CARTO'||typeof c.key!=='string'||!c.key.trim())throw Error('config');
   const tile=L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(c.key.trim()),{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'});
   let swapped=false;tile.on('tileerror',()=>{if(swapped)return;swapped=true;map.removeLayer(tile);osm();});tile.addTo(map);
  }).catch(osm);
  shipLayer=L.layerGroup().addTo(map);
 }catch{map=null;host.replaceChildren(make('p','The map could not load. The canal line and the ship list above still work.'));}
}
function showOnMap(point,zoom){if(!map)return;map.setView(point,zoom||16);$('map-title').scrollIntoView({behavior:'smooth',block:'start'});}
document.querySelectorAll('[data-spot]').forEach(b=>b.addEventListener('click',()=>{const p=places.get(b.dataset.spot);if(p)showOnMap(p.point,16);}));

// Ships
const icons=window.SeawayVesselIcons;
// Same side-view ship glyphs as the Soo Locks, Saginaw River and Great Lakes tracker maps; the number ties each one to the answer card.
function glyph(v,opts){if(!icons)return null;return icons.icon({...v,speedKnots:v.moving?v.speedKnots:0},opts||{});}
const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const STOP_X=[3,33,62,72,97];
const xOf=pos=>{const i=Math.max(0,Math.min(3,Math.floor(pos)));return STOP_X[i]+(STOP_X[i+1]-STOP_X[i])*(pos-i);};
let payload=null,state='loading',busy=false,ships=[],selected=null;
const nameOf=v=>typeof v.name==='string'&&v.name.trim()?v.name.trim():'Vessel '+v.mmsi;
const feet=v=>Number.isFinite(v.lengthMeters)&&v.lengthMeters>0?Math.round(v.lengthMeters*3.28084)+' ft':null;
function enrich(list){return list.map(v=>{const c=E.canalPosition(v.lat,v.lon),moving=v.motion?.state==='moving',dir=moving?E.heading(v.motion.courseOverGround,c?.bearing):null;return {...v,canal:c,moving,dir,ahead:E.nextBridge(c?.pos,dir)};}).sort((a,b)=>(a.canal?.pos??9)-(b.canal?.pos??9));}
function whereLine(v){const zone=E.canalZone(v.canal?.pos);if(!v.moving)return (v.motion?.state==='low-reported-speed'?'Stopped ':'Reported ')+(zone||'in the harbor')+'.';const toward=v.dir==='east'?'east toward Lake Michigan':v.dir==='west'?(v.canal.pos<3?'west toward downtown':'west toward Green Bay'):'';return 'Moving'+(toward?' '+toward:'')+' at '+v.speedKnots.toFixed(1)+' knots, '+(zone||'in the harbor')+'.';}
function render(){
 const now=Date.now(),obs=payload?E.observations(payload,now):null;
 ships=obs?enrich(obs):[];if(!ships.some(v=>v.mmsi===selected))selected=null;
 const h=$('now-title'),box=$('now-ships');box.replaceChildren();
 if(state==='loading'&&!obs){h.textContent='Checking the latest ship reports';}
 else if(!obs){h.textContent='Ship reports are unavailable right now';box.append(make('p','The position feed did not answer or its reports are too old to show. Try Refresh ships on the map, or check the harbor cameras.'));}
 else if(!ships.length){h.textContent='No ships reported in the harbor right now';box.append(make('p','The latest reports show nothing between the Lake Michigan entrance and the bay west of downtown. Reception here can miss a ship, so the cameras are the quickest second check.'));}
 else{
  const m=ships.filter(v=>v.moving).length,n=ships.length;
  h.textContent=m?(m===1?'A ship is moving in the canal':m+' ships are moving in the canal')+(n>m?', '+(n-m)+' more stopped':''):(n===1?'One ship in the harbor, stopped':n+' ships in the harbor, all stopped');
  const ul=make('ul',undefined,'now-ships');
  ships.forEach((v,i)=>{const li=make('li',undefined,v.moving?'moving':'stopped');li.append(make('span',String(i+1),'num'));const d=make('div');d.append(make('strong',nameOf(v)),make('p',whereLine(v),'where'));if(v.ahead)d.append(make('p','Next bridge on its heading: '+v.ahead,'ahead'));d.append(make('p',[feet(v),'reported '+clock.format(new Date(v.seen))].filter(Boolean).join(' · '),'meta'));li.append(d);ul.append(li);});
  box.append(ul);
 }
 // Canal line
 const lane=$('canal-ships');lane.replaceChildren();let last=-99,stack=0;
 ships.forEach((v,i)=>{if(!v.canal)return;const x=xOf(v.canal.pos);stack=x-last<5?stack+1:0;last=x;const g=glyph(v,{zoom:13});const dot=make('span',undefined,'ship-dot'+(v.moving?'':' stopped')+(g?' soo-ais-symbol type-'+g.kind+(v.dir==='east'?' to-east':''):' no-glyph'));dot.style.setProperty('--x',x+'%');dot.style.setProperty('--stack',String(stack));dot.title=nameOf(v)+': '+whereLine(v);if(g){const art=make('span',undefined,'ship-glyph');art.innerHTML=g.html;dot.append(art);}dot.append(make('b',String(i+1),'ship-num'));if(v.dir)dot.append(make('i',undefined,v.dir==='west'?'e':'w'));lane.append(dot);});
 // Map and chips
 $('ais-status').textContent=obs?(ships.length?ships.length+' ship'+(ships.length===1?'':'s')+' reported':'No ships reported')+' · checked '+clock.format(new Date(payload.checkedAt)):state==='loading'?'Checking recent ship reports…':'Ship reports unavailable';
 $('ais-credit').textContent=ships.length?'Positions: '+[...new Set(ships.map(v=>v.credit))].join(' · '):'';
 const list=$('ais-vessels');list.replaceChildren();
 ships.forEach((v,i)=>{const b=make('button');b.type='button';b.setAttribute('aria-pressed',String(v.mmsi===selected));b.append(make('b',String(i+1)),document.createTextNode(nameOf(v)));b.addEventListener('click',()=>{selected=v.mmsi;render();if(map)map.setView([v.lat,v.lon],15);});const li=make('li');li.append(b);list.append(li);});
 if(map&&shipLayer){shipLayer.clearLayers();ships.forEach((v,i)=>{const sel=v.mmsi===selected,g=glyph(v,{zoom:map.getZoom(),selected:sel});const icon=g?L.divIcon({className:'live-vessel-marker map-vessel soo-ais-symbol '+g.className+(sel?' sel':''),html:'<span class="ship-glyph" aria-hidden="true">'+g.html+'</span><b class="ship-num">'+(i+1)+'</b>',iconSize:g.size,iconAnchor:g.size.map(n=>Math.round(n/2))}):L.divIcon({className:'map-ship'+(v.moving?'':' stopped')+(sel?' sel':''),html:'<span>'+(i+1)+'</span>',iconSize:[26,26],iconAnchor:[13,13]});const marker=L.marker([v.lat,v.lon],{icon,title:nameOf(v),keyboard:true,zIndexOffset:sel?1000:500});marker.addTo(shipLayer).bindTooltip((i+1)+'. '+nameOf(v)+(feet(v)?' · '+feet(v):''),{direction:'top',className:'sb-label',offset:[0,-14],permanent:sel});marker.on('click',()=>{selected=v.mmsi;render();});});}
}
async function loadShips(){if(busy)return;busy=true;const btn=$('ais-refresh');btn.disabled=true;try{const r=await fetch('/api/freighter-ais?shipWatch=1',{cache:'no-store',signal:AbortSignal.timeout(12000)});const p=await r.json();if(!r.ok||E.observations(p,Date.now())===null)throw Error('feed');payload=p;state='ok';}catch{state='failed';}finally{busy=false;btn.disabled=false;render();}}
$('ais-refresh').addEventListener('click',loadShips);
startMap();render();loadShips();
setInterval(()=>{if(!document.hidden)loadShips();},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadShips();});

// Winter fleet
const longDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
let fleetEvents=undefined,past=[];
function fleet(){
 if(fleetEvents===undefined)return;
 const t=E.fleetSummary(today,fleetEvents,past);if(!t)return;
 $('fleet-answer').textContent=t;$('ans-fleet').textContent=t;
 const ul=$('fleet-events');ul.replaceChildren(...(fleetEvents||[]).map(e=>{const li=make('li');li.append(make('strong',e.vessel.name),document.createTextNode(' '+e.kind.replaceAll('_',' ')+(e.confidence==='reported'?' (reported)':'')+' '+longDate(e.date)+' · '));const u=E.safeUrl(e.source.url);if(u)li.append(link(e.source.publisher+' ↗',u));return li;}));
}
function timeline(){
 const fig=$('fleet-timeline'),track=$('tl-track'),list=$('tl-list');if(!past.length)return;
 const pos=d=>Math.max(0,Math.min(100,E.seasonDay(d)/90*100)),marks=[],stack=new Map();
 const soo=make('i');soo.style.setProperty('--x','50%');marks.push(soo);
 const td=E.seasonDay(today);if(td!==null&&td>=0&&td<=90){const t=make('i',undefined,'today');t.style.setProperty('--x',pos(today)+'%');t.append(make('span','Today'));marks.push(t);}
 past.forEach((a,n)=>{const k=stack.get(a.date)||0;stack.set(a.date,k+1);const b=make('b',String(n+1),a.confirmed?'':'reported');b.style.setProperty('--x',pos(a.date)+'%');b.style.bottom=(-12+k*24)+'px';marks.push(b);});
 track.style.height=(36+24*(Math.max(...stack.values())-1))+'px';track.replaceChildren(...marks);
 list.replaceChildren(...past.map(a=>{const li=make('li');li.append(make('strong',a.name),document.createTextNode(' '+(a.confirmed?'arrived':'reported arriving')+' '+longDate(a.date)+' · '),link(a.publisher+' ↗',a.url));return li;}));
 fig.hidden=false;
}
async function getJson(path){const r=await fetch(path,{cache:'no-cache',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error(path);return r.json();}
getJson('/assets/freighter-layup-live-season.json').then(d=>{fleetEvents=E.localEvents(d,E.season(today));}).catch(()=>{fleetEvents=null;}).finally(fleet);
getJson('/assets/freighter-layup-history.json').then(d=>{const s=E.history(d);if(s&&s.length){past=E.arrivals(s);timeline();fleet();}}).catch(()=>{});
})();
