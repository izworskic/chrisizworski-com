/* Single editorial destination index; existing planner's editorial suitability rules; optional map. */
(()=>{'use strict';
const stories=[...document.querySelectorAll('.wf-story')],list=[...document.querySelectorAll('[data-base]')],filter=document.getElementById('ed-interest'),status=document.getElementById('ed-status'),disclosure=document.getElementById('ed-map-disclosure'),mapNode=document.getElementById('wf-map'),statusNode=document.getElementById('wf-map-message'),planner=window.MichiganWinterPlanner;
if(!stories.length||!filter||!planner)return;
const items=stories.map(el=>({id:el.id,region:el.dataset.region,windows:(el.dataset.window||'').split(',')}));
const byId=new Map(stories.map(el=>[el.id,el]));let selected='stop-1',matches=items.map(x=>x.id),map=null,tiles=null,markers=[];
function setStatus(msg,state){statusNode.textContent=msg;statusNode.dataset.state=state||'';}
function photoFallback(im){const fig=im.closest('.wf-photo');if(!fig||fig.dataset.mediaStatus==='fallback')return;fig.dataset.mediaStatus='fallback';im.hidden=true;im.setAttribute('aria-hidden','true');const note=document.createElement('div');note.className='ed-photo-fallback';note.textContent='Photograph unavailable. The field notes remain below.';fig.prepend(note);}
document.querySelectorAll('.wf-photo img').forEach(im=>{im.addEventListener('error',()=>photoFallback(im));if(im.complete&&!im.naturalWidth)photoFallback(im);});
function renderMarkers(){if(!map)return;markers.forEach(m=>m.remove());markers=[];const points=[];for(const id of matches){const el=byId.get(id),lat=Number(el.dataset.lat),lng=Number(el.dataset.lng);if(!Number.isFinite(lat)||!Number.isFinite(lng))continue;const a=document.createElement('a');a.href='#'+id;a.textContent=el.querySelector('h3').textContent;const m=L.marker([lat,lng],{title:a.textContent,icon:L.divIcon({className:'',html:'<span class="wf-pin"></span>',iconSize:[16,16],iconAnchor:[8,8]})}).bindPopup(a).addTo(map);m.on('click',()=>{select(id,false);writeLocation('push');});markers.push(m);points.push([lat,lng]);}map.stop();if(points.length>1)map.fitBounds(points,{padding:[20,20],maxZoom:7,animate:false});else if(points.length)map.setView(points[0],7,{animate:false});}
  function showTiles(url, provider) {
    if (!map) return;
    if (tiles) map.removeLayer(tiles);
    const layer = window.L.tileLayer(url, {
      subdomains: provider === 'CARTO' ? 'abcd' : 'abc',
      maxZoom: 18,
      attribution:
        provider === 'CARTO'
          ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
    tiles = layer;
    let failed = 0;
    let loaded = 0;
    layer.on('tileload', () => {
      if (tiles !== layer) return;
      loaded++;
      if (loaded >= 2) {
        setStatus(
          provider === 'CARTO'
            ? 'CARTO basemap loaded. Tap a regional weekend base pin.'
            : 'OpenStreetMap fallback loaded. Tap a regional weekend base pin.',
          provider === 'CARTO' ? 'ready' : 'fallback'
        );
      }
    });
    layer.on('tileerror', () => {
      if (tiles !== layer) return;
      if (++failed >= 2) {
        if (provider === 'CARTO') {
          setStatus('CARTO unavailable; switching to OpenStreetMap.', 'fallback');
          showTiles('https://tile.openstreetmap.org/{z}/{x}/{y}.png', 'OSM');
        } else {
          setStatus('Map tiles unavailable. All 12 weekend base towns and tool links remain readable.', 'error');
        }
      }
    });
    layer.addTo(map);
  }

  async function connectTiles() {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 6500);
    try {
      const r = await fetch('/api/carto-basemap-config', { credentials: 'same-origin', signal: ac.signal });
      if (!r.ok) throw Error('config');
      const c = await r.json();
      if (c?.provider !== 'CARTO' || typeof c.key !== 'string' || !c.key.trim()) throw Error('config');
      showTiles(
        'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=' +
          encodeURIComponent(c.key.trim()),
        'CARTO'
      );
    } catch {
      setStatus('Public CARTO map configuration unavailable. OpenStreetMap fallback active.', 'fallback');
      showTiles('https://tile.openstreetmap.org/{z}/{x}/{y}.png', 'OSM');
    } finally {
      clearTimeout(timer);
    }
  }


function select(id,focus=false){if(!byId.has(id))return;selected=id;if(!matches.includes(id)){filter.value='all';matches=items.map(x=>x.id);}for(const el of stories)el.hidden=el.id!==selected;for(const li of list){li.hidden=!matches.includes(li.dataset.base);const a=li.querySelector('a');if(li.dataset.base===selected)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');}const plan=document.getElementById('ed-interest-plan'),idea=filter.value==='all'?null:planner.activityPlan(filter.value,id);plan.hidden=!idea;plan.textContent=idea?'For your chosen activity: '+idea:'';status.textContent=matches.length+' destinations · '+list.find(li=>li.dataset.base===id).querySelector('span').firstChild.textContent.trim();if(focus){const heading=byId.get(id).querySelector('h3');heading.tabIndex=-1;heading.focus({preventScroll:true});byId.get(id).scrollIntoView({block:'start',behavior:'auto'});} }
function openFragment(hash,focus=false){const id=hash.replace(/^#/,'');if(byId.has(id)){select(id,focus);renderMarkers();return true;}const target=document.getElementById(id);if(target){const group=target.closest('details');if(group)group.open=true;}return false;}
function matchingIds(kind){return kind==='all'?items.map(x=>x.id):planner.shortlist(items,{kind,when:'all'}).map(x=>x.id);}
function writeLocation(mode){const url=new URL(location.href);url.hash=selected;if(filter.value==='all')url.searchParams.delete('interest');else url.searchParams.set('interest',filter.value);if(url.href!==location.href)history[mode==='push'?'pushState':'replaceState'](null,'',url);}
function restoreLocation(focus=false){const url=new URL(location.href),kind=url.searchParams.get('interest')||'all';filter.value=[...filter.options].some(o=>o.value===kind)?kind:'all';matches=matchingIds(filter.value);const id=url.hash.slice(1);if(byId.has(id)){select(id,focus);writeLocation('replace');renderMarkers();}else{select(matches.includes(selected)?selected:matches[0]);openFragment(url.hash);renderMarkers();}}
document.getElementById('ed-filter').hidden=false;
filter.addEventListener('change',()=>{matches=matchingIds(filter.value);if(matches.length){select(matches.includes(selected)?selected:matches[0]);writeLocation('push');renderMarkers();}});
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const hash=a.getAttribute('href');if(byId.has(hash.slice(1))){e.preventDefault();select(hash.slice(1),true);writeLocation('push');renderMarkers();}else openFragment(hash);});
window.addEventListener('popstate',()=>restoreLocation(true));
window.addEventListener('hashchange',()=>restoreLocation(true));
restoreLocation();
disclosure.addEventListener('toggle',()=>{if(!disclosure.open)return;if(map){map.invalidateSize({pan:false});renderMarkers();return;}if(!window.L){setStatus('Map unavailable. Choose a destination from the list.','error');return;}try{mapNode.textContent='';map=L.map(mapNode,{scrollWheelZoom:false}).setView([44.8,-85.5],6);renderMarkers();connectTiles();}catch{setStatus('Map unavailable. Choose a destination from the list.','error');}});
})();
