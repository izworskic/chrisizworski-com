'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Evidence = require('../public/assets/garden-tools/leafcutter-evidence.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'public/leafcutter-bees/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];

function planner(options={}) {
  const nodes = {};
  function element(id) {
    return nodes[id] ||= {
      id, value: '', textContent: '', children: [], attrs: {}, handlers: {},
      addEventListener(type, handler) { this.handlers[type] = handler; },
      appendChild(child) { this.children.push(child); },
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k]; },
    };
  }
  for (const k of ['zone','month','flowers','temp','nest','region','result-title','result-text',
    'result-actions','result-caveat','season-label','season-head','season-intro','season-actions','season-foot', 'brood-stage','brood-stage-wrap', 'bee-location', 'bee-check', 'bee-weather-status','bee-day-strip','bee-issued','bee-flower-guide','bee-flower-list','bee-forecast-desk','bee-zip','bee-geo-note']) element(k);
  Object.assign(nodes.zone, { value: '6a' });
  Object.assign(nodes.flowers, { value: 'unknown' });
  Object.assign(nodes.temp, { value: 'unknown' });
  Object.assign(nodes.nest, { value: 'none' });
  Object.assign(nodes.region, { value: 'michigan' });
  Object.assign(nodes['brood-stage'], {value: 'planning'});
  Object.assign(nodes['bee-location'], {value: 'bay-city'});
  const paths = ['wild','managed'].map(v => ({
    ...element('path-' + v),
    getAttribute(k) { return k === 'data-path' ? v : this.attrs[k]; }
  }));
  const seasons = ['spring','summer','fall','winter'].map(v => ({
    ...element('season-' + v),
    getAttribute(k) { return k === 'data-season' ? v : this.attrs[k]; }
  }));
  const journeys = ['spring','summer','fall','winter'].map(v => ({
    ...element('journey-' + v),
    getAttribute(k) { return k === 'data-journey-phase' ? v : this.attrs[k]; }
  }));
  const document = {
    getElementById: element,
    querySelectorAll(q) { return q === '[data-path]' ? paths : q === '[data-season]' ? seasons : q === '[data-journey-phase]' ? journeys : []; },
    createElement(tag) { return { textContent: '', tag, appendChild() {}, className: '', attrs: {} }; },
    createTextNode(t) { return {textContent:t}; },
    addEventListener() {}
  };
  const DateClass=options.Date||Date;
  const window={addEventListener(){},LeafcutterEvidence:{
    seasonValid:(data,zip,city)=>Evidence.seasonValid(data,zip,city,new DateClass()),
    weatherValid:(data,zip,city)=>Evidence.weatherValid(data,zip,city,new DateClass())
  }};
  vm.runInNewContext(script, { document, window, setInterval(){}, Date: DateClass, fetch: options.fetch });
  function set(k, v) { nodes[k].value = v; const event=nodes[k].handlers.change||nodes[k].handlers.input; if(event)event(); else throw new Error('No handler for '+k); }
  return { nodes, paths, seasons, journeys, set,
    title: () => nodes['result-title'].textContent,
    caveat: () => nodes['result-caveat'].textContent };
}

