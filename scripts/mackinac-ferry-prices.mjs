// A dated, server-rendered reference. The calculator remains the source for a particular trip.
import planner from "../public/assets/mackinac-ferry-decision.js";

const money = n => n.toLocaleString("en-US", {style:"currency", currency:"USD",
  minimumFractionDigits:0, maximumFractionDigits:2});
const date = iso => new Date(iso+"T12:00Z").toLocaleDateString("en-US", {
  month:"short",day:"numeric",year:"numeric",timeZone:"UTC"
});

function priceRows(feed, today) {
  const rows=[];
  if (feed?.schema!==1) return rows;
  for(const id of ["arnold","sheplers","classic","winter"]){
    const ports = ["classic","winter"].includes(id) ? ["stignace"] : ["mackinaw","stignace"];
    for(const port of ports){
      const entry=feed.fares?.[id+"-"+port];
      const r=planner.fare(entry,entry?.data?.start,entry?.data?.end,today);
      if(!r || r.start>=r.end || (id==="sheplers" && r.fee===null))continue;
      const other=rows.find(row=>row.id===id && row.checked===entry.checked &&
        Object.keys(r).every(key=>r[key]===row.r[key]) && Object.keys(row.r).every(key=>r[key]===row.r[key]));
      if(other){other.port="Both ports";continue;}
      const example=planner.price(r,id,{adults:2,kids:0,infants:0,age4:0,bikes:0,parking:"standard"},0);
      rows.push({id,port:port==="mackinaw"?"Mackinaw City":"St. Ignace",r,route:planner.routes[id],
        checked:entry.checked,example:example.total});
    }
  }
  return rows;
}

function summerGuide(rows,today){
  if(!rows.length)return "";
  const start=rows.map(x=>x.r.start).sort()[0];
  const end=rows.map(x=>x.r.end).sort().at(-1);
  const overlap=rows.every(x=>x.r.start<=rows.map(y=>y.r.end).sort()[0]);
  const sorted=rows.slice().sort((a,b)=>a.r.adult-b.r.adult);
  const first=sorted[0];
  const headline=overlap && sorted.length>1 && first.r.adult<sorted[1].r.adult ?
    `${first.route.name} ${first.port==="Both ports"?"from either port":"from "+first.port} has the lowest listed adult fare here at <strong>${money(first.r.adult)} round trip</strong> when these services overlap.` :
    "Check the fare dates for each service before comparing prices.";
  const period=end<today?"Past summer fares for reference only":start>today?"Upcoming summer fares":"Published summer fares";
  return `<section class="ferry-season">
    <h3>${period}</h3>
    <p>${headline} ${end<today?"These prices apply only to the dates shown. ":""}Check both your travel dates in the planner.</p>
    <div class="ferry-rate-list">
      ${sorted.map(({route,port,r,checked,example})=>`<article>
        <h4><a href="${route.book}">${route.name}</a></h4>
        <p>${port} · ${route.ride===16?"about 16":route.ride===25?"20–25":"30–40"} min</p>
        <p>${date(r.start)} – ${date(r.end)}</p>
        <dl>
          <div><dt>Adult round trip</dt><dd>${money(r.adult)}</dd></div>
          <div><dt>Child 5–12</dt><dd>${r.childConflict?"$0–":""}${money(r.kid)}${r.childConflict?"*":""}</dd></div>
          <div><dt>Standard bike</dt><dd>${money(r.bike)}</dd></div>
          <div><dt>Parking per day</dt><dd>${money(r.dayPark)}</dd></div>
          <div><dt>Parking per night</dt><dd>${money(r.nightPark)}</dd></div>
          <div><dt>Booking fee</dt><dd>${r.fee===null?"Extra":money(r.fee)+" per ticket"}</dd></div>
          <div class="ferry-example"><dt>2 adults + day parking</dt><dd>${money(example)}${r.fee===null?"+":""}</dd></div>
        </dl>
        <small>Checked ${date(checked)}</small>
      </article>`).join("\n")}
    </div>
    <p class="ferry-caption">Round trips with one standard vehicle. A plus sign means the operator’s booking fee is extra. Bridge tolls and premium parking are separate. ${rows.some(x=>x.r.childConflict)?'* Arnold’s <a href="https://www.arnoldtransitcompany.com/classics/">Classic page</a> and summer rate sheet disagree on child fares. Confirm before buying.':""}</p>
  </section>`;
}

