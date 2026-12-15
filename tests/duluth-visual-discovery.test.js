"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const root = path.join(__dirname, "..");
const canonical = "https://chrisizworski.com/duluth-canal-park/";
const social = "https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-social.jpg";
const discover = "https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-discover.jpg";
const original = "https://upload.wikimedia.org/wikipedia/commons/5/58/USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg";
const commons = "https://commons.wikimedia.org/wiki/File:USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg";
const license = "https://www.law.cornell.edu/uscode/text/17/105";
const read = (relative) => fs.readFileSync(path.join(root, relative));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const html = read("public/duluth-canal-park/index.html").toString("utf8");
const head = html.split("</head>")[0];

function metaValues(pattern) {
  return [...head.matchAll(pattern)].map((match) => match[1]);
}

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

test("Duluth uses the dedicated social derivative and allows large image previews", () => {
  assert.deepEqual(metaValues(/<link rel="canonical" href="([^"]+)"/g), [canonical]);
  assert.deepEqual(metaValues(/<meta property="og:image" content="([^"]+)"/g), [social]);
  assert.deepEqual(metaValues(/<meta property="og:image:secure_url" content="([^"]+)"/g), [social]);
  assert.deepEqual(metaValues(/<meta property="og:image:type" content="([^"]+)"/g), ["image/jpeg"]);
  assert.deepEqual(metaValues(/<meta property="og:image:width" content="([^"]+)"/g), ["1200"]);
  assert.deepEqual(metaValues(/<meta property="og:image:height" content="([^"]+)"/g), ["630"]);
  assert.deepEqual(metaValues(/<meta name="twitter:card" content="([^"]+)"/g), ["summary_large_image"]);
  assert.deepEqual(metaValues(/<meta name="twitter:image" content="([^"]+)"/g), [social]);
  assert.match(metaValues(/<meta property="og:image:alt" content="([^"]+)"/g)[0], /Edgar B\. Speer.*capture date unknown.*not current conditions or live vessel positions/i);
  assert.match(metaValues(/<meta name="twitter:image:alt" content="([^"]+)"/g)[0], /Edgar B\. Speer.*capture date unknown/i);
  assert.match(head, /<meta name="robots" content="[^"]*max-image-preview:large/);
  assert.equal((head.match(/<meta name="robots"/g) || []).length, 1);
  assert.doesNotMatch(html, /api\/duluth-social-card/);
});

test("Duluth JSON-LD binds the Discover ImageObject to the canonical Chris Person", () => {
  const embedded = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(embedded, "primary JSON-LD exists");
  const graph = JSON.parse(embedded[1])["@graph"];
  const people = graph.filter((item) => item["@type"] === "Person");
  assert.equal(people.length, 1);
  const person = people[0];
  assert.equal(person["@id"], "https://chrisizworski.com/#person");
  assert.equal(person.name, "Chris Izworski");

  const page = graph.find((item) => item["@type"] === "WebPage" && item["@id"] === canonical);
  const app = graph.find((item) => item["@type"] === "WebApplication" && item["@id"] === canonical + "#app");
  const image = graph.find((item) => item["@type"] === "ImageObject" && item["@id"] === canonical + "#primaryimage");
  assert.ok(page && app && image);
  assert.equal(page.author["@id"], person["@id"]);
  assert.equal(page.publisher["@id"], person["@id"]);
  assert.equal(page.primaryImageOfPage["@id"], image["@id"]);
  assert.equal(page.image["@id"], image["@id"]);
  assert.equal(page.dateModified, "2026-12-11");
  assert.equal(app.image["@id"], image["@id"]);
  assert.equal(image.url, discover);
  assert.equal(image.contentUrl, discover);
  assert.equal(image.encodingFormat, "image/jpeg");
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.representativeOfPage, true);
  assert.equal(image.creator, "U.S. Army Corps of Engineers (photographer unknown)");
  assert.match(image.creditText, /U\.S\. EPA Great Lakes National Program Office/);
  assert.match(image.creditText, /photographer unknown/);
  assert.equal(image.license, license);
  assert.equal(image.acquireLicensePage, commons);
  assert.equal(image.isBasedOn, original);
  assert.match(image.copyrightNotice, /public domain.*credit.*EPA/i);
  assert.match(image.caption, /capture date unknown/i);
  assert.match(image.caption, /does not show current conditions or live vessel positions/i);
  assert.equal(image.dateCreated, undefined, "unknown capture date is not invented");
});

