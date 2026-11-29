import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const page=n=>readFileSync('public/'+n+'/index.html','utf8');
const fitz=page('edmund-fitzgerald'),wreck=page('great-lakes-shipwrecks'),lights=page('great-lakes-lighthouses');
const js=readFileSync('public/assets/shipwreck-explorer.js','utf8');
function rows(html,id){const body=html.match(new RegExp('<tbody id="'+id+'">([\\s\\S]*?)<\\/tbody>'))[1];return [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m=>[...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c=>c[1].replace(/<[^>]*>/g,'').trim()));}
test('Fitzgerald historical attribution, protected access and 29-person roster are retained',()=>{
 assert.match(fitz,/June 8, 1958/);assert.doesNotMatch(fitz,/June 7, 1958/);
 assert.match(fitz,/NTSB[\s\S]{0,220}hatch-cover collapse/);
 assert.match(fitz,/46°59\.9′ N, 85°06\.6′ W/);
 assert.match(fitz,/site-specific provincial archaeological licence/);
 assert.match(fitz,/https:\/\/www\.ontario\.ca\/laws\/regulation\/060011/);
 assert.match(fitz,/https:\/\/www\.ntsb\.gov\/investigations\/pages\/dca76am001\.aspx/);
 assert.equal((fitz.match(/<tr><td class="num">/g)||[]).length,29);
 assert.match(fitz,/November 10, 2026 evening memorial was private/);
});
test('wreck records retain protected classification and unknown Griffin geography',()=>{
 const r=rows(wreck,'wrBody');assert.equal(r.length,63);
 const f=r.find(x=>x[0]==='Edmund Fitzgerald');assert.match(f[5],/Ontario waters/);assert.match(f[8],/Restricted \/ licensed/);
 const g=r.find(x=>x[0]==='Griffin');assert.equal(g[1],'Unknown');assert.match(g[5],/Exact location unknown/);
 assert.match(wreck,/window\.ShipwreckExplorerRefresh\(\)/);
 assert.match(js,/data-wreck-anchor/);assert.match(js,/Map library unavailable/);
 assert.match(js,/tile\.openstreetmap\.org/);assert.doesNotMatch(js,/basemaps\.cartocdn\.com/);
 assert.doesNotThrow(()=>new Script(js));
});
test('lighthouse directory counts and source scope correspond to actual rows',()=>{
 const r=rows(lights,'lhBody');assert.equal(r.length,110);
 assert.equal(r.filter(x=>x[6]==='Active').length,66);
 for(const [name,count] of [['Open',82],['Limited',10],['Not documented',18]])assert.equal(r.filter(x=>x[7]===name).length,count,name);
 assert.equal(r.find(x=>x[0].startsWith('Marblehead Light'))[3],'1821');
 assert.match(lights,/first lit in 1822/);
 assert.match(lights,/Lake Ontario is not yet covered/);
 assert.match(lights,/82 listed open, 10 limited, 18 not documented/);
 assert.match(lights,/ohiodnr\.gov\/go-and-do\/plan-a-visit\/find-a-property\/marblehead-lighthouse-state-park/);
 assert.match(lights,/not a live operating or access feed/);
});
