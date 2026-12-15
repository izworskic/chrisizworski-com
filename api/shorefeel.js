'use strict';
// Shared free NOAA lakewide analysis + NOAA satellite grid pixels + NDBC buoys + NWS shoreline weather.
// No paid API, cron, Redis, geographic interpolation, or AI-generated weather judgments.
const {LAKES,DESTINATIONS,SOURCE,parseGLSEA,parseGLSEACsv,parseLongTermAverage,parseGLSEAGridCsv,lakeSeries,parseNDBC,waterEvidence,weatherPeriods,nowPeriod,comfort,bestWeatherWindow}=require('../lib/shorefeel/engine.js');
const BF=require('../lib/shorefeel/beach-forecast.js');
const {decisionWindow}=require('../lib/shorefeel/decision-window.js');
const {beachFeel}=require('../lib/shorefeel/beach-feel.js');
const {INLAND_BAY_COUNTY,marineAirFromNDBC,scenario}=require('../lib/shorefeel/physics.js');
const {forecastWindTurn}=require('../lib/shorefeel/wind-turn.js');
const {pairedHourlyAir}=require('../lib/shorefeel/paired-hourly.js');
const BACKTEST=require('../data/shorefeel/backtest-2026-10.json');
const {observations:NOAA_SNAPSHOT}=require('../data/shorefeel/last-verified-noaa-glsea.json');
const JULY_RESEARCH=require('../research/shorefeel/noaa/2026-07-15-12z.json');
const JULY_FIXTURE_DATE='2026-07-15T12:30:00Z';
function fixtureEnabled(){
  return process.env.VERCEL_ENV!=='production'&&
    (process.env.VERCEL_ENV==='preview'||process.env.NODE_ENV==='test');
}
function julyFixturePayload(req){
  if(!fixtureEnabled()||req?.query?.fixtureDate!==JULY_FIXTURE_DATE||
     req?.query?.place!=='saginaw-bay'||req?.query?.lake!=='huron')return null;
  return {
    product:'ShoreFeel',generatedAt:JULY_FIXTURE_DATE,lake:'huron',place:'saginaw-bay',
    fixture:{
      dateTime:JULY_FIXTURE_DATE,kind:'historical-research',synthetic:false,
      sourceDate:'2026-07-15',publicationAuthorized:false,
      notice:'Historical NOAA model-grid research only. Not intended for publication as a beach forecast. Values describe ambient forecast-area conditions, are not beach measurements, and are not corrected for beach conditions.'
    },
    research:JULY_RESEARCH
  };
}
function requestNow(req){
  const fixture=fixtureEnabled()&&req?.query?.fixtureDate===JULY_FIXTURE_DATE&&
    req?.query?.place==='saginaw-bay'&&req?.query?.lake==='huron';
  return fixture?new Date(JULY_FIXTURE_DATE):new Date();
}
const GLSEA_CSV='https://apps.glerl.noaa.gov/erddap/tabledap/glsea_avgtemps_3.csv?Year%2CDay%2CSup%2CMich%2CHuron%2CErie%2COnt&Year%3E%3D2026';
const LT_AVG='https://apps.glerl.noaa.gov/erddap/tabledap/glerlLTAvgTemp.csv?lake%2CdayOfYear%2Ctemperature&dayOfYear=';
const GRID={dataset:'GLSEA_ACSPO_GCS',graph:'https://apps.glerl.noaa.gov/erddap/griddap/GLSEA_ACSPO_GCS.graph',
  source:'NOAA GLSEA ACSPO daily analyzed surface-temperature product (about 1.4 km pixels); analysis date is not per-pixel acquisition time'};
// One small box per destination covering all of its cells, last four daily grids.
// ERDDAP's [last-3:1:last] is an INDEX range (four days); [(last-3)] would be seconds.
function gridUrl(place){
  const lats=place.cells.map(c=>c.lat),lons=place.cells.map(c=>c.lon);
  const pad=0.045;
  const lo=n=>(Math.min(...n)-pad).toFixed(3),hi=n=>(Math.max(...n)+pad).toFixed(3);
  return 'https://apps.glerl.noaa.gov/erddap/griddap/GLSEA_ACSPO_GCS.csv?sst[last-3:1:last][('+lo(lats)+'):('+hi(lats)+')][('+lo(lons)+'):('+hi(lons)+')]';
}

/* Saginaw Bay spans two distinct shoreline sectors. A combined bounding box was
 * much larger than either sample. Query two small NOAA boxes in parallel so one
 * unavailable sector does not discard a valid observation from the other. The
 * existing Lake Michigan requests retain their original behavior. */
