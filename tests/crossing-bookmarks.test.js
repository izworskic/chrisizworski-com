'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const widget = require(path.join(root, 'public/assets/crossing-bookmarks-widget.js'));
const CizMemory = require(path.join(root, 'public/assets/ciz-memory.js'));

test('Crossing bookmarks widget catalog & CizMemory key satisfy repo rules', () => {
  assert.match(widget.STORAGE_KEY, CizMemory.KEY_RE);
  assert.equal(widget.CROSSING_CATALOG.length, 27);
  for (const item of widget.CROSSING_CATALOG) {
    assert.ok(widget.getCatalogEntry(item.id));
  }
});

test('Shared saved crossings widget is wired cleanly across all 11 crossing pages with data-no-ads', () => {
  const pages = [
    ['public/i70-mountain-corridor/index.html', 'i70-mountain-corridor', '<title>I-70 Mountain Corridor: Eisenhower Tunnel &amp; Vail Pass</title>'],
    ['public/bay-area-bridge-tolls/index.html', 'bay-area-bridge-tolls', '<title>SF Bay Area Bridge Tolls 2026: Bay Bridge &amp; All 7 Spans</title>'],
    ['public/golden-gate-bridge-tolls/index.html', 'golden-gate-bridge-tolls', '<title>Golden Gate Bridge Toll Calculator 2026 &amp; Fog Status</title>'],
    ['public/lake-pontchartrain-causeway/index.html', 'lake-pontchartrain-causeway', '<title>Lake Pontchartrain Causeway Status, Fog &amp; Tolls</title>'],
    ['public/florida-sunpass-tolls/index.html', 'florida-sunpass-tolls', '<title>Florida SunPass vs Toll-By-Plate Calculator (2026)</title>'],
    ['public/texas-toll-tag-calculator/index.html', 'texas-toll-tag-calculator', '<title>Texas Toll Tag Calculator: TxTag to EZ TAG &amp; NTTA</title>'],
    ['public/pennsylvania-turnpike-tolls/index.html', 'pennsylvania-turnpike-tolls', '<title>PA Turnpike Toll Calculator 2026: E-ZPass vs Toll By Plate</title>'],
    ['public/nj-turnpike-parkway-tolls/index.html', 'nj-turnpike-parkway-tolls', '<title>NJ Turnpike &amp; Garden State Parkway Toll Calculator 2026</title>'],
    ['public/ohio-indiana-turnpike-tolls/index.html', 'ohio-indiana-turnpike-tolls', '<title>Ohio Turnpike &amp; Indiana Toll Road Calculator (2026)</title>'],
    ['public/illinois-ipass-toll-calculator/index.html', 'illinois-ipass-toll-calculator', '<title>Illinois Tollway I-PASS &amp; Chicago Skyway Toll 2026</title>'],
    ['public/snoqualmie-pass-i90-conditions/index.html', 'snoqualmie-pass-i90-conditions', '<title>Snoqualmie Pass (I-90) &amp; Stevens Pass Chain Rules</title>'],
    ['public/donner-pass-i80-conditions/index.html', 'donner-pass-i80-conditions', '<title>I-80 Donner Pass &amp; Tahoe Chain Control (R1, R2, R3)</title>'],
    ['public/chesapeake-bay-bridge-maryland/index.html', 'chesapeake-bay-bridge-maryland', '<title>Chesapeake Bay Bridge Status: Open, Wind &amp; Tolls (MD)</title>'],
    ['public/chesapeake-bay-bridge-tunnel/index.html', 'chesapeake-bay-bridge-tunnel', '<title>CBBT Status &amp; Wind Restrictions Today | Chris Izworski</title>'],
    ['public/sunshine-skyway-bridge/index.html', 'sunshine-skyway-bridge', '<title>Sunshine Skyway Bridge Status Today: Open, Traffic &amp; Cam</title>'],
    ['public/mackinac-bridge-tolls/index.html', 'mackinac-bridge-tolls', '<title>Mackinac Bridge Toll Calculator: How to Pay | Chris Izworski</title>'],
    ['public/nyc-crossing/index.html', 'nyc-crossing', '<title>NYC Tolls &amp; Congestion Pricing Calculator | Chris Izworski</title>'],
    ['public/ny-thruway-tolls/index.html', 'ny-thruway-tolls', '<title>NY Thruway &amp; Mario Cuomo Bridge Toll Calculator 2026</title>'],
    ['public/mass-pike-tolls/index.html', 'mass-pike-tolls', '<title>Mass Pike (I-90) &amp; Boston Tunnel Toll Calculator 2026</title>'],
    ['public/delaware-i95-tolls/index.html', 'delaware-i95-tolls', '<title>Delaware I-95, Route 1 &amp; Memorial Bridge Tolls 2026</title>'],
    ['public/virginia-express-lanes-tolls/index.html', 'virginia-express-lanes-tolls', '<title>Virginia E-ZPass Flex, I-95/I-66 &amp; Dulles Tolls 2026</title>'],
    ['public/georgia-nc-toll-calculator/index.html', 'georgia-nc-toll-calculator', '<title>Georgia Peach Pass &amp; NC Quick Pass Toll Guide 2026</title>'],
    ['public/kansas-oklahoma-colorado-tolls/index.html', 'kansas-oklahoma-colorado-tolls', '<title>K-TAG, Oklahoma PIKEPASS &amp; Colorado E-470 Tolls 2026</title>'],
    ['public/socal-fastrak-toll-calculator/index.html', 'socal-fastrak-toll-calculator', '<title>SoCal FasTrak: The Toll Roads &amp; 91 Express Tolls 2026</title>'],
    ['public/washington-good-to-go-tolls/index.html', 'washington-good-to-go-tolls', '<title>WA Good To Go! Tolls: SR-520, Tacoma Narrows &amp; I-405</title>'],
    ['public/new-england-i95-tolls/index.html', 'new-england-i95-tolls', '<title>Maine &amp; New Hampshire Turnpike I-95 Toll Calc 2026</title>'],
    ['public/oregon-i5-mountain-passes/index.html', 'oregon-i5-mountain-passes', '<title>Siskiyou Pass (I-5) &amp; Mt. Hood Chain Rules &amp; Weather</title>'],
  ];
  for (const [rel, id, expectedTitle] of pages) {
    const html = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(html.includes(expectedTitle), `${rel} preserved title`);
    assert.ok(html.includes(`data-crossing-bookmarks data-crossing-id="${id}" data-no-ads`), `${rel} has crossing bookmarks container`);
    assert.ok(html.includes('/assets/ciz-memory.js'), `${rel} loads ciz-memory.js`);
    assert.ok(html.includes('/assets/crossing-bookmarks-widget.js'), `${rel} loads crossing-bookmarks-widget.js`);
  }
});
