'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const os = fs.readFileSync(path.join(root, 'docs/PRODUCT_ENGINEERING_OS.md'), 'utf8');
const queue = fs.readFileSync(path.join(root, 'docs/GROWTH_QUEUE.md'), 'utf8');

const PLAYS = ['PROTECT', 'SEASON', 'CTR', 'RANK', 'DEPTH', 'RETURN', 'YIELD', 'EXPAND', 'SETUP'];
const STATUS = ['open', 'claimed', 'blocked', 'shipped', 'won', 'no-effect', 'hurt'];
const rows = queue.split('\n').filter(line => /^\| G-\d{3} \|/.test(line))
  .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));

test('Part A leads the OS and Part B keeps the v1 rules and catalog', () => {
  const partA = os.indexOf('# Part A. Growth OS');
  const partB = os.indexOf('# Part B. Engineering rules');
  assert.ok(partA > 0 && partB > partA, 'Part A before Part B');
  for (const heading of ['## The goal', '## Milestones', '## The weekly loop', '## The eight plays',
    '## Choosing what to work on', '## Season calendar', '## Guards: every fix leaves one',
    '## Data: read it, never commit it', '## Two agents, one queue', '## PR record for growth work'])
    assert.ok(os.slice(partA, partB).includes(heading), heading);
  for (const play of PLAYS.filter(p => p !== 'SETUP')) assert.match(os.slice(partA, partB), new RegExp('\\*\\*' + play + '\\*\\*'), play);
  assert.ok(os.slice(partA, partB).includes('GROWTH_QUEUE.md'));
  // Part B section numbers are read by tests/skill-maturity-registry.test.js.
  assert.ok(os.indexOf('## 5. Skill catalog') > partB && os.indexOf('## 6.') > os.indexOf('## 5. Skill catalog'));
});

test('the OS defers data authorization to AGENTS.md instead of granting its own', () => {
  assert.match(os, /under the authorization rules in AGENTS\.md/);
  assert.doesNotMatch(os, /standing owner authorization/i);
});

test('queue rows are well formed', () => {
  assert.ok(rows.length >= 10, 'queue has rows');
  const ids = rows.map(r => r[0]);
  assert.equal(new Set(ids).size, ids.length, 'unique IDs');
  for (const r of rows) {
    assert.ok(PLAYS.includes(r[1]), r[0] + ' play ' + r[1]);
    const status = r.find(cell => STATUS.includes(cell));
    if (status === 'shipped' || status === 'won' || status === 'no-effect' || status === 'hurt') {
      assert.match(r.join(' '), /#\d{3,5}/, r[0] + ' names its PR');
      if (status === 'shipped') assert.match(r[r.length - 1], /^\d{4}-\d{2}-\d{2}$/, r[0] + ' has a review date');
    }
  }
});

test('the queue never carries private traffic or revenue figures', () => {
  const figure = [
    /\b\d[\d,.]*\s*(impressions?|clicks?|pageviews?|page views|sessions?|users?|visits?)\b/i,
    /\b\d+(\.\d+)?\s*%/,
    /\$\s*\d/,
    /\bRPM\s*(of|at|=|:)?\s*\$?\d/i,
    /\bposition\s*(of|=|:)?\s*\d+\.\d/i,
  ];
  for (const line of queue.split('\n')) {
    if (/^\| G-\d{3} \|/.test(line)) for (const re of figure) assert.doesNotMatch(line, re, line.slice(0, 80));
  }
});

test('growth routing prioritizes sustained contribution without trading away creative quality', () => {
  const selection = os.split('## Choosing what to work on')[1].split('## Season calendar')[0];
  assert.match(selection, /sustained incremental daily revenue/i);
  assert.match(selection, /existing tool/i);
  assert.match(selection, /EVS >=90/);
  assert.match(selection, /each dimension >=85/);
  assert.match(selection, /NOT MEASURED/);
  assert.match(selection, /28-day/);
  assert.doesNotMatch(selection, /largest expected monthly pageview gain/);
  assert.match(os, /\$20 a day/);
  assert.match(queue, /sustained incremental/i);
});
