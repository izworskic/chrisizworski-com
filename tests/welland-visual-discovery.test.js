import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";

const root = "https://chrisizworski.com";
const canonical = root + "/welland-canal/";
const social = root + "/assets/visual-discovery/welland-canal-social.jpg";
const discover = root + "/assets/visual-discovery/welland-canal-discover.jpg";
const commons = "https://commons.wikimedia.org/wiki/File:Algoberta_heading_into_Welland_Canal_Lock_3.jpeg";
const license = "https://creativecommons.org/licenses/by-sa/4.0/";
const original = "https://upload.wikimedia.org/wikipedia/commons/a/a2/Algoberta_heading_into_Welland_Canal_Lock_3.jpeg";
const html = fs.readFileSync("public/welland-canal/index.html", "utf8");
const head = html.split("</head>")[0];
const values = pattern => [...head.matchAll(pattern)].map(match => match[1]);
const read = path => fs.readFileSync(path, "utf8");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

function jpegDimensions(bytes) {
  assert.equal(bytes[0], 0xff, "JPEG SOI marker");
  assert.equal(bytes[1], 0xd8, "JPEG SOI marker");
  const sof = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) { offset += 1; continue; }
    const marker = bytes[offset + 1];
    offset += 2;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker >= 0xd0 && marker <= 0xd7) continue;
    const length = bytes.readUInt16BE(offset);
    if (sof.has(marker)) {
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      return [width, height];
    }
    offset += length;
  }
  throw new Error("JPEG dimensions not found");
}

test("Welland Canal uses dedicated social preview metadata and large-image indexing", () => {
  assert.deepEqual(values(/<link rel="canonical" href="([^"]+)"/g), [canonical]);
  assert.deepEqual(values(/<meta property="og:image" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta property="og:image:secure_url" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta property="og:image:type" content="([^"]+)"/g), ["image/jpeg"]);
  assert.deepEqual(values(/<meta property="og:image:width" content="([^"]+)"/g), ["1200"]);
  assert.deepEqual(values(/<meta property="og:image:height" content="([^"]+)"/g), ["630"]);
  assert.match(values(/<meta property="og:image:alt" content="([^"]+)"/g)[0], /Algoberta.*Lock 3.*July 25, 2024.*not a live vessel position/);
  assert.deepEqual(values(/<meta name="twitter:card" content="([^"]+)"/g), ["summary_large_image"]);
  assert.deepEqual(values(/<meta name="twitter:image" content="([^"]+)"/g), [social]);
  assert.match(values(/<meta name="twitter:image:alt" content="([^"]+)"/g)[0], /Algoberta.*Lock 3.*July 25, 2024/);
  assert.match(head, /<meta name="robots" content="max-image-preview:large">/);
  assert.equal((head.match(/name="robots"/g) || []).length, 1);
  assert.match(head, /<title>Welland Canal Ship Tracker &amp; Schedule \| Chris Izworski<\/title>/);
  assert.match(head, /<meta name="description" content="Track recently reported Welland Canal ships/);
});

test("Welland JSON-LD links the Discover ImageObject and preserves the canonical Chris Person", () => {
  const scriptOpen = '<script type="application/ld+json">';
  const scriptStart = html.indexOf(scriptOpen);
  const scriptEnd = html.indexOf("</script>", scriptStart);
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, "primary JSON-LD exists");
  const graph = JSON.parse(html.slice(scriptStart + scriptOpen.length, scriptEnd))["@graph"];
  const people = graph.filter(item => item["@type"] === "Person");
  assert.equal(people.length, 1);
  const person = people[0];
  assert.equal(person["@id"], "https://chrisizworski.com/#person");
  assert.equal(person.name, "Chris Izworski");
  const webPage = graph.find(item => item["@type"] === "WebPage");
  assert.equal(webPage.author["@id"], person["@id"]);
  assert.equal(webPage.publisher["@id"], person["@id"]);
  assert.equal(webPage.primaryImageOfPage["@id"], canonical + "#primaryimage");
  const image = graph.find(item => item["@id"] === webPage.primaryImageOfPage["@id"]);
  assert.equal(image["@type"], "ImageObject");
  assert.equal(image.url, discover);
  assert.equal(image.contentUrl, discover);
  assert.equal(image.encodingFormat, "image/jpeg");
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.representativeOfPage, true);
  assert.equal(image.creator, "Dough4872");
  assert.equal(image.creditText, "Photo by Dough4872 via Wikimedia Commons; CC BY-SA 4.0.");
  assert.equal(image.license, license);
  assert.equal(image.acquireLicensePage, commons);
  assert.equal(image.isBasedOn, original);
  assert.equal(image.dateCreated, "2024-07-25");
  assert.match(image.caption, /not live conditions or current vessel positions/i);
});

