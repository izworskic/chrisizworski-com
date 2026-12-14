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
return Object.freeze({...E,viewpoints,watchPlan});
});