test('leafcutter guide is indexable with valid JSON-LD, primary sources and accessible planner', () => {
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(html, /rel="canonical" href="https:\/\/chrisizworski.com\/leafcutter-bees\/"/);
  assert.ok(script);
  const json = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.ok(json['@graph'].some(item => item['@type'] === 'WebApplication'));
  for (const s of ['Michigan State','Xerces','USGS','SARE','Crown Bees','leafcutter-bees/#bee-planner']) {
    if (s === 'leafcutter-bees/#bee-planner') assert.ok(html.includes(s)); else assert.ok(html.includes(s), s);
  }
  assert.match(html, /Five steps to put occupied nesting tubes away safely/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /@media\(max-width:760px\)\{[\s\S]*?\.house-grid\{grid-template-columns:1fr\}/);
  assert.ok((html.match(/<img\b/g) || []).length >= 2);
});

test('Experience OS field journal follows the same month, decision and seasonal nest chapter',()=>{
 const p=planner();
 const base=p.nodes['result-title'].textContent;
 assert.equal(p.nodes['bee-first-title'].textContent,base);
 p.journeys[0].handlers.click();
 assert.equal(p.nodes.month.value,'3');
 assert.match(p.nodes['bee-story-title'].textContent,/Make a little room/);
 assert.equal(p.nodes['bee-year-display'].attrs['data-phase'],'spring');
 assert.equal(p.nodes['bee-first-title'].textContent,p.title());
 const spring=p.title();
 const springChapterAction=p.nodes['bee-story-action'].textContent;
 p.journeys[1].handlers.click();
 assert.equal(p.nodes.month.value,'6');
 assert.match(p.nodes['bee-story-title'].textContent,/A small bee/);
 assert.equal(p.title(),spring,'Habitat-first verdict remains correct without a nest in either season');
 assert.notEqual(p.nodes['bee-story-action'].textContent,springChapterAction,'Season-specific garden work should change');
 p.journeys[0].handlers.click();
 assert.equal(p.title(),spring);
 assert.equal(p.nodes['bee-story-action'].textContent,springChapterAction,'A-B-A restores first field-note action');
 p.set('flowers','yes');
 assert.match(p.nodes['bee-evidence-observed'].textContent,/You reported plentiful open flowers/);
 p.set('flowers','unknown');
 assert.match(p.nodes['bee-evidence-observed'].textContent,/Flowering has not been confirmed/);
 p.set('month','10');
 assert.equal(p.nodes['bee-year-display'].attrs['data-phase'],'fall');
 assert.match(p.nodes['bee-first-meta'].textContent,/scenario/);
 assert.equal(p.nodes['bee-first-title'].textContent,p.title());
 const previous=p.nodes['bee-evidence-accumulated'].textContent;
 p.set('region','elsewhere');
 assert.match(p.nodes['bee-evidence-accumulated'].textContent,/not applicable/);
 p.set('region','michigan');
 assert.equal(p.nodes['bee-evidence-accumulated'].textContent,previous,'Returning to Michigan restores the current evidence state');
});
test('Experience OS journal has a static, credible no-JavaScript answer and photo credits',()=>{
 assert.match(html,/id="bee-nest-year"/);
 assert.match(html,/id="bee-story-action"/);
 assert.match(html,/id="bee-first-title"/);
 assert.match(html,/id="bee-evidence-observed"/);
 assert.match(html,/id="bee-evidence-accumulated"/);
 assert.match(html,/id="bee-evidence-forecast"/);
 assert.match(html,/not a nest inspection/i);
 assert.match(html,/Bob Peterson/);
 assert.match(html,/CC BY-SA 2.0/);
 assert.ok(html.indexOf('id="bee-result"')<html.indexOf('id="bee-forecast-desk"'),'Decisive answer precedes optional forecast detail');
});
test('leafcutter planner separates winter care and safe summer merchant conditions', () => {
  const p = planner();
  p.set('month', '10'); p.set('nest', 'full');
  assert.match(p.title(), /Occupied nests/);
  p.set('month', '6'); p.set('nest', 'empty'); p.set('flowers', 'yes'); p.set('temp', 'warm');
  p.paths[1].handlers.click();
  assert.match(p.title(), /Conditions match/);
  p.set('temp', 'cool'); assert.match(p.title(), /Do not schedule/);
  p.set('temp', 'warm'); p.set('flowers', 'no'); assert.match(p.title(), /Do not schedule/);
  p.paths[0].handlers.click(); assert.match(p.title(), /flowers are not/);
  p.set('month', '0'); p.set('nest', 'none'); assert.match(p.title(), /Plan your bee habitat/);
  p.set('zone', '3a'); assert.match(p.caveat(), /colder northern zone/);
  p.set('zone', '9b'); assert.match(p.caveat(), /warmer zone/);
  p.seasons[1].handlers.click(); assert.match(p.nodes['season-head'].textContent, /mothers/);
});


test('leafcutter stage control never mislabels dormant prepupae as release-ready', () => {
  const p = planner();
  p.set('month', '6');
  p.set('flowers', 'yes');
  p.set('temp', 'warm');
  p.paths[1].handlers.click();
  assert.equal(p.nodes['brood-stage-wrap'].hidden, false);
  p.set('brood-stage', 'dormant');
  assert.match(p.title(), /Protect dormant prepupae/);
  assert.doesNotMatch(p.title(), /Conditions match/);
  p.set('brood-stage', 'unknown');
  assert.match(p.title(), /confirm what stage/);
  p.set('brood-stage', 'ready');
  p.set('flowers', 'no');
  assert.match(p.title(), /poor for arriving ready-to-emerge/);
  p.set('month', '10');
  assert.match(p.title(), /cannot be put back to sleep/);
  p.paths[0].handlers.click();
  assert.equal(p.nodes['brood-stage-wrap'].hidden, true);
});

test('three-stage winter and incubation guide distinguishes wild nests and managed cocoons', () => {
  assert.match(html, /id="release-and-dormancy"/);
  assert.match(html, /cannot be placed back into winter dormancy/i);
  assert.match(html, /roughly 39–50°F/);
  assert.match(html, /do not mean putting damp wild nesting tubes in a household refrigerator/i);
  assert.match(html, /Do not offer one exact countdown/);
  assert.match(html, /Around 60°F daytime temperatures is a/);
  assert.match(html, /Crown Bees incubation explanation/);
  assert.match(html, /Kemp &amp; Bosch, 2001/);
});

test('release forecast desk keeps blooms and actual observation separate', () => {
  assert.match(html, /id="bee-location"/);
  assert.match(html, /id="bee-check"/);
  assert.match(html, /id="bee-day-strip"/);
  assert.match(html, /id="bee-flowers"/);
  assert.match(html, /climatological reference/);
  assert.match(html, /Forecast does not equal clearance/);
  assert.match(html, /National Weather Service/);
  assert.match(html, /Typical plant seasons/);
});


test('forecasts never override flowers, nest, stage or fail-closed behavior', async () => {
  class SummerDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super('2026-07-14T14:00:00Z'); }
    static now() { return Date.parse('2026-07-14T14:00:00Z'); }
  }
  let unavailable=false;
  const forecast={
    scope:'forecast-planning-only',provider:'National Weather Service',forecastOnly:true,
    issuedAt:'2026-07-14T12:00:00Z',checkedAt:'2026-07-14T14:00:00Z',
    sourceUrl:'https://api.weather.gov/gridpoints/DTX/99,99/forecast/hourly',
    site:{id:'bay-city',kind:'named-city',name:'Bay City',zip:null,latitude:43.6,longitude:-83.9},status:'WARM_STRETCH',fresh:true,timeZone:'America/Detroit',
    firstWarmStretch:{startDate:'2026-07-15',endDate:'2026-07-16'},
    daily:[{date:'2026-07-15',highF:78,lowDayF:65,daylightHours:8,coverage:'sufficient',precipPeakPct:20,signal:'WARM_DAY'},
           {date:'2026-07-16',highF:79,lowDayF:66,daylightHours:8,coverage:'sufficient',precipPeakPct:20,signal:'WARM_DAY'}],
    heat:{status:'INSUFFICIENT',baseF:50,unit:'F-degree-days',scope:'forecast-only-garden-warmth-index',daily:[],completeDays:0,totalDegreeDaysF:null,warmDaytimeHours:null}
  };
  const fetch=async url=>{
    if (url.includes('mode=locations')) return {ok:true,json:async()=>({locations:[{id:'bay-city',name:'Bay City',region:'Central Lower'}]})};
    if (unavailable) return {ok:false,status:503};
    return {ok:true,json:async()=>forecast};
  };
  const p=planner({Date:SummerDate,fetch});
  p.set('month','6');p.set('nest','empty');p.set('flowers','yes');
  p.paths[1].handlers.click();
  await p.nodes['bee-check'].handlers.click();
  assert.match(p.title(),/possible release-planning window/);
  assert.doesNotMatch(p.title(),/release today/i);
  p.set('flowers','no');assert.match(p.title(),/not release-ready/);
  p.set('flowers','yes');p.set('nest','none');assert.match(p.title(),/not release-ready/);
  p.set('nest','empty');p.set('month','10');assert.match(p.title(),/Plan your bee habitat/);
  p.set('month','6');unavailable=true;
  await p.nodes['bee-check'].handlers.click();
  assert.match(p.title(),/Forecast unavailable/);
  assert.doesNotMatch(p.title(),/possible release-planning window/);
});

