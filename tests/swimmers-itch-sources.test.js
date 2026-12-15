const test=require("node:test"),assert=require("node:assert/strict");
const m=import("../public/michigan-swimmers-itch/source-adapters.mjs");
const now=Date.parse("2026-07-15T15:00:00Z");
const row=(overrides={})=>({MonitoringLocationIdentifier:"21MICH_MICORPS-100066",ActivityStartDate:"2026-07-12",CharacteristicName:"Temperature, water",ActivityMediaName:"Water",ResultStatusIdentifier:"Final",ResultMeasureValue:"22","ResultMeasure/MeasureUnitCode":"deg C","ResultDepthHeightMeasure/MeasureValue":"0.5","ResultDepthHeightMeasure/MeasureUnitCode":"m",ResultDepthAltitudeReferencePointText:"Water Surface",...overrides});
const csv=rows=>{const keys=Object.keys(rows[0]);return keys.join(",")+"\r\n"+rows.map(r=>keys.map(k=>'"'+String(r[k]??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");};
test("quoted CSV supports comma-bearing parameter names and rejects schema drift",async()=>{const e=await m;assert.deepEqual(e.csvRows(csv([row()])),[row()]);assert.throws(()=>e.csvRows("<html>Error</html>"));assert.throws(()=>e.csvRows("a,b\n1,2"));assert.throws(()=>e.csvRows(csv([row()])+'\n"unclosed'));});
test("exact station, accepted water result, explicit shallow depth, units and date",async()=>{const e=await m,s=e.SITES.crystal;const result=e.sampleTemperature([row()],s,now);assert.equal(result.status,"recent-sample");assert.equal(result.days,3);assert.equal(result.depthM,.5);assert.ok(Math.abs(result.f-71.6)<1e-9);
 for(const r of [row({MonitoringLocationIdentifier:e.SITES.torch.id}),row({ResultMeasureValue:""}),row({ResultMeasureValue:"-9999"}),row({ActivityStartDate:"2026-07-16"}),row({ActivityStartDate:"2026-02-30"}),row({ActivityMediaName:"Air"}),row({ResultStatusIdentifier:"Rejected"}),row({ResultDetectionConditionText:"Not Detected"}),row({"ResultDepthHeightMeasure/MeasureValue":"20"}),row({ResultDepthAltitudeReferencePointText:"Above water surface"}),row({"ResultMeasure/MeasureUnitCode":"unknown"})])assert.equal(e.sampleTemperature([r],s,now).status,"no-recent-sample");
 assert.equal(e.sampleTemperature([row({ActivityStartDate:"2026-06-01"})],s,now).status,"older-sample");
 assert.equal(e.sampleTemperature([row(),row({ResultMeasureValue:"26"})],s,now).status,"conflicting-samples");
 const relative=row({"ResultDepthHeightMeasure/MeasureValue":"","ResultDepthHeightMeasure/MeasureUnitCode":"",ResultDepthAltitudeReferencePointText:"",ActivityRelativeDepthName:"Near Surface"});
 assert.equal(e.sampleTemperature([relative],s,now).depthM,null);
 const url=new URL(e.temperatureUrl(s,now));assert.equal(url.searchParams.get("siteid"),s.id);assert.equal(url.searchParams.get("characteristicName"),"Temperature, water");assert.throws(()=>e.temperatureUrl({id:"USGS-wrong"}));});
const ring=[[-86.2,44.65],[-86.1,44.65],[-86.1,44.68],[-86.2,44.68],[-86.2,44.65]];
const alert={state:"closure",name:"Near beach",site_id:"site/1",lat:44.6501,lng:-86.15};
const response=(alerts=[alert],t=now)=>({generated_at:new Date(t).toISOString(),sources:{beachguard:{status:"live",active_alert_count:alerts.length}},active_alerts:alerts});
test("nearby notices are geographically bounded and fail closed for stale/missing feed",async()=>{const e=await m;const x=e.lakeNotices(response([alert,{...alert,lng:-85.0}]),ring,now);assert.equal(x.status,"nearby-notices");assert.equal(x.notices.length,1);assert.match(x.notices[0].url,/site%2F1/);
 assert.equal(e.lakeNotices(response([]),ring,now).status,"no-nearby-notices");
 assert.equal(e.lakeNotices(response([alert],now-41*60000),ring,now).status,"unavailable");
 assert.equal(e.lakeNotices(response([alert],now+2*60000),ring,now).status,"unavailable");
 assert.equal(e.lakeNotices({...response(),active_alerts:[]},ring,now).status,"unavailable");
 assert.equal(e.lakeNotices(response(),null,now).status,"unavailable");
 assert.equal(e.lakeNotices(response([{...alert,site_id:""}]),ring,now).status,"unavailable");});
const handler=require("../api/beaches");
function res(){return {headers:{},statusCode:200,setHeader(k,v){this.headers[k.toLowerCase()]=v;},status(n){this.statusCode=n;return this;},json(b){this.body=b;return b;}};}
test("advisories-only view uses the existing two EGLE calls, no coastal fanout, and rejects malformed responses",async t=>{
 const urls=[];let malformed=false;
 t.mock.method(globalThis,"fetch",async (url)=>{urls.push(String(url));if(String(url).includes("getWslSettings"))return new Response("{}");if(String(url).includes("explorersites"))return Response.json(malformed?{}:{insertUpdateList:[{id:"notice",siteId:"site",siteName:"Test beach",geographyWKT:"POINT(-86.15 44.65)",color:"#FF0000"}]});throw Error("Unexpected upstream");});
 const a=res();await handler({method:"GET",query:{view:"advisories"}},a);assert.equal(a.statusCode,200);assert.equal(a.body.active_alerts.length,1);assert.equal(urls.length,2);assert.match(a.headers["cache-control"],/s-maxage=600/);
 malformed=true;const b=res();await handler({method:"GET",query:{view:"advisories"}},b);assert.equal(b.statusCode,503);assert.equal(b.headers["cache-control"],"no-store");
});
test("temperature view uses allowlisted station, preserves source failures, caches successful discrete samples",async t=>{
 const urls=[];const date=new Date(Date.now()-2*86400000).toISOString().slice(0,10);
 t.mock.method(globalThis,"fetch",async url=>{urls.push(String(url));return new Response(csv([row({ActivityStartDate:date})]),{headers:{"Content-Type":"text/csv"}});});
 const a=res();await handler({method:"GET",query:{view:"inland-temperature",lake:"crystal"}},a);assert.equal(a.statusCode,200);assert.equal(a.body.site_id,"21MICH_MICORPS-100066");assert.equal(a.body.sample.status,"recent-sample");assert.match(a.headers["cache-control"],/s-maxage=21600/);assert.equal(urls.length,1);
 const b=res();await handler({method:"GET",query:{view:"inland-temperature",lake:"__proto__"}},b);assert.equal(b.statusCode,400);assert.equal(urls.length,1);
});
