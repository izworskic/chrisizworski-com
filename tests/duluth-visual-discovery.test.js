import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";

const root = "https://chrisizworski.com";
const canonical = root + "/duluth-canal-park/";
const social = root + "/assets/visual-discovery/duluth-canal-park-social.jpg";
const discover = root + "/assets/visual-discovery/duluth-canal-park-discover.jpg";
const commons = "https://commons.wikimedia.org/wiki/File:USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg";
const original = "https://upload.wikimedia.org/wikipedia/commons/5/58/USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg";
const license = "https://www.law.cornell.edu/uscode/text/17/105";
const html = fs.readFileSync("public/duluth-canal-park/index.html", "utf8");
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

test("Duluth Canal Park uses a dedicated social image and large-image indexing", () => {
  assert.deepEqual(values(/<link rel="canonical" href="([^"]+)"/g), [canonical]);
  assert.deepEqual(values(/<meta property="og:image" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta property="og:image:secure_url" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta property="og:image:type" content="([^"]+)"/g), ["image/jpeg"]);
  assert.deepEqual(values(/<meta property="og:image:width" content="([^"]+)"/g), ["1200"]);
  assert.deepEqual(values(/<meta property="og:image:height" content="([^"]+)"/g), ["630"]);
  assert.match(values(/<meta property="og:image:alt" content="([^"]+)"/g)[0], /Archival photograph.*Edgar B\. Speer.*Aerial Lift Bridge.*date unknown.*not current conditions or live vessel positions/i);
  assert.deepEqual(values(/<meta name="twitter:card" content="([^"]+)"/g), ["summary_large_image"]);
  assert.deepEqual(values(/<meta name="twitter:image" content="([^"]+)"/g), [social]);
  assert.match(values(/<meta name="twitter:image:alt" content="([^"]+)"/g)[0], /Archival photograph.*Edgar B\. Speer.*date unknown.*not current conditions or live vessel positions/i);
  assert.match(head, /<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">/);
  assert.equal((head.match(/name="robots"/g) || []).length, 1);
  assert.match(head, /<meta property="og:title" content="Duluth Ship Schedule Today, Live Cams & Map">/);
  assert.match(head, /<meta name="twitter:title" content="Duluth Ship Schedule Today, Live Cams & Map">/);
  assert.doesNotMatch(head, /api\/duluth-social-card/);
});

test("Duluth JSON-LD separates the Discover ImageObject and retains the canonical Chris Person", () => {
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
  const webPage = graph.find(item => item["@type"] === "WebPage" && item["@id"] === canonical);
  const app = graph.find(item => item["@type"] === "WebApplication" && item["@id"] === canonical + "#app");
  assert.equal(webPage.author["@id"], person["@id"]);
  assert.equal(webPage.publisher["@id"], person["@id"]);
  assert.equal(webPage.primaryImageOfPage["@id"], canonical + "#primaryimage");
  assert.equal(webPage.image["@id"], canonical + "#primaryimage");
  assert.equal(app.image["@id"], canonical + "#primaryimage");
  assert.equal(webPage.dateModified, "2026-12-11");
  const image = graph.find(item => item["@id"] === webPage.primaryImageOfPage["@id"]);
  assert.equal(image["@type"], "ImageObject");
  assert.equal(image.url, discover);
  assert.equal(image.contentUrl, discover);
  assert.equal(image.encodingFormat, "image/jpeg");
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.representativeOfPage, true);
  assert.equal(image.creator, "U.S. Army Corps of Engineers (photographer unknown)");
  assert.equal(image.creditText, "U.S. EPA Great Lakes National Program Office (GLNPO) image collection; source credits the U.S. Army Corps of Engineers, photographer unknown. Public domain.");
  assert.equal(image.license, license);
  assert.equal(image.acquireLicensePage, commons);
  assert.equal(image.isBasedOn, original);
  assert.equal(image.copyrightNotice, "Public domain; credit the U.S. EPA Great Lakes National Program Office image collection.");
  assert.match(image.caption, /Edgar B\. Speer.*capture date unknown.*does not show current conditions or live vessel positions/i);
  assert.match(image.description, /not a current harbor condition or live vessel position/i);
  assert.equal(image.dateCreated, undefined, "unknown capture date is not invented");
});

