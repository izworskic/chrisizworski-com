const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");

const file=path.join(__dirname,"../public/assets/mackinac-ferry-decision.js");
const js=fs.readFileSync(file,"utf8");
const context={window:{}};
vm.runInNewContext(js,context,{filename:file});
// Keep the historical regression cases independent of next season's live data.
const summer={start:"2026-04-21",end:"2026-10-31",militaryAdult:24,militaryKid:16};
const historical={schema:1,fares:{},schedules:{}};
for(const port of ["mackinaw","stignace"]){
 const add=(id,data)=>historical.fares[id+"-"+port]={checked:"2026-04-20",data:{...summer,...data}};
 add("arnold",{adult:37,kid:25,bike:19,dayPark:10,nightPark:20,fee:null});
 add("sheplers",{adult:39,kid:27,bike:21,dayPark:15,nightPark:25,fee:2});
 if(port==="stignace")add("classic",{start:"2026-05-23",end:"2026-09-06",adult:26,kid:19,bike:19,dayPark:15,nightPark:25,fee:null,childConflict:true});
}
const compare=(input,feed=historical,clock={today:"2026-04-20",now:0})=>context.window.MackinacFerryPrice(input,feed,clock);
const base={date:"2026-10-17",origin:"lower",trip:"day",nights:0,adults:2,kids:2,infants:0,age4:0,bikes:1,parking:"standard",priority:"balanced",military:false};
const get=(options,id,port="mackinaw")=>options.find(x=>x.id===id&&x.port===port);

test("family 2026 base fares include two paid children, bicycle and correct port parking",()=>{
 const v=compare(base);assert.equal(v.status,"ok");
 const arnold=get(v.options,"arnold");const sheplers=get(v.options,"sheplers");
 assert.equal(arnold.subtotal,153);assert.equal(arnold.fees,null);
 assert.equal(sheplers.subtotal,168);assert.equal(sheplers.fees,8);assert.equal(sheplers.total,176);
 assert.equal(v.options[0].port,"mackinaw");
});
test("military discount applies to eligible paid travelers and excludes unknown Arnold checkout fees",()=>{
 const v=compare({...base,military:true});
 assert.equal(get(v.options,"arnold").subtotal,109);
 assert.equal(get(v.options,"sheplers").subtotal,116);
 assert.equal(get(v.options,"sheplers").total,124);
 assert.equal(get(v.options,"arnold").fees,null);
});
test("young children count toward Shepler ticket booking fees and age 4 is free on Shepler",()=>{
 const v=compare({...base,infants:1,age4:1});
 const s=get(v.options,"sheplers");
 assert.equal(s.passenger,132);
 assert.equal(s.fees,12);
 assert.equal(s.total,180);
 assert.equal(s.priceUncertain,false);
 const a=get(v.options,"arnold");
 assert.equal(a.priceUncertain,true);
 assert.equal(a.subtotal-a.minSubtotal,25);
});
test("Arnold classic child price is a range because official fare pages contradict each other",()=>{
 const v=compare({...base,date:"2026-07-15",origin:"upper",priority:"classic"});
 const classic=get(v.options,"classic","stignace");
 assert.ok(classic);
 assert.equal(v.options[0].id,"classic");
 assert.equal(classic.priceUncertain,true);
 assert.equal(classic.subtotal-classic.minSubtotal,38);
});
test("classic service isn't offered after September 6 or from Mackinaw City",()=>{
 const fall=compare(base);
 assert.ok(!fall.options.some(x=>x.id==="classic"));
 const summer=compare({...base,date:"2026-07-15"});
 assert.ok(!summer.options.some(x=>x.id==="classic"&&x.port==="mackinaw"));
});
test("rejects invalid summer-to-winter overnight, past winter, and unverified 2027 rates",()=>{
 for(const params of [
  {...base,trip:"overnight",nights:1,date:"2026-10-31"},
  {...base,date:"2026-11-11"},
  {...base,date:"2027-06-18"},
 ]){const v=compare(params);assert.equal(v.status,"season");assert.equal(v.options.length,0);}
});
test("route ranking obeys origin and cost preferences",()=>{
 const south=compare({...base,origin:"lower",priority:"balanced"});
 assert.equal(south.options[0].port,"mackinaw");
 const north=compare({...base,origin:"upper",priority:"balanced"});
 assert.equal(north.options[0].port,"stignace");
 const noParking=compare({...base,parking:"none"});
 assert.equal(get(noParking.options,"arnold").parkCost,0);
});
test("page generator imports standalone HTML module; HTML contains family fields and weather disclosure",()=>{
 const generator=fs.readFileSync(path.join(__dirname,"../scripts/generate-mackinac-intent-pages.mjs"),"utf8");
 const experience=fs.readFileSync(path.join(__dirname,"../scripts/mackinac-ferry-experience.mjs"),"utf8");
 assert.match(generator,/ferryExperienceMarkup/);
 assert.match(fs.readFileSync(path.join(__dirname,"../public/mackinac-island/ferry-planner/index.html"),"utf8"),/mackinac-ferry-decision\.js/);
 for(const pattern of [/id="ferry-age4"/,/id="ferry-infants"/,/id="ferry-kids"/,/id="ferry-military"/,/openstreetmap\.org/,/marine\.weather\.gov/])assert.match(experience,pattern);
});

