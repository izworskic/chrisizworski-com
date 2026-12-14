(function(root,factory){const E=factory(typeof module==='object'&&module.exports?require('../assets/port-watch-evidence.js'):root.PortWatchEvidence);if(typeof module==='object'&&module.exports)module.exports=E;else root.HamiltonWatchEvidence=E;})(typeof globalThis==='object'?globalThis:this,function(P){
'use strict';
// Broad geographic screens, not harbor boundaries or actual channel limits.
// Bridge reference supported by Canadian Hydrographic Service station 13150 benchmark.
// Harbour reference: Natural Resources Canada geonames FBLJX.
const bridge=Object.freeze([43.299722,-79.796111]);
const E=P.create({aliases:['HAMILTON','CAHAM','CA HAM','HAMILTON ON','HAMILTON ONTARIO'],zones:[{id:'canal',box:[43.292,-79.809,43.308,-79.781]},{id:'harbour',box:[43.25,-79.91,43.32,-79.78]}]});
return Object.freeze({...E,bridge});
});
