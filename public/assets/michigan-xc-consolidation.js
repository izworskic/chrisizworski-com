(function(){
"use strict";
const h=document.querySelector(".hero h1");if(h)h.textContent="Michigan Cross-Country Skiing: Trails & Live Conditions";
const list=document.getElementById("xc-match-list");
const entries=[
["Huron Meadows","Brighton · Southeast","/trails/huronmeadows/"],
["Forbush Corner Nordic","Frederic · Northern Lower","/trails/forbush/"],
["Vasa Pathway","Traverse City · Northern Lower","/trails/vasa/"],
["Tisdale Triangle Pathway","Roscommon · Northern Lower","/trails/tisdale/"],
["Cadillac Pathway","Cadillac · Northern Lower","/trails/cadillacpath/"],
["Wildwood Hills Pathway","Indian River · Northern Lower","/trails/wildwood/"],
["Blueberry Ridge Pathway","Marquette · Upper Peninsula","/regions/central-upper-peninsula/"],
["Algonquin Pathway","Sault Ste. Marie · Upper Peninsula","/trails/algonquin/"]
];
if(list){list.innerHTML=entries.map(([name,place,url])=>'<article class="xc-funnel-item"><span class="xc-region-label">'+place+'</span><h3>'+name+'</h3><a href="https://xcski.chrisizworski.com'+url+'">View live trail conditions, map and details ↗</a></article>').join("");}
const choices=document.getElementById("xc-choices");if(choices)choices.hidden=true;
const check=document.getElementById("xc-trip-check");if(check)check.hidden=true;
const share=document.getElementById("xc-share-shortlist");if(share)share.hidden=true;
const removeSections=["trail-picks","how-to-pick","live-vs-guide","condition-sources"];
for(const id of removeSections){const el=document.getElementById(id);if(el){const section=el.closest("section")||el;section.hidden=true;}}
const main=document.querySelector("main");
if(main&&!document.getElementById("xc-deep-tool-link")){
 const call=document.createElement("section");call.className="xc-deep-link";call.id="xc-deep-tool-link";
 call.innerHTML='<div class="wrap"><p class="eyebrow">The full Michigan trail atlas</p><h2>Explore 60+ trail systems on the live map</h2><p>Choose a region, compare trailheads and inspect available live snow signals in the dedicated XC tool.</p><a class="button" href="https://xcski.chrisizworski.com/">Open the Michigan XC map and live conditions ↗</a></div>';
 const hero=document.querySelector(".hero");if(hero)hero.insertAdjacentElement("afterend",call);else main.prepend(call);
}
})();