test("Welland source, derivatives and six thumbnails match the catalog byte and SHA-256 records", () => {
  const catalog = JSON.parse(read("config/visual-discovery.json"));
  const entry = catalog.entries.find(item => item.id === "welland-canal");
  assert.ok(entry, "Welland catalog entry exists");
  assert.equal(entry.canonical, "/welland-canal/");
  assert.equal(entry.status, "approved-source-candidate");
  assert.deepEqual(entry.sourceDimensions, [1600, 900]);
  const source = fs.readFileSync("public/" + entry.source);
  assert.equal(source.length, entry.sourceBytes, "working-master byte count");
  assert.equal(sha256(source), entry.sourceSha256, "working-master SHA-256");
  for (const [role, dimensions] of [["social", [1200, 630]], ["discover", [1200, 675]]]) {
    const spec = entry.outputs[role];
    assert.deepEqual(spec.size, dimensions, role + " declared dimensions");
    const bytes = fs.readFileSync("public" + spec.path);
    assert.equal(bytes.length, spec.bytes, role + " byte count");
    assert.equal(sha256(bytes), spec.sha256, role + " SHA-256");
    assert.deepEqual(jpegDimensions(bytes), dimensions, role + " actual JPEG dimensions");
  }
  const expectedThumbs = {
    social: [[160, 84], [390, 205], [600, 315]],
    discover: [[160, 90], [390, 219], [600, 338]]
  };
  for (const role of ["social", "discover"]) {
    for (const [index, width] of [160, 390, 600].entries()) {
      const path = "docs/visual-discovery-evidence/welland-canal/" + role + "-" + width + ".jpg";
      const bytes = fs.readFileSync(path);
      assert.deepEqual(jpegDimensions(bytes), expectedThumbs[role][index], role + " " + width + "px thumbnail dimensions");
      assert.equal(sha256(bytes), entry.evidence.thumbnailReview.hashes[role][String(width)], role + " " + width + "px thumbnail SHA-256");
    }
  }
  assert.equal(entry.evidence.thumbnailReview.result, "PASS");
  assert.deepEqual(entry.evidence.thumbnailReview.widths, [160, 390, 600]);
  assert.equal(entry.evidence.originalSource.bytes, 3819325);
  assert.equal(entry.evidence.originalSource.sha1, "73ce2e6dd7cbf514d68946dd2120d626ea30d9bb");
  assert.match(entry.evidence.originalSource.sha256, /^[0-9a-f]{64}$/);
  assert.match(entry.rights, /CC BY-SA 4\.0/);
  assert.equal(entry.creator, "Dough4872");
});

test("Welland preserves the live AIS, map, viewing, analytics and Chris identity surfaces", () => {
  for (const id of ["ship-watch", "shoreWatch", "shoreWatchChoices", "shipMap", "vesselList", "locks", "wellandSeason", "welland-lock-sim"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "existing live decision element " + id + " remains");
  }
  for (const script of [
    "/assets/ais-movement.js?v=20261124",
    "/assets/welland-viewing-intelligence.js?v=20261125a",
    "/assets/welland-watch.js?v=20261215",
    "/assets/welland-canal.js?v=20261215-landing-watch",
    "/assets/lock-ship-art.js?v=20261019-ships",
    "/assets/welland-lock-sim.js?v=20261019-ships",
    "/assets/tool-engagement.js",
    "/_vercel/insights/script.js",
    "/_vercel/speed-insights/script.js",
    "/assets/ciz-memory.js",
    "/assets/soo-watchlist-engine.js",
    "/assets/freighter-watch.js"
  ]) assert.ok(html.includes(script), "existing live script remains: " + script);
  assert.ok(html.includes('Built by <a href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a>'));
  assert.match(html, /Photograph dated July 25, 2024; not a live view or current vessel position/);
  assert.ok(html.includes(commons));
  assert.ok(html.includes(license));
  const imageSitemap = read("public/image-sitemap.xml");
  const imageEntries = imageSitemap.split(/(?=<url>)/).filter(block => block.includes("<loc>" + canonical + "</loc>"));
  assert.equal(imageEntries.length, 1, "exactly one Welland image-sitemap entry");
  const imageEntry = imageEntries[0];
  assert.ok(imageEntry, "Welland image-sitemap entry exists");
  assert.ok(imageEntry.includes(social), "image sitemap uses social derivative");
  const sitemap = read("public/sitemap.xml");
  const routeBlock = sitemap.split(/(?=<url>)/).find(block => block.includes("<loc>" + canonical + "</loc>"));
  assert.ok(routeBlock, "canonical sitemap entry exists");
  assert.ok(routeBlock.includes("<lastmod>2026-12-15</lastmod>"), "canonical lastmod matches page update");
  const pageSchema = JSON.parse(html.slice(html.indexOf('<script type="application/ld+json">') + '<script type="application/ld+json">'.length, html.indexOf("</script>", html.indexOf('<script type="application/ld+json">'))));
  const webPage = pageSchema["@graph"].find(item => item["@type"] === "WebPage");
  assert.equal(webPage.dateModified, "2026-12-15");
});