test('ZIP lookup is dominant over city and invalidates stale city forecast on change',async()=>{
 class SummerDate extends Date{
  constructor(...a){if(a.length)super(...a);else super('2026-07-14T14:00:00Z')}
  static now(){return Date.parse('2026-07-14T14:00:00Z')}
 }
 const requests=[];
 const weather={
   scope:'forecast-planning-only',provider:'National Weather Service',forecastOnly:true,
   issuedAt:'2026-07-14T12:00:00Z',checkedAt:'2026-07-14T14:00:00Z',
   sourceUrl:'https://api.weather.gov/gridpoints/DTX/77,88/forecast/hourly',fresh:true,status:'WARM_STRETCH',timeZone:'America/Detroit',
   firstWarmStretch:{startDate:'2026-07-15',endDate:'2026-07-16'},daily:[{date:'2026-07-15',highF:78,lowDayF:65,daylightHours:8,coverage:'sufficient',signal:'WARM_DAY',precipPeakPct:10},{date:'2026-07-16',highF:79,lowDayF:66,daylightHours:8,coverage:'sufficient',signal:'WARM_DAY',precipPeakPct:10}],heat:{status:'INSUFFICIENT',baseF:50,unit:'F-degree-days',scope:'forecast-only-garden-warmth-index',daily:[],completeDays:0,totalDegreeDaysF:null,warmDaytimeHours:null}};
 const fetch=async url=>{
  requests.push(String(url));
  if(url.includes('mode=locations'))return{ok:true,json:async()=>({locations:[{id:'bay-city',name:'Bay City',region:'Central Lower'}]})};
  if(url.includes('zip=48706'))return{ok:true,json:async()=>({...weather,site:{id:'zip:48706',kind:'zcta-interior-point',zip:'48706',name:'ZIP 48706 area',latitude:43.62,longitude:-83.92}})};
  return{ok:true,json:async()=>({...weather,site:{id:'bay-city',kind:'named-city',name:'Bay City',zip:null,latitude:43.6,longitude:-83.9}})};
 };
 const p=planner({Date:SummerDate,fetch});
 p.set('month','6');p.set('nest','empty');p.set('flowers','yes');p.paths[1].handlers.click();
 await p.nodes['bee-check'].handlers.click();
 assert.match(p.title(),/possible release-planning window/);
 p.set('bee-zip','48706');
 assert.doesNotMatch(p.title(),/possible release-planning window/);
 await p.nodes['bee-check'].handlers.click();
 assert.match(p.title(),/possible release-planning window/);
 assert.ok(requests.some(x=>x.includes('zip=48706')));
 assert.match(p.nodes['bee-geo-note'].textContent,/2020 statistical ZIP-area/);
 assert.equal(p.nodes['bee-zip'].value,'48706');
 p.set('bee-zip','90210');
 assert.doesNotMatch(p.title(),/possible release-planning window/);
 await p.nodes['bee-check'].handlers.click();
 assert.match(p.nodes['bee-weather-status'].children.map(x=>x.textContent).join(' '),/valid Michigan ZIP/);
 assert.ok(!requests.some(x=>x.includes('90210')),'invalid ZIP must not cause a network request');
 p.set('bee-zip','');
 await p.nodes['bee-check'].handlers.click();
 assert.match(p.title(),/possible release-planning window/);
});