test("Duluth visibly credits the archival photograph and Chris attribution", () => {
  const figure = html.match(/<figure class="visual">[\s\S]*?<\/figure>/)?.[0];
  assert.ok(figure, "visible archival photograph figure exists");
  assert.match(figure, /src="\/assets\/visual-discovery\/duluth-canal-park-source\.webp"/);
  assert.match(figure, /capture date unknown/i);
  assert.match(figure, /It does not show current conditions or live vessel positions/);
  assert.match(figure, /USEPA_GL_collection_148_DuluthAerialLiftBridge\.jpg/);
  assert.match(figure, /U\.S\. EPA Great Lakes National Program Office/);
  assert.match(figure, /U\.S\. Army Corps of Engineers, photographer unknown/);
  assert.match(figure, /Public domain/);
  assert.doesNotMatch(figure, /January 24, 2008|2008-01-24/, "upload date is not treated as capture date");
  assert.match(html, /Built by <a href="\/chris-izworski\/">Chris Izworski<\/a>/);
});

test("working master, both derivatives and six thumbnail files match catalog byte and hash records", () => {
  const catalog = JSON.parse(read("config/visual-discovery.json").toString("utf8"));
  const entry = catalog.entries.find((item) => item.id === "duluth-canal-park");
  assert.ok(entry, "Duluth catalog entry exists");
  assert.equal(entry.canonical, "/duluth-canal-park/");
  assert.equal(entry.status, "approved-source-candidate");
  assert.deepEqual(entry.sourceDimensions, [1600, 900]);
  assert.deepEqual(entry.evidence.workingMaster.crop, [40, 111, 2860, 1697]);
  assert.deepEqual(entry.evidence.scanEdgeInspection.sourcePixelBand, [0, 0, 40, 1912]);
  assert.equal(entry.evidence.scanEdgeInspection.removedFromWorkingCrop, true);
  assert.ok(entry.evidence.scanEdgeInspection.edgeMeanRGB[2] > entry.evidence.scanEdgeInspection.adjacentPhotoMeanRGB[2]);

  const source = read(path.join("public", entry.source));
  assert.equal(source.length, entry.sourceBytes, "working-master byte count");
  assert.equal(sha256(source), entry.sourceSha256, "working-master SHA-256");

  for (const [role, dimensions] of [["social", [1200, 630]], ["discover", [1200, 675]]]) {
    const spec = entry.outputs[role];
    assert.deepEqual(spec.size, dimensions, role + " declared dimensions");
    const bytes = read(path.join("public", spec.path.replace(/^\/+/, "")));
    assert.equal(bytes.length, spec.bytes, role + " byte count");
    assert.equal(sha256(bytes), spec.sha256, role + " SHA-256");
    assert.deepEqual(jpegDimensions(bytes), dimensions, role + " actual JPEG dimensions");

    for (const width of [160, 390, 600]) {
      const thumbPath = "docs/visual-discovery-evidence/duluth-canal-park/" + role + "-" + width + ".jpg";
      const thumb = read(thumbPath);
      const expected = entry.evidence.thumbnailReview.results[role][String(width)];
      assert.deepEqual(jpegDimensions(thumb), [expected[0], expected[1]], role + " " + width + " px dimensions");
      assert.equal(thumb.length, expected[2], role + " " + width + " px byte count");
      assert.equal(sha256(thumb), entry.evidence.thumbnailReview.hashes[role][String(width)], role + " " + width + " px SHA-256");
    }
  }
  assert.equal(entry.evidence.thumbnailReview.result, "PASS");
  assert.ok(fs.existsSync(path.join(root, "docs/visual-discovery-evidence/duluth-canal-park/contact-sheet.jpg")));
});

test("Duluth image sitemap and content sitemap agree while the live data layer remains wired", () => {
  const imageSitemap = read("public/image-sitemap.xml").toString("utf8");
  const imageEntries = [...imageSitemap.matchAll(/<url>\s*<loc>https:\/\/chrisizworski\.com\/duluth-canal-park\/<\/loc>[\s\S]*?<\/url>/g)];
  assert.equal(imageEntries.length, 1);
  assert.match(imageEntries[0][0], /<image:loc>https:\/\/chrisizworski\.com\/assets\/visual-discovery\/duluth-canal-park-social\.jpg<\/image:loc>/);
  assert.match(imageEntries[0][0], /capture date unknown/i);
  assert.match(imageEntries[0][0], /not show current conditions or live vessel positions/i);

  const sitemap = read("public/sitemap.xml").toString("utf8");
  const entries = [...sitemap.matchAll(/<url>\s*<loc>https:\/\/chrisizworski\.com\/duluth-canal-park\/<\/loc>[\s\S]*?<\/url>/g)];
  assert.equal(entries.length, 1);
  assert.match(entries[0][0], /<lastmod>2026-12-11<\/lastmod>/);

  for (const required of [
    'id="duluthVesselMap"',
    'id="cameraMonitor"',
    'id="published-arrivals"',
    'src="/assets/duluth-camera-network.js',
    'src="/assets/ais-movement.js"',
    'src="/assets/duluth-changing-conditions.js',
    'src="/assets/duluth-canal.js'
  ]) assert.ok(html.includes(required), "existing Duluth live layer retains " + required);

  assert.equal(fs.existsSync(path.join(root, ".github/workflows/render-duluth-visual-discovery.yml")), false, "temporary renderer workflow is absent");
});
