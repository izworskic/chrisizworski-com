'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const html=read('public/heirloom-tomatoes-michigan/index.html');
const pairs=[["Cherokee Purple","Cherokee Purple"],["Brandywine (Pink)","Brandywine Pink"],["Black Krim","Black Krim"],["Mortgage Lifter","Mortgage Lifter"],["Green Zebra","Green Zebra"],["Stupice","Stupice"],["Aunt Ruby's German Green","Aunt Rubys German Green"],["San Marzano","San Marzano"],["Yellow Pear","Yellow Pear"],["Principe Borghese","Principe Borghese"]];
test('every guide card carries the specific tomato, not a generic catalog or another crop',()=>{
 const cards=[...html.matchAll(/<div class="variety-card">\s*<div class="variety-name">([^<]+)<\/div>([\s\S]*?)<p class="seed-shopping-link"><a href="([^"]+)" data-track-tool="seed-finder" data-placement="heirloom-tomatoes-variety">([^<]+)<\/a><\/p>/g)];
 assert.equal(cards.length,pairs.length);
 cards.forEach((c,i)=>{assert.equal(c[1],pairs[i][0]);const u=new URL(c[3],'https://chrisizworski.com');assert.equal(u.pathname,'/seed-finder/');assert.equal(u.searchParams.get('q'),pairs[i][1]+' tomato');assert.equal(c[4],'Compare '+pairs[i][0]+' seed prices');assert.match(c[2],/class="fvf-note"/);});
 // Seed Finder's browser suite follows the actual guide link and asserts the rendered variety.
});
test('canonical, title and measurement integration remain stable',()=>{
 assert.match(html,/<title>Best Heirloom Tomatoes for Michigan \| Chris Izworski<\/title>/);assert.match(html,/rel="canonical" href="https:\/\/chrisizworski.com\/heirloom-tomatoes-michigan\/"/);assert.match(html,/data-analytics-page="heirloom-tomatoes-michigan"/);assert.match(html,/src="\/assets\/tool-engagement.js"/);
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 const guide=schema['@graph'].find(item=>item['@type']==='Article');
 assert.match(guide.dateModified,/^\d{4}-\d{2}-\d{2}$/);
 assert.ok(guide.dateModified>='2026-12-15','The shared garden navigation update must be reflected in the article date');
 const entry=read('public/sitemap.xml').match(/<loc>https:\/\/chrisizworski\.com\/heirloom-tomatoes-michigan\/<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/);
 assert.ok(entry,'The canonical tomato guide needs a sitemap lastmod');
 assert.equal(entry[1],guide.dateModified);
 const j=JSON.parse(read('benchmarks/tool-network-registry.json'));assert.ok(j.tools.some(t=>t.id==='heirloom-tomatoes-michigan'));assert.equal(j.relationships.filter(e=>e.from==='heirloom-tomatoes-michigan'&&e.to==='seed-finder').length,1);
});
test('existing click tracker emits symbolic destination and placement, not raw variety query',()=>{
 const calls=[];let handler;const window={gtag:(...a)=>calls.push(a),va:()=>{}};const document={body:{dataset:{analyticsPage:'heirloom-tomatoes-michigan'}},addEventListener:(name,fn)=>{if(name==='click')handler=fn;}};
 vm.runInNewContext(read('public/assets/tool-engagement.js'),{window,document});
 handler({target:{closest:()=>({dataset:{trackTool:'seed-finder',placement:'heirloom-tomatoes-variety'},href:'https://chrisizworski.com/seed-finder/?q=Green%20Zebra%20tomato'})}});
 assert.equal(calls.length,1);assert.equal(calls[0][1],'tool_open');assert.equal(calls[0][2].tool_id,'seed-finder');assert.equal(calls[0][2].placement,'heirloom-tomatoes-variety');assert.doesNotMatch(JSON.stringify(calls),/Green|Zebra|\?q=/);
});
