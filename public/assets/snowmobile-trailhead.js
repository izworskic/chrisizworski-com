// One map instance. Moving it into a native dialog preserves the drawn route,
// keyboard focus and spot on the page. Only public map choices are shareable.
(function(){
  const byId=id=>document.getElementById(id);
  const frame=byId('trail-frame'),screen=byId('trail-screen');
  const expand=byId('map-expand'),share=byId('map-share');
  const field=byId('trail-link'),message=byId('trail-shared');
  const select=byId('k-town');
  let revision=0;
  function resetShare(){
    revision++;
    field.value='';
    byId('trail-copy').hidden=true;
    message.textContent='';
  }
  // Keep the selected number and restriction count above the map even on
  // a short screen. Move secondary actions in DOM order for keyboard users.
  function placeLinks(){
    const group=byId('selection-resources');
    if(group)(screen.open?frame:byId('k-selection')).append(group);
  }
  function clearSelection(){
    byId('selection-resources')?.remove();
    resetShare();
  }
  function publicLink(){
    const url=new URL(location.pathname,location.origin);
    const key=select.value;
    url.hash='map';
    if(key==='restriction'&&location.hash.startsWith('#restriction-'))url.hash=location.hash;
    else if(key.startsWith('trail-'))url.searchParams.set('trail',key.slice(6));
    else if(key.startsWith('club-'))url.searchParams.set('club',key.slice(5));
    else if(key&&key!=='restriction')url.searchParams.set('town',key);
    return url.href;
  }
  function attach(map,fresh){
    byId('toggleSnowDepth').disabled=false;
    share.hidden=false;
    share.onclick=async()=>{
      if(!fresh())return;
      resetShare();
      const link=publicLink(),current=revision;
      try{
        await navigator.clipboard.writeText(link);
        if(current===revision)message.textContent='Map link copied. Only the selected area or trail is included.';
      }catch{
        if(current!==revision)return;
        byId('trail-copy').hidden=false;
        field.value=link;field.focus();field.select();
      }
    };
    if(typeof screen.showModal!=='function')return;
    expand.hidden=false;
    const size=()=>map.invalidateSize({animate:false});
    const drag=byId('mapMoveToggle');
    let restoreDrag=false;
    expand.onclick=()=>{
      if(screen.open){screen.close();return;}
      screen.append(frame);
      expand.textContent='Close';
      screen.showModal();
      screen.scrollTop=0;
      placeLinks();
      restoreDrag=!drag.hidden&&drag.getAttribute('aria-pressed')==='false';
      if(restoreDrag)drag.click();
      expand.focus({preventScroll:true});
      size();
    };
    screen.onclose=()=>{
      if(restoreDrag&&drag.getAttribute('aria-pressed')==='true')drag.click();
      screen.before(frame);
      placeLinks();
      expand.textContent='Full map';
      size();
      expand.focus({preventScroll:true});
    };
    // Recalculate Leaflet's canvas on phone rotation and dialog resizing.
    if(window.ResizeObserver)new ResizeObserver(size).observe(byId('map'));
  }
  function jump(node,label,href){
    const a=document.createElement('a');
    a.textContent=label;a.href=href;
    if(href.startsWith('#'))a.onclick=e=>{
      if(!screen.open)return;
      e.preventDefault();
      screen.addEventListener('close',()=>{location.hash=href;},{once:true});
      screen.close();
    };
    node.append(a);
  }
  function selection(line,features,town){
    const resources=document.createElement('div');
    resources.id='selection-resources';
    if(town){
      line.hidden=false;
      line.textContent=town.name+' · Town center';
      jump(resources,'Local report ↓','#'+town.id);
      line.append(resources);
      placeLinks();
      return;
    }
    const closed=new Set(),sources=new Map();
    for(const f of features){
      const p=f.properties;
      if(p.band==='CLOSED'&&p.trailNetwork)closed.add(p.trailNetwork.trim());
      const source=window.KeweenawMap.sourceFor(f);
      if(source)sources.set(source[0],source[1]);
    }
    const actions=document.createElement('div');actions.className='selection-links';
    for(const name of closed)jump(actions,name+' restrictions','#restriction-'+encodeURIComponent(name));
    if(select.value.startsWith('trail-'))jump(actions,'Check parking','#parkingPlanner');
    if(!sources.size)jump(actions,'Regional reports ↓','#ride-reports');
    resources.append(actions);
    if(sources.size){
      const group=document.createElement('details');
      const summary=document.createElement('summary');
      summary.textContent='Club reports for these segments ('+sources.size+')';
      group.append(summary);
      for(const [name,url] of sources)jump(group,name+' ↗',url);
      group.append('Check dates and coverage. Some segments may have no matching club.');
      resources.append(group);
    }
    line.append(resources);
    placeLinks();
  }
  function expire(){
    resetShare();
    share.hidden=true;
    if(screen.open)screen.close();
    expand.hidden=true;
    byId('mapMoveToggle').hidden=true;
  }
  window.SledTrailhead={attach,clearSelection,selection,expire};
})();
