'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const baseUrl = process.env.XC_BASE_URL || 'http://127.0.0.1:4173/michigan-cross-country-skiing/';
const expectedTitle = 'Michigan Cross-Country Skiing: Trails & Live Conditions';
const outDir = path.join(process.cwd(), 'artifacts', 'xc-search-funnel');
fs.mkdirSync(outDir, { recursive: true });
const report = {
  expectedHead: process.env.XC_EXPECTED_HEAD || process.env.GITHUB_SHA || 'local',
  url: baseUrl,
  viewports: [],
  contentContract: {},
  noJavaScript: {},
  accessibility: null,
  slowDevice: {},
  result: 'PENDING'
};

const expectedTrails = [
  ['huronmeadows', 'Huron Meadows Metropark'],
  ['forbush', 'Forbush Corner Nordic'],
  ['vasa', 'Vasa Pathway'],
  ['tisdale', 'Tisdale Triangle Pathway'],
  ['cadillacpath', 'Cadillac Pathway'],
  ['wildwood', 'Wildwood Hills Pathway'],
  ['valleyspur', 'Valley Spur'],
  ['algonquin', 'Algonquin Pathway']
];
const expectedRegions = [
  'southeast-michigan','west-michigan','grayling-roscommon','gaylord-pigeon-river',
  'traverse-leelanau-antrim','cadillac-benzie-manistee','petoskey-harbor-springs-boyne',
  'northeast-lower','straits-eastern-up','central-upper-peninsula',
  'keweenaw-houghton-calumet','western-upper-peninsula'
];

function schemaFromSource() {
  const source = fs.readFileSync('public/michigan-cross-country-skiing/index.html', 'utf8');
  const start = source.indexOf('<script type="application/ld+json">');
  const end = source.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start, 'JSON-LD graph must exist in the source page');
  return JSON.parse(source.slice(start + '<script type="application/ld+json">'.length, end));
}

function checkSitemapLastmod() {
  const sitemap = fs.readFileSync('public/sitemap-winter.xml', 'utf8');
  const match = sitemap.match(/<url>\s*<loc>https:\/\/chrisizworski\.com\/michigan-cross-country-skiing\/<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/);
  assert.ok(match, 'winter sitemap must contain the canonical Michigan XC page');
  assert.equal(match[1], '2026-12-30', 'sitemap lastmod must match the actual content review date');
  return match[1];
}

