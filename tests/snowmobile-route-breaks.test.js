import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizeOpenTrailFeature,normalizeRestrictionFeature} from '../lib/snowmobile/sources.mjs';
import {
  evaluateRouteBreak,
  extractDnrSnowmobileReroute,
  extractDnrCommentDates,
  getRouteBreakOptions,
  resolveRouteBreakCorridor,
  ROUTE_BREAK_STALE_DAYS
} from '../lib/snowmobile/route-breaks.mjs';

const NOW=Date.parse('2026-12-13T12:00:00.000Z');
const RECENT=Date.parse('2026-12-10T22:10:20.000Z');
const line=(x0,x1,y=46.47)=>({type:'LineString',coordinates:[[x0,y],[x0+(x1-x0)/2,y+0.001],[x1,y]]});
const corridor=resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up8-agate-falls');
const trail=(id,name,geometry,extra={})=>normalizeOpenTrailFeature({type:'Feature',properties:{GlobalID:id,TrailNamePrimary:name,SnowmobileName:name,County:'Ontonagon',OpenClosedStatusSnowmobile:'Open',last_edited_date:RECENT,...extra},geometry});
const closure=(id,name,geometry,extra={})=>normalizeRestrictionFeature({type:'Feature',properties:{GlobalID:id,Snowmobile:'Snowmobile',TrailNamePrimary:name,County:'Ontonagon',OpenClosedStatusSnowmobile:'Temporarily Closed Due To Bridge Maintenance Or Repair',last_edited_date:RECENT,...extra},geometry});
const freshEvidence=(trailFeatures,closureFeatures=[])=>({
  trailFeatures,
  closureFeatures,
  closureQueryOk:true,
  closureLayerLatestEdit:RECENT,
  trailLayerLatestEdit:RECENT
});

test('the Agate Falls UP 8 proving case returns an interrupted verdict only for a matched DNR segment',()=>{
  const geometry=line(-89.03,-89.10);
  const comments='10/23/2026: Snowmobile Trail 8 (Ontonagon County) temporarily closed for the 2026/2027 snowmobile season while the Agate bridge is repaired. Snowombile Trail users can use trails UP 107, UP 150, and UP 3 as a reroute.';
  const segment=trail('{AGATE-UP8}','UP 8',geometry,{OpenClosedStatusSnowmobile:'Temporarily Closed Due To Bridge Maintenance Or Repair'});
  const closed=closure('{AGATE-UP8}','UP 8',geometry,{PublicComments:comments});
  const result=evaluateRouteBreak({region:'keweenaw-copper-country',town:'Bruce Crossing',corridor,evidence:freshEvidence([segment],[closed]),now:NOW});
  assert.equal(result.verdict,'ROUTE_INTERRUPTED');
  assert.match(result.label,/ROUTE INTERRUPTED/);
  assert.equal(result.evidence.status,'Temporarily Closed Due To Bridge Maintenance Or Repair');
  assert.deepEqual(result.detour.trails,['UP 107','UP 150','UP 3']);
  assert.equal(result.sources.notice,'https://www.michigan.gov/dnr/about/newsroom/releases/2026/10/20/snowmobile-trail-over-agate-falls-in-ontonagon-county-to-be-closed-this-winter');
  assert.ok(result.sources.map,'Official reroute map is shown when DNR publishes the reroute.');
  assert.equal(result.evidence.noticeDates.lastDate,'2026-10-23');
  assert.equal(result.evidence.recordLastEditedAt,new Date(RECENT).toISOString());
  assert.equal(result.freshness.thresholdDays,14);
});

test('a current corridor with no matching closure returns the exact no-listed-closure warning, never an open or safe verdict',()=>{
  const segment=trail('{UP107-A}','UP 107',line(-89.2,-89.18));
  const result=evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor:resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up107-ontonagon'),
    evidence:freshEvidence([segment],[]),
    now:NOW
  });
  assert.equal(result.verdict,'NO_LISTED_CLOSURE');
  assert.equal(result.label,'NO LISTED CLOSURE ON THIS CORRIDOR');
  assert.equal(result.verdictStatement,'No listed closure does not mean open, groomed, or safe.');
  assert.equal(result.evidence.closureCandidateCount,0);
  assert.equal(result.evidence.matchedClosureCount,0);
  assert.equal(result.caveat,'This result does not verify trail opening, grooming, snow cover, or riding safety.');
  assert.equal(result.detour,null);
  assert.equal(result.sources.map,undefined);
  assert.equal(result.sources.notice,undefined);
  assert.ok(result.sources.wherePage);
  assert.doesNotMatch(result.label,/open|safe/i);
});

test('a closure elsewhere on the same trail number does not break this selected corridor segment',()=>{
  const segment=trail('{UP107-NEAR-TOWN}','UP 107',line(-89.2,-89.18));
  const distantClosure=closure('{UP107-FAR-AWAY}','UP 107',line(-88.1,-88.08));
  const result=evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor:resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up107-ontonagon'),
    evidence:freshEvidence([segment],[distantClosure]),
    now:NOW
  });
  assert.equal(result.verdict,'NO_LISTED_CLOSURE');
});

