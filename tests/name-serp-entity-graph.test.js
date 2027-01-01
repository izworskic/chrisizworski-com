import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const html = await readFile(
  new URL("../public/chris-izworski/index.html", import.meta.url),
  "utf8",
);

function jsonLdBlocks(source) {
  return [...source.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => JSON.parse(match[1]));
}

test("canonical Chris profile uses Google ProfilePage mainEntity semantics", async () => {
  const blocks = jsonLdBlocks(html);
  const nodes = blocks.flatMap((block) => block["@graph"] || [block]);
  const person = nodes.find((node) => node["@id"] === "https://chrisizworski.com/#person");
  const profile = nodes.find(
    (node) =>
      node["@type"] === "ProfilePage" &&
      node["@id"] === "https://chrisizworski.com/chris-izworski/",
  );

  assert.ok(person);
  assert.ok(profile);
  assert.deepEqual(profile.mainEntity, { "@id": "https://chrisizworski.com/#person" });
  // Not a literal date: the branded surface is frozen by benchmarks/name-serp-protection.json and
  // the protect-existing-winners CI guard, not by this line, and a literal here just fails the day
  // the page legitimately changes. Assert the pair that goes silently out of sync instead.
  {
    const sitemap = await readFile(new URL("../public/sitemap.xml", import.meta.url), "utf8");
    const marker = "<loc>https://chrisizworski.com/chris-izworski/</loc>";
    const at = sitemap.indexOf(marker);
    const published = at < 0 ? null : (/<lastmod>(\d{4}-\d{2}-\d{2})/.exec(sitemap.slice(at, at + 240)) || [])[1];
    assert.ok(profile.dateModified, "profile carries no dateModified");
    assert.equal(profile.dateModified, published, "profile dateModified must match its sitemap lastmod");
  }
});

test("sameAs is identity-oriented while authored projects live in hasPart", () => {
  const blocks = jsonLdBlocks(html);
  const nodes = blocks.flatMap((block) => block["@graph"] || [block]);
  const person = nodes.find((node) => node["@id"] === "https://chrisizworski.com/#person");
  const profile = nodes.find((node) => node["@type"] === "ProfilePage");

  const sameAs = new Set(person.sameAs || []);
  for (const url of [
    "https://github.com/izworskic",
    "https://izworskic.github.io/",
    "https://www.wikidata.org/wiki/Q138283432",
    "https://orcid.org/0009-0002-7268-6083",
    "https://medium.com/@izworski",
    "https://about.me/chrisizworski",
    "https://www.youtube.com/@izworskic",
  ]) {
    assert.ok(sameAs.has(url), `missing identity sameAs: ${url}`);
  }

  assert.ok(Array.isArray(profile.hasPart));
  assert.ok(profile.hasPart.length >= 6);
  for (const work of profile.hasPart) {
    assert.deepEqual(work.author, { "@id": "https://chrisizworski.com/#person" });
    assert.match(work.url, /^https:\/\//);
  }

  const workUrls = new Set(profile.hasPart.map((work) => work.url));
  assert.ok(workUrls.has("https://michiganoutdoorsnow.chrisizworski.com/"));
  assert.ok(workUrls.has("https://tcwine.chrisizworski.com/"));
  assert.ok(workUrls.has("https://gazette.chrisizworski.com/"));
  assert.ok(workUrls.has("https://michigantroutreport.com/"));
  assert.ok(workUrls.has("https://michiganbirdingreport.com/"));
});

test("canonical profile exposes rel-me identity links and visible work", () => {
  assert.match(html, /rel="me" href="https:\/\/github\.com\/izworskic"/);
  assert.match(html, /rel="me" href="https:\/\/orcid\.org\/0009-0002-7268-6083"/);
  assert.match(html, /Selected Work and Live Projects/);
  assert.match(html, /Michigan Outdoors Now/);
  assert.match(html, /Traverse City Wine Country/);
  assert.match(html, /Great Lakes Gazette/);
  assert.match(html, /identity verification/);
});

test("the homepage and profile publish the same verified Person in the head", async () => {
  const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
  const { entityGraphContract: contract } = JSON.parse(await read("benchmarks/name-serp-governance.json"));
  const expected = contract.requiredIdentityProfiles;
  assert.equal(expected.length, 12);
  assert.equal(new Set(expected).size, expected.length);
  assert.ok(expected.every(url => new URL(url).protocol === "https:"));
  const directory = JSON.parse(await read("public/sources.json"));
  assert.deepEqual(directory.entity.same_as, expected);
  assert.deepEqual(directory.identity_profiles.map(p => p.url), expected);
  for (const page of [await read("public/index.html"), html]) {
    const head = page.split("</head>")[0];
    const people = jsonLdBlocks(head).flatMap(block => block["@graph"] || [block])
      .filter(n => n["@id"] === contract.requiredMainEntity && n.sameAs);
    assert.equal(people.length, 1);
    const [person] = people;
    assert.equal(person["@type"], "Person");
    assert.equal(person.name, "Chris Izworski");
    assert.equal(person.givenName, "Chris");
    assert.equal(person.familyName, "Izworski");
    assert.equal(person.mainEntityOfPage["@id"], contract.canonicalProfile);
    assert.deepEqual(person.sameAs, expected);
    const links = [...head.matchAll(/<link rel="me" href="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(links, expected);
  }
});

test("excluded networks stay out of Chris's identity links across the site", async () => {
  const root = new URL("../public/", import.meta.url);
  const excluded = /(^|\.)(linkedin\.com|facebook\.com|fb\.com|fb\.me)$/i;
  // Some articles embed the Person inside author instead of listing it in @graph.
  function inspect(node, check) {
    if (!node || typeof node !== "object") return;
    if (node["@id"] === "https://chrisizworski.com/#person" && node.sameAs) {
      for (const url of [node.sameAs].flat()) check(url);
    }
    for (const child of Object.values(node)) inspect(child, check);
  }
  for (const path of await readdir(root, { recursive: true })) {
    if (!path.endsWith(".html")) continue;
    const page = await readFile(new URL(path, root), "utf8");
    if (!/sameAs|rel=["']me["']/.test(page)) continue;
    const check = url => assert.doesNotMatch(new URL(url).hostname, excluded, path + " " + url);
    for (const tag of page.match(/<link\b[^>]*>/gi) || []) {
      if (/\brel=["']me["']/i.test(tag)) check(tag.match(/\bhref=["']([^"']+)/i)[1]);
    }
    for (const doc of jsonLdBlocks(page)) inspect(doc, check);
  }
});