async function gridCellsFor(place,now){
  if(!place.primaryCell){
    return parseGLSEAGridCsv(await textResponse(gridUrl(place),4500),place.cells,now);
  }
  const replies=await Promise.allSettled(place.cells.map(c=>textResponse(gridUrl({cells:[c]}),4500)));
  return Object.fromEntries(place.cells.map((c,i)=>[
    c.key,replies[i].status==='fulfilled'?parseGLSEAGridCsv(replies[i].value,[c],now)[c.key]:null
  ]));
}

const HEADERS={'User-Agent':'ChrisIzworski-ShoreFeel/1.1 (https://chrisizworski.com/great-lakes-water-temperature/)',Accept:'text/plain, text/csv, application/json'};
async function textResponse(url,ms=4000){
  const r=await fetch(url,{headers:HEADERS,signal:AbortSignal.timeout(ms)});
  if(!r.ok){const e=new Error('upstream status '+r.status);e.status=r.status;throw e;}
  return r.text();
}
async function jsonResponse(url,ms=3600){
  const r=await fetch(url,{headers:{...HEADERS,Accept:'application/geo+json, application/json'},signal:AbortSignal.timeout(ms)});
  if(!r.ok)throw new Error('weather source status '+r.status);
  return r.json();
}
async function weatherFor(place,now=new Date()){
  const point=await jsonResponse('https://api.weather.gov/points/'+place.lat.toFixed(4)+','+place.lon.toFixed(4));
  // Never silently use a marine forecast for a beach-air or inland reference.
  if(place.expectType&&point?.properties?.type!==place.expectType)
    throw new Error('NWS area forecast is not verified as land at the requested point');
  const href=point?.properties?.forecastHourly;
  if(typeof href!=='string'||!href.startsWith('https://api.weather.gov/'))throw new Error('missing official hourly forecast');
  const response=await jsonResponse(href);
  // Match the existing US regional ShoreFeel NWS issuance policy. Retrieval
  // time and valid forecast hours do not establish when a forecast was issued.
  const issueMs=Date.parse(response?.properties?.updateTime||'');
  const age=now.getTime()-issueMs;
  if(!Number.isFinite(age)||age>18*3600000||age< -3600000)
    throw new Error('NWS hourly forecast issue time is missing or stale');
  const props=point?.properties||{};
  const grid=typeof props.gridId==='string'&&Number.isInteger(props.gridX)&&Number.isInteger(props.gridY)
    ?{office:props.gridId,x:props.gridX,y:props.gridY,resolutionKm:2.5}
    :null;
  return {periods:weatherPeriods(response?.properties?.periods||[]),grid,issuedAt:new Date(issueMs).toISOString()};
}

/* Beach-water forecast: measured level (satellite pixel / buoy) + NOAA lake-model change.
   Every model read is isolated: any failure leaves that part null and the page says so. */
