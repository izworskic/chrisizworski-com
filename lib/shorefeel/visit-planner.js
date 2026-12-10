'use strict';
// Preserve source wind values. A nearest offshore pixel is not a surveyed
// shoreline normal or proof that the pixel belongs to the same local bay.
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const directions=/^(N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW)$/;
function attachHourEvidence(hours,beach,water,now=new Date()){
 return (Array.isArray(hours)?hours:[]).slice(0,12).map(h=>{
  const windMph=finite(h.windMph,0,112)?h.windMph:null;
  const windFrom=typeof h.windFrom==='string'&&directions.test(h.windFrom.toUpperCase())?h.windFrom.toUpperCase():null;
  return {...h,windMph,windFrom,windExposure:'unknown',exposureBasis:null};
 });
}
module.exports={attachHourEvidence};