test('a source older than the 14-day freshness limit downgrades a would-be no-closure result to unverified',()=>{
  const segment=trail('{UP107-A}','UP 107',line(-89.2,-89.18));
  const stale=NOW-(15*86400000);
  const result=evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor:resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up107-ontonagon'),
    evidence:{trailFeatures:[segment],closureFeatures:[],closureQueryOk:true,closureLayerLatestEdit:stale,trailLayerLatestEdit:RECENT},
    now:NOW
  });
  assert.equal(result.verdict,'UNVERIFIED');
  assert.match(result.message,/14 days/);
  assert.ok(result.freshness.sources.some(s=>s.stale));
  assert.equal(ROUTE_BREAK_STALE_DAYS,14);
});


test('the 14-day freshness boundary is exact: 14 days is current, anything older is stale',()=>{
  const segment=trail('{UP107-A}','UP 107',line(-89.2,-89.18));
  const corridor=resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up107-ontonagon');
  const atBoundary=evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor,
    evidence:{trailFeatures:[segment],closureFeatures:[],closureQueryOk:true,closureLayerLatestEdit:NOW-(14*86400000),trailLayerLatestEdit:RECENT},
    now:NOW
  });
  const oneMillisecondOlder=evaluateRouteBreak({
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    corridor,
    evidence:{trailFeatures:[segment],closureFeatures:[],closureQueryOk:true,closureLayerLatestEdit:NOW-(14*86400000)-1,trailLayerLatestEdit:RECENT},
    now:NOW
  });
  assert.equal(atBoundary.verdict,'NO_LISTED_CLOSURE');
  assert.equal(oneMillisecondOlder.verdict,'UNVERIFIED');
  assert.ok(oneMillisecondOlder.freshness.sources.some(s=>s.stale));
});

test('missing trail geometry or missing dated source evidence is unverified, not closure-free',()=>{
  const noGeometry=trail('{UP107-A}','UP 107',null);
  const missingGeometry=evaluateRouteBreak({region:'keweenaw-copper-country',town:'Bruce Crossing',corridor:resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up107-ontonagon'),evidence:freshEvidence([noGeometry],[]),now:NOW});
  assert.equal(missingGeometry.verdict,'UNVERIFIED');
  const undated=evaluateRouteBreak({region:'keweenaw-copper-country',town:'Bruce Crossing',corridor:resolveRouteBreakCorridor('keweenaw-copper-country','Bruce Crossing','up107-ontonagon'),evidence:{trailFeatures:[trail('{UP107-A}','UP 107',line(-89.2,-89.18))],closureFeatures:[],closureQueryOk:true,closureLayerLatestEdit:null,trailLayerLatestEdit:RECENT},now:NOW});
  assert.equal(undated.verdict,'UNVERIFIED');
});

test('detour trail numbers are extracted only from explicit DNR snowmobile reroute text',()=>{
  const official='10/23/2026: Snowombile Trail users can use trails UP 107, UP 150, and UP 3 as a reroute.';
  assert.deepEqual(extractDnrSnowmobileReroute(official),['UP 107','UP 150','UP 3']);
  assert.deepEqual(extractDnrSnowmobileReroute('The bridge is closed. Check local signs and current trail notices.'),[]);
  assert.deepEqual(extractDnrSnowmobileReroute('ORV users can take Calderwood Road as a reroute.'),[]);
  const geometry=line(-89.03,-89.10);
  const withoutPublishedReroute=closure('{AGATE-UP8-NO-REROUTE}','UP 8',geometry,{PublicComments:'10/23/2026: UP 8 temporarily closed for bridge repairs.'});
  const noReroute=evaluateRouteBreak({region:'keweenaw-copper-country',town:'Bruce Crossing',corridor,evidence:freshEvidence([trail('{AGATE-UP8-NO-REROUTE}','UP 8',geometry,{OpenClosedStatusSnowmobile:'Temporarily Closed Due To Bridge Maintenance Or Repair'})],[withoutPublishedReroute]),now:NOW});
  assert.equal(noReroute.verdict,'ROUTE_INTERRUPTED');
  assert.equal(noReroute.detour,null);
  assert.equal(noReroute.sources.map,undefined);
});

test('DNR comment dates preserve the first notice and later update date',()=>{
  assert.deepEqual(extractDnrCommentDates('04/14/2026: closure notice. (Updated 10/23/2026)'),{firstDate:'2026-04-14',lastDate:'2026-10-23'});
  assert.deepEqual(extractDnrCommentDates('no dated text'),{firstDate:null,lastDate:null});
});

test('only the verified Bruce Crossing–Kenton area exposes corridor choices',()=>{
  const options=getRouteBreakOptions('keweenaw-copper-country','Bruce Crossing');
  assert.deepEqual(options.map(o=>o.id),['up8-agate-falls','up107-ontonagon','up150-ontonagon','up3-ontonagon']);
  assert.equal(getRouteBreakOptions('central-western-up','Bergland').length,0);
  assert.equal(resolveRouteBreakCorridor('keweenaw-copper-country','Ontonagon','up8-agate-falls'),null);
});

test('the existing snowmobile hub retains its canonical URL, Person entity and Chris attribution',()=>{
  const html=fs.readFileSync('public/snowmobile/index.html','utf8');
  assert.match(html,/rel="canonical" href="https:\/\/chrisizworski\.com\/snowmobile\/"/);
  assert.match(html,/"@type":"Person"/);
  assert.match(html,/https:\/\/chrisizworski\.com\/#person/);
  assert.match(html,/Built by Chris Izworski/);
  assert.match(html,/Will a closure break your snowmobile ride\?/);
});
