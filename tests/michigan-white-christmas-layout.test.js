import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const html = readFileSync('public/michigan-white-christmas-escapes/index.html', 'utf8');

test('the Christmas guide loads its shared and local stylesheets', () => {
  const localStylesheets = [...html.matchAll(/<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="(\/assets\/[^"?#]+)")[^>]*>/g)]
    .map(match => match[1]);
  assert.ok(localStylesheets.includes('/assets/winter-field-guide.css'));
  assert.ok(localStylesheets.includes('/assets/michigan-white-christmas-escapes.css'));
  for (const href of localStylesheets) assert.ok(existsSync(path.join('public', href)), `${href} must exist`);
});

test('the guide uses the shared layout for its navigation, filters and map', () => {
  for (const className of ['wf-sitebar', 'wf-primary', 'wf-heading', 'wf-chips', 'wf-map-panel']) {
    assert.match(html, new RegExp(`class="[^"]*\\b${className}\\b`));
  }
  const sharedCss = readFileSync('public/assets/winter-field-guide.css', 'utf8');
  assert.match(sharedCss, /\.wf\s+\[hidden\]\s*\{\s*display\s*:\s*none\s*!important/);
});

const guideJs = readFileSync('public/assets/michigan-white-christmas-escapes.js', 'utf8');

test('Christmas planning distinguishes history, observations, forecasts and operating status in static and hydrated copy', () => {
  for (const source of [html, guideJs]) {
    assert.doesNotMatch(source, /96% lock|guarantees skiable snow|Guarantee ski &amp; tubing|rebuild the snowpack after every warm spell/i);
    assert.match(source, /historical odds to choose a base, recent snow depth to assess the ground, and the local forecast before departure/);
    assert.match(source, /https:\/\/www\.ncei\.noaa\.gov\/news\/white-christmas/);
  }
  assert.match(html, /88%–96% U\.P\. Snowbelts/);
  const munising = html.match(/<article class="wf-story" id="stop-4"[\s\S]*?<\/article>/)?.[0];
  assert.ok(munising);
  assert.match(munising, /Sand Point Road is the only park road NPS plows in winter/);
  assert.match(munising, /winter-road-closures\.htm/);
  assert.doesNotMatch(munising, /plowed winter access roads at Pictured Rocks \(Sand Point, Miners Castle, and Log Slide\)/);
  assert.match(html, /https:\/\/www\.michigan\.gov\/dnr\/things-to-do\/winter\/bike\/silver-lake-fat-tire/);
});
