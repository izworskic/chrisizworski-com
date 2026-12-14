import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
const html=readFileSync("public/freighters/index.html","utf8");
const script=readFileSync("public/assets/freighters-hub.js","utf8");
function run(source=script, mapReady=true) {
  const nodes={};
  const node=id=>nodes[id]??= {value:"",textContent:"",firstChild:{textContent:""},href:"",hidden:true,handlers:{},addEventListener(name,fn){(this.handlers[name]??=[]).push(fn)},fire(name,event={}){for(const fn of this.handlers[name]??[])fn(event)},classList:{contains:()=>mapReady},scrollIntoView(){this.scrolled=true}};
  const radio=node("radio");radio.value="track";node("corridor").value="soo";
  const tab=node("tab");tab.click=()=>{tab.clicked=true};
  vm.runInNewContext(source,{document:{getElementById:node,querySelector:s=>s.includes("intent")?radio:tab,querySelectorAll:()=>[radio]},window:{L:mapReady?{}:undefined}});
  return {node,radio,tab,find(q){node("finder-query").value=q;node("finder-search-go").fire("click")},choose(id){node("corridor").value=id;node("corridor").fire("change")}};
}
test("all eleven specialist corridors are reachable directly without fictitious tracker hashes",()=>{
  for(const [id,url,place] of [["calumet","/calumet-freighter-watch/","95th Street"],["cuyahoga","/cuyahoga-freighter-watch/","Scranton Flats"],["welland","/welland-canal/","Lock 3"],["seaway","/st-lawrence-seaway/","Eisenhower Lock"],["toledo","/toledo-freighter-watch/","Middlegrounds Metropark"],["marquette","/marquette-ore-dock/","Presque Isle Park"],["twoharbors","/two-harbors-ore-dock/","Agate Bay"],["thunderbay","/thunder-bay-freighter-watch/","Lorne Allard"],["hamilton","/hamilton-freighter-watch/","Hamilton-side Canal Pier"],["milwaukee","/milwaukee-freighter-watch/","Lakeshore State Park"],["greenbay","/green-bay-freighter-watch/","CityDeck"]]){
    const h=run();assert.ok(html.includes('option value="'+id+'"'));h.choose(id);
    assert.equal(h.node("finder-go").href,url);
    let prevented=false;h.node("finder-go").fire("click",{preventDefault(){prevented=true}});
    assert.equal(prevented,false);assert.equal(h.tab.clicked,undefined);
    h.radio.value="shore";h.radio.fire("change");assert.ok(h.node("finder-reason").textContent.includes(place));assert.equal(h.node("finder-go").href,url);
  }
});
test("place search, ambiguity, unknown and reversal never guess a corridor",()=>{
  const h=run();h.find("ships near 95th Street");assert.equal(h.node("corridor").value,"calumet");
  h.find("Cleveland");assert.equal(h.node("corridor").value,"cuyahoga");
  h.find("Cleveland and Chicago");assert.equal(h.node("corridor").value,"cuyahoga");assert.match(h.node("finder-search-status").textContent,/More than one/);
  h.find("Atlantic Ocean");assert.equal(h.node("corridor").value,"cuyahoga");assert.match(h.node("finder-search-status").textContent,/No matching/);
  h.node("finder-query").value="Lock 3";h.node("finder-query").fire("keydown",{key:"Enter",preventDefault(){}});assert.equal(h.node("corridor").value,"welland");
  h.choose("soo");assert.equal(h.node("finder-query").value,"");assert.equal(h.node("finder-go").href,"/great-lakes-freighter-tracking/#soo");
  h.find("Chicago");assert.equal(h.node("corridor").value,"calumet");
});
test("existing map click and no-map fallback are preserved",()=>{
  for(const ready of [true,false]){
    const h=run(script,ready);h.choose("duluth");let prevented=false;h.node("finder-go").fire("click",{preventDefault(){prevented=true}});
    assert.equal(prevented,ready);assert.equal(!!h.tab.clicked,ready);assert.equal(h.node("finder-go").href,"/great-lakes-freighter-tracking/#duluth");
    h.radio.value="news";h.radio.fire("change");assert.equal(h.node("finder-go").href,"https://gazette.chrisizworski.com/");
  }
});

