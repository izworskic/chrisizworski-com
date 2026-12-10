#!/usr/bin/env node
'use strict';
import fs from 'node:fs';
import path from 'node:path';
const arg=name=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:null;};
const runPath=path.resolve(arg('--run')||'');
if(!arg('--run'))throw new Error('Usage: node scripts/prepare-shorefeel-foundry.mjs --run path/to/run.json');
const folder=path.dirname(runPath),run=JSON.parse(fs.readFileSync(runPath,'utf8'));
const baseline=JSON.parse(fs.readFileSync(path.join(folder,'baseline.json'),'utf8'));
const files=new Map(baseline.files.map(f=>[f.path,f]));
function evidence(id,file,pattern,observation){
 const source=files.get(file);if(!source||typeof source.content!=='string')throw new Error('Missing baseline evidence file '+file);
 const lines=source.content.split(/\r?\n/),index=lines.findIndex(line=>pattern.test(line));
 if(index<0)throw new Error('Could not locate baseline evidence '+id+' in '+file);
 return {id,kind:'source',file,startLine:index+1,endLine:Math.min(lines.length,index+3),observation};
}
const ev=[
 evidence('legacy-us-ca','public/assets/shorefeel-beach-detail.js',/function showUS|function showCA/,
  'The baseline maintains separate U.S. and Canadian detail renderers and source-specific readouts.'),
 evidence('legacy-atlas-hours','public/assets/shorefeel-cross-border-map.js',/function renderHours/,
  'The baseline atlas renders its own hourly list rather than using the same visitor forecast interaction as detail pages.'),
 evidence('nearest-water-pixel','lib/shorefeel/nearshore-noaa.js',/async function nearbyWater|function nearbyWater/,
  'The baseline selects a nearby GLSEA pixel by distance and freshness; no lake-identity verifier is present.'),
 evidence('unified-water-contract','lib/shorefeel/unified-conditions.js',/const waterOK/,
  'The baseline water qualification checks source type, distance and age without confirming that the pixel belongs to the beach lake.'),
 evidence('legacy-report','public/assets/beach-report.js',/function renderShoreFeel/,
  'The baseline Michigan report has a separate field-note presentation from the U.S. and Ontario detail experience.')
];
run.owningRepository='izworskic/chrisizworski-com';
run.diagnosis={
 visitorTask:'Choose a useful visit hour at a named Great Lakes beach while understanding the area forecast, wind and dated water context without mistaking any of them for a beach measurement or safety verdict.',
 currentFriction:'Michigan, U.S. and Ontario details and the regional atlas use different forecast presentations. The visitor cannot compare hours in one shared interaction, and the nearest offshore GLSEA pixel is not checked against the named lake before it is presented as context.',
 capabilities:['Existing NWS point and hourly forecasts','Existing ECCC hourly forecasts for Ontario','Existing NOAA GLSEA dated offshore water pixels','Existing 96-location registry and Shoreline Conditions Atlas','Existing official park, beach-health and NWS hazard links','Existing static pages, canonical URLs and no-JavaScript explanations'],
 evidence:ev
};
run.opportunities=[
 {id:'hourly-choice',outcome:'Let a visitor choose an upcoming hour and compare forecast air comfort and wind without interpreting a static current value as the whole visit.',evidenceIds:['legacy-us-ca','legacy-atlas-hours'],reuse:'Reuse existing NWS/ECCC hourly forecasts and the existing page scripts.',effort:'Moderate: one shared native selector and small responsive presentation.',risk:'Stale or mismatched source times could imply a false forecast; require provider, issue time and valid time.'},
 {id:'lake-identity',outcome:'Only show a dated NOAA water pixel when independent shoreline geometry confirms the named Great Lake.',evidenceIds:['nearest-water-pixel','unified-water-contract'],reuse:'Reuse GLSEA pixel coordinates and the NHD-derived Great Lakes shoreline service; fail closed if the service is unavailable.',effort:'Moderate: bounded optional server-side identity check with positive cache.',risk:'Third-party GIS latency can remove optional water context; it must never remove the independent air forecast.'},
 {id:'cross-region-atlas',outcome:'Provide the same forecast-first answer across 96 beaches while retaining the atlas for discovery.',evidenceIds:['legacy-us-ca','legacy-atlas-hours','legacy-report'],reuse:'Reuse all existing regional APIs, registry, map, guide pages and official links.',effort:'Moderate: shared module integrated into existing detail and atlas surfaces.',risk:'Selection races, stale response carry-over, and non-swimming waterfront locations.'},
 {id:'safety-separation',outcome:'Keep forecast comfort separate from water quality, hazards, posted access and swimming safety.',evidenceIds:['legacy-report','unified-water-contract'],reuse:'Reuse existing state, park and NWS advisory links.',effort:'Low: preserve and make existing source boundaries explicit.',risk:'A favorable weather number may be misread as a safe-swimming recommendation.'}
];
run.selection={opportunityId:'hourly-choice',rationale:'A chosen visit hour is the most direct visitor outcome. Lake identity verification and atlas reuse are supporting correctness and discovery requirements, not competing primary products.'};
run.concepts=[
 {id:'forecast-first',opportunityId:'hourly-choice',firstScreen:'One Beach Day Forecast card with a prominent comfort answer, visit-time selector, warmest-air and lightest-wind shortcuts, dated sources and a separately qualified water reference.',interaction:'Select an hour; the source-dated comfort, air and wind readout updates in place.',completedAction:'Choose a defensible visit hour and open the official park or advisory source.',feasibility:'High: reuse current NWS/ECCC and GLSEA APIs, one shared module and the existing atlas.',tradeoff:'The visitor sees a concise answer before the full geographic exploration.',evidenceIds:['legacy-us-ca','legacy-atlas-hours','nearest-water-pixel']},
 {id:'atlas-first',opportunityId:'hourly-choice',firstScreen:'A lake-wide interactive atlas and search dominate the first screen; selecting a beach opens the visit forecast.',interaction:'Pan/filter the atlas, select a beach, then open its hourly forecast.',completedAction:'Discover a shoreline and then choose a visit hour.',feasibility:'High: existing Leaflet atlas and registry.',tradeoff:'Strong discovery, but delays the answer when a visitor already knows the destination.',evidenceIds:['legacy-atlas-hours','legacy-report']},
 {id:'safety-first',opportunityId:'hourly-choice',firstScreen:'Official beach-health, park and hazard links dominate; the weather forecast is secondary and expandable.',interaction:'Review advisories first, then expand the hourly forecast.',completedAction:'Check official conditions before planning a visit.',feasibility:'High: reuses existing authority links and static pages.',tradeoff:'Strong safety separation but makes the primary comfort/time decision harder to find.',evidenceIds:['legacy-report','unified-water-contract']}
];
run.design={conceptId:'forecast-first',rationale:'A known-place visitor gets an immediate answer and can choose a specific hour; the existing atlas remains the discovery surface. The water pixel is optional and independently lake-verified. This avoids duplicating a second map or implying a beach thermometer or swim-safety score.',reviewer:'Same-agent design review by the implementation agent only. This is not an independent creative review and does not certify EVS.'};
run.scenarios=[
 {id:'hourly-selection',role:'improvement',journey:'Open a known beach and select an upcoming visit hour; use the quick comparison actions.',input:'A valid 12-hour NWS forecast with source issue time, valid times, comfort, air and wind.',expected:'The selected hour updates one shared forecast card; warmest forecast air and lightest forecast wind resolve to actual reported hours.'},
 {id:'cross-region-consistency',role:'improvement',journey:'Open one Michigan, one U.S. and one Ontario guide, then select a beach from the atlas.',input:'NWS Michigan/U.S. and ECCC Ontario source responses.',expected:'All regional details use the same forecast component while preserving correct provider, unit, valid-time and upcoming labels.'},
 {id:'water-pixel-identity',role:'improvement',journey:'View dated NOAA water context for a beach; test a correct-lake and wrong-lake sample.',input:'A GLSEA pixel coordinate plus the expected lake name.',expected:'A matching NHD-derived Great Lakes polygon is accepted; a different or ambiguous waterbody is withheld without suppressing the air forecast.'},
 {id:'stale-forecast-abstention',role:'improvement',journey:'Leave a detail page open past the forecast freshness window or load an unavailable source.',input:'A forecast issue time older than the provider-specific validity window.',expected:'Expired hours are not selectable and no stale water or forecast value is represented as current.'},
 {id:'atlas-selection',role:'improvement',journey:'Select beach A, then B, then A again in the existing atlas.',input:'Three source responses with different valid times and values.',expected:'The final A selection restores A’s correct forecast and never displays B’s late response.'},
 {id:'safety-separation',role:'preservation',journey:'Read the forecast and then inspect beach-health and hazard guidance.',input:'A favorable forecast alongside independent official advisory links.',expected:'Weather remains explicitly separate from swimming safety; no beach is labeled safe, open or tested by this forecast.'},
 {id:'no-javascript-fallback',role:'preservation',journey:'Open Michigan, U.S. and Ontario detail pages with JavaScript disabled.',input:'Static page HTML and official source links.',expected:'A clear live-data limitation and usable official park/advisory links remain available.'},
 {id:'canonical-preservation',role:'preservation',journey:'Open the atlas index and inspect its canonical URL.',input:'Baseline and candidate static HTML.',expected:'The canonical URL remains unchanged.'},
 {id:'dependencies-preservation',role:'preservation',journey:'Inspect package dependencies and API route scope.',input:'Baseline and candidate package manifests and captured API files.',expected:'No new runtime package or serverless API route is introduced.'},
 {id:'waterfront-exception',role:'preservation',journey:'Open Wenonah Park from the Michigan shoreline guide.',input:'The existing non-swimming waterfront registry record.',expected:'Wenonah remains a riverfront viewing location and is not presented as a swimming beach.'}
];
run.measurement={event:'Visitor selects a forecast hour on a named beach detail or atlas selection.',distinguishingProperty:'Selected validAt plus provider, issue time and verified lake identity for optional water context.',completionSignal:'The selected hour’s comfort, air, wind and source date update in the same card; unverified water context is withheld.',baseline:'The main baseline has separate regional summaries and atlas hour lists, no shared visit-hour selection, and no lake-identity check on the nearest GLSEA pixel. Visitor task completion and conversion are NOT MEASURED.'};
run.verifier='experience-foundry/pilots/shorefeel/replay.mjs';
fs.writeFileSync(runPath,JSON.stringify(run,null,2)+'\n');
process.stdout.write(JSON.stringify({run:run.slug,baselineCommit:baseline.commit,files:baseline.files.length,evidence:ev.map(e=>({id:e.id,file:e.file,lines:[e.startLine,e.endLine]})),scenarios:run.scenarios.length,reviewer:run.design.reviewer})+'\n');
