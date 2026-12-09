import fs from 'node:fs';
import path from 'node:path';

const input=process.argv[2];
if(!input) throw new Error('Pass the run.json path.');
const runPath=path.resolve(input);
const run=JSON.parse(fs.readFileSync(runPath,'utf8'));
const snapshot=JSON.parse(fs.readFileSync(path.join(path.dirname(runPath),'baseline.json'),'utf8'));
const captured=new Map(snapshot.files.map(file=>[file.path,file]));
const source=(id,file,observation)=>{
  const item=captured.get(file);
  if(!item||typeof item.content!=='string'||item.lines<1)throw new Error('Missing captured source: '+file);
  return {id,kind:'source',file,startLine:1,endLine:1,observation};
};
const checkedAt=new Date().toISOString();
const external=(id,url,observation,limitation)=>({id,kind:'external',url,checkedAt,observation,limitation});
const evidence=[
  source('baseline-prevention-order','public/michigan-swimmers-itch/index.html',
    'The captured baseline places the actionable prevention copy after the history and condition context rather than alongside the selected-lake identity.'),
  source('baseline-selection-state','public/michigan-swimmers-itch/shore.js',
    'The captured baseline has no dedicated search-selection reset function, so a previous search query can remain visible after the selected lake changes.'),
  source('baseline-quick-pick-layout','public/michigan-swimmers-itch/shore.css',
    'The captured baseline has no compact no-wrap quick-pick rule; the prior dock render shows lake labels wrapping at narrow and wide viewports.'),
  source('eight-lake-history','public/michigan-swimmers-itch/decision-evidence.mjs',
    'The tool already has eight distinct lake-history entries with dated studies and explicit limits; these must remain historical evidence, not a live parasite feed.'),
  external('community-case-reporting','https://swimmersitch.com/',
    'The reference provides a visible Check Your Lake action and community-submitted swimmer-itch reports.',
    'User-submitted reports are not verified parasite measurements, a complete statewide census or a local wind model.'),
  external('state-beachguard','https://www.michigan.gov/egle/maps-data/mienviroportal/beachguard',
    'Michigan BeachGuard explains local-health-department beach closures and advisories.',
    'Water-quality notices are not swimmer-itch measurements; beaches missing from the portal require local health-department follow-up.'),
  external('glen-local-prevention','https://www.glenlakeassociation.org/swimmers-itch/',
    'Glen Lake Association publishes local swimmer-itch prevention guidance, including drying and wind-related precautions.',
    'This is lake-specific educational guidance, not a statewide live risk model.'),
  external('great-lakes-beach-report','https://chrisizworski.com/great-lakes-beaches/',
    'Michigan Beach Report combines Great Lakes beach discovery with official notices and weather or water context.',
    'Its coverage is Great Lakes beaches, not inland-lake swimmer-itch history.'),
  external('shorefeel-temperature','https://chrisizworski.com/great-lakes-water-temperature/',
    'ShoreFeel presents NOAA-derived whole-lake surface means and explicitly distinguishes them from beach readings.',
    'Whole-lake temperatures do not describe an inland lake, an individual bay or parasite conditions.')
];
const isQuick=run.slug==='swimmers-itch-quick-pick-repair';
if(!isQuick&&run.slug!=='swimmers-itch-dock-experience')throw new Error('Unexpected swimmer-itch Foundry slug: '+run.slug);
run.owningRepository='izworskic/chrisizworski-com';
run.diagnosis={
  visitorTask:'A Michigan swimmer wants to identify the selected inland lake, understand the documented swimmer-itch history, see relevant shoreline context and know what to do before swimming.',
  currentFriction:isQuick
    ?'At the captured dock baseline, the main decision composition and search identity are already corrected, but the four quick-pick lake labels wrap at 360 and 1440 pixels, making the compact selector harder to scan.'
    :'At the captured baseline, prevention appears after historical evidence and conditions, the search query can disagree with the selected lake, and discovery controls compete with the first-screen decision.',
  capabilities:[
    'The HTML-first guide already contains selected-lake identity, historical evidence, prevention copy and a shoreline map without claiming a live parasite forecast.',
    'The existing shoreline engine and GIS geometry path already describe directional wind alignment; the dock change does not alter that engine.',
    'The editorial evidence module already contains eight lake-specific history entries with dates, study context and explicit limitations.'
  ],
  evidence
};
if(isQuick){
  run.opportunities=[
    {id:'one-line-quick-picks',outcome:'Keep all four recognizable lake names on one line from 360 through 1440 pixels without shortening names or increasing dock height.',evidenceIds:['baseline-quick-pick-layout'],reuse:'Reuse the existing four buttons and dock-picks container; adjust only typography, horizontal padding and wrapping.',effort:'Low: a narrow CSS-only correction with no data or markup changes.',risk:'Low: overly small text or clipped labels could make a lake choice ambiguous.'},
    {id:'two-row-quick-picks',outcome:'Give every quick-pick label more width by placing the four existing choices in a two-by-two grid.',evidenceIds:['baseline-quick-pick-layout'],reuse:'Reuse the current button markup and selected-lake behavior.',effort:'Low to moderate: responsive grid rules and a taller dock.',risk:'Moderate: the extra row consumes first-screen space and pushes prevention lower.'},
    {id:'shortened-quick-pick-labels',outcome:'Use shorter display aliases to reduce label width while preserving canonical lake identifiers.',evidenceIds:['baseline-quick-pick-layout','eight-lake-history'],reuse:'Reuse the current lake IDs and evidence entries while changing display labels only.',effort:'Low: update the visible labels and their accessible names.',risk:'Moderate: abbreviations can be less recognizable and diverge from the lake names visitors search for.'}
  ];
  run.selection={opportunityId:'one-line-quick-picks',rationale:'Keep the existing lake names and one-row discovery pattern. A small font and padding adjustment plus no-wrap behavior resolves the actual defect without adding vertical height or changing lake identity.'};
  run.concepts=[
    {id:'compact-one-line-row',opportunityId:'one-line-quick-picks',firstScreen:'The four existing lake names remain legible on one compact row beneath the search and remembered-lake controls.',interaction:'A single responsive row uses smaller type, tighter horizontal padding and white-space no-wrap while retaining the same buttons and IDs.',completedAction:'A visitor can scan and choose Higgins, Crystal, Glen or Leelanau without a label breaking across lines.',feasibility:'CSS-only change using the existing dock-picks markup; no new data, dependency or behavior.',tradeoff:'Labels use slightly smaller type and tighter padding, so touch height must remain at least 44 pixels.',evidenceIds:['baseline-quick-pick-layout','eight-lake-history']},
    {id:'two-by-two-grid',opportunityId:'one-line-quick-picks',firstScreen:'Quick picks appear as two rows of two wider buttons.',interaction:'The visitor scans a compact two-column grid and taps the full lake name.',completedAction:'All four labels fit comfortably without abbreviations.',feasibility:'Responsive CSS grid over the existing buttons.',tradeoff:'The second row consumes vertical space immediately above the prevention guidance.',evidenceIds:['baseline-quick-pick-layout','baseline-prevention-order']},
    {id:'short-alias-row',opportunityId:'one-line-quick-picks',firstScreen:'Short labels occupy the existing one-row quick-pick area.',interaction:'The visitor chooses from abbreviated display names while the selected lake retains its full identity.',completedAction:'The visitor can scan all four choices in a narrow control row.',feasibility:'Small copy and accessible-name changes; no new service.',tradeoff:'Abbreviations introduce a second naming system and can be less recognizable than the real lake names.',evidenceIds:['baseline-quick-pick-layout','eight-lake-history']}
  ];
  run.design={conceptId:'compact-one-line-row',rationale:'The one-line row resolves the observed wrapping defect while preserving the established decision dock, full lake names, touch height and first-screen prevention placement.',reviewer:'GPT-6.2, implementation author; same-agent concept review only, not independent EVS sign-off.'};
  run.scenarios=[
    {id:'quick-picks-single-line',role:'improvement',journey:'A visitor scans the four quick-pick lakes on a phone and desktop without scrolling.',input:'Viewport widths 360, 390, 768 and 1440 pixels; inspect all four quick-pick labels and touch heights.',expected:'All four full lake names occupy one line at each viewport and each button remains at least 44 pixels high.'},
    {id:'prevention-first-screen',role:'preservation',journey:'A visitor opens the guide and looks for the first prevention action before scrolling.',input:'Render the existing dock at 360, 390, 768 and 1440 pixels.',expected:'The prevention summary remains visible before historical evidence and conditions at all four viewports.'},
    {id:'search-identity-sync',role:'preservation',journey:'A visitor has a previous search query and then selects a different lake.',input:'Search for Higgins Lake, then select Crystal Lake.',expected:'The selected-lake identity is Crystal Lake and the previous search query, results and status are cleared.'},
    {id:'eight-lake-history',role:'preservation',journey:'A visitor opens the historical evidence directory and follows a lake-specific page.',input:'Inspect the eight editorial evidence entries and their directory links.',expected:'All eight distinct lake-history entries and links remain present.'},
    {id:'safety-caveat',role:'preservation',journey:'A visitor reads the wind and water summary before deciding whether to swim.',input:'Inspect the visible prevention and conditions copy.',expected:'The guide retains the posted-warning advice and says wind and temperature do not establish swimming safety.'},
    {id:'shoreline-map',role:'preservation',journey:'A visitor selects a lake and examines its shoreline map.',input:'Inspect the existing map container and SVG map element.',expected:'The selected-lake shoreline map remains present and the directional engine is unchanged.'}
  ];
  run.measurement={event:'quick-pick-lake-selection',distinguishingProperty:'Four full lake names remain one line at the tested widths while the existing selected-lake, prevention and map state remain unchanged.',completionSignal:'All four labels render on one line at 360, 390, 768 and 1440 pixels with 44-pixel controls; preservation scenarios continue to pass.',baseline:'Paired baseline cae970a3972d1c64c4d89a788feccb5955bba601: the dock and search reset were already present, but quick-pick labels wrapped at 360 and 1440 pixels.'};
}else{
  run.opportunities=[
    {id:'prevention-first-decision-dock',outcome:'Put the selected lake, primary prevention guidance, historical evidence and shoreline context together before the visitor scrolls.',evidenceIds:['baseline-prevention-order','glen-local-prevention','state-beachguard'],reuse:'Reuse the existing lake identity, historical evidence, conditions summary, map and prevention copy.',effort:'Moderate: reorganize existing HTML and responsive CSS without replacing the shoreline engine.',risk:'Moderate: the first screen must remain legible at narrow widths and must not imply parasite measurements.'},
    {id:'single-selected-lake-identity',outcome:'Keep the selected lake and search field synchronized so the visitor never sees a stale lake name after choosing another lake.',evidenceIds:['baseline-selection-state','community-case-reporting'],reuse:'Reuse the existing lake selector, search results and remembered-lake behavior.',effort:'Low to moderate: centralize the selection reset and guard asynchronous search state.',risk:'Moderate: races between manual selection, geolocation and late search responses can restore stale identity.'},
    {id:'compact-discovery-controls',outcome:'Reduce the vertical space consumed by search, quick picks and remembered-lake controls.',evidenceIds:['baseline-quick-pick-layout','great-lakes-beach-report'],reuse:'Reuse the existing search form, quick picks and last-lake controls.',effort:'Low: responsive CSS and concise control labels.',risk:'Moderate: compact controls must retain recognizable names, focus order and 44-pixel touch targets.'}
  ];
  run.selection={opportunityId:'prevention-first-decision-dock',rationale:'The visitor needs an actionable prevention step and the identity of the lake before interpreting historical and directional evidence. The dock keeps those elements together while preserving the map as spatial context.'};
  run.concepts=[
    {id:'evidence-first-dock',opportunityId:'prevention-first-decision-dock',firstScreen:'Selected lake identity and prevention appear beside historical evidence and a compact condition summary, with the shoreline map alongside.',interaction:'Compact search and remembered-lake controls sit above the decision/map composition; selecting a lake clears old search state.',completedAction:'The visitor can identify the selected lake, read prevention guidance and understand the evidence limits before scrolling.',feasibility:'Reuses existing HTML, CSS, lake engine, GIS path and editorial evidence; no new service.',tradeoff:'Secondary methodology and extended shoreline detail move lower in the page.',evidenceIds:['baseline-prevention-order','baseline-selection-state','state-beachguard','glen-local-prevention']},
    {id:'shoreline-atlas-first',opportunityId:'prevention-first-decision-dock',firstScreen:'The map dominates the first screen with a compact prevention overlay and lake identity.',interaction:'The visitor selects a lake or shoreline section directly on the map and opens a prevention panel.',completedAction:'The visitor can orient to a shore section and open the relevant prevention guidance.',feasibility:'Reuses the existing map and geometry, but requires additional overlay and focus-management behavior.',tradeoff:'The map can obscure the prevention action on small screens and the overlay competes with the geography.',evidenceIds:['baseline-prevention-order','glen-local-prevention','great-lakes-beach-report']},
    {id:'history-index-first',opportunityId:'prevention-first-decision-dock',firstScreen:'A lake search and eight-link historical evidence index occupy the first screen.',interaction:'The visitor searches or chooses a lake, then opens a separate history page before finding prevention and conditions.',completedAction:'The visitor finds a lake-specific evidence page and its source history.',feasibility:'Reuses the existing eight history pages and search index.',tradeoff:'Splits prevention, historical evidence and shoreline context across multiple screens and increases navigation.',evidenceIds:['baseline-prevention-order','eight-lake-history','community-case-reporting']}
  ];
  run.design={conceptId:'evidence-first-dock',rationale:'The evidence-first dock best serves the swim decision because the selected lake and prevention action remain visible with the history and shoreline context. The map remains spatially meaningful rather than becoming a decorative afterthought.',reviewer:'GPT-6.2, implementation author; same-agent concept review only, not independent EVS sign-off.'};
  run.scenarios=[
    {id:'prevention-first-screen',role:'improvement',journey:'A visitor opens the guide at a supported inland lake and looks for what to do before swimming.',input:'Selected lake Crystal Lake; viewport widths 360, 390, 768 and 1440 pixels.',expected:'The primary prevention summary is visible before historical evidence and conditions at all four viewports.'},
    {id:'search-identity-sync',role:'improvement',journey:'A visitor has searched for one lake and selects a different lake from a quick pick or remembered-lake control.',input:'Search Higgins Lake, then select Crystal Lake.',expected:'The selected lake is Crystal Lake and the previous search query, results and status are cleared.'},
    {id:'quick-picks-single-line',role:'improvement',journey:'A visitor scans the four quick-pick lakes on a phone and desktop.',input:'Viewport widths 360, 390, 768 and 1440 pixels.',expected:'All four full lake names occupy one line and the buttons remain at least 44 pixels high.'},
    {id:'eight-lake-history',role:'preservation',journey:'A visitor opens the historical evidence directory and follows a lake-specific page.',input:'Inspect the eight editorial evidence entries and their directory links.',expected:'All eight distinct lake-history entries and links remain present.'},
    {id:'safety-caveat',role:'preservation',journey:'A visitor reads the wind and water summary before deciding whether to swim.',input:'Inspect the visible prevention and conditions copy.',expected:'The guide retains posted-warning advice and says wind and temperature do not establish swimming safety.'},
    {id:'shoreline-map',role:'preservation',journey:'A visitor selects a lake and examines its shoreline map.',input:'Inspect the existing map container and SVG map element.',expected:'The selected-lake shoreline map remains present and the directional engine is unchanged.'}
  ];
  run.measurement={event:'first-screen-lake-selection-guidance',distinguishingProperty:'Prevention is visible before scrolling and the search query always agrees with the selected lake.',completionSignal:'Prevention precedes history and conditions, selection clears stale search state, and the map plus eight history pages remain intact.',baseline:'Paired baseline 167703055cb96eb1a4f3471b0e0a4439ee0bdfd7: prevention followed history and conditions, and no dedicated syncSearchSelection reset existed.'};
}
run.verifier='experience-foundry/examples/swimmers-itch-dock-replay.cjs';
fs.writeFileSync(runPath,JSON.stringify(run,null,2)+'\n');
console.log('Configured '+run.slug+' with '+run.scenarios.length+' paired scenarios and '+evidence.length+' evidence records.');