const checked="2026-12-17";
const winterKey="winter-stignace";
const testFeed={
 schema:1,fares:{[winterKey]:{checked,data:{start:"2026-11-01",end:"2027-04-20",adult:44,kid:32,bike:19,
  militaryAdult:34,militaryKid:26,dayPark:15,nightPark:25,fee:null,freeLot:true}}},
 schedules:{[winterKey]:{checked,data:[
  {start:checked,end:"2026-12-24",out:[450,570,810,930],back:[510,870,990],exceptSunday:[450,510],conflict:true},
  {start:"2026-12-25",end:"2026-12-25",out:[],back:[],closed:true},
  {start:"2026-12-26",end:"2027-01-03",out:[450,570,810],back:[510,630,870,1020],exceptSunday:[450,510]},
  {start:"2027-01-04",end:"2027-01-31",out:[480,690,900],back:[540,750,960],exceptSunday:[480,540]}
 ]}}
};
const winter=(input={},feed=testFeed,today=checked,now=0)=>compare({...base,date:checked,...input},feed,{today,now});

test("winter uses dated St. Ignace prices, no disputed return, no Sunday exceptions or past departures",()=>{
 const [o]=winter().options;
 assert.equal(o.port,"stignace");
 assert.equal(o.subtotal,186);
 assert.equal(o.fees,null);
 assert.equal(o.conflict,true);
 assert.deepEqual([...o.returns],[510,870,990]);
 const [sun]=winter({date:"2026-12-20"}).options;
 assert.equal(sun.out[0],570);
 assert.equal(sun.returns[0],870);
 assert.equal(winter({},testFeed,checked,900).options[0].paired,false);
 assert.equal(winter({arrive:"09:00"}).options[0].out[0],810);
});

test("holiday on either leg blocks the trip, an unknown date never becomes a closure",()=>{
 for(const input of [{date:"2026-12-25"},{date:"2026-12-24",trip:"overnight",nights:1}]){
  const v=winter(input);
  assert.equal(v.status,"closed");
  assert.equal(v.options.length,0);
 }
 assert.equal(winter({date:"2027-03-01"}).options[0].partial,true);
 assert.equal(winter({date:"2027-07-15"}).status,"season");
 assert.equal(winter({date:"2027-04-20",trip:"overnight",nights:1}).status,"season");
 assert.equal(winter({date:"2027-02-29"}).status,"invalid");
 assert.equal(winter({date:"2026-12-16"}).status,"invalid");
 assert.equal(winter({adults:1.5}).status,"invalid");
});

