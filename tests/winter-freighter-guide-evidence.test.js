'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('public/great-lakes-winter-freighter-guide/index.html', 'utf8');
const js = fs.readFileSync('public/assets/great-lakes-winter-freighter-guide.js', 'utf8');
const cards = [...html.matchAll(/<article class="wf-story"[^>]*>[\s\S]*?<\/article>/g)].map(x => x[0]);

test('winter guide separates seasonal schedules and historical evidence in static and interactive lessons', () => {
  for (const source of [html, js]) {
    assert.match(source, /The last ship may pass before the published closing date/);
    assert.match(source, /The Welland Canal follows a separate Seaway schedule/);
    assert.doesNotMatch(source, /Lake Superior is sealed off|calendar revolves around 11:59 PM/);
    assert.match(source, /greatlakes-seaway\.com\/en\/commercial-shipping\/seaway-opening-and-closing-information\//);
  }
  assert.match(html, /Historical sightings are examples, not a 2026–27 roster/);
  assert.match(js, /Neither is proof of a winter berth/);
  assert.match(js, /If no record exists, the winter berth is unconfirmed/);
});

test('all twelve harbor cards remain readable and door counts match actual tags', () => {
  assert.equal(cards.length, 12);
  const doors = [...html.matchAll(/data-door-select="([^"]+)"[^>]*><span>[^<]+<\/span><strong>(\d+) hubs<\/strong>/g)];
  assert.equal(doors.length, 4);
  for (const [, tag, count] of doors) {
    const actual = cards.filter(card => card.match(/data-tag="([^"]+)"/)?.[1].split(',').includes(tag)).length;
    assert.equal(Number(count), actual, tag);
  }
  for (const card of cards) {
    assert.match(card, /class="wf-tool" href="\//);
    assert.match(card, /class="wf-access"/);
  }
});

test('museum backups distinguish building access from seasonal ship access', () => {
  const sturgeon = cards.find(card => card.includes('id="stop-5"'));
  const toledo = cards.find(card => card.includes('id="stop-11"'));
  assert.match(sturgeon, /May 1 through October 31, not during the winter layup season/);
  assert.match(sturgeon, /dcmm\.org\/explore\/hours-admissions\//);
  assert.match(toledo, /closes Tuesdays November through April, and ship tours are seasonal/);
  assert.match(toledo, /nmgl\.org\/visit\//);
});

test('visitor decision and harbor explorer come before optional editorial lessons', () => {
  const start = html.indexOf('class="wf-shell wfg-start"');
  const explore = html.indexOf('id="explore"');
  const doors = html.indexOf('id="doors"');
  const lesson = html.indexOf('class="wf-shell wfg-blueprint"');
  assert.ok(start > 0 && start < explore && explore < doors && doors < lesson);
  assert.match(html, /class="wf-primary" href="#explore"/);
  const picks = html.slice(start, explore);
  for (const id of ['1','2','3','5','8','9','10']) {
    assert.ok(picks.includes('href="#stop-'+id+'"'));
    assert.ok(cards.some(card => card.includes('id="stop-'+id+'"')));
  }
});
test('filter fit and fragment recovery are guide-local with no new source or analytics', () => {
  assert.match(html, /id="wf-fit-matches" hidden/);
  assert.match(js, /matchingPoints = points;/);
  assert.match(js, /fitMatches\(\);/);
  assert.match(js, /window.addEventListener\('hashchange',/);
  assert.match(js, /handledNativeHash === next/);
  assert.match(js, /if \(!card \|\| !card.hidden\) return;/);
  assert.doesNotMatch(js, /userZoomed|fitOnce|gtag\(/);
});
