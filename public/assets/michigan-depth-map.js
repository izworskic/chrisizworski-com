// An observation is a point on a reporting day, never a trip recommendation.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('sdFind')) return;
  const zone = 'America/Detroit';
  const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(Date.now());
  const dateLabel = date => new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',weekday:'short',timeZone:zone});
  const stamp = t => new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:zone})+' ET';
  const recent = (t,hours) => Date.parse(t) <= Date.now()+300000 && Date.now()-Date.parse(t) < hours*3600000;
  const measured = x => Number.isFinite(x) && x>=0 && x<=300;
  const amount = n => n==='T'?'Trace':measured(n)?n+' in':'Unreported';
  const bucket = n => n==='T'?1:n===0?0:n<3?2:n<6?3:n<12?4:5;
  const rank = n => n==='T' ? 0.001 : n;
  const nameOf = r => r.name.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/(\d)([nesw]{1,3})\b/gi,(_,n,c)=>n+" "+c.toUpperCase()).replace(/\b([nesw]{1,3}|mi|ap|wfo)\b/gi,c=>c.toUpperCase());
  const norm = text => text.replace(/,?\s+(mi|michigan)$/i,'').replace(/[.']/g,'').trim().toLowerCase();
  const track = (action) => {
    try{ if(typeof window.gtag==='function') window.gtag('event','snow_depth_action',{action}); }catch{}
  };
  function node(tag,text,cls) {
    const item=document.createElement(tag);
    if(text!=null)item.textContent=text;
    if(cls)item.className=cls;
    return item;
  }
  function link(label,href,action) {
    const a=node('a',label);
    a.href=href;
    a.onclick=()=>track(action);
    return a;
  }
  async function get(url,signal) {
    const response=await fetch(url,{signal:signal || AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Unavailable');
    return response.json();
  }
  function miles(a,b) {
    const rad=Math.PI/180;
    const q=Math.sin((a.lat-b.lat)*rad/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
    return 7917.52*Math.asin(Math.sqrt(q));
  }
  let places=[], packet=null, day=1, town=null, station=null, problem='', map, markers, bounds;
  let forecast, lastForecast=0, dataRequest=0, userPickedDay=false, dayLoaded=today();
  const params=new URLSearchParams(location.search);
  const initial=params.get('near')||params.get('origin');
  function message(text) {
    $('sdMessage').hidden=!text;
    $('sdMessage').textContent=text;
  }
  let tripPoint=null;
  function updateQuery() {
    tripPoint=null;
    $('sdPin').hidden=true;
    const url=new URL(location.href);
    url.searchParams.delete('near');
    url.searchParams.delete('tripPlace');
    if(town)url.searchParams.set('origin',town.name);
    else url.searchParams.delete('origin');
    history.replaceState(null,'',url);
  }
  function localOutlook() {
    if(forecast)forecast.abort();
    $('sdNext').hidden=!town;
    if(!town)return;
    lastForecast=Date.now();
    const place=town;
    const params=new URLSearchParams({lat:place.lat.toFixed(2),lon:place.lon.toFixed(2)});
    const q=encodeURIComponent(place.name+', MI');
    const task=forecast=new AbortController();
    const timer=setTimeout(()=>task.abort(),14000);
    $('sdNextTitle').textContent='What’s next for '+place.name+'?';
    async function panel(el,api,path,label,describe) {
      const result=node('p','Checking forecast…');
      const source=node('small');
      el.replaceChildren(result,source,link(label,path+'?q='+q,api));
      try{
        const d=await get('/api/'+api+'?'+params,task.signal);
        if(task!==forecast||!recent(d.forecastUpdated,18))throw Error();
        const text=describe(d);
        if(!text)throw Error();
        result.textContent=text;
        source.textContent='NWS forecast updated '+stamp(d.forecastUpdated);
      }catch{
        result.textContent=api==='snow-day'?'School outlook unavailable. Check your district.':'Next snow timing unavailable.';
      }
    }
    Promise.all([
      panel($('sdStorm'),'snow-timeline','/snow-storm-timeline/','See the hourly timeline',d=>{
        if(!d.hours?.length||typeof d.headline!=='string'||d.headline.length>480)return;
        if(d.storm && !(Date.parse(d.storm.end)>Date.now()))return;
        return d.headline;
      }),
      panel($('sdSchool'),'snow-day','/snow-day-calculator/','See snow day factors',d=>{
        const pct=d.estimate?.percent;
        if(!/^\d{4}-\d\d-\d\d$/.test(d.schoolMorning)||d.schoolMorning<today()||d.forecastCoversMorning!==true)return;
        const when=dateLabel(d.schoolMorning);
        if(d.estimate?.onBreak)return when+' may be a school break. Check your district calendar.';
        if(!Number.isFinite(pct)||pct<0||pct>100)return;
        return when+' · '+pct+'% estimated snow day chance. Only your district can confirm a closure.';
      })
    ]).finally(()=>clearTimeout(timer));
  }

  function chooseTown(query,fromURL=false) {
    const matches=places.filter(p=>norm(p.name)===norm(query.trim()));
    const exact=matches.filter(p=>p.kind==='p');
    const candidates=exact.length?exact:matches;
    if(candidates.length!==1){
      if(fromURL)return;
      message(candidates.length?'More than one Michigan town has that name. Choose a nearby town.':'Choose a Michigan town from the list. Use the trip finder below for ZIP codes.');
      return;
    }
    message('');
    town=candidates[0];station=null;
    $('sdTown').value=town.name;
    if(!fromURL){
      $('goodSnowOrigin').value=town.name+', MI';
      updateQuery();
    }
    track(fromURL?'arrival':'town');
    localOutlook();
    render(true);
  }
  $('sdFind').onsubmit=e=>{
    e.preventDefault();
    if(!places.length){message('The town list is unavailable. Pick a station or try the trip finder.');return}
    chooseTown($('sdTown').value);
  };
  $('sdTown').oninput=()=>message('');
  $('sdReset').onclick=()=>{
    town=station=null;
    $('sdTown').value='';
    message('');
    updateQuery();
    localOutlook();
    render(true);
    track('statewide');
  };
  [$('sdPrevious'),$('sdToday')].forEach((button,index)=>{
    button.onclick=()=>{
      userPickedDay=true;
      day=index;
      render(false);
      track(day?'today':'yesterday');
    };
  });

  function select(r) {
    if(town && miles(town,r)>25) {
      town=null;
      $('sdTown').value='';
      updateQuery();
      localOutlook();
    }
    station=r.id;
    message('');
    render(false);
    track('station');
    if($('sdLocal').getBoundingClientRect().bottom>innerHeight || $('sdLocal').getBoundingClientRect().top<0)
      $('sdLocal').scrollIntoView({block:'nearest'});
  }
  function showMap(rows,active,refit) {
    if(!map)return;
    markers.clearLayers();
    if(town)L.circle([town.lat,town.lon],{radius:25*1609.344,color:'#126055',weight:1,dashArray:'5 4',fillOpacity:.04,interactive:false}).addTo(markers);
    let activeMarker;
    const colors=['#ffffff','#a7bdc5','#55c6cc','#1786b0','#354da1','#832b72'];
    for(const r of rows){
      const n=r.days[day][0];
      const close=town && miles(town,r)<=25;
      const marker=L.circleMarker([r.lat,r.lon],{radius:close?8:5.5,fillColor:colors[bucket(n)],fillOpacity:1,color:'#143651',weight:1.1})
        .bindTooltip(node('span',nameOf(r)+' · '+amount(n)),{direction:'top'})
        .on('click',()=>select(r)).addTo(markers);
      if(r===active)activeMarker=marker;
      if(close)L.marker([r.lat,r.lon],{keyboard:false,interactive:false,icon:L.divIcon({className:'sd-reading-label',html:measured(n)?n+'″':'T',iconSize:[38,18],iconAnchor:[19,29]})}).addTo(markers);
    }
    if(activeMarker)activeMarker.bringToFront();
    if(active)L.circleMarker([active.lat,active.lon],{radius:10,color:'#a44000',weight:3,fill:false,interactive:false}).addTo(markers);
    if(town)L.circleMarker([town.lat,town.lon],{radius:3,color:'#152835',fillOpacity:1,weight:1,interactive:false}).addTo(markers);
    if(tripPoint){
      const icon=L.divIcon({className:'sd-trip-pin',html:'<span style="display:grid;place-items:center;width:30px;height:30px;background:#104a3c;color:white;border:2px solid white;box-shadow:0 1px 5px #152835;border-radius:50%;font:bold 18px system-ui">★</span>',iconSize:[30,30]});
      L.marker([tripPoint.lat,tripPoint.lon],{icon,title:tripPoint.name,zIndexOffset:500})
        .bindPopup(node('strong',tripPoint.name+' · destination, not a snow measurement')).addTo(markers);
    }
    if(refit){
      if(tripPoint)map.fitBounds(L.latLng(tripPoint.lat,tripPoint.lon).toBounds(76000),{animate:false});
      else if(town)map.fitBounds(L.latLng(town.lat,town.lon).toBounds(93000),{animate:false});
      else map.fitBounds(bounds,{padding:[8,8],animate:false});
    }
  }
  function stationDetails(r,date) {
    const [depth,snow]=r.days[day];
    const detail=node('div',null,'sd-detail');
    const where=town?' · '+miles(town,r).toFixed(1)+' mi from '+town.name:'';
    detail.append(node('p',nameOf(r)+where,'sd-place'),node('small',dateLabel(date)+' · Station observation'));
    const metrics=node('div',null,'sd-metrics');
    for(const [label,value] of [['On the ground',depth],['New snowfall',snow]]){
      const field=node('div',label);
      field.append(node('strong',amount(value)));
      metrics.append(field);
    }
    detail.append(metrics);
    if(day && measured(depth) && measured(r.days[0][0])){
      const diff=depth-r.days[0][0];
      detail.append(node('p',diff===0?'Same depth as yesterday at this station.':Math.abs(+diff.toFixed(2))+' in '+(diff>0?'deeper':'less')+' than yesterday at this station.'));
    }
    return detail;
  }
  function render(refit) {
    const rows=(packet?.rows||[]).filter(r=>r.days[day][0]!==null);
    rows.sort((a,b)=>rank(b.days[day][0])-rank(a.days[day][0])||a.name.localeCompare(b.name));
    const list=town?rows.filter(r=>miles(town,r)<=25).sort((a,b)=>miles(town,a)-miles(town,b)):rows;
    const selected=list.find(r=>r.id===station);
    const active=selected || (!station&&town?list[0]:null);
    const date=packet?.dates[day];
    $('sdToday').setAttribute('aria-pressed',String(day===1));
    $('sdPrevious').setAttribute('aria-pressed',String(day===0));
    $('sdRetry').hidden=!problem;
    $('sdStamp').textContent=problem || (packet?dateLabel(date)+' · '+rows.length+' reporting stations · ACIS checked '+stamp(packet.checked)+'. Blank areas have no reading.':'Checking station data…');
    $('depth').classList.toggle('sd-chosen',Boolean(town||station));
    const box=$('sdLocal');
    box.replaceChildren(node('h2',town?town.name+' snow depth':station?'Station reading':'Across Michigan'));
    if(active){
      box.append(stationDetails(active,date));
      if(!town&&places.length){
        let nearest, distance=12;
        for(const p of places){
          const mi=miles(p,active);
          if(p.kind==='p'&&mi<distance){distance=mi;nearest=p}
        }
        if(nearest){
          const nearby=node('button','Check '+nearest.name+' · '+distance.toFixed(1)+' mi away');
          nearby.onclick=()=>chooseTown(nearest.name);
          box.append(nearby);
        }
      }
    }
    else if(!packet)box.append(node('p',problem?'The station feed is unavailable. Try the trip finder or check NOAA below.':'Waiting for daily station reports…'));
    else if(station){
      const original=packet.rows.find(r=>r.id===station);
      box.append(node('p',(original?nameOf(original):'This station')+' has no depth reading for '+dateLabel(date)+'. Choose another station or day.'));
    }else if(!list.length){
      box.append(node('p','No depth readings '+(town?'within 25 miles of '+town.name:'in Michigan')+' for '+dateLabel(date)+'. Check the other day. Missing reports do not mean bare ground.'));
    }else{
      const measurable=list.filter(r=>measured(r.days[day][0])&&r.days[day][0]>0);
      if(measurable.length){
        const max=measurable[0].days[day][0];
        const leaders=measurable.filter(r=>r.days[day][0]===max);
        const label=leaders.length===1?nameOf(leaders[0]):leaders.length+' stations';
        box.append(node('p','Deepest reading · '+amount(max)+' at '+label,'sd-peak'));
      }
      box.append(node('p',measurable.length+' of '+list.length+' stations measured snow depth above zero on '+dateLabel(date)+'. Tap a dot or choose a station below to compare new snow with what stayed on the ground.'));
    }
    if(town){
      const actions=node('div',null,'sd-actions');
      actions.append(link('Snowfall reports for '+town.name,'/michigan-snow-totals/?town='+encodeURIComponent(town.name)+'&window=168h','reported'),
        link('Find a winter trip','#best-snow','trip'),
        link('Compare outings and fishing waters','#winter-trip','compare'));
      box.append(actions);
    }
    const group=$('sdList');
    group.replaceChildren();
    if(list.length){
      group.append(node('h3',town?'Stations within 25 miles':'Deepest reported snow'));
      const more=node('details');
      more.append(node('summary','All '+list.length+' stations'));
      list.forEach((r,i)=>{
        const btn=node('button',null,'sd-row');
        btn.type='button';
        btn.setAttribute('aria-pressed',String(r===active));
        btn.append(node('span',nameOf(r)+(town?' · '+miles(town,r).toFixed(1)+' mi':'')),node('b',amount(r.days[day][0])));
        btn.onclick=()=>{
          select(r);
          $('sdLocal').setAttribute('tabindex','-1');
          $('sdLocal').focus({preventScroll:true});
        };
        (i<4?group:more).append(btn);
      });
      if(list.length>4){more.firstChild.textContent='Show '+(list.length-4)+' more stations';group.append(more)}
    }
    showMap(rows,active,refit);
  }
  async function load() {
    const id=++dataRequest;
    problem='';
    $('sdRetry').hidden=true;
    $('sdStamp').textContent='Checking daily Michigan snow measurements…';
    try{
      const result=await get('/api/michigan-snow-depth');
      if(id!==dataRequest)return;
      const previous=new Date(Date.parse(today())-86400000).toISOString().slice(0,10);
      if(!recent(result.checked,3)||result.dates?.[1]!==today()||result.dates[0]!==previous||!Array.isArray(result.rows))throw Error();
      if(result.rows.some(r=>!r||!Number.isInteger(r.id)||typeof r.name!=='string'||
        !Number.isFinite(r.lat)||!Number.isFinite(r.lon)||!Array.isArray(r.days)||r.days.length!==2||
        !r.days.every(d=>Array.isArray(d)&&d.length===2&&d.every(v=>v===null||v==='T'||measured(v)))))throw Error();
      packet=result;
      dayLoaded=today();
      if(!userPickedDay)day=packet.rows.some(r=>r.days[1][0]!==null)||!packet.rows.length?1:0;
    }catch{
      if(id!==dataRequest)return;
      packet=null;
      problem='Station readings are unavailable or out of date.';
    }
    render(false);
  }
  $('sdRetry').onclick=load;
  const refresh=()=>{
    if(document.hidden)return;
    if(town && Date.now()-lastForecast>=3600000)localOutlook();
    if(today()!==dayLoaded || (packet && !recent(packet.checked,1))){
      packet=null;render(false);load();
    }
  };
  document.addEventListener('visibilitychange',refresh);
  setInterval(refresh,15*60000);
  load();

  get('/assets/michigan-places.json').then(d=>{
    places=d.places.filter(r=>r[3]!=='c').map(([name,lat,lon,kind])=>({name,lat,lon,kind}));
    for(const name of new Set(places.map(p=>p.name))) $('sdPlaces').append(new Option(name,name));
    if(initial && !$('sdTown').value && !station)chooseTown(initial,true);
    else if(station)render(false);
  }).catch(()=>message('Town lookup is offline. Choose a station below.'));
  if(params.has('tripPlace'))get('/assets/winter-trip-catalog.json').then(list=>{
    const item=list.find(x=>x.id===params.get('tripPlace')&&x.mode!=='fish');
    if(!item||!new URLSearchParams(location.search).has('tripPlace'))return;
    tripPoint=item;
    $('sdPin').replaceChildren(node('strong','★ '+item.name+' · '),link('Back to trip comparison','#winter-trip','resume'));
    $('sdPin').hidden=false;
    render(true);
  }).catch(()=>{ /* A missing itinerary does not block the station layer. */ });
  get('/assets/michigan-ski-outline.json').then(outline=>{
    map=L.map('sdMap',{scrollWheelZoom:false,zoomSnap:.1,minZoom:4,maxZoom:11,zoomAnimation:false,attributionControl:false});
    const land=L.geoJSON({type:outline.type,coordinates:outline.coordinates},{style:{color:'#82a5ab',weight:1.2,fillColor:'#fffcf2',fillOpacity:1},interactive:false}).addTo(map);
    bounds=land.getBounds();
    map.setMaxBounds(bounds.pad(.5));
    for(const [label,lat,lon] of [['Houghton',47.11,-88.57],['Marquette',46.55,-87.39],['Sault Ste. Marie',46.48,-84.34],['Traverse City',44.75,-85.62],['Alpena',45.06,-83.43],['Bay City',43.59,-83.89],['Grand Rapids',42.96,-85.66],['Detroit',42.33,-83.05]]){
      L.marker([lat,lon],{interactive:false,keyboard:false,icon:L.divIcon({className:'sd-label',html:label,iconSize:[82,14],iconAnchor:[41,-7]})}).addTo(map);
    }
    markers=L.layerGroup().addTo(map);
    render(true);
    map.on('resize',()=>render(true));
  }).catch(()=>{
    map=null;
    $('sdMap').textContent='The map is unavailable. Use the station list or town lookup.';
    $('sdMap').classList.add('sd-no-map');
  });
})();
