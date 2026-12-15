/* Published seasonal windows only. No actual opening or safety inference. */
const winterActivityDiscovery=(()=>{
 'use strict';
 function validDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const t=Date.parse(value+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value;}
 function seasonAllows(season,date){
  if(!date)return true;if(!validDate(date))return false;
  const [year,month,day]=date.split('-').map(Number),md=month*100+day;
  if(season==='fatbike')return md>=1215||md<=315;
  if(season==='snowmobile')return md>=1201||md<=331;
  if(season==='horseback'){const first=new Date(Date.UTC(year,10,1)).getUTCDay(),thanksgiving=1+(4-first+7)%7+21;return month===11&&day!==thanksgiving;}
  return !season;
 }
 function matches(card,{tag='all',activity='all',region='all',effort='all',date=''}={}){return (tag==='all'||card.tag===tag)&&(activity==='all'||String(card.activity||'').split(' ').includes(activity))&&(region==='all'||card.region===region)&&(effort==='all'||card.effort===effort)&&seasonAllows(card.season,date);}
 return {validDate,seasonAllows,matches};
})();
if(typeof module==='object'&&module.exports)module.exports=winterActivityDiscovery;
/* FIELD_GUIDE_V1 winter: progressive filters, honest regional markers, CARTO / OSM fallback */
(()=>{'use strict';
if(typeof document==='undefined')return;
/* Retain genuine credits; never substitute a photo of a different location.
   Offline/blocked originals fall back to an explicitly editorial panel, not a broken-image icon. */
function revealPhotoFallback(im){
 const fig=im.closest('.wf-photo');if(!fig||fig.dataset.mediaStatus==='fallback')return;
 fig.dataset.mediaStatus='fallback';im.hidden=true;im.setAttribute('aria-hidden','true');
 let panel=fig.querySelector('.wf-photo-unavailable');
 if(!panel){panel=document.createElement('div');panel.className='wf-photo-unavailable';
 const label=document.createElement('span');label.className='wf-photo-unavailable-kicker';label.textContent='FIELD NOTE / IMAGE UNAVAILABLE';
 const title=document.createElement('strong');title.textContent=fig.closest('.wf-story')?.querySelector('h3')?.textContent||'Michigan in winter';
 const explanation=document.createElement('span');explanation.textContent='The source photograph could not load. The access notes and official links below remain available.';
 panel.append(label,title,explanation);fig.insertBefore(panel,fig.firstChild)}
 panel.hidden=false;
}
for(const im of document.querySelectorAll('.wf-photo img')){
 let fallbackAttempted=false;
 const fail=()=>{if(!fallbackAttempted&&im.dataset.fallbackSrc){fallbackAttempted=true;im.dataset.fallbackUsed='yes';im.src=im.dataset.fallbackSrc;return;}revealPhotoFallback(im)};
 im.addEventListener('error',fail);
 if(im.complete&&im.naturalWidth===0)fail();
}const stories=[...document.querySelectorAll('.wf-story')];if(!stories.length)return;const activity=document.getElementById('wf-activity'),date=document.getElementById('wf-date'),regions=document.getElementById('wf-region'),efforts=document.getElementById('wf-effort'),chips=[...document.querySelectorAll('.wf-chip')],count=document.getElementById('wf-count'),empty=document.getElementById('wf-empty'),mapNode=document.getElementById('wf-map'),status=document.getElementById('wf-map-message');let tag='all',map=null,markers=[],tiles=null,userZoomed=false,fitOnce=false;const message=(s,kind)=>{status.textContent=s;status.dataset.state=kind||''};const shown=()=>stories.filter(c=>!c.hidden);const reset=()=>{tag='all';activity.value='all';date.value='';regions.value='all';efforts.value='all';filter()};
chips.forEach(b=>b.addEventListener('click',()=>{tag=b.dataset.tag;activity.value='all';filter()}));activity.addEventListener('change',()=>{tag='all';filter()});date.addEventListener('change',filter);regions.addEventListener('change',filter);efforts.addEventListener('change',filter);document.getElementById('wf-reset')?.addEventListener('click',reset);document.getElementById('wf-show-all')?.addEventListener('click',reset);
function filter(){for(const b of chips)b.setAttribute('aria-pressed',String(b.dataset.tag===tag));for(const c of stories)c.hidden=!winterActivityDiscovery.matches(c.dataset,{tag,activity:activity.value,date:date.value,region:regions.value,effort:efforts.value});let n=shown().length;count.textContent=n?`Showing ${n} Michigan winter ${n===1?'outing':'outings'}. ${date.value?'Published calendar rules applied; actual openings and conditions are not verified.':'Choose a date to apply published seasonal rules, or check the local source before you go.'}`:'No outings match those filters. Clear the date or change the activity, region or effort.';empty.hidden=n>0;refreshPins(false)}
function refreshPins(initial){
 if(!map||!window.L)return;
 markers.forEach(m=>map.removeLayer(m));markers=[];
 const groups=new Map();
 for(const card of shown()){const lat=Number(card.dataset.lat),lng=Number(card.dataset.lng);if(!Number.isFinite(lat)||!Number.isFinite(lng))continue;const key=lat.toFixed(5)+','+lng.toFixed(5);if(!groups.has(key))groups.set(key,{lat,lng,cards:[]});groups.get(key).cards.push(card)}
 const points=[];
 for(const group of groups.values()){
  const multi=group.cards.length>1,firstName=group.cards[0].querySelector('h3')?.textContent||'Destination';
  const root=document.createElement('div');root.className='wf-map-popup';
  const heading=document.createElement('strong');heading.textContent=multi?group.cards.length+' winter outings in this area':firstName;root.append(heading);
  const note=document.createElement('p');note.textContent='Orientation only: this marker shows a general area, not verified winter parking. Choose a field note for access details and official links.';root.append(note);
  const items=document.createElement('ul');
  for(const card of group.cards){
   const title=card.querySelector('h3')?.textContent||'Open field note';
   const item=document.createElement('li');const a=document.createElement('a');a.href='#'+card.id;a.textContent=title;
   a.addEventListener('click',ev=>{ev.preventDefault();card.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});const h=card.querySelector('h3');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}map.closePopup()});item.append(a);items.append(item)
  }
  root.append(items);
  const markerClass=multi?'wf-pin wf-pin-multi':'wf-pin';
  const icon=window.L.divIcon({className:'',html:'<span class="'+markerClass+'" aria-hidden="true">'+(multi?group.cards.length:'')+'</span>',iconSize:multi?[24,24]:[17,17],iconAnchor:multi?[12,12]:[8,8]});
  markers.push(window.L.marker([group.lat,group.lng],{title:multi?group.cards.length+' winter destinations':firstName,icon}).bindPopup(root).addTo(map));
  points.push([group.lat,group.lng]);
 }
 if(initial||(!userZoomed&&!fitOnce)){if(points.length>1)map.fitBounds(points,{padding:[23,23],maxZoom:7});else if(points.length)map.setView(points[0],7);fitOnce=true}
}
function showTiles(url,provider){if(!map)return;if(tiles)map.removeLayer(tiles);const layer=window.L.tileLayer(url,{subdomains:provider==='CARTO'?'abcd':'abc',maxZoom:18,attribution:provider==='CARTO'?'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>':'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});tiles=layer;let failed=0,loaded=0;layer.on('tileload',()=>{if(tiles!==layer)return;loaded++;if(loaded>=2)message(provider==='CARTO'?'CARTO basemap loaded. Choose a regional marker.':'OpenStreetMap fallback loaded. Choose a regional marker.',provider==='CARTO'?'ready':'fallback')});layer.on('tileerror',()=>{if(tiles!==layer)return;if(++failed>=2){if(provider==='CARTO'){message('CARTO unavailable; switching to OpenStreetMap.','fallback');showTiles('https://tile.openstreetmap.org/{z}/{x}/{y}.png','OSM')}else message('Map unavailable. Destination stories and source links remain accessible.','error')}});layer.addTo(map)}
async function connectTiles(){const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),6500);try{const r=await fetch('/api/carto-basemap-config',{credentials:'same-origin',signal:ac.signal});if(!r.ok)throw Error('config');const c=await r.json();if(c?.provider!=='CARTO'||typeof c.key!=='string'||!c.key.trim())throw Error('config');showTiles('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(c.key.trim()),'CARTO')}catch{message('Public CARTO map configuration unavailable. OpenStreetMap fallback.','fallback');showTiles('https://tile.openstreetmap.org/{z}/{x}/{y}.png','OSM')}finally{clearTimeout(timer)}}
function init(){if(!window.L){message('Interactive map unavailable; browse all experiences below.','error');return}try{mapNode.textContent='';map=window.L.map(mapNode,{scrollWheelZoom:false}).setView([44.8,-85.5],6);map.on('dragstart zoomstart',()=>{userZoomed=true});refreshPins(true);if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>map?.invalidateSize({pan:false})).observe(mapNode);requestAnimationFrame(()=>map?.invalidateSize({pan:false}));connectTiles()}catch{message('Map could not start. Every experience remains readable.','error')}}filter();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()})();

// Optional trip comparison. The source guide and its original links also
// function without scripts or if the trip planner cannot be loaded.
if(typeof document!=='undefined' && document.querySelector('main .wf-hero')){
  import('./winter-trip.js').catch(()=>{ /* retain the static guide */ });
}
