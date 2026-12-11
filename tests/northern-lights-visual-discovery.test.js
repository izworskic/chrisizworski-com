import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";

const root = "https://chrisizworski.com";
const canonical = root + "/northern-lights-michigan/";
const social = root + "/assets/visual-discovery/northern-lights-michigan-social.jpg";
const discover = root + "/assets/visual-discovery/northern-lights-michigan-discover.jpg";
const commons = "https://commons.wikimedia.org/wiki/File:Night_landscape_northern_lights_scenic_aurora_borealis.jpg";
const creator = "Primmer, Rich and Rose, U.S. Fish & Wildlife Service";
const creditText = "Photo by Primmer, Rich and Rose, U.S. Fish & Wildlife Service; source: Public Domain Images via Wikimedia Commons.";
const alt = "A broad green aurora with pale magenta edges arcs across a starry night sky above a dark, snow-covered horizon. Archival photograph; not a current Michigan sky observation or tonight's forecast.";
const html = fs.readFileSync("public/northern-lights-michigan/index.html", "utf8");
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

test("Northern Lights uses a dedicated social image and large-image preview metadata", () => {
  assert.deepEqual(values(/<link rel="canonical" href="([^"]+)"/g), [canonical]);
  assert.deepEqual(values(/<meta property="og:image" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta property="og:image:secure_url" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta property="og:image:type" content="([^"]+)"/g), ["image/jpeg"]);
  assert.deepEqual(values(/<meta property="og:image:width" content="([^"]+)"/g), ["1200"]);
  assert.deepEqual(values(/<meta property="og:image:height" content="([^"]+)"/g), ["630"]);
  assert.deepEqual(values(/<meta property="og:image:alt" content="([^"]+)"/g), [alt]);
  assert.deepEqual(values(/<meta name="twitter:card" content="([^"]+)"/g), ["summary_large_image"]);
  assert.deepEqual(values(/<meta name="twitter:image" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta name="twitter:image:alt" content="([^"]+)"/g), [alt]);
  assert.match(head, /<meta name="robots" content="max-image-preview:large">/);
  assert.equal((head.match(/name="robots"/g) || []).length, 1);
  assert.match(values(/<meta property="og:description" content="([^"]+)"/g)[0], /Preview photo is archival, not tonight's sky/);
  assert.match(values(/<meta name="twitter:description" content="([^"]+)"/g)[0], /Preview photo is archival, not tonight's sky/);
  assert.doesNotMatch(head, /og-image\.png/);
  assert.match(head, /<title>Northern Lights Michigan Tonight: Verdict \| Chris Izworski<\/title>/);
  assert.match(head, /<meta name="description" content="Northern lights Michigan tonight:/);
});

test("Northern Lights JSON-LD points primaryImageOfPage to the Discover ImageObject and preserves Chris identity", () => {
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
  assert.equal(webPage.primaryImageOfPage["@id"], canonical + "#primaryimage");
  const image = graph.find(item => item["@id"] === webPage.primaryImageOfPage["@id"]);
  assert.equal(image["@type"], "ImageObject");
  assert.equal(image.url, discover);
  assert.equal(image.contentUrl, discover);
  assert.equal(image.encodingFormat, "image/jpeg");
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.representativeOfPage, true);
  assert.equal(image.creator, creator);
  assert.equal(image.creditText, creditText);
  assert.match(image.copyrightNotice, /Public domain/);
  assert.equal(image.isBasedOn, commons);
  assert.equal(image.acquireLicensePage, commons);
  assert.match(image.caption, /not a current Michigan sky observation or tonight's forecast/i);
  assert.match(image.description, /exact location and capture date are not provided/i);
  assert.equal(image.dateCreated, undefined, "do not invent a historical photo capture date");
});

test("Northern Lights source and both derivatives match the catalog byte and SHA-256 integrity record", () => {
  const catalog = JSON.parse(read("config/visual-discovery.json"));
  const entry = catalog.entries.find(item => item.id === "northern-lights-michigan");
  assert.ok(entry, "Northern Lights catalog entry exists");
  assert.equal(entry.canonical, "/northern-lights-michigan/");
  assert.equal(entry.status, "approved-source-candidate");
  assert.deepEqual(entry.sourceDimensions, [1600, 900]);
  const source = fs.readFileSync("public/" + entry.source);
  assert.equal(source.length, entry.sourceBytes, "working master byte count");
  assert.equal(sha256(source), entry.sourceSha256, "working master SHA-256");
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
      const bytes = fs.readFileSync(`docs/visual-discovery-evidence/northern-lights-michigan/${role}-${width}.jpg`);
      assert.deepEqual(jpegDimensions(bytes), expectedThumbs[role][index], `${role} ${width}px thumbnail dimensions`);
    }
  }
  assert.equal(entry.evidence.thumbnailReview.result, "PASS");
  assert.deepEqual(entry.evidence.thumbnailReview.widths, [160, 390, 600]);
  assert.equal(entry.evidence.originalSource.bytes, 372168);
  assert.equal(entry.evidence.originalSource.sha1, "6acc9ebb4f7c865b8cdafc3744ba618c9c80cd9c");
  assert.equal(entry.evidence.originalSource.sha256, "2182d02d0df7d12d2b9c3f33bedf54a36e061288bb5569cd0276538b398f80a5");
  assert.match(entry.evidence.originalSource.dateTaken, /^NOT GIVEN/);
  assert.match(entry.rights, /Public domain/);
  assert.equal(entry.creator, creator);
  assert.deepEqual(entry.evidence.thumbnailReview.hashes.social, {
    "160": "5ea51041421b6dff8540f40f62bf029145c32db60e7803e27ed023dfeb152bec",
    "390": "40fadb093f68173bd009be259172183c0edb69c25c54905eb47cc77114f5696f",
    "600": "5fa6c2be1a25b073f0cd936db5777709d6b07f471caa24d790a1cd2fc10751c4"
  });
  assert.deepEqual(entry.evidence.thumbnailReview.hashes.discover, {
    "160": "98d4a6913c75381bf256f02dc39444d42e1bbc071a2257a308e5461e060a120d",
    "390": "6592b5a89f84b5d221c61590b286888294506abbdd527e13a4a66712491eaa02",
    "600": "9560708d67857cbda54af2397d40e7496f35f2dbfe780aa376de84e6122d8f3e"
  });
});

