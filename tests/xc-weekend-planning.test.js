const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {matches,verdict,parseFilters,filtersSearch}=require("../public/assets/michigan-xc-weekend.js");
const now=Date.parse("2026-12-11T15:00:00Z");
const at=hours=>new Date(now-hours*3600000).toISOString();
const sample={trailId:"forbush",report:"open",reportTime:at(2),operatorConfirmed:true,forecastChecked:true,now};
test("fresh user-confirmed report and reviewed forecast supports planning only",()=>{const v=verdict(sample);assert.equal(v.state,"go");assert.match(v.detail,/Recheck before departure/);assert.equal(v.ageHours,2);});
test("fresh operator closure dominates favorable forecast",()=>assert.equal(verdict({...sample,report:"closed"}).state,"no-go"));
test("unknown, missing, future and unconfirmed operator evidence never produce GO",()=>{for(const change of [{report:"unknown"},{reportTime:""},{reportTime:"bad"},{reportTime:at(-1)},{operatorConfirmed:false},{forecastChecked:false},{trailId:"unknown"}])assert.equal(verdict({...sample,...change}).state,"caution");assert.equal(verdict({...sample,reportTime:""}).ageHours,null);});
test("an older report requires explicit confirmation that it still applies to the planned visit",()=>{assert.equal(verdict({...sample,reportTime:at(37),operatorConfirmed:false}).state,"caution");assert.equal(verdict({...sample,reportTime:at(37),operatorConfirmed:true}).state,"go");});
test("a user-confirmed current closure is NO-GO; an unconfirmed closure is CAUTION",()=>{assert.equal(verdict({...sample,report:"closed"}).state,"no-go");assert.equal(verdict({...sample,report:"closed",operatorConfirmed:false}).state,"caution");});
test("filter selection never invents amenities and an empty result is valid",()=>{assert.deepEqual(matches("all","snowmaking").map(t=>t.id),["huron","forbush"]);assert.deepEqual(matches("up","snowmaking"),[]);assert.equal(matches("north","skate").some(t=>t.id==="wildwood"),false);assert.equal(matches("all","all").length,8);});
test("static no-JS plan, separate evidence links and identity",()=>{const h=fs.readFileSync(path.join(__dirname,"../public/michigan-cross-country-skiing/index.html"),"utf8");assert.match(h,/id="xc-weekend-planner"/);assert.match(h,/CAUTION · Unverified/);assert.match(h,/Observed snowfall/);assert.match(h,/Weekend forecast/);assert.match(h,/Built by <a href="\/chris-izworski\/">Chris Izworski/);assert.match(h,/<noscript>/);});

test("the initial filter is neutral and exposes all eight trail records",()=>{const h=fs.readFileSync(path.join(__dirname,"../public/michigan-cross-country-skiing/index.html"),"utf8");const fit=h.match(/<select id="xc-fit">([\s\S]*?)<\/select>/);assert.ok(fit);assert.match(fit[1],/<option value="all">Any trail capability<\/option>/);assert.equal(matches("all","all").length,8);});
test("region and capability filters round-trip through validated shareable URL state",()=>{assert.deepEqual(parseFilters("?region=north&fit=classic"),{region:"north",fit:"classic"});assert.equal(filtersSearch("","north","classic"),"?region=north&fit=classic");assert.deepEqual(parseFilters("?region=invalid&fit=bad"),{region:"all",fit:"all"});assert.equal(filtersSearch("?region=up&fit=lighted&utm_source=qa","all","all"),"?utm_source=qa");});
test("the Nordic surface illustration is accessible and qualified as illustrative",()=>{const h=fs.readFileSync(path.join(__dirname,"../public/michigan-cross-country-skiing/index.html"),"utf8");assert.match(h,/id="xc-track-surface-diagram"/);assert.match(h,/aria-labelledby="xc-track-surface-title xc-track-surface-desc"/);assert.match(h,/id="xc-track-surface-desc"/);assert.match(h,/not a trail map or a current grooming report/i);});

test("the trail surface legend is an explicitly named accessible group",()=>{const h=fs.readFileSync(path.join(__dirname,"../public/michigan-cross-country-skiing/index.html"),"utf8");assert.match(h,/<div class="xc-track-legend" role="group" aria-label="Trail surface key">/);});
