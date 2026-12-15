'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/national-parks/timed-entry-2027.json'), 'utf8'));
const calc = require(path.join(root, 'lib/national-park-timed-entry.cjs'));
const html = fs.readFileSync(path.join(root, 'public/national-park-timed-entry/index.html'), 'utf8');

test('National Park timed-entry dataset covers 16 key U.S. parks with valid official links', () => {
  assert.equal(data.parks.length, 16);
  for (const p of data.parks) {
    assert.ok(p.id && p.name && p.state);
    assert.match(p.npsUrl, /^https:\/\/www\.(nps|blm)\.gov\//);
    assert.match(p.recreationUrl, /^https:\/\/(www\.recreation\.gov|gomuirwoods\.com)\//);
  }
});

test('Rocky Mountain computes 1st-of-prior-month and day-before release dates accurately', () => {
  const rmnp = data.parks.find((p) => p.id === 'rocky-mountain');
  const res = calc.computeReleaseDates(rmnp, '2027-07-15');
  assert.equal(res.requiredOnDate, true);
  assert.equal(res.primaryReleaseDate, '2027-06-01');
  assert.equal(res.secondaryReleaseDate, '2027-07-14');

  const offSeason = calc.computeReleaseDates(rmnp, '2027-02-10');
  assert.equal(offSeason.requiredOnDate, false);
});

test('Acadia Cadillac Summit computes 90-day and 2-day rolling release windows', () => {
  const acad = data.parks.find((p) => p.id === 'acadia-cadillac');
  const res = calc.computeReleaseDates(acad, '2027-08-29');
  assert.equal(res.requiredOnDate, true);
  assert.equal(res.primaryReleaseDate, '2027-05-31');
  assert.equal(res.secondaryReleaseDate, '2027-08-27');
});

test('Dropped timed-entry parks (Arches, Yosemite, Glacier, Mount Rainier) return no general timed entry', () => {
  for (const id of ['arches', 'yosemite', 'glacier', 'mount-rainier']) {
    const p = data.parks.find((x) => x.id === id);
    const res = calc.computeReleaseDates(p, '2027-07-15');
    assert.equal(res.requiredOnDate, false);
    assert.equal(res.primaryReleaseDate, null);
  }
});

test('ICS reminder generator builds valid VCALENDAR output', () => {
  const rmnp = data.parks.find((p) => p.id === 'rocky-mountain');
  const ics = calc.buildIcsReminder({
    park: rmnp,
    visitDate: '2027-07-15',
    releaseDate: '2027-06-01',
    releaseClock: '08:00 MDT',
  });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270601/);
  assert.match(ics, /DTEND;VALUE=DATE:20270602/);
  assert.match(ics, /END:VCALENDAR/);
});

test('National Park page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/national-park-timed-entry\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  const person = graph.find((n) => n['@type'] === 'Person');
  assert.equal(person['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 6);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
