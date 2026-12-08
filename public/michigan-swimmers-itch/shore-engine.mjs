/* Descriptive directional exposure only. No parasite or illness prediction. */
export const HOUR=3600000;
export const LAKES=Object.freeze({
 crystal:{state:"MI",windStationHints:["KFKS"],sourceId:23272,wqp:{id:"21MICH_MICORPS-100066",label:"Crystal Lake central basin",local:"https://crystallakewatershed.org/water-quality-monitoring/"},name:"Crystal Lake",county:"Benzie County",lat:44.66,lon:-86.17,names:["crystal lake"],acres:[8000,12000],access:"Beulah Municipal Park and Beach",accessUrl:"https://www.bldhd.org/beach-monitoring/",local:"https://crystallakewatershed.org/swimmers-itch/"},
 torch:{state:"MI",sourceId:20766,wqp:{id:"21MICH_MICORPS-050055",label:"Torch Lake north basin",local:"https://watershedcouncil.org/waterbody/torch-lake/"},name:"Torch Lake",county:"Antrim / Kalkaska counties",lat:44.97,lon:-85.31,names:["torch lake"],acres:[15000,22000],access:"Torch Lake Township Day Park (designated swimming area)",accessUrl:"https://torchlakedaypark.org/",local:"https://conservetorch.org/having-fun/swimming/"},
 glen:{state:"MI",wqp:{id:"21MICH_MICORPS-450049",label:"Glen Lake north-central basin",local:"https://www.glenlakeassociation.org/water-quality/"},name:"Big Glen Lake",county:"Leelanau County",lat:44.87,lon:-85.98,names:["glen lake","big glen lake"],acres:[3500,6000],access:"Old Settler’s Park (public access; confirm swimming designation)",accessUrl:"https://www.visitglenarbor.com/things-to-do/beaches-boating/",local:"https://www.glenlakeassociation.org/swimmers-itch/"},
 little:{state:"MI",wqp:{id:"21MICH_MICORPS-450050",label:"Little Glen Lake southeast basin",local:"https://www.glenlakeassociation.org/water-quality/"},name:"Little Glen Lake",county:"Leelanau County",lat:44.875,lon:-86.025,names:["little glen lake","glen lake"],acres:[1000,2200],access:"Little Glen Lake Picnic Area (water access; not a designated swimming recommendation)",accessUrl:"https://www.nps.gov/places/000/little-glen-lake-picnic-area.htm",local:"https://www.glenlakeassociation.org/swimmers-itch/"}
});
const radians=x=>x*Math.PI/180;
const norm=x=>(x%360+360)%360;
export function localSeason(now){return [6,7,8].includes(Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",month:"numeric"}).format(now)));}
export function distanceMiles(lat1,lon1,lat2,lon2){
 const a=Math.sin(radians(lat2-lat1)/2)**2+Math.cos(radians(lat1))*Math.cos(radians(lat2))*Math.sin(radians(lon2-lon1)/2)**2;
 return 3958.8*2*Math.asin(Math.sqrt(Math.min(1,a)));
}
export function hourlyWind(features,now=Date.now()){
 const bins=Array(24).fill(null),start=now-24*HOUR;
 for(const f of features??[]){
  const p=f?.properties??{},t=Date.parse(p.timestamp),s=p.windSpeed?.value,d=p.windDirection?.value,u=p.windSpeed?.unitCode;
  if(!Number.isFinite(t)||t<=start||t>now||!Number.isFinite(s)||s<0||s>250)continue;
  if(!["wmoUnit:km_h-1","wmoUnit:m_s-1","wmoUnit:mi_h-1","wmoUnit:kt"].includes(u))continue;
  if(["X","Q"].includes(p.windSpeed?.qualityControl)||["X","Q"].includes(p.windDirection?.qualityControl))continue;
  const mph=s*({"wmoUnit:km_h-1":0.621371,"wmoUnit:m_s-1":2.23694,"wmoUnit:mi_h-1":1,"wmoUnit:kt":1.15078}[u]);
  if(mph>100|| (mph>0.5&&(!Number.isFinite(d)||d<0||d>360)))continue;
  const i=Math.min(23,Math.ceil((t-start)/HOUR)-1);
  if(!bins[i]||bins[i].t<t)bins[i]={t,mph,from:mph<=0.5?null:norm(d)};
 }
 const rows=bins.filter(Boolean),latest=rows.length?rows.at(-1).t:null;
 let run=0,maxGap=0;for(const b of bins){run=b?0:run+1;maxGap=Math.max(maxGap,run);}
 return {version:1,bins,valid:rows.length,latest,maxGap,status:latest===null?"unavailable":now-latest>2*HOUR?"stale":rows.length<18||maxGap>3?"partial":"available"};
}
export function exposure(fromWater,bins){
 const valid=bins.filter(Boolean);if(!valid.length)return null;
 return valid.reduce((sum,b)=>sum+(b.mph<=0.5||b.from===null?0:Math.max(0,Math.cos(radians(b.from-fromWater)))),0)/valid.length;
}
export function polygonFromResponse(data,lake){
 if(data?.type!=="FeatureCollection"||data.features?.length!==1)throw Error("Lake identity not uniquely resolved");
 const f=data.features[0],p=f.properties??{},name=String(p.NAME??"").trim().toLowerCase();
 if((lake.sourceId!==undefined&&p.OBJECTID!==lake.sourceId)||!lake.names.includes(name)||!Number.isFinite(p.ACRES)||p.ACRES<lake.acres[0]||p.ACRES>lake.acres[1]||f.geometry?.type!=="Polygon")throw Error("Lake identity or geometry did not pass checks");
 const ring=f.geometry.coordinates?.[0];
 if(!Array.isArray(ring)||ring.length<10||ring.length>50000||!ring.every(a=>Array.isArray(a)&&Number.isFinite(a[0])&&Number.isFinite(a[1])&&Math.abs(a[0]-lake.lon)<0.45&&Math.abs(a[1]-lake.lat)<0.45)||ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])throw Error("Invalid shoreline coordinates");
 // Point-in-polygon check, including holes; verify the query point is water.
 function inside(r){let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [x,y]=r[i],[xx,yy]=r[j];if((y>lake.lat)!==(yy>lake.lat)&&lake.lon<(xx-x)*(lake.lat-y)/(yy-y)+x)hit=!hit;}return hit;}
 if(!inside(ring)||f.geometry.coordinates.slice(1).some(inside))throw Error("Query point not inside lake");
 return {ring,polygon:f.geometry,sourceId:p.OBJECTID,acres:p.ACRES};
}
export function shoreSegments(ring,lat,lon){
 // Locally projected east/north metres; resample at about 200 m to reduce tiny shoreline wiggles.
 const xy=ring.map(([x,y])=>[(x-lon)*111320*Math.cos(radians(lat)),(y-lat)*111320]);
 let area=0;for(let i=1;i<xy.length;i++)area+=xy[i-1][0]*xy[i][1]-xy[i][0]*xy[i-1][1];
 if(!Number.isFinite(area)||Math.abs(area)<10000)throw Error("Degenerate lake polygon");
 let lengths=[0];for(let i=1;i<xy.length;i++)lengths.push(lengths.at(-1)+Math.hypot(xy[i][0]-xy[i-1][0],xy[i][1]-xy[i-1][1]));
 const total=lengths.at(-1),count=Math.max(12,Math.ceil(total/200));if(count>1500)throw Error("Unexpected shoreline length");
 let j=1;const sample=Array.from({length:count},(_,i)=>{const d=i*total/count;while(j<lengths.length-1&&lengths[j]<d)j++;const fraction=(d-lengths[j-1])/(lengths[j]-lengths[j-1]||1);return xy[j-1].map((v,k)=>v+(xy[j][k]-v)*fraction);});
 const center=[(Math.min(...xy.map(p=>p[0]))+Math.max(...xy.map(p=>p[0])))/2,(Math.min(...xy.map(p=>p[1]))+Math.max(...xy.map(p=>p[1])))/2];
 const sectors=["North","East","South","West"];
 return sample.map((a,i)=>{const b=sample[(i+1)%count],dx=b[0]-a[0],dy=b[1]-a[1],sgn=Math.sign(area),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];const bearing=norm(Math.atan2(-dy*sgn,dx*sgn)*180/Math.PI);const sector=sectors[Math.round(norm(Math.atan2(mid[0]-center[0],mid[1]-center[1])*180/Math.PI)/90)%4];return {a,b,fromWater:bearing,sector,length:Math.hypot(dx,dy)};}).filter(s=>s.length>1);
}
export function compareShore(segments,bins){
 const groups=new Map(),lines=segments.map(s=>({...s,value:exposure(s.fromWater,bins)}));
 for(const s of lines){if(s.value===null)continue;const v=groups.get(s.sector)??{sum:0,length:0};v.sum+=s.value*s.length;v.length+=s.length;groups.set(s.sector,v);}
 const sectors=[...groups].map(([name,v])=>({name,value:v.sum/v.length})).sort((a,b)=>a.value-b.value);
 const spread=sectors.length>1?sectors.at(-1).value-sectors[0].value:0;
 return {lines,sectors,distinct:spread>=0.15};
}