function winterGuide(row,today){
  if(!row)return "";
  const {r,route,checked,example}=row;
  const paid=money(example);
  return `<section class="ferry-season">
    <h3>${r.end<today?"Past winter fares for reference only":"Winter ferry from St. Ignace"}</h3>
    <p><a href="${route.book}">Arnold’s winter rates</a> for ${date(r.start)} – ${date(r.end)} are <strong>${money(r.adult)} per adult round trip</strong> and ${money(r.kid)} per child ages 5–12. At McGregor, parking is ${money(r.dayPark)} a day or ${money(r.nightPark)} a night.</p>
    <p>Two adults pay ${paid} with day parking${r.freeLot?` or ${money(example-r.dayPark)} with free registered parking at the Railroad lot`:""}, before booking fees. <a href="https://www.arnoldtransitcompany.com/winter-parking/">Check registration and shuttle details</a>.</p>
    <small>Checked ${date(checked)}</small>
  </section>`;
}

// Recompute from the same evidence and trip logic used by the browser.
// Suppress the whole comparison when even one service is missing a day.
function bridgeGuide(feed,today){
  const trip={origin:"lower",trip:"day",priority:"price",parking:"standard",crossings:2,payment:"cash",
    arrive:"09:00",by:"17:00",extra:30,goal:240,adults:2};
  const study=planner.season(feed,today,trip);
  if(!study)return "";
  const dateOfTrip=study.example;
  const {options}=planner.compare({...trip,date:dateOfTrip},feed,{today,now:0,replay:true});
  const classic=options.find(o=>o.id==="classic"),fast=options.find(o=>o.key==="arnold-mackinaw");
  if(!classic?.fits||!fast?.fits||classic.usable==null||fast.usable==null)return "";
  const long=planner.season(feed,today,{...trip,goal:360});
  const solo=planner.season(feed,today,{...trip,adults:1});
  if(!long||!solo)return "";
  const option=o=>`<div><dt>${o.route.name} · ${o.title}</dt><dd>${money(o.total)}${o.fees==null?"+":""} · ${Math.floor(o.usable/60)}h ${o.usable%60}m</dd></div>`;
  const past=study.end<today;
  const checked=options.flatMap(o=>[o.fareCheck,o.timeCheck]).sort()[0];
  return {checked,html:`<section class="ferry-season ferry-study">
    <h3>Is it worth crossing the bridge for a cheaper ferry?</h3>
    <p><strong>${past?"Past season only. ":""}${date(study.start)} to ${date(study.end)}</strong> · We compared all ${study.days} dates with the same arrival and return limits.</p>
    <p>For two adults wanting four hours on the island, Arnold Classic from St. Ignace had the lowest listed cost on <strong>${study.classicDays} of ${study.days} days</strong> after tolls. Asking for six hours changes that to ${long.classicDays} days. For one adult wanting four hours, Classic came first on ${solo.classicDays} days.</p>
    <h4>Two adults on ${date(dateOfTrip)}</h4>
    <dl>${option(classic)}${option(fast)}</dl>
    <p class="ferry-caption">Arrive in Mackinaw City at 9 AM Eastern, allow 30 extra minutes to reach St. Ignace, and leave the island by 5 PM. Includes round-trip tickets, day parking and ${money(classic.toll)} in two-way cash tolls for a standard car when crossing. A plus sign means extra booking fees. Fuel is excluded.</p>
    <p class="ferry-caption">We used regular direct boats, allowed 45 minutes before Arnold departures or 60 for Shepler’s, and reserved 30 minutes to line up for the return. These are scheduled estimates. ${past?"Check new season dates separately.":""}</p>
    <small>Fares and schedules checked ${date(checked)} · <a href="/mackinac-bridge-tolls/">Bridge toll details</a> · <a href="#ferry-compare">Compare your dates</a></small>
  </section>`};
}


export function priceGuide(feed,today=planner.eastern().today){
  const rows=priceRows(feed,today);
  if(!rows.length)return "";
  const winter=rows.find(x=>x.id==="winter");
  const summer=summerGuide(rows.filter(x=>x.id!=="winter"),today);
  const cold=winterGuide(winter,today);
  const winterFirst=winter && today>=winter.r.start && today<=winter.r.end;
  const study=bridgeGuide(feed,today);
  const oldest=[...rows.map(x=>x.checked),study?.checked].filter(Boolean).sort()[0];
  return `<div data-ferry-snapshot="${oldest}">${winterFirst?cold+summer:summer+cold}${study?.html||""}</div>`;
}

