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
    if(!fresh(entry,today)||!validDate(date)||!validDate(back)||date>back)return null;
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
    const useFreeLot=id==="winter"&&r.freeLot===true&&input.freeLot===true&&input.parking==="standard";
    const parkCost=input.parking==="none"||useFreeLot?0:nights?r.nightPark*nights:r.dayPark;
    const bikeCost=bikes*r.bike;
    const subtotal=passenger+bikeCost+parkCost, minSubtotal=passengerMin+bikeCost+parkCost;
    const fees=r.fee===null?null:r.fee*(adults+kids+age4+infants);
    return {adult,child,useFreeLot,subtotal,minSubtotal,fees,passenger,passengerMin,parkCost,bikeCost,
      total:subtotal+(fees||0),priceUncertain:subtotal!==minSubtotal};
  }
  const bridge=typeof module!=="undefined"&&module.exports?require("./mackinac-toll-calculator.js"):root.MackinacBridgeCosts;
  const minuteOfDay=(value,fallback)=>!value?fallback:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?
    Number(value.slice(0,2))*60+Number(value.slice(3)):NaN;
  function crossingCost(payment,crossings){
    if(!crossings)return 0;
    if(!bridge||!["cash","card"].includes(payment))return null;
    const one=bridge.calculateToll("passenger",2,0,false).total;
    const cents=payment==="card"?bridge.paymentComparison(one,"passenger",2,0).cardOneCents:one*100;
    return cents*crossings/100;
  }
  // A service period, a basic ticket and a lot price have separate evidence.
  // None of these announcements enters the scheduled round-trip calculation.
  const rateDay=iso=>new Date(iso+"T12:00Z").toLocaleDateString("en-US",{timeZone:"UTC",day:"numeric",month:"short"});
  const cash=n=>n.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0,maximumFractionDigits:2});
  function publishedCalendar(feed,today,date){
    const notes=[];
    for(const id of ["arnold","classic"]){
      const entry=feed?.calendar?.[id],r=entry?.data;
      if(!fresh(entry,today)||!validDate(r?.start)||!validDate(r?.end)||r.start>=r.end||
        r.start.slice(0,4)!==r.end.slice(0,4)||r.end<today)continue;
      notes.push({id,start:r.start,end:r.end,covers:date>=r.start&&date<=r.end,
        label:id==="arnold"?"Arnold Fast · Both ports":"Arnold Classic · St. Ignace",
        when:rateDay(r.start)+" to "+rateDay(r.end)+", "+r.end.slice(0,4),source:arnold+"tickets/"});
    }
    const s=feed?.calendar?.sheplers,month=s?.data?.month;
    if(fresh(s,today)&&validDate(month+"-01")&&today.slice(0,7)<=month){
      const label=new Date(month+"-01T12:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
      notes.push({id:"sheplers",label:"Shepler’s",when:"Returns in "+label,source:shepler});
    }
    return notes;
  }
  function fareLead(feed,date,today){
    if(feed?.schema!==1||!validDate(date)||!validDate(today)||date<today)return "";
    const lines=[],posted=[];
    for(const [id,route] of Object.entries(routes)){
      const ports=["winter","classic"].includes(id)?["stignace"]:["mackinaw","stignace"];
      const rates=ports.map(port=>fare(feed.fares?.[id+"-"+port],date,date,today));
      const same=rates.length===2&&rates.every(r=>r&&r.adult===rates[0].adult&&r.kid===rates[0].kid&&r.fee===rates[0].fee);
      ports.forEach((port,i)=>{
        if(same&&i)return;
        const key=id+"-"+port,r=rates[i],place=port==="mackinaw"?"Mackinaw City":"St. Ignace";
        const name=route.name+(same?"":" · "+place);
        if(r){
          const child=r.childConflict?"Confirm child fare":cash(r.kid)+" ages 5–12";
          const fee=r.fee===null?"Booking fee extra":cash(r.fee)+" fee per ticket";
          lines.push({amount:r.adult,html:`<div class="ferry-rate"><strong>${cash(r.adult)}</strong><span>adult round trip · ${child}</span><small>${name} · ${fee}</small></div>`});
          return;
        }
        const ticket=feed.tickets?.[key],lot=feed.lots?.[key];
        const within=e=>fresh(e,today)&&validDate(e.data?.start)&&validDate(e.data?.end)&&e.data.start<=date&&date<=e.data.end;
        const validPrice=v=>Number.isFinite(v)&&v>0&&v<=150;
        const facts=[];
        if((within(ticket)||id==="sheplers"&&fresh(ticket,today)&&ticket.data?.year===Number(date.slice(0,4)))&&validPrice(ticket.data.adult))
          facts.push(cash(ticket.data.adult)+" adult round trip before fees"+(id==="sheplers"?" for the season":""));
        if(within(lot)&&validPrice(lot.data.dayPark))facts.push(cash(lot.data.dayPark)+" day parking");
        if(facts.length)posted.push(`<p><a href="${route.book}">${name}</a> · ${facts.join(" · ")}</p>`);
      });
    }
    const calendar=publishedCalendar(feed,today,date);
    const inYear=calendar.filter(s=>s.start?.slice(0,4)===date.slice(0,4));
    const showNow=!lines.length;
    const notes=calendar.map(s=>`<p><a href="${s.source}">${s.label}</a><br>${s.when}${showNow&&s.covers?" · includes your date":""}</p>`).join("");
    const rates=lines.sort((a,b)=>a.amount-b.amount).map(x=>x.html);
    let body=(rates.shift()||"")+posted.join("");
    if(rates.length)body+=`<details class="ferry-calendar"><summary>Other round-trip fares</summary>${rates.join("")}</details>`;
    if(showNow&&inYear.length){
      const hits=inYear.filter(s=>s.covers).length;
      const label=hits===2?" falls within both Arnold seasons":hits===1?" falls within one Arnold season":" · check service";
      body=`<strong>${rateDay(date)}${label}</strong>`+body;
    }
    if(notes){
      const content=`${notes}<small>Service dates alone don’t confirm a departure or price.</small>`;
      body+=showNow?content:`<details class="ferry-calendar"><summary>Summer service dates</summary>${content}</details>`;
    }
    return body;
  }

  // A city is supplied only by the built-in selector. Keep travelers' inputs local.
  function drivePlan(city,start,now,padding){
    if(!city||!Number.isInteger(city.minutes)||city.minutes<1||city.minutes>900||
      ![0,60].includes(city.offset)||!Number.isInteger(padding)||padding<0||padding>240)return null;
    const leave=minuteOfDay(start,NaN)+city.offset;
    if(!Number.isFinite(leave))return null;
    const depart=Math.max(now,leave);
    return {depart,arrival:depart+city.minutes+padding,local:depart-city.offset};
  }


  function compare(input,feed,clock=eastern()){
    const {date,origin,priority,arrive}=input;
    const {today,now}=clock;
    const nights=input.trip==="overnight"?Number(input.nights):0;
    const invalid={status:"invalid",options:[]};
    if(!validDate(date)||(!clock.replay&&date<today)||!Number.isInteger(nights)||nights>14||
       nights<(input.trip==="overnight"?1:0))return invalid;
    const party={...input};
    for(const k of ["adults","kids","age4","infants","bikes"]){
      const n=Number(input[k]??0);
      if(!Number.isInteger(n)||n<(k==="adults"?1:0)||n>30)return invalid;
      party[k]=n;
    }
    if(feed?.schema!==1||!feed.fares||!feed.schedules)return {status:"offline",options:[]};
    const back=plus(date,nights), options=[], closures=[];
    const plan=input.city?drivePlan(input.city,input.leave,date===today?now:0,input.padding):null;
    if(input.city&&!plan)return invalid;
    const arrival=plan?plan.arrival:minuteOfDay(arrive,0),deadline=minuteOfDay(input.by,1439);
    const goal=nights?0:Number(input.goal??0), extra=Number(input.extra??0);
    const crossings=Number(input.crossings??0);
    if(!Number.isFinite(arrival)||!Number.isFinite(deadline)||
       !Number.isInteger(goal)||goal<0||goal>720||!Number.isInteger(extra)||extra<0||extra>240||
       ![0,1,2].includes(crossings)||!["lower","upper","either"].includes(origin))return invalid;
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
        const natural=origin==="either"||(origin==="lower"?port==="mackinaw":port==="stignace");
        const across=!natural&&party.parking!=="none";
        const drive=across?extra:0;
        const count=across?crossings:0;
        const toll=crossingCost(input.payment,count);
        const ready=Math.max(arrival,date===today?now:0)+drive+route.lead;
        // Allow a half hour to line up on the island. Winter ride length is variable.
        const minimum=(route.ride||60)+30;
        const returns=(home?.times||[]).filter(t=>t<=deadline);
        const out=(depart?.times||[]).filter(t=>t>=ready&&(nights||returns.some(b=>b>t+minimum)));
        const paired=Boolean(out.length&&returns.length);
        const title=port==="mackinaw"?"Mackinaw City":"St. Ignace";
        const usable=paired&&!nights&&route.ride?returns.at(-1)-out[0]-minimum:null;
        const fits=paired&&(!goal||usable!==null&&usable>=goal);
        const quote=price(r,id,party,nights);
        const total=quote.total==null||toll===null?null:Math.round((quote.total+toll)*100)/100;
        const floor=total===null?null:Math.round((quote.minSubtotal+(quote.fees||0)+toll)*100)/100;
        options.push({id,port,key,title,route,r,date,back,nights,party,natural,out,returns,minimum,paired,
          partial:!(depart&&home), conflict:depart?.conflict||home?.conflict,
          fareCheck:r?prices.checked:null, timeCheck:depart&&home?schedule.checked:null,
          ...quote,toll,count,drive,usable,goal,fits,total,floor});
      }
    }
    options.sort((a,b)=>{
      if(a.fits!==b.fits)return a.fits?-1:1;
      if(a.paired!==b.paired)return a.paired?-1:1;
      if((a.total!==null)!==(b.total!==null))return a.total!==null?-1:1;
      if(priority==="classic"&&(a.id==="classic")!==(b.id==="classic"))return a.id==="classic"?-1:1;
      if(priority==="balanced"&&a.natural!==b.natural)return a.natural?-1:1;
      if(priority==="time"&&a.usable!==b.usable)return (b.usable||0)-(a.usable||0);
      return a.total-b.total||(b.usable||0)-(a.usable||0)||a.route.lead-b.route.lead;
    });
    const candidates=options.filter(o=>o.fits&&o.total!==null);
    const uncertain=candidates.some(o=>o.priceUncertain);
    const incomplete=options.some(o=>o.partial||o.paired&&o.total===null);
    return {status:options.length?"ok":closures.length?"closed":"season",options,closures,back,
      choice:uncertain||incomplete?null:candidates[0]??null,uncertain,incomplete};
  }

  // Historical replay uses the same prices and timetable rules, with no same-day cutoff.
  // Only complete overlapping regular service can produce a seasonal comparison.
  function season(feed,today,input){
    if(input.trip!=="day"||input.parking!=="standard"||input.origin==="either"||input.priority!=="price")return null;
    const keys=["classic-stignace","arnold-stignace","arnold-mackinaw","sheplers-stignace","sheplers-mackinaw"];
    const rows=keys.map(k=>feed?.fares?.[k]?.data);
    if(rows.some(r=>!validDate(r?.start)||!validDate(r?.end)))return null;
    const start=rows.map(r=>r.start).sort().at(-1),end=rows.map(r=>r.end).sort()[0];
    const days=1+(Date.parse(end)-Date.parse(start))/86400000;
    if(days<1||days>200||start.slice(0,4)!==end.slice(0,4))return null;
    const bands=[];
    let classicDays=0,misses=0,example=null;
    for(let i=0;i<days;i++){
      const date=plus(start,i);
      const result=compare({...input,date},feed,{today,now:0,replay:true});
      if(result.status!=="ok"||result.uncertain||!keys.every(k=>result.options.some(o=>
        o.key===k&&o.total!==null&&!o.partial&&!o.conflict&&!o.priceUncertain)))return null;
      const win=result.choice;
      if(!win)misses++;
      if(win?.id==="classic"){classicDays++;example??=date;}
      const key=win?.key||"none";
      if(bands.at(-1)?.key===key)bands.at(-1).end=date;
      else bands.push({start:date,end:date,key,win});
    }
    return {start,end,days,bands,classicDays,misses,example:example||start};
  }
  if(typeof module!=="undefined"&&module.exports){
    module.exports={eastern,fare,price,routes,compare,season,crossingCost,fareLead,publishedCalendar,drivePlan};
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
  const duration=t=>[Math.floor(t/60)?Math.floor(t/60)+"h":"",t%60?t%60+"m":""].filter(Boolean).join(" ");
  const amount=o=>o.total===null?"Check cost":range(o.floor,o.total)+(o.fees===null?"+":"");
  const link=(url,label)=>`<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
  const directions=(address,label)=>link("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(address+", MI"),label+" ↗");
  const row=(label,value)=>`<div class="ferry-line"><span>${label}</span><strong>${value}</strong></div>`;
  let feed, comparison, loading=true;
  function selectedCity(){
    const item=el("origin").selectedOptions[0];
    if(!item?.dataset.minutes||el("parking").value==="none")return null;
    const data=item.dataset;
    return {name:item.textContent.replace(/[^A-Za-z ]/g,""),minutes:Number(data.minutes),offset:Number(data.offset),
      lat:Number(data.lat),lon:Number(data.lon)};
  }
  function cityClock(mins,city){
    const shifted=mins-city.offset;
    return clock((shifted%1440+1440)%1440)+(city.offset?" CT":" ET")+(shifted>=1440?" next day":shifted<0?" previous day":"");
  }
  function returnDrive(o,home){
    const city=o.party.city;
    if(!city||!o.route.ride)return "";
    const eta=home+o.route.ride+15+city.minutes+o.drive+o.party.padding;
    const solar=root.DaylightCore;
    let daylight="";
    if(solar?.riseSet&&solar.localMinutes){
      const zone=city.offset?"America/Chicago":"America/Detroit";
      const sunset=solar.riseSet(o.back,city.lat,city.lon,zone).set;
      if(Number.isFinite(sunset)){
        const localSet=solar.localMinutes(sunset,zone);
        const delta=eta-city.offset-localSet;
        daylight=` Sunset there is ${clock(localSet)}.${delta?" That’s about "+duration(Math.abs(delta))+(delta>0?" after":" before")+" sunset.":""}`;
      }
    }
    return `<p class="ferry-drive-home"><strong>Back in ${city.name} around ${cityClock(eta,city)}.</strong>${daylight} Includes 15 min to reach the car. Allow for shuttle waits and traffic.</p>`;
  }
  function showDrive(v,et){
    const panel=el("drive");
    panel.hidden=!v.city;
    if(!v.city)return;
    const plan=drivePlan(v.city,v.leave,v.date===et.today?et.now:0,v.padding);
    if(!plan){panel.textContent="Check your departure and minutes for stops.";return;}
    const start=plan.local>minuteOfDay(v.leave,0)?"Your start time has passed. The estimate starts now. ":"";
    const time=plan.arrival>=1440?"after midnight. Choose an earlier start for a same-day departure":clock(plan.arrival)+" ET";
    panel.textContent=`${start}From ${v.city.name}, allow ${duration(v.city.minutes)} on the road plus ${v.padding} min for stops. Reach Mackinaw City around ${time}. ${Number(v.extra)} min extra to St. Ignace. City-center estimate without live traffic. Edit stops under trip extras.`;
  }
  function showLot(v,et){
    const back=validDate(v.date)?plus(v.date,v.trip==="overnight"&&Number.isInteger(+v.nights)&&+v.nights<=14&&+v.nights>0?+v.nights:0):v.date;
    const r=fare(feed?.fares?.["winter-stignace"],v.date,back,et.today);
    const show=v.parking==="standard"&&v.date>=et.today&&r?.freeLot===true;
    el("lot").hidden=!show;
    el("paid").disabled=el("free").disabled=!show;
    if(!show){el("paid").checked=true;v.freeLot=false;return;}
    const charge=v.trip==="overnight"?r.nightPark*Number(v.nights):r.dayPark;
    el("paid-label").textContent="McGregor · "+dollar(charge);
    el("lot-note").textContent=(v.freeLot?"Railroad selected. Register via the QR code in the lot.":"Save "+dollar(charge)+" with free registered parking at Railroad.")+" Allow time for the shuttle.";
  }
  function groupPreset(button){
    const [adults,kids,bikes]=button.dataset.party.split(",");
    for(const [key,value] of Object.entries({adults,kids,bikes,age4:"0",infants:"0"}))el(key).value=value;
    el("military").checked=false;
    button.closest("details").open=false;
    render();
    form.scrollIntoView({block:"start"});
    el("adults").focus({preventScroll:true});
  }
  form.addEventListener("click",e=>{
    const button=e.target.closest("[data-party]");
    if(button)groupPreset(button);
  });


  function read(){
    const v={};
    for(const k of ["date","origin","trip","nights","adults","kids","age4","infants","bikes","parking","priority","arrive","by","extra","goal","crossings","payment"])v[k]=el(k).value;
    for(const k of ["military","pets","luggage"])v[k]=el(k).checked;
    v.freeLot=el("free").checked;
    v.city=selectedCity();
    if(v.city){
      v.origin="lower";
      v.leave=el("leave").value;
      v.padding=Number(el("padding").value);
    }else if(!["lower","upper","either"].includes(v.origin))v.origin="either";
    if(v.trip==="overnight"){v.goal="0";v.by="";}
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
      if(o.useFreeLot)text="Park at Railroad, register your vehicle using the lot QR code and allow time for the shuttle to this dock. Check the parking map before driving.";
      else if(o.r?.freeLot)text+=" Select Railroad above for free registered parking. Shuttle capacity is limited.";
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
      ${row(p.parking==="none"?"No vehicle":o.useFreeLot?"Railroad · registration required":o.nights?o.nights+" night(s) × "+dollar(o.r.nightPark):"Day parking",dollar(o.parkCost))}
      ${row("Booking fees",o.fees===null?"Extra at checkout":dollar(o.fees))}
      ${o.fees!==null?`<p>Includes ${dollar(o.r.fee)} per passenger ticket, including young children’s tickets.</p>`:""}
      ${p.military?"<p>Bring military ID to the ticket office. Verify eligibility for each traveler.</p>":""}
      ${o.count?row(`Bridge · ${o.count} crossing${o.count===1?"":"s"}`,o.toll===null?"Check toll":dollar(o.toll)):""}
      <p>${o.count?"Includes the drive back only if you selected two crossings. ":""}Excludes fuel, premium parking and special equipment.</p></details>`;
  }
  function select(label,key,values,selected){
    return `<label>${label}<select data-time="${key}">${values.map(t=>
      `<option value="${t}"${t===selected?" selected":""}>${clock(t)}</option>`).join("")}</select></label>`;
  }
  function times(o,leave,returnTime){
    if(!o.paired)return `<p class="ferry-note">${o.partial?"We couldn’t verify both schedules. Check the operator before choosing a boat.":"No regular round trip fits the arrival and return limits. Try an earlier arrival or a later return."}</p>`;
    const depart=o.out.includes(leave)?leave:o.out[0];
    const choices=o.returns.filter(t=>o.nights||t>depart+o.minimum);
    const home=choices.includes(returnTime)?returnTime:choices.at(-1);
    const usable=home-depart-o.minimum;
    const stay=o.nights?`Return ${day(o.back)}`:o.route.ride?
      `About ${duration(usable)} on the island`:"Winter crossing time varies";
    const detail=o.route.ride?`Allows ${o.route.ride} min to cross and 30 min to line up for the return.`:"This schedule allows at least 90 minutes between boats. Confirm the crossing time with Arnold.";
    const short=!o.nights&&o.route.ride&&usable<o.goal;
    return `<div class="ferry-fields">${select("To island · ET","out",o.out,depart)}${select("From island · ET","back",choices,home)}</div>
      <p class="ferry-stay">${stay}${short?` · ${duration(o.goal-usable)} short`:""}</p>
      <p class="ferry-caption">Reach ${o.title} by ${clock(depart-o.route.lead)}. ${o.nights?"":detail}</p>${returnDrive(o,home)}`;
  }
  function card(o,i,summary=""){
    return `<article class="ferry-option" id="crossing-${o.key}" data-index="${i}">
      <div class="ferry-top"><div><span class="port">${o.title}</span><h3>${o.route.name}</h3></div>
      <div class="ferry-cost"><strong>${amount(o)}</strong>${o.total!==null?(o.fees===null?"+ booking fees":"estimated total"):""}</div></div>
      ${summary}
      ${o.priceUncertain?`<p class="ferry-note">${o.r.childConflict&&o.party.kids?"Arnold’s Classic child fares disagree. ":""}${o.party.age4&&o.id!=="sheplers"?"Arnold’s age-four fare is unclear. ":""}Confirm the child fare before purchase.</p>`:""}
      ${o.conflict?"<p class='ferry-note'>Arnold’s printed and online schedules disagree. Only matching times are shown.</p>":""}
      <div class="ferry-times">${times(o)}</div>
      ${o.count?`<p class="ferry-caption">${o.toll===null?"Check bridge cost":dollar(o.toll)+" toll included"} · ${o.count===2?"both ways":"one way"} · ${o.drive} extra minutes to reach this port. <a href="/mackinac-bridge-tolls/">Toll details</a></p>`:""}
      ${receipt(o)}
      ${terminal(o)}
      <p class="ferry-caption">${[o.fareCheck&&"Fares checked "+day(o.fareCheck),o.timeCheck&&"Times checked "+day(o.timeCheck)].filter(Boolean).join(" · ")}</p>
    </article>`;
  }
  function headline(result,v){
    const {options,choice,uncertain}=result;
    const [first]=options;
    if(!options.some(o=>o.paired))return options.some(o=>o.partial)?"Check departure times":"No round trip fits";
    if(result.incomplete)return "Check the missing details";
    if(first.id==="winter")return "Winter from St. Ignace";
    if(!options.some(o=>o.fits))return "Try a longer visit window";
    if(uncertain)return "Check child fares first";
    if(!choice)return "Check the missing details";
    return v.priority==="price"?"Lowest listed cost that fits":v.priority==="time"&&v.trip==="day"?"Most island time":"Your crossing";
  }
  function tradeoff(result,v){
    const {options,choice,uncertain}=result;
    const first=options[0];
    if(!options.some(o=>o.paired))return "";
    if(result.incomplete)return "Some times or costs are unconfirmed. Check with the operator before choosing.";
    if(first.id==="winter")return "Ice and weather affect winter trip length. Check with Arnold for the time you’ll have ashore.";
    if(uncertain)return "A child fare needs confirmation, so compare the price ranges before choosing.";
    if(!choice)return "No verified pair gives you that much island time. Try an earlier arrival, a later return or fewer hours.";
    const alternative=options.find(o=>o!==choice&&o.total!==null&&!o.priceUncertain&&o.paired&&o.total<choice.total&&!o.fits);
    if(alternative?.usable!=null)return `${alternative.route.name} from ${alternative.title} lists for ${dollar(choice.total-alternative.total)} less but gives you only ${duration(alternative.usable)}. Booking fees may change the difference.`;
    const other=options.find(o=>o!==choice&&o.fits&&o.total!==null&&o.port!==choice.port&&!o.priceUncertain);
    if(!other||v.priority!=="price"||!choice.count&&!other.count)return "";
    const difference=other.total-choice.total;
    if(difference<=0)return "Both ports have the same listed cost. Compare boarding and return times.";
    const lost=choice.usable!=null&&other.usable!=null?other.usable-choice.usable:0;
    return `After tolls, ${choice.title} is ${dollar(difference)} less than ${other.route.name} from ${other.title} before any extra fees or fuel.${lost>0?" You give up "+duration(lost)+" on the island.":""}`;
  }
  function comparisonLinks(options){
    if(options.length<2)return "";
    return `<aside class="ferry-comparison" aria-label="Compare all crossings">
      <h3>All crossings for this trip</h3>
      <div class="ferry-choices">${options.map(o=>{
        const timing=!o.paired?(o.partial?"Check times":"No pair"):o.nights?clock(o.out[0]):o.usable===null?"Varies":duration(o.usable);
        return `<a href="#crossing-${o.key}"><span>${o.route.name}<small>${o.title}</small></span><span>${timing}${o.paired&&!o.fits&&o.usable!=null?" · short":""}</span><b>${amount(o)}</b></a>`;
      }).join("")}</div>
      <small>+ means booking fees are extra. Estimates use the first and last regular direct departures within your limits. Ranges reflect uncertain child fares.</small>
    </aside>`;
  }
  function seasonPanel(v,today){
    const panel=el("season-review"),body=el("season-results");
    body.replaceChildren();
    const classic=feed?.fares?.["classic-stignace"]?.data;
    panel.hidden=!(classic&&v.date>=classic.start&&v.date<=classic.end&&v.trip==="day"&&v.origin!=="either"&&v.parking==="standard"&&v.priority==="price");
    if(!panel.open||panel.hidden)return;
    const study=season(feed,today,v);
    if(!study){body.textContent="The full season needs matching prices and schedules for both ports. Check individual dates above.";return;}
    body.innerHTML=`<p>For your party and time limits, Classic has the lowest listed cost on <strong>${study.classicDays} of ${study.days} days</strong> from ${day(study.start)} to ${day(study.end)}.</p>
    <p class="ferry-caption">This comparison uses your planned arrival for each full day, including past dates. It excludes fuel, unlisted fees and extra departures. Today’s results above also account for the current time.</p>
    ${study.bands.map(b=>{
      const name=b.win?b.win.route.name+" · "+b.win.title+" "+amount(b.win):"No match";
      const label=`${day(b.start)}${b.start===b.end?"":" to "+day(b.end)}<b>${name}</b>`;
      return b.end<today?`<p>${label}</p>`:`<button type="button" data-visit="${b.start<today?today:b.start}">${label}</button>`;
    }).join("")}`;
  }
  // A phone should show a useful estimate before the first tap. A manually
  // changed pair is summarized from the actual selects, not the original ranking.
  function quickResult(v){
    const panel=el("quick"), o=comparison.options[0];
    const label=day(v.date)+" · "+o.party.adults+" adult"+(o.party.adults===1?"":"s")+
      (o.party.kids+o.party.infants+o.party.age4?" + kids":"");
    panel.hidden=false;
    if(!o.paired||!comparison.choice){
      panel.innerHTML=`<a href="#ferry-results"><span>${label}</span><strong>${headline(comparison,v)} ↓</strong></a>`+
        (!o.paired&&!o.partial&&v.date===eastern().today?'<button type="button" data-next>See tomorrow’s boats →</button>':"");
      return;
    }
    const top=results.querySelector(".ferry-option");
    const depart=Number(top.querySelector('[data-time="out"]').value);
    const home=Number(top.querySelector('[data-time="back"]').value);
    const stay=top.querySelector(".ferry-stay").textContent;
    panel.innerHTML=`<a href="#ferry-results"><span>${label} · ${o.title}</span>
      <strong>${o.route.name}<b>${amount(o)}</b></strong>
      <em>${stay} ↓</em><span>${clock(depart)} out · ${clock(home)} back${o.fees===null?" · fees extra":""}</span>
      <span>${o.party.parking==="none"?"No vehicle":o.useFreeLot?"Free parking":o.parkCost!=null?dollar(o.parkCost)+" parking":""}${o.toll?" + "+dollar(o.toll)+" tolls":""}${o.party.bikes?" + "+o.party.bikes+" bike(s)":""}</span></a>`;
  }
  el("quick").addEventListener("click",e=>{
    if(e.target.closest("[data-next]"))visit(plus(el("date").value,1));
  });
  function syncFields(){
    const overnight=el("trip").value==="overnight";
    const locations=el("origin").querySelector("optgroup");
    locations.disabled=el("parking").value==="none";
    if(locations.disabled&&el("origin").selectedOptions[0]?.dataset.minutes)el("origin").value="either";
    const city=selectedCity();
    const car=el("origin").value!=="either"&&el("parking").value==="standard";
    const date=el("date").value, winter=feed?.fares?.["winter-stignace"];
    const winterDay=Boolean(fare(winter,date,date,eastern().today));
    for(const [key,hidden] of Object.entries({leave:!city,padding:!city,arrive:!!city,nights:!overnight,by:overnight,goal:overnight||winterDay,extra:!car,crossings:!car,payment:!car})){
      el(key+"-label").hidden=el(key).disabled=hidden;
    }
    el("leave-label").firstChild.nodeValue=city?.offset?"Leave home (CT)":"Leave home (ET)";
    const town=el("origin").value==="upper"?"St. Ignace":"Mackinaw City";
    el("arrive").parentElement.firstChild.nodeValue=car?"At "+town+" (ET)":"At either port (ET)";
    el("assumptions").textContent=car?"Extra drive is your estimate for reaching the other port, including time at the bridge. Tolls assume a standard two-axle car.":"With either port or no vehicle selected, the same arrival time is used at each port and no bridge costs are added.";
    const kids=["kids","age4","infants"].reduce((n,k)=>n+Number(el(k).value),0);
    const bikes=Number(el("bikes").value);
    el("details").textContent=[kids?kids+(kids===1?" child":" kids"):"Kids",bikes?bikes+(bikes===1?" bike":" bikes"):"bikes",car?"parking & tolls":"parking & extras"].join(", ")+(city?" · trip extras":"");
  }

  function render(){
    const et=eastern();
    el("quick").hidden=true;
    el("other").replaceChildren();
    syncFields();
    const v=read();
    if(el("goal").disabled)v.goal=0;
    showLot(v,et);
    showDrive(v,et);
    if(!loading){
      const front=el("front");
      const html=fareLead(feed,v.date,et.today);
      if(front.rendered!==html){
        front.innerHTML=html;
        front.rendered=html;
      }
      front.hidden=!html;
    }
    const snapshot=document.querySelector("[data-ferry-snapshot]");
    if(snapshot&&!fresh({checked:snapshot.dataset.ferrySnapshot},et.today))snapshot.remove();
    el("date").min=et.today;
    comparison=null;
    el("season-review").hidden=true;
    resetConditions();
    if(!form.checkValidity()){
      results.innerHTML="<p>Check the date and times. Use whole numbers for travelers, bikes, nights and stops.</p>";
      return;
    }
    if(loading){results.textContent="Checking published fares and timetables…";return;}
    comparison=compare(v,feed,et);
    const {status,options,closures}=comparison;
    if(status!=="ok"){
      const message=status==="closed"?`${closures[0].route.name} lists no service on ${day(closures[0].day)}.`:
        status==="offline"?"The ferry update is unavailable. Use the official links below.":
        "No verified round-trip price or departure pair covers these dates. Check the operators below.";
      results.innerHTML=`<div class="ferry-alert"><h2>${day(v.date)}</h2><p>${message}</p>${status==="season"?(!el("front").hidden?'<a href="#ferry-front">Check the published details for your date</a>':'<a href="#ferry-prices">See published fares and their dates</a>'):""}${status==="closed"?'<button type="button" data-next>Try the next day</button>':""}</div>`;
      return;
    }
    const [first]=options;
    const dated=v.date===et.today;
    const cross=options.some(o=>o.count);
    const note=tradeoff(comparison,v);
    const assumptions=v.parking==="none"?"No parking or bridge charges":
      (first.useFreeLot?"Free registered parking":"Standard parking")+
      (v.origin==="either"?" · same arrival at both ports, no tolls":cross?" · tolls included where applicable":"");
    const summary=`<div class="ferry-conclusion">${note?`<p>${note}</p>`:""}<small>${assumptions}.${dated?" Departures use the later of your arrival and the current time.":""}</small></div>`;
    results.innerHTML=`<div class="ferry-heading"><h2>${headline(comparison,v)}</h2><span>${day(v.date)}</span></div>
      ${!options.some(o=>o.paired)&&dated?'<button type="button" data-next>See tomorrow’s boats →</button>':""}
      ${card(first,0,summary)}
      ${comparisonLinks(options)}`;
    el("other").innerHTML=`
      ${options.slice(1).map((o,i)=>card(o,i+1)).join("")}
      <p class="ferry-caption">Scheduled direct crossings only. Extra, bridge and holiday trips may run. Tickets don’t reserve a specific departure. Check service alerts before leaving.</p>`;
    quickResult(v);
    seasonPanel(v,et.today);
    button.hidden=!dated;
    button.textContent=cross?"Check bridge & water now":"Check water conditions now";
    el("conditions").hidden=!dated;
    if(dated&&cross)el("bridge-link").hidden=false;
  }
  results.closest(".ferry-board").addEventListener("change",event=>{
    const field=event.target.dataset.time;
    if(!field)return;
    const article=event.target.closest("article"), box=article.querySelector(".ferry-times");
    const o=comparison.options[Number(article.dataset.index)];
    box.innerHTML=times(o,Number(box.querySelector('[data-time="out"]').value),Number(box.querySelector('[data-time="back"]').value));
    // The automatic comparison used the widest window. Don't leave its savings/time
    // claim on screen next to a manually narrowed pair of boats.
    quickResult(read());
    const heading=results.querySelector("h2"),desc=results.querySelector(".ferry-conclusion");
    heading.textContent="Your selected boats";
    desc.textContent="The comparison below uses the longest visit within your limits. Compare again to reset your chosen departures.";
    box.querySelector(`[data-time="${field}"]`).focus({preventScroll:true});
  });
  function visit(value){
    el("date").value=value;
    render();
    results.focus({preventScroll:true});
    results.scrollIntoView({block:"start"});
  }
  results.addEventListener("click",e=>{
    if(e.target.closest("[data-next]"))visit(plus(el("date").value,1));
  });
  el("season-review").addEventListener("toggle",()=>{
    if(comparison?.status==="ok")seasonPanel(read(),eastern().today);
  });
  el("season-results").addEventListener("click",e=>{
    const button=e.target.closest("[data-visit]");
    if(button)visit(button.dataset.visit);
  });
  // Recheck the Eastern cutoff after a tab has been left in the background.
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden||loading)return;
    const et=eastern(),date=el("date").value;
    if(date<et.today||date===et.today&&comparison?.options.some(o=>
      o.party.city||o.paired&&o.out[0]<et.now+o.drive+o.route.lead))render();
  });
  form.addEventListener("input",render);
  form.addEventListener("submit",e=>{
    e.preventDefault();
    render();
    results.focus({preventScroll:true});
    results.scrollIntoView({block:"start"});
    if(!comparison?.options?.some(o=>o.r&&o.paired))return;
    const p=comparison.options[0].party;
    try{root.gtag?.("event","mackinac_ferry_quote",{event_category:"mackinac_ferry",
      traveler_count:p.adults+p.kids+p.infants+p.age4,has_kids:p.kids+p.infants+p.age4>0,has_bikes:p.bikes>0,trip_type:p.trip});}catch{}
  });

  // Only check conditions when a visitor requests them for today. An old response
  // cannot persist across a port change or make a statement about ferry service.
  let generation=0,expiry;
  const service=el("service-data"),button=document.getElementById("ferry-load-schedule");
  function resetConditions(){
    generation++;
    clearTimeout(expiry);
    service.replaceChildren();
    el("bridge-link").hidden=el("conditions").hidden=true;
    button.disabled=false;
  }
  const reportAt=t=>new Date(t).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Detroit"})+" ET";
  async function getJSON(url){
    const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),8500);
    try{
      const r=await fetch(url,{signal:ctrl.signal});
      if(r.ok)return await r.json();
    }catch{/* Show the source-specific fallback below. */}
    finally{clearTimeout(timeout);}
    return null;
  }
  button.addEventListener("click",async()=>{
    const today=eastern().today;
    if(today!==el("date").value||comparison?.status!=="ok")return;
    const id=++generation,cross=comparison.options.some(o=>o.count);
    clearTimeout(expiry);
    service.textContent="Checking current reports…";
    button.disabled=true;
    const [water,road]=await Promise.all([
      getJSON("/api/mackinac-island?trip_date="+today+"&trip=day-trip&go=foot&who=couple&depart_not_before=06:00"),
      cross?getJSON("/api/mackinac"):null
    ]);
    if(id!==generation)return;
    if(eastern().today!==today){render();return;}
    const now=Date.now(),lines=[];
    let until=now+360000;
    if(cross){
      const authority=road?.official,v=authority?.verification;
      const checked=Date.parse(v?.checked_at),limit=Math.min(checked+360000,Date.parse(v?.fresh_until));
      if(authority?.available&&v?.state==="verified"&&checked<=now+60000&&limit>now&&authority.title){
        lines.push(`Bridge Authority at ${reportAt(checked)} · ${authority.title}`);
        until=Math.min(until,limit);
      }else lines.push("Current bridge status unconfirmed. Check the Bridge Authority before crossing.");
      const approach=road?.approach_traffic;
      const fetched=Date.parse(road?.fetched_at);
      if(approach?.available&&approach.events?.length&&fetched<=now+60000&&fetched+360000>now){
        lines.push("Mi Drive reports road work or incidents near the Straits. Check your route. The drive allowance is still your estimate.");
        until=Math.min(until,fetched+360000);
      }
    }
    const obs=water?.marine?.observation,observed=Date.parse(obs?.observed_at);
    if(water?.marine?.available&&observed<=now+60000&&observed+5400000>now&&Number.isFinite(obs.wind_mph)){
      lines.push(`${obs.station_name||"Straits"} at ${reportAt(observed)} · Wind ${Math.round(obs.wind_mph)} mph.`);
      until=Math.min(until,observed+5400000);
    }else lines.push("No recent wind observation available.");
    lines.push("Only the operator can confirm that your boat is running.");
    service.textContent=lines.join(" ");
    button.disabled=false;
    expiry=setTimeout(()=>{if(id===generation)service.textContent="The report has expired. Check again for current conditions.";},until-now);
  });
  el("copy").hidden=false;
  el("copy").addEventListener("click",async()=>{
    const box=el("links");
    try{
      await navigator.clipboard.writeText(box.value);
      el("copied").textContent="Links copied.";
    }catch{
      box.focus();box.select();
      el("copied").textContent="Selected. Use Copy on your device.";
    }
  });
  // Fixed partner shortcuts contain no travel dates, identifiers or referral codes.
  function applyShortcut(){
    const mode=root.location.hash.slice(1);
    if(!["day-4","day-6","overnight-1"].includes(mode))return;
    el("trip").value=mode==="overnight-1"?"overnight":"day";
    if(mode==="overnight-1")el("nights").value="1";
    else el("goal").value=mode==="day-6"?"360":"240";
    render();
    form.scrollIntoView({block:"start"});
  }
  root.addEventListener("hashchange",applyShortcut);
  el("date").value=eastern().today;
  applyShortcut();
  render();
  fetch("/data/mackinac-ferry.json",{cache:"no-cache"}).then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).then(data=>{feed=data;}).catch(()=>{feed=null;}).finally(()=>{loading=false;render();});
})(typeof window!=="undefined"?window:globalThis);
