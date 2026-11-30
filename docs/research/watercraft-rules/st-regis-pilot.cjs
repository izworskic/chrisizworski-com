'use strict';
// St. Regis is the only entrance pilot. The MDT road log is historical evidence,
// not authority for current driveway access, current signage or operating hours.
const MDT='https://gis.mtmdt.us/server/rest/services/MDTGIS/State_Maintained_Routes/MapServer/2';
const FWP='https://fwp.mt.gov/conservation/aquatic-invasive-species/watercraft-inspection-stations';
const {closest}=require('./route-replay.cjs');
const {meters}=require('./reconcile.cjs');
function validateRampResponse(j,point){
 if(j.error||j.exceededTransferLimit===true||!Array.isArray(j.features)||j.features.length===0||j.features.length>100)throw Error('Incomplete bounded ramp geometry');
 if((j.spatialReference?.latestWkid??j.spatialReference?.wkid)!==4326)throw Error('Unexpected ramp CRS');
 const ids=new Set();
 return j.features.map(f=>{
  const a=f.attributes||{},paths=f.geometry?.paths;
  if(!Number.isSafeInteger(a.OBJECTID)||ids.has(a.OBJECTID)||!Array.isArray(paths)||!paths.length)throw Error('Invalid ramp identity or paths');
  ids.add(a.OBJECTID);
  const d=Math.min(...paths.map(p=>closest(point,p).distanceM));
  return {id:a.OBJECTID,routeId:a.ROUTE_ID??null,routeName:a.ROUTE_NAME??null,
   description:a.DESCRIPTN??null,junction:a.JCT_DESC??null,oneWay:a.ONE_WAY??null,
   distanceM:Math.round(d),geometryRole:'historical ramp centerline; not station entrance'};
 });
}
function acceptance({identity,direction,roadGeometry,entrance,connectivity,operating,postedDirections}){
 // Separate regulatory requirement from station encounter evidence; never imply launch clearance.
 const gates={identity,direction,roadGeometry,entrance,connectivity,operating,postedDirections};
 const complete=Object.values(gates).every(x=>x==='verified');
 return {gates,encounterVerified:complete,visitorClearance:false,
  disposition:complete?'verified-encounter-research-only':operating==='closed'?'closed-station-no-inspection-available':'withheld'};
}
async function run(get,records,routes){
 const station=records.find(r=>r.recordId==='MT-layer-18:3324');
 const overlay=records.find(r=>r.recordId==='MT-layer-17:3324');
 const identity=!!station&&station.name==='St. Regis'&&station.facts?.AGENCY==='FWP'&&
   station.facts?.ADDRESS?.includes('Exit 25')&&!!overlay&&meters(station.point,overlay.point)===0;
 const route=routes.find(r=>r.id==='I90-east'&&r.status==='routed');
 const west=routes.find(r=>r.id==='I90-west'&&r.status==='routed');
 const eastCandidate=route?.candidates?.find(c=>c.recordId==='MT-layer-18:3324');
 const westCandidate=west?.candidates?.find(c=>c.recordId==='MT-layer-18:3324');
 const out={stationId:'MT-layer-18:3324',identity,point:station?.point??null,eastCandidate:eastCandidate?.distanceM??null,westCandidate:westCandidate?.distanceM??null,roadSource:MDT,roadDataVintage:'end of 2020',rampDelivery:'unavailable',ramps:[],roadSourceSha256:null,agencyClosure:'unverified'};
 if(identity){
  try{
   const [x,y]=station.point;
   const params=new URLSearchParams({f:'json',where:'1=1',geometry:[x-.012,y-.008,x+.012,y+.008].join(','),geometryType:'esriGeometryEnvelope',inSR:'4326',outSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:'OBJECTID,ROUTE_ID,ROUTE_NAME,DESCRIPTN,JCT_DESC,ONE_WAY',returnGeometry:'true',resultRecordCount:'100'});
   const r=await get(MDT+'/query?'+params);
   out.ramps=validateRampResponse(JSON.parse(r.body),station.point);
   out.roadSourceSha256=r.sha256;out.rampDelivery='delivered-historical-geometry';
  }catch(e){out.rampError=e.message;}
 }
 try{
  const r=await get(FWP);
  const plain=r.body.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').toLowerCase();
  out.agencyClosure=plain.includes('no ais watercraft inspection stations are currently open')?'statewide-closure-confirmed':'unverified';
  out.closureSourceSha256=r.sha256;
 }catch(e){out.closureError=e.message;}
 const closed=out.agencyClosure==='statewide-closure-confirmed'&&/closed for the season/i.test(station?.facts?.HOURSDAYS||'');
 out.acceptance=acceptance({identity:identity?'verified':'unknown',direction:station?.facts?.DIRECTION==='Eastbound'&&eastCandidate&&westCandidate?'verified':'unknown',
  roadGeometry:out.rampDelivery==='delivered-historical-geometry'?'historical-only':'unknown',
  entrance:'unknown',connectivity:'unknown',operating:closed?'closed':'unknown',postedDirections:'unknown'});
 return out;
}
module.exports={validateRampResponse,acceptance,run};