async function main() {
  let browser;
  try {
    const sourceGraph = schemaFromSource();
    const nodes = sourceGraph['@graph'] || [];
    const person = nodes.find(node => node['@type'] === 'Person');
    const itemList = nodes.find(node => node['@type'] === 'ItemList');
    const collection = nodes.find(node => node['@type'] === 'CollectionPage');
    assert.ok(person && person['@id'] === 'https://chrisizworski.com/#person', 'canonical Person identity must remain unchanged');
    assert.ok(collection && collection.dateModified === '2026-12-30', 'CollectionPage dateModified must reflect the real edit date');
    assert.ok(itemList && itemList.numberOfItems === 8 && itemList.itemListElement.length === 8, 'editorial shortlist schema must contain exactly eight entries');
    const schemaEntries = itemList.itemListElement.map(entry => entry.url);
    assert.deepEqual(schemaEntries, expectedTrails.map(entry => 'https://xcski.chrisizworski.com/trails/' + entry[0] + '/'));
    const lastmod = checkSitemapLastmod();

    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const runtimeErrors = [];
    page.on('pageerror', error => runtimeErrors.push(String(error)));
    const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(response && response.ok(), 'static search page must return HTTP success');

    const contract = await page.evaluate(() => {
      const json = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
      const graph = json['@graph'] || [];
      return {
        title: document.title,
        h1: document.querySelector('h1') && document.querySelector('h1').innerText.trim(),
        canonical: document.querySelector('link[rel="canonical"]') && document.querySelector('link[rel="canonical"]').href,
        verdict: document.querySelector('.xc-verdict') && document.querySelector('.xc-verdict').dataset.state,
        observedHeading: [...document.querySelectorAll('.xc-evidence-card h2')].map(el => el.innerText.trim()),
        shortlistCount: document.querySelectorAll('.xc-shortlist-card').length,
        trailLinks: [...document.querySelectorAll('.xc-shortlist-card a')].map(a => a.href),
        regionLinks: [...document.querySelectorAll('.xc-region-links a')].map(a => a.href),
        byline: document.querySelector('.xc-byline') && document.querySelector('.xc-byline').innerText.trim(),
        bylineHref: document.querySelector('.xc-byline a') && document.querySelector('.xc-byline a').getAttribute('href'),
        oldPlanner: Boolean(document.querySelector('#xc-trip-check,#xc-choices,#xc-share-shortlist')),
        oldLongSections: Boolean(document.querySelector('#how-to-pick,#live-vs-guide,#condition-sources,#field-cameras,.camera-grid,.xc-faq')),
        pageSpecificScripts: [...document.scripts].map(s => s.src).filter(src => /michigan-xc-weekend|field-camera|michigan-xc-consolidation/.test(src)),
        secondaryLinks: [...document.querySelectorAll('.hero-actions a')].map(a => a.getAttribute('href')),
        itemListCount: (graph.find(node => node['@type'] === 'ItemList') || {}).numberOfItems,
        bodyWords: document.body.innerText.trim().split(/\s+/).length
      };
    });
    assert.equal(contract.title, expectedTitle);
    assert.equal(contract.h1, expectedTitle);
    assert.equal(await page.getAttribute('[data-placement=xc-summary-forecast]', 'href'), 'https://xcski.chrisizworski.com/weekend/');
    assert.equal(contract.canonical, 'https://chrisizworski.com/michigan-cross-country-skiing/');
    assert.equal(contract.verdict, 'caution');
    assert.deepEqual(contract.observedHeading, ['Dated NWS reports','Modeled outlook']);
    assert.equal(contract.shortlistCount, 8);
    assert.deepEqual(contract.trailLinks, expectedTrails.map(entry => 'https://xcski.chrisizworski.com/trails/' + entry[0] + '/'));
    assert.deepEqual(contract.regionLinks, expectedRegions.map(slug => 'https://xcski.chrisizworski.com/regions/' + slug + '/'));
    assert.match(contract.byline, /Built by Chris Izworski/);
    assert.equal(contract.bylineHref, '/chris-izworski/');
    assert.equal(contract.oldPlanner, false);
    assert.equal(contract.oldLongSections, false);
    assert.deepEqual(contract.pageSpecificScripts, []);
    assert.equal(contract.itemListCount, 8);
    assert.ok(contract.secondaryLinks.includes('/michigan-ice/'));
    assert.ok(contract.secondaryLinks.includes('/lake-effect-snow/'));
    assert.ok(contract.secondaryLinks.includes('https://www.michigan.gov/dnr/things-to-do/winter/xc-skiing'));
    assert.ok(contract.bodyWords <= 500, 'the main page must remain a genuinely thin search-facing summary and funnel, not a second trail guide');
    report.contentContract = { ...contract, sitemapLastmod: lastmod, personId: person['@id'], schemaEntries };

    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      await page.waitForTimeout(100);
      const metrics = await page.evaluate(() => {
        const root = document.documentElement;
        const grid = document.querySelector('.xc-shortlist-grid');
        const summary = document.querySelector('.xc-summary');
        return {
          viewport: innerWidth,
          documentWidth: root.scrollWidth,
          horizontalOverflow: root.scrollWidth > innerWidth,
          shortlistColumns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
          summaryColumns: getComputedStyle(summary).gridTemplateColumns.split(' ').length,
          h1Visible: document.querySelector('h1').getBoundingClientRect().width > 0,
          verdictVisible: document.querySelector('.xc-verdict').getBoundingClientRect().width > 0,
          shortlistVisible: document.querySelectorAll('.xc-shortlist-card').length === 8,
          regionLinks: document.querySelectorAll('.xc-region-links a').length
        };
      });
      assert.equal(metrics.horizontalOverflow, false, 'no horizontal overflow at ' + width);
      assert.equal(metrics.shortlistColumns, width > 980 ? 4 : width > 460 ? 2 : 1, 'shortlist responds correctly at ' + width);
      assert.equal(metrics.summaryColumns, width > 760 ? 2 : 1, 'summary responds correctly at ' + width);
      assert.equal(metrics.h1Visible, true);
      assert.equal(metrics.verdictVisible, true);
      assert.equal(metrics.shortlistVisible, true);
      assert.equal(metrics.regionLinks, 12);
      report.viewports.push(metrics);
      await page.screenshot({ path: path.join(outDir, 'xc-search-' + width + '.png'), fullPage: true, animations: 'disabled' });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.xc-summary-panel .button').focus();
    assert.equal(await page.evaluate(() => document.activeElement.matches('.xc-summary-panel .button')), true, 'primary map handoff must be keyboard focusable');
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => Boolean(document.activeElement)), 'keyboard focus must continue through native links');

    await page.addScriptTag({ content: require('axe-core').source });
    const a11y = await page.evaluate(async () => {
      const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } });
      return result.violations.map(v => ({ id:v.id, impact:v.impact, help:v.help, nodes:v.nodes.map(n => n.target) }));
    });
    report.accessibility = a11y;
    assert.deepEqual(a11y, [], 'the thin static funnel must have no WCAG 2.1 AA axe violations');
    assert.deepEqual(runtimeErrors, [], 'the static page must not throw runtime errors');

    const noJsContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 844 } });
    const noJsPage = await noJsContext.newPage();
    const noJsResponse = await noJsPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(noJsResponse && noJsResponse.ok());
    const noJs = await noJsPage.evaluate(() => ({
      title: document.title,
      h1: document.querySelector('h1').innerText.trim(),
      cards: document.querySelectorAll('.xc-shortlist-card').length,
      regions: document.querySelectorAll('.xc-region-links a').length,
      byline: document.querySelector('.xc-byline').innerText.trim(),
      xcskiLinks: [...document.querySelectorAll('.xc-shortlist-card a')].every(a => a.href.startsWith('https://xcski.chrisizworski.com/trails/'))
    }));
    assert.equal(noJs.title, expectedTitle);
    assert.equal(noJs.h1, expectedTitle);
    assert.equal(noJs.cards, 8);
    assert.equal(noJs.regions, 12);
    assert.match(noJs.byline, /Built by Chris Izworski/);
    assert.equal(noJs.xcskiLinks, true);
    report.noJavaScript = { ...noJs, result: 'PASS' };
    await noJsPage.screenshot({ path: path.join(outDir, 'xc-search-no-js-360.png'), fullPage: true });
    await noJsContext.close();

    const slowContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 844 } });
    const slowPage = await slowContext.newPage();
    const cdp = await slowContext.newCDPSession(slowPage);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 300, downloadThroughput: 400 * 1024 / 8,
      uploadThroughput: 200 * 1024 / 8, connectionType: 'cellular3g'
    });
    const slowStart = Date.now();
    const slowResponse = await slowPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(slowResponse && slowResponse.ok());
    await slowPage.locator('h1').waitFor({ state: 'visible' });
    report.slowDevice = {
      viewport: 360,
      simulatedLatencyMs: 300,
      simulatedDownloadKbps: 400,
      javaScriptDisabled: true,
      elapsedMs: Date.now() - slowStart,
      h1Visible: true,
      shortlistCards: await slowPage.locator('.xc-shortlist-card').count(),
      result: 'PASS'
    };
    await slowPage.screenshot({ path: path.join(outDir, 'xc-search-slow-360.png'), fullPage: true });
    await slowContext.close();

    // Follow the skier's link into Projects, keeping the map and operator links intact.
    const worksheet = page.locator('#field-worksheet');
    await worksheet.locator('summary').click();
    const numbers = worksheet.locator('input');
    for (const [i, value] of ['4.5', '3', '15'].entries()) await numbers.nth(i).fill(value);
    assert.match(await worksheet.locator('output').innerText(), /1 hr 45 min/);
    await worksheet.getByRole('link', {name:'Open the Fieldbook entry'}).click();
    const fieldbook = page.locator('#fieldbook');
    const skiGuide = fieldbook.locator('#fieldbook-michigan-cross-country-skiing');
    await skiGuide.getByRole('button', {name:'Try an example'}).waitFor({state:'visible', timeout:6000});
    assert.equal(await skiGuide.locator('.fb-links a').first().getAttribute('href'), '/michigan-cross-country-skiing/');
    assert.match(await skiGuide.locator('.fb-origin').innerText(), /Chris/);
    await skiGuide.getByRole('button', {name:'Try an example'}).click();
    assert.match(await skiGuide.locator('output').innerText(), /1 hr 45 min/);
    const widths = [];
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({width, height:844});
      const fits = await fieldbook.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth);
      assert.equal(fits, true, 'Fieldbook must fit at ' + width);
      widths.push(width);
      if (width === 390 || width === 1440) {
        await skiGuide.screenshot({path:path.join(outDir,'xc-fieldbook-'+width+'.png'),animations:'disabled'});
      }
    }
    await skiGuide.getByRole('button', {name:'Clear'}).click();
    assert.match(await skiGuide.locator('output').innerText(), /Enter all/);
    await fieldbook.getByRole('searchbox').fill('ski trail conditions');
    assert.equal(await fieldbook.locator('#fieldbook-xcski > summary').isVisible(), true);
    await fieldbook.getByRole('button', {name:'Reset filters'}).click();
    assert.equal(await fieldbook.locator('.fb-guide > summary:visible').count(), 50);
    assert.deepEqual(runtimeErrors, [], 'the worksheet and Projects handoff must not throw');
    report.fieldbook = {widths, linkedGuide:'michigan-cross-country-skiing', result:'PASS'};
    report.fieldbook.planners = await require('./fieldbook-browser-acceptance.cjs')({page, skiGuide, baseUrl, outDir, widths});
    assert.deepEqual(runtimeErrors, [], 'standalone Fieldbook planners must not throw');

    report.result = 'PASS';
  } catch (error) {
    report.result = 'FAIL';
    report.error = String(error && error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  }
}

main();
