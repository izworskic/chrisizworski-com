import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startImprovement} from '../lib/improvement.mjs';
import {restrictedOutput, writePacket} from '../lib/output.mjs';
// Marquette approach answer and dial: Foundry assignment for the 2026-12-04 Soo-depth redesign of /marquette-ore-dock/.
const root = fileURLToPath(new URL('../../', import.meta.url));
const registry = JSON.parse(await fs.readFile(path.join(root, 'benchmarks/tool-network-registry.json'), 'utf8'));
const baseline = 'a4cb503e61a1d68bd269dc82e2afa3c1d148c141';
const html = 'public/marquette-ore-dock/index.html';
const files = [html, 'public/marquette-ore-dock/watch.css', 'public/marquette-ore-dock/watch-core.mjs', 'public/assets/ship-watch-live-map.js', 'public/assets/ship-watch-live-map.css',
  'public/assets/seaway-vessel-icons.js', 'public/assets/soo-vessel-icons.css', 'public/assets/ais-movement.js', 'public/vendor/leaflet/leaflet.js', 'public/vendor/leaflet/leaflet.css'];
const newFiles = ['public/assets/marquette-approach.js', 'public/marquette-ore-dock/approach.js', 'public/marquette-ore-dock/depth.css'];
const task = 'Find out whether an ore boat is at the working Upper Harbor dock or heading in, how far out it is, and whether to go to Presque Isle to watch.';
const packet = startImprovement({root, slug: 'marquette-approach', owner: 'marquette-ore-dock', question: task, baseline, files, newFiles}, registry);
const run = packet.run, snapshot = JSON.parse(packet.files['baseline.json']);
const line = (file, anchor) => { const s = snapshot.files.find(f => f.path === file); const n = s.content.split('\n').findIndex(l => l.includes(anchor)) + 1; if (!n) throw Error('Missing baseline anchor ' + file + ' ' + anchor); return n; };
const ev = (id, file, anchor, observation) => ({id, kind: 'source', file, startLine: line(file, anchor), endLine: line(file, anchor), observation});
const ext = (id, url, observation, limitation) => ({id, kind: 'external', url, checkedAt: '2026-12-04T09:00:00-05:00', observation, limitation});
run.owningRepository = 'izworskic/chrisizworski-com';
run.diagnosis = {
  visitorTask: task,
  currentFriction: 'The page leads with a lake-wide report count and a map. It never says whether a ship is at the working dock, which ships are heading in or how far out they are, and it has no dock, cargo, season or question content. Visitors can confuse the idle downtown dock with the working one.',
  capabilities: ['Dock face geometry in watch-core.mjs (OSM, NOAA Coast Pilot side names)', 'Authorized live AIS feed already fetched by the shared live map', 'Presque Isle viewing section, dated credited photo and source notes'],
  evidence: [
    ev('status-count', html, 'Checking current AIS reports', 'The only status line counts lake-wide AIS reports; there is no dock answer.'),
    ev('faces', 'public/marquette-ore-dock/watch-core.mjs', 'ORE_FACE', 'Surveyed face lines exist but only the archive replay uses them.'),
    ext('two-docks', 'https://www.hmdb.org/m.asp?m=216246', 'The Lower Harbor dock downtown was built 1931 and disused in the 1970s; the Upper Harbor dock is the working one.', 'Historical marker text, not operational status.'),
    ext('soo', 'https://chrisizworski.com/soo-locks/', 'The owner-preferred Soo page leads with a named next ship, then explainer, season, visiting and questions.', 'Comparison of structure, not measured performance.')
  ]
};
run.opportunities = [
  {id: 'approach-answer', outcome: 'Name ships at the dock area and ships heading in with distance and direction, plus an approach dial.', evidenceIds: ['status-count', 'faces'], reuse: 'Dock faces, live feed and shared map selection.', effort: 'New model, renderer and static dial skeleton.', risk: 'One report cannot confirm a berth; say so and never estimate arrival.'},
  {id: 'dock-context', outcome: 'Explain which dock works, how a pocket dock loads and the season.', evidenceIds: ['two-docks'], reuse: 'Existing shore section and sources.', effort: 'Small: static sourced sections.', risk: 'Historical figures differ by source; show the range.'},
  {id: 'loading-forecast', outcome: 'Predict when a ship will arrive or finish loading.', evidenceIds: ['status-count'], reuse: 'Archive replay classifier.', effort: 'Large; needs validated arrival data.', risk: 'Unvalidated prediction; rejected for this run.'}
];
run.selection = {opportunityId: 'approach-answer', rationale: 'It answers whether to go now with existing verified geometry and no prediction; the sourced dock context ships with it as supporting depth.'};
run.concepts = [
  {id: 'answer-and-dial', opportunityId: 'approach-answer', firstScreen: 'Named answer for the dock and inbound ships, then a dial centred on the dock with range rings and Soo, Duluth and Thunder Bay directions.', interaction: 'Ships sit on the dial by bearing and distance; tapping one selects it in the live map.', completedAction: 'Decide whether a ship is there or close enough to drive to Presque Isle.', feasibility: 'Static HTML and SVG plus a node-testable model; no new request or function.', tradeoff: 'The dial has no coastline; distances are straight-line.', evidenceIds: ['status-count', 'faces']},
  {id: 'arrival-board', opportunityId: 'approach-answer', firstScreen: 'A list of ships sorted by distance with a large status chip.', interaction: 'Pick a ship to see its details.', completedAction: 'Read the nearest ship.', feasibility: 'Same data and same model.', tradeoff: 'Loses the east-or-west arrival picture and reads like an arrival schedule the data cannot support.', evidenceIds: ['status-count']}
];
run.design = {conceptId: 'answer-and-dial', reviewer: 'Implementing agent, owner-directed task, 2026-12-04; independent visual review outstanding', rationale: 'Open-lake approaches are about direction and distance, which the dial shows at a glance; a board implies a schedule.'};
run.scenarios = [
  {id: 'dock-answer', role: 'improvement', journey: 'Open the page with a ship stopped beside the northeast face.', input: 'Fixed clock 2026-10-15 15:00Z; synthetic ship at 46.57965,-87.38720, 0.1 kn.', expected: 'Answer names the ship at the ore dock, the northeast face and that one report is not a confirmed berth or loading.'},
  {id: 'inbound-distance', role: 'improvement', journey: 'Same page state.', input: 'Second synthetic ship 33 mi east on course 268.', expected: 'Answer lists it about 33 mi east with its course pointed at Marquette.'},
  {id: 'approach-dial', role: 'improvement', journey: 'Look at the approach dial.', input: 'Same fixture.', expected: 'Two ships drawn, one marked inbound.'},
  {id: 'live-map-selection', role: 'preservation', journey: 'Select the dock ship on the live map.', input: 'Same fixture.', expected: 'Inspector shows the selected ship.'},
  {id: 'shore-and-identity', role: 'preservation', journey: 'Load without JavaScript.', input: 'JavaScript disabled.', expected: 'Canonical intact, park search links and Lakeshore Boulevard access text present.'},
  {id: 'no-js-working-dock', role: 'improvement', journey: 'Load without JavaScript.', input: 'JavaScript disabled.', expected: 'Page states the Lower Harbor dock has not loaded since 1971 and gives the working dock pockets and capacity.'}
];
run.measurement = {event: 'Existing tool engagement and map interactions; no new analytics in this run.', distinguishingProperty: 'Answer names the dock ship side and inbound distance.', completionSignal: 'Show on map selection from the answer or the dial.', baseline: 'Not measured: the page is noindex and has no recorded visitor baseline.'};
run.verifier = 'experience-foundry/examples/marquette-approach-replay.cjs';
packet.files['run.json'] = JSON.stringify(run, null, 2) + '\n';
packet.files['SCOPE.md'] = 'Behavioral browser replay from captured source with identical synthetic AIS reports and external requests blocked. Does not establish source rights, real tiles, coverage, berth occupancy, commercial outcome or live public readiness.\n';
const out = await restrictedOutput(root, 'experience-foundry/drafts/marquette-approach', 'experience-foundry/drafts');
await writePacket(out, packet.files);
console.log(path.relative(root, out) + '/run.json');
