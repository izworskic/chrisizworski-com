const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "public/michigan-cross-country-skiing/index.html"), "utf8");
const sitemap = fs.readFileSync(path.join(root, "public/sitemap-winter.xml"), "utf8");
const expected = [
  ["Huron Meadows Metropark", "https://xcski.chrisizworski.com/trails/huronmeadows/"],
  ["Forbush Corner Nordic", "https://xcski.chrisizworski.com/trails/forbush/"],
  ["Vasa Pathway", "https://xcski.chrisizworski.com/trails/vasa/"],
  ["Tisdale Triangle Pathway", "https://xcski.chrisizworski.com/trails/tisdale/"],
  ["Cadillac Pathway", "https://xcski.chrisizworski.com/trails/cadillacpath/"],
  ["Wildwood Hills Pathway", "https://xcski.chrisizworski.com/trails/wildwood/"],
  ["Blueberry Ridge Pathway", "https://xcski.chrisizworski.com/regions/central-upper-peninsula/"],
  ["Algonquin Pathway", "https://xcski.chrisizworski.com/trails/algonquin/"]
];
test("query-first title and H1 remain exact", () => {
  assert.match(html, /<title>Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\\/title>/);
  assert.match(html, /<h1 id="page-title">Michigan Cross-Country Skiing: Trails &amp; Live Conditions<\\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\\/\\/chrisizworski\\.com\\/michigan-cross-country-skiing\\/">/);
});
test("main page has one summary and routes detailed decisions into xcski", () => {
  assert.match(html, /id="xc-weekend-summary"/);
  assert.match(html, /CAUTION: verify the operator before you drive/);
  assert.match(html, /id="open-xcski" href="https:\\/\\/xcski\\.chrisizworski\\.com\\//);
  assert.doesNotMatch(html, /id="xc-weekend-planner"|michigan-xc-weekend\\.js|class="trail-grid"/);
  assert.doesNotMatch(html, /id="xc-verdict-announcement"|id="xc-match-list"/);
});
test("all eight shortlist items route to their corresponding xcski records or region", () => {
  const links = Array.from(html.matchAll(/<a class="shortlist-link" href="([^"]+)"[^>]*>([^<]+)/g));
  assert.equal(links.length, 8);
  expected.forEach(([name, url], index) => {
    assert.equal(links[index][1], url);
    assert.equal(links[index][2].trim(), name);
    assert.ok(url.startsWith("https://xcski.chrisizworski.com/"));
  });
});
test("observed snowfall and modeled forecast are explicitly separate", () => {
  assert.match(html, /Observed snowfall/);
  assert.match(html, /Dated NWS reports/);
  assert.match(html, /Weekend forecast · modeled/);
  assert.match(html, /Open-Meteo provides modeled snow and weather/);
  assert.match(html, /do not prove a trail is open, groomed, or suitable/);
});
test("canonical Person entity and discreet linked attribution remain", () => {
  assert.match(html, /"@id":"https:\\/\\/chrisizworski\\.com\\/#person"/);
  assert.match(html, /Built by <a href="https:\\/\\/chrisizworski\\.com\\/#person">Chris Izworski<\\/a>/);
  assert.match(html, /"dateModified":"2026-12-11"/);
});
test("winter sitemap lastmod is truthful for the modified search page", () => {
  const entry = sitemap.match(/<url>[\\s\\S]*?<loc>https:\\/\\/chrisizworski\\.com\\/michigan-cross-country-skiing\\/<\\/loc>[\\s\\S]*?<\\/url>/);
  assert.ok(entry, "cross-country page must remain in the winter sitemap");
  assert.match(entry[0], /<lastmod>2026-12-11<\\/lastmod>/);
});
