const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = readFileSync(path.join(root, "public/michigan-cross-country-skiing/index.html"), "utf8");

test("XC guide has no static still-photo treatment", () => {
  assert.doesNotMatch(html, /<img\b/i);
  assert.doesNotMatch(html, /<picture\b/i);
  assert.doesNotMatch(html, /<figure\b/i);
  assert.doesNotMatch(html, /og:image/i);
  assert.doesNotMatch(html, /primaryImageOfPage/i);
  assert.doesNotMatch(html, /upload\.wikimedia\.org/i);
  assert.doesNotMatch(html, /commons\.wikimedia\.org/i);
});

test("XC search authority hands webcam and operator detail to the owning xcski trail profile", () => {
  assert.ok(html.includes('href="https://xcski.chrisizworski.com/trails/forbush/"'));
  assert.ok(html.includes('Forbush Corner Nordic'));
  assert.ok(html.includes('operator or land manager'));
  assert.doesNotMatch(html, /LIVE TRAIL-SIDE VIEW|field-camera\.js|data-field-camera=/);
  assert.doesNotMatch(html, /trilliumtrail\.net\/athwebpic/);
});

test("XC visual cleanup preserves the measured search surface", () => {
  assert.match(html, /<title>Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\/title>/);
  assert.match(html, /<h1>Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\/h1>/);
  assert.ok(html.includes('<link rel="canonical" href="https://chrisizworski.com/michigan-cross-country-skiing/">'));
  assert.ok(html.includes('"numberOfItems":8'));
  assert.match(html, /does not label a trail “open,” “groomed today,” or “excellent” from weather alone/i);
});
