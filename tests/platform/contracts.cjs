'use strict';

// Versions identify replay contracts. A page's existing API remains unchanged.
// Only verified direct script loads and declared producer dependencies belong here.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function client(script, pages, options = {}) {
  return { files: [script], script, pages, ...options };
}
function field(domain, engine, app, page, needs) {
  return client('public/assets/' + app + '-app.js', [page], {
    domain, needs,
    files: [...(domain === 'tidepool' ? ['lib/fieldstate/tidepool.js','public/assets/daylight-core.js',
      'public/assets/ferry-planning-core.js','package.json','package-lock.json'] : []),
      ...(['river', 'reservoir'].includes(domain) ? ['lib/fieldstate/gauge-series.js'] : []),
      'lib/fieldstate/' + engine + '.js', 'lib/fieldstate/index.js',
      'api/fieldstate-live.js', 'public/assets/' + app + '-app.js']
  });
}

const contracts = {
  // Both offline comparisons and the lift pilot consume the pinned core.
  'windows@1': { files: ['package.json', 'package-lock.json', 'tests/platform/visit-windows.cjs',
    'tests/platform/window-cases.cjs', 'public/assets/daylight-core.js'], needs: ['ferry@1'] },
  'island-visit@1': { files: ['lib/mackinac-island/spatial.js'], scope: 'local',
    needs: ['windows@1', 'mackinac-ferry@1'] },
  'tide-visit@1': { files: [], scope: 'local', needs: ['windows@1', 'tides@1'] },
  'ski-visit@1': client('public/assets/michigan-ski-window.js',['michigan-ski-hills/nubs-nob'],{
    scope:'local',needs:['windows@1'],generator:'scripts/generate-michigan-ski-pages.mjs',
    files:['api/michigan-ski.js','lib/michigan-ski/official-reports.js','lib/michigan-ski/resorts.js',
      'lib/michigan-ski/engine.js','lib/michigan-ski/lift-window.js','scripts/generate-michigan-ski-pages.mjs',
      'public/assets/michigan-ski.js','public/assets/michigan-ski-snow-verdict.js',
      'public/assets/michigan-ski-window.js','public/assets/michigan-ski-window.css','tests/platform/lift-cases.cjs']
  }),
  'alerts@1': { files: ['lib/fieldstate/alerts-and-age.js'] },
  'age@1': { files: ['lib/fieldstate/alerts-and-age.js'] },
  'daylight@1': { files: ['lib/fieldstate/solar.js'] },
  'flow@1': field('river', 'river-float', 'river-float', 'river-tubing-float-conditions',
    ['alerts@1', 'age@1', 'daylight@1']),
  'operator@1': { files: ['lib/fieldstate/powell-access.js'] },
  'ramps@1': field('reservoir', 'reservoir-ramps', 'boat-ramp',
    'boat-ramp-water-level-usability', ['age@1', 'operator@1']),
  'tides@1': field('tidepool', 'coastal-hydro', 'tidepool', 'tidepool-minus-tide-finder',
    ['alerts@1', 'daylight@1']),
  'shellfish@1': field('shellfish', 'coastal-hydro', 'shellfish', 'coastal-crabbing-clamming-tide-window',
    ['alerts@1', 'daylight@1']),
  'beach@1': field('beach-driving', 'coastal-hydro', 'beach-4x4', 'beach-driving-tide-sand-passability',
    ['alerts@1', 'daylight@1']),
  'smoke@1': field('wildfire', 'wildfire-smoke', 'wildfire', 'wildfire-smoke-trail-air-quality', ['alerts@1']),
  'road@1': client('public/assets/road-trip-cost-engine.js', ['road-trip-gas-ev-cost-calculator'],
    { scope: 'local' }),
  'trip@1': client('public/drive-or-fly-calculator/trip.js', ['drive-or-fly-calculator'],
    { scope: 'local' }),
  'cost-comparison@1': { files: [], needs: ['road@1', 'trip@1'], scope: 'local' },
  'parks@1': client('public/assets/national-park-timed-entry-engine.js', ['national-park-timed-entry'],
    { files: ['public/assets/national-park-timed-entry-engine.js', 'data/national-parks/timed-entry-2027.json'] }),
  'wildlife@1': client('public/assets/wildlife-field-evidence.js', [
    'winter-eagle-watching', 'michigan-shed-antlers', 'waterfowl-freeze-line'
  ]),
  'mackinac-ferry@1': client('public/assets/mackinac-ferry-decision.js', ['mackinac-island/ferry-planner'], {
    scope: 'local',
    files: ['public/assets/mackinac-ferry-decision.js', 'lib/mackinac-island/origins.js',
      'public/assets/mackinac-toll-calculator.js', 'public/assets/daylight-core.js',
      'scripts/mackinac_ferry.py', 'scripts/mackinac_timetables.py', 'public/data/mackinac-ferry.json',
      'scripts/generate-mackinac-intent-pages.mjs', 'scripts/mackinac-ferry-experience.mjs',
      'scripts/mackinac-ferry-prices.mjs']
  }),
  'ferry@1': client('public/assets/ferry-planning-core.js', [
    'put-in-bay-ferry', 'lake-michigan-ferry/lake-express', 'lake-michigan-ferry/ss-badger',
    'isle-royale-ferry-comparison', 'chi-cheemaun-ferry', 'pelee-island-ferry',
    'beaver-island-ferry', 'toronto-islands-ferry', 'manitou-island-ferry'
  ]),
  'motion@1': client('public/assets/ais-movement.js', [
    'great-lakes-freighter-tracking', 'duluth-canal-park', 'welland-canal', 'saginaw-river-ship-watch',
    'two-harbors-ore-dock', 'marquette-ore-dock', 'mackinac-bridge-ship-watch', 'sturgeon-bay-ship-watch',
    'toledo-freighter-watch', 'rogers-city-freighter-watch', 'thunder-bay-freighter-watch',
    'hamilton-freighter-watch', 'milwaukee-freighter-watch', 'green-bay-freighter-watch'
  ])
};

