(function () {
  "use strict";

  var views = {
    overview: {
      label: "All Great Lakes",
      lat: 44.8,
      lng: -84.7,
      zoom: 5,
      description: "The lake-wide view shows AIS-equipped traffic across all five Great Lakes. Zoom in or choose a corridor for a faster read on a known commercial route.",
      watch: "Start here when you do not know which lake a vessel is on. For named passage activity, open BoatNerd's lake-wide map.",
      passage: "https://ais.boatnerd.com/",
      passageLabel: "Open BoatNerd lake-wide map",
      conditions: false
    },
    soo: {
      label: "Soo Locks",
      lat: 46.5036,
      lng: -84.36,
      zoom: 13,
      description: "This view centers on the Soo Locks and the St. Marys River approaches. Downbound vessels arrive from Lake Superior; upbound vessels approach from the lower river.",
      watch: "Best shore view: the Soo Locks Visitor Center observation deck. Use the passage list to see recent named-vessel activity without guessing from the map alone.",
      passage: "https://ais.boatnerd.com/passage/port/soo-locks",
      passageLabel: "Open Soo Locks passage list",
      conditions: true
    },
    mackinac: {
      label: "Straits of Mackinac",
      lat: 45.817,
      lng: -84.74,
      zoom: 11,
      description: "This view covers the Straits of Mackinac, where Lake Michigan and Lake Huron traffic converges beneath and around the bridge corridor.",
      watch: "Best shore views: the Mackinaw City waterfront and Bridge View Park in St. Ignace. Check bridge conditions separately if your trip includes a crossing.",
      passage: "https://ais.boatnerd.com/passage/port/straits-of-mackinac",
      passageLabel: "Open Straits passage list",
      conditions: true
    },
    duluth: {
      label: "Duluth–Superior",
      lat: 46.779,
      lng: -92.087,
      zoom: 12,
      description: "This view centers on Duluth–Superior harbor and the Aerial Lift Bridge approach, a major western Lake Superior cargo gateway.",
      watch: "Best shore view: Canal Park beside the Aerial Lift Bridge. Port timing can change, so use the live map and current passage activity together.",
      passage: "https://ais.boatnerd.com/passage/port/duluth-superior",
      passageLabel: "Open Duluth–Superior passage list",
      conditions: true
    },
    "port-huron": {
      label: "Port Huron",
      lat: 42.987,
      lng: -82.424,
      zoom: 12,
      description: "This view follows the Blue Water Bridge and upper St. Clair River, a narrow corridor used by vessels moving between Lake Huron and the lower lakes.",
      watch: "Best shore view: Vantage Point and the riverwalk south of the Blue Water Bridge. Current and traffic direction are easiest to read here at close range.",
      passage: "https://ais.boatnerd.com/passage/port/port-huron",
      passageLabel: "Open Port Huron passage list",
      conditions: true
    },
    detroit: {
      label: "Detroit River",
      lat: 42.255,
      lng: -83.02,
      zoom: 11,
      description: "This view follows the Detroit River between Lake St. Clair and Lake Erie, including the downtown reach and the Rouge River industrial corridor.",
      watch: "Best broad view: Belle Isle. Riverfront parks provide closer looks, but vessel speed and sight lines vary through the corridor.",
      passage: "https://ais.boatnerd.com/passage/port/detroit",
      passageLabel: "Open Detroit passage list",
      conditions: true
    },
    saginaw: {
      label: "Saginaw Bay",
      lat: 43.657,
      lng: -83.874,
      zoom: 10,
      description: "This view covers the lower Saginaw River and Inner Saginaw Bay, where freighters serving Bay City and Saginaw move between the dredged channel and Lake Huron.",
      watch: "Best shore views: Bay City's riverfront parks and bridge approaches. Traffic is less continuous than at the Soo or St. Clair River, so the passage list matters.",
      passage: "https://ais.boatnerd.com/passage/port/saginaw-river",
      passageLabel: "Open Saginaw River passage list",
      conditions: true
    }
  };

  var mapFrame = document.getElementById("freighterMap");
  if (!mapFrame) return;

  var statusText = document.getElementById("mapStatusText");
  var statusDot = document.getElementById("mapStatusDot");
  var refreshButton = document.getElementById("mapRefresh");
  var corridorLabel = document.getElementById("corridorLabel");
  var corridorTitle = document.getElementById("corridorTitle");
  var corridorCopy = document.getElementById("corridorCopy");
  var watchNote = document.getElementById("watchNote");
  var passageLink = document.getElementById("passageLink");
  var stationTitle = document.getElementById("stationTitle");
  var stationSource = document.getElementById("stationSource");
  var windValue = document.getElementById("windValue");
  var waveValue = document.getElementById("waveValue");
  var waterValue = document.getElementById("waterValue");
  var conditionTime = document.getElementById("conditionTime");
  var activeView = "overview";
  var stationsPromise = null;

  var finder=document.getElementById("finder-layout");
  var finderRail=finder?.querySelector(".finder-rail"), finderRows=new Map();
  var finderType=document.getElementById("finder-type");
  var expandMap=document.getElementById("finder-expand"), frameShips=document.getElementById("finder-frame");
  var map = typeof L !== "undefined" ? L.map(mapFrame, {scrollWheelZoom:false,minZoom:finder?3:0,zoomSnap:finder?0.25:1}).setView([44.8,-84.7],5) : null;
  var layer = map ? L.layerGroup().addTo(map) : null;
  var visibleShipMarkers = new Map();
  if (map) {
    var tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {minZoom:finder && window.FreighterBasin?8:0,maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
    if(finder){
      var tileNote=document.getElementById("finder-tile-note");
      tiles.on("tileerror",function(){if(map.getZoom()>=7.5)tileNote.hidden=false;});
      tiles.on("loading",function(){tileNote.hidden=true;});
      map.on("zoomend",function(){if(map.getZoom()<7.5)tileNote.hidden=true;});
    }
  }
  else {mapFrame.textContent = "Map unavailable; recent vessel reports are listed below.";mapFrame.parentElement.classList.add("map-stage-unavailable");}
  var reports = null, busy = false, lastFailed = false;
  var initialReports = document.getElementById("freighter-initial-reports");
  if(initialReports){
    try {
      var seed=JSON.parse(initialReports.textContent);
      if(seed.ok && Array.isArray(seed.vessels) && Array.isArray(seed.attribution))reports=seed;
    } catch (_) { /* Normal browser fetch remains available. */ }
  }
  var vesselSearch = document.getElementById("freighterNameSearch");
  var vesselSearchStatus = document.getElementById("freighterSearchStatus");
  var searchAllButton = document.getElementById("freighterSearchAll");
  var clearSearchButton = document.getElementById("freighterClearSearch");
  var vesselList = document.getElementById("freighterVessels");
  // Optional fleet controls exist on Freighter Central only. The dedicated tracker shares the vessel-type filter.
  var hubFleet = document.getElementById("hub-fleet-filter");
  var hubFleetStatus = document.getElementById("hub-fleet-status");
  var hubFleetButtons = hubFleet ? Array.prototype.slice.call(hubFleet.querySelectorAll("[data-hub-vessel-type]")) : [];
  var hubVesselType = "all";
  var sourceCredits = document.getElementById("freighterCredits");
  var activityGrid=document.getElementById("activity-grid"), activityChecked=document.getElementById("activity-checked");
  var inspector=document.getElementById("ship-inspector"), inspectorTitle=document.getElementById("ship-inspector-title");
  var inspectorStatus=document.getElementById("ship-inspector-status"), inspectorFacts=document.getElementById("ship-inspector-facts");
  var inspectorClose=document.getElementById("ship-inspector-close"), selectedMmsi=null, selectedName=null;
  var storyBox=document.getElementById("ship-story"), storyPromise=null;
  var hubShipDesk=!!(inspector&&inspector.hasAttribute("data-hub-inspector"));
  var storyRequest=0;
  var corridorKeys=["soo","mackinac","duluth","port-huron","detroit","saginaw"];
  function recent(v,now){ return window.GreatLakesAisEvidence?.positionFresh(v,now)===true; }
  function corridorRadius(key){return key==="saginaw"?60:35;}
  function inCorridor(v,key){var view=views[key];return distanceMiles(view.lat,view.lng,v.lat,v.lon)<=corridorRadius(key);}
  // Optional Freighter Central consumer. The dedicated tracker has no saved-waterways element.
  // Reuse the same fresh AIS and corridor-radius rules, without another source request.
  function publishHubActivity(now) {
    var desk=document.getElementById("my-waterways");
    if(!desk)return;
    var counts=null;
    if(reports&&!lastFailed){
      var fresh=reports.vessels.filter(function(v){return recent(v,now);});
      counts={};
      corridorKeys.forEach(function(key){counts[key]=fresh.filter(function(v){return inCorridor(v,key);}).length;});
    }
    desk.dispatchEvent(new CustomEvent("freighter-corridor-report",{detail:{counts:counts,checkedAt:reports?reports.checkedAt:null,failed:lastFailed}}));
  }
  function updateActivity(now){
    if(!activityGrid)return;
    var fresh=reports.vessels.filter(function(v){return recent(v,now);});
    corridorKeys.forEach(function(key){
      var n=fresh.filter(function(v){return inCorridor(v,key);}).length;
      var button=activityGrid.querySelector('[data-activity-key="'+key+'"]');
      if(!button){button=node("button","");button.type="button";button.className="activity-button";button.dataset.activityKey=key;
        button.addEventListener("click",function(){selectView(key,{updateHash:true,track:true});document.getElementById("live-map").scrollIntoView({block:"start",behavior:"smooth"});});activityGrid.append(button);}
      button.replaceChildren();
      button.setAttribute("aria-pressed",key===activeView?"true":"false");
      button.title="Show "+views[key].label+" on the map";
      button.append(node("strong",views[key].label),node("span",n+" recent "+(n===1?"report":"reports")),node("small","within ~"+corridorRadius(key)+" miles"));
    });
    activityChecked.textContent=(lastFailed?"Refresh failed; showing retained reports. ":"")+"Feed checked "+new Date(reports.checkedAt).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Detroit",timeZoneName:"short"})+" · reports at most 30 min old";
  }
  // The dedicated tracker can follow a name even outside the current map filter.
  var watch = window.FreighterWatch?.mount({
    fresh: function () {
      return reports && reports.vessels.filter(function (v) { return recent(v, Date.now()); });
    },
    failed: function () { return lastFailed; },
    areas: function (v) {
      return corridorKeys.filter(function (key) { return inCorridor(v,key); }).map(function (key) {
        return {key:key, label:views[key].label, miles:corridorRadius(key)};
      });
    },
    locate: function (v) {
      vesselSearch.value = "";
      if(finder)hubVesselType=finderType.value="all";
      selectView("overview", {updateHash:true,track:false});
      if(!openReport(v,"saved"))return;
      if (map) {
        map.setView([v.lat,v.lon],12,{animate:false});
        visibleShipMarkers.get(String(v.mmsi))?.openPopup();
      }
      var target = map ? mapFrame : inspector;
      target.setAttribute("tabindex","-1");
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center"});
    }
  });
  function normalizedShipName(value){return String(value||"").toUpperCase().replace(/[^A-Z0-9]/g,"");}
  function storyFor(catalog,v,now){
    if(!catalog||catalog.schemaVersion!==1||!Array.isArray(catalog.stories))return null;
    var name=normalizedShipName(v.name);
    if(!name)return null;
    var matches=catalog.stories.filter(function(x){return x.mmsi===String(v.mmsi) && normalizedShipName(x.aisName)===name;});
    if(matches.length!==1)return null;
    var checked=Date.parse((matches[0].reviewedOn||catalog.checkedOn)+"T00:00:00Z"),age=now-checked;
    if(!Number.isFinite(checked)||age<0||age>180*86400000)return null;
    return matches[0];
  }
  function renderStory(v){
    if(!storyBox)return;
    var id=String(v.mmsi), storyKey=id+":"+normalizedShipName(v.name);
    if(storyBox.dataset.storyKey===storyKey)return;
    var request=++storyRequest;
    storyBox.dataset.storyKey=storyKey;
    storyBox.hidden=!hubShipDesk;storyBox.replaceChildren();
    if(hubShipDesk){var loading=node("p","Checking the reviewed ship profiles…");loading.className="hub-story-message";storyBox.append(loading);}
    if(!storyPromise)storyPromise=fetch("/assets/freighter-card-stories.json").then(function(r){if(!r.ok)throw Error("stories unavailable");return r.json();}).catch(function(){storyPromise=null;return null;});
    storyPromise.then(function(catalog){
      if(request!==storyRequest||selectedMmsi!==id||selectedName!==normalizedShipName(v.name)||inspector.hidden)return;
      var story=storyFor(catalog,v,Date.now());
      if(!story){
        if(hubShipDesk){
          var message=node("p",catalog?"A reviewed history is not available for this exact vessel identity yet. The AIS details above are still available.":"The ship-history catalog could not be loaded. You can still read the AIS report above.");
          message.className="hub-story-message";storyBox.replaceChildren(message);storyBox.hidden=false;
        }
        if(!catalog)delete storyBox.dataset.storyKey;
        return;
      }
      var content=document.createElement("div"), eyebrow=node("p","SHIP STORY"), heading=node("h4",story.headline), text=node("p",story.history);
      var link=node("a",story.storyUrl.startsWith("/")?"Read this ship’s full story →":"Read the operator’s ship profile →"),source=node("a","History source");
      eyebrow.className="activity-kicker";link.href=story.storyUrl;link.className="ship-story-link";source.href=story.historySource;source.target="_blank";source.rel="noopener";
      content.append(eyebrow,heading,text);
      if(story.specs){
        var stats=document.createElement("dl");stats.className="ship-profile-specs";
        [["Built (operator)",String(story.specs.built)],["Overall length",story.specs.lengthFeet.toLocaleString("en-US")+" ft"],["Carrying capacity",story.specs.capacityGrossTons.toLocaleString("en-US")+" gross tons"]].forEach(function(field){var cell=document.createElement("div");cell.append(node("dt",field[0]),node("dd",field[1]));stats.append(cell);});
        var specLink=node("a","Published ship specifications");specLink.href=story.specs.source;specLink.target="_blank";specLink.rel="noopener";
        var specNote=node("p","Capacity is a published design/operating specification, not current cargo aboard.");specNote.className="ship-story-note";
        content.append(stats,specLink,specNote);
      }
      if(story.lookFor){var observation=document.createElement("p");observation.append(node("strong","Look for: "),document.createTextNode(story.lookFor));content.append(observation);}
      var note=node("p","Identity cross-check reviewed "+(story.reviewedOn||catalog.checkedOn)+" · AIS details can change.");note.className="ship-story-note";
      content.append(link,document.createTextNode(" · "),source,note);
      storyBox.replaceChildren();storyBox.classList.toggle("has-photo",!!story.image);
      if(story.image){
        var picture=document.createElement("img");picture.src=story.image;picture.alt=story.imageAlt;picture.loading="lazy";
        var figure=document.createElement("figure"),caption=document.createElement("figcaption"),credit=node("a",story.photoCredit);
        credit.href=story.photoSource;credit.target="_blank";credit.rel="noopener";caption.append(credit);
        if(story.licenseUrl){var license=node("a","License");license.href=story.licenseUrl;license.target="_blank";license.rel="noopener";caption.append(document.createTextNode(" · "),license);}
        caption.append(document.createTextNode(" · Historical photograph, not live"));figure.append(picture,caption);
        picture.addEventListener("error",function(){if(request!==storyRequest)return;figure.hidden=true;storyBox.classList.remove("has-photo");});
        storyBox.append(figure);
      }
      storyBox.append(content);storyBox.hidden=false;
    });
  }
  function syncHarborSelection(){
    if(activeView!=="mackinac"||!visibleShipMarkers)return;
    visibleShipMarkers.forEach(function(marker,id){
      var el=marker.getElement();
      if(!el?.classList.contains("mackinac-harbor-symbol"))return;
      var selected=id===selectedMmsi;
      el.classList.toggle("is-selected",selected);
      // Revert to the state carried by the marker at its last report.
      var state=el.dataset.harborMotion;
      if(state)el.classList.toggle("is-"+state,!selected);
    });
  }
  function showShip(v,now){
    if(!inspector)return;
    selectedMmsi=String(v.mmsi);selectedName=normalizedShipName(v.name);syncHarborSelection();inspector.hidden=false;inspectorTitle.textContent=v.name||("Vessel "+v.mmsi);
    if(finder){describeLocation(v);markSelection();}
    watch?.select(v.name);
    var winterLink=document.getElementById("ship-winter-link");
    if(winterLink){
      winterLink.hidden=!normalizedShipName(v.name);
      winterLink.href="/great-lakes-freighter-winter-layup/#"+new URLSearchParams({ship:v.name||""});
      winterLink.textContent="Check winter records for "+(v.name||"this ship")+" →";
    }
    renderStory(v);
    inspectorStatus.textContent="Last reported "+Math.max(0,Math.round((now-Date.parse(v.seen))/60000))+" min ago · "+v.source+" · MMSI "+v.mmsi;
    inspectorFacts.replaceChildren();
    var evidence=finder&&lastFailed?null:window.GreatLakesAisEvidence?.motion(v,now);
    var motionLabel=evidence?.state==="moving"?"Recent reported movement":evidence?.state==="low-reported-speed"?"Recent low reported speed":"Current movement not established";
    var fields=[["Reported type",vesselShape(v).label],["Movement evidence",motionLabel],["Reported speed",!Number.isFinite(v.speedKnots)?"Not reported":(v.speedKnots*1.15078).toFixed(1)+" mph ("+v.speedKnots.toFixed(1)+" kn)"],
      ["Course",!Number.isFinite(v.course)?"Not reported":Math.round(v.course)+"°"],
      ["AIS destination",v.destination||"Not reported"],
      ["Reported length",!Number.isFinite(v.lengthMeters)?"Not reported":Math.round(v.lengthMeters*3.28084)+" ft"]];
    fields.forEach(function(field){var div=document.createElement("div");div.append(node("dt",field[0]),node("dd",field[1]));inspectorFacts.append(div);});
  }
  function clearShip(){storyRequest++;selectedMmsi=null;selectedName=null;syncHarborSelection();markSelection();if(finder && map)map.closePopup();if(inspector)inspector.hidden=true;if(storyBox){storyBox.hidden=true;storyBox.replaceChildren();storyBox.classList.remove("has-photo");delete storyBox.dataset.storyKey;}}
  if(inspectorClose)inspectorClose.addEventListener("click",function(){
    clearShip();
    if(hubShipDesk){var heading=document.getElementById("hub-map-title");if(heading)heading.focus();}
    else vesselSearch.focus();
  });
  function meetHubShip(v){
    if(map)map.closePopup();
    showShip(v,Date.now());
    if(inspectorTitle)inspectorTitle.focus({preventScroll:true});
    if(inspector)inspector.scrollIntoView({block:"nearest",behavior:"auto"});
  }
  function node(tag, value) {var el=document.createElement(tag);el.textContent=value;return el;}
  // AIS type codes describe broad vessel categories, not an exact hull or identity.
  function vesselShape(v) {
    var t=typeof v.shipType==="number"?v.shipType:0;
    if(t>=70&&t<80)return {kind:"cargo",label:"Cargo vessel"};
    if(t>=80&&t<90)return {kind:"tanker",label:"Tanker"};
    if(t>=60&&t<70)return {kind:"passenger",label:"Passenger vessel"};
    if(t===31||t===32||t===52)return {kind:"tug",label:"Tug or towing vessel"};
    if(t===30)return {kind:"fishing",label:"Fishing vessel"};
    return {kind:"other",label:"Vessel type not shown"};
  }
  function shipIcon(v,view,selected=false,zoom=12) {
    // Mackinac uses Duluth's exact shared AIS glyph family. Other tracker/hub views keep their existing rendering.
    if(view==='mackinac'&&typeof window!=='undefined'&&window.SeawayVesselIcons){
      var harborShape=window.SeawayVesselIcons.icon(v,{zoom,selected});
      var state=selected?'selected':typeof v.speedKnots!=='number'||!Number.isFinite(v.speedKnots)?'motion-unknown':v.speedKnots>.5?'local':'stopped';
      var [w,h]=harborShape.size;
      return L.divIcon({className:['tracker-ship-marker','ship-map-marker','soo-ais-symbol','mackinac-harbor-symbol','type-'+harborShape.kind,'size-'+harborShape.band,'is-'+state].join(' '),html:'<span class="ship-glyph" aria-hidden="true">'+harborShape.html+'</span>',iconSize:[w,h],iconAnchor:[Math.round(w/2),Math.round(h/2)],popupAnchor:[0,-Math.round(h/2)]});
    }
    var shape=vesselShape(v), length=typeof v.lengthMeters==="number"?v.lengthMeters:null;
    var size=length>0?(length>=200?"large":length>=80?"medium":"small"):"unknown";
    var width=size==="large"?60:size==="medium"?50:size==="small"?40:44, height=32;
    var state=v.speedKnots===null?"unknown":v.speedKnots>0.5?"moving":"stopped";
    var details={
      cargo:'<path class="ship-house" d="M8 19 V9 H20 V19 Z"/><rect class="ship-stack" x="12" y="5" width="4" height="4"/><path class="ship-detail" d="M25 16h8m4 0h8m4 0h7"/>',
      tanker:'<path class="ship-house" d="M8 19 V9 H20 V19 Z"/><rect class="ship-stack" x="12" y="5" width="4" height="4"/><path class="ship-detail" d="M23 16h34 M28 13v6m13-6v6m13-6v6"/>',
      passenger:'<path class="ship-house" d="M10 19 V10 H53 L60 19 Z"/><path class="ship-detail dark" d="M15 13h4m4 0h4m4 0h4m4 0h4m4 0h4"/><rect class="ship-stack" x="24" y="6" width="5" height="4"/>',
      tug:'<path class="ship-house" d="M18 19 V9 H39 L44 19 Z"/><rect class="ship-stack" x="27" y="5" width="4" height="4"/><path class="ship-detail dark" d="M22 12h6m4 0h6"/>',
      fishing:'<path class="ship-house" d="M12 19 V11 H27 V19 Z"/><path class="ship-detail" d="M40 19V7m0 1 13 9M37 8h8"/>',
      other:'<path class="ship-house" d="M12 19 V11 H29 V19 Z"/><path class="ship-detail dark" d="M16 14h5m3 0h3"/>'
    };
    var html='<svg viewBox="0 0 72 32" aria-hidden="true" focusable="false"><path class="ship-hull" d="M3 19 H62 L69 15 L66 21 L58 25 H11 Z"/>'+details[shape.kind]+'</svg>';
    return L.divIcon({className:"tracker-ship-marker is-"+state+" type-"+shape.kind+" size-"+size,html:html,iconSize:[width,height],iconAnchor:[width/2,height/2],popupAnchor:[0,-height/2]});
  }
  function vesselMatchesSearch(vessel,rawQuery) {
    var raw=String(rawQuery||"").trim();
    if(!raw)return true;
    if(/^\d+$/.test(raw) && String(vessel.mmsi==null?"":vessel.mmsi).includes(raw))return true;
    function words(value){
      return String(value||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim().split(/\s+/).filter(Boolean);
    }
    var terms=words(raw), name=words(vessel.name);
    if(!terms.length || !name.length)return false;
    return terms.every(function(term){return name.some(function(part){return part.startsWith(term);});});
  }
  function fleetCounts(vessels) {
    var counts={all:vessels.length,cargo:0,tanker:0,tug:0,passenger:0,fishing:0,other:0};
    vessels.forEach(function(v){counts[vesselShape(v).kind]++;});
    return counts;
  }
  function filterFleet(vessels,kind) {
    return kind==="all"?vessels:vessels.filter(function(v){return vesselShape(v).kind===kind;});
  }
  function updateHubFleet(matches,visibleCount,query) {
    if(!hubFleet||!hubFleetStatus)return;
    var counts=matches===null?null:fleetCounts(matches);
    hubFleetButtons.forEach(function(button){
      var kind=button.getAttribute("data-hub-vessel-type");
      button.querySelector("strong").textContent=counts===null?"—":String(counts[kind]);
      button.disabled=counts===null;
      button.setAttribute("aria-pressed",kind===hubVesselType?"true":"false");
    });
    if(counts===null){
      hubFleetStatus.textContent="AIS reports unavailable. Vessel-type counts are unknown, not zero.";
      return;
    }
    var scope=query?"matching your ship-name search":"in "+views[activeView].label;
    var text=(lastFailed?"Refresh unavailable; retained reports. ":"")+"Showing "+visibleCount+" of "+counts.all+" recent AIS reports "+scope+".";
    if(hubVesselType!=="all")text+=" Select All ships to remove the type filter.";
    if(!counts.all)text+=" No recent reports returned; this does not mean the waterway is empty.";
    hubFleetStatus.textContent=text;
  }
  // The small-scale map can draw the whole basin without waiting for tile requests.
  // Only group reports at overview scales. Keep the original locations for the
  // list, search, zoom-to-results, and all corridor and bridge decisions.
  var groups=map && finder ? L.layerGroup().addTo(map) : null;
  function groupReports() {
    if(!groups)return;
    groups.clearLayers();
    var bins=[],grouping=activeView==="overview" && map.getZoom()<10 && visibleShipMarkers.size>6;
    visibleShipMarkers.forEach(function(marker,id){
      if(!grouping || id===selectedMmsi){
        if(!layer.hasLayer(marker))layer.addLayer(marker);
        return;
      }
      var point=map.latLngToLayerPoint(marker.getLatLng());
      var bin=bins.find(function(b){return point.distanceTo(b.point)<35;});
      if(!bin){bin={point:point,ships:[]};bins.push(bin);}
      bin.ships.push(marker);
    });
    bins.forEach(function(bin){
      if(bin.ships.length===1){
        if(!layer.hasLayer(bin.ships[0]))layer.addLayer(bin.ships[0]);
        return;
      }
      var bounds=L.latLngBounds(bin.ships.map(function(marker){
        if(layer.hasLayer(marker))layer.removeLayer(marker);
        return marker.getLatLng();
      }));
      var count=bin.ships.length;
      var label="Zoom to "+count+" ship reports";
      var circle=L.divIcon({className:"report-group",iconSize:[36,36],html:"<span>"+count+"</span>"});
      var badge=L.marker(bin.ships[0].getLatLng(),{icon:circle,title:label,alt:label,keyboard:true}).addTo(groups);
      badge.getElement().setAttribute("aria-label",label);
      function zoomGroup(){
        map.fitBounds(bounds,{padding:[52,74],maxZoom:13,animate:false});
        measureFinder("tracker_group_open");
      }
      badge.on("click",zoomGroup);
      badge.getElement().addEventListener("keydown",function(event){
        if(event.key==="Enter" || event.key===" "){event.preventDefault();zoomGroup();}
      });
    });
    markSelection();
  }

  function drawBasin() {
    if(!map || !finder || !window.FreighterBasin)return;
    var basin=L.layerGroup();
    L.geoJSON(window.FreighterBasin,{interactive:false,style:{
      color:"#4494a5",weight:1,fillColor:"#93d1dc",fillOpacity:1
    }}).addTo(basin);
    var places=[
      [48.2,-80.9,"Ontario"],[44.2,-89.8,"Wisconsin"],[43.4,-84.8,"Michigan"],
      [42.1,-77.7,"New York"],[40.75,-82.4,"Ohio"],[47.8,-87.8,"Superior"]
    ];
    places.forEach(function(p){
      var icon=L.divIcon({className:"basin-caption",iconSize:[82,18],html:p[2]});
      L.marker([p[0],p[1]],{icon:icon,keyboard:false,interactive:false,pane:"overlayPane"}).addTo(basin);
    });
    function changeScale(){
      var overview=map.getZoom()<7.5;
      mapFrame.classList.toggle("basin-scale",overview);
      if(overview && !map.hasLayer(basin))basin.addTo(map);
      if(!overview && map.hasLayer(basin))map.removeLayer(basin);
    }
    changeScale();
    map.on("zoomend",changeScale);
  }

  // Count the first occurrence per document. No search text, vessel IDs or positions.
  var measured = new Set();
  function measureFinder(event) {
    if (!finder || measured.has(event) || typeof window.gtag !== "function") return;
    try {
      window.gtag("event",event,{page_location:location.origin+location.pathname});
      measured.add(event);
    } catch (_) { /* Analytics must never block a lookup. */ }
  }

  function nearbyWaterway(v) {
    var closest;
    corridorKeys.forEach(function(key){
      var view=views[key], miles=distanceMiles(view.lat,view.lng,v.lat,v.lon);
      if(miles<=corridorRadius(key) && (!closest || miles<closest.miles)){
        closest={key:key,miles:miles,label:view.label};
      }
    });
    return closest;
  }

  function markSelection() {
    if(!finder)return;
    finder.classList.toggle("has-selection",!!selectedMmsi);
    vesselList.querySelector(".is-chosen")?.classList.remove("is-chosen");
    finderRows.get(selectedMmsi)?.classList.add("is-chosen");
    mapFrame.querySelector(".is-finder-choice")?.classList.remove("is-finder-choice");
    visibleShipMarkers.get(selectedMmsi)?.getElement()?.classList.add("is-finder-choice");
  }

  function describeLocation(v) {
    var area=nearbyWaterway(v);
    var local=document.getElementById("finder-local");
    var source=area && document.querySelector('.shore-watch [data-shore="'+area.key+'"]');
    var coordinates=v.lat.toFixed(3)+"° N, "+Math.abs(v.lon).toFixed(3)+"° W";
    var distance=area && (area.miles<1 ? "within 1 mi of " : "about "+Math.round(area.miles)+" mi from ");
    document.getElementById("finder-location").textContent=area
      ? "Reported "+distance+area.label+" · "+coordinates
      : "Last reported at "+coordinates;
    local.hidden=!source;
    if(source){
      local.href=source.getAttribute("href");
      local.dataset.trackTool=source.dataset.trackTool;
      local.textContent=area.label+" watch →";
    }
  }

  function openReport(v,origin) {
    var now=Date.now();
    if(finder && !recent(v,now)){expireReports();return false;}
    showShip(v,now);
    if(!finder)return true;
    measureFinder("tracker_ship_open");
    if(origin!=="saved" && vesselSearch.value.trim() && measured.has("tracker_search")){
      measureFinder("tracker_search_found");
    }
    finderRail.scrollTop=0;
    if(activeView!=="mackinac")inspectorTitle.focus({preventScroll:true});
    // Keep the selected marker and the actions together on a phone.
    var compact=window.matchMedia("(max-width:900px)").matches || finder.classList.contains("expanded");
    if(compact && map && !finder.classList.contains("expanded"))mapFrame.scrollIntoView({block:"start"});
    else inspectorTitle.scrollIntoView({block:"nearest"});
    return true;
  }

  function fitShips() {
    if(!map || !visibleShipMarkers.size)return;
    var points=Array.from(visibleShipMarkers.values(),function(marker){return marker.getLatLng();});
    map.fitBounds(points,{paddingTopLeft:[36,58],paddingBottomRight:[36,34],maxZoom:12,animate:false});
  }

  function setExpanded(expanded) {
    finder.classList.toggle("expanded",expanded);
    expandMap.textContent=expanded?"Restore map":"Expand map";
    expandMap.setAttribute("aria-pressed",String(expanded));
    map.invalidateSize({animate:false});
    if(expanded)measureFinder("tracker_map_expand");
    mapFrame.scrollIntoView({block:"center"});
  }

  function updateFinder(vessels,query,viewLabel) {
    var narrowed=!!query || hubVesselType!=="all";
    finder.classList.toggle("has-query",narrowed);
    searchAllButton.hidden=activeView==="overview" && hubVesselType==="all";
    clearSearchButton.hidden=!vesselSearch.value;
    frameShips.disabled=!map || !vessels.length;
    vesselSearchStatus.hidden=!narrowed;
    if(narrowed){
      vesselSearchStatus.textContent=vessels.length+" matching "+(vessels.length===1?"report":"reports")+" · "+viewLabel+
        (query && vessels.length===1?" · Press Enter to locate this ship.":"");
    }
    if(vessels.length)measureFinder("tracker_view");
    vessels.sort(function(a,b){return Date.parse(b.seen)-Date.parse(a.seen) || String(a.name).localeCompare(String(b.name));});
    finderRows.clear();
  }

  function describeRow(item,v,state) {
    finderRows.set(String(v.mmsi),item);
    var area=nearbyWaterway(v);
    var label=node("span",vesselShape(v).label+(area?" · Near "+area.label:""));
    label.className="finder-row-label";
    if(state==="moving")item.classList.add("is-underway");
    if(state==="low-reported-speed")item.classList.add("is-slow");
    item.append(label);
  }

  if(finder){
    frameShips.disabled=true;
    expandMap.disabled=!map;
    if(map){
      function scaleShips(){mapFrame.classList.toggle("finder-wide",map.getZoom()<=6);}
      drawBasin();
      scaleShips();
      map.on("zoomend",groupReports);
      map.on("zoomend",scaleShips);
      frameShips.addEventListener("click",fitShips);
      expandMap.addEventListener("click",function(){setExpanded(!finder.classList.contains("expanded"));});
      document.addEventListener("keydown",function(e){
        if(e.key==="Escape" && finder.classList.contains("expanded"))setExpanded(false);
      });
    }
    finderType.addEventListener("change",function(){
      hubVesselType=finderType.value;
      if(hubVesselType!=="all")measureFinder("tracker_type_filter");
      if(reports)renderVessels();
    });
    vesselSearch.addEventListener("keydown",function(e){
      if(e.key==="Enter" && !e.isComposing && vesselSearch.value.trim() && finderRows.size===1){
        e.preventDefault();
        vesselList.querySelector("button")?.click();
      }
    });
    document.getElementById("finder-local").addEventListener("click",function(){measureFinder("tracker_local_watch");});
    document.getElementById("ship-winter-link").addEventListener("click",function(){measureFinder("tracker_layup");});
    document.getElementById("watch-selected").addEventListener("click",function(){
      if(this.getAttribute("aria-pressed")==="true")measureFinder("tracker_save");
    });
    document.querySelectorAll(".finder-jump,.tracker-nav a[href='#freighterNameSearch']").forEach(function(link){
      link.addEventListener("click",function(event){
        var target=document.getElementById(link.hash.slice(1));
        if(!target)return;
        event.preventDefault();
        target.focus({preventScroll:true});
        target.scrollIntoView({block:"start"});
      });
    });
  }

  function renderVessels() {
    if (!reports) return;
    var initialCheck=document.getElementById("freighterInitialCheck");
    if(initialCheck)initialCheck.hidden=true;
    var opening=document.getElementById("freighterOpening");
    if(opening){
      var fixes=reports.vessels.filter(function(v){return recent(v,Date.now());});
      var newest=fixes.reduce(function(best,v){return !best||Date.parse(v.seen)>Date.parse(best.seen)?v:best;},null);
      opening.textContent=!newest||lastFailed?"":fixes.length+" recent AIS "+(fixes.length===1?"report":"reports")+
        ". Latest position from "+(newest.name||"MMSI "+newest.mmsi)+" at "+newest.lat.toFixed(2)+"° N, "+
        Math.abs(newest.lon).toFixed(2)+"° W · "+new Date(newest.seen).toLocaleString("en-US",{
          month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/Detroit",timeZoneName:"short"
        })+". ";
    }
    var view=views[activeView], now=Date.now();
    var viewLabel=activeView==="mackinac"&&map?"current map view":view.label;
    var viewport=activeView==="mackinac"&&map ? map.getBounds() : null;
    var current=reports.vessels.filter(function(v){return recent(v,now) && (activeView === "overview" || (viewport?viewport.contains([v.lat,v.lon]):inCorridor(v,activeView)));});
    watch?.render();
    updateActivity(now);
    publishHubActivity(now);
    var query=vesselSearch.value.trim();
    var matches=current.filter(function(v){return vesselMatchesSearch(v,query);});
    var vessels=filterFleet(matches,hubVesselType);
    updateHubFleet(matches,vessels.length,query);
    if(query){
      vesselSearchStatus.textContent=matches.length+" of "+current.length+" recent "+view.label+" AIS reports match “"+query+"”. Search only includes reports received within 30 minutes.";
    }else{
      vesselSearchStatus.textContent=current.length+" recent AIS reports available in "+viewLabel+". Enter a ship name or MMSI to narrow the map.";
    }
    if(hubVesselType!=="all")vesselSearchStatus.textContent+=" A vessel-type filter is also active.";
    if(finder)updateFinder(vessels,query,viewLabel);
    var selected=vessels.find(function(v){return String(v.mmsi)===selectedMmsi;});
    if(selected)showShip(selected,now);else clearShip();
    vesselList.replaceChildren(); visibleShipMarkers.clear(); if(layer) layer.clearLayers();
    vessels.forEach(function(v){
      var name=v.name || "Vessel " + v.mmsi;
      var state=finder && !lastFailed ? window.GreatLakesAisEvidence.motion(v,now).state : "unknown";
      var symbol=finder && state==="unknown" ? Object.assign({},v,{speedKnots:null}) : v;
      var detail=(!Number.isFinite(v.speedKnots)?"Speed unavailable":(v.speedKnots*1.15078).toFixed(1)+" mph ("+v.speedKnots.toFixed(1)+" kn)")+" · reported "+Math.max(0,Math.round((Date.now()-Date.parse(v.seen))/60000))+" min ago · "+v.source;
      var item=document.createElement("li"), popup=document.createElement("div");
      popup.append(node("strong",name),node("p",detail),node("p","MMSI "+v.mmsi));
      popup.append(node("p",vesselShape(v).label+(!Number.isFinite(v.lengthMeters)?" · length not reported":" · reported length "+Math.round(v.lengthMeters*3.28084)+" ft")));
      if(Number.isFinite(v.course)) popup.append(node("p","Course "+Math.round(v.course)+"°"));
      if(hubShipDesk){
        var meet=node("button","Meet this ship");meet.type="button";meet.className="hub-meet-ship";
        meet.addEventListener("click",function(){meetHubShip(v);});popup.append(meet);
      }
      if(map){
        var marker=L.marker([v.lat,v.lon],{icon:shipIcon(symbol,activeView,String(v.mmsi)===selectedMmsi,map.getZoom()),title:name,alt:name,keyboard:true}).addTo(layer).bindTooltip(node("span",name)).bindPopup(popup,activeView==="mackinac"?{autoPan:true,autoPanPadding:[14,14],maxWidth:240,maxHeight:120}:{});
        visibleShipMarkers.set(String(v.mmsi),marker);
        marker.on("click",function(){if(!hubShipDesk){openReport(v,"map");if(!finder&&inspector&&activeView!=="mackinac")inspector.scrollIntoView({block:"nearest",behavior:"smooth"});}});
        var markerElement=marker.getElement();
        if(markerElement?.classList.contains('mackinac-harbor-symbol'))markerElement.dataset.harborMotion=typeof v.speedKnots!=='number'||!Number.isFinite(v.speedKnots)?'motion-unknown':v.speedKnots>.5?'local':'stopped';
        if(markerElement)markerElement.addEventListener("keydown",function(event){if(event.key==="Enter"||event.key===" "){event.preventDefault();if(hubShipDesk || openReport(v,"map"))marker.openPopup();}});
        var button=node("button",name);button.type="button";button.addEventListener("click",function(){
          if(hubShipDesk){map.setView([v.lat,v.lon],13);meetHubShip(v);return;}
          if(!openReport(v,"list"))return;
          if(activeView==="mackinac"){
            var fromFocus=document.activeElement===button;
            map.setView([v.lat,v.lon],13,{animate:false});
            // A viewport change can rebuild the vessel layer synchronously.
            var selectedMarker=visibleShipMarkers.get(String(v.mmsi));
            selectedMarker?.openPopup();
            if(fromFocus&&!button.isConnected)selectedMarker?.getElement()?.focus({preventScroll:true});
          }else{
            map.setView([v.lat,v.lon],13,{animate:!finder});
            if(finder)map.closePopup();
            else marker.openPopup();
          }
          if(finder)return;
          if(inspector)inspector.scrollIntoView({block:"nearest",behavior:"smooth"});else mapFrame.scrollIntoView({block:"center",behavior:"smooth"});
        });item.append(button);
      }else {var fallback=node("button",name);fallback.type="button";fallback.addEventListener("click",function(){if(hubShipDesk)meetHubShip(v);else openReport(v,"list");});item.append(fallback);}
      if(finder)describeRow(item,v,state);
      var rowSpeed=Number.isFinite(v.speedKnots)?v.speedKnots.toFixed(1)+" kn":"Speed unavailable";
      var age=Math.floor((now-Date.parse(v.seen))/60000);
      var reported=node("span",finder ? rowSpeed+" · "+(age===0?"Under a minute ago":age+" min ago") : detail);
      if(finder){
        reported.dataset.seen=v.seen;
        reported.dataset.speed=rowSpeed;
        reported.dataset.motion=state;
      }
      item.append(reported);
      vesselList.append(item);
    });
    groupReports();
    if(!vessels.length) vesselList.append(node("li",hubVesselType!=="all"
      ? "No recent AIS reports match this vessel type and search. Select All ships or another corridor. Missing reports do not prove a ship is absent."
      : query
      ? "No matching recent AIS reports in "+view.label+". Try All Great Lakes, a different name, or the passage source below. A missing report is not evidence the ship is absent."
      : "No recent reports returned for this view. This does not mean there are no ships; check the passage source below."));
    setStatus((lastFailed?"Refresh unavailable; retained ":"")+vessels.length+(finder && vessels.length===1?" recent report · ":" recent reports · ")+viewLabel+" · checked "+new Date(reports.checkedAt).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Detroit",timeZoneName:"short"})+(map?"":" · map unavailable"),lastFailed?"slow":vessels.length?"loaded":"");
    sourceCredits.textContent="Source credits: "+reports.attribution.map(function(a){return a.credit;}).join(" · ");
  }
  var bridgePanel=document.getElementById("mackinac-ship-window");
  var bridgeAnswer=document.getElementById("mast-watch-answer");
  var bridgeTag=document.getElementById("mast-watch-tag");
  var bridgeShoreActions=document.getElementById("mast-shore-actions");
  var bridgeStraitsButton=document.getElementById("mast-straits-map");
  var bridgeDetail=document.getElementById("mast-watch-detail");
  var bridgeCredits=document.getElementById("mast-watch-credit");
  var bridgePlan=document.getElementById("mast-watch-plan");
  var bridgeVesselButton=document.getElementById("mast-vessel-map");
  var bridgePlaceButtons=Array.from(document.querySelectorAll("[data-mast-place]"));
  var bridgeVideo=document.getElementById("mast-video");
  var bridgeVideoOpen=document.getElementById("mast-video-open");
  var bridgeVideoClose=document.getElementById("mast-video-close");
  var bridgeVideoPlayer=document.getElementById("mast-video-player");
  function closeBridgeVideo(restoreFocus) {
    if(!bridgeVideo||bridgeVideo.hidden)return;
    bridgeVideoPlayer.replaceChildren();
    bridgeVideo.hidden=true;
    bridgeVideoOpen.setAttribute("aria-expanded","false");
    if(restoreFocus)bridgeVideoOpen.focus();
  }
  if(bridgeVideoOpen)bridgeVideoOpen.addEventListener("click",function(){
    if(activeView!=="mackinac")return;
    if(bridgeVideo.hidden){
      var iframe=document.createElement("iframe");
      iframe.title="Riviera Motel live Mackinac Bridge freighter camera";
      iframe.src="https://www.youtube-nocookie.com/embed/oDDBvHSIBcA?autoplay=1&mute=1&playsinline=1&rel=0";
      iframe.referrerPolicy="strict-origin-when-cross-origin";
      iframe.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen=true;
      bridgeVideoPlayer.replaceChildren(iframe);
      bridgeVideo.hidden=false;
      bridgeVideoOpen.setAttribute("aria-expanded","true");
    }
    bridgeVideo.scrollIntoView({block:"start",behavior:"auto"});
    bridgeVideoClose.focus({preventScroll:true});
  });
  if(bridgeVideoClose)bridgeVideoClose.addEventListener("click",function(){closeBridgeVideo(true);});
  var bridgeLandmarks=null,bridgePlaceMarkers=new Map();
  // Public place references, not parking entrances. Sources in research record.
  var bridgePark=[45.84696,-84.72691];
  var bridgePlaces=[
    {id:"bridge-view",name:"Bridge View Park",point:bridgePark,side:"North shore",detail:"Public shore overlook (not a parking pin)"},
    {id:"straits-state",name:"Straits State Park",point:[45.854132,-84.720086],side:"North shore",detail:"Park reference; use DNR map for the observation platform"},
    {id:"alexander-henry",name:"Alexander Henry Park",point:[45.786847,-84.727695],side:"South shore",detail:"Public waterfront path; bridge-facing viewpoint"},
    {id:"wawatam",name:"Wawatam Park",point:[45.78317,-84.72307],side:"South shore",detail:"Public waterfront; park reference, not a parking pin"}
  ];
  function bridgeExtent(name){
    bridgePlaceButtons.forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.mastPlace===name));});
  }
  function showStraits(){
    if(!map)return;
    var view=views.mackinac;
    map.closePopup();map.setView([view.lat,view.lng],view.zoom,{animate:false});
    bridgeExtent("straits");
  }
  var bridgeSources=new Set(bridgePanel?.dataset.approvedSources?.split(",") || []);
  var bridgeApproved=bridgeSources.size>0;
  var bridgeWatch=bridgeApproved && window.MackinacShipWindow?.createWatch();
  // Ingest all local reports as evidence barriers, but evaluate and render only
  // reports from contributing sources explicitly named by the server policy.
  function approvedBridgeVessels(vessels) {
    return vessels.filter(function(v){return typeof v?.source==="string"&&bridgeSources.has(v.source.toLowerCase());});
  }
  if(bridgeWatch && reports)bridgeWatch.update(reports.vessels,Date.now());
  var bridgeTime=new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Detroit",timeZoneName:"short"});
  function bridgeCandidate(now) {
    return reports&&!lastFailed&&bridgeWatch ? bridgeWatch.next(approvedBridgeVessels(reports.vessels),now) : null;
  }
  function syncBridgeLandmarks(visible) {
    if(!map||!bridgePanel||!window.MackinacShipWindow)return;
    if(!visible||map.getZoom()<10){
      if(bridgeLandmarks&&map.hasLayer(bridgeLandmarks))map.removeLayer(bridgeLandmarks);
      return;
    }
    if(!bridgeLandmarks){
      var origin=window.MackinacShipWindow.ORIGIN;
      bridgeLandmarks=L.layerGroup();
      if(!map.getPane("mackinacShore"))map.createPane("mackinacShore").style.zIndex="590";
      bridgePlaces.forEach(function(p,i){
        var callout=node("span");callout.className="mast-pin-content";
        var dot=node("span");dot.className="mast-pin-origin";dot.setAttribute("aria-hidden","true");
        var label=node("span",String(i+1)+". "+p.name);label.className="mast-pin-label "+(i%2===0?"west":"east");
        callout.append(dot,label);
        var marker=L.marker(p.point,{title:p.name,alt:p.name,keyboard:true,zIndexOffset:500,pane:"mackinacShore",
          icon:L.divIcon({className:"mast-watch-place-pin",html:callout,iconSize:[14,14],iconAnchor:[7,7]})});
        marker.bindTooltip(node("span",p.name),{direction:"top",className:"mast-map-label"});
        var popup=node("div");popup.append(node("strong",p.name),node("p",p.side+" · "+p.detail));
        marker.bindPopup(popup).on("click",function(){bridgeExtent(p.id);}).addTo(bridgeLandmarks);
        bridgePlaceMarkers.set(p.id,marker);
      });
      L.circleMarker([origin.lat,origin.lon],{radius:5,color:"#7b3e13",fillColor:"#fff3cd",fillOpacity:1,weight:2})
        .bindTooltip(node("span","Mackinac Bridge center span"),{direction:"right",className:"mast-map-label"}).addTo(bridgeLandmarks);
    }
    if(!map.hasLayer(bridgeLandmarks))bridgeLandmarks.addTo(map);
  }
  function focusBridgeMap() {
    mapFrame.setAttribute("tabindex","-1");
    mapFrame.scrollIntoView({block:"center",behavior:"auto"});
    mapFrame.focus({preventScroll:true});
  }
  if(bridgeStraitsButton)bridgeStraitsButton.addEventListener("click",function(){
    if(activeView==="mackinac")showStraits();
  });
  bridgePlaceButtons.forEach(function(button){
    button.addEventListener("click",function(){
      if(activeView!=="mackinac"||!map)return;
      var marker=bridgePlaceMarkers.get(button.dataset.mastPlace);
      if(!marker)return;
      // Keep the entire corridor in view. Select a place, do not impose a zoom preset.
      if(!map.hasLayer(bridgeLandmarks)||!map.getBounds().contains(marker.getLatLng()))showStraits();
      bridgeExtent(button.dataset.mastPlace);
      map.closePopup();
      marker.openPopup();
      focusBridgeMap();
    });
  });
  if(bridgeVesselButton)bridgeVesselButton.addEventListener("click",function(){
    if(activeView!=="mackinac"||!map)return;
    var now=Date.now(),next=bridgeCandidate(now);
    if(!next){renderBridgeWatch();return;}
    var v=approvedBridgeVessels(reports.vessels).find(function(v){return String(v.mmsi)===next.mmsi;});
    if(!v)return;
    if(vesselSearch.value)vesselSearch.value="";
    var origin=window.MackinacShipWindow.ORIGIN;
    map.fitBounds([[v.lat,v.lon],[origin.lat,origin.lon],bridgePark],{padding:[36,36],maxZoom:14,animate:false});
    if(!visibleShipMarkers.has(next.mmsi))renderVessels();
    var marker=visibleShipMarkers.get(next.mmsi);
    if(!marker)return;
    bridgeExtent("ship");
    showShip(v,now);
    marker.openPopup();
    focusBridgeMap();
  });
  function renderBridgeWatch() {
    if(!bridgePanel)return;
    bridgePanel.hidden=activeView!=="mackinac";
    if(bridgeShoreActions)bridgeShoreActions.hidden=bridgePanel.hidden;
    syncBridgeLandmarks(!bridgePanel.hidden);
    if(bridgePanel.hidden){closeBridgeVideo(false);return;}
    var now=Date.now();
    var next=bridgeCandidate(now);
    var answer,detail,plan="",credit="",creditHref="";
    if(next){
      answer=next.name;
      var src=String(next.source).toLowerCase();
      if(src==="aishub"){credit="Data: AISHub contributors";creditHref="https://www.aishub.net/";}
      else {var attribution=reports.attribution?.find(function(a){return a.source===next.source;});
        credit=attribution?.credit||next.source;
      }
      detail=next.direction+" · Estimated "+
        (next.start===now ? "now" : bridgeTime.format(next.start))+" to "+bridgeTime.format(Math.ceil(next.end / 60000) * 60000)+
        " · Position reported "+bridgeTime.format(next.seen);
      var target=window.MackinacShipWindow.shoreTarget(next,now);
      plan=target!==null ? "Already nearby? Be at the Bridge View Park overlook by "+bridgeTime.format(target)+". Includes a five-minute buffer, not travel or parking time. Check park access first."
        : window.MackinacShipWindow.daytimeShoreWindow(next)
          ? "Too close for a reliable arrival target. Check the camera or park access if you’re nearby."
          : "Try the camera for this passage. Park arrival guidance is limited to 10 AM–4 PM local time; those are not park hours.";
    }else if(!bridgeApproved){
      answer="Live passage windows are not available yet";
      detail="Follow reported ships across the Straits and choose a viewing park on either shore. Check the cameras for current conditions.";
    }else if(lastFailed || !bridgeWatch){
      answer="Ship passage estimate unavailable";
      detail="Use the camera or try refreshing. A failed update does not mean no ships are coming.";
    }else if(!reports){
      answer="Checking recent ship positions…";detail="";
    }else{
      answer="No supported bridge passage window yet";
      detail="Two consistent, recent positions are needed to show a window. Nearby ships can appear on the map before a window is available.";
    }
    if(bridgeTag)bridgeTag.textContent=next?"Center span · AIS estimate":"Passage timing unavailable";
    if(bridgeStraitsButton)bridgeStraitsButton.hidden=!map;
    if(bridgeAnswer.textContent!==answer)bridgeAnswer.textContent=answer;
    if(bridgeDetail.textContent!==detail)bridgeDetail.textContent=detail;
    if(bridgePlan.textContent!==plan)bridgePlan.textContent=plan;
    bridgePlan.hidden=!plan;
    bridgeVesselButton.hidden=!next||!map;
    bridgePlaceButtons.forEach(function(b){b.disabled=!map;});
    if(bridgeCredits.textContent!==credit || (bridgeCredits.firstElementChild?.getAttribute("href")||"")!==creditHref){
      if(creditHref){var anchor=node("a",credit);anchor.href=creditHref;bridgeCredits.replaceChildren(anchor);}
      else bridgeCredits.textContent=credit;
    }
    bridgeCredits.hidden=!credit;
  }

  async function loadVessels() {
    if(busy)return;busy=true;refreshButton.disabled=true;
    try{
      var r=await fetch("/api/freighter-ais",{signal:AbortSignal.timeout(12000)}), data=await r.json();
      if(!r.ok||!data.ok||!Array.isArray(data.vessels)||!Array.isArray(data.attribution))throw new Error("AIS unavailable");
      reports=data;lastFailed=false;if(bridgeWatch)bridgeWatch.update(data.vessels,Date.now());renderVessels();
    }catch(_){lastFailed=true;if(finder){vesselSearchStatus.hidden=false;measureFinder("tracker_feed_error");}if(reports)renderVessels();else{publishHubActivity(Date.now());updateHubFleet(null,0,"");if(activityChecked)activityChecked.textContent="AIS unavailable; no corridor counts can be shown.";setStatus("Vessel reports unavailable. Try refresh or the passage links below.","slow");vesselList.replaceChildren(node("li","The feed did not return usable data. This is not a zero-traffic report."));vesselSearchStatus.textContent="Search unavailable: no current AIS reports loaded. Try refresh or the external passage sources."; }}
    finally{busy=false;refreshButton.disabled=false;renderBridgeWatch();watch?.render();}
  }

  function cleanHash(value) {
    return String(value || "").replace(/^#/, "").toLowerCase();
  }

  function selectedFromHash() {
    var requested = cleanHash(window.location.hash);
    return Object.prototype.hasOwnProperty.call(views, requested) ? requested : "overview";
  }

  function setStatus(message, state) {
    statusText.textContent = message;
    statusDot.className = "map-state-dot" + (state ? " " + state : "");
  }

  function markButtons(key) {
    document.querySelectorAll("[data-freighter-view]").forEach(function (button) {
      var selected = button.getAttribute("data-freighter-view") === key;
      if (button.classList.contains("view-tab")) {
        button.setAttribute("aria-selected", selected ? "true" : "false");
        button.setAttribute("tabindex", selected ? "0" : "-1");
      }
    });
  }

  function trackView(key) {
    if (typeof window.va !== "function") return;
    window.va("event", {
      name: "Freighter Map View",
      data: { corridor: key }
    });
  }

  function toRad(value) {
    return value * Math.PI / 180;
  }

  function distanceMiles(lat1, lng1, lat2, lng2) {
    var radius = 3958.8;
    var dLat = toRad(lat2 - lat1);
    var dLng = toRad(lng2 - lng1);
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function finite(value) {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function knots(value) {
    var number = finite(value);
    return number === null ? "—" : Math.round(number * 1.94384) + " kt";
  }

  function feet(value) {
    var number = finite(value);
    return number === null ? "—" : (number * 3.28084).toFixed(1) + " ft";
  }

  function fahrenheit(value) {
    var number = finite(value);
    return number === null ? "—" : Math.round(number * 9 / 5 + 32) + "°F";
  }

  function resetConditions(message) {
    stationTitle.textContent = "Choose a corridor";
    stationSource.textContent = message || "Nearby NOAA observations appear after you choose a corridor.";
    windValue.textContent = "—";
    waveValue.textContent = "—";
    waterValue.textContent = "—";
    conditionTime.textContent = "AIS positions and NOAA station reports update on different schedules.";
  }

  function loadStations() {
    if (!stationsPromise) {
      stationsPromise = fetch("/api/buoys", { headers: { Accept: "application/json" } })
        .then(function (response) {
          if (!response.ok) throw new Error("NOAA endpoint returned " + response.status);
          return response.json();
        })
        .then(function (payload) {
          return Array.isArray(payload.stations) ? payload.stations : [];
        });
    }
    return stationsPromise.catch(function (error) {
      // A temporary NOAA failure must not poison all later corridor selections.
      stationsPromise = null;
      throw error;
    });
  }

  function renderNearestCondition(key) {
    var view = views[key];
    if (!view.conditions) {
      resetConditions();
      return;
    }

    stationTitle.textContent = "Loading nearby NOAA station…";
    stationSource.textContent = "Finding the nearest station with a current wind, wave, or water reading.";
    windValue.textContent = "…";
    waveValue.textContent = "…";
    waterValue.textContent = "…";
    conditionTime.textContent = "";

    loadStations().then(function (stations) {
      if (activeView !== key) return;
      var candidates = stations
        .filter(function (station) {
          return finite(station.lat) !== null && finite(station.lng) !== null &&
            [station.wind_spd, station.wave_ht, station.water_t].some(function (value) { return finite(value) !== null; });
        })
        .map(function (station) {
          return {
            station: station,
            distance: distanceMiles(view.lat, view.lng, finite(station.lat), finite(station.lng))
          };
        })
        .sort(function (a, b) { return a.distance - b.distance; });

      if (!candidates.length) throw new Error("No nearby station observation");
      var nearest = candidates[0];
      var station = nearest.station;
      var observed = station.obs_time ? new Date(station.obs_time) : null;
      var ageHours = observed && !Number.isNaN(observed.getTime()) ? (Date.now() - observed.getTime()) / 3600000 : null;
      var freshness = ageHours !== null && ageHours <= 6 ? "Latest nearby NOAA observation" : "Latest available NOAA observation";

      stationTitle.textContent = station.name || ("Station " + station.id);
      stationSource.textContent = freshness + " · about " + Math.round(nearest.distance) + " miles from the map center";
      windValue.textContent = knots(station.wind_spd);
      waveValue.textContent = feet(station.wave_ht);
      waterValue.textContent = fahrenheit(station.water_t);
      conditionTime.textContent = observed && !Number.isNaN(observed.getTime())
        ? "Reported " + observed.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) + ". This is nearby lake context, not a condition report for a vessel."
        : "Observation time unavailable. Use the NOAA dashboard before making a weather-sensitive decision.";
    }).catch(function () {
      if (activeView !== key) return;
      resetConditions("The nearby NOAA observation could not be loaded. The full buoy dashboard remains available.");
    });
  }

  function selectView(key, options) {
    var view = views[key] || views.overview;
    var settings = options || {};
    activeView = key;
    if(map&&key!=="mackinac")map.scrollWheelZoom.disable();
    if(key==="mackinac")bridgeExtent("straits");
    markButtons(key);
    document.querySelectorAll(".shore-watch [data-shore]").forEach(function (link) {
      link.hidden = link.dataset.shore !== key;
    });
    renderBridgeWatch();
    corridorLabel.textContent = "Current map: " + view.label;
    corridorTitle.textContent = view.label;
    corridorCopy.textContent = view.description;
    watchNote.textContent = view.watch;
    passageLink.href = view.passage;
    passageLink.textContent = view.passageLabel + " ↗";
    if(map && finder && key==="overview")map.fitBounds([[41,-93],[49,-76]],{padding:[12,24],animate:false});
    else if(map) map.setView([view.lat,view.lng],view.zoom);
    if(reports) renderVessels(); else loadVessels();
    renderNearestCondition(key);

    if (settings.updateHash !== false) {
      var nextHash = key === "overview" ? window.location.pathname : window.location.pathname + "#" + key;
      window.history.replaceState(null, "", nextHash);
    }
    if (settings.track !== false) trackView(key);
  }

  if(hubFleet&&hubFleetStatus){
    hubFleet.hidden=false;
    hubFleetButtons.forEach(function(button){
      button.addEventListener("click",function(){
        var kind=button.getAttribute("data-hub-vessel-type");
        if(!["all","cargo","tanker","tug","passenger","fishing","other"].includes(kind)||!reports)return;
        hubVesselType=kind;
        renderVessels();
      });
    });
  }
  if(hubShipDesk)document.querySelectorAll("[data-hub-find-ship]").forEach(function(button){
    button.hidden=false;
    button.addEventListener("click",function(){
      var id=button.getAttribute("data-hub-find-ship");
      if(!/^\d{9}$/.test(id))return;
      hubVesselType="all";vesselSearch.value=id;
      var searchPanel=vesselSearch.closest("details");if(searchPanel)searchPanel.open=true;
      selectView("overview",{updateHash:true,track:true});
      if(!reports)vesselSearchStatus.textContent="Checking for this vessel’s recent AIS report. A missing report does not establish its location.";
      document.getElementById("live-map").scrollIntoView({block:"start",behavior:"auto"});
      vesselSearch.focus({preventScroll:true});
    });
  });
  vesselSearch.addEventListener("input", function () {
    if(finder){
      if(vesselSearch.value.trim())measureFinder("tracker_search");
      if(selectedMmsi)clearShip();
      finderRail.scrollTop=0;
      vesselList.scrollTop=0;
    }
    if(reports)renderVessels();
    if(finder && map && activeView!=="mackinac" && vesselSearch.value.trim() && visibleShipMarkers.size)fitShips();
  });
  clearSearchButton.addEventListener("click",function(){
    vesselSearch.value="";
    if(finder)selectView(activeView,{updateHash:true,track:false});
    else if(reports)renderVessels();
    vesselSearch.focus();
  });
  searchAllButton.addEventListener("click",function(){if(finder)hubVesselType=finderType.value="all";selectView("overview",{updateHash:true,track:true});});
  refreshButton.addEventListener("click", function () {loadVessels(); stationsPromise=null;renderNearestCondition(activeView);});
  setInterval(function(){if(!document.hidden)loadVessels();},60000);

  document.querySelectorAll("[data-freighter-view]").forEach(function (button) {
    button.addEventListener("click", function () {
      var key = button.getAttribute("data-freighter-view");
      if (!views[key]) return;
      selectView(key, { updateHash: true, track: true });
      if (button.classList.contains("corridor-jump")) {
        document.getElementById("live-map").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });

  document.querySelectorAll(".view-tab").forEach(function (tab) {
    tab.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      var tabs = Array.prototype.slice.call(document.querySelectorAll(".view-tab"));
      var index = tabs.indexOf(tab);
      var next = event.key === "ArrowRight" ? (index + 1) % tabs.length : (index - 1 + tabs.length) % tabs.length;
      tabs[next].focus();
      tabs[next].click();
    });
  });

  function winterSearch(){
    if(!document.getElementById("ship-winter-link"))return;
    var requested=new URLSearchParams(window.location.hash.slice(1)).get("ship")?.trim();
    if(!requested||requested.length>64||!normalizedShipName(requested))return;
    hubVesselType="all";if(finder)finderType.value="all";vesselSearch.value=requested;
    var panel=vesselSearch.closest("details");if(panel)panel.open=true;
    if(reports)renderVessels();
    else vesselSearchStatus.textContent="Checking recent AIS reports. A missing report does not establish a winter berth.";
    vesselSearch.scrollIntoView({block:"center"});vesselSearch.focus({preventScroll:true});
  }
  window.addEventListener("hashchange", function () {
    if(finder && location.hash && !views[cleanHash(location.hash)] && !location.hash.startsWith("#ship="))return;
    var key = selectedFromHash();
    if (key !== activeView) selectView(key, { updateHash: false, track: false });
    winterSearch();
  });

  if(map){mapFrame.addEventListener("focusin",function(){if(activeView==="mackinac")map.scrollWheelZoom.enable();});mapFrame.addEventListener("focusout",function(e){if(!mapFrame.contains(e.relatedTarget))map.scrollWheelZoom.disable();});}
  if(map)map.on("zoomend",function(){if(activeView==="mackinac")syncBridgeLandmarks(true);});
  if(map)map.on("moveend",function(){if(activeView==="mackinac"&&reports){var visible=reports.vessels.filter(v=>recent(v,Date.now())&&map.getBounds().contains([v.lat,v.lon])&&vesselMatchesSearch(v,vesselSearch.value.trim()));var ids=filterFleet(visible,hubVesselType).map(v=>String(v.mmsi));if(ids.length!==visibleShipMarkers.size||ids.some(id=>!visibleShipMarkers.has(id))){var open=visibleShipMarkers.get(selectedMmsi)?.isPopupOpen()?selectedMmsi:null;renderVessels();var marker=open&&visibleShipMarkers.get(open);if(marker){var popup=marker.getPopup();popup.options.autoPan=false;marker.openPopup();popup.options.autoPan=true;}}}});
  selectView(selectedFromHash(), { updateHash: false, track: false });
  winterSearch();
  // Seeded reports work immediately, including when the next refresh fails.
  loadVessels();
  function expireReports(){
    if(document.hidden)return;
    renderBridgeWatch();
    if(!reports)return;
    var now=Date.now(), fresh=reports.vessels.filter(function(v){return recent(v,now);});
    var changed=false;
    if(finder)fresh.forEach(function(v){
      var row=finderRows.get(String(v.mmsi))?.querySelector("[data-seen]");
      if(!row)return;
      var age=Math.floor((now-Date.parse(row.dataset.seen))/60000);
      var text=row.dataset.speed+" · "+(age===0?"Under a minute ago":age+" min ago");
      if(text!==row.textContent)row.textContent=text;
      if(!lastFailed && row.dataset.motion!==window.GreatLakesAisEvidence.motion(v,now).state)changed=true;
    });
    if(changed || fresh.length!==reports.vessels.length){reports.vessels=fresh;renderVessels();}
    else if(selectedMmsi){var selected=fresh.find(function(v){return String(v.mmsi)===selectedMmsi;});if(selected)showShip(selected,now);}
  }
  setInterval(expireReports,15000);
  document.addEventListener("visibilitychange",expireReports);
})();
