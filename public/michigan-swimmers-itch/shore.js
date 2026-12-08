import {LAKES,HOUR,localSeason,distanceMiles,hourlyWind,polygonFromResponse,shoreSegments,compareShore} from "./shore-engine.mjs";
import {SITES,siteLink,lakeNotices} from "./source-adapters.mjs";
const $=id=>document.getElementById(id),put=(id,text)=>$(id).textContent=text;
const SVG="http://www.w3.org/2000/svg",format=t=>new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(t);
const monitors={crystal:{url:"https://crystallakewatershed.org/lake-level-monitoring/",label:"View hourly Crystal Lake monitor"},glen:{url:"https://www.glenlakeassociation.org/water-levels/#water-temperature-data",label:"View Glen Lake Narrows temperature graph"},little:{url:"https://www.glenlakeassociation.org/water-levels/#water-temperature-data",label:"View shared Narrows temperature graph (not Little Glen beach)"}};
const directions=["N","NE","E","SE","S","SW","W","NW"],windArrows=["↓","↙","←","↖","↑","↗","→","↘"];
let run=0,controller=null,segments=null,live=null,selected=null,currentComparison=null,geometryInfo=null,scenarioActive=false;
const el=(tag,attrs={},txt=null)=>{const n=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(txt!==null)n.textContent=txt;return n;};
async function json(url,signal,timeout=12000){
 const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)]),headers:{Accept:"application/json"}});
 if(!response.ok)throw Error("Source unavailable: "+response.status);
 return response.json();
}
async function getGeometry(lake,signal){
 const params=new URLSearchParams({where:"1=1",geometry:lake.lon+","+lake.lat,geometryType:"esriGeometryPoint",inSR:"4326",outSR:"4326",spatialRel:"esriSpatialRelIntersects",outFields:"OBJECTID,NAME,ACRES",returnGeometry:"true",f:"geojson"});
 return polygonFromResponse(await json("https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/17/query?"+params,signal),lake);
}
function nwsUrl(raw){const u=new URL(raw);if(u.protocol!=="https:"||u.hostname!=="api.weather.gov"||u.port||u.username||u.password)throw Error("Unexpected weather source");return u;}
async function getWind(lake,signal){
 const point=await json("https://api.weather.gov/points/"+lake.lat+","+lake.lon,signal);
 const stations=await json(nwsUrl(point.properties.observationStations),signal);
 const choices=(stations.features??[]).flatMap(f=>{
  const p=f.properties??{},c=f.geometry?.coordinates;
  if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||!/^\w{3,12}$/.test(p.stationIdentifier??""))return [];
  return [{id:p.stationIdentifier,name:String(p.name??p.stationIdentifier),miles:distanceMiles(lake.lat,lake.lon,c[1],c[0])}];
 }).filter(s=>s.miles<=25).sort((a,b)=>a.miles-b.miles).slice(0,3);
 if(!choices.length)throw Error("No nearby station found");
 const now=Date.now(),params=new URLSearchParams({start:new Date(now-24*HOUR).toISOString(),end:new Date(now).toISOString(),limit:"500"});
 let partial=null;
 for(const station of choices){
  if(signal.aborted)throw Error("Cancelled");
  try{
   const response=await json("https://api.weather.gov/stations/"+station.id+"/observations?"+params,signal);
   const wind={...hourlyWind(response.features,now),station,now};
   if(wind.status==="available")return wind;
   if(!partial||wind.valid>partial.valid)partial=wind;
  }catch(e){if(signal.aborted)throw e;}
 }
 if(partial)return partial;
 throw Error("Station observations unavailable");
}
function clearMap(message){
 const map=$("map");map.replaceChildren(el("title",{id:"maptitle"},"Lake shoreline map"),el("desc",{id:"mapdesc"},message),el("text",{x:320,y:195,"text-anchor":"middle",fill:"#365d68","font-size":16},message));map.setAttribute("aria-labelledby","maptitle mapdesc");
}
function paintMap(comparison){
 if(!segments){clearMap("Verified shoreline not available.");return;}
 const map=$("map"),points=segments.flatMap(s=>[s.a,s.b]),minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
 const scale=Math.min(550/(maxX-minX||1),315/(maxY-minY||1)),project=p=>[320+(p[0]-(minX+maxX)/2)*scale,195-(p[1]-(minY+maxY)/2)*scale];
 const lines=comparison?.lines??segments,path=segments.map((s,i)=>(i?"L":"M")+project(s.a).join(",")).join(" ")+" Z";
 const description=comparison?"Official outer shoreline with relative onshore wind alignment. A text comparison follows the same values.":"Official outer shoreline; no exposure overlay.";
 map.replaceChildren(el("title",{id:"maptitle"},"North-up lake shoreline"),el("desc",{id:"mapdesc"},description),el("path",{d:path,fill:"#c7e4e7",stroke:"#6d9398","stroke-width":1.5}));
 for(const s of lines){
  const [x1,y1]=project(s.a),[x2,y2]=project(s.b),v=s.value;
  const color=v===null||v===undefined?"#72999c":v<0.25?"#237b83":v<0.55?"#8b8577":"#b45b26";
  map.append(el("line",{x1,y1,x2,y2,stroke:color,class:"shore"+(selected&&selected!==s.sector?" dim":"")}));
 }
 const bar=1000*scale;if(bar<220){map.append(el("line",{x1:30,y1:365,x2:30+bar,y2:365,stroke:"#15373d","stroke-width":2}),el("text",{x:30,y:355,fill:"#15373d","font-size":12},"1 km"));}
 map.append(el("text",{x:605,y:30,"text-anchor":"middle",fill:"#15373d","font-weight":"bold","font-size":15},"N"),el("path",{d:"M605 35 L599 51 L605 47 L611 51 Z",fill:"#15373d"}));
}
function showRanks(comparison){
 currentComparison=comparison;$("ranks").replaceChildren();
 if(!comparison)return;
 for(const s of comparison.sectors){
  const btn=document.createElement("button");btn.type="button";btn.className="rank";btn.setAttribute("aria-pressed",String(selected===s.name));
  const name=document.createElement("strong");name.textContent=s.name;
  const track=document.createElement("span");track.className="track";track.setAttribute("aria-hidden","true");
  const bar=document.createElement("b");bar.style.width=(s.value*100)+"%";track.append(bar);
  const value=document.createElement("small");value.textContent=s.value<.25?"Less":s.value<.55?"Mixed":"More";
  btn.setAttribute("aria-label",s.name+" shore: "+value.textContent+" directional exposure. Highlight on map.");
  btn.append(name,track,value);btn.addEventListener("click",()=>{selected=selected===s.name?null:s.name;for(const b of $("ranks").children)b.setAttribute("aria-pressed",String(b===btn&&selected!==null));paintMap(currentComparison);});$("ranks").append(btn);
 }
}
function showWind(wind,scenario=false){
 $("wind").replaceChildren();
 if(!wind){put("windsource","No recent wind history shown.");return;}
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
 selected=null;showWind(wind,scenario);let cmp=null;
 if(segments&&wind?.status==="available")cmp=compareShore(segments,wind.bins);
 showRanks(cmp);paintMap(cmp);
 put("mode",scenario?"Hypothetical wind · not current":localSeason(new Date())?"Recent wind exposure":"Off-season · shoreline explorer");
 if(cmp?.distinct){put("answer",cmp.sectors[0].name+" shore has less onshore exposure.");put("reason",scenario?"Under this hypothetical steady wind, that shore has the least average directional alignment.":"Among the mapped shore sectors, that side had the least average directional alignment in the available hourly station observations.");}
 else if(cmp){put("answer","No clear difference between shores.");put("reason","Recent directional exposure is similar across broad shoreline sectors. No preferred side is identified.");}
 else {put("answer",segments?"Explore the shoreline.":"Shore comparison unavailable.");put("reason",!segments?"The official lake geometry could not be verified. No shoreline ranking is shown.":!localSeason(new Date())&&!scenario?"Live exposure comparisons run June through August. Explore a wind scenario below.":"Recent wind data do not meet the coverage requirement. No shoreline ranking is shown.");}
 if(scenario)put("status","Scenario only · no actual weather or swimmer’s itch observations.");
 else if(geometryInfo)put("status","Michigan GIS feature "+geometryInfo.sourceId+" · "+(wind?wind.status+" wind coverage":"no wind history in this view"));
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
 const site=SITES[key],sample=payload?.sample,now=Date.now(),generated=Date.parse(payload?.generated_at);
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
async function load(){
 const id=++run;controller?.abort();controller=new AbortController();const signal=controller.signal,key=Object.hasOwn(LAKES,$("lake").value)?$("lake").value:"crystal",lake=LAKES[key],season=localSeason(new Date());
 scenarioActive=false;segments=null;live=null;selected=null;geometryInfo=null;currentComparison=null;
 $("refresh").disabled=true;$("try").disabled=true;put("mapname",lake.name+" · "+lake.county);put("access",lake.access);$("accesslink").href=lake.accessUrl;$("local").href=lake.local;
 put("season",season?"June–August · recent wind comparison":"Off-season · June–August live comparison");
 put("mode",season?"Checking recent wind":"Off-season · shoreline explorer");put("answer","Explore "+lake.name+".");put("reason","Loading official shoreline"+(season?" and recent station observations.":" geometry."));put("status","");showRanks(null);showWind(null);clearMap("Loading official shoreline…");
 const monitor=monitors[key];$("temp-monitor").hidden=!monitor;if(monitor){$("temp-monitor-link").href=monitor.url;$("temp-monitor-link").textContent=monitor.label;}
 $("temp-site").href=siteLink(SITES[key]);$("temp-local").href=SITES[key].local;put("temp-title","Checking samples");put("temp-summary","Looking for a dated shallow-water observation.");put("notice-summary","Checking official notices.");$("notice-list").replaceChildren();$("notice-list").hidden=true;
 const geoPromise=getGeometry(lake,signal);
 json("/api/beaches?view=inland-temperature&lake="+encodeURIComponent(key),signal,16000).then(data=>{if(id===run)renderTemperature(data,key);}).catch(()=>{if(id===run)renderTemperature(null,key);});
 Promise.allSettled([geoPromise,fetchNotices(signal)]).then(([g,n])=>{if(id===run)renderNotices(g.status==="fulfilled"&&n.status==="fulfilled"?lakeNotices(n.value,g.value.ring):{status:"unavailable"});});
 const [geo,wind]=await Promise.allSettled([geoPromise,season?getWind(lake,signal):Promise.resolve(null)]);
 if(id!==run)return;
 if(geo.status==="fulfilled"){try{segments=shoreSegments(geo.value.ring,lake.lat,lake.lon);geometryInfo=geo.value;}catch{segments=null;}}
 if(wind.status==="fulfilled")live=wind.value;
 $("refresh").disabled=false;$("try").disabled=!segments;present(live);
}
$("lake").addEventListener("change",load);$("refresh").addEventListener("click",load);
$("try").addEventListener("click",()=>{if(!segments)return;scenarioActive=true;const from=Number($("scenario").value);present({status:"available",bins:Array.from({length:24},()=>({from,mph:6}))},true);$("answer").scrollIntoView({block:"nearest"});});
$("reset").addEventListener("click",()=>{if(scenarioActive){scenarioActive=false;present(live);}});
load();
