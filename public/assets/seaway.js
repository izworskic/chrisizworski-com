/* Seaway ship watch: recent observations, verified places, and educational models. */
(()=>{
  'use strict';
  const D=window.SeawayReference,C=window.SeawayCore,Icons=window.SeawayVesselIcons,$=id=>document.getElementById(id);
  if(!D||!C)return;
  const regionById=new Map(D.regions.map(r=>[r.id,r])),lockById=new Map(D.locks.map(l=>[l.id,l])),viewById=new Map(D.viewpoints.map(v=>[v.id,v]));
  const cache=new Map(),errors=new Set(),markers=new Map(),clusterMarkers=new Map(),clusterGroups=new Map(),lockMarkers=new Map(),viewMarkers=new Map(),lockGroups=new Map();
  const cameraById=new Map((D.cameras||[]).map(c=>[c.id,c]));
  let selectedCamera=D.cameras?.[0]?.id,cameraPlayer=null;
  let region=document.body.dataset.defaultRegion||'all',selectedLock='eisenhower',selectedView='eisenhower-center',selectedShip=null;
  let watchLock=null, lastReadingKey=null;
  let map=null,shipsLayer=null,requestId=0,loading=true,location=null,playing=false,frameId=null,lastFrame=null,progress=0;
  const svgNS='http://www.w3.org/2000/svg',reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const focusable='a[href],button,[tabindex]';
  function focusIndex(root){return [...root.querySelectorAll(focusable)].indexOf(document.activeElement);}
  function restoreFocus(root,index){if(index>=0&&!root.contains(document.activeElement))root.querySelectorAll(focusable)[index]?.focus({preventScroll:true});}
  function el(tag,value,cls){const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n;}
  function a(label,url){const n=el('a',label);n.href=url;n.target='_blank';n.rel='noopener noreferrer';return n;}
  function svg(tag,attrs={},value){const n=document.createElementNS(svgNS,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);if(value!==undefined)n.textContent=value;return n;}
  function track(action,label){if(typeof window.gtag==='function'){const params={action,label,page:document.body.dataset.seawayPage};window.gtag('event','seaway_interaction',params);const named={select_ship:'seaway_ship_selected',select_region:'seaway_region_changed',next_chapter:'seaway_next_chapter_opened',official_schedule_opened:'seaway_official_schedule_opened',directions_opened:'seaway_directions_opened',next_corridor_opened:'seaway_next_corridor_opened'}[action];if(named)window.gtag('event',named,{page_family:'seaway',detail:label});}}
  const follow=window.SeawayFollow?.mount({
    document,root:$('followFreighter'),reference:D,
    onExploreRegion:id=>{clearFollowing();setRegion(id,true);showShipWatch();},
    onExploreLock:id=>{chooseLock(id,true);$('lock-lab')?.scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth',block:'start'});},
    onExploreView:id=>chooseView(id,true),
    onInspectAll:id=>{if(!/^\d{9}$/.test(id))return;$('shipSearch').value=id;
      if(region==='all'){selectedShip=null;clearFollowing();applyShipFilters();void loadReports();}
      else setRegion('all',true);
      showShipWatch();
    },
    onTrack:action=>track(action,'selected-ship')
  });
  function clearFollowing(){
    follow?.clear();
    const jump=$('followSelectedShip');if(jump)jump.hidden=true;
  }
  function showFollowing(){
    const target=$('followFreighter');if(!target||target.hidden)return;
    target.scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth',block:'start'});
    target.querySelector('h2')?.focus({preventScroll:true});
    track('follow_open','selected-ship');
  }
  const time=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}):'time unavailable';};
  const age=value=>{const mins=Math.max(0,Math.floor((Date.now()-Date.parse(value))/60000));return mins<1?'less than a minute ago':mins+' min ago';};
  // AIS dimensions remain meters internally; only vessel-card and popup labels use feet.
  const displayFeet=meters=>Number.isFinite(meters)&&meters>0?Math.round(meters*3.280839895).toLocaleString('en-US')+' ft':null;
  const directions=v=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(v.directionsQuery);
  function readURL(){
    const p=new URL(locationHref()).searchParams;
    const r=p.get('region');region=r==='all'||regionById.has(r)?r:document.body.dataset.defaultRegion||'all';
    // The model may have a default lock even while the map covers the whole river.
    const requested=lockById.get(p.get('lock'))||(!r&&!p.has('lock')&&document.body.dataset.seawayPage==='eisenhower-lock'?lockById.get('eisenhower'):null);
    if(requested&&!r)region=requested.region;
    watchLock=requested?.region===region?requested:null;
    selectedLock=watchLock?.id||'eisenhower';
    selectedView=watchLock?.viewpoint||(viewById.has(p.get('view'))?p.get('view'):'eisenhower-center');
    selectedShip=/^\d{9}$/.test(p.get('vessel')||'')?p.get('vessel'):null;
    selectedCamera=cameraById.has(p.get('camera'))?p.get('camera'):D.cameras?.[0]?.id;
    cameraPlayer?.select(selectedCamera,{notify:false});
    $('regionSelect').value=region;$('viewingSide').value=['US','CA','all'].includes(p.get('side'))?p.get('side'):'all';
    const side=$('viewingSide').value;if(side!=='all'&&viewById.get(selectedView).country!==side)selectedView=D.viewpoints.find(v=>v.country===side)?.id||selectedView;
  }
  function locationHref(){return window.location.href;}
  function writeURL(push=false){
    const url=new URL(locationHref());url.searchParams.set('region',region);if(watchLock)url.searchParams.set('lock',watchLock.id);else url.searchParams.delete('lock');url.searchParams.set('view',selectedView);
    if(selectedShip)url.searchParams.set('vessel',selectedShip);else url.searchParams.delete('vessel');
    if(selectedCamera)url.searchParams.set('camera',selectedCamera);
    url.searchParams.set('side',$('viewingSide').value);
    if(url.href!==locationHref())window.history[push?'pushState':'replaceState'](null,'',url);
  }
  function data(scope=region){
    const local=cache.get(scope),wide=cache.get('all');
    if(!local)return wide||null;if(!wide||scope==='all'||wide.regions?.some(r=>r.id===scope&&r.state==='unavailable'))return local;
    return Date.parse(local.checkedAt)>=Date.parse(wide.checkedAt)?local:wide;
  }
  function reports(){return C.visible(data()?.vessels||[],region,$('shipSearch').value,$('vesselKind').value);}
  function reportFor(id){return C.visible(data()?.vessels||[],region).find(v=>v.mmsi===id);}
  function shipSVG(){return '<svg viewBox="0 0 72 32" aria-hidden="true" focusable="false"><path class="ship-hull" d="M3 19h5l3 5h47l9-6 3-4h-8l-7 4H20z"/><path class="ship-house" d="M8 19V10h12v9z"/><rect class="ship-stack" x="11" y="5" width="4" height="5" rx="1"/><rect class="ship-window" x="10" y="12" width="3" height="2"/><rect class="ship-window" x="15" y="12" width="3" height="2"/><rect class="ship-hatch" x="24" y="15" width="8" height="4" rx="1"/><rect class="ship-hatch" x="34" y="15" width="8" height="4" rx="1"/><rect class="ship-hatch" x="44" y="15" width="8" height="4" rx="1"/></svg>';}
  function appendJourneyContext(panel,v){
    const ctx=C.journeyContext(v,D.regions,region);
    const block=el('section',undefined,'ship-journey-context');
    block.append(el('strong',ctx.id?'Observed river chapter · '+ctx.name:'Observed vessel · corridor chapter uncertain'));
    block.append(el('p','AIS position: '+time(v.seen)+'. '+ctx.meaning));
    const segments=el('div',undefined,'journey-directions');
    if(ctx.downbound)segments.append(el('span','Toward Montreal · '+ctx.downbound.name));
    if(ctx.upbound)segments.append(el('span','Toward Lake Ontario · '+ctx.upbound.name));
    if(segments.children.length)block.append(segments);
    block.append(el('p','These are geographic reference directions, not a confirmed course, next lock, itinerary or ETA. Use the official lock order for operational information.','fine'));
    if(ctx.id){
      const chapter=el('button','Explore this river chapter →','button secondary');
      chapter.type='button';
      chapter.addEventListener('click',()=>{setRegion(ctx.id,true);showShipWatch();track('next_chapter',ctx.id);});
      block.append(chapter);
    }
    panel.append(block);
  }
  function renderJourney(){
    const links=[...document.querySelectorAll('[data-journey-region]')];
    if(!links.length)return;
    for(const link of links){
      const id=link.dataset.journeyRegion;
      const snapshot=data(id),record=snapshot?.regions?.find(x=>x.id===id);
      const count=C.visible(snapshot?.vessels||[],id).length,output=link.querySelector('[data-region-count]');
      link.classList.toggle('is-current',region===id);
      if(region===id)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
      if(!output)continue;
      output.textContent=!snapshot?'Check recent reports →':errors.has(id)||record?.state==='unavailable'?'Receiver unavailable · view sources →':record?.state==='partial'?count+' recent reports · partial coverage →':count?count+' recently reported vessel'+(count===1?'':'s')+' →':'No recent reports · coverage unverified →';
    }
  }
  function shipDetail(v){
    const div=el('div');div.dataset.shipMmsi=String(v.mmsi);div.dataset.shipSeen=String(v.seen);
    div.append(el('h3',v.name||'AIS vessel '+v.mmsi),el('p',C.motion(v)+' · '+C.direction(v)),el('p','Reported '+time(v.seen)+' · '+age(v.seen)));
    if(displayFeet(v.lengthMeters))div.append(el('p','Reported length '+displayFeet(v.lengthMeters)+(displayFeet(v.beamMeters)?' · beam '+displayFeet(v.beamMeters):'')));
    return div;
  }
  let updateBoard;
  function updateLockWatch(){
    updateBoard?.(watchLock);
    const change=$('viewingChange');
    if(change){
      const spot=viewById.get(selectedView);
      change.hidden=!watchLock||!spot||spot.lock===watchLock.id;
      if(!change.hidden)change.textContent='You selected '+watchLock.shortName+'. This viewpoint is at a different lock, '+lockById.get(spot.lock).shortName+'.';
    }
    const strip=$('lockStrip');
    if(!strip)return;
    const lock=watchLock, key=lock?.id||(region==='all'?'all':'region-'+region);
    const title=$('watch-title'), reading=$('lockReading'), actions=$('lockActions');
    const queue=$('lockQueue'), index=$('orderChoices');
    if(lastReadingKey!==key){
      lastReadingKey=key;
      for(const button of document.querySelectorAll('[data-watch-lock]')){
        button.setAttribute('aria-pressed',String(button.dataset.watchLock===key));
      }
      index.open=false;
      index.hidden=Boolean(lock);
      queue.hidden=!lock;
      actions.replaceChildren();
      if(lock){
        queue.href=C.orderLink(D.officialQueue,lock);
        queue.textContent=lock.shortName+' order of turn ↗';
        title.textContent=lock.shortName+' Lock · '+(lock.country==='US'?'New York':lock.number<5?'Quebec':'Ontario');
        if(lock.country==='US'){
          const call=el('a','Call for projected times');
          call.href='tel:+13157692422';actions.append(call);
        }
        const view=viewById.get(lock.viewpoint);
        if(view){
          const visit=el('a',view.name+' →');
          visit.href='#viewing-plan';
          visit.addEventListener('click',event=>{
            event.preventDefault();
            chooseView(view.id,true);
            $('viewingSide').focus({preventScroll:true});
          });
          actions.append(visit);
        }else if(lock.id==='snell'){
          const visit=el('a','Watch at Eisenhower →');visit.href='/eisenhower-lock/';actions.append(visit);
        }
      }else{
        if(region!=='all')title.textContent=regionById.get(region).name;
        reading.textContent=region==='thousand-islands'?'There are no locks on this stretch. Check the riverbank passage estimates.':'Pick a lock for nearby ships and its official queue.';
        if(region==='thousand-islands'){
          const river=el('a','Boldt Castle & Clayton passage times →');river.href='/thousand-islands-ships/';actions.append(river);
        }
      }
    }
    if(!lock){
      if(region==='all'){
        const matches=reports();
        const cargo=matches.filter(v=>v.shipType>=70&&v.shipType<90).length;
        const headline=cargo?(cargo===1?'1 cargo ship or tanker reported':cargo+' cargo ships and tankers reported'):'Which ship goes through next?';
        if(title.textContent!==headline)title.textContent=headline;
      }
      return;
    }
    const d=data(), row=d?.regions?.find(r=>r.id===region);
    const unavailable=errors.has(region)||row?.state==='unavailable'||(!loading&&!row);
    const filtered=Boolean($('shipSearch').value.trim()||$('vesselKind').value!=='all');
    const {count,closest}=C.lockWatch(lock,reports());
    let text;
    if(closest){
      const {v,km}=closest;
      const distance=km<0.1?'under 0.1 km':km.toFixed(1)+' km';
      text=(unavailable?'Saved report · ':'')+(v.name||v.mmsi)+' was '+distance+' from the lock '+age(v.seen)+'. ';
      if(count>1)text+=count+(filtered?' matching':'')+' reports within 5 km. ';
      text+='Check the queue for who goes next.';
    }else if(loading)text='Checking for ship reports within 5 km…';
    else if(unavailable)text='Local reports are unavailable. Use the official order of turn to check traffic.';
    else if(filtered)text='No matches within 5 km. Clear the ship filters to check all vessels.';
    else if(d?.vessels?.some(v=>v.regionIds?.includes(region)&&Date.now()-Date.parse(v.seen)>1800000&&C.distance(v,lock)<=5))text='Nearby reports are over 30 minutes old. Check the official queue.';
    else text='No reports within 5 km in the last 30 minutes. Ships can pass without a signal here.';
    if(row?.truncated||row?.state==='partial')text+=' Partial coverage.';
    if(reading.textContent!==text)reading.textContent=text;
  }
  function updateReportLine(){
    updateLockWatch();
    const d=data(),has=reports().length,regionResult=d?.regions?.find(r=>r.id===region);
    const unavailable=errors.has(region)||d?.state==='unavailable'||regionResult?.state==='unavailable',state=region==='all'?d?.state:regionResult?.state||d?.state;
    const filtered=$('shipSearch').value.trim()||$('vesselKind').value!=='all';
    let label=loading?'Checking reports…':unavailable?'Ship reports unavailable':has?has+(filtered?' matching':'')+' vessel'+(has===1?'':'s')+' · last 30 min':filtered?'No matching ships':'No recent reports · coverage uncertain';
    if(state==='partial')label+=' · partial coverage';
    if(unavailable&&has)label+=' · recent saved reports remain below';
    $('reportState').textContent=label;$('reportState').parentElement.dataset.state=unavailable?'unavailable':state||'loading';
    $('reportTime').textContent=d?.checkedAt?'Checked '+time(d.checkedAt):'Report ages appear with each ship.';
    $('regionContext').textContent=region==='all'?'The map covers five areas between Montreal and Lake Ontario. A position near the port of Montreal can belong to a ship working the harbor.':regionById.get(region).note;
  }
  function updateList(){
    const ships=reports(),container=$('shipList'),keep=new Set(ships.map(v=>v.mmsi));
    $('shipCount').textContent=ships.length;
    if(!ships.length){
      container.replaceChildren();const box=el('div',undefined,'empty');
      const filtered=$('shipSearch').value.trim()||$('vesselKind').value!=='all';
      const d=data(),unavailable=errors.has(region)||d?.state==='unavailable'||d?.regions?.some(r=>r.id===region&&r.state==='unavailable');
      const message=C.emptyReportState({loading,unavailable,filtered:Boolean(filtered)});
      box.append(el('strong',message.title),el('p',message.text),a(watchLock?'Check the '+watchLock.shortName+' order of turn ↗':'Check the official order of turn ↗',C.orderLink(D.officialQueue,watchLock)));
      if(filtered){const clear=el('button','Clear ship filters','button secondary');clear.type='button';clear.addEventListener('click',()=>{clearShipFilters();$('shipSearch').focus({preventScroll:true});});box.append(clear);}
      if(region!=='all'){const button=el('button','Explore reports along the corridor', 'button secondary');button.type='button';button.style.marginTop='14px';button.addEventListener('click',()=>{showEntireSeaway();showShipWatch();});box.append(button);}
      container.append(box);
    }else{
      for(const node of [...container.children])if(!node.dataset.mmsi||!keep.has(node.dataset.mmsi))node.remove();
      for(const v of ships){
        let card=[...container.children].find(n=>n.dataset.mmsi===v.mmsi);
        if(!card){card=el('button',undefined,'ship-card');card.type='button';card.dataset.mmsi=v.mmsi;card.addEventListener('click',()=>chooseShip(v.mmsi,true));container.append(card);}
        card.setAttribute('aria-pressed',String(selectedShip===v.mmsi));
        const stamp=[v.name,v.seen,v.speedKnots,v.heading,v.course,v.lengthMeters,v.shipType,age(v.seen)].join('|');
        if(card.dataset.stamp!==stamp){
          const top=el('strong',undefined,'ship-name'),symbol=el('span',undefined,'ship-symbol');
          const shape=Icons?.icon(v,{zoom:11,selected:false});
          symbol.classList.add('type-'+(shape?.kind||'unknown'),'size-'+(shape?.band||'unknown'));
          symbol.innerHTML=shape?.html||shipSVG();
          top.append(symbol,el('span',v.name||'AIS vessel '+v.mmsi));
          card.replaceChildren(top,el('span',(shape?.label||'Type unknown')+' · '+C.motion(v)+' · '+C.direction(v),'meta'),el('span',(displayFeet(v.lengthMeters)?displayFeet(v.lengthMeters)+' · ':'')+'MMSI '+v.mmsi,'meta'),el('small','Heard '+age(v.seen)+' · '+time(v.seen)));
          card.dataset.stamp=stamp;
        }
        // Maintain order without detaching a focused control during refresh.
        const index=ships.indexOf(v);if(container.children[index]!==card)container.insertBefore(card,container.children[index]||null);
      }
    }
    const credits=(data()?.attribution||[]).filter(x=>typeof x?.source==='string');
    const attribution=$('shipAttribution');
    attribution.replaceChildren(document.createTextNode('Open Waters public AIS'));
    if(!credits.length)attribution.append(document.createTextNode(' · received reports identify their sources'));
    for(const credit of credits){
      attribution.append(document.createTextNode(' · '));
      // Open Waters lists AISHub attribution with a link as an explicit
      // source condition. Never treat the aggregate as uniformly CC0.
      if(credit.source.toLowerCase()==='aishub'){
        attribution.append(a('AISHub contributors','https://www.aishub.net/'));
      }else attribution.append(document.createTextNode(credit.credit||credit.source));
    }
    const selected=reportFor(selectedShip);$('useShipDimensions').disabled=!(selected?.lengthMeters&&selected?.beamMeters);
  }
  function updateRegionReports(){
    const container=$('regionReports'),focused=focusIndex(container);container.replaceChildren();
    for(const r of D.regions){
      const snapshot=data(r.id),record=snapshot?.regions?.find(x=>x.id===r.id),button=el('button',undefined,'region-report');button.type='button';button.append(el('strong',r.name));
      const count=C.visible(snapshot?.vessels||[],r.id).length;
      button.append(el('span',errors.has(r.id)||record?.state==='unavailable'?'Source unavailable'+(count?' · '+count+' recent saved':''):!record?'Choose to check reports':count?count+' received report'+(count===1?'':'s')+(record.truncated?' · partial':''):'No recent reports · coverage unverified'));
      button.setAttribute('aria-pressed',String(region===r.id));button.setAttribute('aria-label',r.name+': '+button.lastChild.textContent);button.addEventListener('click',()=>setRegion(r.id,true));container.append(button);
    }
    restoreFocus(container,focused);
  }
  function mapMessage(){
    if(!map||$('seawayMap').dataset.tiles==='missing')return;
    const ships=reports(),visible=ships.filter(v=>map.getBounds().contains([v.lat,v.lon])).length;
    const symbols=[...markers.values(),...clusterMarkers.values()].filter(m=>map.getBounds().contains(m.getLatLng())).length;
    const groups=[...clusterMarkers.values()].filter(m=>map.getBounds().contains(m.getLatLng())).length;
    const label=visible+' recent AIS report'+(visible===1?'':'s')+' in this map view';
    $('mapStatus').textContent=!ships.length
      ?'No recent vessel positions for this selection. A missing report is not proof of no ships. Use View entire Seaway to inspect other stretches.'
      :label+' · '+symbols+' visible ship symbol'+(symbols===1?'':'s')+(groups?' (numbered symbols group nearby observations)':'')+'. Choose a ship group to zoom in. Positions are reports, not guaranteed arrivals.';

  }
  function shipIcon(v){
    // Type is sourced from normalized AIS. Length only changes screen size.
    const shape=Icons?.icon(v,{zoom:map.getZoom(),selected:v.mmsi===selectedShip});
    if(shape){
      const [w,h]=shape.size;
      return {key:shape.key,kind:shape.kind,label:shape.label,
        icon:L.divIcon({className:shape.className,html:shape.html,
          iconSize:shape.size,iconAnchor:[w/2,h/2],popupAnchor:[0,-h/2]})};
    }
    // A failed optional icon script must not remove the real AIS marker.
    const chosen=v.mmsi===selectedShip,size=chosen?[60,34]:[48,29];
    return {key:'fallback:'+size.join(':'),kind:'unknown',label:'Vessel type unknown',
      icon:L.divIcon({className:'seaway-ship-marker type-unknown',html:shipSVG(),
        iconSize:size,iconAnchor:[size[0]/2,size[1]/2],popupAnchor:[0,-size[1]/2]})};
  }
  function renderVesselTypeLegend(){
    const caption=$('mapStatus');
    if(!caption||!Icons||document.getElementById('seawayTypeLegend'))return;
    const legend=el('div',undefined,'seaway-type-legend');legend.id='seawayTypeLegend';
    legend.setAttribute('role','group');legend.setAttribute('aria-label','Reported AIS vessel type symbols');
    const items=el('div',undefined,'seaway-type-legend-items');
    for(const type of Icons.KINDS){
      const chip=el('span',undefined,'seaway-type-legend-item type-'+type.kind);
      const glyph=el('span',undefined,'seaway-type-glyph');glyph.setAttribute('aria-hidden','true');
      glyph.innerHTML=Icons.svg(type.kind);
      chip.append(glyph,el('span',type.label));items.append(chip);
    }
    legend.append(items,el('p','Silhouette = reported AIS type · size = reported length (approximate screen scale). Missing types stay unknown; no position or route is inferred.','fine'));
    caption.after(legend);
  }
  function vesselGroupIcon(group){
    const size=[68,44];
    // Offset the count, never the observation. Keep numbered locks reachable.
    const center=map.latLngToContainerPoint([group.lat,group.lon]);
    const overlaps=[...lockMarkers.values(),...lockGroups.values()].some(pin=>{
      if(!map.hasLayer(pin))return false;
      const point=map.latLngToContainerPoint(pin.getLatLng());
      return Math.abs(center.x-point.x)<53&&Math.abs(center.y-point.y)<42;
    });
    const offset=overlaps?(center.y>75?48:-48):0;
    return L.divIcon({className:'seaway-vessel-cluster'+(offset>0?' count-above':offset<0?' count-below':''),
      html:'<span class="seaway-vessel-emblem" aria-hidden="true">'+shipSVG()+'</span><strong data-vessel-count="'+group.count+'">'+group.count+'</strong>',
      iconSize:size,iconAnchor:[size[0]/2,size[1]/2+offset],popupAnchor:[0,-size[1]/2-offset]});
  }
  function inspectVesselGroup(key){
    const group=clusterGroups.get(key);
    if(!group||!map)return;
    if(map.getZoom()<12){
      // Zooming is an exploration aid, never an inferred route or ETA.
      const target=Math.min(12,map.getZoom()+3);
      const bounds=L.latLngBounds(group.vessels.map(v=>[v.lat,v.lon]));
      if(bounds.isValid()&&!bounds.getSouthWest().equals(bounds.getNorthEast()))
        map.fitBounds(bounds.pad(.35),{padding:[42,42],maxZoom:target,animate:false});
      if(map.getZoom()<target)map.setView([group.lat,group.lon],target,{animate:false});
      track('select_region','vessel-group-zoom');
      return;
    }
    // Two AIS reports can share exact coordinates even at maximum zoom.
    // Offer the actual received names rather than hiding one under another.
    const panel=el('div',undefined,'seaway-cluster-popup');
    panel.append(el('strong',group.count+' recently reported vessels'),
      el('p','Positions overlap at this scale. Choose a vessel for its individual report, not an estimated ship arrival.'));
    for(const v of group.vessels){
      const button=el('button',(v.name||'AIS vessel '+v.mmsi)+' · '+age(v.seen),'seaway-cluster-choice');
      button.type='button';
      button.addEventListener('click',()=>{map.closePopup();chooseShip(v.mmsi,true);});
      panel.append(button);
    }
    L.popup({maxWidth:280,autoPan:true}).setLatLng([group.lat,group.lon]).setContent(panel).openOn(map);
  }
  // Keep a vessel at its measured position, even when the receiver places it
  // in the lock. Move only the number and keep a line to its reference point.
  function positionLockLabels(){
    const bounds=map.getSize(),occupied=[];
    for(const marker of [...markers.values(),...clusterMarkers.values()]){
      const point=map.latLngToContainerPoint(marker.getLatLng());
      const {iconSize:[w,h],iconAnchor:[ax,ay]}=marker.getIcon().options;
      occupied.push({x:point.x-ax+w/2,y:point.y-ay+h/2,w,h});
    }
    for(const pin of [...lockMarkers.values(),...lockGroups.values()]){
      const node=pin.getElement();
      if(!node||!map.hasLayer(pin))continue;
      const {x,y}=map.latLngToContainerPoint(pin.getLatLng());
      const size=pin.getIcon().options.iconSize[0],r=size/2+4;
      const free=(dx,dy)=>!occupied.some(b=>Math.abs(x+dx-b.x)<b.w/2+r&&Math.abs(y+dy-b.y)<b.h/2+r);
      const options=[[0,-44],[0,44],[-60,0],[60,0],[0,-70],[0,70]];
      const [dx,dy]=free(0,0)?[0,0]:options.find(([a,b])=>
        x+a>=r&&x+a<=bounds.x-r&&y+b>=r&&y+b<=bounds.y-r&&free(a,b))||[0,0];
      node.style.translate=dx||dy?dx+'px '+dy+'px':'';
      node.classList.toggle('lock-offset',Boolean(dx||dy));
      if(dx||dy){
        node.style.setProperty('--leader-length',Math.hypot(dx,dy)+'px');
        node.style.setProperty('--leader-angle',Math.atan2(-dy,-dx)+'rad');
      }
      occupied.push({x:x+dx,y:y+dy,w:size,h:size});
    }
  }
  function drawShips(){
    if(!map)return;
    const ships=reports(),zoom=map.getZoom(),distance=zoom<9?67:zoom<11?54:zoom<13?34:19;
    const groups=C.groupMapReports(ships,v=>map.latLngToLayerPoint([v.lat,v.lon]),distance,selectedShip);
    const singles=groups.filter(g=>g.count===1).map(g=>g.vessels[0]);
    const keep=new Set(singles.map(v=>v.mmsi));
    for(const [id,m]of markers)if(!keep.has(id)){shipsLayer.removeLayer(m);markers.delete(id);}
    for(const v of singles){
      const glyph=shipIcon(v);let m=markers.get(v.mmsi);
      if(!m){
        m=L.marker([v.lat,v.lon],{icon:glyph.icon,keyboard:true,title:(v.name||'AIS vessel '+v.mmsi)+' · '+glyph.label+' · recent observed position',zIndexOffset:v.mmsi===selectedShip?1800:1100})
          .addTo(shipsLayer).bindPopup(shipDetail(v),{maxWidth:270});
        m.on('click',()=>chooseShip(v.mmsi,false));
        m.on('popupopen',()=>{void window.SeawayPopupPhotos?.enhance(m,reportFor(v.mmsi)||v,document);});
        markers.set(v.mmsi,m);
      }else{
        if(m._seawayLat!==v.lat||m._seawayLon!==v.lon)m.setLatLng([v.lat,v.lon]);
        if(m._seawayIcon!==glyph.key)m.setIcon(glyph.icon);
        if(m._seawaySeen!==v.seen)m.setPopupContent(shipDetail(v));
        m.setZIndexOffset(v.mmsi===selectedShip?1800:1100);
      }
      m._seawayLat=v.lat;m._seawayLon=v.lon;m._seawayIcon=glyph.key;m._seawaySeen=v.seen;
    }
    const active=new Set(groups.filter(g=>g.count>1).map(g=>g.id));
    for(const [id,m]of clusterMarkers)if(!active.has(id)){shipsLayer.removeLayer(m);clusterMarkers.delete(id);clusterGroups.delete(id);}
    for(const group of groups.filter(g=>g.count>1)){
      clusterGroups.set(group.id,group);
      let m=clusterMarkers.get(group.id);
      if(!m){
        m=L.marker([group.lat,group.lon],{icon:vesselGroupIcon(group),keyboard:true,
          title:group.count+' recently reported vessels · choose to zoom or inspect',zIndexOffset:1250}).addTo(shipsLayer);
        m.on('click',()=>inspectVesselGroup(group.id));clusterMarkers.set(group.id,m);
      }else{
        m.setLatLng([group.lat,group.lon]);
        m.setIcon(vesselGroupIcon(group));
      }
    }
    positionLockLabels();
    mapMessage();
  }
  function chooseShip(id,focus,automatic=false){
    const v=reportFor(id);if(!v)return;
    selectedShip=id;$('mapSelection').dataset.selection='ship';writeURL();updateList();drawShips();const panel=$('mapSelection');panel.dataset.shipMmsi=String(v.mmsi);panel.dataset.shipSeen=String(v.seen);panel.replaceChildren(el('strong',v.name||'AIS vessel '+v.mmsi),el('p',C.motion(v)+' · '+C.direction(v)+' · last heard '+age(v.seen)),el('p','Start with the report’s age, then look at its place on the river. This position does not establish the next lock or an arrival time.'));
    appendJourneyContext(panel,v);
    const links=el('div',undefined,'link-row');
    const journeyReady=follow?.select(v,C.journeyContext(v,D.regions,region),data()?.checkedAt);
    const jump=$('followSelectedShip');if(jump)jump.hidden=!journeyReady;
    if(journeyReady){const open=el('button','Follow this ship’s journey ↓','button secondary');
      open.type='button';open.addEventListener('click',showFollowing);links.append(open);}
    links.append(a(watchLock?watchLock.shortName+' order of turn ↗':'Official transit information ↗',C.orderLink(D.officialQueue,watchLock)),a('Original ship reports ↗','https://ais.openwaters.io/v1/vessels/'+v.mmsi));panel.append(links);
    if(focus&&map){
      map.setView([v.lat,v.lon],Math.max(11,map.getZoom()),{animate:false});markers.get(id)?.openPopup();
      if(matchMedia('(max-width: 800px)').matches)$('seawayMap').scrollIntoView({block:'center',behavior:'instant'});
    }
    if(!automatic)track('select_ship','reported-vessel');
  }
  function render(){updateReportLine();updateList();updateRegionReports();renderJourney();drawShips();renderView();if(selectedShip&&!reportFor(selectedShip)){follow?.expire();const jump=$('followSelectedShip');if(jump)jump.hidden=true;$('mapSelection').replaceChildren(el('strong','That ship’s fresh signal is out of reach.'),el('p','Its report may have aged out or left the selected region. Pick another recent ship report, or check the official transit information to keep following the journey.'));}}
  async function loadReports(){
    if(document.hidden)return;
    const id=++requestId,scope=region;loading=true;updateReportLine();updateList();$('refreshReports').disabled=true;
    try{
      const r=await fetch('/api/st-lawrence-seaway?region='+encodeURIComponent(scope),{signal:AbortSignal.timeout(15000)});
      const value=await r.json();
      if(id!==requestId||scope!==region)return;
      if(!r.ok||!value.ok||!Array.isArray(value.vessels)||!Array.isArray(value.regions)||!Number.isFinite(Date.parse(value.checkedAt))||!value.regions.some(r=>scope==='all'?regionById.has(r.id):r.id===scope))throw new Error('AIS check unavailable');
      cache.set(scope,value);errors.delete(scope);for(const r of value.regions){if(r.state==='unavailable')errors.add(r.id);else errors.delete(r.id);}
    }catch(_){if(id===requestId&&scope===region)errors.add(scope);}
    finally{if(id===requestId){loading=false;$('refreshReports').disabled=false;render();if(selectedShip&&reportFor(selectedShip))chooseShip(selectedShip,false,true);}}
  }
  function fitRegion(){
    if(!map)return;
    if(lockMarkers.size)renderMapLandmarks();
    if(watchLock){
      // Frame the same 5 km radius as the nearby reading, including on narrow screens.
      map.fitBounds(L.latLng(watchLock.lat,watchLock.lon).toBounds(10000),{padding:[12,12],animate:false});
      return;
    }
    const boxes=region==='all'?D.regions.map(r=>r.bbox):[regionById.get(region).bbox];
    map.fitBounds([[Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1]))],[Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))]],{padding:[25,25],animate:false});
  }
  function resetMapSelection(){
    map?.closePopup();const panel=$('mapSelection');panel.dataset.selection='overview';
    panel.replaceChildren(el('strong','Seven locks from Montreal to Lake Ontario'),el('p','Upbound ships travel from St. Lambert to Iroquois. Downbound ships pass the locks in reverse order. For public access, use the viewing guide.'));
  }
  function showShipWatch(){$('ship-watch').scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth',block:'start'});}
  function applyShipFilters(){
    if(selectedShip&&!reports().some(v=>v.mmsi===selectedShip)){selectedShip=null;clearFollowing();resetMapSelection();writeURL();}
    updateReportLine();updateList();drawShips();
  }
  function clearShipFilters(){$('shipSearch').value='';$('vesselKind').value='all';applyShipFilters();}
  function setRegion(id,push=false){
    if(id!=='all'&&!regionById.has(id))return;
    if(watchLock&&watchLock.region!==id)watchLock=null;
    if(id!==region){
      region=id;loading=true;selectedShip=null;clearFollowing();resetMapSelection();
      $('regionSelect').value=id;writeURL(push);fitRegion();render();void loadReports();
    }
    else fitRegion();track('select_region',id);
  }
  function showEntireSeaway(){
    watchLock=null;
    const wasAll=region==='all';
    selectedShip=null;clearFollowing();$('shipSearch').value='';$('vesselKind').value='all';
    map?.closePopup();setRegion('all',true);
    // An already-wide region can still have a selected ship, filters or a close zoom.
    if(wasAll){writeURL(true);render();}
    resetMapSelection();
    track('map_overview','all');
  }
  async function startMap(){
    try{
      if(!window.L)throw new Error('Map library unavailable');
      map=L.map('seawayMap',{scrollWheelZoom:false,zoomSnap:1,zoomControl:true,preferCanvas:true,worldCopyJump:true});
      shipsLayer=L.layerGroup().addTo(map);fitRegion();renderVesselTypeLegend();
      for(const l of D.locks){
        const icon=L.divIcon({className:'seaway-lock-marker'+(l.id===watchLock?.id?' is-selected':''),html:'<span>'+l.number+'</span>',iconSize:[26,26],iconAnchor:[13,13]});
        const marker=L.marker([l.lat,l.lon],{icon,title:'Lock '+l.number+' · '+l.name,keyboard:true,zIndexOffset:500}).addTo(map).bindTooltip('Lock '+l.number+' · '+l.name,{direction:'top'});
        marker.on('click',()=>chooseLock(l.id,true));lockMarkers.set(l.id,marker);
      }
      for(const v of D.viewpoints){
        const marker=L.marker([v.lat,v.lon],{icon:L.divIcon({className:'seaway-view-marker',html:'<span>◎</span>',iconSize:[26,26],iconAnchor:[13,13]}),title:v.name+' · public viewing',keyboard:true,zIndexOffset:600});
        const content=el('div');content.append(el('h3',v.name),el('p',v.description),a('Google Maps directions ↗',directions(v)),el('br'),a('Official access information ↗',v.source));
        marker.bindPopup(content,{maxWidth:270});marker.on('click',()=>chooseView(v.id,false));viewMarkers.set(v.id,marker);
      }
      for(const ids of [['saint-lambert','sainte-catherine'],['lower-beauharnois','upper-beauharnois'],['snell','eisenhower']]){
        const locks=ids.map(id=>lockById.get(id)),lat=locks.reduce((n,l)=>n+l.lat,0)/2,lon=locks.reduce((n,l)=>n+l.lon,0)/2;
        const m=L.marker([lat,lon],{icon:L.divIcon({className:'seaway-lock-marker seaway-lock-group',html:'<span>'+locks.map(l=>l.number).join('·')+'</span>',iconSize:[34,34],iconAnchor:[17,17]}),title:locks.map(l=>l.name).join(' and ')+' · select to zoom in',keyboard:true,zIndexOffset:550});
        m.on('click',()=>map.setView([lat,lon],13,{animate:false}));lockGroups.set(ids.join(','),m);
      }
      renderMapLandmarks();map.on('zoomend',()=>{renderMapLandmarks();drawShips();});map.on('moveend',()=>{positionLockLabels();mapMessage();});drawShips();
      let key='';try{const r=await fetch('/api/carto-basemap-config',{signal:AbortSignal.timeout(8000)});if(r.ok){const config=await r.json();if(config.provider==='CARTO'&&typeof config.key==='string')key=config.key;}}catch(_){/* Keep public access usable with the established fallback. */}
      let fallback=false;
      function tiles(carto){
        const url=carto?'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(key):'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
        const layer=L.tileLayer(url,{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'+(carto?' &copy; <a href="https://carto.com/attributions">CARTO</a>':'')}).addTo(map);
        layer.on('tileerror',()=>{
          if(!map.hasLayer(layer))return;
          if(carto&&!fallback){fallback=true;map.removeLayer(layer);tiles(false);}
        });
        layer.on('load',()=>{
          if(!map.hasLayer(layer))return;
          const frame=$('seawayMap');
          if(!frame.querySelector('.leaflet-tile-loaded')){
            frame.dataset.tiles='missing';
            $('mapStatus').textContent='Map background unavailable. Use the lock choices and ship list, or retry the map.';
            $('retryMap').hidden=false;
          }else{
            const recovered=frame.dataset.tiles==='missing';
            frame.dataset.tiles='ready';$('retryMap').hidden=true;
            if(recovered){map.invalidateSize({pan:false});fitRegion();}
            mapMessage();
          }
        });
        $('retryMap').onclick=()=>{
          $('seawayMap').dataset.tiles='retrying';
          map.invalidateSize({pan:false});fitRegion();layer.redraw();
        };
      }
      tiles(Boolean(key));
    }catch(_){$('seawayMap').hidden=true;$('mapStatus').textContent='The map could not open. Use the ship cards, lock buttons and public viewing directions on this page.';$('seawayMap').append(el('p','The river guide remains available below while the map is out of reach.','empty'));}
  }
  function renderViewMarkers(){
    if(!map)return;const side=$('viewingSide').value;
    for(const v of D.viewpoints){const m=viewMarkers.get(v.id);if(map.getZoom()>=10&&(side==='all'||side===v.country)){if(!map.hasLayer(m))m.addTo(map);}else if(map.hasLayer(m))map.removeLayer(m);}
  }
  function renderMapLandmarks(){
    if(!map)return;
    for(const [ids,group] of lockGroups){
      const pair=ids.split(',');
      const grouped=map.getZoom()<11&&!pair.includes(watchLock?.id);
      if(grouped)group.addTo(map);else group.remove();
      for(const id of pair){
        const pin=lockMarkers.get(id);
        if(grouped)pin.remove();else pin.addTo(map);
      }
    }
    for(const [id,pin]of lockMarkers){
      const selected=id===watchLock?.id;
      pin.getElement()?.classList.toggle('is-selected',selected);
      pin.setZIndexOffset(selected?1000:500);
    }
    renderViewMarkers();
  }
  function renderView(){
    const side=$('viewingSide').value,allowed=D.viewpoints.filter(v=>side==='all'||v.country===side);
    if(!allowed.some(v=>v.id===selectedView)&&allowed.length)selectedView=allowed[0].id;
    for(const b of document.querySelectorAll('#viewingChoices [data-viewpoint]')){const v=viewById.get(b.dataset.viewpoint);b.closest('[data-viewpoint-card]').hidden=side!=='all'&&v.country!==side;b.setAttribute('aria-pressed',String(v.id===selectedView));}
    const v=viewById.get(selectedView),panel=$('viewingDetail'),focused=focusIndex(panel);
    panel.replaceChildren(el('p',v.tag,'eyebrow'),el('h3',v.name+' · '+v.place),el('p',v.description),el('p',v.practical));
    const nearby=C.visible(data(v.region)?.vessels||[],v.region).filter(ship=>C.distance(v,ship)<=5),activity=el('div',undefined,'local-activity');
    const checked=!errors.has(v.region)&&data(v.region)?.regions?.some(r=>r.id===v.region&&r.state!=='unavailable');
    activity.append(el('strong',nearby.length?nearby.length+' recent report'+(nearby.length===1?'':'s')+' within about 5 km':!checked?'Check this region for recent signals':'No fresh reports received within about 5 km'));
    activity.append(el('p',nearby.length?nearby.map(x=>x.name||x.mmsi).join(' · ')+'. Proximity does not establish a lock arrival or visibility from this spot.':'Check the official list before you head out. Gaps in reception can hide passing ships.'));panel.append(activity,el('p',v.fallback),el('p',v.access));
    if(location)panel.append(el('p',C.distance(location,v).toFixed(0)+' km straight-line distance from your location. Check road directions; this is not driving distance.','fine'));
    const links=el('div',undefined,'link-row');links.append(a(lockById.get(v.lock).shortName+' lock times ↗',C.orderLink(D.officialQueue,lockById.get(v.lock))),a('Google Maps directions ↗',directions(v)),a('Official access & visitor information ↗',v.source));
    if(v.detailUrl&&window.location.pathname!==v.detailUrl){const link=el('a','Full Eisenhower Lock visiting guide →');link.href=v.detailUrl;links.append(link);}
    const explore=el('button','Check ships in this region','button secondary');explore.type='button';explore.addEventListener('click',()=>{setRegion(v.region,true);showShipWatch();});links.append(explore);panel.append(links);restoreFocus(panel,focused);renderViewMarkers();
  }
  function chooseView(id,focus=true){
    const v=viewById.get(id);if(!v)return;
    selectedView=id;watchLock=lockById.get(v.lock)||null;selectedShip=null;clearFollowing();if($('viewingSide').value!=='all')$('viewingSide').value=v.country;renderView();
    if(region!==v.region)setRegion(v.region,true);else writeURL(true);
    if(watchLock)chooseLock(watchLock.id);
    updateLockWatch();
    if(focus){if(map){map.setView([v.lat,v.lon],13,{animate:false});viewMarkers.get(id)?.openPopup();}$('viewing-plan').scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth',block:'start'});}
    const panel=$('mapSelection');panel.dataset.selection='view';panel.replaceChildren(el('strong',v.name+' · '+v.place),el('p',v.description),a('Google Maps directions ↗',directions(v)));updateList();drawShips();
    track('select_viewpoint',id);
  }
  function chooseLock(id,focus=false){
    const lock=lockById.get(id);if(!lock)return;selectedLock=id;pauseModel();progress=0;renderModel();drawProfile();
    for(const b of document.querySelectorAll('[data-lock]'))b.setAttribute('aria-pressed',String(b.dataset.lock===id));
    const story=$('lockStory');story.replaceChildren(el('p','Lock '+lock.number+' · '+(lock.country==='US'?'United States':'Canada'),'eyebrow'),el('h3',lock.name),el('p',lock.story),el('p',lock.access));
    if(lock.viewpoint){const button=el('button','Explore public viewing →','button secondary');button.type='button';button.addEventListener('click',()=>chooseView(lock.viewpoint));story.append(button,a('Google Maps directions ↗',directions(viewById.get(lock.viewpoint))));}
    if(focus){
      watchLock=lock;
      if(lock.viewpoint){
        selectedView=lock.viewpoint;
        if($('viewingSide').value!=='all')$('viewingSide').value=lock.country;
      }
    }
    if(focus){
      selectedShip=null;clearFollowing();map?.closePopup();setRegion(lock.region,true);
    }else if(map)renderMapLandmarks();
    if(watchLock&&watchLock.id===lock.id&&!selectedShip){
      const panel=$('mapSelection');
      panel.dataset.selection='lock';
      const down=D.locks.find(item=>item.number===lock.number-1)?.shortName||'Montreal';
      const up=D.locks.find(item=>item.number===lock.number+1)?.shortName||'Lake Ontario';
      panel.replaceChildren(el('strong','Lock '+lock.number+' · '+lock.name),
        el('p','Next upbound · '+up+'   /   Next downbound · '+down,'lock-neighbors'),
        el('p',lock.story),el('p',lock.access));
      if(lock.viewpoint)panel.append(a('Google Maps directions ↗',directions(viewById.get(lock.viewpoint))));
    }
    if(focus){updateReportLine();updateList();drawShips();renderView();}writeURL(focus);if(focus)track('select_lock',id);
  }
  const stages=['Enter the water elevator. The chamber matches the water level on the ship’s approach.','Close the doors. The ship is secured and both gates shut before the water changes level.','Let gravity do the work. Valves let water flow from the higher side toward the lower side; the ship stays afloat.','Match the levels. The chamber and the departure side must be level before the exit gate opens.','Open the way ahead. The ship floats out at its new level, ready for the next reach of river.'];
  function renderModel(){
    const lock=lockById.get(selectedLock),down=$('modelDirection').value==='down',frame=C.lockFrame(progress,lock.lift,down);
    $('modelProgress').value=progress;$('modelLockName').textContent=lock.name+' · '+(lock.variableLift?'illustrative adjustment ':'reference lift ')+lock.lift.toFixed(1)+' m';
    for(const id of ['chamberWater','chamberTexture']){$(id).setAttribute('y',frame.water);$(id).setAttribute('height',290-frame.water);}
    $('upperWater').setAttribute('y',frame.high);$('upperWater').setAttribute('height',290-frame.high);
    $('modelShip').setAttribute('transform','translate('+frame.x+' '+frame.water+')');
    $('lowerGate').setAttribute('opacity',frame.lowerOpen?.12:1);$('upperGate').setAttribute('opacity',frame.upperOpen?.12:1);
    $('flowPath').setAttribute('visibility',frame.changing?'visible':'hidden');$('flowPath').setAttribute('d',down?'M440 250V276H155':'M700 276H440V250');
    const change=frame.stage===2?(down?'Emptying by gravity':'Filling by gravity'):frame.stage===4?'Continue '+(down?'downbound':'upbound'):frame.stage===3?'Levels match':frame.stage===1?'Both gates closed':'Enter at the starting level';
    if($('waterChange').textContent!==change)$('waterChange').textContent=change;
    const stageText=(frame.stage+1)+' · '+stages[frame.stage];if($('modelStage').textContent!==stageText)$('modelStage').textContent=stageText;
    const desc=lock.name+'. '+(down?'Downbound':'Upbound')+' educational sequence. '+stages[frame.stage]+' Lower gate '+(frame.lowerOpen?'open':'closed')+'; upper gate '+(frame.upperOpen?'open':'closed')+'. Not live lock telemetry.';
    if($('modelDesc').textContent!==desc)$('modelDesc').textContent=desc;
  }
  function pauseModel(){playing=false;if(frameId)cancelAnimationFrame(frameId);frameId=null;lastFrame=null;$('playModel').textContent='Play the lock journey';}
  function animateModel(now){
    if(!playing)return;if(lastFrame!==null)progress=C.clamp(progress+(now-lastFrame)/230,0,100);lastFrame=now;renderModel();
    if(progress>=100){pauseModel();return;}frameId=requestAnimationFrame(animateModel);
  }
  function drawProfile(){
    const target=$('liftProfile'),focused=focusIndex(target),width=Math.max(300,target.clientWidth||900),height=240,left=42,right=15,top=25,bottom=height-39,span=(width-left-right)/7;
    const s=svg('svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-labelledby':'profileTitle profileDesc'});s.append(svg('title',{id:'profileTitle'},'Cumulative reference lift through seven Seaway locks'),svg('desc',{id:'profileDesc'},'The chart adds lock lifts only. Natural river gradients are omitted. Equal horizontal steps do not represent distance.'));
    const y=v=>bottom-v/70*(bottom-top);for(const n of [0,20,40,60]){s.append(svg('line',{x1:left,y1:y(n),x2:width-right,y2:y(n),class:'chart-grid'}),svg('text',{x:left-8,y:y(n)+4,'text-anchor':'end',class:'chart-label'},n+' m'));}
    let sum=0,path='M'+left+' '+y(0);const points=[];
    D.locks.forEach((l,i)=>{const x=left+(i+1)*span;path+='H'+x;sum+=l.lift;path+='V'+y(sum);points.push({l,x,y:y(sum),sum});});
    s.append(svg('path',{d:path+'V'+bottom+'H'+left+'Z',fill:'#e0eeea',stroke:'none'}),svg('path',{d:path,fill:'none',stroke:'#29798a','stroke-width':2}));
    points.forEach(({l,x,y:yy,sum})=>{
      const g=svg('g',{tabindex:0,role:'button','aria-label':l.name+': '+sum.toFixed(1)+' metres cumulative reference lift','aria-pressed':String(l.id===selectedLock)});g.append(svg('circle',{cx:x,cy:yy,r:19,fill:'transparent'}),svg('circle',{cx:x,cy:yy,r:l.id===selectedLock?7:5,class:'profile-step'+(l.id===selectedLock?' is-selected':'')}),svg('text',{x,y:yy-14,'text-anchor':'middle',class:'chart-value'},sum.toFixed(1)),svg('text',{x,y:bottom+22,'text-anchor':'middle',class:'chart-label'},String(l.number)));
      const select=()=>{chooseLock(l.id);$('profileReadout').textContent='Lock '+l.number+' · '+l.name+': '+l.lift.toFixed(1)+' m '+(l.variableLift?'illustrative adjustment':'reference lift')+'; '+sum.toFixed(1)+' m summed lock lift. This is not elevation above sea level.';};g.addEventListener('click',select);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});s.append(g);
    });
    target.replaceChildren(s);restoreFocus(target,focused);
  }
  function renderFit(source='Illustrative ship dimensions. Not a selected ship or a clearance approval.'){
    const length=$('fitLength').valueAsNumber,beam=$('fitBeam').valueAsNumber,fit=C.fit(length,beam);$('fitSource').textContent=source;
    if(!fit){$('fitReadout').textContent='Enter positive length and beam values within the displayed limits.';$('fitHull').setAttribute('visibility','hidden');return;}
    const scale=Math.min(690/Math.max(length,233.5),80/Math.max(beam,24.4)),chamber=$('fitModel').querySelector('rect'),cy=67,x=30+(Math.max(length,233.5)-233.5)*scale/2;
    chamber.setAttribute('x',x);chamber.setAttribute('y',cy-24.4*scale/2);chamber.setAttribute('width',233.5*scale);chamber.setAttribute('height',24.4*scale);
    const start=x+(233.5-length)*scale/2,end=start+length*scale,half=beam*scale/2,bow=Math.min(16,length*scale*.15);
    $('fitHull').setAttribute('visibility','visible');$('fitHull').setAttribute('d','M'+start+' '+(cy-half)+'H'+(end-bow)+'L'+end+' '+cy+' '+(end-bow)+' '+(cy+half)+'H'+start+'Z');
    $('fitReadout').textContent=fit.withinReference?fit.remainingLength.toFixed(1)+' m of total reference length and '+fit.remainingBeam.toFixed(1)+' m of total width remain.':'These dimensions exceed the reference chamber '+(fit.remainingLength<0?'length':'')+(fit.remainingLength<0&&fit.remainingBeam<0?' and ':'')+(fit.remainingBeam<0?'width':'')+'.';
  }
  function drawHistory(){
    const year=Number($('historyYear').value),field=$('historyMeasure').value,rows=C.monthly(D.history.rows,year,field),target=$('historyChart'),width=Math.max(300,target.clientWidth||900),height=285,left=45,right=12,top=25,bottom=235;
    const max=Math.max(1,...rows.map(r=>r.value||0)),unit=field==='tonnage_metric_tons'?1000000:100,ceiling=Math.ceil(max/unit)*unit,y=n=>bottom-n/ceiling*(bottom-top),slot=(width-left-right)/12,bw=slot*.68;
    const format=n=>field==='tonnage_metric_tons'?(n/1000000).toFixed(1)+'m':n.toLocaleString('en-US');
    const s=svg('svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-labelledby':'historyTitle historyDesc'});s.append(svg('title',{id:'historyTitle'},year+' monthly Seaway '+(field==='vessel_transits'?'commercial vessel transits':'commercial metric tonnage')),svg('desc',{id:'historyDesc'},'Historical BTS/GLS monthly data, not traffic at the selected lock. Missing values are unreported, not zero.'));
    for(let i=0;i<=3;i++){const n=ceiling*i/3;s.append(svg('line',{x1:left,y1:y(n),x2:width-right,y2:y(n),class:'chart-grid'}),svg('text',{x:left-7,y:y(n)+4,'text-anchor':'end',class:'chart-label'},field==='tonnage_metric_tons'?format(n):String(Math.round(n))));}
    rows.forEach((r,i)=>{
      const x=left+slot*i+slot*.16,month=new Date(Date.UTC(year,i,1)).toLocaleString('en-US',{month:'short',timeZone:'UTC'}),label=month+' '+year+': '+(r.value===null?'not reported':r.value.toLocaleString('en-US')+(field==='vessel_transits'?' commercial vessel transits':' metric tons'));
      const g=svg('g',{role:'button',tabindex:0,'aria-label':label});
      g.append(svg('rect',{x:x-3,y:top,width:bw+6,height:bottom-top,fill:'transparent'}));
      if(r.value!==null){g.append(svg('rect',{x,y:y(r.value),width:bw,height:Math.max(1,bottom-y(r.value)),rx:2,class:'history-bar'}));if(width>650)g.append(svg('text',{x:x+bw/2,y:y(r.value)-9,'text-anchor':'middle',class:'chart-value'},format(r.value)));}
      else{g.append(svg('rect',{x,y:bottom-11,width:bw,height:11,fill:'none',stroke:'#9aa9a4','stroke-dasharray':'3 3'}),svg('text',{x:x+bw/2,y:bottom-17,'text-anchor':'middle',class:'chart-label'},'—'));}
      g.append(svg('text',{x:x+bw/2,y:bottom+22,'text-anchor':'middle',class:'chart-label'},width<500?String(i+1):month));
      const select=()=>{for(const bar of s.querySelectorAll('.history-bar'))bar.classList.remove('is-selected');g.querySelector('.history-bar')?.classList.add('is-selected');$('historyReadout').textContent=label+'. Historical Seaway series, not this lock or today’s arrivals.';track('history_month',String(i+1));};g.addEventListener('click',select);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});s.append(g);
    });
    if(width<500)s.append(svg('text',{x:width/2,y:height-7,'text-anchor':'middle',class:'chart-label'},'Month number · January 1 → December 12'));
    target.replaceChildren(s);$('historyReadout').textContent=year+' · '+(field==='vessel_transits'?'commercial vessel transits':'commercial tonnage, metric tons')+'. Choose a month to open that page of the logbook.';
    const table=el('table'),head=el('thead'),tr=el('tr');tr.append(el('th','Month · '+year),el('th',field==='vessel_transits'?'Commercial vessel transits':'Commercial metric tons'));head.append(tr);const body=el('tbody');for(const r of rows){const row=el('tr');row.append(el('th',new Date(Date.UTC(year,r.month-1,1)).toLocaleString('en-US',{month:'long',timeZone:'UTC'})),el('td',r.value===null?'Not reported':r.value.toLocaleString('en-US')));body.append(row);}table.append(head,body);$('historyTable').replaceChildren(table);
  }
  function initSeasonalPassage(){
    const source=$('seawaySeasonalData'),readout=$('seawaySeasonalReadout');
    if(!source||!readout)return;
    let fieldbook;
    try{
      fieldbook=JSON.parse(source.textContent);
      if(fieldbook.schema!=='seaway-seasonal-fieldbook-v1'||!Array.isArray(fieldbook.months)||
         fieldbook.months.length!==12||fieldbook.years?.length<3)throw new Error('invalid historical data');
    }catch(_){
      readout.replaceChildren(el('strong','Historical comparison unavailable.'),
        el('p','The source-backed monthly table and the original year-by-year chart remain available below.'));
      return;
    }
    const controls=[...document.querySelectorAll('[data-seaway-month]')];
    const show=(month,announce=true)=>{
      const entry=fieldbook.months.find(m=>m.month===month);
      if(!entry)return;
      for(const b of controls){
        const selected=Number(b.dataset.seawayMonth)===month;
        b.setAttribute('aria-pressed',String(selected));
      }
      const heading=el('strong',entry.name+' · published commercial vessel transits');
      const details=el('p');
      if(entry.state==='available'&&entry.sampleCount>=3&&
          Number.isFinite(entry.median)&&Number.isFinite(entry.minimum)&&Number.isFinite(entry.maximum)){
        details.textContent='Across '+entry.sampleCount+' reported years ('+entry.sampleYears.join(', ')+'), the monthly median was '+
          entry.median.toLocaleString('en-US')+' vessel transits. The observed totals ranged from '+
          entry.minimum.toLocaleString('en-US')+' to '+entry.maximum.toLocaleString('en-US')+'.';
      }else if(entry.state==='unreported'){
        details.textContent='The archived years contain no numeric vessel-transit totals for '+entry.name+
          '. That is missing reporting, not a zero-ship measurement.';
      }else{
        details.textContent='Only '+entry.sampleCount+' archived year(s) have numeric totals for this month. We do not infer a typical month from fewer than three.';
      }
      const caution=el('p','System-wide historical measurements, not a ship schedule or a probability of seeing a vessel. Check today’s operator notices, order of turn and visitor hours separately.','fine');
      if(entry.sourceClosedNoteYears?.length){
        caution.textContent='The historical source marks this month closed in '+entry.sourceClosedNoteYears.join(', ')+
          '. Opening/closing dates change each year; this is not a statement about the current season.';
      }
      readout.replaceChildren(heading,details,caution);
      if(announce)track('seasonal_month',String(month));
    };
    for(const b of controls){
      b.addEventListener('click',()=>show(Number(b.dataset.seawayMonth)));
    }
    // Calendar choice is purely for which historical month to display.
    // It neither checks current lock status nor changes the official data.
    const easternMonth=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'numeric'}).format(new Date()));
    show(easternMonth,false);
    // The initial month must be visible inside the mobile strip. Move only
    // its scroll container; scrollIntoView would jump the entire page on load.
    const monthStrip=$('seaway-seasonal-lens')?.querySelector('.seasonal-months');
    if(monthStrip&&matchMedia('(max-width: 740px)').matches){
      const selected=controls.find(b=>Number(b.dataset.seawayMonth)===easternMonth);
      if(selected){
        const stripRect=monthStrip.getBoundingClientRect();
        const monthRect=selected.getBoundingClientRect();
        const centered=monthStrip.scrollLeft+(monthRect.left-stripRect.left)-(monthStrip.clientWidth-monthRect.width)/2;
        monthStrip.scrollLeft=Math.max(0,centered);
      }
    }
  }
  const deck=document.querySelector?.('#river-detail figure img');
  if(deck){
    const hideFailedPhoto=()=>{deck.closest('figure').hidden=true;};
    deck.addEventListener('error',hideFailedPhoto);
    if(deck.complete&&!deck.naturalWidth)hideFailedPhoto();
  }
  $('lockStrip').hidden=false;
  for(const b of document.querySelectorAll('[data-watch-lock]')){
    b.addEventListener('click',()=>{
      if(b.dataset.watchLock==='all')showEntireSeaway();
      else chooseLock(b.dataset.watchLock,true);
    });
  }
  updateBoard=window.SeawayBoard?.attach({
    D,C,read:data,age,
    unavailable:id=>errors.has(id)||(errors.has('all')&&data(id)===cache.get('all')),
    busy:id=>loading&&(region==='all'||region===id),
    visit:id=>chooseView(id,true),
    select:id=>{
      if(id){chooseLock(id,true);return;}
      if(!watchLock)return;
      watchLock=null;
      if(region!=='all')setRegion('all',true);
      else{writeURL(true);render();}
    }
  });
  $('regionSelect').addEventListener('change',e=>setRegion(e.target.value,true));
  $('refreshReports').addEventListener('click',()=>{track('refresh','manual');void loadReports();});
  $('resetMap').addEventListener('click',showEntireSeaway);
  $('shipSearch').addEventListener('input',applyShipFilters);$('vesselKind').addEventListener('change',applyShipFilters);
  document.querySelectorAll('[data-viewpoint]').forEach(b=>b.addEventListener('click',()=>chooseView(b.dataset.viewpoint)));
  document.querySelectorAll('[data-lock]').forEach(b=>b.addEventListener('click',()=>chooseLock(b.dataset.lock,true)));
  $('viewingSide').addEventListener('change',()=>{renderView();updateLockWatch();if($('mapSelection').dataset.selection==='view')resetMapSelection();writeURL(true);});
  $('locateMe').addEventListener('click',()=>{
    const status=$('locationMessage');if(!navigator.geolocation){status.textContent='Location is unavailable in this browser. Choose a river region above.';return;}
    status.textContent='Finding your nearest researched stretch. Your coordinates stay in this browser.';
    navigator.geolocation.getCurrentPosition(pos=>{
      location={lat:pos.coords.latitude,lon:pos.coords.longitude};
      const closest=D.regions.map(r=>({r,d:C.distance(location,{lat:(r.bbox[0]+r.bbox[2])/2,lon:(r.bbox[1]+r.bbox[3])/2})})).sort((a,b)=>a.d-b.d)[0];
      if(closest.d>500){status.textContent='You are outside the researched Seaway corridor. Choose a region above to explore its ships and locks.';return;}
      status.textContent='Nearest researched region: '+closest.r.name+'. Viewing plans respect your selected country; road directions may differ from straight-line distance.';setRegion(closest.r.id,true);renderView();
    },()=>{status.textContent='Location could not be read. Choose a river region above; every viewing plan still has directions.';},{enableHighAccuracy:false,timeout:10000,maximumAge:300000});
  });
  $('playModel').addEventListener('click',()=>{if(playing){pauseModel();return;}if(reduceMotion.matches){progress=[25,35,70,80,100].find(x=>x>progress)??0;renderModel();return;}if(progress>=100)progress=0;playing=true;$('playModel').textContent='Pause journey';frameId=requestAnimationFrame(animateModel);track('lock_model','play');});
  $('stepModel').addEventListener('click',()=>{pauseModel();progress=[25,35,70,80,100].find(x=>x>progress)??0;renderModel();});
  $('resetModel').addEventListener('click',()=>{pauseModel();progress=0;renderModel();});
  $('modelProgress').addEventListener('input',e=>{pauseModel();progress=Number(e.target.value);renderModel();});
  $('modelDirection').addEventListener('change',()=>{pauseModel();progress=0;renderModel();});
  for(const id of ['fitLength','fitBeam'])$(id).addEventListener('input',()=>renderFit('Your custom example dimensions. Not a clearance approval.'));
  $('useShipDimensions').addEventListener('click',()=>{const v=reportFor(selectedShip);if(!v?.lengthMeters||!v?.beamMeters)return;$('fitLength').value=v.lengthMeters;$('fitBeam').value=v.beamMeters;renderFit('AIS-reported dimensions for '+(v.name||v.mmsi)+'. Reported values are not a clearance approval.');});
  $('historyYear').addEventListener('change',drawHistory);$('historyMeasure').addEventListener('change',drawHistory);
  window.addEventListener('popstate',()=>{const previous=region;readURL();resetMapSelection();chooseLock(selectedLock);fitRegion();render();if(selectedShip&&reportFor(selectedShip))chooseShip(selectedShip,false,true);if(previous!==region)void loadReports();});
  let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{drawProfile();drawHistory();map?.invalidateSize({pan:false});},200);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseModel();if(cameraPlayer?.isLoaded())cameraPlayer.stop('Video stopped while this tab was hidden. Load the camera again when you return.');}});
  cameraPlayer=window.SeawayCameras?.mount({root:$('seawayCameras'),feeds:D.cameras,document,onSelect:camera=>{selectedCamera=camera.id;writeURL(true);track('select_camera',camera.id);},onPlayback:camera=>track('camera_player',camera.id)});
  for(const link of document.querySelectorAll('[data-journey-region]')){
    link.addEventListener('click',event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
      event.preventDefault();
      setRegion(link.dataset.journeyRegion,true);
      showShipWatch();
      track('next_chapter',link.dataset.journeyRegion);
    });
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a[href]');
    if(!link)return;
    const direct=D.locks.find(lock=>link.href===C.orderLink(D.officialQueue,lock));
    if(direct||link.href===D.officialQueue)track('official_schedule_opened',direct?.id||'official-queue');
    if(link.href.includes('google.com/maps/dir'))track('directions_opened','verified-viewpoint');
    if(link.getAttribute('href')==='/welland-canal/')track('next_corridor_opened','welland');
  });
  $('followSelectedShip')?.addEventListener('click',showFollowing);
  initSeasonalPassage();
  readURL();chooseLock(selectedLock);renderFit();drawHistory();render();void startMap();void loadReports();
  setInterval(()=>{if(!document.hidden)void loadReports();},120000);
  function refreshVisible(){if(!document.hidden){render();window.SeawaySeason?.mount(document);}}
  document.addEventListener('visibilitychange',refreshVisible);
  setInterval(refreshVisible,30000);
  document.documentElement.dataset.seawayReady='true';
})();
