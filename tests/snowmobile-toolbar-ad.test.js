'use strict';
// Snowmobile region planners: an Auto ads unit inside the sticky route toolbar must not stay pinned over the map.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '../public/assets/snowmobile.css'), 'utf8');

test('route toolbar sticks only while it holds no ad, and the ad is never hidden', () => {
  assert.match(css, /\.route-toolbar\{position:sticky;top:0;/, 'ad-free toolbar still sticks');
  const rule = css.match(/\.route-toolbar:has\(([^{]*)\)\{([^}]*)\}/);
  assert.ok(rule, 'toolbar :has() rule for ads present');
  for (const sel of ['.google-auto-placed', 'ins.adsbygoogle', 'iframe[id^="aswift"]']) assert.ok(rule[1].includes(sel), sel);
  assert.equal(rule[2], 'position:static');
  assert.ok(css.indexOf(rule[0]) > css.indexOf('.route-toolbar{position:sticky'), 'rule comes after the sticky rule so it wins');
  assert.doesNotMatch(css, /(?:google-auto-placed|adsbygoogle|aswift)[^{]*\{[^}]*(?:display:\s*none|visibility:\s*hidden|height:\s*0)/, 'ads are never hidden');
});
