import {routeJunctions} from './routing.mjs';
import {planningFor} from './planning.mjs';
/*
 * Shared region-scoring pipeline for the Michigan Snowmobile Conditions
 * tool. This is the single place that fetches DNR trail geometry + DNR
 * closures + weather for one region and turns them into scored segments.
 *
 * Extracted out of api/snowmobile.js so a second endpoint (the route
 * planner, api/snowmobile-route.js) can reuse the exact same scored
 * geometry a region's detail page already computed, through the same
 * 5-minute cache, instead of re-fetching and re-scoring DNR data on a
 * second code path that could silently drift from the detail page.
 */
function reportDate(raw){if(!raw)return null;const cleaned=String(raw).replace(/(\d+)(st|nd|rd|th)/,'$1').replace('@',' ');const d=new Date(cleaned);return Number.isFinite(d.getTime())?d.toISOString():null;}
function parseSourceTime(value){
  if(value==null||value==='')return null;
  let raw=value;
  if(typeof raw==='string'&&/^\d+$/.test(raw.trim()))raw=Number(raw.trim());
  if(typeof raw==='number'&&Number.isFinite(raw)&&raw<1e12)raw*=1000;
  const d=new Date(raw);return Number.isFinite(d.getTime())?d.toISOString():null;
}
export function newestIso(values,now=Date.now()){
  const valid=values.map(parseSourceTime).filter(Boolean).map(x=>new Date(x)).filter(x=>x.getTime()<=now).sort((a,b)=>b-a);
  return valid[0]?.toISOString()||null;
}
function reportHazards(text=''){
  const s=String(text).toLowerCase(),out=[];
  if(/standing water|water hole|water on|wet swamp|water near/.test(s))out.push('WATER');
  if(/\bmud|muddy|soft dirt/.test(s))out.push('MUD');
  if(/logging|log trucks|timber operation/.test(s))out.push('LOGGING');
  if(/road riding|road section|road shoulder/.test(s))out.push('ROAD');
  if(/\bicy|ice base|bare ice/.test(s))out.push('ICE');
  return [...new Set(out)];
}
function conditionBand(raw=''){
  const s=String(raw).toLowerCase();
  if(/excellent/.test(s))return'EXCELLENT';
  if(/poor|bad|bare|mud/.test(s))return'POOR';
  if(/fair|mixed/.test(s))return'FAIR';
  if(/good|great/.test(s))return'GOOD';
  return null;
}
export function groomingSummary(reports=[]){
  const known=reports.filter(r=>r?.lastGroomedAt&&['LIVE','VERY_RECENT','RECENT','AGING','STALE'].includes(r.groomingFreshness?.state));
  if(!known.length)return {state:'UNKNOWN',label:'Grooming not verified',known:0,recent:0};
  const recent=known.filter(r=>['LIVE','VERY_RECENT','RECENT'].includes(r.groomingFreshness?.state));
  const aging=known.filter(r=>r.groomingFreshness?.state==='AGING');
  if(recent.length===known.length)return {state:'RECENT',label:known.length>1?'Both club grooming fields are within 24h':'Club grooming field is within 24h',known:known.length,recent:recent.length};
  if(recent.length)return {state:'MIXED',label:`${recent.length} of ${known.length} club grooming fields are within 24h`,known:known.length,recent:recent.length};
  if(aging.length)return {state:'AGING',label:'Latest structured grooming evidence is more than 24h old',known:known.length,recent:0};
  return {state:'STALE',label:'Structured grooming fields are stale',known:known.length,recent:0};
}
function trimSegment(s){
  return {id:s.id,section:s.section,trailNetwork:s.trailNetwork,groomingSponsor:s.groomingSponsor,groomType:s.groomType,officialStatus:s.officialStatus,surface:s.surface,onRoad:s.onRoad,miles:s.miles,comments:s.comments,county:s.county,score:s.score,band:s.band,legalState:s.legalState,reasons:s.reasons,veto:s.veto||false};
}
export function roundCoords(node){
  if(Array.isArray(node)){
    if(node.length===2&&typeof node[0]==='number'&&typeof node[1]==='number')return [Math.round(node[0]*1e6)/1e6,Math.round(node[1]*1e6)/1e6];
    return node.map(roundCoords);
  }
  return node;
}
function scoredGeometryFrom(segments){
  return {type:'FeatureCollection',features:segments.filter(s=>s.geometry).map(s=>({type:'Feature',properties:{id:s.id,section:s.section,trailNetwork:s.trailNetwork,groomingSponsor:s.groomingSponsor,groomType:s.groomType,officialStatus:s.officialStatus,score:s.score,band:s.band,legalState:s.legalState,surface:s.surface,onRoad:s.onRoad,miles:s.miles,reasons:s.reasons},geometry:{...s.geometry,coordinates:roundCoords(s.geometry.coordinates)}}))};
}
function bboxFromFeatures(features){
  let minLon=Infinity,minLat=Infinity,maxLon=-Infinity,maxLat=-Infinity;
  const visit=(node)=>{
    if(Array.isArray(node)){
      if(node.length===2&&typeof node[0]==='number'&&typeof node[1]==='number'){
        if(node[0]<minLon)minLon=node[0];if(node[0]>maxLon)maxLon=node[0];
        if(node[1]<minLat)minLat=node[1];if(node[1]>maxLat)maxLat=node[1];
      }else node.forEach(visit);
    }
  };
  for(const f of features)if(f?.geometry?.coordinates)visit(f.geometry.coordinates);
  if(!Number.isFinite(minLon))return null;
  const padLon=Math.max(0.05,(maxLon-minLon)*0.06),padLat=Math.max(0.05,(maxLat-minLat)*0.06);
  return {minLon:minLon-padLon,minLat:minLat-padLat,maxLon:maxLon+padLon,maxLat:maxLat+padLat};
}
function trimClosures(matched){
  return {type:'FeatureCollection',features:matched.filter(c=>c?.geometry).map(c=>({type:'Feature',properties:{trailName:c.properties?.TrailNameP||c.properties?.DNRTrail||null,detail:c.properties?.PublicComm||c.properties?.OpenClosed||null},geometry:{...c.geometry,coordinates:roundCoords(c.geometry.coordinates)}}))};
}
function weatherHeadline(w){
  if(!w||w.error)return {available:false};
  return {available:true,maxTempF:w.maxTempF,minTempF:w.minTempF,snowSignal:w.snowSignal,rainSignal:w.rainSignal,snowLowIn:w.snowLowIn,snowHighIn:w.snowHighIn,generatedAt:w.generatedAt||null,outlook:w.outlook||null};
}
function surfaceHeadline(s){
  if(!s)return null;
  return {
    observedSnow:s.observedSnow?{available:!!s.observedSnow.available,largest48hInches:Number.isFinite(s.observedSnow.largest48hInches)?s.observedSnow.largest48hInches:null,largest168hInches:Number.isFinite(s.observedSnow.largest168hInches)?s.observedSnow.largest168hInches:null,latestAt:s.observedSnow.latestAt||null}:null,
    recentWeather:s.recentWeather?{available:!!s.recentWeather.available,thawRisk:s.recentWeather.thawRisk||'UNKNOWN',rainObserved:!!s.recentWeather.rainObserved,maxTempF:Number.isFinite(s.recentWeather.maxTempF)?s.recentWeather.maxTempF:null,latestAt:s.recentWeather.latestAt||null}:null
  };
}

