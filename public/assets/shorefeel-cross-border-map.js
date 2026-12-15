(function(){
 'use strict';
 const $=id=>document.getElementById(id),host=$('gl-explorer'),legacy=$('legacy-explorer');
 if(!host||!legacy)return;
 const geometry=window.ShoreMapGeometry;
 const STATES={MI:'Michigan',WI:'Wisconsin',MN:'Minnesota',IL:'Illinois',IN:'Indiana',OH:'Ohio',PA:'Pennsylvania',NY:'New York',ON:'Ontario'};
 const BATCH=4,MAX_VIEW=24,LIST_PAGE=24;
 let beaches=[],matching=[],byKey=new Map(),lake='All',region='All',query='',selected=null,group=null,limit=LIST_PAGE,units='F',map=null,layer=null,pins=new Map(),viewportRequest=null,detailRequest=null,detailRow=null,viewTimer=null,searchTimer=null,tileLoaded=false,tileErrors=0;
 const pageParams=new URLSearchParams(location.search),requestedFixture=pageParams.get('fixtureDate')==='2026-07-15T12:30:00Z'?pageParams.get('fixtureDate'):null;
 let fixtureTime=null;
 const cache=new Map(),now=()=>fixtureTime===null?Date.now():fixtureTime;
 const apiUrl=params=>{const q=new URLSearchParams(params);if(requestedFixture)q.set('fixtureDate',requestedFixture);return '/api/shorefeel-us?'+q.toString();};
 function acceptFixture(packet){
  const active=!!(requestedFixture&&packet?.fixture?.dateTime===requestedFixture);
  if(requestedFixture){$('gl-qualifications').hidden=!active;$('gl-live-qualifications').hidden=active;}
  if(active)fixtureTime=Date.parse(requestedFixture);
  if(typeof packet?.season?.active==='boolean'){
   const notice=$('gl-season-status');notice.hidden=packet.season.active;
   notice.textContent=packet.season.active?'':'Season paused · Scores N/A — Live weather remains available.';
  }
 }
 const text=(id,value)=>{$(id).textContent=value;};
 const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const label=b=>[b.town||b.county&&b.county+' County',STATES[b.region],b.lake?'Lake '+b.lake:'Lake not classified'].filter(Boolean).join(' · ');
 const fmt=f=>Number.isFinite(f)?Math.round(units==='F'?f:(f-32)*5/9)+'°'+units:'Unavailable';
 const lakeName=value=>{const v=String(value||'').toLowerCase();if(v.includes('superior'))return 'Lake Superior';if(/michigan|green bay|grand traverse bay|little traverse bay|sturgeon bay/.test(v))return 'Lake Michigan';if(/huron|saginaw bay|georgian bay|thunder bay|north channel/.test(v))return 'Lake Huron';if(/erie|maumee bay|sandusky bay|presque isle bay/.test(v))return 'Lake Erie';if(/ontario|bay of quinte|hamilton harbour|toronto harbour|presqu.?ile bay/.test(v))return 'Lake Ontario';return null;};
 function waterSummary(row,beach){
  if(!row)return 'Forecast not loaded; water and swim status not assessed.';
  const w=row.water,analysis=Date.parse(w?.analysisAt||''),age=(now()-analysis)/3600000,expected=lakeName(beach.lake);
  const valid=w?.kind==='satellite'&&w.dataset==='GLSEA_ACSPO_GCS'&&w.waterbodyVerified===true&&
   w.observationAt===null&&w.observationTimeAvailable===false&&expected&&lakeName(w.waterbody)===expected&&
   Number.isFinite(w.tempF)&&w.tempF>=28.4&&w.tempF<=96.8&&Number.isFinite(w.distanceKm)&&w.distanceKm>=0&&w.distanceKm<=4&&
   Number.isFinite(analysis)&&age>=0&&age<=36&&Number.isFinite(w.sampleLat)&&Number.isFinite(w.sampleLon);
  if(valid){
   if(row.fixture||w.fixture)return 'Fixture water context '+fmt(w.tempF)+' · '+w.distanceKm.toFixed(1)+' km';
   return 'NOAA GLSEA daily nearshore context '+fmt(w.tempF)+' · '+w.distanceKm.toFixed(1)+' km. Offshore context, not a beach-water reading. Swim status not assessed.';
  }
  if(row.fixture)return 'No qualified water context';
  return 'No qualified beach-water reading; swim status is not assessed. No whole-lake average is substituted. Check official advisories and posted signs.';
 }
 const time=(iso,timezone)=>Number.isFinite(Date.parse(iso))?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',...(timezone?{timeZone:timezone}:{})}).format(new Date(iso)):'Unavailable';
 function link(id,href,caption){const a=$(id);a.hidden=!href;if(href){a.href=href;a.textContent=caption;}else a.removeAttribute('href');}
 function fresh(id){
  const item=cache.get(id);
  if(!item||item.until<=now())return null;
  if(['forecast-based','upcoming'].includes(item.row.status)&&geometry.temperature(item.row,now())===null)return null;
  return item.row;
 }
 function remember(row){
  if(!byKey.has(row?.id)||!['forecast-based','upcoming','unavailable'].includes(row.status))return;
  const expiry=Date.parse(row.validUntil);
  cache.set(row.id,{row,until:Math.min(now()+(row.status==='unavailable'?45000:120000),Number.isFinite(expiry)?expiry:Infinity)});
 }
 function refreshPins(){
  for(const [id,marker] of pins){
   const el=marker.getElement(),node=el?.querySelector('.gl-temperature');if(!node)continue;
   const row=fresh(id),value=geometry.temperature(row,now());
   node.textContent=value!==null?fmt(value):row?'—':'•';
   node.classList.toggle('has-value',value!==null);node.classList.toggle('no-value',!!row&&value===null);
   const caption=byKey.get(id).name+(value===null?row?', no current forecast':', forecast not loaded':', ShoreFeel '+fmt(value));
   el.setAttribute('aria-label',caption);el.title=caption;
  }
 }
 function clearDetail(){
  if(detailRequest)detailRequest.abort();
  selected=null;detailRow=null;plannerRevision++;host.querySelector('.gl-workspace').classList.remove('has-selection');$('gl-detail').hidden=true;$('gl-select-hint').hidden=false;
  const u=new URL(location.href);u.searchParams.delete('id');u.searchParams.delete('beach');history.replaceState(null,'',u);
 }
 let plannerRevision=0;
 function renderDetail(row){
  const revision=++plannerRevision,target=$('gl-forecast-mount');
  if(!target)return;
  const selectedAt=target.querySelector('select')?.value||null;
  import('/assets/shorefeel-day-planner.mjs?v=20261210-evs10').then(m=>{
   if(revision!==plannerRevision||!selected)return;
   m.mountInto(target,row||{status:'loading',provider:(selected?.country==='CA'||selected?.country==='Canada')?'ECCC':'NWS',reason:'Checking the source-dated hourly forecast.'},{unit:units,selectedAt,compact:true,now:now(),consolidatedQualifications:!!row?.fixture});
  }).catch(()=>{
   if(revision===plannerRevision){target.replaceChildren();const p=document.createElement('p');p.textContent='The hourly forecast panel could not be loaded. Official beach and advisory links remain available.';target.append(p);}
  });
 }
 async function select(b,focusMap=false,userAction=false){
  if(!b)return;
  if(detailRequest)detailRequest.abort();
  selected=b;detailRow=null;query=b.name;$('gl-search').value=b.name;host.querySelector('.gl-workspace').classList.add('has-selection');$('gl-detail').hidden=false;$('gl-select-hint').hidden=true;
  text('gl-name',b.name);text('gl-place',label(b));text('gl-story',b.story||'Check the wind and nearby forecast before heading to the shore.');
  $('gl-alert').hidden=!b.accessAlert;text('gl-alert',b.accessAlert||'');
  link('gl-guide',b.guide,b.guide?.includes('?beach=')?'Share beach location':'Read the beach guide');
  link('gl-official',b.officialUrl,'Official beach information');
  link('gl-advisory',b.advisoryUrl,b.advisoryName||'Official beach advisories');
  link('gl-directions','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(b.name+', '+(b.town||b.county||'')+' '+STATES[b.region]),'Find on Google Maps');
  $('gl-forecast-mount').replaceChildren();renderDetail(null);renderList();
  if(map&&focusMap)map.setView([b.lat,b.lon],Math.max(12,map.getZoom()),{animate:false});
  draw();
  if(userAction){$('gl-name').focus({preventScroll:true});if(matchMedia('(max-width:760px)').matches){requestAnimationFrame(()=>{if(selected?.id===b.id)$('gl-name').scrollIntoView({block:'start',behavior:'instant'});});}}
  const u=new URL(location.href);u.searchParams.set('id',b.id);u.searchParams.delete('beach');history.replaceState(null,'',u);
  const controller=new AbortController();detailRequest=controller;
  try{
   const response=await fetch(apiUrl({id:b.id}),{signal:controller.signal});
   if(!response.ok)throw Error('Forecast unavailable');
   const body=await response.json();acceptFixture(body);
   const row=body.results?.find(x=>x.id===b.id);
   if(controller.signal.aborted||selected?.id!==b.id)return;
   if(body.version!=='shorefeel-2.0'||!row)throw Error('Forecast unavailable');
   detailRow=row;remember(row);renderList();renderDetail(row);refreshPins();
  }catch(e){if(controller.signal.aborted||selected?.id!==b.id)return;detailRow={id:b.id,status:'unavailable',reason:'The forecast could not be retrieved. Official beach information remains available.'};renderDetail(detailRow);}
 }
 function renderList(){
  const rows=group||matching,target=$('gl-results');target.replaceChildren();
  text('gl-count',rows.length+' beach '+(rows.length===1?'record':'records')+(group?' in this group':' matching'));
  $('gl-clear-group').hidden=!group;$('gl-more').hidden=rows.length<=limit;$('gl-no-match').hidden=rows.length!==0;
  for(const b of rows.slice(0,limit)){
   const li=document.createElement('li'),btn=document.createElement('button'),title=document.createElement('strong'),sub=document.createElement('span'),water=document.createElement('span');
   btn.type='button';btn.dataset.id=b.id;btn.setAttribute('aria-pressed',String(selected?.id===b.id));
   title.textContent=b.name;sub.textContent=label(b);water.className='gl-result-water';water.textContent=waterSummary(fresh(b.id),b);
   btn.append(title,sub,water);btn.addEventListener('click',()=>select(b,true,true));li.append(btn);target.append(li);
  }
 }
 function fit(rows){
  if(!map||!rows.length)return;
  map.fitBounds(window.L.latLngBounds(rows.map(b=>[b.lat,b.lon])),{padding:[38,38],maxZoom:12,animate:false});
 }
 function filters(){
  group=null;limit=LIST_PAGE;const words=norm(query).split(' ').filter(Boolean);
  matching=beaches.filter(b=>{
   if(lake!=='All'&&b.lake!==lake||region!=='All'&&(region==='CA'?b.country!=='CA':region==='MI'?b.region!=='MI':b.country!=='US'))return false;
   const hay=norm([b.name,b.town,b.county,b.area,STATES[b.region],b.region,b.country,b.country==='CA'?'Canada':'United States',b.lake?'Lake '+b.lake:'',...b.aliases,...b.refs.map(r=>r.key+' '+r.forecast.key)].join(' '));
   return words.every(w=>hay.includes(w));
  });
  if(selected&&!matching.some(b=>b.id===selected.id))clearDetail();
  renderList();fit(matching);draw();schedule();
 }
 function draw(){
  if(!map||!layer)return;
  layer.clearLayers();pins.clear();
  const bounds=map.getBounds().pad(.06);
  const points=matching.filter(b=>bounds.contains([b.lat,b.lon])).map(b=>{const p=map.latLngToContainerPoint([b.lat,b.lon]);return {x:p.x,y:p.y,b};});
  const groups=geometry.cluster(points);let represented=0;
  for(const g of groups){
   const members=g.members.map(p=>p.b),b=g.anchor.b,count=members.length;represented+=count;
   const icon=window.L.divIcon({className:'gl-map-icon',html:count>1?'<span class="gl-cluster">'+count+'</span>':'<span class="gl-temperature">•</span>',iconSize:[54,38],iconAnchor:[27,19]});
   const marker=window.L.marker([b.lat,b.lon],{icon,title:count>1?count+' beaches. Zoom in or choose from group.':b.name,keyboard:true}).addTo(layer);
   const el=marker.getElement();if(el&&members.some(x=>x.id===selected?.id))el.classList.add('gl-selected');
   if(count===1){pins.set(b.id,marker);marker.on('click',()=>select(b,false,true));}
   else marker.on('click',()=>{
    group=members;limit=LIST_PAGE;renderList();
    if(map.getZoom()<16){
     const before=map.getZoom(),box=window.L.latLngBounds(members.map(x=>[x.lat,x.lon]));
     map.fitBounds(box,{padding:[42,42],maxZoom:16,animate:false});
     if(map.getZoom()<=before)map.setView([b.lat,b.lon],Math.min(16,before+2),{animate:false});
    }
    if(map.getZoom()>=16)$('gl-list-heading').scrollIntoView({block:'nearest'});
   });
  }
  $('gl-map').dataset.represented=String(represented);refreshPins();
  text('gl-map-status',represented+' beach records in view · numbered circles are groups');
  $('gl-load-more').hidden=!pendingIds().length;
 }
 function pendingIds(){
  if(!map||map.getZoom()<8)return [];
  const bounds=map.getBounds(),center=map.getCenter();
  return [...pins.keys()].filter(id=>!fresh(id)&&bounds.contains([byKey.get(id).lat,byKey.get(id).lon])).sort((a,b)=>{
   const x=byKey.get(a),y=byKey.get(b);return center.distanceTo([x.lat,x.lon])-center.distanceTo([y.lat,y.lon]);
  });
 }
 async function loadVisible(){
  if(!map)return;
  if(viewportRequest)viewportRequest.abort();
  const ids=pendingIds().slice(0,MAX_VIEW);
  if(!ids.length){$('gl-load-more').hidden=true;return;}
  const controller=new AbortController();viewportRequest=controller;
  $('gl-load-more').disabled=true;text('gl-temperature-status','Loading forecasts for visible beaches…');
  for(let i=0;i<ids.length&&!controller.signal.aborted;i+=BATCH){
   const batch=ids.slice(i,i+BATCH);
   try{
    const r=await fetch(apiUrl({ids:batch.join(',')}),{signal:controller.signal});
    if(!r.ok)throw Error('Forecast unavailable');
    const body=await r.json();acceptFixture(body);if(controller.signal.aborted)return;
    if(body.version!=='shorefeel-2.0'||!Array.isArray(body.results))throw Error('Forecast unavailable');
    for(const row of body.results)if(batch.includes(row.id))remember(row);
   }catch(e){if(controller.signal.aborted)return;for(const id of batch)remember({id,status:'unavailable'});}
   refreshPins();renderList();
  }
  if(controller.signal.aborted)return;
  $('gl-load-more').disabled=false;$('gl-load-more').hidden=!pendingIds().length;
  text('gl-temperature-status','Temperatures appear as forecasts arrive. A dash means no current forecast was verified.');
 }
 function schedule(){
  if(viewportRequest)viewportRequest.abort();$('gl-load-more').disabled=false;clearTimeout(viewTimer);viewTimer=setTimeout(loadVisible,220);
 }
 function initMap(){
  if(!window.L||!geometry){$('gl-map-shell').hidden=true;text('gl-map-status','Map unavailable. Search and select a beach from the list.');return;}
  try{
   const surface=$('gl-map'),keepPinch=event=>{if(event.touches?.length>1&&event.cancelable)event.preventDefault();};
   surface.addEventListener('touchstart',keepPinch,{passive:false,capture:true});
   surface.addEventListener('touchmove',keepPinch,{passive:false,capture:true});
   map=window.L.map(surface,{scrollWheelZoom:false,touchZoom:true,dragging:true,zoomControl:true,maxZoom:16,zoomAnimation:false}).setView([44.8,-84.8],5);
   const tiles=window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:16,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});
   tiles.on('tileload',()=>{tileLoaded=true;tileErrors=0;$('gl-tile-note').hidden=true;});
   tiles.on('tileerror',()=>{if(++tileErrors>=3&&!tileLoaded)$('gl-tile-note').hidden=false;});
   tiles.addTo(map);layer=window.L.layerGroup().addTo(map);
   map.on('movestart zoomstart',()=>{if(viewportRequest)viewportRequest.abort();clearTimeout(viewTimer);});
   map.on('moveend zoomend resize',()=>{draw();schedule();});
   setTimeout(()=>{if(!tileLoaded)$('gl-tile-note').hidden=false;},8000);
   fit(matching);draw();schedule();
  }catch(e){if(map)map.remove();map=null;layer=null;$('gl-map-shell').hidden=true;text('gl-map-status','Map unavailable. Search and select a beach from the list.');}
 }
 function setUnits(value){
  units=value;for(const b of host.querySelectorAll('[data-units]'))b.setAttribute('aria-pressed',String(b.dataset.units===units));
  refreshPins();if(selected)renderDetail(detailRow);
 }
 async function start(){
  host.hidden=false;legacy.hidden=true;document.body.classList.add('gl-active');
  try{
   if(!geometry)throw Error('Map helpers unavailable');
   const res=await fetch('/assets/great-lakes-beach-registry.json');if(!res.ok)throw Error('Catalog unavailable');
   const data=await res.json();
   if(data.version!==1||!Array.isArray(data.beaches)||data.beaches.length<50||data.beaches.length>5000)throw Error('Catalog unavailable');
   beaches=data.beaches.filter(b=>typeof b.id==='string'&&typeof b.name==='string'&&Number.isFinite(b.lat)&&Number.isFinite(b.lon)&&Array.isArray(b.refs)&&Array.isArray(b.aliases));
   if(beaches.length!==data.beaches.length)throw Error('Invalid catalog');
   for(const b of beaches){byKey.set(b.id,b);for(const ref of b.refs){byKey.set(ref.key,b);byKey.set(ref.forecast.key,b);}}
   matching=beaches;
   text('gl-coverage',beaches.length.toLocaleString('en-US')+' beach records across eight U.S. states and Ontario. Coverage is not exhaustive.');
   $('gl-search').disabled=false;renderList();initMap();
   $('gl-search').addEventListener('input',e=>{clearTimeout(searchTimer);query=e.target.value;searchTimer=setTimeout(filters,160);});
   host.querySelectorAll('[data-gl-lake]').forEach(btn=>btn.addEventListener('click',()=>{
    lake=btn.dataset.glLake;host.querySelectorAll('[data-gl-lake]').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));filters();
   }));
   $('gl-region').addEventListener('change',e=>{region=e.target.value;filters();});
   host.querySelectorAll('[data-units]').forEach(btn=>btn.addEventListener('click',()=>setUnits(btn.dataset.units)));
   $('gl-more').addEventListener('click',()=>{limit+=LIST_PAGE;renderList();});
   $('gl-clear-group').addEventListener('click',()=>{group=null;limit=LIST_PAGE;renderList();});
   $('gl-load-more').addEventListener('click',loadVisible);
   const q=new URLSearchParams(location.search),b=byKey.get(q.get('id')||q.get('beach'));if(b)select(b,true);
   setInterval(()=>{refreshPins();if(selected&&detailRow)renderDetail(detailRow);if(map)$('gl-load-more').hidden=!pendingIds().length;},30000);
  }catch(e){
   if(map){try{map.remove();}catch{}}
   host.hidden=true;legacy.hidden=false;document.body.classList.remove('gl-active');
   if(typeof window.startLegacyShoreFeel==='function')window.startLegacyShoreFeel();
  }
 }
 start();
})();