test("overnights use the actual return timetable, including year changes and changed time bands",()=>{
 const [o]=winter({date:"2026-12-31",trip:"overnight",nights:4}).options;
 assert.equal(o.back,"2027-01-04");
 assert.deepEqual([...o.returns],[540,750,960]);
 assert.equal(o.parkCost,100);
 assert.equal(o.paired,true);
});

test("missing, future and stale evidence cannot yield a price or a false sailing",()=>{
 assert.equal(winter({},null).status,"offline");
 assert.equal(winter({date:"2026-12-28"},testFeed,"2026-12-26").options.length,0);
 const f=structuredClone(testFeed);
 f.fares[winterKey].checked="2026-12-18";
 assert.equal(winter({},f).options[0].total,null);
 assert.equal(winter({},f).options[0].paired,true);
 f.fares[winterKey].checked=checked;
 f.schedules[winterKey].checked="2026-12-01";
 assert.equal(winter({},f).options[0].paired,false);
 assert.equal(winter({},f).options[0].total,186);
 f.fares[winterKey].data.adult=null;
 assert.equal(winter({},f).options.length,0);
});

test("a future season and changed fee work from data alone without hard-coded service years",()=>{
 const f=structuredClone(historical);
 const key="sheplers-mackinaw";
 const fare=f.fares[key];
 fare.checked="2031-03-01";
 Object.assign(fare.data,{start:"2031-04-22",end:"2031-10-30",adult:41,fee:2.5});
 f.schedules[key]={checked:fare.checked,data:[{start:fare.data.start,end:fare.data.end,out:[480,750],back:[510,900]}]};
 const run=date=>compare({...base,date},f,{today:fare.checked,now:0});
 assert.equal(run("2031-04-21").options.length,0);
 const [o]=run("2031-07-01").options;
 assert.equal(o.total,182);
 assert.equal(o.paired,true);
 assert.equal(run("2031-10-31").options.length,0);
});

test("published data contains only supported services, numeric fares, dated and ordered departures",()=>{
 const feed=JSON.parse(fs.readFileSync(path.join(__dirname,"../public/data/mackinac-ferry.json"),"utf8"));
 const allowed=["arnold-mackinaw","arnold-stignace","sheplers-mackinaw","sheplers-stignace","classic-stignace","winter-stignace"];
 const iso=d=>assert.equal(new Date(d).toISOString().slice(0,10),d);
 const only=(o,keys)=>assert.ok(Object.keys(o).every(k=>keys.includes(k)));
 only(feed,["schema","fares","schedules","calendar","tickets","lots"]);
 for(const group of ["calendar","tickets","lots"]){
  only(feed[group]??{},group==="calendar"?["arnold","classic","sheplers"]:allowed);
  for(const [key,entry] of Object.entries(feed[group]??{})){
   only(entry,["checked","data"]);iso(entry.checked);
   const r=entry.data;
   if(group==="calendar"&&key==="sheplers"){only(r,["month"]);iso(r.month+"-01");continue;}
   const amount=group==="tickets"?"adult":"dayPark";
   if(group!=="calendar")assert.ok(Number.isFinite(r[amount])&&r[amount]>0&&r[amount]<=150);
   if(group==="tickets"&&key.startsWith("sheplers")){
    only(r,["year",amount]);assert.ok(Number.isInteger(r.year)&&r.year>=2000&&r.year<=2099);
   }else{
    only(r,group==="calendar"?["start","end"]:["start","end",amount]);
    iso(r.start);iso(r.end);assert.ok(r.start<r.end);
   }
  }
 }
 assert.equal(feed.schema,1);
 for(const group of ["fares","schedules"]){
  only(feed[group],allowed);
  for(const [key,entry] of Object.entries(feed[group])){
   only(entry,["checked","data"]);iso(entry.checked);
   if(group==="fares"){
    const r=entry.data;
    const amounts=["adult","kid","bike","militaryAdult","militaryKid","dayPark","nightPark"];
    only(r,[...amounts,"start","end","fee","childConflict","freeLot"]);
    for(const k of amounts)assert.ok(Number.isFinite(r[k])&&r[k]>0&&r[k]<=150);
    for(const k of ["childConflict","freeLot"])if(k in r)assert.equal(typeof r[k],"boolean");
    assert.ok(key.startsWith("sheplers")?Number.isFinite(r.fee)&&r.fee>0&&r.fee<=150:r.fee===null);
    iso(r.start);iso(r.end);assert.ok(r.start<r.end);
    assert.ok(r.kid<=r.adult&&r.dayPark<=r.nightPark);
    continue;
   }
   let last="";
   assert.ok(Array.isArray(entry.data)&&entry.data.length>0);
   for(const band of entry.data){
    only(band,["start","end","out","back","closed","conflict","exceptSunday"]);
    iso(band.start);iso(band.end);
    assert.ok(last<band.start&&band.start<=band.end);
    last=band.end;
    for(const k of ["conflict","closed"])if(k in band)assert.equal(typeof band[k],"boolean");
    for(const leg of [band.out,band.back]){
     assert.ok(Array.isArray(leg));
     assert.ok(leg.every((t,i)=>Number.isInteger(t)&&t>=0&&t<1440&&(!i||t>leg[i-1])));
     assert.equal(leg.length===0,Boolean(band.closed));
    }
    if(band.exceptSunday)assert.ok(band.exceptSunday.every(t=>[...band.out,...band.back].includes(t)));
   }
  }
 }
});