async function buildLegacyCorridor({region,season,closures,closuresOk,lib}){
  const {fetchDnrCorridor,fetchClub,fetchWeather}=lib.sources;
  const {featureLatitude,corridorSection,closureForSegment,scoreSegment,routeDecision,confidence,rankRideWindows}=lib.engine;
  const {interpretClubReport}=lib.harness;
  const [dnrR,grayR,gayR,weatherR,surfaceR]=await Promise.allSettled([fetchDnrCorridor(),fetchClub('grayling'),fetchClub('gaylord'),fetchWeather(),lib.surface.fetchSurfaceEvidenceFor(region)]);
  if(dnrR.status==='rejected')throw dnrR.reason;
  const dnr=dnrR.value;
  const gray=grayR.status==='fulfilled'?grayR.value:null,gay=gayR.status==='fulfilled'?gayR.value:null,weather=weatherR.status==='fulfilled'?weatherR.value:{};
  const surfaceEvidence=surfaceR.status==='fulfilled'?surfaceR.value:{observedSnow:{available:false,error:String(surfaceR.reason)},recentWeather:{available:false,thawRisk:'UNKNOWN',error:String(surfaceR.reason)}};
  for(const r of [gray,gay])if(r){r.reportedAt=reportDate(r.reportedRaw);r.lastGroomedAt=reportDate(r.lastGroomedRaw);r.freshness=lib.engine.freshness(r.reportedAt,'report');r.groomingFreshness=lib.engine.freshness(r.lastGroomedAt,'grooming');r.hazards=reportHazards(r.reportText);}
  const features=(dnr.features||[]).filter(f=>f?.geometry);
  const matchedClosures=[];
  const segments=features.slice(0,300).map((f,i)=>{
    const p=f.properties||{},lat=featureLatitude(f.geometry),section=corridorSection(lat);
    const report=section==='gaylord'||section==='waters'?gay:gray;
    const wx=section==='gaylord'||section==='waters'?weather?.gaylord:weather?.grayling;
    const base={id:p.Unique_ID||p.GlobalID||`seg-${i+1}`,section,latitude:lat,trailNetwork:p.Trail_Netw||p.TrailNetwork||p.TrailNamePrimary||null,groomingSponsor:p.Groom_Spon||p.TrailGrooming||null,groomType:p.TrailGroomType||null,officialStatus:p.OpenClosedStatusSnowmobile||null,sourceStatusField:p.Status||p.TrailApprovalStatus||null,surface:p.Surface||p.SurfaceType||null,onRoad:p.On_Road||p.TrailOnRoad||null,miles:Number(p.Miles??p.SegmentLengthMiles)||null,comments:p.Comments||p.PublicComments||null,county:p.County||null,geometry:f.geometry};
    const verifiedClosure=closuresOk?closureForSegment(base,closures):null;
    if(verifiedClosure&&!matchedClosures.includes(verifiedClosure))matchedClosures.push(verifiedClosure);
    return {...base,...scoreSegment(base,{clubReport:report,weather:wx,season,verifiedClosure,surfaceEvidence})};
  });
  const route=routeDecision(segments,{season,closureLayerVerified:closuresOk});
  const sectionOrder=['grayling','frederic','waters','gaylord'];
  const sectionLabels={grayling:'Grayling',frederic:'Frederic',waters:'Waters',gaylord:'Gaylord'};
  const sections=sectionOrder.map(key=>{const ss=segments.filter(s=>s.section===key);const d=routeDecision(ss,{season,closureLayerVerified:closuresOk});return {key,label:sectionLabels[key],segmentCount:ss.length,...d};});
  const timing=rankRideWindows(weather,season);
  const grooming=groomingSummary([gray,gay].filter(Boolean));
  const trailEdited=newestIso(features.map(f=>f?.properties?.last_edited_date||f?.properties?.EditDate));
  const closureEdited=newestIso(closures.map(f=>f?.properties?.last_edite||f?.properties?.created_da));
  const newestDatedSource=newestIso([gray?.reportedAt,gay?.reportedAt,weather?.grayling?.generatedAt,weather?.gaylord?.generatedAt,trailEdited,closureEdited,surfaceEvidence?.observedSnow?.latestAt,surfaceEvidence?.recentWeather?.latestAt]);
  const decisionFeedCount=[features.length>0,closuresOk,gray&&!gray.error,gay&&!gay.error,weatherR.status==='fulfilled'&&(!weather?.grayling?.error||!weather?.gaylord?.error)].filter(Boolean).length;
  const contextFeedCount=[surfaceEvidence?.observedSnow?.available,surfaceEvidence?.recentWeather?.available,true].filter(Boolean).length;
  const sourceSummary={decisionFeedCount,contextFeedCount,newestDatedSource,trailEdited,closureEdited,label:`${decisionFeedCount} decision feed${decisionFeedCount===1?'':'s'} + ${contextFeedCount} context feed${contextFeedCount===1?'':'s'}`};
  const coverage=features.length?Math.min(1,segments.length/features.length):0;
  const contradictions=[];
  for(const [area,r] of [['Grayling',gray],['Gaylord',gay]]){
    if(r?.condition&&r?.freshness?.state&&!['STALE','UNKNOWN'].includes(r.freshness.state)&&r?.groomingFreshness?.state==='STALE')contradictions.push({type:'STALE_GROOMING_FIELD',area,severity:'medium',message:`${area} has a current/recent condition report beside a stale structured "last groomed" field. The stale grooming date is not averaged into current grooming evidence.`});
  }
  const closedSegments=segments.filter(s=>s?.veto||s?.band==='CLOSED');
  if(closedSegments.length){
    for(const [area,r] of [['Grayling',gray],['Gaylord',gay]])if(r?.condition&&/good|excellent/i.test(r.condition))contradictions.push({type:'OFFICIAL_CLOSURE_OVERRIDES_FAVORABLE_CLUB_CONDITION',area,severity:'high',message:`A favorable ${area} club condition cannot override a matched official DNR closure on a required corridor segment.`});
  }
  const jevPairs=(await Promise.all([['grayling',gray],['gaylord',gay]].filter(([,r])=>r?.reportText).map(async([key,r])=>[key,await interpretClubReport({text:r.reportText,source:r.name,structuredCondition:r.condition})])));
  const jevReports=Object.fromEntries(jevPairs);
  for(const [key,r] of [['grayling',gray],['gaylord',gay]]){
    const interpreted=jevReports[key],structured=conditionBand(r?.condition);
    if(interpreted?.accepted&&interpreted.condition&&structured&&interpreted.condition!==structured)contradictions.push({type:'JEV_STRUCTURED_CONDITION_MISMATCH',area:key==='grayling'?'Grayling':'Gaylord',severity:'low',message:`JEV read the narrative as ${interpreted.condition}, while the club's structured condition field is ${structured}. The structured club field remains authoritative; JEV does not alter the score.`});
  }
  const conflicts=contradictions.length;
  const conf=confidence({officialFresh:true,closureLayerVerified:closuresOk,clubReports:[gray,gay].filter(Boolean),weatherFresh:weatherR.status==='fulfilled',segmentCoverage:coverage,conflicts,surfaceEvidence});
  return {
    key:region.key,label:region.label,shortLabel:region.shortLabel,hubTown:region.hubTown,hubLat:region.hubLat,hubLon:region.hubLon,description:region.description,mapCenter:region.mapCenter,legacyCorridor:true,cameraId:region.cameraId||null,
    route:{...route,confidence:conf},trailSource:{provider:dnr.provider||'Michigan DNR',fallbackReason:dnr.primaryError||null},sections,timing,grooming,sourceSummary,contradictions,surfaceEvidence,
    segments:segments.map(trimSegment),segmentCount:features.length,scoredGeometry:scoredGeometryFrom(segments),bbox:bboxFromFeatures(features),closures:{verified:closuresOk,total:closures.length,matched:trimClosures(matchedClosures)},reports:{grayling:gray,gaylord:gay},weather,jev:jevReports
  };
}

