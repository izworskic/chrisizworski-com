(function(root,factory){const E=factory(typeof module==='object'&&module.exports?require('../assets/port-watch-evidence.js'):root.PortWatchEvidence);if(typeof module==='object'&&module.exports)module.exports=E;else root.HamiltonWatchEvidence=E;})(typeof globalThis==='object'?globalThis:this,function(P){
'use strict';
// Broad geographic screens, not harbor boundaries or actual channel limits.
// Bridge reference supported by Canadian Hydrographic Service station 13150 benchmark.
// Harbour reference: Natural Resources Canada geonames FBLJX.
const bridge=Object.freeze([43.299722,-79.796111]);
const E=P.create({aliases:['HAMILTON','CAHAM','CA HAM','HAMILTON ON','HAMILTON ONTARIO'],zones:[{id:'canal',box:[43.292,-79.809,43.308,-79.781]},{id:'harbour',box:[43.25,-79.91,43.32,-79.78]}]});
// North pier outer/inner lights, Canadian Coast Guard List of Lights #533/534.
// Local planar axis for shoreside interpretation only, not a surveyed channel.
const outer=[43+18/60+6.4/3600,-(79+47/60+28.2/3600)],inner=[43+17/60+51.3/3600,-(79+47/60+58.1/3600)];
const rad=x=>x*Math.PI/180,xy=(p,o)=>[(p[1]-o[1])*111.195*Math.cos(rad(bridge[0])),(p[0]-o[0])*111.195];
const [east,north]=xy(outer,inner),len=Math.hypot(east,north),axis=[east/len,north/len],bearing=(Math.atan2(east,north)*180/Math.PI+360)%360;
function canalContext(v){
 if(!v||v.zone!=='canal'||!Number.isFinite(v.lat)||!Number.isFinite(v.lon))return {side:'outside',course:'unknown',km:null};
 const [x,y]=xy([v.lat,v.lon],bridge),along=x*axis[0]+y*axis[1],cross=Math.abs(x*axis[1]-y*axis[0]);
 if(Math.abs(along)>2.0||cross>0.35)return {side:'uncertain',course:'unknown',km:null};
 const side=Math.abs(along)<0.15?'bridge':along>0?'lake':'harbour';
 const course=v.motion?.approachEligible===true&&Number.isFinite(v.motion.courseOverGround)&&side!=='bridge'?v.motion.courseOverGround:null;
 let relation='unknown';if(course!==null){const delta=Math.abs(((course-bearing+540)%360)-180);if(delta<=35)relation=side==='harbour'?'toward':'away';else if(delta>=145)relation=side==='lake'?'toward':'away';else relation='crosswise';}
 return {side,course:relation,km:Math.hypot(x,y)};
}
function canalBoard(result){
 const buckets={lake:[],bridge:[],harbour:[],uncertain:[]};
 if(result?.state==='reports'||result?.state==='no-qualifying-reports'){for(const v of result.groups.canal){const context=canalContext(v);if(buckets[context.side])buckets[context.side].push({v,context});}for(const rows of Object.values(buckets))rows.sort((a,b)=>(a.context.km??Infinity)-(b.context.km??Infinity)||a.v.mmsi.localeCompare(b.v.mmsi));}
 return buckets;
}
// Visitor shortlist: current attributed positions/course only. Never a crossing forecast.
function bridgeWatch(result){
 const board=canalBoard(result),known=result?.state==='reports'||result?.state==='no-qualifying-reports';
 const toward=[...board.lake,...board.harbour].filter(x=>x.context.course==='toward').sort((a,b)=>a.context.km-b.context.km||a.v.mmsi.localeCompare(b.v.mmsi));
 const away=[...board.lake,...board.harbour].filter(x=>x.context.course==='away');
 const unclear=[...board.uncertain,...board.lake,...board.harbour].filter(x=>!['toward','away'].includes(x.context.course));
 return {known,toward,atBridge:board.bridge,away,unclear,closest:toward[0]||null};
}
return Object.freeze({...E,bridge,canalContext,canalBoard,bridgeWatch});
});
