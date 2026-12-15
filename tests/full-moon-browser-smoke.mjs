// Browser smoke test for /full-moon/ with the National Weather Service mocked.
// Run: python3 -m http.server 8765 --bind 127.0.0.1 --directory public &
//      node tests/full-moon-browser-smoke.mjs [--shots dir] [--live]
// --live lets api.weather.gov through (uses HTTPS_PROXY when set) instead of the mock.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');

const BASE = process.env.FULL_MOON_BASE || 'http://127.0.0.1:8765';
const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const live = args.includes('--live');
if (shots) mkdirSync(shots, {recursive: true});
const HOUR = 3600000;

function skyCover(pattern) {
  const start = Math.floor(Date.now() / HOUR) * HOUR - 6 * HOUR, values = [];
  for (let i = 0; i < 8 * 24; i += 1) values.push({validTime: new Date(start + i * HOUR).toISOString().replace('.000Z', '+00:00') + '/PT1H', value: pattern(i)});
  return values;
}

async function run() {
  const proxy = live && process.env.HTTPS_PROXY ? {server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost'} : undefined;
  const browser = await chromium.launch({headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'], executablePath: process.env.CHROME || '/usr/bin/google-chrome', proxy});
  const failures = [];
  const check = (ok, msg) => { if (!ok) failures.push(msg); console.log((ok ? 'ok   ' : 'FAIL ') + msg); };

  async function page(width, height, opts = {}) {
    const ctx = await browser.newContext({viewport: {width, height}, timezoneId: opts.tz || 'America/Detroit', ignoreHTTPSErrors: !!proxy});
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    if (!live) {
      await p.route('**/api/aurora', (r) => r.fulfill({json: {}}));
      await p.route('https://api.weather.gov/points/**', (r) => opts.nwsDown ? r.fulfill({status: 503, body: 'down'}) :
        r.fulfill({status: 200, contentType: 'application/geo+json', body: JSON.stringify({properties: {forecastGridData: 'https://api.weather.gov/gridpoints/DTX/1,1'}})}));
      await p.route('https://api.weather.gov/gridpoints/**', (r) => r.fulfill({status: 200, contentType: 'application/geo+json',
        body: JSON.stringify({properties: {updateTime: new Date().toISOString(), skyCover: {values: skyCover(opts.sky || ((i) => (i % 24 < 14 ? 15 : 90)))}}})}));
    }
    await p.route('**/api/national-geocode**', (r) => r.fulfill({status: 200, contentType: 'application/json',
      body: JSON.stringify({latitude: 45.0617, longitude: -83.4327, place: 'Alpena', stateCode: 'MI', timeZone: 'America/Detroit'})}));
    return {ctx, p, errors};
  }

  for (const [w, h] of [[360, 780], [390, 844], [768, 1024], [1280, 900]]) {
    const {ctx, p, errors} = await page(w, h);
    await p.goto(BASE + '/full-moon/?place=bay-city', {waitUntil: 'networkidle'});
    await p.waitForFunction(() => !document.getElementById('fmResult').hidden && document.getElementById('fmVerdict').dataset.state !== 'loading');
    await p.waitForFunction(() => /Bay City/.test(document.getElementById('fmPlace').textContent));
    const verdict = await p.textContent('#fmVerdict');
    const answer = await p.textContent('#fmAnswer');
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const years = await p.locator('#fmYear li').count();
    const nextOdds = await p.textContent('#fmNextOdds');
    check(/moon/i.test(answer), `${w}px answer: ${answer}`);
    check(verdict.length > 10 && !/Checking/.test(verdict) && !/\.\.$/.test(verdict), `${w}px verdict: ${verdict}`);
    check(overflow <= 1, `${w}px no horizontal overflow (${overflow})`);
    check(years === 12, `${w}px twelve full moons listed (${years})`);
    check(/Forecast|History|history/.test(nextOdds), `${w}px next full moon odds: ${nextOdds}`);
    const week = await p.locator('#fmWeek li').count();
    check(live || week === 7, `${w}px seven-night outlook (${week})`);
    const better = await p.textContent('#fmBetter');
    check(live || /best night/i.test(better), `${w}px best night line: ${better}`);
    const btn = await p.evaluate(() => ['fmNextCal', 'fmShare', 'fmCal'].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().height)));
    check(btn.every((h) => h >= 44), `${w}px action buttons at least 44 px (${btn.join(', ')})`);
    check((await p.locator('#fmStripTable table tbody tr').count()) > 6, `${w}px hour table alternative present`);
    const fold = await p.evaluate(() => document.getElementById('fmVerdict').getBoundingClientRect().bottom);
    check(fold <= h, `${w}px verdict visible on the first screen (bottom ${Math.round(fold)} of ${h})`);
    check(errors.length === 0, `${w}px no console errors ${errors.join(' | ')}`);
    if (shots) { await p.screenshot({path: `${shots}/full-moon-${w}.png`}); await p.screenshot({path: `${shots}/full-moon-${w}-full.png`, fullPage: true}); }
    await ctx.close();
  }

  // Typed town, keyboard submit, then a pick, then back to the typed town (A to B to A).
  {
    const {ctx, p, errors} = await page(390, 844);
    await p.goto(BASE + '/full-moon/', {waitUntil: 'networkidle'});
    await p.fill('#fmPlaceInput', 'Alpena, MI');
    await p.press('#fmPlaceInput', 'Enter');
    await p.waitForFunction(() => /Alpena, MI/.test(document.getElementById('fmPlace').textContent));
    check(/q=Alpena/.test(p.url()), 'typed town updates the share URL');
    await p.click('#fmWeek li:nth-child(3) button');
    const st = await p.textContent('#fmStripTitle');
    check(/night, hour by hour/.test(st) && (await p.getAttribute('#fmWeek li:nth-child(3) button', 'aria-pressed')) === 'true', 'picking a night switches the hour strip: ' + st);
    await p.click('#fmWeek li:nth-child(1) button');
    check(/^Tonight/.test(await p.textContent('#fmStripTitle')), 'picking tonight again restores tonight');
    await p.click('a[data-place="phoenix"]');
    await p.waitForFunction(() => /Phoenix/.test(document.getElementById('fmPlace').textContent));
    const tzNote = await p.textContent('#fmMeta');
    check(/Phoenix/.test(tzNote), 'pick switches the place and time zone');
    await p.reload({waitUntil: 'networkidle'});
    await p.waitForFunction(() => /Phoenix/.test(document.getElementById('fmPlace').textContent));
    check(true, 'shared pick URL restores the same place');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#fmNextCal')]);
    const ics = await (await import('node:fs')).promises.readFile(await dl.path(), 'utf8');
    check(/BEGIN:VEVENT/.test(ics) && /Moon rises \(Phoenix\\, AZ\)/.test(ics) && /TRIGGER:-PT30M/.test(ics), 'personal calendar file names the moon and place: ' + dl.suggestedFilename());
    await p.keyboard.press('Tab');
    check(errors.length === 0, 'interaction: no console errors ' + errors.join(' | '));
    await ctx.close();
  }

  if (!live) {
    const {ctx, p} = await page(390, 844, {nwsDown: true});
    await p.clock.setFixedTime(new Date('2026-12-15T21:00Z'));
    await p.route('**/api/aurora', (r) => r.fulfill({json: {fetched_at:'2026-12-15T20:59Z', ovation:{regions:[
      {id:'bay-city',sky_cover:{updated_at:'2026-12-15T20:30Z',periods:[{start_time:'2026-12-15T21:00Z',end_time:'2026-12-16T21:00Z',percent:20}]}}
    ]}}}));
    await p.goto(BASE + '/full-moon/?place=bay-city', {waitUntil: 'networkidle'});
    check(/Clear sky.*Regional NWS forecast near Bay City/.test(await p.innerText('#fmVerdict')), 'labeled regional forecast when direct weather is down');
    check(!/this week/.test(await p.innerText('#fmBetter')), 'short fallback does not claim the whole week');
    await ctx.close();
  }

  // NWS down: the astronomy and history still show, with an honest message.
  if (!live) {
    const {ctx, p, errors} = await page(390, 844, {nwsDown: true});
    await p.goto(BASE + '/full-moon/?place=detroit', {waitUntil: 'networkidle'});
    await p.waitForFunction(() => /No cloud forecast/.test(document.getElementById('fmVerdict').textContent) || document.getElementById('fmVerdict').dataset.state === 'not-up');
    check(!(await p.isHidden('#fmFacts')), 'forecast outage keeps moon facts');
    const odds = await p.textContent('#fmNextOdds');
    check(/History|history|station/.test(odds), 'forecast outage falls back to history: ' + odds);
    const real = errors.filter((e) => !/status of 503/.test(e));
    check(real.length === 0, 'outage: no console errors besides the mocked 503 ' + real.join(' | '));
    await ctx.close();
  }

  // Outside the U.S.: no NWS call result, honest message.
  {
    const {ctx, p} = await page(390, 844, {tz: 'Europe/London'});
    await p.goto(BASE + '/full-moon/', {waitUntil: 'networkidle'});
    await p.waitForFunction(() => !document.getElementById('fmResult').hidden);
    const place = await p.textContent('#fmPlace');
    check(/example|time zone/.test(place), 'visitor outside listed time zones gets a labeled example: ' + place);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.error(failures.length + ' failure(s)'); process.exit(1); }
}
run().catch((e) => { console.error(e); process.exit(1); });
