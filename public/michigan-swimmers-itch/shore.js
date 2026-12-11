import {LAKES,HOUR,localSeason,distanceMiles,hourlyWind,polygonFromResponse,shoreSegments,compareShore} from "./shore-engine.mjs";
import {acquireGeometry,acquireWind} from "./lake-io.mjs";
import {searchLakes,acquireDiscoveredLake,lakeReference,parseLakeReference,lookupLakeReference} from "./lake-discovery.mjs";
import {SITES,siteLink,lakeNotices} from "./source-adapters.mjs";
import {EVIDENCE,evidenceFor,latestWind} from "./decision-evidence.mjs";
const $=id=>document.getElementById(id),put=(id,text)=>$(id).textContent=text;
const SVG="http://www.w3.org/2000/svg",format=t=>new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(t);
const discovered=new Map();
let searchRun=0,searchController=null,searchValue="",searchOffset=0,searchSeen=new Set();
const monitors={crystal:{url:"https://crystallakewatershed.org/lake-level-monitoring/",label:"View hourly Crystal Lake monitor"},glen:{url:"https://www.glenlakeassociation.org/water-levels/#water-temperature-data",label:"View Glen Lake Narrows temperature graph"}};
const directions=["N","NE","E","SE","S","SW","W","NW"],windArrows=["↓","↙","←","↖","↑","↗","→","↘"];
let run=0,controller=null,segments=null,live=null,selected=null,currentComparison=null,geometryInfo=null,scenarioActive=false,sectionIndex=null;
let browseMap=null,browsePin=null,browsePoint=null,browseLoading=false,leafletPromise=null;
const savedKey="ciz:swimmers-itch:spots:v1",lastKey="ciz:swimmers-itch:last:v1";
let browseOrigin=null,locationRequest=0;
function renderHistory(lake,verified){
 put("guide-lake",lake.name+" · "+lake.county);const r=verified?evidenceFor(lake.name,lake.county):null;
 put("guide-history",r?"Historical record on file":"No matched history");
 put("guide-history-detail",!verified?"This lake is selected from the statewide GIS catalog, but no lake-specific historical research is matched in this guide. That is not evidence of absence.":r?r.kind+": "+r.summary:"No documented research located in this guide. That does not mean swimmer’s itch is absent.");
 $("guide-evidence-link").hidden=!r;if(r)$("guide-evidence-link").href="/michigan-swimmers-itch/"+r.slug+"/";
}
function renderDockWind(wind){
 const b=latestWind(wind);
 const direction=b?(b.direction==="Calm"?"Calm":b.direction+" "+b.mph+" mph"):"No recent reading";
 const date=b?new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",month:"short",day:"numeric"}).format(b.timestamp):"";
 put("guide-wind",b?direction+" · "+date:direction);
 put("guide-wind-detail",b?"Nearby station "+b.station+" ("+b.stationId+"), "+b.miles.toFixed(1)+" miles from the lake reference point. Latest observation "+format(b.timestamp)+(b.coverage!=="available"?"; 24-hour coverage is incomplete":"")+". This is not a measurement at the dock.":"Nearby station wind observations are unavailable. No shoreline comparison is shown.");
}
function renderDockTemp(){
 const title=$("temp-title").textContent.trim(),summary=$("temp-summary").textContent.trim();
 const unavailable=/no qualifying|no recent|unavailable|not available/i.test(summary);
 put("guide-temp",unavailable?"No recent shallow-water sample":title);
 put("guide-temp-detail","Water sample: "+title+". "+summary);
}
function renderLast(){let last;try{last=JSON.parse(localStorage.getItem(lastKey)||"null");}catch{}const valid=typeof last?.ref==="string"&&last.ref.length<=300&&typeof last?.label==="string"&&last.label.length<=160;$("last-lake").hidden=!valid;$("forget-last").hidden=!valid;if(valid){$("last-lake").textContent="Last lake · "+last.label;$("last-lake").title="Open last lake: "+last.label;$("last-lake").setAttribute("aria-label","Open last lake: "+last.label);}return valid?last:null;}
function syncSearchSelection(){
 // Keep one selected-lake label. Search is a new query, not stale selected state.
 $("lake-search").value="";$("lake-search").placeholder="Search another lake";$("lake-results").replaceChildren();$("lake-more").hidden=true;put("search-status","");
}
function rememberLast(){const ref=currentReference();if(!ref)return;try{localStorage.setItem(lastKey,JSON.stringify({ref,label:lakeSelect.selectedOptions[0].textContent}));}catch{}renderLast();}

