/* Welland Canal watch desk. Deliberately avoids speculative lock ETAs. */
(function () {
  'use strict';
  const API = '/api/welland-canal';
  const ZONE = 'America/Toronto';
  const LOCKS = [
    {id:'1',name:'Lock 1',lat:43.217484,lon:-79.212992,place:'St. Catharines',note:'Northern lift lock. Shore access varies; use established public paths.'},
    {id:'2',name:'Lock 2',lat:43.193131,lon:-79.202178,place:'St. Catharines',note:'Near the central St. Catharines canal reach.'},
    {id:'3',name:'Lock 3',lat:43.155230,lon:-79.193058,place:'St. Catharines',note:'Museum and public observation platform — easiest first stop.',url:'https://www.stcatharines.ca/arts-culture-and-events/st-catharines-museum-and-welland-canals-centre/visiting-us/'},
    {id:'4',name:'Lock 4',lat:43.1426,lon:-79.1920,place:'Thorold flight locks',note:'Twin flight complex; approximate map center.'},
    {id:'5',name:'Lock 5',lat:43.1379,lon:-79.1919,place:'Thorold flight locks',note:'Twin flight complex; approximate map center.'},
    {id:'6',name:'Lock 6',lat:43.134283,lon:-79.191899,place:'Thorold flight locks',note:'Twin flight complex; approximate map center.'},
    {id:'7',name:'Lock 7',lat:43.123446,lon:-79.193895,place:'Thorold',note:'Lock 7 Viewing Centre gives a view of the flight locks.',url:'https://www.thorold.ca/recreation-culture-community/canals/lock-7-viewing-centre/'},
    {id:'8',name:'Lock 8',lat:42.899122,lon:-79.246166,place:'Port Colborne',note:'Gateway Park and the Lake Erie end of the route.'}
  ];
  // Photography is from licensed Wikimedia Commons files. Specific vs.
  // representative views are explicitly distinguished in their captions.
  // Maintain visible author/license links when adding or replacing photos.
  const LOCK_PHOTOS = {
    north1:{kind:'photo',subjectLock:'1',view:'exact',
      src:'/assets/welland/photos/north1.jpg',remote:'https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/Welland_Canal_Lock_1_Port_Weller.JPG/800px-Welland_Canal_Lock_1_Port_Weller.JPG',
      alt:'Welland Canal Lock 1 at Port Weller, St. Catharines',
      caption:'Lock 1 · Port Weller, northern Welland Canal',
      credit:'Balcer',license:'CC BY-SA 3.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/',
      source:'https://commons.wikimedia.org/wiki/File:Welland_Canal_Lock_1_Port_Weller.JPG'
    },
    north2:{kind:'photo',subjectLock:'2',view:'exact',
      src:'/assets/welland/photos/north2.jpg',remote:'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Thunder_Bay_out_of_Lock_2_2013-08-01_IMG_1091.jpg/800px-Thunder_Bay_out_of_Lock_2_2013-08-01_IMG_1091.jpg',
      alt:'Freighter Thunder Bay emerging from Welland Canal Lock 2',
      caption:'A ship emerging from Lock 2 · St. Catharines',
      credit:'Cpfan776',license:'CC BY-SA 3.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/',
      source:'https://commons.wikimedia.org/wiki/File:Thunder_Bay_out_of_Lock_2_2013-08-01_IMG_1091.jpg'
    },
    north3:{kind:'photo',subjectLock:'3',view:'exact',
      src:'/assets/welland/photos/north3.jpg',remote:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Welland_Canal_Lock_3_from_observation_deck.jpeg/800px-Welland_Canal_Lock_3_from_observation_deck.jpeg',
      alt:'View of Welland Canal Lock 3 from the public observation deck',
      caption:'Lock 3 · photographed from the public viewing platform',
      credit:'Dough4872',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
      source:'https://commons.wikimedia.org/wiki/File:Welland_Canal_Lock_3_from_observation_deck.jpeg'
    },
    thorold:{kind:'photo',subjectLock:'7',view:'exact',
      src:'/assets/welland/photos/thorold.jpg',remote:'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Welland_Canal_Lock_7.jpg/800px-Welland_Canal_Lock_7.jpg',
      alt:'Welland Canal Lock 7 at Thorold, near the twin flight locks',
      caption:'Lock 7 chamber · Thorold, Ontario',
      credit:'Gogerr',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
      source:'https://commons.wikimedia.org/wiki/File:Welland_Canal_Lock_7.jpg'
    },
    south8:{kind:'photo',subjectLock:'8',view:'contextual',
      src:'/assets/welland/photos/south8.jpg',remote:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Lock_8_Gateway_Park-Port_Colborne-Ontario-20220317.jpg/800px-Lock_8_Gateway_Park-Port_Colborne-Ontario-20220317.jpg',
      alt:'Lock 8 Gateway Park in Port Colborne, at the Lake Erie end of the Welland Canal',
      caption:'Nearby Lock 8 Gateway Park · park photo, NOT the Lock 8 chamber',
      credit:'Mhsheikholeslami',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
      source:'https://commons.wikimedia.org/wiki/File:Lock_8_Gateway_Park-Port_Colborne-Ontario-20220317.jpg'
    }
  };
    // The triptych below replaces a demonstrably incorrect, repeated Lock 7
    // photo for Locks 4–6. Engineering schematics are not camera photographs.
    // Each panel highlights the exact lock, with NOAA-published lift values.
    // Definitions added through Object.assign to preserve licensed photo audit.
  // Real documentary photography for the Thorold flight. USACE aerial views
  // depict the group of chambers rather than a uniquely isolated lock; captions
  // make that limitation explicit. Lock 5's 1916 LOC photo is historical.
  // This replaces diagrams as the primary view; the original SVGs remain in
  // the repository for engineering interpretation and offline reference.
  Object.assign(LOCK_PHOTOS,{
    flight4:{kind:'photo',subjectLock:'4',view:'flight-group',
      src:'https://commons.wikimedia.org/wiki/Special:Redirect/file/Welland_Canal_locks.png?width=1007',
      alt:'Actual photograph of Welland Canal Lock 4 within the Thorold flight aerial panorama, also showing Locks 5 and 6',
      caption:'Lock 4 · the lower chamber is part of this real Thorold flight aerial (shared view of Locks 4–6)',
      credit:'U.S. Army Corps of Engineers',license:'Public domain (USGov)',licenseUrl:'https://commons.wikimedia.org/wiki/File:Welland_Canal_locks.png',
      source:'https://commons.wikimedia.org/wiki/File:Welland_Canal_locks.png'
    },
    flight5:{kind:'photo',subjectLock:'5',view:'historical',
      src:'https://cdn.loc.gov/service/pnp/cph/3a40000/3a44000/3a44700/3a44706r.jpg',
      alt:'1916 documentary photograph of excavated rock faces during construction of Welland Canal Lock 5',
      caption:'Lock 5 · construction of the actual chamber, photographed in 1916 (historical, not current)',
      credit:'Bain News Service / Library of Congress',license:'No known publication restrictions',licenseUrl:'https://www.loc.gov/pictures/item/2007681023/',
      source:'https://commons.wikimedia.org/wiki/File:Welland_ship_canal_-_channelled_faces_for_pit_for_lock_no._5_LCCN2007681023.jpg'
    },
    flight6:{kind:'photo',subjectLock:'6',view:'flight-group',
      src:'https://commons.wikimedia.org/wiki/Special:Redirect/file/Welland_Canal_locks.png?width=960',
      alt:'Actual photograph of Welland Canal Lock 6 within the Thorold flight aerial panorama, also showing Locks 4 and 5',
      caption:'Lock 6 · visible in this real Thorold flight aerial (same source panorama as Lock 4)',
      credit:'U.S. Army Corps of Engineers',license:'Public domain (USGov)',licenseUrl:'https://commons.wikimedia.org/wiki/File:Welland_Canal_locks.png',
      source:'https://commons.wikimedia.org/wiki/File:Welland_Canal_locks.png'
    }
  });
  const LOCK_STORIES = {
    '1':{photo:'north1',segment:'NORTHERN LIFT · LAKE ONTARIO',explainer:'Lock 1 is the canal’s northern gateway near Port Weller. An upbound vessel begins its climb toward Lake Erie here, moving from the lower Lake Ontario level into the first raised reach of the canal. It is the opening chapter of the eight-lock journey.',tip:'View from designated public areas only; shoreline access varies.'},
    '2':{photo:'north2',segment:'NORTHERN LIFT · ST. CATHARINES',explainer:'Lock 2 continues the stepped ascent south of Port Weller. Each chamber holds a vessel while water levels change, then opens to the next section of canal. The process explains how very large ships navigate a landscape that rises sharply toward Lake Erie.',tip:'A working lock, not a confirmed public viewing facility. Verify access locally.'},
    '3':{photo:'north3',segment:'NORTHERN LIFT · PUBLIC VIEWING',explainer:'Lock 3 is the canal’s best-established public introduction. Beside it, the St. Catharines Museum and Welland Canals Centre offers a viewing platform where visitors can watch freighters enter the chamber and rise or descend. The official Seaway schedule helps you time a visit, but ship arrival times can change.',tip:'Best documented first visit: the museum and Lock 3 viewing platform.'},
    '4':{photo:'flight4',segment:'THOROLD · TWIN FLIGHT',explainer:'Lock 4 marks the lower entry to the extraordinary Thorold twin flight. Locks 4, 5 and 6 form connected steps that carry ships roughly 43 metres up or down the Niagara Escarpment. Parallel chambers let traffic in opposite directions pass through the flight without sharing one chamber.',tip:'The photograph shows the full Thorold flight including Lock 4, not an isolated close-up. Use the Lock 7 Viewing Centre for the wider context.'},
    '5':{photo:'flight5',segment:'THOROLD · TWIN FLIGHT',explainer:'Lock 5 is the middle step of the Thorold flight, between Locks 4 and 6. Instead of a single enormous lift, the canal distributes the escarpment climb across successive lock chambers. Watching the sequence helps make sense of the engineering behind the Welland Canal.',tip:'The photograph documents construction of the actual Lock 5 chamber in 1916, not its present condition. Visit the Lock 7 Viewing Centre to appreciate the working flight today.'},
    '6':{photo:'flight6',segment:'THOROLD · TWIN FLIGHT',explainer:'Lock 6 completes the three-step flight as upbound ships continue toward the summit of the canal. The paired design of Locks 4 through 6 helps manage traffic through one of the waterway’s most dramatic elevation changes. Lock 7 is the next lift south of this complex.',tip:'This real aerial photograph shows the whole three-lock flight, including Lock 6; it is a second use of the Lock 4 panorama, not a separate chamber photograph.'},
    '7':{photo:'thorold',segment:'THOROLD · ESCARPMENT SUMMIT',explainer:'Lock 7 is the last lift for upbound ships as they reach the high canal level. Thorold’s Lock 7 Viewing Centre sits above the Niagara Escarpment and provides a perspective on ships moving through Locks 4, 5, 6 and 7. It is a strong place to appreciate the whole engineered climb.',tip:'The City of Thorold publishes seasonal Viewing Centre details; confirm hours before visiting.'},
    '8':{photo:'south8',segment:'PORT COLBORNE · LAKE ERIE',explainer:'Lock 8 has a different job from the seven lift locks to its north. At Port Colborne, it helps regulate the connection with Lake Erie, making a comparatively small water-level adjustment depending on conditions. Gateway Park provides a public viewing area near this remarkable, long control lock.',tip:'Gateway Park includes a viewing platform. Check local visitor information for facilities and current access.'}
  };
  // One-tap explanation contract: a lock always answers WHAT and WHERE
  // without making the user open another panel or guess at map clusters.
  const LOCK_QUICK = {
    '1':{cue:'Lake Ontario',answer:'The first lift. Ships leaving Lake Ontario begin climbing toward Lake Erie here.'},
    '2':{cue:'Second lift',answer:'Another step upward. This chamber raises or lowers a ship before it enters the next canal reach.'},
    '3':{cue:'Museum view',answer:'The best documented first viewing stop: watch large ships rise or descend beside the canal museum.'},
    '4':{cue:'Flight begins',answer:'The first of three connected Thorold flight locks that carry ships up the Niagara Escarpment.'},
    '5':{cue:'Middle flight',answer:'The middle chamber of the Thorold flight. Ships climb the escarpment one lock at a time.'},
    '6':{cue:'Flight ends',answer:'The third and final chamber of the Thorold flight, completing most of the steep climb.'},
    '7':{cue:'Thorold views',answer:'The last major lift on the climb. A public viewing centre overlooks Locks 4 through 7.'},
    '8':{cue:'Lake Erie',answer:'The regulating lock near Lake Erie. It adjusts for water-level differences rather than the big climb.'}
  };
  // Visitor sites and opening advice come from the municipal authorities.
  // This static data is not a forecast or an AIS-derived lock appointment.
  const WATCH_SPOTS={
    '3':{title:'Lock 3 · St. Catharines',
      description:'The strongest first visit: stand above the working chamber on the museum viewing platform while freighters enter or leave. If no ship comes through, the canal history galleries make the stop worthwhile.',
      practical:'St. Catharines Museum, 1932 Welland Canals Parkway. Museum normally 9 a.m.–5 p.m. daily, admission by donation. Check holiday closures and current platform access.',
      directions:'https://www.google.com/maps/search/?api=1&query=St+Catharines+Museum+Welland+Canals+Centre',
      official:'https://www.stcatharines.ca/arts-culture-and-events/st-catharines-museum-and-welland-canals-centre/visiting-us/'},
    '7':{title:'Lock 7 · Thorold',
      description:'For the scale of the Niagara Escarpment climb, head to Thorold. From the established Lock 7 viewing area you can appreciate the layout of the dramatic three-lock flight below.',
      practical:'Lock 7 Viewing Centre, 50 Chapel Street South, Thorold. Visitor-centre hours may be seasonal; confirm building and exterior viewing access.',
      directions:'https://www.google.com/maps/search/?api=1&query=Lock+7+Viewing+Centre+50+Chapel+St+S+Thorold',
      official:'https://www.thorold.ca/recreation-culture-community/canals/lock-7-viewing-centre/'},
    '8':{title:'Lock 8 · Port Colborne',
      description:'A waterside watch at the Lake Erie end. The unusually long regulating lock, working bridges and nearby Gateway Park create an entirely different experience from the northern lift locks.',
      practical:'Lock 8 Gateway Park, Mellanby Avenue near Main Street West, Port Colborne. Use the public viewing platform; verify present-day park access and facilities.',
      directions:'https://www.google.com/maps/search/?api=1&query=Lock+8+Gateway+Park+Port+Colborne',
      official:'https://www.portcolborne.ca/en/recreation-and-leisure/Parks__Pavilions__Trails__Fields_and_Green_Spaces.aspx'}
  };
  function publicViewingUrl(id){
    const source=WATCH_SPOTS[String(id)]?.directions;
    if(!source)return null;
    const query=new URL(source).searchParams.get('query');
    return window.VisitorMapLinks?.placeSearch({role:'public-place',query}) || source;
  }
  let activeWatchSpot='3';
  const $ = id => document.getElementById(id);
  const list = $('vesselList'), results = $('vesselCount'), status = $('liveStatus'), updated = $('lastUpdated'), select = $('lockSelect');
  let map=null, shipsLayer=null, vesselData=[], selected='all', selectedVessel=null, busy=false;
  const shipMarkers=new Map(), lockMarkers=new Map();
  let lockLayer=null, flightMarker=null, aisState='loading';
  const viewingIntelligence=window.WellandViewingIntelligence;
  let comparisonData=null,lastComparisonCheck=-Infinity,comparisonChoice=null;

  function el(tag,text,cls) { const x=document.createElement(tag); if(text!==undefined)x.textContent=text; if(cls)x.className=cls; return x; }
  function when(iso) {
    const date=new Date(iso);
    return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(date):'time not reported';
  }
  function minutesOld(iso) {
    const n=Math.floor((Date.now()-Date.parse(iso))/60000);
    return Number.isFinite(n)&&n>=0?n:null;
  }
  function distanceKm(a,b) {
    const toRad=n=>n*Math.PI/180, dlat=toRad(a.lat-b.lat),dlon=toRad(a.lon-b.lon);
    const h=Math.sin(dlat/2)**2+Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dlon/2)**2;
    return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
  }
  function nearest(v) {
    let lock=null,km=Infinity;
    LOCKS.forEach(l=>{const d=distanceKm(v,l);if(d<km){km=d;lock=l;}});
    return {lock,km};
  }
  function heading(v) {
    const relation=window.GreatLakesAisEvidence?.passageRelation(v,Date.now(),0,45);
    if(!relation||relation.state==='unknown') return 'Direction not established';
    if(relation.state==='aligned') return 'Northbound (toward Lake Ontario)';
    if(relation.state==='opposed') return 'Southbound (toward Lake Erie)';
    return 'Cross-channel / direction uncertain';
  }
  function currentVessels() {
    const term=$('shipSearch').value.trim().toLowerCase();
    const lock=LOCKS.find(l=>l.id===selected);
    const near=lock?v=>distanceKm(v,lock)<=1.5:v=>true;
    return vesselData.filter(v=>near(v)&&(!term||(v.name||v.mmsi).toLowerCase().includes(term)))
      .sort((a,b)=>nearest(a).km-nearest(b).km);
  }
  function timeLabel(v) {
    const age=minutesOld(v.seen);
    return age===null?'Report time unknown':age===0?'Reported just now':'Reported '+age+' min ago';
  }
  function renderList() {
    list.replaceChildren();
    const found=currentVessels(); results.textContent=found.length+' recent AIS '+(found.length===1?'vessel':'vessels')+(selected==='all'?' in the wider corridor':' near selected lock');
    if(!found.length) {
      list.append(el('p',vesselData.length?'No matching reported vessels near this lock. Try all locks.':'No recent AIS vessel reports returned. This does not prove the canal is empty.','empty'));
      return;
    }
    found.slice(0,30).forEach(v=>{
      const n=nearest(v),card=el('article',undefined,'ship-card');
      const title=el('h3',v.name||'Unnamed AIS vessel');
      const meta=el('p',timeLabel(v)+' · '+(Number.isFinite(v.speedKnots)?v.speedKnots.toFixed(1)+' kn':'Speed unavailable'),'muted');
      const relation=n.km<=1.5?'Reported near '+n.lock.name:'Nearest listed lock: '+n.lock.name+' ('+n.km.toFixed(1)+' km away)';
      const detail=el('p',relation+'. '+heading(v)+'.');
      const btn=el('button','Find on map','subtle-btn');
      btn.type='button';btn.addEventListener('click',()=>focusVessel(v.mmsi,true));
      card.append(title,meta,detail,btn);list.append(card);
    });
  }

  // Independent AIS observation board. Never use feed order as a lock queue.
  const watch=window.WellandWatch, lockKey='ciz:welland:lock:v1';
  const stamp=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,hour:'numeric',minute:'2-digit'});
  let snapshots=new Map(),fleet,watched=()=>false,showSaved=false,expanded=false;
  const compact=window.matchMedia('(max-width: 900px)');
  const requestedLock=()=>new URLSearchParams(location.search).get('lock');
  function readLock(){
    try{return localStorage.getItem(lockKey);}catch{return null;}
  }
  function syncLock(){
    const lock=LOCKS.find(l=>l.id===selected), saved=readLock();
    const button=$('pinLock'), active=saved===selected;
    button.hidden=!lock && !LOCKS.some(l=>l.id===saved);
    button.textContent=lock?(active?'★ Forget lock':'☆ Save lock'):'Use Lock '+saved;
    button.setAttribute('aria-pressed',String(active));
    $('showAllLocks').setAttribute('aria-pressed',String(!lock));
    $('watchHere').textContent=WATCH_SPOTS[selected]?'View from Lock '+selected+' ↓':'Compare viewing spots ↓';
  }
  function syncVisitLock(){
    checkedVisit=null;
    $('visitEta').value='';
    $('planShip').hidden=true;
    $('visitLock').value=WATCH_SPOTS[selected]?selected:'';
    $('visitPlace').textContent=WATCH_SPOTS[selected]?WATCH_SPOTS[selected].title:'Plan a stop at the canal';
    $('visitResult').replaceChildren();
    $('lockSaved').textContent='';
  }
  function changeText(v,lock){
    const diff=watch.change(snapshots.get(v.mmsi),lock,Date.now());
    if(!diff)return '';
    return Math.abs(diff.delta).toFixed(1)+' km '+(diff.delta>0?'closer to':'farther from')+
      ' '+lock.name+' between '+stamp.format(diff.prior)+' and '+stamp.format(diff.at)+' ET';
  }
  function renderTrafficBrief(){
    const host=$('trafficBriefRows'),state=$('trafficBriefState'),more=$('showReports');
    const lock=LOCKS.find(l=>l.id===selected);
    const term=$('canalSearch').value.trim().toLowerCase();
    const previous=host.contains(document.activeElement)?document.activeElement.dataset.vessel:null;
    const scroll=expanded?host.scrollTop:0;
    host.replaceChildren();
    $('trafficBriefTitle').textContent=lock?'Near '+lock.name+' · '+lock.place:'Recent ship reports';
    more.hidden=true;
    const empty=message=>host.append(el('p',message,'traffic-brief__empty'));
    if(aisState!=='available'){
      state.textContent=aisState==='loading'?'Checking Open Waters AIS…':'AIS coverage unavailable';
      empty(aisState==='loading'?'Look up a ship in the official schedule while the map loads.':
        'We can’t verify recent positions. Check the Seaway’s order of turn for expected ships.');
      return;
    }
    const observed=vesselData.map(v=>({v,km:lock?distanceKm(v,lock):nearest(v).km,near:nearest(v).lock}))
      .filter(item=>!lock||item.km<=5)
      .filter(({v})=>(!showSaved||watched(v.name))&&(!term||v.mmsi.includes(term)||(v.name||'').toLowerCase().includes(term)))
      .sort((a,b)=>lock?a.km-b.km:Date.parse(b.v.seen)-Date.parse(a.v.seen));
    state.textContent=(observed.length===1?'1 report':observed.length+' reports')+
      (lock?' within 5 km':' across the area')+' · Open Waters AIS';
    if(!observed.length){
      if(term||showSaved){
        empty((showSaved?'No saved name matches':'No matching report')+(lock?' near this lock. Try the whole canal.':' in the latest check. A ship may be out of coverage.'));
      }else empty(lock?'No fresh AIS reports within about 5 km. The lock may still have traffic.':
        'No recent positions came through. That doesn’t mean the canal is empty.');
      if(lock||showSaved||term){
        const reset=el('button','Show all ships','wc-reset');
        reset.type='button';reset.onclick=()=>{
          $('canalSearch').value='';showSaved=false;$('savedOnly').setAttribute('aria-pressed','false');
          chooseLock('all');$('canalSearch').focus({preventScroll:true});
        };
        host.append(reset);
      }
      return;
    }
    const limit=compact.matches?2:5;
    more.hidden=observed.length<=limit;
    if(more.hidden)expanded=false;
    more.textContent=expanded?'Show fewer ships ↑':'See all '+observed.length+' reports ↓';
    more.setAttribute('aria-expanded',String(expanded));
    for(const {v,km,near} of expanded?observed:observed.slice(0,limit)){
      const item=el('button',undefined,'wc-ship');
      item.type='button';item.dataset.vessel=v.mmsi;
      const name=v.name||'MMSI '+v.mmsi;
      const motion=window.GreatLakesAisEvidence.motion(v,Date.now());
      const course=heading(v);
      const direction=course.startsWith('North')?'Northbound':course.startsWith('South')?'Southbound':
        motion.state==='low-reported-speed'?'Low speed':'Course unclear';
      const label=km<0.2?'<0.2 km':km.toFixed(1)+' km';
      const place=label+' from '+(lock||near).name;
      const detail=el('span',undefined,'wc-row-text');
      const duplicate=v.name&&observed.some(row=>row.v!==v && row.v.name===v.name);
      detail.append(el('strong',(watched(v.name)?'★ ':'')+name),el('span',place+' · '+direction));
      if(duplicate) detail.append(el('small','MMSI '+v.mmsi));
      const delta=changeText(v,lock);
      if(delta)detail.append(el('small',delta));
      const minute=minutesOld(v.seen);
      const age=el('span',minute===0?'Just now':minute+'m ago','wc-age');
      const arrow=el('span','›','wc-open');arrow.setAttribute('aria-hidden','true');
      item.append(detail,age,arrow);
      item.setAttribute('aria-pressed',String(selectedVessel===v.mmsi));
      item.setAttribute('aria-description','Show ship on map. MMSI '+v.mmsi+'. '+timeLabel(v));
      item.addEventListener('click',()=>focusVessel(v.mmsi,true));
      host.append(item);
      if(v.mmsi===previous)item.focus({preventScroll:true});
    }
    host.scrollTop=scroll;
  }
  function mountFleet(){
    fleet=window.FreighterWatch?.mount({
      fresh:()=>aisState==='available' && Date.now()-lastComparisonCheck<=viewingIntelligence.CHECK_AGE
        ?vesselData.filter(v=>window.GreatLakesAisEvidence?.positionFresh(v,Date.now())===true):null,
      failed:()=>aisState==='unavailable',summaryTime:true,locateLabel:'Show on canal map',
      note:'Name matches use reports up to 30 minutes old across the whole area. Missing reports don’t establish location.',
      locate(v){chooseLock('all',false);focusVessel(v.mmsi,true);},
      onChange(isSaved){
        watched=isSaved;
        $('savedOnly').hidden=false;
        renderTrafficBrief();
      }
    });
  }
  $('canalSearch').addEventListener('input',()=>{expanded=false;renderTrafficBrief();});
  $('savedOnly').addEventListener('click',()=>{
    showSaved=!showSaved;expanded=false;
    $('savedOnly').setAttribute('aria-pressed',String(showSaved));
    if(showSaved && !$('fleet-list').children.length){
      showSaved=false;$('savedOnly').setAttribute('aria-pressed','false');
      $('my-ships').open=true;$('fleet-name').focus();
    }
    renderTrafficBrief();
  });
  $('showReports').addEventListener('click',()=>{
    expanded=!expanded;renderTrafficBrief();
    if(!expanded)$('trafficBrief').scrollIntoView({block:'start'});
  });
  compact.addEventListener('change',()=>{
    renderTrafficBrief();
    const lock=LOCKS.find(l=>l.id===selected);
    if(lock && !selectedVessel){showLockPreview(lock);renderInstantAnswer(lock);}
  });
  $('pinLock').addEventListener('click',()=>{
    if(selected==='all'){const id=readLock();if(LOCKS.some(l=>l.id===id))chooseLock(id);return;}
    const remove=readLock()===selected;
    try{
      if(remove)localStorage.removeItem(lockKey);else localStorage.setItem(lockKey,selected);
      syncLock();
      $('lockSaved').textContent=remove?'Saved lock cleared.':'Lock '+selected+' will open first in this browser.';
    }catch{$('lockSaved').textContent='Browser storage is unavailable. You can still switch locks.';}
  });
  $('planSelected').addEventListener('click',()=>{
    const v=vesselData.find(v=>v.mmsi===selectedVessel);
    if(!v)return;
    const lock=$('planSelected').dataset.lock;
    if(lock && lock!==selected)chooseLock(lock,true);
    $('visitEta').value='';$('visitResult').replaceChildren();checkedVisit=null;
    $('planShip').hidden=false;
    $('planShip').textContent=v.name?'Ship to look up · '+v.name:'MMSI '+v.mmsi+' · confirm the ship name before searching.';
    $('visitCheck').scrollIntoView({block:'start'});
    $(lock?'visitEta':'visitLock').focus({preventScroll:true});
  });
  $('inspectLock').addEventListener('click',()=>{
    const v=vesselData.find(v=>v.mmsi===selectedVessel);
    if(v){chooseLock(nearest(v).lock.id);$('canal-map').focus();$('canal-map').scrollIntoView({block:'start'});}
  });

  const visitForm=$('visitForm');
  let checkedVisit=null,visitDate=watch.local(Date.now()).day;
  function displayEastern(t){
    return new Intl.DateTimeFormat('en-US',{timeZone:ZONE,weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(t);
  }
  function updateClock(){
    const now=Date.now();
    $('canalDate').textContent=' · '+new Intl.DateTimeFormat('en-US',{timeZone:ZONE,weekday:'short',month:'short',day:'numeric'}).format(now);
    const today=watch.local(now).day;
    if(visitDate!==today){
      visitDate=today;
      if($('visitEta').value && $('visitDay').value==='1')$('visitDay').value='0';
      else $('visitEta').value='';
      checkedVisit=null;
      $('visitResult').textContent='The day changed in Ontario. Confirm the day and time before checking again.';
    }
    if(checkedVisit && now-checkedVisit>=60000){
      checkedVisit=null;
      $('visitResult').textContent='Time has moved on. Check again for a departure now.';
    }
  }
  visitForm.hidden=false;
  visitForm.addEventListener('input',()=>{checkedVisit=null;$('visitResult').replaceChildren();});
  $('visitLock').addEventListener('change',()=>{
    // Changing the viewing spot keeps the ship in mind but invalidates its time.
    const hadShip=!$('planShip').hidden;
    chooseLock($('visitLock').value||'all');
    if(hadShip)$('planShip').hidden=false;
  });
  visitForm.addEventListener('submit',event=>{
    event.preventDefault();
    const now=Date.now();
    if(visitDate!==watch.local(now).day){updateClock();return;}
    const result=watch.visit(now,{lock:$('visitLock').value,day:Number($('visitDay').value),
      time:$('visitEta').value,travel:$('visitTravel').valueAsNumber,stay:$('visitStay').valueAsNumber});
    const host=$('visitResult');host.replaceChildren();
    if(result.status==='clock-change'||result.status==='invalid'){
      host.textContent=result.status==='clock-change'?'Ontario clocks change then. Verify the time with the Seaway.':'Check the lock, time and travel details.';
      return;
    }
    const {start,end,eta,lock}=result;
    let season;
    try{
      season=window.SeawaySeason.seasonState(JSON.parse($('seawaySeasonData').textContent),new Date(eta)).state;
    }catch{
      host.textContent='The navigation season could not be checked. Confirm this date with the Seaway before planning a visit.';
      return;
    }
    if(season==='closed'||season==='clearing'){
      host.append(el('strong','This time falls outside the regular transit season.'),
        el('p','Confirm the vessel and viewing access with the Seaway before planning a trip.'));
      const dates=el('a','Review the season dates');dates.href='#wellandSeason';host.append(dates);
      return;
    }
    const headline={within:'The time you entered fits your visit.',past:'That time has already passed.',
      before:'Your arrival would be '+Math.round((start-eta)/60000)+' min after that time.',
      after:'That time is '+Math.round((eta-end)/60000)+' min after you’d leave.'};
    host.append(el('strong',headline[result.status]),el('p','Leaving now puts you at Lock '+lock+' from '+displayEastern(start)+' to '+displayEastern(end)+'. You entered '+displayEastern(eta)+'.'));
    if(result.status==='after'){
      host.append(el('p','A departure between '+displayEastern(result.earliest)+' and '+displayEastern(result.latest)+' would include that estimate in your visit.'));
    }
    host.append(el('p','Lock times can change. Confirm the queue and viewing access before leaving.'));
    const info=el('a','Check viewing access at Lock '+lock+' ↗');
    info.href=WATCH_SPOTS[lock].official;info.target='_blank';info.rel='noopener noreferrer';host.append(info);
    checkedVisit=now;
  });

  function renderLocks() {
    const rail=$('lockRail');rail.replaceChildren();
    LOCKS.forEach(l=>{
      const b=el('button',undefined,'lock-pill');b.type='button';b.dataset.lock=l.id;
      const number=el('span',l.id,'lock-pill__number');
      number.setAttribute('aria-hidden','true');
      const copy=el('span',undefined,'lock-pill__copy');
      copy.append(el('strong',l.name),el('span',LOCK_QUICK[l.id].cue));
      b.append(number,' ',copy);
      b.setAttribute('aria-pressed',String(selected===l.id));
      b.setAttribute('aria-label','Explore '+l.name+' '+LOCK_QUICK[l.id].cue);
      b.addEventListener('click',()=>chooseLock(l.id,true,false));
      rail.append(b);
    });
  }
  // Keep the live evidence separate from the human recommendation.
  // A lack of AIS never asserts the canal, a lock, or a viewing site is empty.
  function recentNearSpot(id){
    const lock=LOCKS.find(l=>l.id===id);
    return lock?vesselData.filter(v=>distanceKm(v,lock)<=2)
      .sort((a,b)=>distanceKm(a,lock)-distanceKm(b,lock)):[];
  }
  function renderViewingComparison(){
    const panel=$('shoreComparison'),message=$('shoreComparisonAnswer'),button=$('shoreComparisonChoose'),detail=$('shoreComparisonDetail');
    if(!viewingIntelligence||!panel||!message||!button||!detail)return;
    panel.hidden=false;
    const result=viewingIntelligence.compare(comparisonData,Date.now(),LOCKS);
    let answer='',explanation='',suggestion=null;
    if(aisState==='loading')answer='Checking which public viewing areas have recent freighter reports.';
    else if(result.status==='unavailable')answer='A fresh comparison is unavailable. Use the official ship queue and check public access before leaving.';
    else {
      const names=result.supported.map(id=>'Lock '+id);
      if(result.status==='single'){
        const area=result.areas.find(a=>a.id===result.supported[0]);
        answer=names[0]+' is the only one of these three viewing areas with a qualifying nearby cargo or tanker report.';
        if(area.id!==activeWatchSpot)suggestion=area.id;
      }else if(result.status==='multiple'){
        answer='Recent cargo or tanker reports near '+names.join(', ')+'. No basis to favor one viewing area from these reports alone.';
        if(result.shared)answer+=' Some reports are shared between overlapping areas.';
      }else answer='No qualifying cargo or tanker reports near these three viewing areas in this check. That does not mean the canal is empty.';
      const latest=result.areas.filter(a=>a.latest!==null).map(a=>'Lock '+a.id+': '+a.count+' · latest '+when(new Date(a.latest).toISOString()));
      explanation='Checked '+when(new Date(result.checked).toISOString())+'. '+(latest.length?latest.join(' / ')+'. ':'')+'Reports within 2 km of the lock landmark, at most 15 minutes old. Not an arrival time, a guarantee of visibility or an access check.';
    }
    comparisonChoice=suggestion;
    if(message.textContent!==answer)message.textContent=answer;
    if(detail.textContent!==explanation)detail.textContent=explanation;
    detail.hidden=!explanation;
    button.hidden=!suggestion;
    if(suggestion&&button.textContent!=='Compare Lock '+suggestion)button.textContent='Compare Lock '+suggestion;
  }
  function renderShoreWatch(){
    for(const id of ['3','7','8']){
      const count=recentNearSpot(id).length;
      const signal=$('shoreSignal'+id);
      if(aisState==='loading')signal.textContent='Checking AIS coverage…';
      else if(aisState==='unavailable')signal.textContent='AIS data unavailable';
      else signal.textContent=count?count+' recent AIS '+(count===1?'report':'reports')+' within ~2 km':'No recent AIS report within ~2 km';
    }
    for(const button of $('shoreWatchChoices').querySelectorAll('[data-spot]')){
      button.setAttribute('aria-pressed',String(button.dataset.spot===activeWatchSpot));
    }
    const spot=WATCH_SPOTS[activeWatchSpot];
    $('shoreWatchPlace').textContent=spot.title;
    $('shoreWatchDescription').textContent=spot.description;
    $('shoreWatchPractical').textContent=spot.practical;
    $('shoreWatchDirections').href=publicViewingUrl(activeWatchSpot);
    $('shoreWatchDirections').textContent='View public viewing place in Google Maps';
    $('shoreWatchOfficial').href=spot.official;
    const reports=recentNearSpot(activeWatchSpot),vessels=$('shoreWatchVessels');
    vessels.replaceChildren();
    if(aisState==='loading'){
      $('shoreWatchStatus').textContent='Checking recent vessel positions';
    }else if(aisState==='unavailable'){
      $('shoreWatchStatus').textContent='Fresh AIS coverage could not be verified';
    }else if(!reports.length){
      $('shoreWatchStatus').textContent='No fresh report nearby—not proof of an empty canal';
    }else{
      $('shoreWatchStatus').textContent=reports.length+' recent vessel '+(reports.length===1?'report':'reports')+' near this lock';
      reports.slice(0,2).forEach(v=>{
        const btn=el('button',(v.name||'AIS vessel')+' · '+timeLabel(v)+' · find on map','shore-watch__vessel');
        btn.type='button';
        btn.addEventListener('click',()=>focusVessel(v.mmsi,true));
        vessels.append(btn);
      });
      if(reports.length>2)vessels.append(el('p','+'+(reports.length-2)+' more recent reports near this lock','shore-watch__more'));
    }
    renderViewingComparison();
  }
  function hideLockPreview(){
    $('mapLockPreview').hidden=true;
  }
  // A persistent, map-adjacent mobile preview survives Leaflet marker redraws
  // and offers a deliberate path to the premium full-size lock profile.
  function showLockPreview(lock){
    if(!window.matchMedia||!window.matchMedia('(max-width: 900px)').matches){
      hideLockPreview();
      return;
    }
    $('mapLockPreviewNumber').textContent='LOCK '+lock.id;
    $('mapLockPreviewTitle').textContent=lock.name+' · '+lock.place;
    $('mapLockPreviewText').textContent=LOCK_QUICK[lock.id].answer;
    const photo=LOCK_PHOTOS[LOCK_STORIES[lock.id].photo];
    setLockPhoto($('mapLockPreviewImage'),$('mapLockPreviewImageFallback'),photo);
    $('mapLockPreviewCaption').textContent=photo.caption;
    // Stay beside the live map while progressing through all eight locks.
    $('mapLockPreviewPosition').textContent=String(lock.id).padStart(2,'0')+' / 08';
    const previous=Math.max(1,Number(lock.id)-1);
    const next=(Number(lock.id)%8)+1;
    const previousButton=$('mapLockPreviewPrevious');
    previousButton.disabled=lock.id==='1';
    previousButton.dataset.previous=String(previous);
    $('mapLockPreviewNext').dataset.next=String(next);
    $('mapLockPreviewNext').textContent=lock.id==='8'?'Start again ↻':'Next lock →';
    $('mapLockPreview').hidden=false;
  }
  function renderInstantAnswer(lock){
    const box=$('lockInstantAnswer');
    box.hidden=!lock;
    if(!lock)return;
    const photo=LOCK_PHOTOS[LOCK_STORIES[lock.id].photo];
    $('lockInstantTitle').textContent=lock.name+' · '+LOCK_QUICK[lock.id].cue;
    $('lockInstantText').textContent=LOCK_QUICK[lock.id].answer;
    $('lockInstantPhotoCaption').textContent=photo.caption;
    setLockPhoto($('lockInstantImage'),$('lockInstantImageFallback'),photo);
  }
  function chooseLock(id,recenter=true,fromMap=false){
    expanded=false;
    if(id!==selected){
      $('canalSearch').value=''; $('shipSearch').value='';
      showSaved=false;$('savedOnly').setAttribute('aria-pressed','false');
    }
    const changed=selected!==id;
    selected=id;select.value=id;
    syncLock();
    if(changed)syncVisitLock();
    fleet?.select('');
    // Lock exploration and vessel focus are separate map modes.
    selectedVessel=null;
    $('vesselSpotlight').hidden=true;
    shipMarkers.forEach(marker=>marker.getElement()?.classList.remove('is-selected'));
    for(const b of $('lockRail').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.lock===id));
    const lock=LOCKS.find(l=>l.id===id);
    if(map&&recenter&&lock){
      // Preserve context: choose the lowest useful zoom rather than always
      // jumping to 15 and hiding the surrounding canal.
      const zoom=['4','5','6'].includes(id)?14:12;
      const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(reduced)map.setView([lock.lat,lock.lon],zoom,{animate:false});
      else map.flyTo([lock.lat,lock.lon],zoom,{duration:0.7});
    }else if(map&&recenter&&!lock){
      map.fitBounds([[42.87,-79.30],[43.26,-79.16]],{padding:[26,26]});
    }
    if(WATCH_SPOTS[id])activeWatchSpot=id;
    renderShoreWatch();
    renderTrafficBrief();
    renderInstantAnswer(lock);
    renderLockDetail();
    // One map briefing for rail, map and previous/next lock selection.
    if(lock)showLockPreview(lock);else hideLockPreview();
    // Keep existing Leaflet elements mounted while changing selection.
    // Replacing icons on every tap drops keyboard focus and triggers map layout churn.
    lockMarkers.forEach((marker,key)=>{
      const element=marker.getElement();
      if(element)element.classList.toggle('is-active',selected===key);
    });
    if(flightMarker){
      const wide=map&&map.getZoom()<12;
      const active=wide?['3','4','5','6','7'].includes(selected):['4','5','6'].includes(selected);
      const element=flightMarker.getElement();
      if(element)element.classList.toggle('is-active',active);
    }
    $('lockMapHint').textContent=lock?lock.name+' · '+LOCK_QUICK[lock.id].cue:'Lake Ontario → Lake Erie';
    const focus=$('lockFocus');
    focus.replaceChildren();
    if(lock){
      focus.append(el('strong',lock.name+' — '+lock.place),el('p',lock.note));
      const url=publicViewingUrl(lock.id);
      if(url){const a=el('a','View public viewing place in Google Maps','lock-public-google');a.href=url;a.target='_blank';a.rel='noopener noreferrer';focus.appendChild(a);}
    }
    else focus.append(el('strong','Explore the eight locks'),el('p','Select a lock above or below the map. Closely spaced locks are grouped until you zoom in.'));
    renderList();
  }
  function setLockPhoto(img,fallback,photo){
    // First-party static files, with a Commons fallback for older deployments.
    // A request token prevents stale image events from overwriting new locks.
    const token=(Number(img.dataset.photoToken)||0)+1;
    img.dataset.photoToken=String(token);
    img.onload=null;
    img.onerror=null;
    img.alt=photo.alt;
    img.hidden=false;
    fallback.hidden=true;
    let triedRemote=false;
    const valid=()=>img.dataset.photoToken===String(token);
    img.onload=()=>{if(valid()){img.hidden=false;fallback.hidden=true;}};
    img.onerror=()=>{
      if(!valid())return;
      if(!triedRemote&&photo.remote){
        triedRemote=true;
        img.src=photo.remote;
        return;
      }
      img.hidden=true;
      fallback.hidden=false;
      fallback.textContent='Photograph unavailable — open the credited source below.';
    };
    if(img.getAttribute('src')!==photo.src)img.src=photo.src;
    else if(img.complete&&img.naturalWidth===0)img.onerror();
  }
  function renderLockPhoto(lock){
    const story=lock?LOCK_STORIES[lock.id]:LOCK_STORIES['3'];
    const photo=LOCK_PHOTOS[story.photo];
    setLockPhoto($('lockDetailImage'),$('lockDetailImageFallback'),photo);
    $('lockDetailImageCaption').textContent=lock?photo.caption:'Lock 3 viewing platform · example of the Welland Canal';
    $('lockDetailImageCredit').textContent=(photo.kind==='schematic'?'Diagram: ':'Photo: ')+photo.credit;
    $('lockDetailImageFormat').textContent=photo.view==='historical'?'· Historical photograph':photo.view==='flight-group'?'· Thorold flight overview':'· Display cropped';
    $('lockDetailImageCredit').href=photo.source;
    $('lockDetailImageLicense').textContent=photo.license;
    $('lockDetailImageLicense').href=photo.licenseUrl;
  }
  function renderLockDetail(){
    const lock=LOCKS.find(l=>l.id===selected);
    const story=lock?LOCK_STORIES[lock.id]:null;
    renderLockPhoto(lock);
    $('lockDetailIndex').textContent=lock?String(lock.id).padStart(2,'0')+' / 08':'01 — 08';
    $('lockDetailMedallion').textContent=lock?lock.id:'8';
    // An eight-step route through the canal, never an invented live lock status.
    $('lockJourneyPosition').textContent=lock?'Lock '+lock.id+' of 8 · '+LOCK_QUICK[lock.id].cue:'Choose a lock to begin';
    Array.from($('lockJourneyTrack').children).forEach((step,index)=>{
      step.classList.toggle('is-reached',Boolean(lock)&&index<Number(lock.id));
      step.classList.toggle('is-current',Boolean(lock)&&index+1===Number(lock.id));
    });
    $('lockDetailLabel').textContent=lock?'LOCK PROFILE':'THE CANAL AT A GLANCE';
    $('lockDetailTitle').textContent=lock?lock.name:'Eight locks. One waterway.';
    $('lockDetailPlace').textContent=lock?lock.place:'Lake Ontario → Lake Erie';
    $('lockDetailSegment').textContent=story?story.segment:'LAKE ONTARIO → LAKE ERIE';
    $('lockDetailQuick').textContent=lock?LOCK_QUICK[lock.id].answer:'The eight locks move freighters between Lake Ontario and Lake Erie. Tap any number above the map to see what that lock does, where it sits, and what its photograph shows.';
    $('lockDetailDescription').textContent=story?story.explainer:'The Welland Canal uses eight locks to connect Lake Ontario and Lake Erie. Select a lock to discover what happens at each stop, see a sourced photograph, and find practical viewing guidance.';
    $('lockDetailTip').textContent=story?story.tip:'Start at Lock 3 for the museum viewing platform or explore the Thorold flight around Locks 4–7.';
    $('lockDetail').classList.toggle('has-selection',Boolean(lock));
    const visitor=$('lockDetailVisitor');
    visitor.hidden=!lock?.url;
    if(lock?.url)visitor.href=lock.url;else visitor.removeAttribute('href');
    const archive=$('lockDetailArchive');
    const archiveUrl=['4','5'].includes(lock?.id)?'https://nfpl.historicniagara.ca/s/All/item/99282':lock?.id==='6'?'https://nfpl.historicniagara.ca/s/All/item/99277':lock?.id==='8'?'https://marinas.com/view/lock/rvhgd_Welland_Canal_Lock_8_Port_Colborne_ON_Canada':null;
    archive.hidden=!archiveUrl;
    if(archiveUrl){archive.href=archiveUrl;archive.textContent=lock.id==='8'?'Actual Lock 8 chamber photograph at Marinas.com ↗':lock.id==='6'?'Historic Lock 6 construction photograph ↗':'Historic Locks 4–5 construction photograph ↗';}
    else archive.removeAttribute('href');
    const watchCam=$('lockDetailWatchCam');
    watchCam.hidden=lock?.id!=='8';
    const previous=lock?Math.max(1,Number(lock.id)-1):1;
    const next=lock?(Number(lock.id)%8)+1:1;
    const previousButton=$('lockDetailPrevious');
    previousButton.disabled=!lock||lock.id==='1';
    previousButton.dataset.previous=String(previous);
    previousButton.textContent=lock&&lock.id!=='1'?'← Lock '+previous:'← Start of route';
    $('lockDetailNext').textContent=lock?.id==='8'?'Restart · Lock 1 ↻':lock?'Next · Lock '+next+' →':'Explore Lock 1 →';
    $('lockDetailNext').dataset.next=String(next);
    const count=lock?vesselData.filter(v=>distanceKm(v,lock)<=1.5).length:vesselData.length;
    if(aisState==='loading'){
      $('lockDetailAIS').textContent='Checking vessel reports…';
      $('lockDetailAISNote').textContent='Reports refresh from the AIS provider.';
    }else if(aisState==='unavailable'){
      $('lockDetailAIS').textContent='AIS coverage unavailable';
      $('lockDetailAISNote').textContent='Check the official Seaway transit information.';
    }else{
      $('lockDetailAIS').textContent=count===0?'No recent reports nearby':count+' recent AIS '+(count===1?'vessel':'vessels');
      $('lockDetailAISNote').textContent=lock?'Reported within about 1.5 km of this lock. Not a lock occupancy count.':'Recent reports in the wider corridor. Not a vessel transit schedule.';
    }
  }
  // Minimalist lock markers: the information lives in the editorial card.
  function lockIcon(lock,active=false){
    const html='<span class="lock-pin__dot">'+lock.id+'</span>';
    // Pin the end of a fine leader to the true position. The numbered
    // controls sit beside the canal so they cannot hide a ship at the lock.
    const right=['2','5','7'].includes(lock.id);
    // The visible dot stays small; the transparent Leaflet hit area meets a 44px touch target.
    const hit=44;
    return L.divIcon({className:'welland-lock-pin'+(right?' wc-right':'')+(active?' is-active':''),html,iconSize:[hit,hit],iconAnchor:[hit/2+(right?-52:52),hit/2],popupAnchor:[0,-hit/2]});
  }
  function flightIcon(active=false,wide=false){
    const html='<span class="lock-pin__group">'+(wide?'3–7':'4–6')+'</span>';
    const width=wide?52:50,height=44;
    return L.divIcon({className:'welland-lock-pin is-flight'+(active?' is-active':''),html,iconSize:[width,height],iconAnchor:[width/2+52,height/2],popupAnchor:[0,-height/2]});
  }
  function renderLockMarkers(){
    if(!map||!lockLayer)return;
    lockLayer.clearLayers();
    lockMarkers.clear();
    flightMarker=null;
    const wide=map.getZoom()<12;
    const combine=map.getZoom()<14;
    LOCKS.forEach(lock=>{
      if(wide&&['3','4','5','6','7'].includes(lock.id))return;
      if(combine&&['4','5','6'].includes(lock.id))return;
      const marker=L.marker([lock.lat,lock.lon],{icon:lockIcon(lock,selected===lock.id),keyboard:true,zIndexOffset:750})
        .addTo(lockLayer);
      marker.getElement()?.setAttribute('aria-label',lock.name+', '+lock.place+'. Show lock details');
      marker.on('click',()=>chooseLock(lock.id,false,true));
      lockMarkers.set(lock.id,marker);
    });
    if(wide){
      flightMarker=L.marker([43.1382,-79.1920],{icon:flightIcon(['3','4','5','6','7'].includes(selected),true),keyboard:true,zIndexOffset:780})
        .addTo(lockLayer);
      flightMarker.getElement()?.setAttribute('aria-label','3–7. Zoom in to explore Locks 3 to 7');
      flightMarker.on('click',()=>{hideLockPreview();map.flyTo([43.1382,-79.1920],12,{duration:0.65});$('lockMapHint').textContent='Locks 3–7 grouped. Choose any number above for its story.';});
    }else if(combine){
      flightMarker=L.marker([43.1382,-79.1920],{icon:flightIcon(['4','5','6'].includes(selected)),keyboard:true,zIndexOffset:780})
        .addTo(lockLayer);
      flightMarker.getElement()?.setAttribute('aria-label','4–6. Zoom in to explore Locks 4 to 6');
      flightMarker.on('click',()=>{hideLockPreview();map.flyTo([43.1382,-79.1920],14,{duration:0.65});$('lockMapHint').textContent='Locks 4–6 grouped. Choose any number above for its story.';});
    }
  }
  function initMap() {
    if(!window.L){$('mapFallback').hidden=false;$('shipMap').hidden=true;return;}
    map=L.map('shipMap',{scrollWheelZoom:false,zoomSnap:0.25,minZoom:9}).setView([43.075,-79.21],10);
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap contributors',maxZoom:18});
    let failed=false;
    tiles.on('loading',()=>{failed=false;});
    tiles.on('tileerror',()=>{failed=true;$('mapFallback').hidden=false;});
    tiles.on('load',()=>{$('mapFallback').hidden=!failed;});
    tiles.addTo(map);
    shipsLayer=L.layerGroup().addTo(map);
    lockLayer=L.layerGroup().addTo(map);
    map.on('zoomend',renderLockMarkers);
    // Keep both lake ends labeled, including when external tiles fail.
    for(const [lat,lon,label] of [[43.245,-79.217,'Lake Ontario'],[42.862,-79.25,'Lake Erie']]){
      L.marker([lat,lon],{interactive:false,keyboard:false,icon:L.divIcon({
        className:'wc-lake',html:label,iconSize:[105,22],iconAnchor:[52,11]
      })}).addTo(map);
    }
    renderLockMarkers();
    L.polyline([[43.24,-79.22],[43.2175,-79.213],[43.193,-79.202],[43.155,-79.193],[43.123,-79.194],[43.075,-79.202],[43.030,-79.217],[42.970,-79.240],[42.899,-79.246],[42.862,-79.25]],
      {color:'#397e98',weight:3,opacity:.55,dashArray:'5 7'}).addTo(map);
    L.control.scale({imperial:false}).addTo(map);
    map.fitBounds([[42.87,-79.30],[43.26,-79.16]],{padding:[26,26],animate:false});
    window.setTimeout(()=>map.invalidateSize(),250);
  }
  // Same freighter silhouette as the Duluth Canal Park monitor. This side-view
  // glyph indicates a ship's position, not its compass course or lock assignment.
  function shipIcon(v) {
    const speed=Number(v.speedKnots);
    const unknown=v.speedKnots===null||v.speedKnots===undefined||!Number.isFinite(speed);
    const stopped=!unknown&&speed<=0.5;
    const width=stopped?38:46, height=stopped?22:26;
    const className='welland-ship-marker'+(stopped?' is-stopped':unknown?' is-unknown':' is-moving');
    const html='<span class="ship-glyph" aria-hidden="true"><svg viewBox="0 0 72 32" focusable="false"><path class="ship-hull" d="M3 19 L8 19 L11 24 L58 24 L67 18 L70 14 L62 14 L55 18 Z"/><path class="ship-house" d="M8 19 V10 H20 V19 Z"/><rect class="ship-stack" x="11" y="5" width="4" height="5" rx="1"/><rect class="ship-window" x="10" y="12" width="3" height="2" rx=".5"/><rect class="ship-window" x="15" y="12" width="3" height="2" rx=".5"/><rect class="ship-hatch" x="24" y="15" width="8" height="4" rx="1"/><rect class="ship-hatch" x="34" y="15" width="8" height="4" rx="1"/><rect class="ship-hatch" x="44" y="15" width="8" height="4" rx="1"/><path class="ship-waterline" d="M12 21.5 H59"/></svg></span>';
    return L.divIcon({className,html,iconSize:[width,height],iconAnchor:[Math.round(width/2),Math.round(height/2)],popupAnchor:[0,-Math.round(height/2)]});
  }
  // Persistent selected-vessel briefing: this is a *position report*, never
  // a forecast, lock appointment, or proof that the vessel is in a chamber.
  function renderVesselSpotlight(){
    const card=$('vesselSpotlight');
    const vessel=selectedVessel&&vesselData.find(v=>String(v.mmsi)===selectedVessel);
    if(!vessel){
      fleet?.select('');
      selectedVessel=null;
      card.hidden=true;
      return;
    }
    const closest=nearest(vessel);
    const speed=Number.isFinite(vessel.speedKnots)?vessel.speedKnots.toFixed(1)+' knots':'Speed not reported';
    $('vesselSpotlightTitle').textContent=vessel.name||'Unnamed AIS vessel';
    fleet?.select(vessel.name && vessel.name.length<=64?vessel.name:'');
    const target=LOCKS.find(l=>l.id===selected)||closest.lock;
    const delta=changeText(vessel,target);
    $('vesselProgress').hidden=!delta;
    $('vesselProgress').textContent=delta?delta+'. Straight-line change only.':'';
    $('inspectLock').textContent='See '+closest.lock.name;
    $('inspectLock').hidden=closest.km>5;
    const visitTarget=WATCH_SPOTS[selected]?selected:closest.km<=5 && WATCH_SPOTS[closest.lock.id]?closest.lock.id:'';
    $('planSelected').dataset.lock=visitTarget;
    $('planSelected').textContent=visitTarget?'Plan at Lock '+visitTarget:'Plan a visit';
    $('vesselSpotlightTime').textContent=timeLabel(vessel)+' · '+when(vessel.seen)+' · Open Waters AIS · MMSI '+vessel.mmsi;
    $('vesselSpotlightMotion').textContent=speed+' · '+heading(vessel);
    $('vesselSpotlightPosition').textContent=closest.km<=1.5
      ?'Reported within about 1.5 km of '+closest.lock.name+'. Proximity does not establish lock occupancy.'
      :'Nearest mapped lock: '+closest.lock.name+' · '+closest.km.toFixed(1)+' km away (approximate).';
    $('vesselSpotlightDestination').textContent=vessel.destination
      ?'AIS destination: '+vessel.destination+' (self-reported; not a verified next lock or arrival time).'
      :'Next lock and arrival time not verified from AIS.';
    card.hidden=false;
  }
  function focusVessel(mmsi,scrollToCard=false){
    const vessel=vesselData.find(v=>String(v.mmsi)===String(mmsi));
    if(!vessel)return;
    if(Date.now()-lastComparisonCheck>viewingIntelligence.CHECK_AGE ||
       !window.GreatLakesAisEvidence.positionFresh(vessel,Date.now())){expireEvidence();return;}
    if(selected!=='all' && distanceKm(vessel,LOCKS.find(l=>l.id===selected))>5)chooseLock('all',false);
    selectedVessel=String(vessel.mmsi);
    renderTrafficBrief();
    hideLockPreview();
    renderVesselSpotlight();
    shipMarkers.forEach((marker,key)=>{
      marker.setZIndexOffset(key===selectedVessel?1500:1050);
      marker.getElement()?.classList.toggle('is-selected',key===selectedVessel);
    });
    if(map)map.setView([vessel.lat,vessel.lon],Math.max(13,map.getZoom()),{animate:false});
    if(scrollToCard){
      const reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const card=$('vesselSpotlight');
      card.focus({preventScroll:true});
      card.scrollIntoView({behavior:reduce?'instant':'smooth',block:'nearest'});
    }
  }
  function renderMarkers() {
    if(!shipsLayer)return;
    shipsLayer.clearLayers();
    shipMarkers.clear();
    vesselData.forEach(v=>{
      const name=v.name||'Vessel '+v.mmsi;
      const marker=L.marker([v.lat,v.lon],{icon:shipIcon(v),keyboard:true,title:name,zIndexOffset:selectedVessel===v.mmsi?1500:1050}).addTo(shipsLayer);
      marker.getElement()?.setAttribute('aria-label','View ship report for '+name+', MMSI '+v.mmsi);
      marker.bindTooltip(el('span',name),{direction:'top'});
      marker.on('click',()=>focusVessel(v.mmsi,true));
      marker.getElement()?.classList.toggle('is-selected',selectedVessel===String(v.mmsi));
      shipMarkers.set(String(v.mmsi),marker);
    });
  }
  async function refresh() {
    if(busy)return;
    busy=true;$('refreshShips').disabled=true;
    status.textContent='Checking recent AIS reports…';
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch(API,{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw new Error('service unavailable');
      const data=await response.json();
      if(!data.ok||!Array.isArray(data.vessels))throw new Error('invalid vessel response');
      const clean=watch.observations(data,Date.now(),snapshots,lastComparisonCheck);
      if(!clean)throw new Error('Outdated AIS check');
      snapshots=clean.current;
      lastComparisonCheck=clean.checked;
      vesselData=Array.from(snapshots.values(),pair=>pair.v);
      comparisonData={...data,vessels:vesselData};
      evidenceKey=movementKey(vesselData,Date.now());
      status.textContent=vesselData.length?'Recent AIS positions available':'No recent AIS positions in returned coverage';
      updated.textContent='Last checked '+when(data.checkedAt)+' · positions at most 30 minutes old';
      aisState='available';renderList();renderTrafficBrief();renderMarkers();renderLockDetail();renderShoreWatch();renderVesselSpotlight();
      const credits=$('sourceCredit');credits.replaceChildren(el('span','Open Waters AIS'));
      (Array.isArray(data.attribution)?data.attribution:[]).forEach(a=>credits.append(el('span',a?.credit||a?.source)));
    } catch (_) {
      comparisonData=null;snapshots=new Map();
      vesselData=[];
      status.textContent='AIS data unavailable — official vessel schedule remains available below';
      updated.textContent='Unable to verify fresh AIS positions';
      aisState='unavailable';renderList();renderTrafficBrief();renderMarkers();renderLockDetail();renderShoreWatch();renderVesselSpotlight();
    } finally {
      window.clearTimeout(timeout);fleet?.render();busy=false;$('refreshShips').disabled=false;
    }
  }
  // Cameras are embedded only after a deliberate click. No API here proves
  // current uptime: YouTube controls playback, and the PTZ view can change.
  const cameraFrame=$('canalCameraFrame');
  const cameraPlay=$('canalCameraPlay');
  const cameraStop=$('canalCameraStop');
  cameraPlay.addEventListener('click',()=>{
    cameraFrame.src='https://www.youtube-nocookie.com/embed/yF7XdpkL34w?autoplay=1&rel=0';
    cameraFrame.hidden=false;
    cameraPlay.hidden=true;
    cameraStop.hidden=false;
  });
  cameraStop.addEventListener('click',()=>{
    cameraFrame.removeAttribute('src');
    cameraFrame.hidden=true;
    cameraPlay.hidden=false;
    cameraStop.hidden=true;
  });
  $('vesselSpotlightDismiss').addEventListener('click',()=>{selectedVessel=null;fleet?.select('');$('vesselSpotlight').hidden=true;renderTrafficBrief();$('trafficBrief').focus({preventScroll:true});shipMarkers.forEach(marker=>marker.getElement()?.classList.remove('is-selected'));});
  $('shipSearch').addEventListener('input',renderList);
  select.addEventListener('change',()=>chooseLock(select.value,true,false));
  $('refreshShips').addEventListener('click',refresh);
  $('showAllLocks').addEventListener('click',()=>chooseLock('all'));
  $('shoreComparisonChoose')?.addEventListener('click',()=>{
    renderViewingComparison();
    if(comparisonChoice)chooseLock(comparisonChoice,true,false);
  });
  $('shoreWatchChoices').addEventListener('click',event=>{
    const button=event.target.closest('[data-spot]');
    if(!button)return;
    activeWatchSpot=button.dataset.spot;
    chooseLock(activeWatchSpot,true,false);
  });
  $('shoreWatchMap').addEventListener('click',()=>{
    chooseLock(activeWatchSpot,true,false);
    $('shipMap').scrollIntoView({behavior:window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
  });
  $('lockDetailPrevious').addEventListener('click',()=>chooseLock($('lockDetailPrevious').dataset.previous));
  $('lockDetailNext').addEventListener('click',()=>chooseLock($('lockDetailNext').dataset.next));
  $('mapLockPreviewDismiss').addEventListener('click',hideLockPreview);
  $('mapLockPreviewPrevious').addEventListener('click',()=>chooseLock($('mapLockPreviewPrevious').dataset.previous,true,false));
  $('mapLockPreviewNext').addEventListener('click',()=>chooseLock($('mapLockPreviewNext').dataset.next,true,false));
  function openFullLockStory(){
    hideLockPreview();
    const card=$('lockDetail');
    card.scrollIntoView({behavior:window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    card.focus({preventScroll:true});
  }
  $('mapLockPreviewOpen').addEventListener('click',openFullLockStory);
  $('lockInstantOpen').addEventListener('click',openFullLockStory);
  // A restored scroll position can leave a focused fragment several screens
  // away. Keep native links and history. Correct once after the jump settles,
  // only if the user has not started a different action in the meantime.
  const mapTarget=$('canal-map');
  let pendingJump;
  function checkMapLanding(){
    if(pendingJump)pendingJump();
    if(location.hash!=='#canal-map'||document.activeElement!==mapTarget)return;
    const inputs=['keydown','wheel','pointerdown','touchstart','pagehide'];
    const timer=window.setTimeout(()=>{
      cancel();
      if(document.hidden||location.hash!=='#canal-map'||document.activeElement!==mapTarget)return;
      const rect=mapTarget.getBoundingClientRect();
      if(rect.bottom<=0||rect.top>=window.innerHeight){
        mapTarget.scrollIntoView({block:'start',behavior:'instant'});
      }
    },900);
    function cancel(){
      window.clearTimeout(timer);
      inputs.forEach(type=>window.removeEventListener(type,cancel,true));
      pendingJump=null;
    }
    pendingJump=cancel;
    inputs.forEach(type=>window.addEventListener(type,cancel,{capture:true,passive:true}));
  }
  mapTarget?.addEventListener('focus',checkMapLanding);
  window.addEventListener('hashchange',checkMapLanding);

  let evidenceKey='', lastMinute=0;
  const initial=requestedLock()??readLock();
  const first=LOCKS.some(lock=>lock.id===initial)?initial:'all';
  for(const selector of ['.wc-route','.wc-find','#refreshShips','.ship-map-stage']){
    document.querySelector(selector).hidden=false;
  }
  renderLocks();initMap();chooseLock(first,first!=='all');updateClock();refresh();
  document.addEventListener('DOMContentLoaded',()=>{
    mountFleet();
    document.querySelector('a[href="#my-ships"]').hidden=!fleet;
    if(location.hash==='#my-ships')$('my-ships').open=true;
  },{once:true});
  document.querySelector('a[href="#my-ships"]').addEventListener('click',()=>{$('my-ships').open=true;});
  // Expire retained reports and direction claims without requesting more AIS.
  function movementKey(rows,now){
    return rows.map(v=>String(v.mmsi)+':'+String(window.GreatLakesAisEvidence?.motion(v,now).approachEligible===true)).join('|');
  }
  function expireEvidence(){
    if(document.hidden)return;
    updateClock();
    if(aisState!=='available')return;
    const now=Date.now(),fresh=vesselData.filter(v=>window.GreatLakesAisEvidence?.positionFresh(v,now)===true);
    const key=movementKey(fresh,now);
    renderViewingComparison();
    if(now-lastComparisonCheck>viewingIntelligence.CHECK_AGE || now<lastComparisonCheck){
      comparisonData=null;snapshots=new Map();vesselData=[];aisState='unavailable';
      status.textContent=updated.textContent='Position check expired. Refresh for new reports.';
      renderList();renderTrafficBrief();renderMarkers();renderLockDetail();renderShoreWatch();renderVesselSpotlight();fleet?.render();
      return;
    }
    if(key===evidenceKey){
      const minuteKey=Math.floor(now/60000);
      if(minuteKey!==lastMinute){lastMinute=minuteKey;renderTrafficBrief();renderVesselSpotlight();renderShoreWatch();}
      return;
    }
    evidenceKey=key;vesselData=fresh;
    status.textContent=vesselData.length?'Recent AIS positions available':'No recent AIS positions in returned coverage';
    renderList();renderTrafficBrief();renderMarkers();renderLockDetail();renderShoreWatch();renderVesselSpotlight();fleet?.render();
  }
  window.setInterval(refresh,120000);
  window.setInterval(expireEvidence,15000);
  document.addEventListener('visibilitychange',expireEvidence);
  window.addEventListener('pageshow',expireEvidence);
})();
