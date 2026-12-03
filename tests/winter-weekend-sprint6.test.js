'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const html=read('public/michigan-winter-weekends/index.html');
const js=read('public/assets/michigan-winter-weekend-desk.js');
const css=read('public/assets/michigan-winter-editorial.css');
const editorial=read('public/assets/michigan-winter-editorial.js');
const sitemap=read('public/sitemap-winter.xml');
const planner=require('../public/assets/michigan-winter-weekend-desk.js');
const cards=[...html.matchAll(/<article class="wf-story" id="(stop-\d+)"([^>]*)>/g)].map(m=>({
 id:m[1],
 region:m[2].match(/data-region="([^"]+)"/)?.[1],
 windows:(m[2].match(/data-window="([^"]+)"/)?.[1]||'').split(',')
}));
const tuesday=Date.parse('2026-11-11T01:30:00Z'); // 8:30 PM Tuesday in Michigan
test('planner reuses exactly twelve real guide entries and exposes a single editorial index',()=>{
 assert.equal(cards.length,12);
 assert.equal((html.match(/data-base="stop-\d+"/g)||[]).length,12);
 assert.doesNotMatch(html,/data-door=|data-blueprint=/);
 assert.equal((html.match(/<article class="wf-story"/g)||[]).length,12);
 assert.ok(html.includes('"numberOfItems":12'));
});
test('editorial shortlists use the actual regional and season flags and never invent candidates',()=>{
 assert.deepEqual(planner.shortlist(cards,{kind:'snowshoe'},tuesday).map(x=>x.id),['stop-2','stop-8','stop-11','stop-5']);
 assert.deepEqual(planner.shortlist(cards,{kind:'downhill',region:'north'},tuesday).map(x=>x.id),['stop-10']);
 assert.deepEqual(planner.shortlist(cards,{kind:'ships',region:'south'},tuesday).map(x=>x.id),['stop-12']);
 assert.deepEqual(planner.shortlist(cards,{kind:'xc',region:'south'},tuesday),[]);
 assert.deepEqual(planner.shortlist(cards,{kind:'bogus'},tuesday),[]);
 assert.equal(planner.shortlist(cards,{kind:'snowshoe',when:'all'},tuesday).length,6);
 for(const mode of Object.keys(planner.MODES)){
   assert.ok(planner.shortlist(cards,{kind:mode,when:'all'},tuesday).every(x=>cards.some(y=>x.id===y.id)));
 }
});
test('Michigan calendar, weekend boundary and no out-of-season false recommendations',()=>{
 assert.deepEqual(planner.weekendInfo(tuesday),{label:'Nov 14–Nov 15',window:'early'});
 assert.deepEqual(planner.weekendInfo(Date.parse('2026-11-15T21:00:00Z')),{label:'Nov 21–Nov 22',window:'early'});
 assert.equal(planner.weekendInfo(Date.parse('2027-06-01T12:00:00Z')).window,'outside');
 assert.deepEqual(planner.shortlist(cards,{kind:'snowshoe'},Date.parse('2027-06-01T12:00:00Z')),[]);
});
test('optional origin is editable, private, validated, and never a claimed drive time',()=>{
 assert.equal(planner.depthUrl('Bay City'),'/michigan-snow-depth/?origin=Bay%20City');
 assert.equal(planner.depthUrl('48706'),'/michigan-snow-depth/?origin=48706');
 assert.equal(planner.depthUrl(''),'/michigan-snow-depth/');
 assert.equal(planner.validOrigin('Bay City'),true);
 assert.equal(planner.validOrigin('<script>'),false);
 assert.equal(planner.depthUrl('<script>'),'/michigan-snow-depth/');
 assert.ok(!js.includes('geolocation'));
 assert.ok(!js.includes('localStorage'));
 assert.ok(!js.includes('fetch('));
});
test('crawlable default and input/alert accessibility',()=>{
 for(const id of ['ed-filter','ed-interest','ed-status','ed-interest-plan','wf-stories','ed-map-disclosure'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/id="ed-filter"><label/);
 assert.match(html,/aria-live="polite"/);
 assert.ok(html.includes('planning ideas, not verified live openings'));
 assert.ok(html.includes('https://mdotjboss.state.mi.us/MiDrive/map'));
 assert.ok(html.includes('https://www.nps.gov/piro/planyourvisit/winter-road-closures.htm'));
 assert.ok(html.includes('href="#stop-2"')&&html.includes('href="#stop-8"')&&html.includes('href="#stop-12"'));
 assert.ok(css.includes('@media(max-width:620px)'));
 assert.match(editorial,/planner\.shortlist/);
 assert.match(editorial,/planner\.activityPlan/);
 assert.doesNotMatch(html,/id="wkd-desk-form"/);
 assert.ok(!editorial.includes('localStorage')&&!editorial.includes('geolocation'));
});
test('preserve canonical, person attribution, original URL and winter sitemap stamp',()=>{
 assert.ok(html.includes('rel="canonical" href="https://chrisizworski.com/michigan-winter-weekends/"'));
 assert.ok(html.includes('https://chrisizworski.com/#person'));
 const stamp = html.match(/"dateModified":"(\d{4}-\d{2}-\d{2})"/)?.[1];
 assert.ok(stamp && stamp >= '2026-11-10');
 assert.ok(sitemap.includes('<loc>https://chrisizworski.com/michigan-winter-weekends/</loc><lastmod>'+stamp+'</lastmod>'));
 assert.equal((sitemap.match(/https:\/\/chrisizworski.com\/michigan-winter-weekends\//g)||[]).length,1);
 assert.ok(html.includes('/assets/michigan-winter-weekend-desk.js?v=20261202b'));
});

test('primary planner offers ice and dark skies with activity-specific plans and existing card handoffs',()=>{
 assert.match(html,/<option value="ice">/);assert.match(html,/<option value="stars">/);
 const winter=Date.parse('2027-02-10T12:00:00Z');
 assert.deepEqual(planner.shortlist(cards,{kind:'ice',region:'up'},winter).map(x=>x.id),['stop-1','stop-2','stop-5']);
 assert.deepEqual(planner.shortlist(cards,{kind:'stars',region:'north'},winter).map(x=>x.id),['stop-7','stop-9']);
 for(const [mode,cfg] of Object.entries(planner.MODES))for(const id of cfg.ids)assert.ok(planner.activityPlan(mode,id),mode+' '+id);
 assert.match(planner.activityPlan('downhill','stop-3'),/Marquette Mountain lifts/);
 assert.match(planner.activityPlan('ships','stop-6'),/during maintenance/);
 assert.match(planner.activityPlan('ice','stop-5'),/confirmed legal winter access/);
 assert.match(html,/new 1,100-foot brink boardwalk/);
 assert.match(html,/no designated uphill trail/);
 assert.doesNotMatch(html,/climb the signed uphill route/);
 assert.match(js,/el\.querySelectorAll\('a\.wf-tool'\)/);
 assert.equal(cards.filter(c=>c.region==='up').length,6);assert.equal(cards.filter(c=>c.region==='south').length,1);
});
