import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startImprovement} from '../lib/improvement.mjs';
import {restrictedOutput, writePacket} from '../lib/output.mjs';
// Bay City river line: Foundry assignment for the 2026-12-04 Soo-depth redesign of /saginaw-river-ship-watch/.
const root = fileURLToPath(new URL('../../', import.meta.url));
const registry = JSON.parse(await fs.readFile(path.join(root, 'benchmarks/tool-network-registry.json'), 'utf8'));
const baseline = 'cea700d7891567772364604fb0cc4c3ef090a346';
const html = 'public/saginaw-river-ship-watch/index.html';
const files = [html, 'public/saginaw-river-ship-watch/corridor.json', 'public/assets/ship-watch-live-map.js', 'public/assets/ship-watch-live-map.css',
  'public/assets/seaway-vessel-icons.js', 'public/assets/soo-vessel-icons.css', 'public/assets/ais-movement.js', 'public/assets/saginaw-ship-evidence.js',
  'public/assets/leaflet-1.9.4.js', 'public/assets/leaflet-1.9.4.css'];
const newFiles = ['public/assets/saginaw-river-line.js', 'public/assets/saginaw-river-watch.js', 'public/assets/saginaw-river-watch.css', 'public/assets/ship-passage-window.js', 'public/assets/saginaw-river-passage.js', 'public/assets/saginaw-river-passage-ui.js'];
const task = 'Find out whether a freighter is on the Saginaw River now, where it is by river mile, which Bay City drawbridges it still has to pass and whether it will reach downtown, then pick a park to watch from.';
const packet = startImprovement({root, slug: 'bay-city-river-line', owner: 'saginaw-river-ship-watch', question: task, baseline, files, newFiles}, registry);
const run = packet.run, snapshot = JSON.parse(packet.files['baseline.json']);
const line = (file, anchor) => { const s = snapshot.files.find(f => f.path === file); const n = s.content.split('\n').findIndex(l => l.includes(anchor)) + 1; if (!n) throw Error('Missing baseline anchor ' + file + ' ' + anchor); return n; };
const ev = (id, file, anchor, observation) => ({id, kind: 'source', file, startLine: line(file, anchor), endLine: line(file, anchor), observation});
const ext = (id, url, observation, limitation) => ({id, kind: 'external', url, checkedAt: '2026-12-04T09:00:00-05:00', observation, limitation});
run.owningRepository = 'izworskic/chrisizworski-com';
run.diagnosis = {
  visitorTask: task,
  currentFriction: 'The page leads with a count of Great Lakes reports and a map. It never says where a ship is on the river, which way it is going, which bridges are ahead or whether it will reach downtown. It has no bridge rules, cargo, season or questions; the owner compared it unfavourably with the Soo Locks page.',
  capabilities: ['Tested USACE channel model (saginaw-ship-evidence.js locate)', 'Authorized live AIS feed already fetched by the shared live map', 'USACE dock points and three public viewpoints in corridor.json', 'Shared vessel glyphs and Leaflet map'],
  evidence: [
    ev('status-count', html, 'Checking current AIS reports', 'The only status line counts lake-wide AIS reports; there is no river answer.'),
    ev('parks', html, 'Where to watch from shore', 'Three parks are listed without river miles or which ships reach them.'),
    ev('docks', 'public/saginaw-river-ship-watch/corridor.json', 'docks', 'Every dock point in the corridor data sits below Wenonah Park, which the page never states.'),
    ext('cfr', 'https://www.law.cornell.edu/cfr/text/33/117.647', '33 CFR 117.647 lists six Bay City drawbridges by river mile with date-dependent opening rules.', 'Regulation text, not live bridge status; temporary deviations are not tracked.'),
    ext('soo', 'https://chrisizworski.com/soo-locks/', 'The owner-preferred Soo page leads with a named next ship, then lock explainer, season, visiting, gear and questions.', 'Comparison of structure, not measured performance.')
  ]
};
run.opportunities = [
  {id: 'river-line', outcome: 'Place each reported ship at a river mile with direction, the drawbridges ahead and whether it reaches downtown.', evidenceIds: ['status-count', 'docks', 'cfr'], reuse: 'Existing channel model, live feed and corridor data.', effort: 'New static river line plus a small model and renderer.', risk: 'Direction from a single report can be wrong; state basis and avoid arrival times.'},
  {id: 'bridge-rules', outcome: 'Show which bridge rule applies today and the six bridges with clearances.', evidenceIds: ['cfr'], reuse: 'None; static regulation text and date logic.', effort: 'Small: one static section and date logic.', risk: 'Temporary deviations can change rules; link to the Coast Guard sources.'},
  {id: 'arrival-eta', outcome: 'Estimate when a ship reaches each bridge or park.', evidenceIds: ['status-count'], reuse: 'Soo approach model concepts.', effort: 'Large; needs validation data the repo does not have for this river.', risk: 'Unvalidated predictions; rejected for this run.'}
];
run.selection = {opportunityId: 'river-line', rationale: 'It answers the decision with existing verified data and no prediction. Bridge rules ship with it as supporting depth; arrival times wait for validation.'};
run.concepts = [
  {id: 'river-line-first', opportunityId: 'river-line', firstScreen: 'Named answer for ships on the river, then a vertical river line from the bay to Lafayette Street with bridges, docks and parks by mile.', interaction: 'Ships slot into the line at their mile; Show on map selects the same ship in the live map.', completedAction: 'Know where the ship is, which bridges remain and which park will see it.', feasibility: 'Static HTML plus a node-testable model; no new request or function.', tradeoff: 'Spacing is by order, not to scale.', evidenceIds: ['status-count', 'docks', 'cfr']},
  {id: 'bridge-board', opportunityId: 'river-line', firstScreen: 'Six bridge rows with the nearest reported ship to each.', interaction: 'Pick a bridge to see ships approaching it.', completedAction: 'Driver judges whether a bridge may lift.', feasibility: 'Same feed and the same regulation data.', tradeoff: 'Mostly empty rows; implies bridge status that no feed provides.', evidenceIds: ['cfr']}
];
run.design = {conceptId: 'river-line-first', reviewer: 'Implementing agent, owner-directed task, 2026-12-04; independent visual review outstanding', rationale: 'Watchers are the core audience and the line explains why ships often never reach downtown. The board would show guessed bridge state to drivers.'};
run.scenarios = [
  {id: 'river-position-answer', role: 'improvement', journey: 'Open the page with one upbound ship on the river.', input: 'Fixed clock 2026-02-10 15:00Z; synthetic upbound fixture at 43.6085,-83.8835, 230 degrees, 4.2 kn.', expected: 'Answer names the ship, mile 4.5, heading upriver and the Central Michigan Railroad Bridge as next.'},
  {id: 'downtown-reach', role: 'improvement', journey: 'Same page state.', input: 'Same fixture plus an inbound ship in Saginaw Bay reporting BAY CITY MI.', expected: 'Answer says the latest report is below downtown and mapped docks are below Wenonah Park; lists the bay destination and a separate park-specific approach decision.'},
  {id: 'bridge-rule-today', role: 'improvement', journey: 'Read the bridge rules section.', input: 'Fixed winter clock.', expected: 'Shows the 12-hour advance-notice rule dated February 10.'},
  {id: 'live-map-selection', role: 'preservation', journey: 'Select the local ship marker on the live map.', input: 'Same fixture.', expected: 'Inspector shows the selected ship.'},
  {id: 'shore-and-identity', role: 'preservation', journey: 'Load without JavaScript.', input: 'JavaScript disabled.', expected: 'Canonical intact and public park search links present.'},
  {id: 'no-js-river-line', role: 'improvement', journey: 'Load without JavaScript.', input: 'JavaScript disabled.', expected: 'The river line lists all six drawbridges.'}
];
run.measurement = {event: 'Existing tool engagement and map interactions; no new analytics in this run.', distinguishingProperty: 'Answer names the ship, mile, direction and next bridge.', completionSignal: 'Show on map selection from the answer or the river line.', baseline: 'Not measured: the page is noindex and has no recorded visitor baseline.'};
run.verifier = 'experience-foundry/examples/bay-city-river-line-replay.cjs';
packet.files['run.json'] = JSON.stringify(run, null, 2) + '\n';
packet.files['SCOPE.md'] = 'Behavioral browser replay from captured source with identical synthetic AIS reports and external requests blocked. Does not establish source rights, real tiles, coverage, commercial outcome or live public readiness.\n';
const out = await restrictedOutput(root, 'experience-foundry/drafts/bay-city-river-line', 'experience-foundry/drafts');
await writePacket(out, packet.files);
console.log(path.relative(root, out) + '/run.json');