const el=(tag,attrs={},txt=null)=>{const n=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(txt!==null)n.textContent=txt;return n;};
async function json(url,signal,timeout=12000){
 const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)]),headers:{Accept:"application/json"}});
 if(!response.ok)throw Error("Source unavailable: "+response.status);
 return response.json();
}
async function getGeometry(lake,signal){return acquireGeometry(lake,url=>json(url,signal));}
async function getWind(lake,signal){const w=await acquireWind(lake,url=>json(url,signal));if(!w.station)throw Error(w.reason);return w;}
function clearMap(message){
 put("map-kind",message.startsWith("Loading")?"Shoreline loading":"Shoreline unavailable");
 $("shoreline-map").dataset.mapState="unavailable";
 $("wind-legend").hidden=true;$("shoreline-legend").hidden=true;put("map-state",message.startsWith("Loading")?"Shoreline loading · no wind overlay.":"Shoreline geometry unavailable; no map is shown.");
 const map=$("map");map.replaceChildren(el("title",{id:"maptitle"},"Lake shoreline map"),el("desc",{id:"mapdesc"},message),el("text",{x:320,y:195,"text-anchor":"middle",fill:"#365d68","font-size":16},message));map.setAttribute("aria-labelledby","maptitle mapdesc");
}
function paintMap(comparison){
 if(!segments){clearMap("Verified shoreline not available.");return;}
 $("shoreline-map").dataset.mapState="available";put("map-kind",comparison?"Wind alignment":"Mapped lake boundary");
 $("wind-legend").hidden=!comparison;$("shoreline-legend").hidden=!!comparison;
 put("map-state",comparison?(scenarioActive?"Hypothetical wind alignment · not current weather.":"Observed station wind alignment · not parasite risk."):"Mapped lake boundary only · no wind overlay.");
 const map=$("map"),points=segments.flatMap(s=>[s.a,s.b]),minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
 const scale=Math.min(550/(maxX-minX||1),315/(maxY-minY||1)),project=p=>[320+(p[0]-(minX+maxX)/2)*scale,195-(p[1]-(minY+maxY)/2)*scale];
 const lines=comparison?.lines??segments,ref=geometryInfo?.lake??LAKES[$("lake").value];
 const rings=geometryInfo?.polygon?.coordinates;
 const path=ref&&Array.isArray(rings)?rings.map(r=>r.map(([lon,lat],i)=>(i?"L":"M")+project([(lon-ref.lon)*111320*Math.cos(ref.lat*Math.PI/180),(lat-ref.lat)*111320]).join(",")).join(" ")+" Z").join(" "):segments.map((s,i)=>(i?"L":"M")+project(s.a).join(",")).join(" ")+" Z";
 const description=comparison?"Official outer shoreline with relative onshore wind alignment. A text comparison follows the same values.":"Official outer shoreline; no exposure overlay.";
 map.replaceChildren(el("title",{id:"maptitle"},"North-up lake shoreline"),el("desc",{id:"mapdesc"},description),el("path",{d:path,class:"lake-outline",fill:"#d7e9eb","fill-rule":"evenodd",stroke:"#1c4c56","stroke-width":3.5}));
 for(const [index,s] of lines.entries()){
  const [x1,y1]=project(s.a),[x2,y2]=project(s.b),v=s.value;
  const color=v===null||v===undefined?"#315e68":v<0.25?"#719bad":v<0.55?"#386d88":"#173f58";
  const line=el("line",{x1,y1,x2,y2,stroke:color,class:"shore"+(selected&&selected!==s.sector?" dim":"")+(sectionIndex===index?" section-active":"")});
  map.append(line);
  if(comparison){const hit=el("line",{x1,y1,x2,y2,class:"section-hit","data-section":index});hit.addEventListener("click",()=>chooseSection(index));map.append(hit);}
 }
 const bar=1000*scale;if(bar<220){map.append(el("line",{x1:30,y1:365,x2:30+bar,y2:365,stroke:"#15373d","stroke-width":2}),el("text",{x:30,y:355,fill:"#15373d","font-size":12},"1 km"));}
 map.append(el("text",{x:605,y:30,"text-anchor":"middle",fill:"#15373d","font-weight":"bold","font-size":15},"N"),el("path",{d:"M605 35 L599 51 L605 47 L611 51 Z",fill:"#15373d"}));
}
function chooseSection(index){
 const lines=currentComparison?.lines;
 if(!lines?.length)return;
 sectionIndex=(index+lines.length)%lines.length;selected=null;
 for(const button of $("ranks").querySelectorAll("button"))button.setAttribute("aria-pressed","false");
 paintMap(currentComparison);showSection();
}
function showSection(){
 const lines=currentComparison?.lines,s=sectionIndex===null?null:lines?.[sectionIndex];
 $("section-controls").hidden=!lines?.length;
 $("section-detail").textContent=s?s.sector+" shore · section "+(sectionIndex+1)+" of "+lines.length+" · "+(s.value<.25?"Lower":s.value<.55?"Moderate":"Higher")+" onshore wind alignment. Not a measure of illness risk.":"Select a shoreline section on the map, or use the arrows.";
 $("section-prev").disabled=!lines?.length;$("section-next").disabled=!lines?.length;
}
function showRanks(comparison){
 currentComparison=comparison;sectionIndex=null;$("ranks").replaceChildren();showSection();
 if(!comparison)return;
 for(const s of comparison.sectors){
  const btn=document.createElement("button");btn.type="button";btn.className="rank";btn.setAttribute("aria-pressed",String(selected===s.name));
  const name=document.createElement("strong");name.textContent=s.name;
  const track=document.createElement("span");track.className="track";track.setAttribute("aria-hidden","true");
  const bar=document.createElement("b");bar.style.width=(s.value*100)+"%";track.append(bar);
  const value=document.createElement("small");value.textContent=s.value<.25?"Less":s.value<.55?"Mixed":"More";
  btn.setAttribute("aria-label",s.name+" shore: "+value.textContent+" directional exposure. Highlight on map.");
  btn.append(name,track,value);btn.addEventListener("click",()=>{sectionIndex=null;showSection();selected=selected===s.name?null:s.name;for(const b of $("ranks").children)b.setAttribute("aria-pressed",String(b===btn&&selected!==null));paintMap(currentComparison);});$("ranks").append(btn);
 }
}
function showWind(wind,scenario=false){
 $("wind").replaceChildren();
 $("wind").hidden=!wind;$("windkey").hidden=!wind;$("wind-fallback").hidden=!!wind;
 if(!wind){put("windsource",localSeason(new Date())?"Recent station observations unavailable.":"Off-season: live comparison returns in June.");return;}
 put("windsource",scenario?"Hypothetical steady wind for 24 hours, not observed.":wind.station.name+" ("+wind.station.id+"), "+wind.station.miles.toFixed(1)+" miles from lake reference point · "+wind.valid+"/24 hourly bins · Latest "+(wind.latest?format(wind.latest):"unavailable"));
 wind.bins.forEach((b,i)=>{
  const cell=document.createElement("div");cell.className="windcell"+(!b?" gap":"");
  const d=b?.from===null?null:Math.round((b?.from??0)/45)%8;
  cell.textContent=!b?"–":d===null?"·":windArrows[d];
  const speed=document.createElement("span");speed.textContent=b?Math.round(b.mph)+"":"";cell.append(speed);
  const description=!b?"Missing observation":(scenario?"Scenario hour "+(i+1):format(b.t))+", "+Math.round(b.mph)+" mph"+(d===null?", calm":", from "+directions[d]);
  cell.title=description;cell.setAttribute("aria-label",description);$("wind").append(cell);
 });
}
function present(wind,scenario=false){
 selected=null;showWind(wind,scenario);if(!scenario)renderDockWind(wind);let cmp=null;
 if(segments&&wind?.status==="available")cmp=compareShore(segments,wind.bins);
 showRanks(cmp);paintMap(cmp);
 put("mode",scenario?"Hypothetical wind · not current":localSeason(new Date())?"Recent wind exposure":"Off-season · shoreline explorer");
 if(cmp?.distinct){put("answer",cmp.sectors[0].name+" shore has less onshore exposure.");put("reason",scenario?"Under this hypothetical steady wind, that shore has the least average directional alignment.":"Among the mapped shore sectors, that side had the least average directional alignment in the available hourly station observations.");}
 else if(cmp){put("answer","No clear difference between shores.");put("reason","Recent directional exposure is similar across broad shoreline sectors. No preferred side is identified.");}
 else {put("answer",segments?"Explore the shoreline.":"Shore comparison unavailable.");put("reason",!segments?"The official lake geometry could not be verified. No shoreline ranking is shown.":!localSeason(new Date())&&!scenario?"Live exposure comparisons run June through August. Explore a wind scenario below.":"Recent wind data do not meet the coverage requirement. No shoreline ranking is shown.");}
 if(scenario)put("status","Scenario only · no actual weather or swimmer’s itch observations.");
 else if(geometryInfo)put("status","Michigan GIS layer "+(geometryInfo.sourceLayer??17)+" · feature "+geometryInfo.sourceId+" · "+(wind?wind.status+" wind coverage":"no wind history in this view"));
 else put("status","Source unavailable; try Refresh or use local guidance.");
}
let noticeCache=null;
async function fetchNotices(signal){
 if(noticeCache&&Date.now()-noticeCache.at<5*60000)return noticeCache.data;
 const data=await json("/api/beaches?view=advisories",signal,19000);
 if(data?.sources?.beachguard?.status==="live")noticeCache={at:Date.now(),data};
 return data;
}
function renderNotices(result){
 put("swim-verdict","Swimming status: unverified");
 put("guide-notice",result.status==="unavailable"?"Official notices: unavailable. Follow posted warnings.":result.status==="no-nearby-notices"?"No nearby notices returned; not clearance.":"Official notice(s) nearby. Check the exact beach and obey posted warnings.");
 const list=$("notice-list");list.replaceChildren();list.hidden=true;
 if(result.status==="unavailable"){put("notice-summary","Current official notices could not be checked for this shoreline. Check BeachGuard directly.");return;}
 if(result.status==="no-nearby-notices"){put("notice-summary","No active public-beach notices returned within 1 km of this shoreline. Not a safety clearance or recent test. Checked "+format(result.generated)+".");return;}
 put("notice-summary",result.notices.length+" official notice(s) near this lake. Confirm the exact beach and waterbody before swimming. Checked "+format(result.generated)+".");
 for(const n of result.notices){
  const li=document.createElement("li"),a=document.createElement("a");a.href=n.url;a.textContent=(n.state==="closure"?"Closure: ":"Advisory: ")+n.name;li.append(a);list.append(li);
 }
 list.hidden=false;
}
function renderTemperature(payload,key){
 const site=SITES[key];if(!site){put("temp-title","Not available");put("temp-summary","No verified sample station is configured for this lake.");return;}const sample=payload?.sample,now=Date.now(),generated=Date.parse(payload?.generated_at);
 if(payload?.version!==1||payload?.lake!==key||payload?.site_id!==site.id||!Number.isFinite(generated)||generated>now+60000||now-generated>8*HOUR){
  put("temp-title","Not available");put("temp-summary","A current source response was not available. See local monitoring.");return;
 }
 if(!["recent-sample","older-sample"].includes(sample?.status)||!Number.isFinite(sample.f)||sample.f<32||sample.f>104||!/^\d{4}-\d{2}-\d{2}$/.test(sample.date??"")||!Number.isInteger(sample.days)||sample.days<0||sample.days>121||!(Number.isFinite(sample.depthM)&&sample.depthM>=0&&sample.depthM<=2||sample.depthM===null&&sample.depthLabel==="Surface / near surface (reported)")){
  put("temp-title","Not available");put("temp-summary",sample?.status==="conflicting-samples"?"The source returned conflicting shallow-water samples.":"No qualifying shallow-water sample was returned in the last 120 days.");return;
 }
 const depth=sample.depthM===null?sample.depthLabel:sample.depthM.toFixed(2).replace(/0+$/,"").replace(/\.$/,"")+" m depth";
 put("temp-title",Math.round(sample.f)+"°F · "+(sample.days<=7?"Recent sample":"Historical sample"));
 put("temp-summary",site.label+" · "+sample.date+" · "+depth+". Measured sample, not today's live temperature.");
}
async function load({remember=false}={}){
 const id=++run;controller?.abort();controller=new AbortController();const signal=controller.signal,key=$("lake").value,item=discovered.get(key),lake=LAKES[key]??(item?{name:item.name,county:item.county?item.county+" County":"Michigan",scope:"Michigan Lake Polygons · selecting official geometry",access:"Public swimming access has not been verified for this lake.",accessUrl:"https://mienviro.michigan.gov/nsite/beach/map/results",local:"https://www.cdc.gov/swimmers-itch/about/"}:LAKES.crystal),season=localSeason(new Date());
 scenarioActive=false;segments=null;live=null;selected=null;geometryInfo=null;currentComparison=null;put("swim-verdict","Swimming status: unverified");
 if(remember)syncSearchSelection();
 renderHistory(lake,!item&&Object.hasOwn(LAKES,key));put("guide-wind",season?"Checking nearby wind":"Off-season · no recent comparison");put("guide-wind-detail","Nearby station observations are not measurements at the dock.");put("guide-temp","Checking dated samples");put("guide-temp-detail","Water temperature is context only; no live lake-wide or beach reading is implied.");put("guide-notice","Official notices: checking. Follow posted warnings.");
 $("refresh").disabled=true;$("try").disabled=true;$("lake-memory").hidden=true;$("lake-share-url").hidden=true;$("lake-share-url").value="";put("memory-status","");put("mapname",lake.name+" · "+lake.county);$("lake-map-link").hidden=true;$("map-scope").hidden=!lake.scope;put("map-scope",lake.scope??"");put("access",lake.access);$("accesslink").href=lake.accessUrl;$("local").href=lake.local;
 put("season",season?"June–August · recent wind comparison":"Off-season · June–August live comparison");
 put("mode",season?"Checking recent wind":"Off-season · shoreline explorer");put("answer","Explore "+lake.name+".");put("reason","Loading official shoreline"+(season?" and recent station observations.":" geometry."));put("status","");showRanks(null);showWind(null);clearMap("Loading official shoreline…");
 const monitor=monitors[key];$("temp-monitor").hidden=!monitor;if(monitor){$("temp-monitor-link").href=monitor.url;$("temp-monitor-link").textContent=monitor.label;}
 const site=SITES[key];$("temp-site").hidden=!site;$("temp-local").href=site?.local??lake.local;if(site)$("temp-site").href=siteLink(site);put("temp-title","Checking samples");put("temp-summary","Looking for a dated shallow-water observation.");put("notice-summary","Checking official notices.");$("notice-list").replaceChildren();$("notice-list").hidden=true;
 const geoPromise=item?acquireDiscoveredLake(item,url=>json(url,signal)):getGeometry(lake,signal);
 (site?json("/api/beaches?view=inland-temperature&lake="+encodeURIComponent(key),signal,16000):Promise.resolve(null)).then(data=>{if(id===run){renderTemperature(data,key);renderDockTemp();}}).catch(()=>{if(id===run){renderTemperature(null,key);renderDockTemp();}});
 Promise.allSettled([geoPromise,fetchNotices(signal)]).then(([g,n])=>{if(id===run)renderNotices(g.status==="fulfilled"&&n.status==="fulfilled"?lakeNotices(n.value,g.value.ring):{status:"unavailable"});});
 const [geo,wind]=await Promise.allSettled([geoPromise,season?(item?geoPromise.then(g=>getWind(g.lake,signal)):getWind(lake,signal)):Promise.resolve(null)]);
 if(id!==run)return;
 if(geo.status==="fulfilled"){try{const resolved=geo.value.lake??lake;segments=shoreSegments(geo.value.ring,resolved.lat,resolved.lon);geometryInfo=geo.value;$("lake-map-link").href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(resolved.lat+","+resolved.lon);$("lake-map-link").hidden=false;if(item){put("map-scope",resolved.scope);$("map-scope").hidden=false;renderHistory(resolved,true);}if(remember)rememberLast();}catch{segments=null;}}
 if(wind.status==="fulfilled")live=wind.value;
 if(item&&!geometryInfo){put("guide-history","Lake identity could not be verified. No historical evidence attached to this selection.");$("guide-evidence-link").hidden=true;}
 $("refresh").disabled=false;$("try").disabled=!segments;present(live);if(!season)put("guide-wind","Wind: June–August only");$("lake-memory").hidden=!geometryInfo;renderSaved();
}
const lakeSelect=$("lake"),initial=lakeSelect.value;
lakeSelect.replaceChildren(...Object.entries(LAKES).map(([key,lake])=>{const option=document.createElement("option");option.value=key;option.textContent=lake.name+" · "+lake.county;return option;}));
if(Object.hasOwn(LAKES,initial))lakeSelect.value=initial;
function chooseDiscovered(item){
 const key="gis:"+item.id;
 // Retain only the active discovered option; curated choices remain available.
 discovered.clear();discovered.set(key,item);
 for(const opt of [...lakeSelect.options])if(opt.value.startsWith("gis:"))opt.remove();
 const option=document.createElement("option");option.value=key;option.textContent=item.name+(item.county?" · "+item.county:"");lakeSelect.append(option);lakeSelect.value=key;
 searchController?.abort();searchRun++;$("lake-more").hidden=true;$("lake-results").replaceChildren();locationRequest++;load({remember:true});$("guide-lake").focus({preventScroll:true});
}
async function fetchLakePage(value,offset){
 const id=++searchRun;searchController?.abort();searchController=new AbortController();const signal=searchController.signal;
 $("lake-more").hidden=true;put("search-status","Searching Michigan lake records…");
 try{
  const {matches,more}=await searchLakes(value,url=>json(url,signal),offset);
  if(id!==searchRun)return;
  const fresh=matches.filter(item=>!searchSeen.has(item.id));
  if(offset&&matches.length&&!fresh.length)throw Error("Search results changed; refine your search and try again.");
  for(const item of fresh){searchSeen.add(item.id);const button=document.createElement("button");button.type="button";button.className="lake-result";const title=document.createElement("strong"),detail=document.createElement("span");title.textContent=item.name;detail.textContent=[item.county?item.county+" County":"County not recorded",item.acres.toLocaleString(undefined,{maximumFractionDigits:1})+" acres","GIS "+item.id].join(" · ");button.append(title,detail);button.addEventListener("click",()=>chooseDiscovered(item));$("lake-results").append(button);}
  searchOffset=offset;put("search-status",searchSeen.size?searchSeen.size+" matching lake record(s). "+(more?"Choose a match, show more, or add a county.":"Choose the correct lake below."):"No matching lake record. Try another name or a point on the lake.");
  $("lake-more").hidden=!more;
 }catch(error){if(id===searchRun)put("search-status",error.message||"Lake search unavailable.");}
}
$("lake-search-form").addEventListener("submit",event=>{
 event.preventDefault();locationRequest++;searchValue=$("lake-search").value;searchSeen=new Set();$("lake-results").replaceChildren();fetchLakePage(searchValue,0);
});
$("lake-more").addEventListener("click",()=>fetchLakePage(searchValue,searchOffset+25));
$("section-prev").addEventListener("click",()=>chooseSection(sectionIndex===null?0:sectionIndex-1));
$("section-next").addEventListener("click",()=>chooseSection(sectionIndex===null?0:sectionIndex+1));
function ensureLeaflet(){
 if(window.L)return Promise.resolve();
 if(leafletPromise)return leafletPromise;
 leafletPromise=new Promise((resolve,reject)=>{
  const link=document.createElement("link");link.rel="stylesheet";link.href="/vendor/leaflet/leaflet.css";
  const script=document.createElement("script");script.src="/vendor/leaflet/leaflet.js";script.async=true;
  script.onload=()=>window.L?resolve():reject(Error("Map library unavailable"));
  script.onerror=()=>{script.remove();link.remove();reject(Error("Map library unavailable"));};
  document.head.append(link,script);
 }).catch(e=>{leafletPromise=null;throw e;});
 return leafletPromise;
}
async function openBrowseMap(){
 if(!$("browse-lakes").open||browseLoading)return;
 if(browseMap){browseMap.invalidateSize();if(browseOrigin)browseMap.setView(browseOrigin,12);return;}
 browseLoading=true;
 try{
  await ensureLeaflet();
  const config=await fetch("/api/carto-basemap-config",{signal:AbortSignal.timeout(5000)}),c=await config.json();
  if(!config.ok||c.provider!=="CARTO"||typeof c.key!=="string"||!c.key.trim())throw Error("Basemap unavailable");
  if(!$("browse-lakes").open)return;
  browseMap=L.map("lake-browser-map",{scrollWheelZoom:false,zoomAnimation:false,fadeAnimation:false,maxZoom:19}).setView(browseOrigin??[44.8,-85.2],browseOrigin?12:6);
  const tile=L.tileLayer("https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key="+encodeURIComponent(c.key.trim()),{maxZoom:19,keepBuffer:1,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'});
  tile.on("tileerror",()=>put("browse-status","Some map tiles are unavailable. Use the lake-name or coordinate search if you cannot locate the water."));
  tile.addTo(browseMap);
  browseMap.on("click",e=>{
   browsePoint=e.latlng;
   if(browsePin)browsePin.setLatLng(browsePoint);else browsePin=L.circleMarker(browsePoint,{radius:8,color:"#184c52",fillColor:"#fff",fillOpacity:1}).addTo(browseMap);
   $("browse-find").disabled=false;put("browse-status","Point selected: "+browsePoint.lat.toFixed(5)+", "+browsePoint.lng.toFixed(5)+". Find lakes at this point.");
  });
  put("browse-status","Zoom in, then select a point on the lake.");
 }catch{put("browse-status","Map unavailable. Use the name or coordinate search above.");}
 finally{browseLoading=false;}
}
$("browse-lakes").addEventListener("toggle",openBrowseMap);
$("browse-find").addEventListener("click",()=>{
 if(!browsePoint)return;
 $("lake-search").value=browsePoint.lat.toFixed(6)+", "+browsePoint.lng.toFixed(6);
 $("browse-lakes").open=false;$("lake-search-form").requestSubmit();
 $("lake-search").focus();
});
$("lake").addEventListener("change",()=>{locationRequest++;searchRun++;searchController?.abort();load({remember:true});});$("refresh").addEventListener("click",()=>load());
$("try").addEventListener("click",()=>{if(!segments)return;scenarioActive=true;const from=Number($("scenario").value);present({status:"available",bins:Array.from({length:24},()=>({from,mph:6}))},true);$("answer").scrollIntoView({block:"nearest"});});
$("reset").addEventListener("click",()=>{if(scenarioActive){scenarioActive=false;present(live);}});
function currentReference(){
 const key=lakeSelect.value,item=discovered.get(key);
 return item?lakeReference(item):Object.hasOwn(LAKES,key)?new URLSearchParams({lake:key}).toString():null;
}
function getSaved(){try{const value=JSON.parse(localStorage.getItem(savedKey)||"null");return typeof value?.ref==="string"&&value.ref.length<=300&&typeof value?.label==="string"&&value.label.length<=160?value:null;}catch{return null;}}
function renderSaved(){const saved=getSaved();$("saved-lake").hidden=!saved;$("clear-lake").hidden=!saved;if(saved)$("saved-lake").textContent="Open saved lake: "+saved.label;}
async function restoreReference(value){
 const token=++searchRun;searchController?.abort();
 const p=new URLSearchParams(value),key=p.get("lake");
 if(Object.hasOwn(LAKES,key)){locationRequest++;lakeSelect.value=key;load({remember:true});return;}
 const ref=parseLakeReference(value);
 if(!ref){put("search-status","Saved lake reference is not recognized. Search for your lake.");load();return;}
 searchController=new AbortController();const signal=searchController.signal;
 put("search-status","Checking saved lake identity…");
 try{const item=await lookupLakeReference(ref,url=>json(url,signal));if(token===searchRun)chooseDiscovered(item);}
 catch{if(token===searchRun){put("search-status","Saved lake could not be verified. Search for it again.");load();}}
}
$("share-lake").addEventListener("click",async()=>{
 const ref=currentReference();if(!ref)return;const version=run;
 const url=new URL(location.href);url.search="";url.hash=ref;
 $("lake-share-url").hidden=false;$("lake-share-url").value=url.href;$("lake-share-url").focus();$("lake-share-url").select();
 try{await navigator.clipboard.writeText(url.href);if(version===run)put("memory-status","Lake link copied. It opens the latest available conditions.");}catch{if(version===run)put("memory-status","Copy the selected link. It opens the latest available conditions.");}
});
$("save-lake").addEventListener("click",()=>{
 const ref=currentReference();if(!ref)return;
 try{localStorage.setItem(savedKey,JSON.stringify({ref,label:lakeSelect.selectedOptions[0].textContent,savedAt:Date.now()}));put("memory-status","Lake saved on this device. Current conditions are checked again each visit.");renderSaved();}catch{put("memory-status","Device storage unavailable. You can still copy the lake link.");}
});
$("saved-lake").addEventListener("click",()=>{const saved=getSaved();if(saved)restoreReference(saved.ref);});
$("clear-lake").addEventListener("click",()=>{try{localStorage.removeItem(savedKey);put("memory-status","Saved lake removed.");renderSaved();}catch{put("memory-status","Device storage unavailable.");}});
function pickGuide(key){
 const entry=EVIDENCE.find(r=>r.key===key);if(!entry)return;
 if(Object.hasOwn(LAKES,key)){lakeSelect.value=key;lakeSelect.dispatchEvent(new Event("change"));return;}
 $("lake-search").value=entry.query;$("lake-search-form").requestSubmit();$("lake-search").focus();
}
for(const b of $("frequent-lakes").querySelectorAll("button"))b.addEventListener("click",()=>pickGuide(b.dataset.guide));
$("last-lake").addEventListener("click",()=>{const last=renderLast();if(last)restoreReference(last.ref);});
$("forget-last").addEventListener("click",()=>{try{localStorage.removeItem(lastKey);}catch{}renderLast();});
$("near-me").addEventListener("click",()=>{
 if(!navigator.geolocation){put("search-status","Location unavailable; enter a lake name or use the map.");return;}
 const token=++locationRequest;put("search-status","Requesting your location to center the lake map.");
 navigator.geolocation.getCurrentPosition(({coords})=>{
  if(token!==locationRequest)return;
  const lat=coords.latitude,lon=coords.longitude;if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<41.6||lat>48.4||lon< -90.6||lon> -82.1){put("search-status","Location is outside Michigan; use lake search.");return;}
  browseOrigin=[lat,lon];$("browse-lakes").open=true;openBrowseMap();$("browse-lakes").scrollIntoView({block:"start"});put("search-status","Map centered near you. Select a point on the lake; your location is not saved.");
 },()=>{if(token===locationRequest)put("search-status","Location not available. Use lake search or the map.");},{timeout:8000,maximumAge:0});
});
renderSaved();renderLast();
const initialRef=location.hash.slice(1),initialParams=new URLSearchParams(initialRef);
if(initialParams.has("lake"))restoreReference(initialRef);else if(initialParams.has("guide")&&EVIDENCE.some(r=>r.key===initialParams.get("guide"))){const key=initialParams.get("guide");if(!Object.hasOwn(LAKES,key)){const entry=EVIDENCE.find(r=>r.key===key),placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose a verified lake";placeholder.disabled=true;lakeSelect.prepend(placeholder);lakeSelect.value="";put("guide-lake",entry.name);put("guide-history","Choose the matching lake record to connect research and conditions.");put("guide-wind","Wind: select a lake.");put("guide-temp","Water: select a lake.");put("guide-notice","Official notices: select a lake. Follow posted warnings.");put("mapname",entry.name);put("answer","Choose your lake.");put("reason","Confirm the Michigan GIS record before comparing shores.");put("mode","Select lake");clearMap("Choose a lake record");$("refresh").disabled=true;$("try").disabled=true;}pickGuide(key);}else load();
if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("/michigan-swimmers-itch/offline.js",{scope:"/michigan-swimmers-itch/"}).catch(()=>{});

