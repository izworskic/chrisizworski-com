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
return Object.freeze({...E,viewpoints,watchPlan,distanceMiles,viewpointDistances,compareFixes});
});