test("published page retains source links and is in sync with server markup",async()=>{
 const html=fs.readFileSync(path.join(__dirname,"../public/mackinac-island/ferry-planner/index.html"),"utf8");
 const {ferryExperienceMarkup}=await import("../scripts/mackinac-ferry-experience.mjs");
 const guide=html.match(/<!-- ferry-prices:start -->([\s\S]*?)<!-- ferry-prices:end -->/);
 assert.ok(guide);
 const lead=html.match(/<!-- ferry-front:start -->([\s\S]*?)<!-- ferry-front:end -->/);
 assert.ok(lead);
 assert.ok(html.includes(ferryExperienceMarkup(guide[1],lead[1])));
 for(const fragment of ["day-4","day-6","overnight-1"])assert.ok(html.includes("ferry-planner/#"+fragment+'" rel="nofollow"'));
 assert.match(html,/sheplersferry.com\/st-ignace-parking\//);
 assert.doesNotMatch(ferryExperienceMarkup(),/2026|\$\d+/);
 assert.doesNotMatch(js,/2026-/);
});

test("initial HTML gives each port's parking and luggage instructions, with matching page metadata",()=>{
 const html=fs.readFileSync(path.join(__dirname,"../public/mackinac-island/ferry-planner/index.html"),"utf8");
 assert.equal(html.match(/<h1\b/g).length,1);
 assert.equal(html.match(/data-in-article-ad-break/g).length,3);
 assert.equal(html.match(/rel="canonical"/g).length,1);
 assert.match(html,/max-image-preview:large/);
 assert.match(html,/Mackinac Island Ferry Prices &amp; Schedule/);
 for(const a of ["311 S. Nicolet","199 Wendell","556 E. Central","601 N. State","736 N. State","587 N. State","99 N. State","801 S. Huron"]){
  assert.ok(html.includes(a),a);
 }
 for(const id of ["guide","ferry-schedules","ferry-prices","ferry-compare"]){
  assert.ok(html.includes('href="#'+id+'"'));
  assert.equal(html.split('id="'+id+'"').length,2);
 }
 const meta=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])["@graph"];
 const photo=meta.find(n=>n["@type"]==="WebPage").primaryImageOfPage;
 assert.ok(html.includes('property="og:image" content="'+photo.url+'"'));
 assert.ok(fs.existsSync(path.join(__dirname,"../public",new URL(photo.url).pathname)));
 for(const q of meta.find(n=>n["@type"]==="FAQPage").mainEntity){
  assert.ok(html.includes("<summary>"+q.name+"</summary>"));
  assert.ok(html.includes(q.acceptedAnswer.text));
 }
});

