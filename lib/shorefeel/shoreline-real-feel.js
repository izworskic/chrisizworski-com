'use strict';
// One shoreline interpretation across NWS, ECCC and (eventually) other approved
// area forecasts. The apparent temperature remains that of the named provider.
// NOAA's offshore water pixel can explain lake influence, never alter the number.
const {beachFeel}=require('./beach-feel.js');
const {normalizeLake,IDENTITY_SOURCE}=require('./nearshore-noaa.js');
const finite=x=>typeof x==='number'&&Number.isFinite(x);
function interpretShoreline({weather,water,beach,lake,provider,apparentF,apparentMethod,now=new Date()}){
 const point=beach?.reference||beach;
 const waterAt=Date.parse(water?.analysisAt||'');
 const waterAge=Number.isFinite(waterAt)&&Number.isFinite(now?.getTime?.())
   ?(now.getTime()-waterAt)/3600000:NaN;
 const expectedLake=normalizeLake(lake);
 const goodWater=expectedLake!==null&&water?.kind==='satellite'&&
   water.waterbodyVerified===true&&water.waterbodySource===IDENTITY_SOURCE&&
   normalizeLake(water.waterbody)===expectedLake&&finite(water.tempF)&&
   finite(water.sampleLat)&&finite(water.sampleLon)&&
   finite(water.distanceKm)&&water.distanceKm>=0&&water.distanceKm<=4&&
   waterAge>=0&&waterAge<=36;
 const qualified=goodWater?water:null;
 const ref=qualified?{lat:qualified.sampleLat,lon:qualified.sampleLon}:null;
 const normalized=weather&&{
  startsAt:weather.startsAt,tempF:weather.tempF,windMph:weather.windMph,
  windDirection:weather.windDirection,humidity:weather.humidity
 };
 const result=beachFeel(normalized,qualified,point,ref,now,
  {waterBody:lake==='Great Lakes'?'nearby Great Lakes water':'Lake '+lake,shoreWord:'lake'});
 const ready=result.status==='forecast-based'&&finite(apparentF);
 const validWater=ready&&!!qualified;
 const windStatus=validWater?result.windExposure:'unknown';
 const contrast=validWater?result.waterAirContrastF:null;
 const basis=(provider==='ECCC'?'ECCC nearby-city':'NWS land-area')+' forecast';
 const contrastNote=contrast===null?'':Math.abs(contrast)<0.1
  ?'The modeled area-air and analyzed offshore-water temperatures are approximately equal. '
  :'The '+basis+' air is '+Math.abs(contrast).toFixed(1)+'°F '+(contrast>=0?'warmer':'cooler')+' than that offshore-water analysis, NOT an on-sand air correction. ';
 const temporalCaveat='GLSEA is a daily analysis, not an hourly beach observation. Its analysis date is not the acquisition time of this pixel; NOAA may use source imagery within ±10 days, use a single image within ±2 days when a bracketing pair is unavailable, or fill gaps from neighboring pixels or the prior analysis. This cannot establish sub-daily lake-breeze onset or arrival. ';
 const prefix=validWater
  ?'NOAA GLSEA daily analyzed offshore water '+water.tempF.toFixed(1)+'°F, '+water.distanceKm+' km from the named shoreline, analysis date '+water.analysisAt+'. '+contrastNote+temporalCaveat
  :'No recent, sufficiently close NOAA GLSEA daily-analysis water pixel was verified. ';
 let label='Local lake influence not verified';
 let explanation='The '+basis+' gives a forecast air-comfort value, not a beach thermometer. With no trustworthy nearby lake-water reference, a temperature change at the sand cannot be calculated.';
 if(ready&&validWater){
  if(windStatus==='onshore'&&contrast>=8){
   label='Possible cooling from lake wind';
   explanation=prefix+'The '+basis+' wind direction points toward this beach from the nearest analyzed water. Lake moderation could make the exposed shore cooler than sheltered inland areas, but no measured or calibrated degree change is available.';
  }else if(windStatus==='onshore'&&contrast<=-8){
   label='Possible warming from lake wind';
   explanation=prefix+'The '+basis+' wind direction comes from the nearby analyzed water, which is warmer than forecast air. Shoreline moderation is plausible, but the size of any warming is not measured.';
  }else if(windStatus==='onshore'){
   label='Wind forecast from lake direction';
   explanation=prefix+'The '+basis+' wind is from the direction of the nearby analyzed water. This is not proof of a local lake breeze, and no degree correction is established.';
  }else if(windStatus==='offshore'){
   label='Wind forecast from land direction';
   explanation=prefix+'The '+basis+' wind points toward the nearby water. Lake-driven cooling is less directly indicated, but local shifts could still occur.';
  }else if(windStatus==='alongshore'){
   label='Wind forecast along the shore';
   explanation=prefix+'The '+basis+' wind runs approximately parallel to the direction of the nearest analyzed water. No local beach-air change can be inferred.';
  }else{
   explanation=prefix+'The '+basis+' has no sufficiently resolved wind direction for comparison. The lake effect on the sand is unknown.';
  }
 }
 return {
  status:ready?'forecast-based':'unavailable',version:'shorefeel-unified-evidence-v1',
  temperatureF:ready?apparentF:null,method:ready?apparentMethod:null,
  water:validWater?water:null,windExposure:windStatus,
  waterAirContrastF:contrast,origin:'Area meteorological forecast; separate NOAA offshore water analysis',
  lakeEffect:{status:validWater?'contextual':'unverified',label,explanation,
   bearingBasis:validWater?'Bearing to nearest valid NOAA water pixel, an approximation rather than surveyed coast orientation':'unavailable'},
  calibratedOnSand:false,beachAirCorrectionF:null,
  limitation:'NWS/ECCC apparent air comfort is based on area forecasts. GLSEA is a daily analyzed water product: its analysis time is not the per-pixel acquisition time, its input imagery may span ±10 days with a ±2-day fallback, and missing pixels may be filled. This daily product cannot resolve hourly lake-breeze onset or arrival. Wind direction and offshore water context cannot establish a numeric beach-air correction or a swimming-safety decision.'
 };
}
module.exports={interpretShoreline};
