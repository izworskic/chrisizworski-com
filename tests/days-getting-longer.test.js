const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../public/assets/daylight-core.js');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/days-getting-longer/index.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/assets/days-getting-longer.js'), 'utf8');

const DETROIT = [42.3314, -83.0458, 'America/Detroit'];
const minute = (ms) => new Date(Math.round(ms / 60000) * 60000).toISOString().slice(11, 16);

test('sunrise and sunset match the U.S. Naval Observatory within a minute', () => {
  // USNO rstt API, retrieved 2026-12-11: Detroit 2026-12-21 rise 07:58, set 17:03 EST.
  const d = D.riseSet('2026-12-21', ...DETROIT);
  assert.equal(minute(d.rise), '12:58');
  assert.equal(minute(d.set), '22:03');
  // Fairbanks 2026-06-21: rise 02:58, set 00:48 next day (UTC-8).
  const f = D.riseSet('2026-06-21', 64.84, -147.72, 'America/Anchorage');
  assert.equal(minute(f.rise), '10:58');
  assert.equal(minute(f.set), '08:48');
});

test('Detroit before the solstice: still shortening, earliest sunset already passed', () => {
  const s = D.summary(...DETROIT, '2026-12-11');
  assert.equal(s.lengthening, false);
  assert.equal(s.nextShortest.date, '2026-12-21');
  assert.equal(s.daysUntilShortest, 10);
  assert.ok(s.earliestSunset.date >= '2026-12-05' && s.earliestSunset.date <= '2026-12-10', s.earliestSunset.date);
  assert.ok(s.latestSunrise.date >= '2026-12-30' && s.latestSunrise.date <= '2027-01-06', s.latestSunrise.date);
  assert.ok(s.changeSinceYesterday < 0);
});

test('Detroit after the solstice: gains grow and milestones are dated', () => {
  const s = D.summary(...DETROIT, '2027-01-10');
  assert.equal(s.lengthening, true);
  assert.equal(s.lastShortest.date, '2026-12-21');
  assert.ok(s.sinceShortest > 10 * 60000 && s.sinceShortest < 16 * 60000, String(s.sinceShortest));
  assert.ok(s.changeTomorrow > s.changeSinceYesterday, 'daily gain grows toward the equinox');
  const six = s.milestones.find((m) => m.kind === 'sunset' && m.minutes === 1080);
  assert.ok(six && six.date >= '2027-02-10' && six.date <= '2027-02-14', six && six.date);
  const twelve = s.milestones.find((m) => m.kind === 'length' && m.hours === 12);
  assert.ok(twelve && twelve.date >= '2027-03-16' && twelve.date <= '2027-03-19');
  assert.ok(!s.milestones.some((m) => m.kind === 'sunset' && m.minutes === 1020), 'Detroit never drops below a 5:00 p.m. sunset when rounded');
});

test('southern hemisphere and polar night are handled', () => {
  const syd = D.summary(-33.8688, 151.2093, 'Australia/Sydney', '2026-12-11');
  assert.equal(syd.hemisphere, 'south');
  assert.equal(syd.lengthening, true);
  assert.ok(syd.nextLongest.date >= '2026-12-20' && syd.nextLongest.date <= '2026-12-23');
  const utq = D.summary(71.29, -156.79, 'America/Anchorage', '2026-12-26');
  assert.equal(utq.polar, 'night');
  assert.ok(utq.sunReturns && utq.sunReturns.date >= '2027-01-20' && utq.sunReturns.date <= '2027-01-26', utq.sunReturns && utq.sunReturns.date);
});

test('page metadata stays inside search limits and keeps the creator identity', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(title.length <= 60, title);
  assert.ok(desc.length <= 158, String(desc.length));
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/days-getting-longer\/">/);
  assert.match(html, /href="https:\/\/chrisizworski\.com\/chris-izworski\/"/);
  assert.match(html, /class="dl-tool"[^>]*data-no-ads/);
  assert.ok(!/[–—]/.test(html), 'no en or em dashes in copy');
  assert.ok(!/jobTitle/.test(html), 'no second jobTitle on the Person entity');
  assert.ok((html.match(/<h2[^>]*>[^<]*\?<\/h2>/g) || []).length >= 5, 'question-led answer blocks');
});

test('client does the math locally and only calls the shared place lookup', () => {
  const calls = client.match(/fetch\(([^)]*)\)/g) || [];
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/api\/national-geocode/);
  assert.match(client, /daysGettingLonger\.lastPlace\.v1/);
  assert.match(client, /track\('daylight_result', \{state: state, hemisphere: s\.hemisphere\}\)/);
  assert.match(html, /<script src="\/assets\/daylight-core\.js\?v=[^"]+" defer><\/script>\s*<script src="\/assets\/days-getting-longer\.js/);
});

test('midnight sun has its own answer instead of a shortening count', () => {
  const s = D.summary(71.29, -156.79, 'America/Anchorage', '2026-06-21');
  assert.equal(s.polar, 'day');
  assert.match(client, /state === 'midnight-sun'/);
});

test('the day after the solstice counts from this year\'s shortest day, not last year\'s', () => {
  const s = D.summary(...DETROIT, '2026-12-22');
  assert.equal(s.lastShortest.date, '2026-12-21');
  const before = D.summary(...DETROIT, '2026-12-20');
  assert.equal(before.nextShortest.date, '2026-12-21');
  for (const day of ['2026-07-01', '2026-09-30', '2027-03-01', '2027-05-15']) {
    const x = D.summary(...DETROIT, day);
    const winter = x.winterSolstice.date;
    assert.ok(/-12-2[012]$/.test(winter), day + ' -> ' + winter);
    assert.ok(Math.abs(D.daysBetween(day, winter)) < 190, day + ' -> ' + winter);
  }
});
