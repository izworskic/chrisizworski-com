(function () {
  "use strict";
  // Fixed trail characteristics from the guide's source-linked reference set.
  // Missing technique or amenities are not inferred to be available.
  const trails = [
    {id:"huron",name:"Huron Meadows",region:"southeast",place:"Brighton · Southeast",fits:["classic","skate","snowmaking"],note:"Classic, skate and Bucks Run snowmaking.",url:"https://www.metroparks.com/park-closures/",linkText:"Check park closures ↗"},
    {id:"forbush",name:"Forbush Corner Nordic",region:"north",place:"Frederic · Northern Lower",fits:["classic","skate","rentals","snowmaking"],note:"Classic, skate, rentals and snowmaking.",url:"https://www.forbushcorner.com/nordicPulse.html",linkText:"Open operator grooming report ↗"},
    {id:"vasa",name:"Vasa Pathway",region:"north",place:"Traverse City",fits:[],note:"Groomed 3K–25K loops; confirm technique.",url:"https://traversetrails.org/trails/vasa-pathway/",linkText:"Open trail information ↗"},
    {id:"tisdale",name:"Tisdale Triangle",region:"north",place:"Roscommon",fits:[],note:"Mostly flat, 8.4-mile pathway; confirm grooming.",url:"https://www.michigan.gov/recsearch/trails/tisdale-triangle-pathway",linkText:"Open DNR trail information ↗"},
    {id:"cadillac",name:"Cadillac Pathway",region:"north",place:"Cadillac",fits:[],note:"Six-loop trail system; confirm current grooming.",url:"https://cadillacpathway.org/",linkText:"Open pathway information ↗"},
    {id:"wildwood",name:"Wildwood Hills",region:"north",place:"Indian River",fits:["classic"],note:"Classic-only grooming; no skate skiing.",url:"https://www.michigan.gov/recsearch/trails/wildwood-hills-pathway",linkText:"Open DNR trail information ↗"},
    {id:"blueberry",name:"Blueberry Ridge",region:"up",place:"Marquette · Upper Peninsula",fits:["lighted"],note:"Lighted loop and warming hut; confirm current access.",url:"https://www.travelmarquette.com/things-to-do/winter-activities/trail-conditions/",linkText:"Open local trail conditions ↗"},
    {id:"algonquin",name:"Algonquin Pathway",region:"up",place:"Sault Ste. Marie · Upper Peninsula",fits:["lighted"],note:"Lighted loop; confirm current grooming.",url:"https://www.michigan.gov/recsearch/trails/algonquin-pathway",linkText:"Open DNR trail information ↗"}
  ];
    function matches(region,fit){return trails.filter(t=>(region==="all"||region===t.region)&&(fit==="all"||t.fits.includes(fit)));}
  function ageHours(reportTime,now){
    if(typeof reportTime!=="string"||!reportTime.trim()||!Number.isFinite(now))return null;
    const stamp=Date.parse(reportTime);
    if(!Number.isFinite(stamp)||stamp>now)return null;
    return (now-stamp)/3600000;
  }
  function verdict({report="unknown",reportTime="",operatorConfirmed=false,forecastChecked=false,trailId="",now=Date.now()}={}){
    const age=ageHours(reportTime,now);
    const known=trails.some(t=>t.id===trailId);
    const info={ageHours:age};
    if(!known||report==="unknown"||age===null||operatorConfirmed!==true)return {...info,state:"caution",detail:"Current grooming is unverified. Confirm the operator report still applies to your planned visit."};
    if(report==="closed")return {...info,state:"no-go",detail:"You confirmed the operator currently reports closure or unsuitable conditions for your planned visit. Choose a backup."};
    if(report!=="open"||forecastChecked!==true)return {...info,state:"caution",detail:"Confirm the forecast and access for your intended visit before committing."};
    return {...info,state:"go",detail:"You confirmed the operator report applies to your planned visit and checked the forecast. Recheck before departure; this is not a safety or opening guarantee."};
  }
  if(typeof module==="object"&&module.exports){module.exports={matches,ageHours,verdict};return;}
  const $=id=>document.getElementById(id);
  const desk=$("xc-weekend-planner");
  if(!desk)return;
  const region=$("xc-region"),fit=$("xc-fit"),list=$("xc-match-list"),trail=$("xc-trail"),report=$("xc-report"),time=$("xc-report-time"),operatorCurrent=$("xc-operator-current"),forecast=$("xc-forecast-check");
  function resetEvidence(){report.value="unknown";time.value="";operatorCurrent.checked=false;forecast.checked=false;}
  function renderVerdict(){
    const v=verdict({report:report.value,reportTime:time.value,operatorConfirmed:operatorCurrent.checked,forecastChecked:forecast.checked,trailId:trail.value});
    const label={go:"GO · Your checks support planning",caution:"CAUTION · Verify before travel","no-go":"NO-GO · Choose a backup"};
    $("xc-verdict").dataset.state=v.state;$("xc-verdict").textContent=label[v.state];
    $("xc-verdict-announcement").textContent=label[v.state]+". "+v.detail;
    $("xc-verdict-detail").textContent=v.detail;
    $("xc-report-age").textContent=v.ageHours===null?"Report time: unverified (missing, invalid or future time).":"Report age: "+v.ageHours.toFixed(1)+" hours · entered by you. Confirm this is still the operator’s current report for your planned visit.";
  }
  function renderMatches(){
    const found=matches(region.value,fit.value);
    list.replaceChildren();trail.replaceChildren();resetEvidence();
    for(const t of found){
      const a=document.createElement("article"),p=document.createElement("span"),h=document.createElement("h3"),n=document.createElement("p"),link=document.createElement("a"),option=document.createElement("option");
      p.className="xc-region-label";p.textContent=t.place;h.textContent=t.name;n.textContent=t.note;
      link.href=t.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=t.linkText||"Open official trail information ↗";a.append(p,h,n,link);list.append(a);
      option.value=t.id;option.textContent=t.name;trail.append(option);
    }
    $("xc-match-note").textContent=found.length?found.length+" matching trail"+(found.length===1?"":"s")+" in this reference set. Capabilities are not current operations.":"No documented match in these eight trails. Try another region or requirement, or check the larger live XC map.";
    $("xc-trip-check").hidden=found.length===0;
    renderVerdict();
    if(!found.length)$("xc-verdict-detail").textContent="No documented match for these filters. Try another region or requirement; this is not evidence that no suitable trails exist.";
  }
  $("xc-choices").hidden=false;
  region.addEventListener("change",renderMatches);fit.addEventListener("change",renderMatches);
  trail.addEventListener("change",()=>{resetEvidence();renderVerdict();});
  [report,time,operatorCurrent,forecast].forEach(el=>el.addEventListener("change",renderVerdict));
  $("xc-reset").addEventListener("click",()=>{resetEvidence();renderVerdict();});
  // Re-evaluate when returning to the page and while a report ages in an open tab.
  window.addEventListener("focus",()=>{if(trail.value)renderVerdict();});
  window.setInterval(()=>{if(trail.value)renderVerdict();},60000);
  renderMatches();
})();
