'use strict';
// Snow Totals: an Auto ads unit placed inside the sticky header must not stay pinned over the tool.
// Dec 7 2026: a "Discover more" unit inside .site-header made it 496px of an 844px phone screen while scrolling.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '../public/assets/michigan-snow-totals.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../public/michigan-snow-totals/index.html'), 'utf8');

test('header sticks only while it holds no ad, and the ad is never hidden', () => {
  assert.match(css, /\.site-header\{position:sticky;top:0;/, 'nav-only header still sticks');
  const rule = css.match(/\.site-header:has\(([^)]*(?:\([^)]*\))?[^)]*)\)\{([^}]*)\}/);
  assert.ok(rule, 'header :has() rule for ads present');
  for (const sel of ['.google-auto-placed', 'ins.adsbygoogle', 'iframe[id^="aswift"]']) assert.ok(rule[1].includes(sel), sel);
  assert.equal(rule[2], 'position:static');
  assert.ok(css.indexOf(rule[0]) > css.indexOf('.site-header{position:sticky'), 'rule comes after the sticky rule so it wins');
  assert.doesNotMatch(css, /(?:google-auto-placed|adsbygoogle|aswift)[^{]*\{[^}]*(?:display:\s*none|visibility:\s*hidden|height:\s*0)/, 'ads are never hidden');
  assert.match(html, /michigan-snow-totals\.css\?v=20261207-header1/, 'cache-busted stylesheet');
});