test("Northern Lights retains its live decision layer, visible creator identity and archival photo credit", () => {
  for (const id of ["aurora-decision", "regionSelect", "compareSky", "findBtn", "refreshBtn", "tonightsVerdict", "tonightWindow", "nextBestWindow", "regionGrid", "auroraMap"]) {
    assert.match(html, new RegExp(`id="${id}"`), `existing decision-layer element ${id} remains`);
  }
  assert.match(html, /class="visual-discovery-photo-credit"/);
  assert.match(html, /Public Domain Images/);
  assert.match(html, /not a current Michigan sky observation or tonight's forecast/i);
  assert.ok(html.includes('Built by <a href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a>'));
  const sitemap = read("public/image-sitemap.xml");
  const imageEntry = sitemap.split(/(?=<url>)/).find(block => block.includes(`<loc>${canonical}</loc>`));
  assert.ok(imageEntry, "Northern Lights image sitemap entry exists");
  assert.ok(imageEntry.includes(social), "image sitemap uses the social derivative");
  assert.ok(!imageEntry.includes("og-image.png"));
  const scriptOpen = '<script type="application/ld+json">';
  const scriptStart = html.indexOf(scriptOpen);
  const scriptEnd = html.indexOf("</script>", scriptStart);
  const pageSchema = JSON.parse(html.slice(scriptStart + scriptOpen.length, scriptEnd));
  const webPage = pageSchema["@graph"].find(item => item["@type"] === "WebPage");
  assert.equal(webPage.dateModified, "2026-12-11");
  for (const sitemapPath of ["public/sitemap.xml", "public/sitemap-aurora-states.xml"]) {
    const xml = read(sitemapPath);
    const routeIndex = xml.indexOf(`<loc>${canonical}</loc>`);
    assert.ok(routeIndex >= 0, sitemapPath + " contains the canonical route");
    assert.ok(xml.slice(routeIndex, routeIndex + 200).includes("<lastmod>2026-12-11</lastmod>"), sitemapPath + " freshness matches the page");
  }
});