async function buildFlatRegion({region,season,closures,closuresOk,lib}){
  const {fetchDnrTrailsByCounty,fetchWeatherFor}=lib.sources;
  const {featureLatitude,closureForSegment,scoreSegment,routeDecision,confidence,rankRideWindows}=lib.engine;
  const [dnrR,weatherR,surfaceR]=await Promise.allSettled([fetchDnrTrailsByCounty(region.counties),fetchWeatherFor(region.hubLat,region.hubLon),lib.surface.fetchSurfaceEvidenceFor(region)]);
  // A geometry outage must not discard independently fetched snow/weather context.
  // Empty geometry cannot verify a route or manufacture a riding score.
  const trailError=dnrR.status==='rejected'?String(dnrR.reason?.message||dnrR.reason):null;
  const dnr=dnrR.status==='fulfilled'?dnrR.value:{features:[]};
  const weather=weatherR.status==='fulfilled'?weatherR.value:{error:String(weatherR.reason)};
  const surfaceEvidence=surfaceR.status==='fulfilled'?surfaceR.value:{observedSnow:{available:false,error:String(surfaceR.reason)},recentWeather:{available:false,thawRisk:'UNKNOWN',error:String(surfaceR.reason)}};
  const features=(dnr.features||[]).filter(f=>f?.geometry);
  const matchedClosures=[];
  const segments=features.slice(0,900).map((f,i)=>{
    const p=f.properties||{},lat=featureLatitude(f.geometry);
    const base={id:p.Unique_ID||p.GlobalID||`seg-${region.key}-${i+1}`,section:region.key,latitude:lat,trailNetwork:p.Trail_Netw||p.TrailNetwork||p.TrailNamePrimary||null,groomingSponsor:p.Groom_Spon||p.TrailGrooming||null,groomType:p.TrailGroomType||null,officialStatus:p.OpenClosedStatusSnowmobile||null,sourceStatusField:p.Status||p.TrailApprovalStatus||null,surface:p.Surface||p.SurfaceType||null,onRoad:p.On_Road||p.TrailOnRoad||null,miles:Number(p.Miles??p.SegmentLengthMiles)||null,comments:p.Comments||p.PublicComments||null,county:p.County||null,geometry:f.geometry};
    const verifiedClosure=closuresOk?closureForSegment(base,closures):null;
    if(verifiedClosure&&!matchedClosures.includes(verifiedClosure))matchedClosures.push(verifiedClosure);
    return {...base,...scoreSegment(base,{clubReport:null,weather:!weather.error?weather:null,season,verifiedClosure,surfaceEvidence})};
  });
  const route=trailError?{score:null,band:season?'UNKNOWN':'OFF_SEASON',routeState:'UNVERIFIED',legalVerification:'UNVERIFIED',critical:null}:routeDecision(segments,{season,closureLayerVerified:closuresOk});
  const timing=rankRideWindows({[region.key]:weather},season);
  const trailEdited=newestIso(features.map(f=>f?.properties?.last_edited_date||f?.properties?.EditDate));
  const closureEdited=newestIso(closures.map(f=>f?.properties?.last_edite||f?.properties?.created_da));
  const newestDatedSource=newestIso([weather?.generatedAt,trailEdited,closureEdited,surfaceEvidence?.observedSnow?.latestAt,surfaceEvidence?.recentWeather?.latestAt]);
  const decisionFeedCount=[features.length>0,closuresOk,weatherR.status==='fulfilled'&&!weather?.error].filter(Boolean).length;
  const contextFeedCount=[surfaceEvidence?.observedSnow?.available,surfaceEvidence?.recentWeather?.available,true].filter(Boolean).length;
  const sourceSummary={decisionFeedCount,contextFeedCount,newestDatedSource,trailEdited,closureEdited,label:`${decisionFeedCount} decision feed${decisionFeedCount===1?'':'s'} + ${contextFeedCount} context feed${contextFeedCount===1?'':'s'}`};
  const coverage=features.length?Math.min(1,segments.length/features.length):0;
  const conf=confidence({officialFresh:true,closureLayerVerified:closuresOk,clubReports:[],weatherFresh:weatherR.status==='fulfilled'&&!weather?.error,segmentCoverage:coverage,conflicts:0,surfaceEvidence});
  const worst=[...segments].filter(s=>Number.isFinite(s.score)).sort((a,b)=>a.score-b.score)[0]||null;
  return {
    key:region.key,label:region.label,shortLabel:region.shortLabel,hubTown:region.hubTown,hubLat:region.hubLat,hubLon:region.hubLon,description:region.description,mapCenter:region.mapCenter,legacyCorridor:false,counties:region.counties,error:trailError,
    route:{...route,confidence:trailError?0:conf},trailSource:{provider:dnr.provider||'Michigan DNR',fallbackReason:trailError},timing,grooming:{state:'UNKNOWN',label:'No verified route-wide grooming report; dated local club sources are listed below',known:0,recent:0},sourceSummary,contradictions:[],surfaceEvidence,
    segments:segments.map(trimSegment),segmentCount:features.length,worstSegment:worst?trimSegment(worst):null,scoredGeometry:scoredGeometryFrom(segments),bbox:bboxFromFeatures(features),closures:{verified:closuresOk,total:closures.length,matched:trimClosures(matchedClosures)},weather,reports:null,jev:null
  };
}

