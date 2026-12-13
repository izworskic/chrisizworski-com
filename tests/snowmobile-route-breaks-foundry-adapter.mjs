import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const args=process.argv.slice(2);
const rootIndex=args.indexOf('--source-root');
const root=path.resolve(rootIndex>=0&&args[rootIndex+1]?args[rootIndex+1]:process.cwd());
const cases=[];
const htmlPath=path.join(root,'public/snowmobile/index.html');
const sitemapPath=path.join(root,'public/sitemap-winter.xml');
const html=existsSync(htmlPath)?readFileSync(htmlPath,'utf8'):'';
const sitemap=existsSync(sitemapPath)?readFileSync(sitemapPath,'utf8'):'';

function add(id,passed,observed){cases.push({id,passed:Boolean(passed),observed:String(observed)});}
function line(x0,x1,y){return {type:'LineString',coordinates:[[x0,y],[(x0+x1)/2,y+0.001],[x1,y]]};}

const canonicalOk=html.includes('rel="canonical" href="https://chrisizworski.com/snowmobile/"')
  &&html.includes('"@type":"Person"')
  &&html.includes('https://chrisizworski.com/#person')
  &&html.includes('Built by Chris Izworski');
add('preserve-canonical-person-attribution',canonicalOk,canonicalOk?'Canonical, Person ID and visible Chris attribution remain present.':'One or more existing identity elements are missing.');
const noScriptFallback=html.includes('<noscript>')&&html.includes('Michigan DNR snowmobile trail map and closure information')&&html.includes('Michigan DNR closure notice')&&html.includes('DNR reroute map');
add('no-JS fallback keeps official DNR sources available',noScriptFallback,noScriptFallback?'Without JavaScript, the page still links to the official DNR map, closure notice and published reroute map.':'No-JS official DNR source fallback is incomplete.');

const ledeEnd=html.indexOf('</p>',html.indexOf('<p class="lede">'));
const mapStart=html.indexOf('<section class="panel" aria-labelledby="map-title">');
const routeStart=html.indexOf('<section class="panel route-break-tool"');
const decisionFirst=ledeEnd>=0&&routeStart>ledeEnd&&mapStart>routeStart&&html.includes('id="route-break-form"');
add('decision-first-corridor-check',decisionFirst,decisionFirst?'The region, town and DNR corridor picker appears immediately after the lede and before the statewide map.':'The corridor picker is not first in the decision journey.');

const modified=html.match(/"dateModified":"(\d{4}-\d{2}-\d{2})"/);
const sitemapEntry=sitemap.match(/<loc>https:\/\/chrisizworski\.com\/snowmobile\/<\/loc><lastmod>([^<]+)<\/lastmod>/);
const dateSync=Boolean(modified&&sitemapEntry&&modified[1]===sitemapEntry[1]);
add('preserve-canonical-sitemap-date',dateSync,dateSync?'Page dateModified and winter sitemap lastmod agree.':'Page dateModified and winter sitemap lastmod do not agree.');

