/* Historical Michigan freeze evidence, not a daily forecast or a plant safety guarantee. */
(function(root){
'use strict';
var K=root.GardenKit;
var FALL=['alpena','ann-arbor','bad-axe','battle-creek','bay-city','big-rapids','cadillac','cheboygan','detroit-city','detroit-metro','east-tawas','escanaba','flint','gladwin','grand-haven','grand-rapids','grayling','holland','houghton','houghton-lake','iron-mountain','ironwood','jackson','kalamazoo','lansing','ludington','marquette-wso','midland','monroe','mt-clemens','mt-pleasant','munising','muskegon','newberry','pontiac','port-huron','saginaw','sault-ste-marie','south-haven','traverse-city','vanderbilt','west-branch'];
// This is the existing published fall coverage (same as Plant Now). Dates are approximate
// editorial reference values, not independently verified station-level NOAA normals.
function strictDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 var year=Number(value.slice(0,4)),ms=Date.parse(value+'T00:00:00Z');
 if(year<2000||year>2100||!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)return null;
 return {iso:value,year:year,day:K.fromISO(value),label:value.slice(5)==='02-29'?'Feb 29':K.fmt(K.fromISO(value))};
}
function today(now){
 var p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now||new Date()).map(function(x){return [x.type,x.value]}));
 var iso=p.year+'-'+p.month+'-'+p.day, result=strictDate(iso);
 if(result&&iso.slice(5)==='02-29')result.label='Feb 29';
 return result;
}
function fall(st){return FALL.indexOf(st.s)>=0?K.parse(st.ff):null;}
function spring(st,d){
 var a=K.parse(st.p75),m=K.parse(st.p50),c=K.parse(st.p25),record=K.parse(st.lx);
 if(d>K.parse('Jul 31'))return {code:'OUT_OF_SEASON',probability:null,range:null};
 if(d===a||d===m||d===c)return {code:'PUBLISHED',probability:d===a?75:d===m?50:25,range:null};
 if(d<a)return {code:'EARLIER',probability:null,range:[75,100]};
 if(d<m)return {code:'BETWEEN',probability:null,range:[50,75]};
 if(d<c)return {code:'BETWEEN',probability:null,range:[25,50]};
 // Do not infer a 2%, 10% or zero probability from the historical extreme.
 return {code:d<record?'BEFORE_RECORD':d===record?'RECORD':'AFTER_RECORD',probability:null,range:null};
}
function exportYear(st,selected,now){
 if(selected)return selected.year;
 var f=fall(st);
 return now.year+(now.day>(f===null?K.parse('Jul 31'):f)?1:0);
}
function calendar(st){
 var e=[{from:K.parse(st.p75),to:K.parse(st.p75),title:'Historical freeze risk: 75 percent date',note:st.n+' station. A 32 F or lower temperature still occurs on or after this date in about 3 of 4 springs.'},{from:K.parse(st.p50),to:K.parse(st.p50),title:'Median last spring freeze',note:st.n+' station. About half of springs still freeze on or after this date. Check soil and the local forecast before planting.'},{from:K.parse(st.p25),to:K.parse(st.p25),title:'Cautious spring planning date',note:st.n+' station. About 1 in 4 springs still freeze on or after this date. Not a safe planting guarantee.'}];
 var f=fall(st);if(f!==null)e.push({from:f,to:f,title:'Approximate first fall frost reference',note:st.n+' area. Curated typical date, not a station-specific probability or forecast. Check local weather and cover tender crops.'});return e;
}
root.MIFrostEvidence={strictDate:strictDate,today:today,fall:fall,spring:spring,exportYear:exportYear,calendar:calendar,FALL_PUBLISHED:FALL.slice()};
})(typeof window!=='undefined'?window:globalThis);
