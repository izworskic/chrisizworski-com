import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startImprovement,assessRun,proveImprovement,reviewProof} from '../experience-foundry/lib/improvement.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const registry=JSON.parse(await fs.readFile(path.join(root,'benchmarks/tool-network-registry.json'),'utf8'));
const baseline='ad427719ff9a2f0da2db32112266bdeeb32203fc';
const sourceFiles=['public/michigan-cross-country-skiing/index.html','public/assets/michigan-xc-skiing.css','public/sitemap-winter.xml'];
const adapterPath='tests/xc-weekend-funnel-replay.cjs';
const packet=startImprovement({root,slug:'michigan-xc-search-funnel',owner:'xc-planning',question:'Can the Michigan cross-country search page answer the statewide query concisely, preserve its authority and route visitors directly to the 61-trail live map, exact trail profiles and regional boards without competing with the deeper xcski product?',baseline,files:sourceFiles,newFiles:[adapterPath]},registry);
const run=packet.run,snapshot=JSON.parse(packet.files['baseline.json']);
run.owningRepository='izworskic/chrisizworski-com';
const lineAt=(file,needle)=>{const source=snapshot.files.find(f=>f.path===file);const n=source.content.split('\n').findIndex(line=>line.includes(needle))+1;if(!n)throw Error('Missing baseline evidence: '+needle);return n;};
run.diagnosis={
 visitorTask:'Find a Michigan Nordic trail option, understand the difference between observed snowfall, forecast and grooming truth, then continue to the authoritative map or the exact trail/region entry.',
 currentFriction:'The previous authority page repeated trail detail, regional explanations and comparison material that the separate xcski application already owns. Repeating those details creates competing depth and delays the main handoff.',
 capabilities:['A canonical Michigan XC search owner with title, H1, Person identity and creator attribution.','A source-qualified CAUTION summary and distinct observed-snowfall and weekend-forecast handoffs.','Eight curated trail picks and twelve region entry routes, each pointing to xcski.','A separate 61-trail Leaflet application with map, trail profiles, regional boards and operator links.'],
 evidence:[
  {id:'old-long-form-page',kind:'source',file:sourceFiles[0],startLine:lineAt(sourceFiles[0],'<main'),endLine:lineAt(sourceFiles[0],'</main>'),observation:'The captured baseline contains the previous full-length editorial trail and region content on the search authority URL.'},
  {id:'canonical-owner',kind:'source',file:sourceFiles[0],startLine:lineAt(sourceFiles[0],'<title>'),endLine:lineAt(sourceFiles[0],'<link rel="canonical"'),observation:'The page already has a statewide Michigan XC title and canonical identity that must remain the search owner.'},
  {id:'winter-sitemap-entry',kind:'source',file:sourceFiles[2],startLine:lineAt(sourceFiles[2],'/michigan-cross-country-skiing/'),endLine:lineAt(sourceFiles[2],'/michigan-cross-country-skiing/'),observation:'The canonical XC URL has a dated winter sitemap entry; its lastmod must match the actual page modification date.'}
 ]
};
run.opportunities=[
 {id:'thin-search-summary',outcome:'Answer the statewide search intent and send visitors to the live map without duplicating its 61 trail profiles.',evidenceIds:['old-long-form-page','canonical-owner'],reuse:'Keep the existing canonical title, H1, CAUTION summary, evidence distinction and eight curated shortlist records.',effort:'Small static HTML consolidation and exact-head rendered validation.',risk:'Over-compression could remove useful query context or reduce local relevance; preserve the shortlist and regional entry links.'},
 {id:'direct-route-network',outcome:'Let visitors jump from the authority page to a specific trail or region in the owning xcski app.',evidenceIds:['old-long-form-page'],reuse:'Use existing generated xcski /trails/ and /regions/ routes.',effort:'Static anchor links; no new runtime or service.',risk:'Wrong slugs would create dead handoffs; validate each against the owning generator definitions.'},
 {id:'freshness-integrity',outcome:'Keep page dateModified and sitemap lastmod synchronized so search crawlers receive truthful change metadata.',evidenceIds:['winter-sitemap-entry'],reuse:'Use existing JSON-LD dateModified and winter sitemap entry.',effort:'Small date consistency guard.',risk:'Never advance lastmod without a real page change.'}
];
run.selection={opportunityId:'thin-search-summary',rationale:'The authority URL should retain its search intent and a useful editorial shortlist, while the dedicated xcski application owns the complete map, 61 trail records, regional boards and live modeled signals. Direct links make the division explicit and avoid duplicate-content competition.'};
run.concepts=[
 {id:'thin-decision-funnel',opportunityId:'thin-search-summary',firstScreen:'Query-first H1, concise CAUTION, source-separated evidence and one primary map handoff.',interaction:'Native links to the full map, eight selected trail profiles and twelve regional boards.',completedAction:'Visitor opens the map or their exact regional/trail destination.',feasibility:'Static HTML and existing xcski routes; no new runtime.',tradeoff:'The authority page no longer answers every trail detail itself; that detail lives with the map owner.',evidenceIds:['old-long-form-page','canonical-owner']},
 {id:'map-embed-on-authority-page',opportunityId:'thin-search-summary',firstScreen:'Embedded statewide map dominates the authority page.',interaction:'Map pins, selection and trail detail appear inline.',completedAction:'Visitor chooses a trail without leaving the main domain.',feasibility:'Would duplicate the separate app and its runtime.',tradeoff:'Creates two map owners, duplicated data and another deployment/maintenance surface.',evidenceIds:['old-long-form-page']},
 {id:'regional-editorial-chapters',opportunityId:'thin-search-summary',firstScreen:'Three long regional chapters organize trail recommendations.',interaction:'Jump links reveal repeated regional detail and operator guidance.',completedAction:'Visitor reads the regional chapter then opens an operator.',feasibility:'Static HTML is easy to produce.',tradeoff:'Repeats the xcski regional boards and recreates the duplicate-content problem.',evidenceIds:['old-long-form-page']}
];
run.design={conceptId:'thin-decision-funnel',reviewer:'Same-agent three-hat review by ChatGPT GPT-6.2; creative EVS is scored separately from this bounded source replay.',rationale:'A concise search authority plus deep map-owner handoff is the smallest architecture that preserves ranking context without creating competing trail or regional directories.'};
run.scenarios=[
 {id:'thin-search-facing-funnel',role:'improvement',journey:'Scan the page source and headings to determine whether it is a concise search summary rather than a second trail guide.',input:'Canonical main-domain XC page.',expected:'No repeated trail-detail, comparison or regional editorial grids; concise summary and curated shortlist only.'},
 {id:'eight-direct-trail-handoffs',role:'improvement',journey:'Choose any of the eight curated Michigan trail picks and open its corresponding xcski profile.',input:'Eight curated shortlist anchors.',expected:'Exactly eight unique direct /trails/{id}/ links on xcski.'},
 {id:'twelve-regional-handoffs',role:'improvement',journey:'Choose any Michigan region and continue to its xcski regional board.',input:'Twelve regional navigation anchors.',expected:'Exactly twelve unique direct /regions/{slug}/ links matching the xcski generator.'},
 {id:'preserve-search-and-person-identity',role:'preservation',journey:'Inspect search-facing metadata, page identity and visible attribution.',input:'Static canonical HTML.',expected:'Title, canonical URL, Person @id and visible Built by attribution remain.'},
 {id:'query-specific-h1',role:'improvement',journey:'Read the primary page heading and identify the search topic immediately.',input:'The rendered page heading and visible page title.',expected:'The H1 explicitly names Michigan Cross-Country Skiing: Trails & Live Conditions.'},
 {id:'truthful-sitemap-lastmod',role:'preservation',journey:'Compare JSON-LD dateModified to the winter sitemap lastmod for the canonical URL.',input:'Page and winter sitemap source.',expected:'The two dates match and reflect the actual edit date.'},
 {id:'evidence-roles-remain-distinct',role:'improvement',journey:'Read the summary and evidence cards without JavaScript.',input:'Static HTML with no scripts required.',expected:'Observed snowfall, weekend forecast, CAUTION and the grooming-status boundary remain distinct.'},
 {id:'deep-tool-handoff',role:'preservation',journey:'Follow the primary call to the authoritative xcski application.',input:'Primary summary anchor.',expected:'A direct link to the 61-trail map and weekend decision tool remains.'}
];
run.measurement={event:'Visitor opens the full xcski map or a named trail/region destination from the authority page.',distinguishingProperty:'The search page owns statewide intent while trail-level and regional live detail resolve on xcski.',completionSignal:'A direct link click reaches the corresponding xcski canonical route.',baseline:'The captured baseline repeated substantial trail, region and comparison content on the authority URL. No verified click-through baseline is available; do not claim measured lift.'};
run.verifier=adapterPath;
const assessment=assessRun(run,snapshot,registry);
if(!assessment.readyToImplement)throw Error('Foundry assessment blocked: '+JSON.stringify(assessment.blockers));
const result=await proveImprovement({root,run,snapshot,registry});
const review=await reviewProof({root,run,snapshot,proof:result.proof,registry});
if(!review.demonstrated)throw Error('Foundry paired replay did not demonstrate the improvement: '+JSON.stringify({review,comparison:result.proof.comparison,changed:result.proof.changed}));
const out=path.join(root,'artifacts','experience-foundry');await fs.mkdir(out,{recursive:true});
await fs.writeFile(path.join(out,'run.json'),JSON.stringify(run,null,2)+'\n');
await fs.writeFile(path.join(out,'baseline.json'),JSON.stringify(snapshot,null,2)+'\n');
await fs.writeFile(path.join(out,'proof.json'),JSON.stringify(result.proof,null,2)+'\n');
await fs.writeFile(path.join(out,'review.json'),JSON.stringify(review,null,2)+'\n');
await fs.writeFile(path.join(out,'review.md'),result.files['review.md']);
console.log(JSON.stringify({assessment:'READY',proof:result.proof.status,demonstrated:result.proof.demonstrated,comparisons:result.proof.comparison.map(c=>({id:c.id,result:c.result,before:c.before.passed,after:c.after.passed})),review:review.status},null,2));
