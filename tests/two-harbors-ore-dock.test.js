'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'../public/two-harbors-ore-dock'),html=fs.readFileSync(path.join(dir,'index.html'),'utf8'),js=fs.readFileSync(path.join(dir,'watch.js'),'utf8');
test('Two Harbors pilot is fail closed and names schedule sources',()=>{
 assert.match(html,/noindex,follow/);assert.match(html,/Dock occupancy is unknown, not empty/);assert.match(html,/harborlookout\.com/);assert.match(html,/ais\.boatnerd\.com\/passage\/port\/two-harbors/);assert.doesNotMatch(js,/freighter-ais|ais\.openwaters\.io|\/api\/duluth-canal/);assert.match(html,/LOCAL TIME \(CT\)/);
});
test('Map uses approved existing CARTO config, no parking pin or berth claims',()=>{
 assert.match(js,/\/api\/carto-basemap-config/);assert.match(js,/47\.01593,-91\.66618/);assert.match(js,/47\.0166,-91\.67439/);assert.match(js,/not a berth boundary/);assert.match(html,/no parking pin or walking route is asserted/);assert.match(js,/Base map unavailable/);
});
test('Camera players are explicit opt in, original links survive without JS',()=>{
 assert.match(html,/data-camera="launch" disabled/);assert.match(html,/data-camera="depot" disabled/);assert.match(js,/youtube-nocookie\.com\/embed/);assert.match(js,/panel\.replaceChildren\(\)/);assert.match(html,/two-harbors-depot-cam\.html/);assert.match(html,/<noscript>/);
});
test('Creator and source registration remain coherent',()=>{
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];assert.ok(graph.some(x=>x['@id']==='https://chrisizworski.com/#person'&&x['@type']==='Person'));
 const reg=require('../benchmarks/tool-network-registry.json'),t=reg.tools.find(x=>x.id==='two-harbors-ore-dock');assert.equal(t.searchTreatment.status,'noindex-pilot');assert.ok(reg.relationships.some(x=>x.from===t.id&&x.to==='duluth-canal-park'));
});
