/* Shared Michigan garden seasonal heat viewer. No GPS. No inferred planting permission. */
(function(){
 'use strict';
 var place=document.getElementById('pnPlace');
 var button=document.getElementById('gardenThermalCheck');
 var output=document.getElementById('gardenThermalResults');
 if(!place||!button||!output)return;
function validSourceDate(value,now=new Date()){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const ms=Date.parse(value+'T00:00:00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)return false;
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
 const today=parts.year+'-'+parts.month+'-'+parts.day;
 const days=(Date.parse(today+'T00:00:00Z')-ms)/86400000;
 return value.slice(0,4)===today.slice(0,4)&&days>=1&&days<=5;
}
 var requestNumber=0;
 function reset(){
  requestNumber++;
  button.disabled=false;
  output.textContent='Location changed. Check accumulated warmth for this place.';
 }
 window.gardenHeatInvalidate=reset;
 place.addEventListener('input',reset);
 function requestForPlace(value){
  var label=String(value||'').trim();
  if(/^(?:48|49)[0-9]{3}$/.test(label))return 'zip='+encodeURIComponent(label);
  if(/^[0-9]{5}$/.test(label))return null;
  var slug=label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  return slug?'site='+encodeURIComponent(slug):null;
 }
 function matchesPlace(site,q){
  var params=new URLSearchParams(q),zip=params.get('zip');
  return zip?site?.id==='zip:'+zip&&site.zip===zip&&site.kind==='zcta-interior-point':
   site?.id===params.get('site')&&site.zip===null&&site.kind==='named-city';
 }
 button.addEventListener('click',async function(){
  var value=place.value.trim(),q=requestForPlace(value),seq=++requestNumber;
  if(!q){output.textContent='Choose a supported Michigan town or five-digit Michigan ZIP above.';return;}
  button.disabled=true;output.textContent='Reading official seasonal warmth at this reference point…';
  try{
   var r=await fetch('/api/garden-seasonal-heat?'+q,{headers:{accept:'application/json'}});
   var d=await r.json();
   if(seq!==requestNumber||place.value.trim()!==value)return;
   if(!r.ok){
    output.textContent=r.status===400?'This town is not on the shared city list. Enter its five-digit Michigan ZIP above for a matched reference point.':
     'Official seasonal heat unavailable. The garden planner will not guess the comparison.';
    return;
   }
   if(d?.schema!=='seasonal-heat-v1'||d?.provider!=='USA National Phenology Network'
       ||!(d.status==='AVAILABLE'&&Number.isFinite(d?.comparison?.anomalyGdd50F)&&d.comparison.referencePeriod==='1991-2020'||d.status==='PARTIAL'&&d.comparison===null)
       ||!Number.isFinite(d.totalGdd50F)||d.totalGdd50F<0
       ||d.modelNotObservation!==true||d.consumerScope!=='seasonal-context-only'
       ||!validSourceDate(d.asOfDate)||!Number.isFinite(d.location?.latitude)||!Number.isFinite(d.location?.longitude)
       ||d.location.latitude<41.5||d.location.latitude>48.6||d.location.longitude< -90.6||d.location.longitude> -82
       ||!matchesPlace(d.site,q))throw Error('UNVERIFIED_SEASON');
   var comparable=d.status==='AVAILABLE';
   var delta=comparable?d.comparison.anomalyGdd50F:null;
   var strong=document.createElement('strong');strong.textContent=Number(d.totalGdd50F).toFixed(1)+' °F·days since January 1';
   output.textContent='';output.appendChild(strong);
   var compare=comparable?' · '+(delta>0?'+':'')+Number(delta).toFixed(1)+
    ' °F·days versus the 1991–2020 reference. '+
    (delta>5?'More seasonal warmth than the reference.':delta< -5?'Less seasonal warmth than the reference.':'Near the reference.'):
    ' · Historical comparison not mapped for this location. No average-year comparison is available.';
   output.appendChild(document.createTextNode(' · Source date '+d.asOfDate+'. '+compare+
    ' The frost date and actual soil conditions still control planting.'));
  }catch(e){if(seq===requestNumber)output.textContent='The seasonal source cannot be verified right now. No comparison has been assumed.';}
  finally{if(seq===requestNumber)button.disabled=false;}
 });
})();
