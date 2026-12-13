import {closureForSegment,statusSaysClosed} from './engine.mjs';
import {normalizeOpenTrailFeature,normalizeRestrictionFeature} from './sources.mjs';

const DNR_BASE='https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer';
const NOTICE_URL='https://www.michigan.gov/dnr/about/newsroom/releases/2026/10/20/snowmobile-trail-over-agate-falls-in-ontonagon-county-to-be-closed-this-winter';
const MAP_URL='https://content.govdelivery.com/attachments/MIDNR/2026/10/19/file_attachments/3822823/Trail%20Reroute%20Map.jpg';
const WHERE_URL='https://www.michigan.gov/dnr/things-to-do/snowmobiling/where';
const DAY_MS=86400000;
export const ROUTE_BREAK_STALE_DAYS=14;

const CORRIDORS=[
  {id:'up8-agate-falls',regionKey:'keweenaw-copper-country',towns:['Bruce Crossing','Kenton'],county:'Ontonagon',trailName:'UP 8',label:'UP 8 — Agate Falls / Bruce Crossing–Kenton',description:'DNR identifies the affected UP 8 stretch between Bruce Crossing and Kenton while the Agate bridge is repaired.'},
  {id:'up107-ontonagon',regionKey:'keweenaw-copper-country',towns:['Bruce Crossing','Kenton'],county:'Ontonagon',trailName:'UP 107',label:'UP 107 — Ontonagon County'},
  {id:'up150-ontonagon',regionKey:'keweenaw-copper-country',towns:['Bruce Crossing','Kenton'],county:'Ontonagon',trailName:'UP 150',label:'UP 150 — Ontonagon County'},
  {id:'up3-ontonagon',regionKey:'keweenaw-copper-country',towns:['Bruce Crossing','Kenton'],county:'Ontonagon',trailName:'UP 3',label:'UP 3 — Ontonagon County'}
];

export function getRouteBreakOptions(region,town){
  const regionKey=String(region||'').trim();
  const townKey=String(town||'').trim().toLowerCase();
  return CORRIDORS.filter(c=>c.regionKey===regionKey&&c.towns.some(t=>t.toLowerCase()===townKey))
    .map(c=>({id:c.id,label:c.label,trailName:c.trailName,county:c.county}));
}

export function resolveRouteBreakCorridor(region,town,corridorId){
  const regionKey=String(region||'').trim();
  const townKey=String(town||'').trim().toLowerCase();
  return CORRIDORS.find(c=>c.id===String(corridorId||'').trim()&&c.regionKey===regionKey&&c.towns.some(t=>t.toLowerCase()===townKey))||null;
}

export function extractDnrSnowmobileReroute(comment=''){
  const text=String(comment||'').replace(/Snowombile/gi,'Snowmobile');
  const match=text.match(/snowmobile\s+trail\s+users?\s+can\s+(?:use|take)\s+(?:trails?\s+)?(.+?)\s+as\s+a\s+reroute/i);
  if(!match)return [];
  const trails=match[1].match(/\bUP\s*\d+\b/gi)||[];
  return [...new Set(trails.map(t=>t.toUpperCase().replace(/\s+/g,' ')))];
}

export function extractDnrCommentDates(comment=''){
  const matches=[...String(comment||'').matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)];
  if(!matches.length)return {firstDate:null,lastDate:null};
  const iso=m=>m[3]+'-'+String(m[1]).padStart(2,'0')+'-'+String(m[2]).padStart(2,'0');
  return {firstDate:iso(matches[0]),lastDate:iso(matches[matches.length-1])};
}

