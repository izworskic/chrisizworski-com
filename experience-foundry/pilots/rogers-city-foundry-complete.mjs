import fs from 'node:fs/promises';

const dir='experience-foundry/drafts/rogers-city-level5-visit-desk';
const runPath=dir+'/run.json';
const snapshotPath=dir+'/baseline.json';
const run=JSON.parse(await fs.readFile(runPath,'utf8'));
const snapshot=JSON.parse(await fs.readFile(snapshotPath,'utf8'));
function sourceEvidence(id,file,needle,observation){
  const source=snapshot.files.find(item=>item.path===file);
  if(!source||typeof source.content!=='string')throw new Error('Missing captured baseline source: '+file);
  const lines=source.content.split(/\r?\n/);
  const index=lines.findIndex(line=>line.includes(needle));
  if(index<0)throw new Error('Baseline evidence anchor not found: '+file+' :: '+needle);
  return {id,kind:'source',file,startLine:index+1,endLine:index+1,observation};
}
const checkedAt='2026-12-09T15:30:00.000Z';
run.owningRepository='izworskic/chrisizworski-com';
run.diagnosis={
  visitorTask:'A visitor on a phone needs to choose Harbor View for freighters or Quarry View for limestone, verify public access, and distinguish fresh local observations from distant destination reports or unavailable data.',
  currentFriction:'The baseline supports viewpoint selection and a report list but has no direct action that focuses the map on the same eligible report selected by the visitor.',
  capabilities:[
    'The existing page already has two named public viewpoints, official access links and a Leaflet map.',
    'The existing AIS normalizer classifies fresh positions, local observations and destination-only reports without claiming confirmed arrival.',
    'The existing page has a no-data fallback and an original BoatNerd passage source link.'
  ],
  evidence:[
    sourceEvidence('viewpoint-choice','public/rogers-city-freighter-watch/index.html','id="map-controls"','The baseline includes a real map-control group that must remain usable when the new report locator is added.'),
    sourceEvidence('map-scope','public/rogers-city-freighter-watch/watch.js','function setScope(scope)','The baseline can change map extent between harbor and destination scopes, but has no report-to-map focus action.'),
    sourceEvidence('ais-eligibility','public/rogers-city-freighter-watch/evidence.js','function classifiedReports(p,now)','The existing evidence layer rejects unauthorized, stale and malformed reports before display.'),
    sourceEvidence('report-freshness','public/assets/ais-movement.js','const MAX_AGE_MS=30*60000;','The shared AIS contract applies a bounded report-age policy and preserves the source-level freshness distinction.'),
    {id:'external-passage-list',kind:'external',url:'https://ais.boatnerd.com/passage/port/calcite',checkedAt,limitation:'This is the original passage-report interface; its records do not prove local reception, public access, arrival or loading at Calcite.',observation:'BoatNerd presents port-specific Great Lakes passage reports as a source visitors can consult when local AIS observations are unavailable.'},
    {id:'external-live-map',kind:'external',url:'https://support.marinetraffic.com/en/articles/9552654-live-map',checkedAt,limitation:'This is a general vessel-tracking interface reference, not a Calcite source contract, access authority or proof of local coverage.',observation:'MarineTraffic separates the live map from vessel-specific information, a useful interaction pattern for focusing a map from a selected report.'}
  ]
};
run.opportunities=[
  {id:'report-map-locator',outcome:'Let a visitor focus the map on the same eligible vessel report they are inspecting in the report list.',evidenceIds:['map-scope','ais-eligibility','external-live-map'],reuse:'Reuse the existing normalized AIS reports, Leaflet map, selected-vessel state and source attribution.',effort:'Add one conditional locator action and synchronize selected report, map extent and map detail.',risk:'The action must remain absent for stale, unauthorized, destination-only or unavailable reports and must not imply a confirmed dock or sighting.'},
  {id:'first-screen-decision',outcome:'Let a visitor compare the harbor and quarry viewpoints, access and geography before scrolling through secondary information.',evidenceIds:['viewpoint-choice','map-scope'],reuse:'Reuse the existing viewpoint coordinates, public access links, map and responsive page structure.',effort:'Recompose the first-screen layout and tune the mobile, tablet and desktop hierarchy.',risk:'The map must not bury the choice or access caveat, and the page must not overflow narrow viewports.'},
  {id:'truthful-degraded-state',outcome:'Preserve a useful trip-planning path when AIS, the basemap or historical photography is unavailable.',evidenceIds:['ais-eligibility','report-freshness','external-passage-list'],reuse:'Reuse the existing no-data states, freshness rules, static viewpoint information and original passage source.',effort:'Keep the fallback states readable and verify them under deterministic failures.',risk:'Never turn missing coverage into an empty-harbor claim or destination report into a confirmed arrival.'}
];
run.selection={opportunityId:'report-map-locator',rationale:'The report-to-map locator is the clearest new visitor action, reuses the existing approved AIS and map contracts, and can be proven against the captured baseline without introducing a new feed or changing source permissions.'};
run.concepts=[
  {id:'visit-desk',opportunityId:'report-map-locator',firstScreen:'Two viewpoint choices, official access and the shared map appear together; recent reports remain a separate evidence panel.',interaction:'Select an eligible report and activate a dedicated Locate ship action that focuses the same vessel on the map.',completedAction:'The visitor sees the selected vessel in both the report detail and its appropriate map extent, while retaining the choice of public overlook.',feasibility:'Uses existing report normalization, Leaflet map, map scope and selected-vessel state; no new provider or data contract.',tradeoff:'A denser shared workspace requires careful responsive hierarchy, but it avoids a second map or a separate tracking workflow.',evidenceIds:['viewpoint-choice','map-scope','ais-eligibility']},
  {id:'harbor-chart',opportunityId:'report-map-locator',firstScreen:'A full-width vessel chart dominates the first screen with a compact report list and secondary viewpoint selector.',interaction:'Select a vessel marker first, then open its report detail and pan the map.',completedAction:'The visitor identifies a vessel and its position before choosing a viewing place.',feasibility:'Uses the existing Leaflet map and normalized AIS list.',tradeoff:'The chart-first approach is strong for tracking but makes the two public viewpoint and access decisions less immediate.',evidenceIds:['map-scope','ais-eligibility','external-live-map']},
  {id:'limestone-field-guide',opportunityId:'report-map-locator',firstScreen:'A photographic harbor-and-quarry story leads, with the map and ship reports progressively disclosed below.',interaction:'Read the place story, choose a viewpoint card and then expand the ship-report locator.',completedAction:'The visitor understands the quarry and harbor context before reaching the map.',feasibility:'Uses existing historical photography, viewpoint descriptions and AIS data.',tradeoff:'It provides more atmosphere but delays the time-sensitive shipwatch decision and makes report-to-map focus secondary.',evidenceIds:['viewpoint-choice','external-passage-list']}
];
run.design={conceptId:'visit-desk',reviewer:'ChatGPT GPT-6.2, active-agent same-agent concept review; not blind or independent.',rationale:'The Visit Desk keeps the two distinct visitor destinations, access caution, map and report evidence in one coherent task flow. The chart-first alternative overweights tracking, while the story-first alternative delays the practical decision.'};
run.scenarios=[
  {id:'eligible-report-map-locator',role:'improvement',journey:'A visitor has an eligible nearby cargo report and wants to locate that exact report on the map.',input:'A fixed, fresh, authorized AIS fixture for MMSI 123456789 plus deterministic local basemap tiles.',expected:'The candidate exposes Locate ship; activating it selects the same MMSI in the report list and map detail and frames the harbor scope. The captured baseline has no report-to-map action.'},
  {id:'viewpoint-reversal',role:'preservation',journey:'A visitor compares Quarry View, then changes their mind and selects Harbor View.',input:'Select Quarry View and then Harbor View while the basemap is unavailable.',expected:'The selected button, place detail, official visitor link and directions all follow the selected viewpoint.'},
  {id:'no-data-map-failure',role:'preservation',journey:'A visitor opens the page when the AIS feed and basemap are both unavailable.',input:'AIS returns 503 and the basemap configuration returns 503.',expected:'The fallback diagram, access links and original passage source remain available; the page does not claim the harbor is empty.'},
  {id:'revoked-authorization',role:'preservation',journey:'A visitor opens the page after the AIS display authorization is revoked.',input:'The AIS endpoint returns 403 and the basemap is unavailable.',expected:'Vessel detail and report actions are removed, attribution is cleared and the original passage source remains available.'},
  {id:'no-js-access',role:'preservation',journey:'A visitor opens the page without JavaScript.',input:'Load the page with JavaScript disabled.',expected:'The public viewpoint fallback, official access link, directions and original passage source remain visible.'}
];
run.measurement={
  event:'Visitor activates Locate ship for a currently eligible nearby or destination report.',
  distinguishingProperty:'The dedicated report-to-map action is separate from changing the public viewpoint or switching the map extent manually.',
  completionSignal:'The same MMSI is selected in the report list and map detail, and the map frames the eligible report scope.',
  baseline:'The captured baseline contains no map-report control. The local browser replay tests its absence before the change and its successful use afterward. No human visitor analytics or observed trip-completion rate is available.'
};
run.verifier='tests/rogers-city-foundry-replay.cjs';
await fs.writeFile(runPath,JSON.stringify(run,null,2)+'\n');
process.stdout.write('Completed Foundry run packet: '+runPath+'\n');
