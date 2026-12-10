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
  assert.ok(widget.CROSSING_CATALOG.length >= 9);
  assert.ok(widget.getCatalogEntry('i70-mountain-corridor'));
  assert.ok(widget.getCatalogEntry('bay-area-bridge-tolls'));
  assert.ok(widget.getCatalogEntry('golden-gate-bridge-tolls'));
  assert.ok(widget.getCatalogEntry('lake-pontchartrain-causeway'));
});

test('Shared saved crossings widget is wired cleanly across 4 crossing pages with data-no-ads', () => {
  const pages = [
    ['public/i70-mountain-corridor/index.html', 'i70-mountain-corridor', '<title>I-70 Mountain Corridor: Eisenhower Tunnel &amp; Vail Pass</title>'],
    ['public/bay-area-bridge-tolls/index.html', 'bay-area-bridge-tolls', '<title>SF Bay Area Bridge Tolls 2026: Bay Bridge &amp; All 7 Spans</title>'],
    ['public/golden-gate-bridge-tolls/index.html', 'golden-gate-bridge-tolls', '<title>Golden Gate Bridge Toll Calculator 2026 &amp; Fog Status</title>'],
    ['public/lake-pontchartrain-causeway/index.html', 'lake-pontchartrain-causeway', '<title>Lake Pontchartrain Causeway Status, Fog &amp; Tolls</title>'],
  ];
  for (const [rel, id, expectedTitle] of pages) {
    const html = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(html.includes(expectedTitle), `${rel} preserved title`);
    assert.ok(html.includes(`data-crossing-bookmarks data-crossing-id="${id}" data-no-ads`), `${rel} has crossing bookmarks container`);
    assert.ok(html.includes('/assets/ciz-memory.js'), `${rel} loads ciz-memory.js`);
    assert.ok(html.includes('/assets/crossing-bookmarks-widget.js'), `${rel} loads crossing-bookmarks-widget.js`);
  }
});
