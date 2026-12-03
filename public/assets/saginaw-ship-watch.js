(function () {
  'use strict';
  const by = id => document.getElementById(id);
  const where = 'America/Detroit';
  const format = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:where,timeZoneName:'short'});
  const spots = {
    wenonah: ['Wenonah Park', 'Downtown east bank. Look across the channel from the public riverwalk. Check city access before leaving.', 'Wenonah Park, Bay City, Michigan', 'https://www.baycitymi.gov/Facilities/Facility/Details/Wenonah-Park-28'],
    veterans: ['Veterans Memorial Park', 'Downtown west bank. Use the public Riverwalk for the opposite view of the channel. A lower-river arrival may not pass here.', 'Veterans Memorial Park, Bay City, Michigan','https://www.baycitymi.gov/facilities/facility/details/veteransmemorialpark-23'],
    smith: ['Smith Park', 'Essexville, downriver. Watch from the public waterfront without entering a commercial dock or blocking the launch.', 'Smith Park Boat Launch, Essexville, Michigan','https://www.michiganwatertrails.org/location.asp?aid=1554&ait=av']
  };
  const photos = {
    '316043882': ['intrepid', 'Jacob A. Zdrojewski / USACE', '2022 · Manitowoc', 'https://www.lrc.usace.army.mil/Media/Images/igphoto/2003002998/', 'Public domain', 'https://commons.wikimedia.org/wiki/File:Algoma_Intrepid_from_CDF_-_220429-A-VJ335-1001.jpeg'],
    '367121040': ['courage', 'U.S. Army Corps of Engineers', '2013', 'https://commons.wikimedia.org/wiki/File:American_Courage_(10601882664).jpg', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/'],
    '316036229': ['compass', 'JustSomePics', '2020 · Owen Sound', 'https://commons.wikimedia.org/wiki/File:Algoma_Compass_Owen_Sound_2020.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/']
  };
  const labels = {
    '316043882':'Passed downtown · upstream',
    '367121040':'Reported only downriver',
    '316036229':'Passed downtown · downriver'
  };
  const bounds = {downtown:[[43.587,-83.907],[43.605,-83.886]],river:[[43.574,-83.915],[43.648,-83.834]]};
  let map, mapScene, ship, route, basemap='pending', geometry='pending', archive=[], chosen=null, fix=0, spot='wenonah', extent='downtown';
  const pins = new Map(), control = by('track-fix'), announce = by('screen-state');
  const emit = message => { announce.textContent=message; };
  const validPoint = p => Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=43.52&&p[0]<=43.7&&p[1]>=-84&&p[1]<=-83.8;
  const stamp = value => { const n=Date.parse(value); return Number.isFinite(n)?format.format(n):'Time unavailable'; };
  function setText(id, value){by(id).textContent=value;}
  function setExtent(value, doFit=true){
    extent=value;document.querySelectorAll('[data-extent]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.extent===value)));
    if(map&&doFit)map.fitBounds(bounds[value],{padding:[14,14],animate:false,maxZoom:14});
  }
  function chooseSpot(id, pan, fromMap=false){
    if(!spots[id])return;
    spot=id; const info=spots[id];
    document.querySelectorAll('[data-spot]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.spot===id)));
    setText('spot-name',info[0]);setText('spot-description',info[1]);
    by('spot-directions').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(info[2]);by('spot-source').href=info[3];
    pins.forEach((p,k)=>{p.getElement()?.classList.toggle('is-selected',k===id);if(k!==id)p.closeTooltip();});
    const pin=pins.get(id);
    if(map&&pin&&(pan||fromMap)){if(!map.getBounds().pad(-0.08).contains(pin.getLatLng()))setExtent('river');pin.openTooltip();}
    if(pan||fromMap)emit(info[0]+' selected. Place search and access link updated.');
  }
  function mapStatus(){
    if(!map)return;
    const base=basemap==='ready'?'CARTO':basemap==='failed'?'CARTO unavailable':'Loading CARTO…';
    if(geometry==='ready')setText('map-source',basemap==='ready'?'CARTO · local USGS riverbanks':'Local USGS riverbanks · '+base);
    else setText('map-source',base+(geometry==='failed'?' · shore overlay unavailable':''));
  }
  function attachCarto(){
    const ac=new AbortController();const deadline=setTimeout(()=>ac.abort(),5000);
    fetch('/api/carto-basemap-config',{signal:ac.signal,credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('missing config');return r.json()}).then(d=>{
      if(typeof d.key!=='string'||!d.key.trim())throw Error('missing config');
      const layer=L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key='+encodeURIComponent(d.key.trim()),{subdomains:'abcd',maxNativeZoom:19,maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',keepBuffer:1});
      let failed=false, timer;
      function pending(){clearTimeout(timer);failed=false;basemap='pending';mapStatus();timer=setTimeout(()=>{basemap='failed';mapStatus();},5500);}
      layer.on('loading',pending);
      layer.on('tileerror',()=>{failed=true;basemap='failed';mapStatus();});
      layer.on('load',()=>{clearTimeout(timer);const current=[...by('river-map').querySelectorAll('.leaflet-tile-current')];const batch=current.length?current:[...by('river-map').querySelectorAll('.leaflet-tile')];basemap=!failed&&batch.length&&batch.every(img=>img.complete&&img.naturalWidth>0)?'ready':'failed';mapStatus();});
      pending();layer.addTo(map);
    }).catch(()=>{basemap='failed';mapStatus();}).finally(()=>clearTimeout(deadline));
  }
  function addWater(d){
    if(!map)return;
    for(const area of (d.waterAreas||[]))if(Array.isArray(area)&&area.length&&area.every(r=>Array.isArray(r)&&r.length>2&&r.every(validPoint)))L.polygon(area,{pane:'river',color:'#487f93',weight:1.5,fillColor:'#a3d0de',fillOpacity:.68,interactive:false}).addTo(mapScene);
    if(Array.isArray(d.channel)&&d.channel.length>1&&d.channel.every(validPoint))L.polyline(d.channel,{pane:'river',color:'#286f8d',weight:1,dashArray:'3 7',interactive:false}).addTo(mapScene);
    // Commercial terminals are geographic context, not visitor destinations.
    for(const dock of (d.docks||[])){
      if(!validPoint(dock.point)||typeof dock.name!=="string")continue;
      const label=document.createElement("span");label.textContent=dock.name+" · commercial dock, not public";
      L.circleMarker(dock.point,{radius:4,color:"#fff",weight:1,fillColor:"#78451f",fillOpacity:1}).bindTooltip(label,{direction:"top"}).addTo(mapScene);
    }
    for(const item of (d.viewpoints||[])){
      if(!placesSafe(item))continue;
      const icon=L.divIcon({className:'river-pin',html:String(item.number),iconSize:[30,30],iconAnchor:[15,15]});
      const p=L.marker(item.point,{icon,keyboard:true,title:spots[item.id][0],alt:spots[item.id][0]}).on('click',()=>chooseSpot(item.id,false,true));
      p.bindTooltip(spots[item.id][0],{direction:'top',className:'river-spot-label'}).addTo(mapScene);pins.set(item.id,p);
    }
    chooseSpot(spot,false);
  }
  function placesSafe(x){return x&&Object.hasOwn(spots,x.id)&&Number.isInteger(x.number)&&x.number>=1&&x.number<=3&&validPoint(x.point);}
  function makeMap(){
    if(!window.L){setText('map-source','Map unavailable · shore list and archive still usable');return;}
    try{
      by('river-map').replaceChildren();map=L.map('river-map',{scrollWheelZoom:false,dragging:true,touchZoom:true,keyboard:true,zoomControl:true,maxZoom:16,minZoom:11,zoomSnap:.25,maxBounds:[[43.51,-83.98],[43.71,-83.76]],maxBoundsViscosity:1,attributionControl:true,zoomAnimation:false,fadeAnimation:false});
      map.createPane('river');map.getPane('river').style.zIndex='390';mapScene=L.layerGroup().addTo(map);setExtent('downtown');
      L.control.scale({imperial:true,metric:false,maxWidth:110}).addTo(map);
      attachCarto();
    }catch(e){setText('map-source','Map unavailable · use the shore list');map=null;}
  }
  function clearShipLayers(){
    if(ship){ship.remove();ship=null;}if(route){route.remove();route=null;}
  }
  function popupContent(){
    const card=document.createElement('div');card.className='river-popup';
    const name=document.createElement('strong');name.textContent=chosen.vessel.name;
    const time=document.createElement('span');time.textContent='Historical AIS · '+stamp(chosen.fixes[fix].seen);
    card.append(name,time);
    const photo=photos[chosen.mmsi];
    if(photo){
      const im=document.createElement('img');im.src='/saginaw-river-ship-watch/'+photo[0]+'.webp';im.alt=chosen.vessel.name+' reference photograph';im.width=190;im.height=100;
      const credit=document.createElement('a');credit.href=photo[3];credit.textContent='Photo: '+photo[1]+' · '+photo[4];
      card.append(im,credit);
    }
    return card;
  }
  function renderFix(announceNow=false){
    if(!chosen)return;
    const record=chosen.fixes[fix];const at=stamp(record.seen);
    setText('track-time',at);control.setAttribute('aria-valuetext',at);
    by('track-back').disabled=fix===0;by('track-next').disabled=fix===chosen.fixes.length-1;
    if(map){
      if(!ship){
        // Same glyph factory, class contract, centered anchor and selected state as Duluth's shipIcon.
        const v=window.SeawayVesselIcons?.icon(chosen.vessel,{zoom:map.getZoom(),selected:true});
        const [width,height]=v?.size||[56,34];
        const html=v?'<span class="ship-glyph" aria-hidden="true">'+v.html+'</span>':'<span class="ship-fallback" aria-hidden="true">?</span>';
        const className=['river-ship','ship-map-marker','soo-ais-symbol','type-'+(v?.kind||'unknown'),'size-'+(v?.band||'unknown'),'is-selected'].join(' ');
        ship=L.marker(record.point,{zIndexOffset:1000,title:chosen.vessel.name,alt:chosen.vessel.name,keyboard:true,icon:L.divIcon({className,html,iconSize:[width,height],iconAnchor:[Math.round(width/2),Math.round(height/2)],popupAnchor:[0,-Math.round(height/2)]})});
        ship.bindPopup(popupContent,{minWidth:190,maxWidth:220,closeButton:true,autoPanPadding:[12,55]});ship.addTo(map);
      }else{ship.setLatLng(record.point);if(ship.isPopupOpen())ship.setPopupContent(popupContent());}
      if(!map.getBounds().pad(-0.08).contains(record.point))setExtent('river');
    }
    if(announceNow)emit(chosen.vessel.name+' · historical AIS fix '+at+'.');
  }
  function chooseShip(id){
    const next=archive.find(x=>x.mmsi===id);if(!next)return;
    chosen=next;clearShipLayers();fix=next.crossing?Math.max(0,next.fixes.findIndex(x=>x.seen===next.crossing.firstFix?.seen)):next.fixes.length-1;
    control.max=String(next.fixes.length-1);control.value=String(fix);by('track-controls').hidden=false;
    document.querySelectorAll('[data-archive]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.archive===id)));
    setText('map-chip','Historical NOAA AIS · '+next.vessel.name);setText('ship-name',next.vessel.name);
    const v=window.SeawayVesselIcons?.icon(next.vessel);
    setText('ship-stats',(v?.label||'Type not reported')+' · '+(Number.isFinite(next.vessel.lengthMeters)?Math.round(next.vessel.lengthMeters*3.28084)+' ft reported length':'Length not reported'));
    setText('ship-result',next.explanation);by('ship-detail').hidden=false;
    const crossing=next.crossing;
    const title=crossing?(crossing.direction==='upstream'?'Passed Wenonah Park upstream':'Passed Wenonah Park downstream'):'No downtown crossing in this replay';
    setText('decision-title',title);
    setText('decision-copy',crossing?'The selected historical track contains reported positions on both sides of the downtown crossing.':'The selected historical track stays in the lower river; no downtown crossing is established.');
    const evidence=by('crossing-evidence');
    evidence.hidden=false;
    evidence.textContent=crossing?'Reported crossing bracket: '+stamp(crossing.firstFix.seen)+' – '+stamp(crossing.secondFix.seen):'Recorded lower-river positions: '+stamp(next.fixes[0].seen)+' – '+stamp(next.fixes.at(-1).seen);
    chooseSpot(crossing?'wenonah':'smith',false);
    const ph=photos[id], image=by('ship-image');
    by('ship-photo').hidden=!ph;if(ph){
      by('ship-photo').hidden=false;image.alt=next.vessel.name+', reference photograph (not this passage)';image.src='/saginaw-river-ship-watch/'+ph[0]+'.webp';
      const source=document.createElement('a');source.href=ph[3];source.textContent=ph[1];
      const license=document.createElement('a');license.href=ph[5];license.textContent=ph[4];
      by('ship-credit').replaceChildren(document.createTextNode('Reference photo · '+ph[2]+' · '),source,document.createTextNode(' · '),license,document.createTextNode(' · resized.'));
    }
    if(map){
      const lines=(next.lines||[]).filter(l=>Array.isArray(l)&&l.length>1&&l.every(validPoint));
      if(lines.length)route=L.polyline(lines,{pane:'river',color:'#a95323',weight:4,opacity:.9,interactive:false}).addTo(map);
      setExtent(next.crossing?'downtown':'river');
    }
    renderFix(true);
  }
  function clearShip(){
    chosen=null;clearShipLayers();by('track-controls').hidden=true;by('ship-detail').hidden=true;by('crossing-evidence').hidden=true;
    setText('decision-title','Downtown or downriver?');setText('decision-copy','A report at an Essexville dock doesn’t mean a ship will reach Wenonah Park.');chooseSpot('wenonah',false);
    document.querySelectorAll('[data-archive]').forEach(b=>b.setAttribute('aria-pressed','false'));
    setText('map-chip','Shore viewpoints · no live vessel overlay');setExtent('downtown');emit('Back to today. No verified live crossing window.');
  }
  function mountArchive(data){
    if(data?.schema!==2||!Array.isArray(data.samples))throw Error('archive invalid');
    archive=data.samples.filter(s=>s&&Object.hasOwn(labels,s.mmsi)&&s.vessel?.name&&Array.isArray(s.fixes)&&s.fixes.length>0&&s.fixes.every(f=>validPoint(f.point)&&Number.isFinite(Date.parse(f.seen))));
    if(!archive.length)throw Error('archive empty');
    for(const v of archive){const b=document.createElement('button');b.type='button';b.dataset.archive=v.mmsi;b.setAttribute('aria-pressed','false');const note=document.createElement('small');note.textContent=labels[v.mmsi];b.append(document.createTextNode(v.vessel.name),note);b.addEventListener('click',()=>chooseShip(v.mmsi));by('ship-choices').append(b);}
  }
  function camera(){
    const t=by('saginaw-camera-toggle'),box=by('saginaw-camera-player');t.hidden=false;t.addEventListener('click',()=>{
      const open=t.getAttribute('aria-expanded')==='true';box.replaceChildren();box.hidden=open;t.setAttribute('aria-expanded',String(!open));t.textContent=open?'Load camera here':'Close camera';
      if(!open){const f=document.createElement('iframe');f.title='City of Essexville lower-river camera at Smith Park';f.src='https://www.youtube-nocookie.com/embed/zWohYnhiBpg?rel=0&playsinline=1';f.referrerPolicy='strict-origin-when-cross-origin';f.allow='encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;box.append(f);}
    });
  }
  document.querySelectorAll('[data-extent]').forEach(b=>b.addEventListener('click',()=>setExtent(b.dataset.extent)));
  document.querySelectorAll('[data-spot]').forEach(b=>b.addEventListener('click',()=>chooseSpot(b.dataset.spot,true)));
  function setFix(value){if(!chosen)return;fix=Math.max(0,Math.min(chosen.fixes.length-1,Number(value)||0));control.value=String(fix);renderFix(true);}
  control.addEventListener('input',()=>setFix(control.value));
  by('track-back').addEventListener('click',()=>setFix(fix-1));
  by('track-next').addEventListener('click',()=>setFix(fix+1));
  by('track-clear').addEventListener('click',clearShip);
  makeMap();camera();
  fetch('./corridor.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('geometry failed');return r.json()}).then(d=>{addWater(d);geometry='ready';mapStatus();}).catch(()=>{geometry='failed';mapStatus();});
  fetch('./replays.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('archive failed');return r.json()}).then(mountArchive).catch(()=>setText('ship-choices','Recorded ships are unavailable. Current source and public shore links remain available.'));
})();
