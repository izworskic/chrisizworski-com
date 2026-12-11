'use strict';
const fs=require('node:fs');
const path=require('node:path');
const arg=process.argv.indexOf('--source-root');
if(arg<0||!process.argv[arg+1])throw new Error('Missing --source-root');
const root=process.argv[arg+1];
const html=fs.readFileSync(path.join(root,'public/michigan-cross-country-skiing/index.html'),'utf8');
const sitemap=fs.readFileSync(path.join(root,'public/sitemap-winter.xml'),'utf8');
const cases=[];
const add=(id,passed,observed)=>cases.push({id,passed:Boolean(passed),observed:String(observed)});
const shortlist=Array.from(html.matchAll(/<a class="shortlist-link" href="([^"]+)"[^>]*>([^<]+)/g));
const expected=[
  ['Huron Meadows Metropark','https://xcski.chrisizworski.com/trails/huronmeadows/'],
  ['Forbush Corner Nordic','https://xcski.chrisizworski.com/trails/forbush/'],
  ['Vasa Pathway','https://xcski.chrisizworski.com/trails/vasa/'],
  ['Tisdale Triangle Pathway','https://xcski.chrisizworski.com/trails/tisdale/'],
  ['Cadillac Pathway','https://xcski.chrisizworski.com/trails/cadillacpath/'],
  ['Wildwood Hills Pathway','https://xcski.chrisizworski.com/trails/wildwood/'],
  ['Blueberry Ridge Pathway','https://xcski.chrisizworski.com/regions/central-upper-peninsula/'],
  ['Algonquin Pathway','https://xcski.chrisizworski.com/trails/algonquin/']
];
const routeOk=shortlist.length===8&&expected.every((item,index)=>shortlist[index]&&shortlist[index][1]===item[1]&&shortlist[index][2].trim()===item[0]);
add('all-shortlist-routes-to-xcski',routeOk,shortlist.length+' shortlist links; all eight expected trail/region destinations are '+(routeOk?'correct':'not correct')+'.');
const titleOk=/<title>Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\/title>/.test(html)&&/<h1 id="page-title">Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\/h1>/.test(html);
add('query-first-search-surface',titleOk,'Exact query-first title and H1 are '+(titleOk?'preserved':'missing')+'.');
const summaryOk=html.includes('id="xc-weekend-summary"')&&html.includes('CAUTION: verify the operator before you drive')&&html.includes('id="open-xcski"')&&html.includes('https://xcski.chrisizworski.com/');
add('single-verdict-owner',summaryOk&&!html.includes('id="xc-weekend-planner"')&&!html.includes('michigan-xc-weekend.js'),'Main domain has one CAUTION summary and routes full trail decisions to xcski; no duplicate planner or script remains.');
const evidenceOk=html.includes('Observed snowfall')&&html.includes('Dated NWS reports')&&html.includes('Weekend forecast · modeled')&&html.includes('Open-Meteo provides modeled snow and weather');
add('observed-and-forecast-separated',evidenceOk,'Measured NWS snowfall and modeled Open-Meteo forecast are separate evidence cards with distinct limitations.');
const entityOk=html.includes('"@id":"https://chrisizworski.com/#person"')&&html.includes('Built by <a href="https://chrisizworski.com/#person">Chris Izworski</a>')&&html.includes('"dateModified":"2026-12-11"');
add('entity-and-date-integrity',entityOk,'Person entity, visible linked creator attribution, and WebPage dateModified are present.');
const noDuplicate=!html.includes('class="trail-grid"')&&!html.includes('id="xc-match-list"')&&!html.includes('id="xc-verdict-announcement"');
add('no-duplicated-trail-detail',noDuplicate,'The main-domain page contains a short linked shortlist, not duplicated trail cards, filter controls, or a second verdict engine.');
const sitemapEntry=sitemap.match(/<url>[\\s\\S]*?<loc>https:\\/\\/chrisizworski\\.com\\/michigan-cross-country-skiing\\/<\\/loc>[\\s\\S]*?<\\/url>/);
add('truthful-sitemap-lastmod',Boolean(sitemapEntry&&/<lastmod>2026-12-11<\\/lastmod>/.test(sitemapEntry[0])),'Winter sitemap retains the page with its actual 2026-12-11 modification date.');
process.stdout.write(JSON.stringify({cases})+'\\n');
