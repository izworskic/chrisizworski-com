#!/usr/bin/env node
'use strict';
// OFFLINE: assemble explicit candidate paths from the exact acquired USACE
// response, never guess a missing link or select an ambiguous live route.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createRoute,buildCandidate,recordedPair}=require('../lib/ship-watch-approach-research.cjs');
const bridge=require('../public/assets/mackinac-ship-window');
const PINNED={
 saginaw:'8a0bb59ccc12edf5a89621cdc03141cc6b62a1c98ebbf02294f48eb523a1e6e9',
 marquette:'c84bef79da8bbbb7b2f0aa410fcf2054ccee1927c4423b278bec52059f1451bf',
 mackinac:'e464c42b691fd821932bd64ab3a81e55e7d9d6ccf1129e4aff16357c355a844e'
};
const WEST=[17615,17544,17543,17542,17541];
// Ordered physical hypotheses, selected by inspecting source endpoints, not
// optimized against the historical outcomes. Junctions are not surveyed gates.
const DEFINITIONS=[
 {id:'saginaw-bay-inbound',site:'saginaw',ids:[15582,15581,15580,15579],start:[-83.49636,44.11504],refLat:43.7,maxOffsetKm:.24},
 {id:'marquette-east',site:'marquette',ids:[17963,17962,17936,17937],start:[-86.18406,46.7226],refLat:46.6,maxOffsetKm:2},
 {id:'marquette-northeast',site:'marquette',ids:[17965,17936,17937],start:[-86.24676,46.75555],refLat:46.6,maxOffsetKm:2},
 {id:'marquette-northwest',site:'marquette',ids:[17941,17940,17939,17938],start:[-87.73056,46.8746],refLat:46.6,maxOffsetKm:2},
 {id:'mackinac-southern-huron',site:'mackinac',ids:[...WEST,17525,17524,17520,17509,17490,17127,17126,17125,17124],start:[-85.65168,45.85728],refLat:45.8,maxOffsetKm:2},
 {id:'mackinac-northern-huron',site:'mackinac',ids:[...WEST,17545,17546,17547,17548,17549,17550,17585,17589,17588,17587,17586,17612,17613],start:[-85.65168,45.85728],refLat:45.8,maxOffsetKm:2}
];
function gapNm(a,b){return Math.hypot((a[0]-b[0])*60*Math.cos((a[1]+b[1])*Math.PI/360),(a[1]-b[1])*60);}
function assemble(doc,ids,start){
 const features=doc?.features;
 if(!Array.isArray(features)||new Set(ids).size!==ids.length)throw Error('invalid route definition');
 let end=start,out=[],maxJoinNm=0;
 for(const id of ids){
  const parts=features.filter(f=>f.attributes?.orig_fid===id).flatMap(f=>f.geometry?.paths||[]).map(p=>p.map(q=>q.slice(0,2)));
  if(!parts.length||parts.some(p=>p.length<2||p.some(q=>!q.every(Number.isFinite))))throw Error('missing or invalid link '+id);
  while(parts.length){
   const choices=parts.flatMap((p,i)=>[{i,rev:false,gap:gapNm(end,p[0])},{i,rev:true,gap:gapNm(end,p.at(-1))}]).sort((a,b)=>a.gap-b.gap);
   const choice=choices[0];
   if(choice.gap>.005)throw Error('disconnected source link '+id); // 9.26 m: source join tolerance, not a route shortcut
   if(choices[1]&&choices[1].gap<.00001&&choice.gap<.00001)throw Error('ambiguous source link '+id);
   const part=parts.splice(choice.i,1)[0];if(choice.rev)part.reverse();
   maxJoinNm=Math.max(maxJoinNm,choice.gap);
   if(out.length){if(gapNm(out.at(-1),part[0])>1e-7)throw Error('nonidentical source endpoints within link chain '+id);out.push(...part.slice(1));}
   else out.push(...part);
   end=part.at(-1);
  }
 }
 return {channel:out.map(p=>[p[1],p[0]]),maxJoinNm};
}
const read=(p)=>JSON.parse(fs.readFileSync(p,'utf8'));
const round=n=>Math.round(n*10)/10;
function build(dir,root=path.resolve(__dirname,'..')){
 const sources={},sourceChecks=[];
 for(const [site,sha] of Object.entries(PINNED)){
  try{const raw=fs.readFileSync(path.join(dir,site+'.json'));const actual=crypto.createHash('sha256').update(raw).digest('hex');
   if(actual!==sha)throw Error('source revision changed; new review required');
   sources[site]=JSON.parse(raw);sourceChecks.push({site,sha,status:'PINNED_SOURCE_MATCH'});
  }catch(e){sourceChecks.push({site,status:'NOT_VERIFIED',reason:e.message});}
 }
 const sag=read(path.join(root,'public/saginaw-river-ship-watch/corridor.json'));
 const sagReplay=read(path.join(root,'public/saginaw-river-ship-watch/replays.json'));
 const mqt=read(path.join(root,'public/marquette-ore-dock/replay-2025.json'));
 const mack=read(path.join(root,'tests/fixtures/mackinac-noaa-passages.json'));
 const routes=[];
 for(const def of DEFINITIONS){
  if(!sources[def.site])continue;
  try{
   const built=assemble(sources[def.site],def.ids,def.start);
   let channel=built.channel;
   let target;
   if(def.site==='saginaw'){
    // Already sourced river centerline in its established bay-to-upper order.
    const join=gapNm([...channel.at(-1)].reverse(),[...sag.channel[0]].reverse());
    if(join>.005)throw Error('existing river and bay route do not connect');
    channel=[...channel,...sag.channel.slice(1)];
    target={name:'Wenonah wharf reference',lat:sag.park[0],lon:sag.park[1]};
   }else if(def.site==='marquette'){
    const end=channel.at(-1);target={name:'NWN Upper Harbor vicinity junction (not a berth or surveyed entry)',lat:end[0],lon:end[1]};
   }else target={name:'USCG center-span reference',lat:bridge.ORIGIN.lat,lon:bridge.ORIGIN.lon};
   const route=createRoute({id:def.id,channel,viewpoints:{target},refLat:def.refLat,maxOffsetKm:def.maxOffsetKm,provenance:PINNED[def.site]});
   const targetKm=route.VIEW_KM.target;
   const within=(p)=>{const q=route.project(p.lat,p.lon);return q&&q.offsetKm<=route.MAX_OFFSET_KM&&q.km>.025&&q.km<route.CHANNEL_KM-.025;};
   let comparison=[];
   if(def.site==='saginaw'){
    comparison=sagReplay.samples.map(s=>({name:s.vessel.name,positions:s.fixes.length,
     withinCandidateRoute:s.fixes.filter(f=>within({lat:f.point[0],lon:f.point[1]})).length,
     crossingKnown:!!s.crossing}));
   }else if(def.site==='marquette'){
    comparison=mqt.days.flatMap(d=>d.vessels.map(v=>({name:v.name,date:d.utcDay,positions:v.points.length,
     withinCandidateRoute:v.points.filter(p=>within({lat:p[1],lon:p[2]})).length,berthArrivalConfirmed:false})));
   }else{
    comparison=mack.cases.map(s=>{const now=Date.parse(s.current.seen)+60000,c=buildCandidate(route,s.prior,s.current,'target',now);
     return {name:s.name,pairedPointsWithinRoute:within(s.prior)&&within(s.current),
      conditionalWindow:c?.window?{midpoint:new Date(c.window.midpoint).toISOString(),containsExistingObservedBracket:c.window.start<=Date.parse(s.before.seen)&&c.window.end>=Date.parse(s.after.seen)}:null,
      channelNm:c?round(c.channelNm):null,fieldAccuracyVerified:false};});
   }
   routes.push({id:def.id,site:def.site,sourceLinkIds:def.ids,sourceSha256:PINNED[def.site],
     channel,target,routeNm:round(route.CHANNEL_KM/1.852),
     targetFromStartNm:round(targetKm/1.852),targetFromEndNm:round((route.CHANNEL_KM-targetKm)/1.852),
     maxSourceJoinNm:built.maxJoinNm,comparison,routeReviewed:false,liveForecastAuthorized:false});
  }catch(e){routes.push({id:def.id,site:def.site,status:'NOT_VERIFIED',reason:e.message,routeReviewed:false});}
 }
 return {kind:'OFFLINE_PINNED_SOURCE_ROUTE_HYPOTHESES',sourceChecks,routes,
  limitations:'Source linework contains representative routes in open water. These candidates have not passed independent bathymetry/land/route review or out-of-time calibration. Shared route segments may be ambiguous. No live selection or forecast is authorized.',
  routeReviewed:false,productionCalibrationAuthorized:false};
}
module.exports={assemble,build,gapNm,DEFINITIONS};
if(require.main===module){
 const dir=process.argv[2],out=process.argv[3];if(!dir||!out||process.argv.length!==4||path.resolve(out).startsWith(path.resolve('public')+path.sep))throw Error('Use offline source and output paths');
 const result=build(dir);fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({...result,routes:result.routes.map(({channel,...r})=>r)},null,2));
}