test("built price guide follows operator evidence, including paid parking, date changes and the unknown fee",async()=>{
 const {priceGuide}=await import("../scripts/mackinac-ferry-prices.mjs");
 const feed=structuredClone(historical);
 const printed=priceGuide(feed,"2026-04-21");
 for(const price of ["$67+","$84+","$97","$0–$19*"])assert.ok(printed.includes(price),price);
 assert.equal(printed.match(/2 adults \+ day parking/g).length,3);
 const changed=feed.fares["arnold-stignace"];
 changed.data.dayPark=13;
 assert.ok(priceGuide(feed,"2026-04-21").includes("$87+"));
 for(const entry of Object.values(feed.fares)){
  entry.checked="2032-04-20";
  entry.data.start=entry.data.start.replace("2026","2032");
  entry.data.end=entry.data.end.replace("2026","2032");
 }
 changed.data.adult=43.5;
 const future=priceGuide(feed,"2032-04-21");
 assert.match(future,/\$100\+/);
 assert.doesNotMatch(future,/2026/);
 assert.equal(priceGuide(feed,"2032-05-01"),"");
 assert.equal(priceGuide(feed,"2032-04-19"),"");
 assert.equal(priceGuide(null,"2032-04-21"),"");
 const cold=priceGuide(testFeed,checked);
 assert.match(cold,/\$103 with day parking/);
 assert.match(cold,/\$88 with free registered parking/);
 const noRailroad=structuredClone(testFeed);
 noRailroad.fares[winterKey].data.freeLot=false;
 assert.doesNotMatch(priceGuide(noRailroad,checked),/free registered/);
});

test("the reference separates past summer pricing from winter quotes and withholds incomplete evidence",async()=>{
 const {priceGuide}=await import("../scripts/mackinac-ferry-prices.mjs");
 const mixed=structuredClone(historical);
 for(const e of Object.values(mixed.fares))e.checked=checked;
 Object.assign(mixed.fares,structuredClone(testFeed.fares));
 const printed=priceGuide(mixed,checked);
 assert.ok(printed.includes("Past summer fares for reference only"));
 assert.ok(printed.indexOf("Winter ferry")<printed.indexOf("Past summer fares"));
 for(const e of Object.values(mixed.fares))e.data.nightPark=null;
 assert.equal(priceGuide(mixed,checked),"");
});

// A compact, frozen summer replay. The live checks and season can roll forward.
const engine=require(file);
const visit={date:"2026-07-15",origin:"lower",trip:"day",adults:2,parking:"standard",priority:"price",
 arrive:"09:00",by:"17:00",extra:30,crossings:2,payment:"cash",goal:240};
const clock={today:"2026-04-20",now:0};
const fixture=structuredClone(historical);
for(const [key,{data:r,checked}] of Object.entries(fixture.fares)){
 const out=key.startsWith("classic")?[540,600,660,720]:key.startsWith("sheplers")?[600,630,660]:[570,615,690];
 fixture.schedules[key]={checked,data:[{start:r.start,end:r.end,out,back:[900,960,1020,1080]}]};
}
const trip=(changes={},feed=fixture,when=clock)=>engine.compare({...visit,...changes},feed,when);