function closure(keys, direction, graph = contracts) {
  const seen = new Set();
  const visiting = new Set();
  function visit(key) {
    if (!Object.hasOwn(graph, key)) throw Error('Unknown contract ' + key);
    if (visiting.has(key)) throw Error('Dependency cycle at ' + key);
    if (seen.has(key)) return;
    visiting.add(key);
    const next = direction === 'consumers'
      ? Object.keys(graph).filter(k => graph[k].needs?.includes(key))
      : graph[key].needs || [];
    next.forEach(visit);
    visiting.delete(key);
    seen.add(key);
  }
  keys.forEach(visit);
  return [...seen].sort();
}

function impact(file) {
  const direct = Object.keys(contracts).filter(key => {
    const c = contracts[key];
    return c.files.includes(file) || c.pages?.some(slug => file === 'public/' + slug + '/index.html');
  });
  if (!direct.length) throw Error('Unmapped path. Trace its owner and consumers before reuse: ' + file);
  const affected = closure(direct, 'consumers');
  const pages = affected.flatMap(k => contracts[k].pages || []);
  return { direct: direct.sort(), affected, pages: [...new Set(pages)].sort(), replay: closure(affected, 'dependencies') };
}

function verify(graph = contracts) {
  closure(Object.keys(graph), 'dependencies', graph);
  const gateway = read('api/fieldstate-live.js');
  for (const [key, c] of Object.entries(graph)) {
    if (!/^[a-z][a-z-]*@[1-9]\d*$/.test(key) || !['public', 'local'].includes(c.scope ?? 'public'))
      throw Error('Invalid contract ' + key);
    if (c.scope !== 'local' && c.needs?.some(k => graph[k].scope === 'local'))
      throw Error('Local data in public contract ' + key);
    if (!c.files.length && !c.needs?.length) throw Error('No source for ' + key);
    for (const file of c.files) fs.accessSync(path.join(root, file));
    if (c.domain && (!read(c.script).includes('/api/fieldstate-live?domain=' + c.domain + '&') ||
        !gateway.includes("'" + c.domain + "'"))) throw Error('Check gateway binding ' + key);
    for (const slug of c.pages || []) {
      // Resort detail pages are only emitted during the build. Before
      // generation check the literal script tag in the owning template.
      const output = 'public/' + slug + '/index.html';
      const page = c.generator && !fs.existsSync(path.join(root, output)) ? read(c.generator) : read(output);
      const scripts = [...page.matchAll(/<script\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)];
      if (!scripts.some(([, src]) => {
        const url = new URL(src, 'https://chrisizworski.com/' + slug + '/');
        return url.origin === 'https://chrisizworski.com' && 'public' + url.pathname === c.script;
      })) throw Error('Check script binding ' + slug + ' -> ' + c.script);
    }
  }
}
module.exports = { contracts, closure, verify, impact };