export async function loadLib(){
  const [sources,engine,harness,regionsMod,surface]=await Promise.all([import('./sources.mjs'),import('./engine.mjs'),import('./harness.mjs'),import('./regions.mjs'),import('./surface-evidence.mjs')]);
  return {sources,engine,harness,surface,REGIONS:regionsMod.REGIONS,OUT_OF_SCOPE_NOTE:regionsMod.OUT_OF_SCOPE_NOTE};
}
export async function loadClosures(sources){
  try{const json=await sources.fetchDnrClosures();return {ok:true,features:json.features||[]};}
  catch(error){return {ok:false,features:[],error:String(error?.message||error)};}
}
export async function buildRegion(region,ctx){
  const built=region.legacyCorridor?await buildLegacyCorridor({region,...ctx}).catch((error)=>({key:region.key,label:region.label,shortLabel:region.shortLabel,hubTown:region.hubTown,hubLat:region.hubLat,hubLon:region.hubLon,description:region.description,mapCenter:region.mapCenter,legacyCorridor:true,error:String(error?.message||error)})):await buildFlatRegion({region,...ctx});
  return {...built,routeJunctions:routeJunctions(built.scoredGeometry),planning:planningFor(region.key)};
}
// A closure vetoes the matched segments. The regional summary has no selected
// itinerary, so expose affected networks without assigning status to all routes.
export function restrictionSummary(built){
  const segments=built.segments;
  if(built.error||!Array.isArray(segments)||!segments.length)return null;
  const flagged=segments.filter(s=>s?.veto||s?.band==='CLOSED');
  const trails=[...new Set(flagged.map(s=>String(s.trailNetwork||'').trim()).filter(Boolean))];
  return {matchedSegments:flagged.length,checkedSegments:segments.length,
    complete:segments.length===built.segmentCount&&segments.every(s=>typeof s?.band==='string'),trails:trails.sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))};
}
export function regionSummary(built){
  return {
    key:built.key,label:built.label,shortLabel:built.shortLabel,hubTown:built.hubTown,hubLat:built.hubLat,hubLon:built.hubLon,description:built.description,mapCenter:built.mapCenter,legacyCorridor:!!built.legacyCorridor,error:built.error||null,
    route:built.route?{score:built.route.score,band:built.route.band,routeState:built.route.routeState,confidence:built.route.confidence,legalVerification:built.route.legalVerification,critical:built.route.critical?{trailNetwork:built.route.critical.trailNetwork,band:built.route.critical.band,reasons:built.route.critical.reasons}:null}:null,
    planning:built.planning,restrictions:restrictionSummary(built),
    reports:Object.values(built.reports||{}).filter(Boolean).map(r=>({name:r.name,url:r.url,condition:r.condition||null,reportedAt:r.reportedAt||null,freshness:r.freshness?.state||'UNKNOWN',lastGroomedAt:r.lastGroomedAt||null,groomingFreshness:r.groomingFreshness?.state||'UNKNOWN'})),
    segmentCount:built.segmentCount||0,grooming:built.grooming?{state:built.grooming.state,label:built.grooming.label}:null,weather:weatherHeadline(built.legacyCorridor?built.weather?.grayling:built.weather),surfaceEvidence:surfaceHeadline(built.surfaceEvidence),hasClubEvidence:!!built.reports,hasCamera:!!built.cameraId
  };
}