test("bridge, parking and boarding time make a cheaper ticket a different trip",()=>{
 const {choice,options}=trip();
 assert.equal(choice.key,"classic-stignace");
 assert.deepEqual([choice.total,choice.toll,choice.drive,choice.out[0],choice.returns.at(-1),choice.usable],[75,8,30,660,1020,290]);
 assert.equal(choice.fees,null);
 const fast=get(options,"arnold");
 assert.deepEqual([fast.total,fast.usable],[84,350]);
 assert.equal(trip({adults:1}).choice.key,"arnold-mackinaw");
 assert.equal(trip({adults:1}).choice.total,47);
 const six=trip({goal:360}).choice;
 assert.deepEqual([six.key,six.total,six.usable],["sheplers-mackinaw",97,374]);
 assert.equal(trip({priority:"time"}).choice.key,six.key);
 assert.equal(trip({goal:375}).choice,null);
});

test("origin, per-crossing rounding, parking and later returns affect the same comparison",()=>{
 assert.equal(trip({payment:"card"}).choice.total,75.18);
 assert.equal(trip({crossings:1,payment:"card"}).choice.total,71.09);
 const north=trip({origin:"upper"});
 assert.equal(north.choice.total,67);
 assert.equal(get(north.options,"arnold").toll,8);
 for(const args of [{origin:"either"},{parking:"none"}]){
  const o=trip(args).choice;
  assert.deepEqual([o.toll,o.drive,o.out[0]],[0,0,600]);
 }
 assert.equal(trip({parking:"none"}).choice.total,52);
 assert.equal(trip({by:""}).choice.usable,350);
 assert.equal(trip({by:"16:59"}).choice.key,"arnold-mackinaw");
 assert.equal(trip({extra:90}).choice.key,"arnold-mackinaw");
 assert.equal(trip({trip:"overnight",nights:1,goal:600,by:""}).choice.usable,null);
});

test("unknown tolls, disputed child prices and missing schedules suppress a firm price winner",()=>{
 assert.equal(trip({payment:"other"}).choice,null);
 assert.equal(trip({age4:1}).choice,null);
 const family=trip({kids:1});
 assert.equal(family.choice,null);
 assert.equal(family.uncertain,true);
 assert.deepEqual([family.options[0].floor,family.options[0].total],[75,94]);
 const missing=structuredClone(fixture);
 delete missing.schedules["classic-stignace"];
 assert.equal(trip({},missing).choice,null);
 assert.equal(trip({arrive:"10:76"}).status,"invalid");
 assert.equal(trip({by:"24:00"}).status,"invalid");
 assert.equal(trip({crossings:-1}).status,"invalid");
 assert.equal(trip({goal:800}).status,"invalid");
});

test("same-day departures honor the current clock and winter stays unquantified",()=>{
 // Supply an in-season check time without making the archived fares stale.
 const f=structuredClone(fixture);
 for(const entry of [...Object.values(f.fares),...Object.values(f.schedules)])entry.checked=visit.date;
 assert.equal(trip({},f,{today:visit.date,now:850}).options.some(o=>o.paired),false);
 const winterTrip=trip({date:checked,goal:0},testFeed,{today:checked,now:0});
 assert.equal(winterTrip.choice.usable,null);
 assert.equal(winterTrip.choice.total,111);
 assert.equal(trip({date:checked,goal:120},testFeed,{today:checked,now:0}).choice,null);
});

test("seasonal findings follow changed prices and disappear for incomplete or conflicting timetables",async()=>{
 const {priceGuide}=await import("../scripts/mackinac-ferry-prices.mjs");
 const f=structuredClone(fixture);
 const replay=()=>engine.season(f,clock.today,visit);
 assert.deepEqual([replay().days,replay().classicDays,replay().bands.length],[107,107,1]);
 assert.match(priceGuide(f,clock.today),/107 of 107 days/);
 f.fares["classic-stignace"].data.adult=45;
 assert.equal(replay().classicDays,0);
 assert.doesNotMatch(priceGuide(f,clock.today),/107 of 107 days/);
 const row=f.schedules["arnold-mackinaw"].data[0];
 row.conflict=true;
 assert.equal(replay(),null);
 row.conflict=false;
 row.end="2026-09-05";
 assert.equal(replay(),null);
 assert.doesNotMatch(priceGuide(f,clock.today),/ferry-study/);
 assert.equal(engine.season(fixture,clock.today,{...visit,kids:1}),null);
 assert.equal(engine.season(fixture,clock.today,{...visit,trip:"overnight"}),null);
});