test('Freighter View Farms photo notes show four self-hosted authentic garden photographs with truthful context',()=>{
 const match=html.match(/<section id="from-my-garden"[\s\S]*?<\/section>/);
 assert.ok(match,'The Michigan photo field notes are an accessible inline section');
 const field=match[0];
 assert.match(field,/From my garden on Saginaw Bay/);
 const src=[...field.matchAll(/<img\b[^>]*src="([^"]+)"[^>]*>/g)];
 assert.equal(src.length,4,'The editorial essay must use four purposeful photographs, not a generic gallery');
 for(const [,image] of src){
  assert.ok(image.startsWith('/images/leafcutter-fvf-')&&image.endsWith('.webp'),'Use optimized first-party assets');
  const filename=path.join(__dirname,'..','public',image.slice(1));
  assert.ok(fs.existsSync(filename),image+' must be present in the deployed output');
  const bytes=fs.readFileSync(filename);
  assert.ok(bytes.byteLength>5000 && bytes.subarray(0,4).toString('ascii')==='RIFF' && bytes.subarray(8,12).toString('ascii')==='WEBP','Expected a real WebP file: '+image);
 }
 assert.equal((field.match(/Photograph by Chris Izworski/g)||[]).length,4);
 assert.match(field,/2024\/10\/11\/leafcutter-bees-garden/);
 assert.match(field,/2026\/06\/28\/leafcutter-bees-arrive-summer/);
 assert.match(field,/cannot confirm occupants or successful emergence/);
 assert.match(field,/cannot simply be put back to sleep/);
 assert.match(field,/not a species-identification test/);
 assert.ok(html.indexOf('id="bee-first-title"')<html.indexOf('id="from-my-garden"'),'The visitor decision must precede the optional photo essay');
 assert.ok(html.includes('src="/images/leafcutter-bee-carrying-leaf-bob-peterson.jpg"'),'Retain the identified existing hero photo');
});


