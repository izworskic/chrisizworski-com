(function(root,factory){const E=factory(typeof module==='object'&&module.exports?require('../assets/port-watch-evidence.js'):root.PortWatchEvidence);if(typeof module==='object'&&module.exports)module.exports=E;else root.GreenBayWatchEvidence=E;})(typeof globalThis==='object'?globalThis:this,function(P){
'use strict';
// Approximate observation screens for lower Fox River and southern Green Bay.
// River takes precedence in the overlap; not a surveyed channel or navigation boundary.
const E=P.create({aliases:['GREEN BAY','USGRB','US GRB','GREEN BAY WI','GREEN BAY WISCONSIN'],zones:[{id:'river',box:[44.485,-88.065,44.548,-87.990]},{id:'bay',box:[44.540,-88.065,44.780,-87.740]}]});
const viewpoints=Object.freeze([{id:'citydeck',name:'CityDeck',point:Object.freeze([44.51608,-88.01602])},{id:'metro',name:'Metro Boat Launch',point:Object.freeze([44.53754,-88.00343])}].map(Object.freeze));
return Object.freeze({...E,viewpoints});
});
