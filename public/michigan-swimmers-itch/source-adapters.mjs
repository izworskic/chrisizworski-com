/* Source adapters: observed samples and official notices, not parasite predictions. */
export const BEACHGUARD="https://mienviro.michigan.gov/nsite/beach/map/results";
export const SITES=Object.freeze({
 crystal:{id:"21MICH_MICORPS-100066",label:"Crystal Lake central basin",local:"https://crystallakewatershed.org/water-quality-monitoring/"},
 torch:{id:"21MICH_MICORPS-050055",label:"Torch Lake north basin",local:"https://watershedcouncil.org/waterbody/torch-lake/"},
 glen:{id:"21MICH_MICORPS-450049",label:"Glen Lake north-central basin",local:"https://www.glenlakeassociation.org/water-quality/"},
 little:{id:"21MICH_MICORPS-450050",label:"Little Glen Lake southeast basin",local:"https://www.glenlakeassociation.org/water-quality/"}
});
const DAY=86400000;
export const siteLink=site=>"https://waterqualitydata.epa.gov/provider/STORET/21MICH_MICORPS/"+encodeURIComponent(site.id)+"/";
const localDate=now=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};
export function temperatureUrl(site,now=Date.now()){
 if(!Object.values(SITES).some(s=>s.id===site.id))throw Error("Unknown sample site");
 const d=new Date(now-120*DAY),start=String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0")+"-"+d.getUTCFullYear();
 return "https://waterqualitydata.us/data/Result/search?"+new URLSearchParams({siteid:site.id,characteristicName:"Temperature, water",startDateLo:start,mimeType:"csv",zip:"no"});
}
export function csvRows(text){
 if(typeof text!=="string"||text.length>1500000)throw Error("Unexpected sample response");
 const rows=[];let row=[],field="",quoted=false,closed=false;
 text=text.replace(/^\uFEFF/,"");
 for(let i=0;i<text.length;i++){
  const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else field+=c;continue;}
  if(closed&&!['\r','\n',','].includes(c))throw Error("Invalid quoted field");
  if(c==='"'){if(field||closed)throw Error("Malformed CSV");quoted=true;continue;}
  if(c===','){row.push(field);field="";closed=false;continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(Boolean))rows.push(row);row=[];field="";closed=false;continue;}
  field+=c;
 }
 if(quoted)throw Error("Incomplete CSV");row.push(field);if(row.some(Boolean))rows.push(row);
 if(!rows.length)return [];
 const header=rows.shift();if(new Set(header).size!==header.length)throw Error("Duplicate CSV fields");
 if(!["MonitoringLocationIdentifier","ActivityStartDate","CharacteristicName","ResultMeasureValue","ResultMeasure/MeasureUnitCode"].every(k=>header.includes(k)))throw Error("Unknown WQP schema");
 return rows.map(r=>{if(r.length!==header.length)throw Error("Malformed CSV row");return Object.fromEntries(header.map((k,i)=>[k,r[i]]));});
}
const num=v=>typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v))?Number(v):null;
function depth(r){
 for(const prefix of ["Result","Activity"]){
  const v=num(r[prefix+"DepthHeightMeasure/MeasureValue"]);
  const unit=(r[prefix+"DepthHeightMeasure/MeasureUnitCode"]??"").toLowerCase();
  const ref=(r[prefix+"DepthAltitudeReferencePointText"]??"").toLowerCase();
  if(v!==null){const m=["m","meter","meters"].includes(unit)?v:["ft","feet","foot"].includes(unit)?v*.3048:null;
   if(m===null||m<0||m>2||! /^(water surface|lake surface|surface|below (water |lake )?surface)$/.test(ref))return null;return m;}
 }
 return /^(surface|near surface)$/i.test(r.ActivityRelativeDepthName??"")?-1:null;
}
export function sampleTemperature(rows,site,now=Date.now()){
 const today=localDate(now),valid=[];
 for(const r of rows){
  if(r.MonitoringLocationIdentifier!==site.id||r.CharacteristicName!=="Temperature, water"||!/^(water|surface water)$/i.test(r.ActivityMediaName??"")||!/^\d{4}-\d{2}-\d{2}$/.test(r.ActivityStartDate??""))continue;
  const date=r.ActivityStartDate,t=Date.parse(date+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date||date>today||now-t>121*DAY)continue;
  if(!/^(accepted|final|validated|verified)$/i.test(r.ResultStatusIdentifier??"")||r.ResultDetectionConditionText||r.MeasureQualifierCode||r.ResultMeasureQualifierCode)continue;
  const d=depth(r),v=num(r.ResultMeasureValue),unit=r["ResultMeasure/MeasureUnitCode"];
  if(d===null||v===null)continue;
  const c=["deg C","°C","C"].includes(unit)?v:["deg F","°F","F"].includes(unit)?(v-32)*5/9:null;
  if(c===null||c<0||c>40)continue;
  valid.push({date,depthM:d,c});
 }
 if(!valid.length)return {status:"no-recent-sample"};
 valid.sort((a,b)=>b.date.localeCompare(a.date)||a.depthM-b.depthM);
 const first=valid[0],same=valid.filter(r=>r.date===first.date&&r.depthM===first.depthM);
 if(same.some(r=>Math.abs(r.c-first.c)>.25))return {status:"conflicting-samples"};
 const days=Math.round((Date.parse(today)-Date.parse(first.date))/DAY);
 return {status:days<=7?"recent-sample":"older-sample",date:first.date,depthM:first.depthM<0?null:first.depthM,depthLabel:first.depthM<0?"Surface / near surface (reported)":null,f:first.c*9/5+32,days};
}
function distanceToRing(lat,lon,ring){
 const k=111.32*Math.cos(lat*Math.PI/180),points=ring.map(([x,y])=>[(x-lon)*k,(y-lat)*111.32]);let best=Infinity;
 for(let i=1;i<points.length;i++){const [x,y]=points[i-1],[xx,yy]=points[i],dx=xx-x,dy=yy-y,t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(x+t*dx,y+t*dy));}
 return best;
}
export function lakeNotices(payload,ring,now=Date.now()){
 const generated=Date.parse(payload?.generated_at);
 if(!Number.isFinite(generated)||generated>now+60000||now-generated>40*60000||payload?.sources?.beachguard?.status!=="live"||!Array.isArray(payload.active_alerts)||!Array.isArray(ring)||ring.length<4)return {status:"unavailable",notices:[]};
 const count=payload.sources.beachguard.active_alert_count;if(!Number.isInteger(count)||count!==payload.active_alerts.length)return {status:"unavailable",notices:[]};
 const notices=[];
 for(const a of payload.active_alerts){
  if(!["closure","advisory"].includes(a?.state)||!Number.isFinite(a.lat)||!Number.isFinite(a.lng)||typeof a.name!=="string"||typeof a.site_id!=="string"||!a.site_id.trim())return {status:"unavailable",notices:[]};
  const km=distanceToRing(a.lat,a.lng,ring);if(km>1)continue;
  notices.push({state:a.state,name:a.name,km,url:BEACHGUARD+"/detail/"+encodeURIComponent(a.site_id)+"/Advisories"});
 }
 return {status:notices.length?"nearby-notices":"no-nearby-notices",notices,generated};
}
