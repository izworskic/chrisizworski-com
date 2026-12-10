'use strict';
// NWS-only expansion outside Michigan. No Open-Meteo free API, no location
// inference from the request, no fabricated bathing-water observations.
const {bySlug,validLocation,officialNwsUrl,interpret,unavailable}=require('../lib/shorefeel/us-coast.js');
const {nearbyWater,verifyWaterPixel}=require('../lib/shorefeel/nearshore-noaa.js');
const HEADERS={'User-Agent':'ChrisIzworski-ShoreFeel/2.0 (https://chrisizworski.com/great-lakes-beaches/around-the-lakes/)',
  Accept:'application/geo+json, application/json'};
async function nws(url){
  const r=await fetch(url,{headers:HEADERS,signal:AbortSignal.timeout(4900)});
  if(!r.ok)throw new Error('NWS returned HTTP '+r.status);
  return r.json();
}
// The EPA shoreline line may lie on a marine forecast grid. When this happens,
// check only a few nearby offsets and require NWS itself to classify one as land.
// Each fallback is approximately 1.4 km from the mapped shoreline point.
async function landPointFor(beach,{read=nws,allowNearby=!!beach.epaId}={}){
 const p=beach.forecastReference;
 const pointUrl=q=>'https://api.weather.gov/points/'+q.lat.toFixed(4)+','+q.lon.toFixed(4);
 const choose=(point,reference)=>point?.properties?.type==='land'&&
   officialNwsUrl(point.properties.forecastHourly)?{point,reference}:null;
 let original=null;
 try{original=await read(pointUrl(p));}
 catch(error){
  // A mapped EPA line may be just outside NWS' /points land/marine domain.
  // Retry nearby only for a genuine 404, never on upstream rate limits or outages.
  if(!allowNearby||!/HTTP 404/.test(String(error?.message||'')))throw error;
 }
 const found=choose(original,p);
 if(found||!allowNearby)return found;
 const candidates=[
  {lat:p.lat+.014,lon:p.lon},{lat:p.lat-.014,lon:p.lon},
  {lat:p.lat,lon:p.lon+.020},{lat:p.lat,lon:p.lon-.020}
 ];
 const checked=await Promise.allSettled(candidates.map(q=>read(pointUrl(q))));
 for(let i=0;i<checked.length;i++){
  const answer=checked[i];
  if(answer.status!=='fulfilled')continue;
  const valid=choose(answer.value,candidates[i]);
  if(valid)return valid;
 }
 return null;
}
async function lookup(beach,now=new Date(),options={}){
  if(!validLocation(beach))return unavailable(beach,'No verified weather reference for this place.');
  try{
    // NOAA is optional and runs concurrently with the official NWS fetch.
    // A NOAA outage may not replace or invent the NWS air answer.
    const waterReader=options.nearbyWater||nearbyWater,waterVerifier=options.verifyWaterPixel||verifyWaterPixel;
    const waterPromise=options.includeWater===false?Promise.resolve(null):waterReader(beach,now).then(w=>waterVerifier(w,beach.lake,now));
    const selected=await landPointFor(beach,options);
    if(!selected)return unavailable(beach,'NWS could not confirm a land-area forecast sufficiently close to this shoreline.');
    const url=officialNwsUrl(selected.point.properties.forecastHourly);
    if(!url)return unavailable(beach,'No validated official NWS hourly forecast endpoint was provided.');
    const hourly=await (options.read||nws)(url);
    const answer=interpret(beach,selected.point,hourly,now,await waterPromise);
    answer.lake=beach.lake;
    if((beach.epaId||options.unified)&&answer.status==='forecast-based'){
      answer.reference={...selected.reference};
      if(beach.epaId)answer.epaRecord={beachId:beach.epaId,inventoryYear:2025};
      answer.scope+=' The NWS land forecast was checked at a point within about 2 km of the mapped beach location; this is not measured air on the sand.';
    }
    if(answer.status==='forecast-based'){
      if(options.unified)answer.gridUrl=url;
      if(options.includeWater!==false)answer.hours=require('../lib/shorefeel/visit-planner.js').attachHourEvidence(
        require('../lib/shorefeel/us-coast.js').forecastHours(hourly,now),beach,answer.shorelineRealFeel?.water,now);
    }
    return answer;
  }catch{return unavailable(beach,'The National Weather Service forecast could not be retrieved.');}
}
async function handler(req,res){
  // Data JSON endpoints must never be indexed as public landing pages.
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  // The map/detail July fixture is static and source-controlled; only preview/test requests may use it.
  // Production always falls through to the live NWS/ECCC/NOAA path, even if fixtureDate is supplied.
  if(req?.query?.fixtureDate==='2026-07-15T12:30:00Z'&&
     process.env.VERCEL_ENV!=='production'&&(process.env.VERCEL_ENV==='preview'||process.env.NODE_ENV==='test'))
    return require('../lib/shorefeel/july-fixture.js').handle(req,res);
  // Additive contract: legacy ?beach= remains unchanged.
  if(req?.query?.id!==undefined||req?.query?.ids!==undefined){
    const {handleUnified}=require('../lib/shorefeel/unified-conditions.js');
    return handleUnified(req,res,{usLookup:lookup,nwsRead:nws});
  }
  const raw=req?.query?.beach;
  if(typeof raw!=='string'||!bySlug.has(raw)){
    res.setHeader('Cache-Control','no-store');
    return res.status(400).json({error:'Choose a beach from the curated Great Lakes list.'});
  }
  const beach=bySlug.get(raw);
  const answer=await lookup(beach);
  res.setHeader('Cache-Control',answer.status==='forecast-based'
    ?'public, max-age=0, s-maxage=600, stale-while-revalidate=180':'no-store');
  return res.status(200).json({...answer,
    safetyAuthority:beach.safety.name,safetyUrl:beach.safety.url,
    officialParkUrl:beach.parkUrl,
    advisoryState:'not-integrated',
    advisoryExplanation:'Open the named official beach authority for the current sample, flags and closures. ShoreFeel has not checked those records.'
  });
}
module.exports=handler;
module.exports.lookup=lookup;
module.exports.nws=nws;
module.exports.landPointFor=landPointFor;