test("the adult fare leads the page while the parking choice changes the receipt",()=>{
 const lead=engine.fareLead(testFeed,checked,checked);
 assert.match(lead,/\$44.*adult round trip.*\$32.*Booking fee extra/);
 const run=(changes={},f=testFeed)=>trip({date:checked,goal:0,...changes},f,{today:checked,now:0}).options[0];
 assert.equal(run().total,111);
 assert.equal(run({freeLot:true}).total,96);
 assert.equal(run({freeLot:true,trip:"overnight",nights:2}).parkCost,0);
 assert.equal(run({freeLot:true,parking:"none"}).useFreeLot,false);
 const noLot=structuredClone(testFeed);
 delete noLot.fares[winterKey].data.freeLot;
 assert.equal(run({freeLot:true},noLot).total,111);
 assert.equal(trip({freeLot:true}).options[0].useFreeLot,false);
});

test("published summer windows do not invent departures or carry prices into another year",()=>{
 const date="2027-07-15", span={start:"2027-04-21",end:"2027-10-31"};
 const f={...testFeed,calendar:{
  arnold:{checked,data:span},classic:{checked,data:{start:"2027-05-28",end:"2027-09-05"}},
  sheplers:{checked,data:{month:"2027-04"}}}};
 const lead=()=>engine.fareLead(f,date,checked);
 assert.match(lead(),/Jul 15 falls within both Arnold seasons/);
 assert.match(lead(),/Returns in April 2027/);
 assert.doesNotMatch(lead(),/\$|AM|PM/);
 assert.equal(winter({date},f).status,"season");
 assert.equal(engine.fareLead(f,date,"2026-12-25"),"");
 assert.equal(engine.fareLead(f,date,"2026-12-16"),"");
 assert.equal(engine.publishedCalendar(f,checked,"2027-05-27").filter(r=>r.covers).length,1);
 f.calendar.classic.data.end="2027-02-30";
 assert.match(lead(),/one Arnold season/);
 f.tickets={"arnold-mackinaw":{checked,data:{...span,adult:46}}};
 f.lots={"arnold-mackinaw":{checked,data:{...summer,dayPark:17}}};
 assert.match(lead(),/\$46 adult round trip before fees/);
 assert.doesNotMatch(lead(),/\$17/);
 f.tickets["arnold-mackinaw"].data.adult=0;
 f.lots["arnold-mackinaw"].data={...span,dayPark:18};
 assert.match(lead(),/\$18 day parking/);
 assert.doesNotMatch(lead(),/\$0/);
 assert.deepEqual(winter({date},f).options.length,0);
});

test("city drives use local departure, current time, stops, crossing and boarding buffers",()=>{
 const city={minutes:185,offset:0}, chi={minutes:455,offset:60};
 assert.equal(engine.drivePlan(city,"07:00",0,15).arrival,620);
 assert.equal(engine.drivePlan(chi,"06:00",0,15).arrival,890);
 assert.equal(engine.drivePlan(chi,"06:00",480,15).arrival,950);
 assert.equal(engine.drivePlan(city,"25:00",0,15),null);
 assert.equal(trip({city,leave:"08:00",padding:-1}).status,"invalid");
 for(const o of trip({city,leave:"07:00",padding:15}).options){
  assert.ok(o.out.every(t=>t>=620+o.route.lead+(o.port==="stignace"?30:0)));
 }
 assert.ok(trip({city:chi,leave:"22:00",padding:15}).options.every(o=>!o.paired));
});