export const REGION_CACHE=new Map();
export const REGION_CACHE_MS=300000;

const SOURCES_BLOCK=(built)=>[
  {name:'Michigan DNR designated snowmobile trails',url:'https://www.michigan.gov/dnr/things-to-do/snowmobiling/where',authority:'official designated-trail geometry and attributes, statewide'},
  {name:'Michigan DNR temporary trail closures',url:'https://www.michigan.gov/dnr/about/newsroom/closures',authority:'official current closure/detour evidence, statewide'},
  ...(built.reports?[{name:'MISORVA trail reports',url:'https://misorva.org/trail-report/',authority:'club/operator condition evidence; DNR does not control timeliness or accuracy'}]:[]),
  {name:'NWS Local Storm Reports',url:'https://mesonet.agron.iastate.edu/lsr/',authority:'official NWS-received snowfall reports with report time, place and source; durations vary'},
  {name:'National Weather Service station observations',url:'https://api.weather.gov/',authority:'recent observed temperature and precipitation context near the region hub'},
  {name:'NOAA / NOHRSC snow analysis',url:'https://mapservices.weather.noaa.gov/raster/rest/services/snow/NOHRSC_Snow_Analysis/MapServer',authority:'regional analyzed snow depth; context only, not trail base'},
  {name:'National Weather Service',url:'https://weather.gov/',authority:'weather forecast'}
];
const TRUTH_BOUNDARY={naturalSnowIsTrailBase:false,observedSnowfallIsTrailBase:false,nohrscSnowDepthIsTrailBase:false,forecastSnowIsAccumulatedSnow:false,forecastSnowCanUpgradeCurrentTrailScore:false,currentSurfaceReportRequiredForRideQuality:true,openDoesNotMeanGood:true,missingClosureIsNotConfirmedOpen:true,statusFieldDoesNotSetLegalState:true,explicitSnowmobileOpenClosedStatusIsAuthoritative:true,jevCannotSetLegalStatus:true};