async function modelBox(cycle,hour,box,ms=3200){
  return BF.parseBox(await textResponse(cycle.url(hour)+BF.boxQuery(box),ms),box);
}
let modelDownUntil=0;
/* The forecast never holds the page hostage: it gets a fixed time budget, then the page ships without it. */
function withinBudget(promise,ms,fallback){
  let timer;
  return Promise.race([promise,new Promise(res=>{timer=setTimeout(()=>res(fallback),ms);})]).finally(()=>clearTimeout(timer));
}
async function buildBeachForecast(placeKey,cells,now){
  const beaches=BF.BEACHES[placeKey]||[];
  if(!beaches.length)return null;
  const box=BF.boxFor(beaches.flatMap(b=>[b.cell,b.ref]));
  const hoursSince=(cycle,t)=>Math.round((t.getTime()-cycle.time.getTime())/3600000);
  // Newest model cycle that has actually been published. Probe the candidates in parallel:
  // NOAA's model server can take 10 s to fail, and a sequential probe once cost ~7.5 s per request.
  if(Date.now()<modelDownUntil)return {status:'unavailable',reason:'NOAA lake model server not responding (checked within the last 10 minutes)'};
  const cands=BF.cycleCandidates(now,3);
  const probes=await Promise.allSettled(cands.map(c=>modelBox(c,hoursSince(c,now),box,2500)));
  let cycle=null,nowGrid=null;
  for(let k=0;k<cands.length;k++){const p=probes[k];if(p.status==='fulfilled'&&Object.keys(p.value).length){cycle=cands[k];nowGrid=p.value;break;}}
  if(!cycle){modelDownUntil=Date.now()+10*60000;return {status:'unavailable',reason:'NOAA lake model server not responding'};}
  const targets=BF.LEADS.map(lead=>({leadH:lead,when:new Date(now.getTime()+lead*3600000)}));
  const leadGrids=await Promise.allSettled(targets.map(t=>t.leadH===0?Promise.resolve(nowGrid):modelBox(cycle,hoursSince(cycle,t.when),box)));
  const leads=targets.map((t,k)=>({leadH:t.leadH,startsAt:new Date(cycle.time.getTime()+hoursSince(cycle,t.when)*3600000).toISOString(),
    grid:leadGrids[k].status==='fulfilled'?leadGrids[k].value:null})).filter(l=>l.grid&&Object.keys(l.grid).length);
  // GLSEA's daily analysis date is not a per-pixel acquisition timestamp; do not downscale it into hourly water observations.
  const refCache=new Map();
  const refFor=async iso=>{
    if(!refCache.has(iso)){
      refCache.set(iso,(async()=>{try{const c=BF.cycleFor(new Date(iso));return await modelBox(c,c.hour,box,3000);}catch{return null;}})());
    }
    return refCache.get(iso);
  };
  const out=[];
  for(const b of beaches){
    const m=cells?.[b.satKey];
    if(!m||!Number.isFinite(m.tempF))continue;
    const level={kind:'satellite',tempF:m.tempF,analysisAt:m.analysisAt,observationAt:null,observationTimeAvailable:false,
      timeSemantics:'GLSEA daily analysis reference time; per-pixel acquisition time unavailable'};
    const f=BF.beachForecast(b,level,await refFor(m.analysisAt),leads);
    if(f)out.push(f);
  }
  if(!out.length)return {status:'unavailable',reason:'No beach had both an eligible recent GLSEA analysis and a model reference',cycle:cycle.time.toISOString()};
  return {status:'available',cycle:cycle.time.toISOString(),beaches:out,
    source:{name:'NOAA Lake Michigan-Huron Operational Forecast System (LMHOFS)',url:'https://tidesandcurrents.noaa.gov/ofs/lmhofs/lmhofs.html'},
    method:'Daily analyzed NOAA satellite surface temperature plus the lake-model forecast change. GLSEA analysis date is not per-pixel acquisition time; absolute model temperature is not used because it ran about 3.8°F off buoys.',
    validation:{period:BACKTEST.period,n24h:BACKTEST.leadResults['24h'].n,
      errorNowF:BACKTEST.satelliteVsBuoyMAE_F,error24hF:BACKTEST.leadResults['24h'].persistencePlusModelChangeMAE_F,error48hF:BACKTEST.leadResults['48h'].persistencePlusModelChangeMAE_F,
      coolingWatch:{caughtRealDrops:BACKTEST.coolingWatch.caught,of:BACKTEST.coolingWatch.realDrops3F,precisionPct:BACKTEST.coolingWatch.precisionPct},
      caveats:BACKTEST.caveats},
    caveat:'A forecast of the water surface near the beach with an honest range, not a measurement and not swim safety. Shore-side thermometers have not yet been used to check it.'};
}
function dayOfYear(dateStr){
  const d=new Date(dateStr+'T00:00:00Z');
  return Math.floor((d-Date.UTC(d.getUTCFullYear(),0,0))/86400000);
}
module.exports=async function handler(req,res){
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Access-Control-Allow-Origin','https://chrisizworski.com');
  if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD');return res.status(405).json({error:'GET only'});}
  const placeKey=typeof req.query?.place==='string'?req.query.place:'';
  const requested=typeof req.query?.lake==='string'?req.query.lake:'michigan';
  if((placeKey&&!Object.hasOwn(DESTINATIONS,placeKey))||!Object.hasOwn(LAKES,requested)||placeKey&&DESTINATIONS[placeKey].lake!==requested){
    res.setHeader('Cache-Control','no-store');return res.status(400).json({error:'Unsupported lake or destination'});
  }
  if(req.method==='HEAD')return res.status(200).end();
  const historicalFixture=julyFixturePayload(req);
  if(historicalFixture){
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-ShoreFeel-Fixture-Date',JULY_FIXTURE_DATE);
    return res.status(200).json(historicalFixture);
  }
  const now=requestNow(req);
  res.setHeader('Cache-Control','public, s-maxage=900, stale-while-revalidate=86400');
  const place=DESTINATIONS[placeKey]||null;
  const [analysis,alternative,nearby,forecast,grid,inlandForecast,fixedMarine]=await Promise.allSettled([
    textResponse(SOURCE,4500),
    textResponse(GLSEA_CSV,4500),
    place?textResponse('https://www.ndbc.noaa.gov/data/realtime2/'+place.station+'.txt',3700):Promise.resolve(null),
    place?weatherFor(place.forecastReference||place,now):Promise.resolve(null),
    place?gridCellsFor(place,now):Promise.resolve(null),
    placeKey==='saginaw-bay'?weatherFor(INLAND_BAY_COUNTY,now):Promise.resolve(null),
    placeKey==='saginaw-bay'?textResponse('https://www.ndbc.noaa.gov/data/realtime2/SBLM4.txt',2600):Promise.resolve(null)
  ]);

  const primary=analysis.status==='fulfilled'?parseGLSEA(analysis.value,now):[];
  const secondary=alternative.status==='fulfilled'?parseGLSEACsv(alternative.value,now):[];
  const last=a=>a.at(-1)?.date||'';
  let rows=last(primary)>=last(secondary)?primary:secondary;
  let analysisMode=rows.length?'official-live':'unavailable';
  let analysisUrl=rows===secondary&&secondary.length?GLSEA_CSV:SOURCE;
  // NOAA publishes a dated value even when its endpoints temporarily block
  // our server. The bundled verified observation expires after 3 calendar days.
  const published=parseGLSEA(NOAA_SNAPSHOT.join('\n'),now);
  if(last(published)>last(rows)){
    rows=published;
    analysisMode='dated-official-fallback';
    analysisUrl=SOURCE;
  }
  const fresh=lakeSeries(rows,'michigan',now);
  if(analysisMode==='dated-official-fallback'&&fresh.status!=='recent'){
    rows=[];
    analysisMode='unavailable';
  }
  const lakes=Object.fromEntries(Object.keys(LAKES).map(l=>[l,lakeSeries(rows,l,now)]));

  // Destination water first: the beach forecast needs the satellite cells.
  const cells=place&&grid.status==='fulfilled'?grid.value:null;
  // Long-term normal and the beach forecast are independent; run them together.
  const latestDate=lakes[requested]?.latest?.date;
  const [ltRes,bfRes]=await Promise.allSettled([
    latestDate?textResponse(LT_AVG+dayOfYear(latestDate),3000):Promise.resolve(null),
    place?withinBudget(buildBeachForecast(placeKey,cells,now),3500,{status:'unavailable',reason:'NOAA lake model server too slow; forecast skipped so the page loads'}):Promise.resolve(null)
  ]);
  let normal=null;
  if(latestDate&&ltRes.status==='fulfilled'&&ltRes.value){
    const lt=parseLongTermAverage(ltRes.value);
    if(Number.isFinite(lt[requested])){
      normal={date:latestDate,tempF:lt[requested],deltaF:Math.round((lakes[requested].latest.tempF-lt[requested])*10)/10,
        source:'NOAA GLERL long-term daily average surface temperature',url:'https://apps.glerl.noaa.gov/erddap/tabledap/glerlLTAvgTemp.html'};
    }
  }
  const beachForecast=bfRes.status==='fulfilled'?bfRes.value:place?{status:'unavailable',reason:'forecast error'}:null;

  // Destination water: buoy (6 h) > nearest valid satellite pixel (3 days) > nothing.
  const buoyStatus=!place?null:nearby.status==='fulfilled'?'reporting':nearby.reason?.status===404?'offline':'unavailable';
  const nearest=place&&nearby.status==='fulfilled'?parseNDBC(nearby.value,now):null;
  const water=place?waterEvidence(place,nearest,cells):null;
  const periods=forecast.status==='fulfilled'?forecast.value?.periods||[]:[];
  const current=nowPeriod(periods,now);
  const shorelineFeel=placeKey==='saginaw-bay'
    ?beachFeel(current,water,place.beach,place.cells.find(c=>c.key==='inner-bay'),now)
    :null;
  // Reuse the NWS hourly forecast already fetched above; no new source call.
  const shoreWindTurn=placeKey==='saginaw-bay'
    ?forecastWindTurn(periods,{beach:place.beach,
       waterReference:place.cells.find(c=>c.key==='inner-bay'),water},now)
    :null;
  const shorelineHourlyComparison=placeKey==='saginaw-bay'
    ?pairedHourlyAir(periods,
       inlandForecast.status==='fulfilled'?inlandForecast.value?.periods||[]:[],
       forecast.status==='fulfilled'?forecast.value?.grid:null,
       inlandForecast.status==='fulfilled'?inlandForecast.value?.grid:null,now)
    :null;
  const seasonalMarineAir=placeKey==='saginaw-bay'&&nearby.status==='fulfilled'
    ?marineAirFromNDBC(nearby.value,now):null;
  const fixedStationAir=placeKey==='saginaw-bay'&&fixedMarine.status==='fulfilled'
    ?marineAirFromNDBC(fixedMarine.value,now,{stationId:'SBLM4',
      source:'NOAA NDBC Saginaw Bay Light #1 air temperature',
      location:'Fixed lighthouse station in mid Saginaw Bay, about 20 km from the park beach'})
    :null;
  const observedMarineAir=fixedStationAir||seasonalMarineAir;
  const inlandCurrent=placeKey==='saginaw-bay'&&inlandForecast.status==='fulfilled'
    ?nowPeriod(inlandForecast.value?.periods||[],now):null;
  const physicalScenarios=placeKey==='saginaw-bay'
    ?scenario({beachWeather:current,inlandWeather:inlandCurrent,water,
      beach:place.beach,waterReference:place.cells.find(c=>c.key==='inner-bay'),
      marineAir:observedMarineAir,
      shoreGrid:forecast.status==='fulfilled'?forecast.value?.grid:null,
      inlandGrid:inlandForecast.status==='fulfilled'?inlandForecast.value?.grid:null},now)
    :null;

  const satellite=place?{
    status:cells&&Object.values(cells).some(Boolean)?'recent':'unavailable',
    source:GRID.source,dataset:GRID.dataset,sourceUrl:GRID.graph,
    cells:place.cells.map(c=>({key:c.key,short:c.short,label:c.label,requestedLat:c.lat,requestedLon:c.lon,measurement:cells?.[c.key]||null})),
    caveat:'Daily satellite surface analysis for offshore pixels; not a thermometer at the beach. Shallow water on a sunny afternoon can run warmer.'
  }:null;
  const local=place?{
    name:place.name,waterBody:place.water,beach:place.beach.name,stationId:place.station,stationName:place.stationName,stationOwner:place.stationOwner,lat:place.stationLat,lon:place.stationLon,
    caveat:place.stationCaveat,measurement:nearest,
    measurementStatus:nearest?'recent':buoyStatus==='offline'?'offline':'unavailable',
    forecastStatus:periods.length?'available':'unavailable',periods
  }:null;
  const assessments=place?Object.fromEntries(['swim','family','paddle','relax'].map(a=>[a,comfort(a,water,current)])):null;
  const windows=place?Object.fromEntries(['swim','family','paddle','relax'].map(a=>[a,bestWeatherWindow(periods,a,now)])):null;
  const decisionWindows=place?Object.fromEntries(['swim','family','paddle','relax'].map(a=>[a,decisionWindow(periods,a,now,forecast.status==='fulfilled'?forecast.value?.issuedAt:null)])):null;
  return res.status(200).json({
    product:'ShoreFeel',generatedAt:now.toISOString(),
    source:{name:'NOAA GLERL GLSEA 3',url:analysisUrl,mode:analysisMode,method:'Daily analyzed surface product. NOAA documents a ±10-day input window, a ±2-day fallback when a bracketing pair is unavailable, and spatial/temporal fill. The analysis date is not a per-pixel satellite acquisition time.'},
    lake:requested,lakes,normal,beachForecast,
    water:water?{...water,beach:place.beach.name}:null,
    beachFeel:shorelineFeel,shorelinePhysics:physicalScenarios,
    windTurn:shoreWindTurn,
    hourlyAirComparison:shorelineHourlyComparison,
    local,regionalSatellite:satellite,weatherNow:current,assessments,
    weatherWindow:windows?.relax||null,weatherWindows:windows,decisionWindows,
    limitations:['Lakewide surface average is not a beach temperature and is never used as one.','A buoy reading represents its stated location and depth, not nearby sand or harbor water.','A satellite pixel is a daily offshore surface analysis, not a beach thermometer or time-stamped per-pixel acquisition. NOAA may use source imagery within ±10 days and fill missing pixels.','Daily water analysis cannot resolve sub-daily lake-breeze onset or arrival.','Comfort descriptions are qualitative and are not swim-safety determinations.'],
    links:{buoys:'/great-lakes-buoys/',beaches:'/great-lakes-beaches/'}
  });
};
module.exports.requestNow=requestNow;
module.exports.julyFixturePayload=julyFixturePayload;
module.exports.JULY_FIXTURE_DATE=JULY_FIXTURE_DATE;
