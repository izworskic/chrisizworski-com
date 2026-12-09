'use strict';
// Hourly wind context uses a *dated* offshore pixel, not a surveyed normal
// or forecast water temperature. The apparent air values are untouched.
const {offshoreBearing,breezeSector}=require('./beach-feel.js');
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
function attachHourEvidence(hours,beach,water,now=new Date()){
 const point=beach?.reference||beach;
 const age=(now.getTime()-Date.parse(water?.observedAt||''))/3600000;
 const valid=water?.kind==='satellite'&&water.dataset==='GLSEA_ACSPO_GCS'&&
  finite(water.tempF,28.4,96.8)&&finite(water.distanceKm,.1,4)&&finite(age,0,36)&&
  finite(water.sampleLat,40,50)&&finite(water.sampleLon,-93,-75)&&
  finite(point?.lat,40,50)&&finite(point?.lon,-93,-75);
 const bearing=valid?offshoreBearing(point,{lat:water.sampleLat,lon:water.sampleLon}):null;
 return (Array.isArray(hours)?hours:[]).slice(0,12).map(h=>{
  const speed=finite(h.windMph,0,112)?h.windMph:null;
  const direction=typeof h.windFrom==='string'&&/^(N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW)$/.test(h.windFrom)?h.windFrom:null;
  const windExposure=breezeSector(direction,bearing,speed);
  return {...h,windMph:speed,windFrom:direction,windExposure,
   exposureBasis:windExposure==='unknown'?null:'Approximate direction to dated NOAA offshore water pixel; not surveyed shoreline orientation'};
 });
}
module.exports={attachHourEvidence};
