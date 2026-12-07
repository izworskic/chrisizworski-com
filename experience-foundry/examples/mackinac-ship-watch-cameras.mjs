import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startImprovement} from '../lib/improvement.mjs';
import {restrictedOutput, writePacket} from '../lib/output.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const slug = 'mackinac-ship-watch-cameras', folder = 'public/mackinac-bridge-ship-watch/';
const page = folder+'index.html';
const registry = JSON.parse(await fs.readFile(path.join(root,'benchmarks/tool-network-registry.json'),'utf8'));
const task = 'See a named bridge camera angle after checking the ship answer without loading a wall of images or leaving the ship watch.';
const packet = startImprovement({root, slug, owner:'ship-tracker', question:task,
 baseline:'55bdf753d44224e01eed1ff22a272b1d230f3c80',
 files:[page,folder+'watch.css'],newFiles:[folder+'bridge-cameras.js']}, registry);
const run=packet.run, snapshot=JSON.parse(packet.files['baseline.json']);
const source=snapshot.files.find(f=>f.path===page).content.split('\n');
const line=source.findIndex(l=>l.includes('Official camera #3'))+1;
if(!line)throw Error('Missing link-only camera baseline anchor');
run.owningRepository='izworskic/chrisizworski-com';
run.diagnosis={visitorTask:task,currentFriction:'The ship watch links out to a bridge camera; it does not let the visitor compare viewpoints without leaving the map.',
 capabilities:['Existing fast answer and map','Five original Bridge Authority still feeds with visible provider timestamps','Four public shore links'],
 evidence:[
  {id:'outbound',kind:'source',file:page,startLine:line,endLine:line,observation:'Existing camera handoff is a link to another page.'},
  {id:'five-feeds',kind:'external',url:'https://www.mackinacbridge.org/fares-traffic/bridge-cam/',checkedAt:'2026-12-05T08:30:00-05:00',observation:'Publisher offers five timestamped views with minute cadence.',limitation:'Stills are not live video, guaranteed current, or vessel detections.'}
 ]};
run.opportunities=[
 {id:'carousel',outcome:'See the default shore angle on scroll and compare any of five views with one selected image.',evidenceIds:['outbound','five-feeds'],reuse:'Publisher image endpoints and existing source region.',effort:'Static HTML/CSS and page-scoped JavaScript.',risk:'Image load failure or mobile cost; defer below the map and keep publisher fallback.'},
 {id:'grid',outcome:'Show multiple angle images at the same time.',evidenceIds:['five-feeds'],reuse:'The five publisher stills.',effort:'Static layout.',risk:'Large mobile transfer and redundant vertical scroll.'},
 {id:'named-links',outcome:'Deep-link each official camera from an off-site list.',evidenceIds:['outbound'],reuse:'Existing source links.',effort:'Static copy.',risk:'Does not answer on-page; remains the no-JS fallback.'}
];
run.selection={opportunityId:'carousel',rationale:'Owner asked for an embedded carousel. One on-demand still keeps observation local, preserves loading budget and leaves the map above.'};
run.concepts=[
 {id:'one-selected',opportunityId:'carousel',firstScreen:'Ship answer and live map remain first; camera desk opens at Bridge View Park.',interaction:'The first view loads at the camera section; move previous or next, select a name, or refresh when needed.',completedAction:'See the correct camera and its timestamp without leaving.',feasibility:'Native controls and one browser image; no backend.',tradeoff:'One initial still loads in view; no automatic playback.',evidenceIds:['outbound','five-feeds']},
 {id:'all-pictures',opportunityId:'carousel',firstScreen:'A set of five views below the map.',interaction:'Scan all views together.',completedAction:'Find an angle by visual comparison.',feasibility:'Static images and responsive grid.',tradeoff:'Large media transfers and more scroll on phones.',evidenceIds:['five-feeds']}
];
run.design={conceptId:'one-selected',reviewer:'Implementation plus local browser QA, December 5, 2026',rationale:'The viewing job is comparing named shore angles, not road status or a diagram. Retain the map-first experience and avoid loading five frames.'};
run.scenarios=[
 {id:'compare-angles-on-page',role:'improvement',journey:'Scroll to the camera controls and move to the next angle.',input:'Controlled publisher JPEG fixtures, 390px.',expected:'No request before the carousel enters view; the default then loads automatically and both choices show the matching images.'},
 {id:'camera-outage-fallback',role:'improvement',journey:'Select an unavailable second angle.',input:'Second selected image returns HTTP 503.',expected:'Old photo is removed and the official link points to the affected camera.'},
 {id:'map-first',role:'preservation',journey:'Open the ship watch before interacting with media.',input:'390px viewport.',expected:'Live map immediately follows ship answer and is above camera desk.'},
 {id:'official-link-without-js',role:'preservation',journey:'Open page with JavaScript disabled.',input:'JavaScript off.',expected:'At least one official publisher camera link remains visible.'}
];
run.measurement={event:'No new tracking event.',distinguishingProperty:'Five named shore views in one user-activated and credited still frame.',completionSignal:'Correct second view after selecting a different camera.',baseline:'Visitor outcome and usage NOT MEASURED; browser evidence only.'};
run.verifier='experience-foundry/examples/mackinac-ship-watch-cameras-replay.cjs';
packet.files['run.json']=JSON.stringify(run,null,2)+'\n';
packet.files['SCOPE.md']='Scope: camera component and page order; full map behavior and real images are checked separately. Paired tests use a fixture and do not prove rights, freshness, or visitor outcome.\n';
const dest=await restrictedOutput(root,'experience-foundry/drafts/'+slug,'experience-foundry/drafts');
await writePacket(dest,packet.files);
console.log(path.relative(root,dest)+'/run.json');
