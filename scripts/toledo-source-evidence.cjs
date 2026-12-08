const fs=require('node:fs'),E=require('../public/toledo-freighter-watch/evidence.js'),A=require('../public/assets/ais-movement.js');
const out='artifacts/toledo-source';fs.mkdirSync(out,{recursive:true});
(async()=>{const result={requestedAt:new Date().toISOString(),state:'NOT_VERIFIED',sourceUrl:'https://chrisizworski.com/api/freighter-ais?shipWatch=1',limitation:'One bounded snapshot, not continuous reception, navigable channel membership, confirmed arrivals or berth occupancy.'};try{
const response=await fetch(result.sourceUrl,{cache:'no-store',signal:AbortSignal.timeout(20000)});result.http=response.status;const p=await response.json(),now=Date.now();const reports=E.reports(p,now);if(!response.ok||reports===null)throw Error('Unavailable, unauthorized, malformed or expired report set');
result.checkedAt=p.checkedAt;result.receivedAt=new Date(now).toISOString();result.displayPolicy=p.displayPolicy;
const credits=new Map(p.attribution.filter(x=>x&&['aishub','aisstream'].includes(x.source)&&typeof x.credit==='string'&&x.credit.trim()).map(x=>[x.source,x.credit]));
const fresh=A.latestReports(p.vessels.filter(v=>v&&typeof v.mmsi==='string'&&/^\d{9}$/.test(v.mmsi)&&credits.has(v.source))).filter(v=>A.positionFresh(v,now)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180);
result.lakeWideFreshReports=fresh.length;result.sourceCounts=Object.fromEntries([...credits].map(([s])=>[s,fresh.filter(v=>v.source===s).length]));result.attribution=[...credits].map(([source,credit])=>({source,credit}));
const within=(v,z)=>v.lat>=z.south&&v.lat<=z.north&&v.lon>=z.west&&v.lon<=z.east;
const row=v=>({name:v.name,mmsi:v.mmsi,seen:v.seen,source:v.source,shipType:v.shipType,lat:v.lat,lon:v.lon,destination:v.destination});
result.areaAllTypes=fresh.filter(v=>within(v,E.AREA)).map(row);result.bayAllTypes=fresh.filter(v=>within(v,E.BAY)&&!within(v,E.AREA)).map(row);
result.commercialReports=reports.map(v=>({...row(v),zone:v.zone,motionState:v.motion.state}));result.state=reports.some(v=>v.zone==='area')?'TOLEDO_AREA_COMMERCIAL_REPORT_OBSERVED':reports.some(v=>v.zone==='bay')?'BAY_COMMERCIAL_REPORT_OBSERVED':result.areaAllTypes.length?'TOLEDO_AREA_OTHER_REPORT_OBSERVED':'LOCAL_COMMERCIAL_COVERAGE_NOT_ESTABLISHED';
}catch(e){result.error=String(e);process.exitCode=1;}fs.writeFileSync(out+'/source.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));})();