test('Leafcutter tool is discoverable once in Michigan gardening, main Tools, ItemList and registry',()=>{
 const read=rel=>fs.readFileSync(path.join(__dirname,'..',rel),'utf8');
 const garden=read('public/michigan-gardening/index.html');
 const directory=read('public/tools/index.html');
 const registry=JSON.parse(read('benchmarks/tool-network-registry.json'));
 const url='https://chrisizworski.com/leafcutter-bees/';
 assert.ok(garden.includes('Leafcutter Bees: Seasonal Care, Nesting'),'The Michigan gardening guide must describe the updated leafcutter tool');
 assert.ok(garden.includes('leafcutter-fvf-bee-house-saginaw-bay-chris-izworski.webp'),'The garden card should show the owner photograph');
 assert.equal((directory.match(/data-tool-id="leafcutter-bees"/g)||[]).length,1);
 assert.ok(directory.includes('href="/leafcutter-bees/"'),'Main Tools directory should open the canonical guide');
 const scripts=[...directory.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
 assert.ok(scripts.length>0);
 const graph=JSON.parse(scripts[0][1])['@graph'];
 const itemList=graph.find(node=>node['@type']==='ItemList');
 const ids=[...directory.matchAll(/data-tool-id="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(ids.length,itemList.numberOfItems);
 assert.equal(itemList.itemListElement.filter(x=>x.item?.url===url).length,1);
 const index=itemList.itemListElement.findIndex(x=>x.item?.url===url);
 assert.equal(index,ids.indexOf('leafcutter-bees'),'Machine-readable and visible order should agree');
 assert.ok(itemList.itemListElement.every((x,i)=>x.position===i+1));
 assert.equal(registry.tools.filter(t=>t.id==='leafcutter-bees'&&t.canonical===url).length,1);
 assert.ok(registry.relationships.some(r=>r.from==='phenology'&&r.to==='leafcutter-bees'));
 assert.ok(registry.relationships.some(r=>r.from==='leafcutter-bees'&&r.to==='bloom-tracker'));
});
