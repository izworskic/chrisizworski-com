import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startImprovement,assessRun,proveImprovement,reviewProof} from '../experience-foundry/lib/improvement.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const registry=JSON.parse(await fs.readFile(path.join(root,'benchmarks/tool-network-registry.json'),'utf8'));
const baseline='00f68258ca2468b0a6eb32f579f27fa9e4e2c652';
const sourceFiles=[
  'public/michigan-cross-country-skiing/index.html',
  'public/assets/michigan-xc-skiing.css',
  'public/assets/michigan-xc-weekend.js',
  'tests/xc-weekend-planning.test.js',
  'tests/xc-weekend-foundry-replay.cjs'
];
const packet=startImprovement({
  root,
  slug:'michigan-xc-consolidation',
  owner:'xc-planning',
  question:'Does the main-domain cross-country page act as a useful search-facing decision summary and route into the full xcski map without competing with it?',
  baseline,
  files:sourceFiles,
  newFiles:[]
});
const run=packet.run;
const snapshot=JSON.parse(packet.files['baseline.json']);
run.owningRepository='izworskic/chrisizworski-com';
const lineAt=(file,needle)=>{
  const source=snapshot.files.find(item=>item.path===file);
  const line=source.content.split('\\n').findIndex(value=>value.includes(needle))+1;
  if(!line)throw new Error('Missing baseline evidence: '+needle);
  return line;
};
run.diagnosis={
  visitorTask:'Find a Michigan Nordic trail option from search, understand what the current evidence does and does not establish, and continue into one authoritative statewide map and weekend decision desk.',
  currentFriction:'The main-domain page duplicates an eight-trail interactive decision planner and detailed trail cards already represented in xcski. It creates a second verdict owner and competes with the 61-trail map product. The existing title is valuable search intent and should remain.',
  capabilities:[
    'The main-domain page can retain its exact title/H1, canonical Person identity and search entry point.',
    'The xcski product owns the 61-trail map, regional/trail pages, model forecast and deterministic weekend desk.',
    'The main page can preserve a useful eight-trail shortlist while routing every record to xcski.',
    'Observed NWS snowfall and modeled Open-Meteo forecast must remain separate evidence.'
  ],
  internalComparisons:[
    {url:'https://xcski.chrisizworski.com/',checkedAt:'2026-12-11',observation:'The separate xcski product owns the statewide trail map, 61 trail records, regional pages, modeled snow intelligence and operator-source links.',distinction:'This page should be the search-facing entry point, not a second copy of the planner.'},
    {url:'https://chrisizworski.com/michigan-snow-totals/',checkedAt:'2026-12-11',observation:'The Michigan Snow Totals tool reports dated snowfall observations.',distinction:'Observed snowfall is a different evidence class from modeled weekend forecast and trail grooming.'},
    {url:'https://chrisizworski.com/michigan-winter-trails/',checkedAt:'2026-12-11',observation:'The winter trails guide covers multi-use winter routes and broader trail access.',distinction:'The XC search page should stay focused on Nordic trail selection and route into xcski.'}
  ],
  evidence:[
    {id:'duplicate-planner',kind:'source',file:sourceFiles[0],startLine:lineAt(sourceFiles[0],'id="xc-weekend-planner"'),endLine:lineAt(sourceFiles[0],'id="xc-weekend-planner"'),observation:'The baseline main-domain page includes a second manual GO/CAUTION/NO-GO planner.'},
    {id:'duplicate-trail-cards',kind:'source',file:sourceFiles[0],startLine:lineAt(sourceFiles[0],'Eight Michigan trail systems worth knowing'),endLine:lineAt(sourceFiles[0],'Eight Michigan trail systems worth knowing'),observation:'The baseline page reproduces detailed trail cards and source facts that now belong in xcski.'},
    {id:'existing-search-intent',kind:'source',file:sourceFiles[0],startLine:lineAt(sourceFiles[0],'<title>Michigan Cross-Country Skiing: Trails &amp; Live Conditions</title>'),endLine:lineAt(sourceFiles[0],'<title>Michigan Cross-Country Skiing: Trails &amp; Live Conditions</title>'),observation:'The query-first title is an existing search asset and must be preserved.'},
    {id:'entity-identity',kind:'source',file:sourceFiles[0],startLine:lineAt(sourceFiles[0],'https://chrisizworski.com/#person'),endLine:lineAt(sourceFiles[0],'https://chrisizworski.com/#person'),observation:'The canonical Person identifier is already established and must remain stable.'},
    {id:'external-xcski',kind:'external',url:'https://xcski.chrisizworski.com/',checkedAt:'2026-12-11',observation:'Separate map-first trail directory is the deeper product.',limitation:'Historical Vercel project is not accessible through the connected Vercel account; exact preview still requires GitHub deployment evidence.'}
  ]
};
run.opportunities=[
  {id:'search-funnel',outcome:'Retain the query-first search page, give an honest CAUTION evidence summary and route into the xcski map.',evidenceIds:['duplicate-planner','duplicate-trail-cards','existing-search-intent'],reuse:'Reuse the existing page title, Person identity, observed-snow tool and eight verified trail names.',effort:'Small static page rewrite and CSS replacement.',risk:'Shortlist routes must be exact; the page must not claim current grooming or duplicate a trail verdict.'},
  {id:'remove-shortlist',outcome:'Keep only a title and one link to xcski.',evidenceIds:['existing-search-intent'],reuse:'Retain canonical and title.',effort:'Very small.',risk:'Leaves a thin search landing page with little practical utility or internal routing.'},
  {id:'embed-full-map',outcome:'Embed xcski map and verdict desk in the main-domain page.',evidenceIds:['duplicate-planner','external-xcski'],reuse:'Reuse the xcski product.',effort:'Cross-origin embedding and two deployment surfaces.',risk:'Creates coupled products, duplicated interaction, and obscures which domain owns the experience.'}
];
run.selection={opportunityId:'search-funnel',rationale:'A short evidence summary and eight named routes preserve the main page’s search value while establishing xcski as the single trail-detail and verdict owner. Removing the shortlist loses useful discovery; embedding the map duplicates the deeper product.'};
run.concepts=[
  {id:'search-summary-funnel',opportunityId:'search-funnel',firstScreen:'Exact query-first H1, clear xcski CTA and a concise CAUTION evidence summary.',interaction:'Two distinct evidence links: dated observed NWS snowfall and modeled weekend outlook in xcski.',completedAction:'Open the full map or one of eight matching trail/region records in xcski.',feasibility:'Static HTML/CSS; no new JavaScript or runtime service.',tradeoff:'Main page contains less trail detail, but it has one unambiguous decision owner.',evidenceIds:['duplicate-planner','duplicate-trail-cards','existing-search-intent']},
  {id:'single-link-landing',opportunityId:'search-funnel',firstScreen:'Title, brief copy and one primary xcski link.',interaction:'No shortlist or evidence comparison.',completedAction:'Open xcski.',feasibility:'Minimal static page.',tradeoff:'Search visitor loses named entry points and clear distinction between observed and modeled evidence.',evidenceIds:['existing-search-intent']},
  {id:'embedded-map',opportunityId:'search-funnel',firstScreen:'Map and verdict desk embedded in the main domain.',interaction:'Full map and all 61 trail decisions in an iframe or mirrored page.',completedAction:'Complete trail selection without changing domains.',feasibility:'Requires cross-domain embedding and duplicate deployment coupling.',tradeoff:'Violates the single-owner architecture and makes map preview/deployment ownership more complex.',evidenceIds:['external-xcski','duplicate-planner']}
];
run.design={conceptId:'search-summary-funnel',reviewer:'Same-agent three-hat review by ChatGPT GPT-6.2; not represented as an independent human review.',rationale:'The selected page is intentionally smaller than xcski. Its quality comes from search intent, accurate evidence boundaries, and reliable routing rather than another interactive tool.'};
run.scenarios=[
  {id:'query-first-search-surface',role:'improvement',journey:'Open the page from search and identify its topic and next action.',input:'Any viewport from 360 to 1440.',expected:'Exact query-first title/H1, primary xcski CTA and a visible creator entity.'},
  {id:'single-verdict-owner',role:'improvement',journey:'Read the weekend summary and decide where to check a trail-specific verdict.',input:'No user input or query parameters.',expected:'Main page states CAUTION and directs full trail-by-trail decision to xcski; no duplicate planner remains.'},
  {id:'all-shortlist-routes-to-xcski',role:'improvement',journey:'Choose any of the eight starting trails or regions.',input:'Eight shortlist records.',expected:'All eight links route to the corresponding xcski trail or region record.'},
  {id:'observed-and-forecast-separated',role:'preservation',journey:'Read snowfall and weekend forecast evidence.',input:'Static search page.',expected:'Dated NWS observed snowfall and modeled Open-Meteo weekend forecast are explicitly separate.'},
  {id:'entity-and-date-integrity',role:'preservation',journey:'Inspect the page entity and sitemap.',input:'Canonical page and winter sitemap.',expected:'Canonical Person ID and linked creator attribution remain; WebPage dateModified and sitemap lastmod reflect the actual page change.'},
  {id:'no-duplicated-trail-detail',role:'improvement',journey:'Inspect the complete main-domain page.',input:'No JavaScript required.',expected:'The page has a short linked shortlist, no detailed duplicate trail cards, no filter planner and no second verdict engine.'},
  {id:'truthful-sitemap-lastmod',role:'preservation',journey:'Inspect the cross-country page entry in the winter sitemap.',input:'public/sitemap-winter.xml.',expected:'Entry remains present with lastmod 2026-12-11.'}
];
run.measurement={event:'Visitor opens xcski from the main-page CTA or a named shortlist entry.',distinguishingProperty:'Main page remains search-facing; every trail/region link points to xcski, and evidence classes remain distinct.',completionSignal:'CTA and all eight shortlist routes resolve to the corresponding xcski URLs.',baseline:'The baseline duplicates an interactive planner and detailed eight-trail cards. No clean cross-domain click baseline is available in this run.'};
run.verifier='tests/xc-weekend-foundry-replay.cjs';
const assessment=assessRun(run,snapshot,registry);
if(!assessment.readyToImplement)throw Error('Foundry assessment blocked: '+JSON.stringify(assessment.blockers));
const result=await proveImprovement({root,run,snapshot,registry});
const proof=result.proof;
const review=await reviewProof({root,run,snapshot,proof,registry});
if(!review.demonstrated)throw Error('Foundry paired replay did not demonstrate the improvement: '+JSON.stringify(review));
const out=path.join(root,'artifacts','experience-foundry');
await fs.mkdir(out,{recursive:true});
await fs.writeFile(path.join(out,'run.json'),JSON.stringify(run,null,2)+'\\n');
await fs.writeFile(path.join(out,'baseline.json'),JSON.stringify(snapshot,null,2)+'\\n');
await fs.writeFile(path.join(out,'proof.json'),JSON.stringify(proof,null,2)+'\\n');
await fs.writeFile(path.join(out,'review.json'),JSON.stringify(review,null,2)+'\\n');
await fs.writeFile(path.join(out,'review.md'),result.files['review.md']);
console.log(JSON.stringify({assessment:'READY',proof:proof.status,demonstrated:proof.demonstrated,comparisons:proof.comparison.map(item=>({id:item.id,result:item.result,before:item.before.passed,after:item.after.passed})),review:review.status},null,2));