export async function computeRegionDetail(regionKey){
  const now=new Date();
  const cacheKey=regionKey||'__statewide__';
  const cached=REGION_CACHE.get(cacheKey);
  if(cached&&Date.now()-cached.savedAt<REGION_CACHE_MS)return {ok:true,payload:{...cached.payload,operational:{...cached.payload.operational,dataState:'cached-fresh'}}};
  const {sources,engine,harness,surface,REGIONS}=await loadLib();
  const region=REGIONS.find((r)=>r.key===regionKey);
  if(!region)return {ok:false,status:404,body:{error:'Unknown region',knownRegions:REGIONS.map((r)=>r.key)}};
  const lib={sources,engine,harness,surface};
  const season=engine.isSnowmobileSeason(now);
  const closuresR=await loadClosures(sources);
  const closures=closuresR.features,closuresOk=closuresR.ok;
  const built=await buildRegion(region,{season,closures,closuresOk,lib});
  const payload={generatedAt:now.toISOString(),season:{active:season,officialWindow:'Dec. 1–Mar. 31'},region:built,sources:SOURCES_BLOCK(built),truthBoundary:TRUTH_BOUNDARY,
    operational:{dataState:'fresh',sourceFailures:{closures:closuresOk?null:closuresR.error},modelBoundary:'A ride-quality score requires current local trail-surface evidence. Official legal status, observed snowfall, NOHRSC snow depth and forecast weather can verify legality, context and deterioration risk, but cannot manufacture a positive trail-condition verdict. JEV is supplemental only and cannot invent facts, set legal status, alter geometry/timestamps or convert snow into trail base.'}
  };
  REGION_CACHE.set(cacheKey,{savedAt:Date.now(),payload});
  return {ok:true,payload};
}
