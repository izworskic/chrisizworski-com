(function(root,factory){const E=factory(typeof module==='object'&&module.exports?require('../assets/port-watch-evidence.js'):root.PortWatchEvidence);if(typeof module==='object'&&module.exports)module.exports=E;else root.GreenBayWatchEvidence=E;})(typeof globalThis==='object'?globalThis:this,function(P){
'use strict';
// Approximate observation screens for lower Fox River and southern Green Bay.
// River takes precedence in the overlap; not a surveyed channel or navigation boundary.
const E=P.create({aliases:['GREEN BAY','USGRB','US GRB','GREEN BAY WI','GREEN BAY WISCONSIN'],zones:[{id:'river',box:[44.485,-88.065,44.548,-87.990]},{id:'bay',box:[44.540,-88.065,44.780,-87.740]}]});
const viewpoints=Object.freeze([{id:'citydeck',name:'CityDeck',point:Object.freeze([44.51608,-88.01602])},{id:'metro',name:'Metro Boat Launch',point:Object.freeze([44.53754,-88.00343])}].map(Object.freeze));
function watchPlan(result){
 if(!result||!['reports','no-qualifying-reports'].includes(result.state))return 'Reports unavailable. Start with the official arrival board and river-mouth camera; no current ship-based viewing recommendation.';
 const g=result.groups;
 if(g.river.length)return 'Recent reports in the river area: select a vessel on the map and compare its reported position with CityDeck or The Shipyard. A report does not establish a future passage past either place.';
 if(g.bay.length)return 'Recent reports in the southern bay: start with the river-mouth camera. A bay position does not prove a ship is entering the river. The Metro Boat Launch has a seasonal closure notice.';
 if(g.destination.length)return 'Green Bay destination reports outside the local areas: check the official arrival board before making a trip. No arrival time is established.';
 return 'No qualifying recent reports. Check the official arrival board or camera before making a ship-specific trip; an empty report list is not an empty harbor.';
}
// Approximate straight-line separation, never a river route, ETA or sightline.
function distanceMiles(a,b){
 if(!a||!b||![a.lat,a.lon,b.lat,b.lon].every(Number.isFinite)||[a.lat,b.lat].some(x=>Math.abs(x)>90)||[a.lon,b.lon].some(x=>Math.abs(x)>180))return null;
 const rad=x=>x*Math.PI/180,dlat=rad(b.lat-a.lat),dlon=rad(b.lon-a.lon);
 const h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlon/2)**2;
 return 3958.76*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
function viewpointDistances(v){
 if(!v||v.zone==='destination')return [];
 return viewpoints.map(p=>({id:p.id,name:p.name,miles:distanceMiles(v,{lat:p.point[0],lon:p.point[1]})})).filter(x=>x.miles!==null);
}
function compareFixes(earlier,later){
 if(!earlier||!later||!later.mmsi||earlier.mmsi!==later.mmsi||earlier.source!==later.source||earlier.credit!==later.credit||!later.credit)return null;
 const ms=Date.parse(later.seen)-Date.parse(earlier.seen);
 if(!Number.isFinite(ms)||ms<60000||ms>30*60000)return null;
 const miles=distanceMiles(earlier,later);
 if(miles===null||miles/(ms/3600000)>40)return null;
 return {minutes:ms/60000,miles};
}
// NOAA Coast Pilot 6 Ch 11: bridge table, Dec 13 2026, p416; facility table July 12 2026, p413.
// Approximate structure/facility reference points, not surveyed berth polygons or routes.
const dms=(d,m,s)=>d+m/60+s/3600;
const bridgeRows=[
 ['tower','Leo Frigo / Tower Drive',0.41,'Fixed',32,0,0,27],
 ['rail-lower','Lower railroad bridge',1.03,'Swing',31,28,0,38],
 ['main','Ray Nitschke / Main Street',1.58,'Bascule',31,6,0,55],
 ['walnut','Bart Starr / Walnut Street',1.81,'Bascule',30,54,1,5],
 ['mason','Tilleman / Mason Street',2.27,'Bascule',30,31,1,17],
 ['rail-upper','Upper railroad bridge',3.31,'Swing',29,38,1,26]
];
const facilityRows=[
 ['sanimax','Sanimax','Animal by-product processing',31,31,0,40],
 ['graymont','Graymont','Limestone',31,23,0,43],
 ['kk','KK Integrated Logistics','General and project cargo',31,11,0,52],
 ['reiss','C. Reiss','Dry bulk',30,24,1,24],
 ['gp','Georgia-Pacific','Paper manufacturing and distribution',29,27,1,52]
];
const bridges=Object.freeze(bridgeRows.map(([id,name,mile,type,lm,ls,om,os])=>Object.freeze({id,name,mile,type,kind:'bridge',lat:dms(44,lm,ls),lon:-dms(88,om,os)})));
const facilities=Object.freeze(facilityRows.map(([id,name,cargo,lm,ls,om,os])=>Object.freeze({id,name,cargo,kind:'facility',lat:dms(44,lm,ls),lon:-dms(88,om,os)})));
const references=Object.freeze([...bridges,...facilities]);
function referenceComparison(result,id,previous=new Map()){
 const ref=references.find(x=>x.id===id);if(!ref)return null;
 const known=['reports','no-qualifying-reports'].includes(result?.state);
 const rows=known?result.groups.river.filter(v=>v.zone==='river').map(v=>{
  const miles=distanceMiles(v,ref),old=previous.get(v.mmsi),pair=old?.zone==='river'?compareFixes(old,v):null,oldMiles=pair?distanceMiles(old,ref):null;
  const delta=oldMiles===null||miles===null?null:miles-oldMiles;
  return {v,miles,change:delta===null?null:Math.abs(delta)<0.05?'similar':delta<0?'closer':'farther',minutes:pair?.minutes??null};
 }).filter(x=>x.miles!==null).sort((a,b)=>a.miles-b.miles||a.v.mmsi.localeCompare(b.v.mmsi)):[];
 return {ref,known,rows,nearest:rows[0]||null};
}
return Object.freeze({...E,viewpoints,watchPlan,distanceMiles,viewpointDistances,compareFixes,bridges,facilities,references,referenceComparison});
});
