(function(root){
  "use strict";
  const arnold="https://www.arnoldtransitcompany.com/", shepler="https://www.sheplersferry.com/";
  const routes={
    sheplers:{name:"Shepler’s Ferry",lead:60,ride:16,book:shepler+"ticket-options/"},
    arnold:{name:"Arnold Fast Ferry",lead:45,ride:25,book:arnold+"summer-ferry-rates/"},
    classic:{name:"Arnold Classic",lead:45,ride:40,book:arnold+"summer-ferry-rates/"},
    winter:{name:"Arnold Winter Ferry",lead:45,ride:null,book:arnold+"winter-rates/"}
  };
  const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  function plus(day,n){
    return new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
  }
  function eastern(){
    const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",year:"numeric",month:"2-digit",
      day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    return {today:`${p.year}-${p.month}-${p.day}`,now:Number(p.hour)*60+Number(p.minute)};
  }
  // Compare check dates to the reader's Michigan day, independently of the trip dates.
  function fresh(entry,today){
    return entry && validDate(entry.checked) && entry.checked<=today && entry.checked>=plus(today,-7);
  }
  function fare(entry,date,back,today){
    if(!fresh(entry,today))return null;
    const r=entry.data;
    const amount=x=>Number.isFinite(x)&&x>0&&x<=150;
    if(!validDate(r?.start)||!validDate(r.end)||date<r.start||back>r.end||
       ![r.adult,r.kid,r.militaryAdult,r.militaryKid,r.bike,r.dayPark,r.nightPark].every(amount)||
       !(r.fee===null||amount(r.fee)))return null;
    return r;
  }
  function timetable(entry,day,direction,today){
    if(!fresh(entry,today)||!Array.isArray(entry.data))return null;
    const matches=entry.data.filter(r=>validDate(r.start)&&validDate(r.end)&&day>=r.start&&day<=r.end);
    if(matches.length!==1)return null;
    const row=matches[0], times=row[direction];
    if(!Array.isArray(times)||!times.every(t=>Number.isInteger(t)&&t>=0&&t<1440))return null;
    const sunday=new Date(day).getUTCDay()===0;
    return {closed:row.closed===true,conflict:row.conflict===true,
      times:times.filter(t=>!(sunday&&row.exceptSunday?.includes(t)))};
  }
  function price(r,id,input,nights){
    if(!r)return {total:null};
    const {adults,kids,age4,infants,bikes,military}=input;
    const child=military?r.militaryKid:r.kid;
    const adult=military?r.militaryAdult:r.adult;
    const passenger=adult*adults+child*(kids+(id==="sheplers"?0:age4));
    const passengerMin=adult*adults+child*(r.childConflict?0:kids);
    const parkCost=input.parking==="none"?0:nights?r.nightPark*nights:r.dayPark;
    const bikeCost=bikes*r.bike;
    const subtotal=passenger+bikeCost+parkCost, minSubtotal=passengerMin+bikeCost+parkCost;
    const fees=r.fee===null?null:r.fee*(adults+kids+age4+infants);
    return {adult,child,subtotal,minSubtotal,fees,passenger,passengerMin,parkCost,bikeCost,
      total:subtotal+(fees||0),priceUncertain:subtotal!==minSubtotal};
  }
  function compare(input,feed,clock=eastern()){
    const {date,origin,priority,arrive}=input;
    const {today,now}=clock;
    const nights=input.trip==="overnight"?Number(input.nights):0;
    const invalid={status:"invalid",options:[]};
    if(!validDate(date)||date<today||!Number.isInteger(nights)||nights>14||
       nights<(input.trip==="overnight"?1:0))return invalid;
    const party={...input};
    for(const k of ["adults","kids","age4","infants","bikes"]){
      const n=Number(input[k]??0);
      if(!Number.isInteger(n)||n<(k==="adults"?1:0)||n>30)return invalid;
      party[k]=n;
    }
    if(feed?.schema!==1||!feed.fares||!feed.schedules)return {status:"offline",options:[]};
    const back=plus(date,nights), options=[], closures=[];
    const arrival=arrive?Number(arrive.slice(0,2))*60+Number(arrive.slice(3,5)):0;
    for(const port of ["mackinaw","stignace"]){
      for(const [id,route] of Object.entries(routes)){
        if(port==="mackinaw"&&["winter","classic"].includes(id))continue;
        const key=id+"-"+port;
        const prices=feed.fares[key], schedule=feed.schedules[key];
        const r=fare(prices,date,back,today);
        const depart=timetable(schedule,date,"out",today), home=timetable(schedule,back,"back",today);
        if(depart?.closed||home?.closed){
          closures.push({route,day:depart?.closed?date:back});
          continue;
        }
        if(!r&&!(depart&&home))continue;
        const ready=Math.max(arrival,date===today?now:0)+route.lead;
        // Allow a half hour to line up on the island. Winter ride length is variable.
        const minimum=(route.ride||60)+30;
        const returns=home?.times||[];
        const out=(depart?.times||[]).filter(t=>t>=ready&&(nights||returns.some(b=>b>t+minimum)));
        const paired=Boolean(out.length&&returns.length);
        const title=port==="mackinaw"?"Mackinaw City":"St. Ignace";
        const natural=origin==="either"||(origin==="lower"?port==="mackinaw":port==="stignace");
        options.push({id,port,key,title,route,r,date,back,nights,party,natural,out,returns,minimum,paired,
          partial:!(depart&&home), conflict:depart?.conflict||home?.conflict,
          fareCheck:r?prices.checked:null, timeCheck:depart&&home?schedule.checked:null,
          ...price(r,id,party,nights)});
      }
    }
    options.sort((a,b)=>{
      if(a.paired!==b.paired)return a.paired?-1:1;
      if(Boolean(a.r)!==Boolean(b.r))return a.r?-1:1;
      if(priority==="classic"&&(a.id==="classic")!==(b.id==="classic"))return a.id==="classic"?-1:1;
      if(priority!=="price"&&a.natural!==b.natural)return a.natural?-1:1;
      return a.total-b.total||a.route.lead-b.route.lead;
    });
    return {status:options.length?"ok":closures.length?"closed":"season",options,closures,back};
  }
  if(typeof module!=="undefined"&&module.exports){
    module.exports={eastern,fare,price,routes,compare};
    return;
  }
  root.MackinacFerryPrice=compare;
  if(typeof document==="undefined")return;
  const el=id=>document.getElementById("ferry-"+id);
  const form=el("form"),results=el("results");
  if(!form||!results)return;
  const dollar=n=>n.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0,maximumFractionDigits:2});
  const range=(lo,hi)=>lo===hi?dollar(hi):dollar(lo)+"–"+dollar(hi);
  const day=s=>new Date(s+"T12:00Z").toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric"});
  const clock=t=>`${Math.floor(t/60)%12||12}:${String(t%60).padStart(2,"0")} ${t<720?"AM":"PM"}`;
  const link=(url,label)=>`<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
  const directions=(address,label)=>link("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(address+", MI"),label+" ↗");
  const row=(label,value)=>`<div class="ferry-line"><span>${label}</span><strong>${value}</strong></div>`;
  let feed, comparison, loading=true;
  function read(){
    const v={};
    for(const k of ["date","origin","trip","nights","adults","kids","age4","infants","bikes","parking","priority","arrive"])v[k]=el(k).value;
    for(const k of ["military","pets","luggage"])v[k]=el(k).checked;
    return v;
  }
  function terminal(o){
    const mc=o.port==="mackinaw", s=o.id==="sheplers", winter=o.id==="winter";
    const slug=mc?"mackinaw-city":"st-ignace";
    const season=winter?"winter":"summer";
    const schedule=s?shepler+slug+"-schedule/":arnold+season+"-schedule/";
    const parking=s?shepler+slug+"-parking/":arnold+season+"-parking/";
    const dock=s?(mc?"556 E. Central Ave":"601 N. State St"):mc?"801 S. Huron St":o.id==="arnold"?"587 N. State St":"99 N. State St";
    const help=o.party.luggage||o.party.bikes;
    let first=dock, text="";
    if(o.party.parking==="none")text="Go straight to the ferry dock.";
    else if(s&&!mc)text=o.nights?"Stop at the dock first for luggage and unloading. Then park at 736 N. State St and shuttle back.":"Use the day lot at the dock.";
    else if(s){
      const lot=o.nights?"199 Wendell St":"311 S. Nicolet St";
      if(help)text=`Unload at the dock first. Then go to ${lot} for standard parking.`;
      else{first=lot;text=`Park here and take the shuttle to ${dock}. For help unloading, stop at the dock first.`;}
    }else if(winter){
      text="Use the Classic Dock and register your vehicle. The estimate uses the McGregor lot.";
      if(o.r?.freeLot)text+=` The Railroad lot is free with registration. Subtract ${dollar(o.parkCost)} if you use it. Shuttle capacity is limited.`;
    }else text="This is the dock. Use Arnold’s lot map to find standard parking and a shuttle.";
    if(o.party.pets)text+=s?" Leash or cage your pet.":" Check Arnold’s pet rules before leaving.";
    return `<div class="ferry-stop"><strong>${first}, ${o.title}</strong> ${directions(first+", "+o.title,"Directions")}<br>${text}</div>
      <div class="ferry-actions">${link(o.route.book,"Fares & tickets")} ${link(schedule,"Full timetable")} ${link(parking,"Parking map")}</div>`;
  }
  function receipt(o){
    const p=o.party;
    if(!o.r)return "<p>Prices for this trip need confirmation. Check fares and parking with the operator.</p>";
    const adultTotal=o.adult*p.adults;
    return `<details class="ferry-receipt"><summary>Round-trip cost breakdown</summary>
      ${row(p.adults+" adult(s) × "+dollar(o.adult),dollar(adultTotal))}
      ${p.kids?row(p.kids+" age 5–12 × "+dollar(o.child),range(o.r.childConflict?0:p.kids*o.child,p.kids*o.child)):""}
      ${p.age4?row(p.age4+" age four",range(0,o.id==="sheplers"?0:p.age4*o.child)):""}
      ${p.infants?row(p.infants+" age 0–3",dollar(0)):""}
      ${p.bikes?row(p.bikes+" bike(s) × "+dollar(o.r.bike),dollar(o.bikeCost)):""}
      ${row(p.parking==="none"?"No vehicle":o.nights?o.nights+" night(s) × "+dollar(o.r.nightPark):"Day parking",dollar(o.parkCost))}
      ${row("Booking fees",o.fees===null?"Extra at checkout":dollar(o.fees))}
      ${o.fees!==null?`<p>Includes ${dollar(o.r.fee)} per passenger ticket, including young children’s tickets.</p>`:""}
      ${p.military?"<p>Bring military ID to the ticket office. Verify eligibility for each traveler.</p>":""}
      <p>Excludes tolls, premium parking and special equipment.</p></details>`;
  }
  function select(label,key,values,selected){
    return `<label>${label}<select data-time="${key}">${values.map(t=>
      `<option value="${t}"${t===selected?" selected":""}>${clock(t)}</option>`).join("")}</select></label>`;
  }
  function times(o,leave,returnTime){
    if(!o.paired)return `<p class="ferry-note">${o.partial?"We couldn’t verify both schedules. Check the operator before choosing a boat.":"No regular round trip fits that arrival and boarding time. Check for extra boats or choose another date."}</p>`;
    const depart=o.out.includes(leave)?leave:o.out.find(t=>t>=540)??o.out[0];
    const choices=o.returns.filter(t=>o.nights||t>depart+o.minimum);
    const home=choices.includes(returnTime)?returnTime:choices.find(t=>t>=1020)??choices.at(-1);
    const usable=home-depart-o.minimum;
    const stay=o.nights?`Return ${day(o.back)}`:o.route.ride?
      `About ${Math.floor(usable/60)}h ${usable%60}m on the island`:"Winter crossing time varies";
    const detail=o.route.ride?`Allows ${o.route.ride} min to cross and 30 min to line up for the return.`:"Leaves at least 90 minutes between winter boats. Check ice and weather with Arnold.";
    return `<div class="ferry-fields">${select("To island · ET","out",o.out,depart)}${select("From island · ET","back",choices,home)}</div>
      <p class="ferry-stay">${stay}</p><p class="ferry-caption">Reach the port by ${clock(depart-o.route.lead)}. ${o.nights?"":detail}</p>`;
  }
  function card(o,i){
    const cost=o.r?range(o.minSubtotal+(o.fees||0),o.total):"Check fare";
    return `<article class="ferry-option" id="crossing-${o.key}" data-index="${i}">
      <div class="ferry-top"><div><span class="port">${o.title}</span><h3>${o.route.name}</h3></div>
      <div class="ferry-cost"><strong>${cost}</strong>${o.r?(o.fees===null?"plus booking fees":"estimated total"):""}</div></div>
      ${o.priceUncertain?`<p class="ferry-note">${o.r.childConflict&&o.party.kids?"Arnold’s Classic child fares disagree. ":""}${o.party.age4?"Arnold’s age-four fare is unclear. ":""}Confirm the child fare before purchase.</p>`:""}
      ${o.conflict?"<p class='ferry-note'>Arnold’s printed and online schedules disagree. Only matching times are shown.</p>":""}
      <div class="ferry-times">${times(o)}</div>
      ${receipt(o)}
      ${!o.natural?'<p class="ferry-note">Across the bridge from you. <a href="/mackinac-bridge-tolls/">Check the toll</a>.</p>':""}
      ${terminal(o)}
      <p class="ferry-caption">${[o.fareCheck&&"Fares checked "+day(o.fareCheck),o.timeCheck&&"Times checked "+day(o.timeCheck)].filter(Boolean).join(" · ")}</p>
    </article>`;
  }
  function comparisonLinks(options){
    const available=options.filter(o=>o.r&&o.paired);
    if(available.length<2)return "";
    let note="";
    const near=available.filter(o=>o.natural).sort((a,b)=>a.total-b.total)[0];
    const far=available.filter(o=>!o.natural).sort((a,b)=>a.total-b.total)[0];
    if(near&&far&&near.total>far.total&&!near.priceUncertain&&!far.priceUncertain&&
       near.party.parking!=="none"&&!available.some(o=>o.priceUncertain)){
      note=`<p>${far.route.name} across the bridge is ${dollar(near.total-far.total)} less than ${near.route.name} on your side before unlisted fees. Check the <a href="/mackinac-bridge-tolls/">round-trip toll</a> and extra drive before you switch ports.</p>`;
    }
    return `<aside class="ferry-comparison" aria-label="Other ferry prices for this trip">
      <h3>Compare this trip by port</h3>
      ${["mackinaw","stignace"].map(port=>{
        const group=available.filter(o=>o.port===port);
        if(!group.length)return "";
        return `<strong>${group[0].title}</strong><div class="ferry-choices">${group.map(o=>{
          const cost=range(o.minSubtotal+(o.fees||0),o.total);
          return `<a href="#crossing-${o.key}">${o.route.name} ${cost}${o.fees===null?"+":""}</a>`;
        }).join("")}</div>`;
      }).join("")}
      <small>+ means booking fees are extra. Ranges reflect uncertain child prices.</small>${note}
    </aside>`;
  }
  function render(){
    const v=read(), et=eastern();
    // A cached build may outlive a failed collection. Retain the undated port guidance.
    const snapshot=document.querySelector("[data-ferry-snapshot]");
    if(snapshot&&!fresh({checked:snapshot.dataset.ferrySnapshot},et.today))snapshot.remove();
    el("nights-label").hidden=el("nights").disabled=v.trip!=="overnight";
    el("date").min=et.today;
    comparison=null;
    if(!form.checkValidity()){
      results.innerHTML="<p>Use today or a future date and whole numbers for travelers, nights and bikes.</p>";
      return;
    }
    if(loading){results.textContent="Checking published fares and timetables…";return;}
    comparison=compare(v,feed,et);
    const {status,options,closures}=comparison;
    if(status!=="ok"){
      const message=status==="closed"?`${closures[0].route.name} lists no service on ${day(closures[0].day)}.`:
        status==="offline"?"The ferry update is unavailable. Use the official links below.":
        "We don’t have verified round-trip prices or times covering both dates. Check the operators below.";
      results.innerHTML=`<div class="ferry-alert"><h2>${day(v.date)}</h2><p>${message}</p>${status==="season"?'<a href="#ferry-prices">See published fares and their dates</a>':""}${status==="closed"?'<button type="button" data-next>Try the next day</button>':""}</div>`;
      return;
    }
    results.innerHTML=`<div class="ferry-heading"><h2>${options.length===1?"Your crossing":"Compare crossings"}</h2>
      <span>${day(v.date)}</span></div>
      ${!options.some(o=>o.paired)&&v.date===et.today?'<button type="button" data-next>See tomorrow’s boats →</button>':""}
      ${card(options[0],0)}
      ${comparisonLinks(options)}
      ${options.slice(1).map((o,i)=>card(o,i+1)).join("")}
      <p class="ferry-caption">Scheduled direct crossings only. Extra, bridge and holiday trips may run. Tickets don’t reserve a specific departure. Check service alerts before leaving.</p>`;
  }
  results.addEventListener("change",event=>{
    const field=event.target.dataset.time;
    if(!field)return;
    const article=event.target.closest("article"), box=article.querySelector(".ferry-times");
    const o=comparison.options[Number(article.dataset.index)];
    box.innerHTML=times(o,Number(box.querySelector('[data-time="out"]').value),Number(box.querySelector('[data-time="back"]').value));
    box.querySelector(`[data-time="${field}"]`).focus({preventScroll:true});
  });
  results.addEventListener("click",e=>{
    if(!e.target.closest("[data-next]"))return;
    el("date").value=plus(el("date").value,1);
    render();
    results.focus();
  });
  form.addEventListener("input",render);
  form.addEventListener("submit",e=>{
    e.preventDefault();
    render();
    results.focus({preventScroll:true});
    results.scrollIntoView({block:"start"});
    if(!comparison?.options.some(o=>o.r))return;
    const p=comparison.options[0].party;
    try{root.gtag?.("event","mackinac_ferry_quote",{event_category:"mackinac_ferry",
      traveler_count:p.adults+p.kids+p.infants+p.age4,has_kids:p.kids+p.infants+p.age4>0,has_bikes:p.bikes>0,trip_type:p.trip});}catch{}
  });
  // Current marine conditions are optional. They never decide availability for a future trip.
  document.getElementById("ferry-load-schedule").addEventListener("click",async function(){
    const service=el("service-data");
    service.textContent="Checking current conditions…";
    this.disabled=true;
    try{
      const response=await fetch("/api/mackinac-island?trip_date="+eastern().today+"&trip=day-trip&go=foot&who=couple&depart_not_before=06:00");
      if(!response.ok)throw Error();
      const {marine}=await response.json();
      if(!marine?.available)throw Error();
      service.textContent=["Current conditions only.",marine.comfort_label,marine.comfort_note].filter(Boolean).join(" ");
    }catch{service.textContent="Current observations unavailable. Check the marine forecast and ferry line.";}
    finally{this.disabled=false;}
  });
  el("date").value=eastern().today;
  render();
  fetch("/data/mackinac-ferry.json",{cache:"no-cache"}).then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).then(data=>{feed=data;}).catch(()=>{feed=null;}).finally(()=>{loading=false;render();});
})(typeof window!=="undefined"?window:globalThis);
