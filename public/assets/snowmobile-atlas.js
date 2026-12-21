/* The regional links and dated overview work independently of conditions and road tiles. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const select=$('ride-region'),frame=$('state-map');
  if(!select||!frame)return;
  const hubs=[...select.options].map(o=>({key:o.value,label:o.textContent,town:o.dataset.town,
    lat:Number(o.dataset.lat),lon:Number(o.dataset.lon),source:o.dataset.report}));
  if(!hubs.length)return;
  const find=key=>hubs.find(r=>r.key===key);
  const fromHash=()=>find(location.hash.replace(/^#ride-/,''));
  const original=find(select.value)||hubs[0];
  let hub=fromHash()||original,depths=null,bundle=null,clubs=new Map(),pending=true,depthPending=false;
  let driveUrl=null,depthRun=0,map=null,roads=null,overview=null;
  const markers=new Map();
  const originalImage=frame.querySelector('img');
  const day=date=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00Z'));
  const time=iso=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'}).format(new Date(iso));
  const inches=value=>value==='T'?'Trace':Number.isFinite(value)?Number(value.toFixed(1))+'″':'—';
  function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
  function status(text){$('atlas-status').hidden=!text;$('atlas-status').textContent=text;}
  function setLinks(){
    const base=driveUrl?driveUrl(hub):'/snowmobile/regions/'+hub.key+'.html';
    $('ride-open').href=base+'#map';
    $('ride-open').textContent='Open '+hub.label+' trail map →';
    $('ride-parking').href=base+'#parkingPlanner';
    $('ride-plan-link').href=base+'#ride-plan';
    $('ride-source').href=hub.source;
    return base;
  }
  function render(){
    const base=setLinks();
    const model=window.SnowmobileRide;
    if(!model||!window.SnowmobileComparison)return;
    const check=clubs.get(hub.key);
    const info=model.report(hub,bundle,depths,check?.data);
    const answer=$('ride-answer');
    const loading=pending&&!info.checked;
    const title=loading?'Checking '+hub.label+'…':info.title;
    const reason=loading?'You can open the trail map while reports load.':info.reason;
    // Avoid replacing focused links when club or drive data arrives.
    const signature=JSON.stringify([hub.key,title,reason,info.trails,info.checked,base]);
    if(answer.dataset.signature!==signature){
      answer.dataset.signature=signature;
      answer.dataset.state=info.state;
      answer.replaceChildren(element('strong',title));
      if(info.trails.length){
        const nav=element('div','');nav.className='ride-restrictions';
        for(const trail of info.trails){
          const link=element('a',trail);
          link.href=base+'#restriction-'+encodeURIComponent(trail);
          link.setAttribute('aria-label','Locate '+trail+' restrictions on the regional map');
          nav.append(link);
        }
        answer.append(nav);
      }
      answer.append(element('p',reason));
      if(info.checked)answer.append(element('small','Trail check · '+time(info.checked)));
    }
    const snow=$('ride-snow'),station=info.station;
    snow.hidden=false;
    snow.replaceChildren(element('strong','Snow near '+hub.town));
    if(station){
      const readings=element('dl','');
      const pair=(label,value)=>{const group=element('div','');group.append(element('dt',label),element('dd',value));readings.append(group);};
      pair('On ground',inches(station.depth));
      pair('Daily snowfall',inches(station.snow));
      const outlook=info.outlook?.days[0];
      if(outlook&&Number.isFinite(outlook.snowInches)&&outlook.snowInches>=0)pair('Forecast 24h',inches(outlook.snowInches));
      snow.append(readings);
      const away=station.distance<1?'under 1 mi':Math.round(station.distance)+' mi';
      const name=station.name.toLowerCase().replace(/\b[a-z]/g,s=>s.toUpperCase());
      snow.append(element('small','ACIS · '+day(station.date)+' · '+name+' · '+away+' from '+hub.town));
      if(outlook&&Number.isFinite(outlook.snowInches)&&outlook.snowInches>=0)snow.append(element('small','NWS · 24 hours from '+time(outlook.startAt)));
    }
    snow.append(element('p',depthPending&&!station?'Checking nearby snow stations…':info.change));
    const posting=info.groom||info.posting;
    $('ride-club').textContent=info.groom?posting.name+' · Groomed '+day(posting.lastGroomedAt)+'. Check the stretches covered.':
      posting?posting.name+' posted '+day(posting.reportedAt)+'. No recent grooming date verified.':
      !check?.done&&(pending||!!info.checked)?'Checking local reports…':'No recent grooming date verified. Check the club’s latest post.';
    $('ride-retry').hidden=pending||depthPending||Boolean(info.checked&&station&&info.club&&info.state!=='unknown');
  }
  function choose(next,remember){
    if(!next)return;
    hub=next;select.value=hub.key;
    if(remember&&location.hash!=='#ride-'+hub.key)history.pushState(null,'','#ride-'+hub.key);
    for(const [key,marker] of markers){
      const node=marker.getElement();
      node.classList.toggle('chosen',key===hub.key);
      node.setAttribute('aria-pressed',String(key===hub.key));
    }
    if(map&&map.getZoom()>map.getMinZoom()&&!map.getBounds().pad(-.12).contains([hub.lat,hub.lon]))map.panTo([hub.lat,hub.lon],{animate:false});
    render();
  }
  function showRoads(on){
    $('atlas-roads').setAttribute('aria-pressed',String(on));
    $('atlas-roads').textContent=on?'Trail map':'Road map';
    frame.classList.toggle('show-roads',on);
    $('atlas-caption').hidden=on;
    status('');
    if(!on){roads.remove();return;}
    roads.addTo(map);
  }
  function initialize(){
    if(!window.L)throw Error('Map controls unavailable');
    const coarse=matchMedia('(pointer:coarse)').matches;
    map=L.map(frame,{zoomControl:false,scrollWheelZoom:false,doubleClickZoom:!coarse,dragging:!coarse,zoomSnap:.1,zoomDelta:1,
      zoomAnimation:false,fadeAnimation:false,maxZoom:9,maxBounds:[[40,-94],[51,-78]]});
    function fit(){
      map.invalidateSize({animate:false});
      map.setMinZoom(3);
      const tight=map.getSize().x<530;
      map.fitBounds([[43.28,-90.55],[47.85,tight?-82.47:-82.86]],{padding:[8,12],animate:false});
      map.setMinZoom(map.getZoom());
    }
    fit();
    originalImage.remove();
    L.control.zoom({position:'bottomleft'}).addTo(map);
    map.attributionControl.setPrefix(false);
    overview=L.imageOverlay(originalImage.src,[[41,-92],[49,-80]],{pane:'mapPane',className:'sled-overview',alt:'Michigan DNR trail overview',zIndex:100})
      .on('error',()=>status('Trail drawing unavailable. Choose a hub or use the riding area list.')).addTo(map);
    roads=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:12,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
    roads.on('tileerror',()=>{
      if(map.hasLayer(roads)){
        showRoads(false);
        status('Road tiles failed. The trail overview is back. Choose Road map to retry.');
      }
    });
    for(const [name,lat,lon] of [['Lake Superior',47.38,-86.1],['Lake Michigan',44.46,-87.52]]){
      const icon=L.divIcon({className:'atlas-lake',html:element('em',name),iconSize:[0,0]});
      L.marker([lat,lon],{icon,interactive:false,keyboard:false,zIndexOffset:-1000}).addTo(map);
    }
    const sides={'eastern-up':'above','central-western-up':'below','keweenaw-copper-country':'above',
      'grayling-gaylord':'right','northwest-michigan':'left','northeast-sunrise':'right','west-michigan':'left'};
    for(const r of hubs){
      const label=element('span',r.town);label.className='pin-label';
      const icon=L.divIcon({className:'sled-pin '+sides[r.key],iconSize:[2,2],iconAnchor:[1,1],html:label});
      const marker=L.marker([r.lat,r.lon],{icon,keyboard:true,title:r.town+' · '+r.label,autoPanOnFocus:false}).addTo(map);
      const node=marker.getElement();
      node.setAttribute('aria-label',r.town+', '+r.label+' trail report');
      node.setAttribute('aria-controls','ride-info');
      marker.on('click',()=>choose(r,true));
      node.addEventListener('keydown',e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(r,true);}
      });
      markers.set(r.key,marker);
    }
    $('atlas-fit').hidden=false;
    $('atlas-fit').onclick=fit;
    $('atlas-roads').hidden=false;
    $('atlas-roads').onclick=()=>showRoads(!map.hasLayer(roads));
    $('atlas-move').hidden=!coarse;
    $('atlas-move').onclick=()=>{
      const on=!map.dragging.enabled();
      if(on)map.dragging.enable();else map.dragging.disable();
      $('atlas-move').setAttribute('aria-pressed',String(on));
      $('atlas-move').textContent=on?'Done':'Pan';
    };
    if(window.ResizeObserver){
      let lastWidth=frame.clientWidth;
      new ResizeObserver(()=>{
        if(frame.clientWidth!==lastWidth){lastWidth=frame.clientWidth;fit();}
        else map.invalidateSize({animate:false});
      }).observe(frame);
    }
  }
  async function loadDepth(){
    const run=++depthRun;
    depthPending=true;render();
    try{
      const response=await fetch('/api/michigan-snow-depth',globalThis.AbortSignal?.timeout?{signal:AbortSignal.timeout(10000)}:undefined);
      const result=response.ok?await response.json():null;
      if(run===depthRun)depths=result;
    }catch{if(run===depthRun)depths=null;}
    finally{if(run===depthRun){depthPending=false;render();}}
  }
  try{initialize();}
  catch{
    map?.remove();map=null;markers.clear();frame.replaceChildren(originalImage);
    status('Interactive controls unavailable. Select a riding area below.');
  }
  select.disabled=false;
  select.onchange=()=>choose(find(select.value),true);
  window.addEventListener('popstate',()=>{if(!location.hash||fromHash())choose(fromHash()||original,false);});
  for(const event of ['pageshow','focus'])window.addEventListener(event,render);
  window.addEventListener('hashchange',()=>{
    if(location.hash==='#route-break-title'||location.hash==='#route-break-form')$('corridor-check').open=true;
  });
  if(location.hash.startsWith('#route-break'))$('corridor-check').open=true;
  window.SnowmobileAtlas={
    update(data,checks,url,busy=false){
      bundle=data;clubs=checks;driveUrl=url;pending=busy;render();
    },loadDepth
  };
  choose(hub,false);
  loadDepth();
  setInterval(render,60000);
})();