const modulePath=path.join(root,'lib/snowmobile/route-breaks.mjs');
if(!existsSync(modulePath)){
  add('up8-closure-verdict',false,'Baseline has no corridor-level DNR closure verdict engine.');
  add('no-listed-closure-caveat',false,'Baseline has no corridor-level no-listed-closure verdict or mandatory caveat.');
  add('stale-data-downgrade',false,'Baseline has no route-check freshness downgrade.');
  add('dnr-only-reroute',false,'Baseline has no DNR-only reroute extraction contract.');
}else{
  const route=await import(pathToFileURL(modulePath).href);
  const sources=await import(pathToFileURL(path.join(root,'lib/snowmobile/sources.mjs')).href);
  const now=Date.parse('2026-12-13T12:00:00.000Z');
  const recent=Date.parse('2026-12-10T22:10:20.000Z');
  const fresh=(trailFeatures,closureFeatures)=>({trailFeatures,closureFeatures,closureQueryOk:true,closureLayerLatestEdit:recent,trailLayerLatestEdit:recent});
  const trail=(id,name,geometry,status)=>sources.normalizeOpenTrailFeature({
    type:'Feature',
    properties:{GlobalID:id,TrailNamePrimary:name,SnowmobileName:name,County:'Ontonagon',OpenClosedStatusSnowmobile:status||'Open',last_edited_date:recent},
    geometry
  });
  const closure=(id,name,geometry,comments)=>sources.normalizeRestrictionFeature({
    type:'Feature',
    properties:{GlobalID:id,Snowmobile:'Snowmobile',TrailNamePrimary:name,County:'Ontonagon',OpenClosedStatusSnowmobile:'Temporarily Closed Due To Bridge Maintenance Or Repair',PublicComments:comments,last_edited_date:recent},
    geometry
  });

  const agateGeometry=line(-89.03,-89.10,46.47);
  const officialComment='10/23/2026: UP 8 is temporarily closed while the Agate bridge is repaired. Snowombile Trail users can use trails UP 107, UP 150, and UP 3 as a reroute.';
  const up8=route.resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up8-agate-falls');
  const interrupted=route.evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor:up8,
    evidence:fresh(
      [trail('{AGATE-UP8}','UP 8',agateGeometry,'Temporarily Closed Due To Bridge Maintenance Or Repair')],
      [closure('{AGATE-UP8}','UP 8',agateGeometry,officialComment)]
    ),
    now
  });
  add('up8-closure-verdict',interrupted.verdict==='ROUTE_INTERRUPTED'&&interrupted.detour?.trails?.join('|')==='UP 107|UP 150|UP 3',interrupted.verdict+'; detour='+(interrupted.detour?.trails?.join(', ')||'none'));

  const up107=route.resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up107-ontonagon');
  const noClosure=route.evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor:up107,
    evidence:fresh([trail('{UP107-A}','UP 107',line(-89.2,-89.18,46.47))],[]),
    now
  });
  const exactVerdictStatement='No listed closure does not mean open, groomed, or safe.';
  add('no-listed-closure-verdict-statement',noClosure.verdict==='NO_LISTED_CLOSURE'&&noClosure.verdictStatement===exactVerdictStatement,noClosure.verdict+'; verdict statement='+(noClosure.verdictStatement||'missing'));
  const exactCaveat='This result does not verify trail opening, grooming, snow cover, or riding safety.';
  add('no-listed-closure-caveat',noClosure.verdict==='NO_LISTED_CLOSURE'&&noClosure.caveat===exactCaveat,noClosure.verdict+'; caveat='+(noClosure.caveat||'missing'));

  const stale=route.evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor:up107,
    evidence:{trailFeatures:[trail('{UP107-A}','UP 107',line(-89.2,-89.18,46.47))],closureFeatures:[],closureQueryOk:true,closureLayerLatestEdit:now-(15*86400000),trailLayerLatestEdit:recent},
    now
  });
  add('stale-data-downgrade',stale.verdict==='UNVERIFIED'&&stale.freshness?.sources?.some(s=>s.stale),stale.verdict+'; '+stale.message);

  const published=route.extractDnrSnowmobileReroute(officialComment);
  const absent=route.extractDnrSnowmobileReroute('The bridge is closed. Check the official DNR notice.');
  add('dnr-only-reroute',published.join('|')==='UP 107|UP 150|UP 3'&&absent.length===0,'published='+published.join(', ')+'; absent-source='+absent.length);
  const noRerouteClosure=closure('{AGATE-NO-REROUTE}','UP 8',agateGeometry,'10/23/2026: UP 8 temporarily closed for bridge repairs.');
  const noReroute=route.evaluateRouteBreak({region:'keweenaw-copper-country',town:'Bruce Crossing',corridor:up8,evidence:fresh([trail('{AGATE-NO-REROUTE}','UP 8',agateGeometry,'Temporarily Closed Due To Bridge Maintenance Or Repair')],[noRerouteClosure]),now});
  add('no-unpublished-reroute-or-map',noReroute.verdict==='ROUTE_INTERRUPTED'&&noReroute.detour===null&&!noReroute.sources.map,'No DNR reroute text means no detour and no reroute map link.');
}
process.stdout.write(JSON.stringify({cases})+'\n');
