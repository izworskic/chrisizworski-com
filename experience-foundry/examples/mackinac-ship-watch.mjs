import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startImprovement} from '../lib/improvement.mjs';
import {restrictedOutput, writePacket} from '../lib/output.mjs';
// Mackinac Bridge ship watch: Foundry assignment for the 2026-12-04 split of the tracker's Mackinac tab into a Soo-depth page.
const root = fileURLToPath(new URL('../../', import.meta.url));
const registry = JSON.parse(await fs.readFile(path.join(root, 'benchmarks/tool-network-registry.json'), 'utf8'));
const baseline = '84afc492d94f3420063095901be7c087cfebd476';
const tracker = 'public/great-lakes-freighter-tracking/index.html';
const files = [tracker, 'public/assets/mackinac-ship-window.js', 'public/assets/freighter-tracker.js', 'public/assets/ship-watch-live-map.js', 'public/assets/ship-watch-live-map.css',
  'public/assets/seaway-vessel-icons.js', 'public/assets/soo-vessel-icons.css', 'public/assets/ais-movement.js', 'public/assets/leaflet-1.9.4.js', 'public/assets/leaflet-1.9.4.css'];
const newFiles = ['public/mackinac-bridge-ship-watch/index.html', 'public/mackinac-bridge-ship-watch/watch.js', 'public/mackinac-bridge-ship-watch/watch.css', 'public/assets/mackinac-straits.js', 'public/mackinac-bridge-ship-watch/passage-planner.js', 'public/mackinac-bridge-ship-watch/passage-ui.js'];
const task = 'Find out whether a freighter is under the Mackinac Bridge or heading for it, which lake it is bound for and how far out it is, then pick a shore to watch from.';
const packet = startImprovement({root, slug: 'mackinac-ship-watch', owner: 'ship-tracker', question: task, baseline, files, newFiles}, registry);
const run = packet.run, snapshot = JSON.parse(packet.files['baseline.json']);
const line = (file, anchor) => { const s = snapshot.files.find(f => f.path === file); const n = s.content.split('\n').findIndex(l => l.includes(anchor)) + 1; if (!n) throw Error('Missing baseline anchor ' + file + ' ' + anchor); return n; };
const ev = (id, file, anchor, observation) => ({id, kind: 'source', file, startLine: line(file, anchor), endLine: line(file, anchor), observation});
const ext = (id, url, observation, limitation) => ({id, kind: 'external', url, checkedAt: '2026-12-04T09:00:00-05:00', observation, limitation});
run.owningRepository = 'izworskic/chrisizworski-com';
run.diagnosis = {
  visitorTask: task,
  currentFriction: 'The Mackinac ship watch is a hidden tab inside the lake-wide tracker. Its answer usually reads that passage windows are unavailable, it has no west-east picture of ships approaching, and there is no room for bridge, season or question content without crowding the flagship tracker.',
  capabilities: ['Center-span position and bridge axis in mackinac-ship-window.js (USCG Light List)', 'Four public parks with coordinates in the tracker atlas', 'Authorized live AIS feed and the shared live map'],
  evidence: [
    ev('tab', tracker, 'data-freighter-view="mackinac"', 'The Mackinac watch exists only as one tab among seven tracker views.'),
    ev('unavailable', tracker, 'Live passage windows are not available yet', 'The tab answer defaults to an unavailable passage window.'),
    ext('bridge', 'https://www.mackinacbridge.org/history/facts-figures/', 'The Bridge Authority gives 155 ft midspan clearance and a 3,800 ft main span.', 'Static structure facts, not traffic.')
  ]
};
run.opportunities = [
  {id: 'dedicated-watch', outcome: 'A dedicated page that names ships under or approaching the span with side, lake bound and distance, followed by the live Straits map.', evidenceIds: ['tab', 'unavailable'], reuse: 'Center span, axis, parks and the live map.', effort: 'New page, model and renderer; registry and one tracker link.', risk: 'New URL could compete with the tracker; ship it noindex until the owner decides.'},
  {id: 'deepen-tab', outcome: 'Add depth sections inside the tracker Mackinac tab.', evidenceIds: ['tab'], reuse: 'Existing tab markup.', effort: 'Medium; edits the flagship page.', risk: 'Crowds a lake-wide flagship with one location; owner chose against it.'},
  {id: 'passage-time', outcome: 'Estimate when the next ship passes under the span.', evidenceIds: ['unavailable'], reuse: 'mackinac-ship-window.js estimate logic.', effort: 'Large; needs approved sources and validation.', risk: 'Unvalidated timing; rejected for this run.'}
];
run.selection = {opportunityId: 'dedicated-watch', rationale: 'Owner chose a dedicated page on 2026-12-04. It answers the visit decision with verified geometry and no timing prediction, and leaves the flagship tracker intact apart from one link.'};
run.concepts = [
  {id: 'answer-and-map', opportunityId: 'dedicated-watch', firstScreen: 'Named answer for ships under or approaching the span, then the live map without a separate schematic.', interaction: 'Open the ship from the answer on the live map, or select a marker for its report.', completedAction: 'Know whether a ship is coming, from which side, and which shore to watch.', feasibility: 'Static HTML and CSS plus a node-testable model; no new request or function.', tradeoff: 'The answer filters by cargo/tanker type; the live map can still display ferries.', evidenceIds: ['tab', 'bridge']},
  {id: 'approach-list', opportunityId: 'dedicated-watch', firstScreen: 'A plain list of ships sorted by distance to the span.', interaction: 'Pick a ship from the list.', completedAction: 'Read the nearest ship.', feasibility: 'Same model and same data.', tradeoff: 'Loses the two-lake picture that tells a visitor which side a ship is coming from.', evidenceIds: ['tab']}
];
run.design = {conceptId: 'answer-and-map', reviewer: 'Implementing agent, owner-directed task, 2026-12-04; independent visual review outstanding', rationale: 'The owner chose the live map as the single geographic view so visitors see actual ship positions without scrolling past a duplicate diagram.'};
run.scenarios = [
  {id: 'approach-answer', role: 'improvement', journey: 'Open the Mackinac ship watch with an eastbound cargo ship west of the bridge.', input: 'Fixed clock 2026-07-15 15:00Z; synthetic cargo ship at 45.80,-84.95, course 95, 11 kn, plus a passenger ferry.', expected: 'Answer names the ship about 10 mi west of the bridge, heading for it and on to Lake Huron.'},
  {id: 'map-follows-answer', role: 'improvement', journey: 'Scroll from the answer to the live map.', input: 'Same fixture.', expected: 'The live map follows the original ship answer directly; the separate planning desk shows one west-side approach and no unauthorized timing; no duplicate geographic map or ferry in cargo answer.'},
  {id: 'dedicated-map-selection', role: 'improvement', journey: 'Press Show on map in the answer for a ship 10 mi out.', input: 'Same fixture.', expected: 'The map pans to the ship and the inspector shows it.'},
  {id: 'no-js-bridge-and-parks', role: 'improvement', journey: 'Load without JavaScript.', input: 'JavaScript disabled.', expected: 'Bridge clearance and all four park search links are present.'},
  {id: 'tracker-mackinac-view', role: 'preservation', journey: 'Open the Great Lakes tracker without JavaScript.', input: 'JavaScript disabled.', expected: 'Tracker canonical and its Mackinac view are intact.'}
];
run.measurement = {event: 'Existing tool engagement and map interactions; no new analytics in this run.', distinguishingProperty: 'Answer names side, lake bound and distance for a ship approaching the span.', completionSignal: 'Show on map selection or a park search from the page.', baseline: 'Not measured: the tracker tab has no separate recorded baseline and the new page is noindex.'};
run.verifier = 'experience-foundry/examples/mackinac-ship-watch-replay.cjs';
packet.files['run.json'] = JSON.stringify(run, null, 2) + '\n';
packet.files['SCOPE.md'] = 'Behavioral browser replay from captured source with identical synthetic AIS reports and external requests blocked. Does not establish source rights, real tiles, coverage, passage timing, commercial outcome or live public readiness.\n';
const out = await restrictedOutput(root, 'experience-foundry/drafts/mackinac-ship-watch', 'experience-foundry/drafts');
await writePacket(out, packet.files);
console.log(path.relative(root, out) + '/run.json');