function sqlLiteral(value){return "'"+String(value).replace(/'/g,"''")+"'";}
async function queryLayer(layer,params,label){
  const url=DNR_BASE+'/'+layer+'/query?'+new URLSearchParams(params).toString();
  const response=await fetch(url,{headers:{'User-Agent':'chrisizworski.com Michigan snowmobile route-break check'},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error('Michigan DNR '+label+' query returned HTTP '+response.status);
  const json=await response.json();
  if(json&&json.error)throw new Error('Michigan DNR '+label+' query failed: '+String(json.error.message||'ArcGIS error'));
  if(!Array.isArray(json?.features))throw new Error('Michigan DNR '+label+' query returned no feature array');
  return {...json,sourceUrl:url};
}
function latestEdit(stats){
  const value=stats?.features?.[0]?.attributes?.latestEdit;
  return value==null||value===''?null:(Number.isFinite(Number(value))?Number(value):null);
}
function statParams(where){
  return {where,outStatistics:JSON.stringify([{statisticType:'max',onStatisticField:'last_edited_date',outStatisticFieldName:'latestEdit'}]),returnGeometry:'false',f:'json'};
}

export async function fetchRouteBreakEvidence(corridor){
  const trailWhere="Snowmobile='Snowmobile' AND SnowmobileName="+sqlLiteral(corridor.trailName)+" AND County="+sqlLiteral(corridor.county);
  const closureWhere="TrailNamePrimary="+sqlLiteral(corridor.trailName)+" AND County="+sqlLiteral(corridor.county);
  const trailFields='OBJECTID,GlobalID,TrailNamePrimary,SnowmobileName,County,OpenClosedStatusSnowmobile,PublicComments,last_edited_date';
  const closureFields='OBJECTID,GlobalID,DNRTrail,County,TrailUseCategory,TrailNamePrimary,PublicComments,OpenClosedStatusSnowmobile,SegmentLengthMiles,SurfaceType,TrailOnRoad,Snowmobile,SnowmobileName,Peninsula,created_date,last_edited_date';
  const trailParams={where:trailWhere,outFields:trailFields,returnGeometry:'true',outSR:'4326',f:'geojson'};
  const closureParams={where:closureWhere,outFields:closureFields,returnGeometry:'true',outSR:'4326',f:'geojson'};
  const closureStatsParams=statParams("County="+sqlLiteral(corridor.county));
  const trailStatsParams=statParams(trailWhere);
  const [trailJson,closureJson,closureStats,trailStats]=await Promise.all([
    queryLayer(15,trailParams,'designated trail'),
    queryLayer(0,closureParams,'temporary closure'),
    queryLayer(0,closureStatsParams,'closure freshness'),
    queryLayer(15,trailStatsParams,'trail freshness')
  ]);
  return {
    trailFeatures:trailJson.features.map(normalizeOpenTrailFeature),
    closureFeatures:closureJson.features.map(normalizeRestrictionFeature),
    closureQueryOk:true,
    closureLayerLatestEdit:latestEdit(closureStats),
    trailLayerLatestEdit:latestEdit(trailStats),
    sourceUrls:{
      trailLayer:DNR_BASE+'/15',
      closureLayer:DNR_BASE+'/0',
      notice:NOTICE_URL,
      map:MAP_URL,
      noticePublishedAt:'2026-10-20'
    }
  };
}

function sourceFreshness(label,timestamp,now){
  const raw=timestamp==null||timestamp===''?null:Number(timestamp);
  if(raw===null||!Number.isFinite(raw))return {label,lastEditedAt:null,ageDays:null,stale:true,state:'undated'};
  const ageMs=Math.max(0,now-raw);
  const ageDays=Math.round((ageMs/DAY_MS)*10)/10;
  const stale=ageMs>ROUTE_BREAK_STALE_DAYS*DAY_MS;
  return {label,lastEditedAt:new Date(raw).toISOString(),ageDays,stale,state:stale?'stale':'fresh'};
}
function sourcesFor(corridor,rerouteTrails=[]){
  const sources={wherePage:WHERE_URL,closureLayer:DNR_BASE+'/0',trailLayer:DNR_BASE+'/15'};
  if(corridor?.id==='up8-agate-falls')sources.notice=NOTICE_URL;
  if(corridor?.id==='up8-agate-falls'&&rerouteTrails.length)sources.map=MAP_URL;
  return sources;
}

function unverified({region,town,corridor,reason,generatedAt,freshness=[]}){
  return {
    verdict:'UNVERIFIED',
    label:'UNVERIFIED — NO CURRENT VERDICT',
    region:region||null,
    town:town||null,
    corridor:corridor?{id:corridor.id,label:corridor.label,trailName:corridor.trailName,county:corridor.county}:null,
    message:reason||'The DNR trail or closure evidence is unavailable. No closure conclusion is being made.',
    caveat:'Missing, failed, undated or stale DNR evidence is not treated as an absence of closures.',
    generatedAt,
    freshness:{thresholdDays:ROUTE_BREAK_STALE_DAYS,sources:freshness},
    sources:sourcesFor(corridor)
  };
}

export function evaluateRouteBreak({region,town,corridor,evidence,error,now=Date.now()}={}){
  const nowMs=now instanceof Date?now.getTime():Number(now);
  const generatedAt=new Date(nowMs).toISOString();
  if(!corridor)return unverified({region,town,reason:'This town and corridor do not yet have a verified DNR route-segment match. Choose a supported corridor or check the official DNR sources directly.',generatedAt});
  if(error)return unverified({region,town,corridor,reason:'The current DNR trail/closure query could not be verified: '+String(error),generatedAt});
  const trails=Array.isArray(evidence?.trailFeatures)?evidence.trailFeatures:[];
  const closures=Array.isArray(evidence?.closureFeatures)?evidence.closureFeatures:[];
  if(evidence?.closureQueryOk!==true)return unverified({region,town,corridor,reason:'The DNR temporary-closure query did not complete. No current route verdict is available.',generatedAt});
  if(!trails.length)return unverified({region,town,corridor,reason:'DNR returned no designated snowmobile trail segments for this corridor. The result is unverified, not closure-free.',generatedAt});
  if(trails.some(f=>!f?.geometry))return unverified({region,town,corridor,reason:'At least one DNR trail segment is missing geometry, so the corridor cannot be matched reliably.',generatedAt});

  const freshness=[
    sourceFreshness('DNR temporary-closure layer · '+corridor.county+' County',evidence.closureLayerLatestEdit,nowMs),
    sourceFreshness('DNR designated trail layer · '+corridor.trailName+' · '+corridor.county+' County',evidence.trailLayerLatestEdit,nowMs)
  ];
  const stale=freshness.filter(s=>s.stale);
  if(stale.length){
    const details=stale.map(s=>s.label+' '+(s.ageDays===null?'has no edit date':('was last edited '+s.ageDays+' days ago'))).join('; ');
    return unverified({region,town,corridor,reason:'DNR evidence is stale or undated: '+details+'. The internal freshness limit is '+ROUTE_BREAK_STALE_DAYS+' days, so this result is downgraded and no current verdict is issued.',generatedAt,freshness});
  }

  const matches=[];
  const closedTrailSegments=[];
  for(const feature of trails){
    const p=feature.properties||{};
    const segment={id:p.Unique_ID||p.GlobalID||'',trailNetwork:p.Trail_Netw||p.TrailNamePrimary||p.SnowmobileName||'',geometry:feature.geometry};
    const matched=closureForSegment(segment,closures);
    if(matched)matches.push({closure:matched,segment:feature});
    else if(statusSaysClosed(p.OpenClosedStatusSnowmobile))closedTrailSegments.push(feature);
  }
  const selected=matches[0]||null;
  const closedFeature=selected?selected.closure:(closedTrailSegments[0]||null);
  if(closedFeature){
    const p=closedFeature.properties||{};
    const recordEdit=p.last_edite||p.last_edited_date||p.EditDate||null;
    const recordFreshness=sourceFreshness('Matched DNR closure record',recordEdit,nowMs);
    if(recordFreshness.stale){
      const age=recordFreshness.ageDays===null?'has no edit date':('was last edited '+recordFreshness.ageDays+' days ago');
      return unverified({region,town,corridor,reason:'A DNR closure candidate was found, but its record '+age+'. The '+ROUTE_BREAK_STALE_DAYS+'-day freshness limit downgrades this to unverified.',generatedAt,freshness:freshness.concat(recordFreshness)});
    }
    const comments=p.PublicComm||p.PublicComments||p.Comments||'';
    const commentDates=extractDnrCommentDates(comments);
    const rerouteTrails=extractDnrSnowmobileReroute(comments);
    const matchedSegment=selected?.segment||closedTrailSegments[0]||null;
    const segmentProps=matchedSegment?.properties||{};
    return {
      verdict:'ROUTE_INTERRUPTED',
      label:'ROUTE INTERRUPTED BY OFFICIAL DNR CLOSURE',
      region:region||null,
      town:town||null,
      corridor:{id:corridor.id,label:corridor.label,trailName:corridor.trailName,county:corridor.county},
      message:'A current Michigan DNR closure record matches a designated '+corridor.trailName+' segment in '+corridor.county+' County. '+(corridor.description||'The selected DNR corridor is interrupted by the matched closed segment.'),
      caveat:'This is a closure check only; it does not assess grooming, snow cover, or ride safety.',
      generatedAt,
      evidence:{
        status:p.OpenClosed||p.OpenClosedStatusSnowmobile||segmentProps.OpenClosedStatusSnowmobile||'Temporarily closed',
        recordLastEditedAt:recordFreshness.lastEditedAt,
        recordAgeDays:recordFreshness.ageDays,
        noticeDates:commentDates,
        noticePublishedAt:'2026-10-20',
        commentText:comments,
        matchedSegmentId:segmentProps.GlobalID||segmentProps.Unique_ID||null,
        routeSegmentCount:trails.length,
        closureCandidateCount:closures.length
      },
      detour:rerouteTrails.length?{trails:rerouteTrails,source:'DNR temporary-closure record'}:null,
      freshness:{thresholdDays:ROUTE_BREAK_STALE_DAYS,sources:freshness.concat(recordFreshness)},
      sources:sourcesFor(corridor,rerouteTrails)
    };
  }

  return {
    verdict:'NO_LISTED_CLOSURE',
    label:'NO LISTED CLOSURE ON THIS CORRIDOR',
    verdictStatement:'No listed closure does not mean open, groomed, or safe.',
    region:region||null,
    town:town||null,
    corridor:{id:corridor.id,label:corridor.label,trailName:corridor.trailName,county:corridor.county},
    message:'The current Michigan DNR temporary-closure query returned no matching closure for '+corridor.trailName+' in '+corridor.county+' County.',
    caveat:'This result does not verify trail opening, grooming, snow cover, or riding safety.',
    generatedAt,
    evidence:{routeSegmentCount:trails.length,closureCandidateCount:closures.length,matchedClosureCount:0},
    detour:null,
    freshness:{thresholdDays:ROUTE_BREAK_STALE_DAYS,sources:freshness},
    sources:sourcesFor(corridor)
  };
}

export async function runRouteBreakCheck({region,town,corridorId,now=Date.now()}={}){
  const corridor=resolveRouteBreakCorridor(region,town,corridorId);
  if(!corridor)return evaluateRouteBreak({region,town,corridor:null,now});
  try{
    const evidence=await fetchRouteBreakEvidence(corridor);
    return evaluateRouteBreak({region,town,corridor,evidence,now});
  }catch(error){
    return evaluateRouteBreak({region,town,corridor,error:error?.message||String(error),now});
  }
}