test("every corridor retains a static named Google Maps search and never routes to a vessel",()=>{
 const cards=[...html.matchAll(/<article class="corridor-card">([\s\S]*?)<\/article>/g)];assert.equal(cards.length,17);
 const {placeSearch}=require('../public/assets/visitor-map-links.js');
 for(const [,card] of cards){const links=[...card.matchAll(/class="corridor-maps" href="([^"]+)"/g)];assert.ok(links.length>=1);for(const [,href] of links){const url=new URL(href.replaceAll('&amp;','&'));assert.equal(url.pathname,'/maps/search/');assert.equal(url.href,placeSearch({role:'public-place',query:url.searchParams.get('query')}));assert.ok(!/^[-\d., ]+$/.test(url.searchParams.get('query')));}}
});

test("Toledo aliases preserve the existing specialist handoff and ambiguous searches never guess",()=>{const h=run();for(const query of ["Toledo","Maumee River","Middlegrounds Metropark"]){h.find(query);assert.equal(h.node("corridor").value,"toledo");assert.equal(h.node("finder-go").href,"/toledo-freighter-watch/");}h.find("Toledo and Cleveland");assert.match(h.node("finder-search-status").textContent,/More than one/);assert.equal(h.node("corridor").value,"toledo");});

test("Marquette searches distinguish the working ore dock and preserve ambiguous choices",()=>{const h=run();for(const query of ["Marquette","Marquette Upper Harbor","Presque Isle Park Marquette"]){h.find(query);assert.equal(h.node("corridor").value,"marquette");assert.equal(h.node("finder-go").href,"/marquette-ore-dock/");}h.find("Marquette and Toledo");assert.match(h.node("finder-search-status").textContent,/More than one/);assert.equal(h.node("corridor").value,"marquette");});

test("Two Harbors search preserves specialist routing and does not guess mixed destinations",()=>{const h=run();for(const query of ["Two Harbors","Agate Bay","Two Harbors ore docks"]){h.find(query);assert.equal(h.node("corridor").value,"twoharbors");assert.equal(h.node("finder-go").href,"/two-harbors-ore-dock/");}h.find("Two Harbors and Duluth");assert.match(h.node("finder-search-status").textContent,/More than one/);assert.equal(h.node("corridor").value,"twoharbors");h.find("unknown location");assert.match(h.node("finder-search-status").textContent,/No matching/);assert.equal(h.node("corridor").value,"twoharbors");});

test("Thunder Bay is a specialist destination, not a tracker hash",()=>{const h=run();h.find("Thunder Bay");assert.equal(h.node("corridor").value,"thunderbay");assert.equal(h.node("finder-go").href,"/thunder-bay-freighter-watch/");h.find("Thunder Bay and Duluth");assert.match(h.node("finder-search-status").textContent,/More than one/);});

test("Hamilton is directly reachable from the Burlington Canal and ambiguous search is not guessed",()=>{const h=run();for(const q of ["Hamilton","Burlington Canal","Copps Pier Park"]){h.find(q);assert.equal(h.node("corridor").value,"hamilton");assert.equal(h.node("finder-go").href,"/hamilton-freighter-watch/");}h.find("Hamilton and Thunder Bay");assert.match(h.node("finder-search-status").textContent,/More than one/);});

test("Milwaukee is directly reachable from public lakefront references without guessing ambiguous searches",()=>{const h=run();for(const q of ["Milwaukee","Jones Island","Lakeshore State Park","South Shore Park"]){h.find(q);assert.equal(h.node("corridor").value,"milwaukee");assert.equal(h.node("finder-go").href,"/milwaukee-freighter-watch/");}h.find("Milwaukee and Hamilton");assert.match(h.node("finder-search-status").textContent,/More than one/);});

test("Green Bay is directly reachable from the Fox River and public viewing places",()=>{const h=run();for(const q of ["Green Bay","Fox River","CityDeck","Metro Boat Launch"]){h.find(q);assert.equal(h.node("corridor").value,"greenbay");assert.equal(h.node("finder-go").href,"/green-bay-freighter-watch/");}h.find("Green Bay and Milwaukee");assert.match(h.node("finder-search-status").textContent,/More than one/);});
