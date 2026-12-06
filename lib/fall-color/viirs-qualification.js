"use strict";
// Offline source qualification only. No live consumer or forecast activation.
const products=Object.freeze({
  "VJ213A4N": {
    "platform": "NOAA-21",
    "version": "002",
    "windowDays": 8,
    "role": "operational"
  },
  "VJ113A4N": {
    "platform": "NOAA-20",
    "version": "002",
    "windowDays": 8,
    "role": "operational"
  },
  "VJ113A1": {
    "platform": "NOAA-20",
    "version": "002",
    "windowDays": 16,
    "role": "historical"
  }
});
function isoDay(value){if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error("invalid date");const ms=Date.parse(value+"T00:00:00Z");if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)throw Error("invalid date");return ms;}

function anchorTile(lat,lon){if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>=90||lon< -180||lon>=180)throw Error("invalid anchor");const h=Math.floor((180+lon*Math.cos(lat*Math.PI/180))/10),v=Math.floor((90-lat)/10);return "h"+String(h).padStart(2,"0")+"v"+String(v).padStart(2,"0");}

function planNrt(day,regions){const ms=isoDay(day),year=new Date(ms).getUTCFullYear(),doy=String(1+(ms-Date.UTC(year,0,1))/86400000).padStart(3,"0");if(!Array.isArray(regions)||!regions.length||new Set(regions.map(r=>r.id)).size!==regions.length||regions.some(r=>typeof r.id!=="string"||!r.id))throw Error("invalid region list");const tiles={};for(const r of regions){const tile=anchorTile(r.lat,r.lon);(tiles[tile]??=[]).push(r.id);}return Object.keys(products).filter(p=>products[p].role==="operational").flatMap(product=>Object.keys(tiles).sort().map(tile=>{const filename=`${product}.A${year}${doy}.${tile}.002.h5`;return {product,platform:products[product].platform,nominalDate:day,tile,anchorRegions:tiles[tile],filename,index:`https://nrt3.modaps.eosdis.nasa.gov/archive/allData/5200/${product}/${year}/${doy}/`,scope:"anchor discovery only; not forest coverage"};}));}

function inspectIndex(html,entry){if(typeof html!=="string"||!entry||typeof entry.filename!=="string")throw Error("invalid index input");const hits=[...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1]).filter(h=>h===entry.filename||h===entry.index+entry.filename);return {status:hits.length===1?"LISTED":hits.length>1?"AMBIGUOUS":"NOT_LISTED",filename:entry.filename,downloadUrl:hits.length===1?entry.index+entry.filename:null,pixelEvidence:false};}

function validateObservation(record,asOf,policy){const fail=reason=>({status:"UNAVAILABLE",reason,ndvi:null,eligibleForForecast:false});let now,start,end,retrieved,oldest,newest;try{now=isoDay(asOf);start=isoDay(record.windowStart);end=isoDay(record.windowEnd);retrieved=isoDay(record.retrievedDay);oldest=isoDay(record.oldestPixelDay);newest=isoDay(record.newestPixelDay);}catch{return fail("invalid-or-missing-date");}const p=products[record.product];if(!p||record.platform!==p.platform||record.version!==p.version||record.units!=="1"||record.evidenceKind!=="source-native-pixel-extraction")return fail("source-contract");if(end-start!==(p.windowDays-1)*86400000||oldest<start||newest>end||oldest>newest||end>retrieved||retrieved>now)return fail("chronology");if(!Array.isArray(policy?.regionIds)||!policy.regionIds.includes(record.regionId)||typeof policy.maskVersion!=="string"||!policy.maskVersion||record.maskVersion!==policy.maskVersion||typeof policy.qaVersion!=="string"||!policy.qaVersion||record.qaVersion!==policy.qaVersion)return fail("region-mask-or-qa");if(!Array.isArray(record.granuleSha256)||!record.granuleSha256.length||record.granuleSha256.some(x=>typeof x!=="string"||!/^[a-f0-9]{64}$/.test(x))||new Set(record.granuleSha256).size!==record.granuleSha256.length)return fail("provenance");if(!Number.isSafeInteger(record.forestPixels)||record.forestPixels<=0||!Number.isSafeInteger(record.validPixels)||record.validPixels<0||record.validPixels>record.forestPixels)return fail("pixel-count");if(!Number.isSafeInteger(policy.minValidPixels)||policy.minValidPixels<1||!Number.isFinite(policy.minValidFraction)||policy.minValidFraction<=0||policy.minValidFraction>1||!Number.isFinite(policy.maxWindowAgeDays)||policy.maxWindowAgeDays<0||!Number.isFinite(policy.maxPixelAgeDays)||policy.maxPixelAgeDays<0)return fail("unqualified-policy");const fraction=record.validPixels/record.forestPixels;if(record.validPixels<policy.minValidPixels||fraction<policy.minValidFraction)return {status:"PARTIAL",reason:"insufficient-forest-coverage",ndvi:null,eligibleForForecast:false};if(!Number.isFinite(record.ndvi)||record.ndvi< -1||record.ndvi>1)return fail("ndvi-range");const stale=(now-end)/86400000>policy.maxWindowAgeDays||(now-oldest)/86400000>policy.maxPixelAgeDays;return {status:stale?"STALE":"AVAILABLE",reason:stale?"observation-age":"shadow-only",ndvi:record.ndvi,eligibleForForecast:false};}

function reconcile(records,asOf,policy){if(!Array.isArray(records))throw Error("invalid records");const keys=records.map(r=>JSON.stringify([r?.regionId,r?.product,r?.windowEnd]));return records.map((r,i)=>keys.filter(k=>k===keys[i]).length!==1?{status:"UNAVAILABLE",reason:"ambiguous-duplicate",ndvi:null,eligibleForForecast:false}:validateObservation(r,asOf,policy));}
module.exports={products,isoDay,anchorTile,planNrt,inspectIndex,validateObservation,reconcile};
