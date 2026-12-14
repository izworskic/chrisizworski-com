(function(root,factory){const E=factory(typeof module==='object'&&module.exports?require('../assets/port-watch-evidence.js'):root.PortWatchEvidence);if(typeof module==='object'&&module.exports)module.exports=E;else root.MilwaukeeWatchEvidence=E;})(typeof globalThis==='object'?globalThis:this,function(P){
'use strict';
// Broad reference boxes around the Milwaukee estuary and adjacent Lake Michigan.
// Not surveyed harbor/shore boundaries, a vessel approach direction, or a route.
const E=P.create({aliases:['MILWAUKEE','USMKE','US MKE','MILWAUKEE WI','MILWAUKEE WISCONSIN'],zones:[{id:'harbor',box:[42.990,-87.932,43.050,-87.865]},{id:'nearshore',box:[42.91,-87.865,43.15,-87.65]}]});
const viewpoints=Object.freeze([{id:'lakeshore',name:'Lakeshore State Park',point:Object.freeze([43.03161,-87.89603])},{id:'southshore',name:'South Shore Park',point:Object.freeze([42.993149,-87.878218])}].map(Object.freeze));
return Object.freeze({...E,viewpoints});
});
