"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
test("tracker first answer clarifies name search and corridor handoffs preserve owned destinations",()=>{
 const html=fs.readFileSync(path.join(__dirname,"../public/great-lakes-freighter-tracking/index.html"),"utf8");
 assert.match(html,/Search by ship name or MMSI/);
 assert.match(html,/AIS reports may be delayed or incomplete/);
 const guide=html.slice(html.indexOf('id="corridor-guide"'),html.indexOf('id="what-is-ais"'));
 for(const [href,id] of [["soo-locks","soo-locks"],["st-clair-river-ships","st-clair-river-ships"],["detroit-river-freighters","detroit-freighters"]]){
  assert.ok(guide.includes('href="/'+href+'/" data-track-tool="'+id+'" data-placement="tracker-corridor-guide"'),id);
 }
 assert.equal((html.match(/data-placement="tracker-map-watch"/g)||[]).length,5);
});