test("Duluth source, derivatives and six thumbnails match catalog byte and SHA-256 records", () => {
  const catalog = JSON.parse(read("config/visual-discovery.json"));
  const entry = catalog.entries.find(item => item.id === "duluth-canal-park");
  assert.ok(entry, "Duluth catalog entry exists");
  assert.equal(entry.canonical, "/duluth-canal-park/");
  assert.equal(entry.status, "approved-source-candidate");
  assert.deepEqual(entry.sourceDimensions, [1600, 900]);
  assert.equal(entry.source, "assets/visual-discovery/duluth-canal-park-source.webp");
  const source = fs.readFileSync("public/" + entry.source);
  assert.equal(source.length, entry.sourceBytes, "working-master byte count");
  assert.equal(sha256(source), entry.sourceSha256, "working-master SHA-256");
  assert.equal(entry.sourceBytes, 158734);
  assert.equal(entry.sourceSha256, "956790c9b62d53829ad319cbd228807395777cdb44aa9dcfa759e83ea25a7429");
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
      const path = "docs/visual-discovery-evidence/duluth-canal-park/" + role + "-" + width + ".jpg";
      const bytes = fs.readFileSync(path);
      assert.deepEqual(jpegDimensions(bytes), expectedThumbs[role][index], role + " " + width + "px thumbnail dimensions");
      assert.equal(sha256(bytes), entry.evidence.thumbnailReview.hashes[role][String(width)], role + " " + width + "px thumbnail SHA-256");
    }
  }
  assert.deepEqual(jpegDimensions(fs.readFileSync("docs/visual-discovery-evidence/duluth-canal-park/contact-sheet.jpg")), [1214, 788]);
  assert.equal(entry.evidence.thumbnailReview.result, "PASS");
  assert.deepEqual(entry.evidence.thumbnailReview.widths, [160, 390, 600]);
  assert.equal(entry.evidence.originalSource.bytes, 933630);
  assert.equal(entry.evidence.originalSource.sha1, "57b1e74df815dbec0e600b8bf622dadb338dccca");
  assert.equal(entry.evidence.originalSource.sha256, "e4b80d41f7282ebca919cfab2e1c6e04e1ab32a04c435df9f705f444651b9a8c");
  assert.deepEqual(entry.evidence.originalSource.dimensions, [2860, 1912]);
  assert.equal(entry.evidence.originalSource.format, "image/jpeg");
  assert.match(entry.evidence.originalByteVerification, /Wikimedia imageinfo byte count and SHA-1 matched/i);
  assert.match(entry.evidence.subjectVerification, /Edgar B\. Speer.*Aerial Lift Bridge/i);
  assert.match(entry.rights, /Public domain.*EPA Great Lakes National Program Office.*credit/i);
  assert.equal(entry.creator, "U.S. Army Corps of Engineers (photographer unknown)");
  assert.match(entry.creditText, /U\.S\. EPA Great Lakes National Program Office/);
  assert.match(entry.date, /image date is unknown/i);
  assert.deepEqual(entry.evidence.workingMaster.crop, [0, 100, 2860, 1709]);
  assert.equal(entry.evidence.sourceInspectionRun.result, "success");
  assert.equal(entry.evidence.renderRun.result, "success");
  assert.equal(entry.evidence.publication, "not approved");
  assert.equal(entry.evidence.ownerPreviewInspection, "pending");
  assert.equal(entry.evidence.productionVerification, "PENDING");
});

test("Duluth retains its live AIS, map, camera and Chris identity surfaces", () => {
  for (const id of ["liveDot", "published-arrivals", "duluthVesselMap", "cameraMonitor", "anticipatedShips", "where-watch"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "existing live decision element " + id + " remains");
  }
  for (const script of [
    "/assets/duluth-camera-network.js?v=20260925-direct4",
    "/assets/seaway-vessel-icons.js?v=20261108a",
    "/assets/ais-movement.js",
    "/assets/soo-changing-conditions.js?v=20261125-shared1",
    "/assets/duluth-changing-conditions.js?v=20261125a",
    "/assets/duluth-canal.js?v=20261125-changes2",
    "/assets/tool-engagement.js"
  ]) assert.ok(html.includes(script), "existing live script remains: " + script);
  assert.ok(html.includes('Built by <a href="/chris-izworski/">Chris Izworski</a>'));
  assert.match(html, /<img src="\/assets\/visual-discovery\/duluth-canal-park-source\.webp"/);
  assert.match(html, /Edgar B\. Speer passes beneath Duluth's Aerial Lift Bridge/);
  assert.match(html, /U\.S\. EPA Great Lakes National Program Office image collection/);
  assert.match(html, /It does not show current conditions or live vessel positions/);
  assert.ok(html.includes(commons));
  assert.ok(html.includes(license));
  const imageSitemap = read("public/image-sitemap.xml");
  const imageEntries = imageSitemap.split(/(?=<url>)/).filter(block => block.includes("<loc>" + canonical + "</loc>"));
  assert.equal(imageEntries.length, 1, "exactly one Duluth image-sitemap entry");
  const imageEntry = imageEntries[0];
  assert.ok(imageEntry.includes(social), "image sitemap uses social derivative");
  assert.match(imageEntry, /does not show current conditions or live vessel positions/i);
  const sitemap = read("public/sitemap.xml");
  const routeBlock = sitemap.split(/(?=<url>)/).find(block => block.includes("<loc>" + canonical + "</loc>"));
  assert.ok(routeBlock, "canonical sitemap entry exists");
  assert.ok(routeBlock.includes("<lastmod>2026-12-11</lastmod>"), "canonical lastmod matches page update");
  const apiCard = read("api/duluth-social-card.js");
  assert.match(apiCard, /X-Robots-Tag', 'noindex, nofollow/);
  assert.doesNotMatch(head, /api\/duluth-social-card/);
});
