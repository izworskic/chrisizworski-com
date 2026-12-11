const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const h=fs.readFileSync(path.join(__dirname,"../public/michigan-cross-country-skiing/index.html"),"utf8");
test("the main-domain XC page is a static search authority, not a second decision app",()=>{
 assert.match(h,/<title>Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\/title>/);
 assert.match(h,/<h1>Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\/h1>/);
 assert.match(h,/CAUTION · Verify before travel/);
 assert.match(h,/Weather is not a grooming report/);
 assert.match(h,/Observed snowfall/);
 assert.match(h,/Weekend forecast/);
 assert.doesNotMatch(h,/id="xc-weekend-planner"|id="xc-fit"|xc-track-surface-diagram|xc-track-legend/);
 assert.doesNotMatch(h,/michigan-xc-weekend\.js/);
 assert.match(h,/Built by <a href="\/chris-izworski\/">Chris Izworski/);
 assert.match(h,/No statewide machine-ingested Michigan grooming feed is used here/);
});
test("the curated shortlist has eight unique direct trail handoffs",()=>{
 const links=[...h.matchAll(/href="https:\/\/xcski\.chrisizworski\.com\/trails\/([^/]+)\//g)].map(m=>m[1]);
 assert.equal(links.length,8);
 assert.equal(new Set(links).size,8);
 assert.ok(h.includes('"numberOfItems": 8'));
});
test("all twelve regional links point to xcski regional boards",()=>{
 const links=[...h.matchAll(/href="https:\/\/xcski\.chrisizworski\.com\/regions\/([^/]+)\//g)].map(m=>m[1]);
 assert.equal(links.length,12);
 assert.equal(new Set(links).size,12);
});
test("the canonical search page keeps identity and truthful modification metadata",()=>{
 assert.ok(h.includes('<link rel="canonical" href="https://chrisizworski.com/michigan-cross-country-skiing/">'));
 assert.ok(h.includes('"@id": "https://chrisizworski.com/#person"'));
 assert.ok(h.includes('Built by <a href="/chris-izworski/">Chris Izworski</a>'));
 const date=(h.match(/"dateModified": "([^"]+)"/)||[])[1];
 const sitemap=fs.readFileSync(path.join(__dirname,"../public/sitemap-winter.xml"),"utf8");
 assert.ok(date);
 assert.ok(sitemap.includes('<loc>https://chrisizworski.com/michigan-cross-country-skiing/</loc><lastmod>'+date+'</lastmod>'));
});
