'use strict';
// A transportation reference is not a surveyed driveway or a live open-status feed.
const references=[
 {id:'huetter-WB',source:'https://itd.idaho.gov/news/more-closures-planned-now-and-in-october-as-itd-prepares-for-major-i-90-traffic-shift/',markers:['westbound rest area','closed to all traffic'],kind:'dated closure notice'},
 {id:'huetter-operator',source:'https://www.ksswcd.org/huetter-inspection-station',markers:['huetter','weigh station','rest area'],kind:'operator facility locator'},
 {id:'cedars-operator',source:'https://www.ksswcd.org/cedars-inspection-station',markers:['cedars','west of exit 34','turnout'],kind:'operator highway locator'},
 {id:'alpine-port',source:'https://whp.wyo.gov/commercial-carrier/ports-of-entry',markers:['alpine','307-654-7569'],kind:'transportation facility identity'},
 {id:'alpine-ais',source:'https://wgfd.wyo.gov/Fishing-and-Boating/Aquatic-Invasive-Species-Prevention/AIS-Inspection-Locations/Alpine',markers:['alpine','port of entry'],kind:'inspection facility identity'}
];
function classify(ref,text){
 const plain=text.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').toLowerCase();
 return ref.markers.every(t=>plain.includes(t))?'reference-delivered':'reference-unverified';
}
async function probeEntrances(get){
 const out=[];
 for(const ref of references){
  try{
   const r=await get(ref.source);
   out.push({id:ref.id,source:ref.source,kind:ref.kind,status:classify(ref,r.body),checkedAt:r.started,sha256:r.sha256,entranceGeometry:null,entranceAccepted:false});
  }catch(e){out.push({id:ref.id,source:ref.source,kind:ref.kind,status:'unavailable',error:e.message,entranceGeometry:null,entranceAccepted:false});}
 }
 return out;
}
module.exports={references,classify,probeEntrances};
