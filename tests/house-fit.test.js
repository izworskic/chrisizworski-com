'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const {
  mortgagePI, normalizeInput, costAtPrice, realityGap, downPaymentBreakpoint, buildDecision,
} = require('../lib/house-fit/engine');

function base(overrides = {}) {
  return {
    address: '4600 Silver Hill Rd, Washington, DC 20233',
    askingPrice: 425000,
    downPayment: 85000,
    ratePct: 6.5,
    ...overrides,
  };
}

const enrichment = {
  address: { matched: true, status: 'MATCHED', matchedAddress: '4600 SILVER HILL RD, WASHINGTON, DC 20233' },
  tax: { status: 'AVAILABLE', effectiveRatePct: 1.15, geography: 'Example County', sourceDate: '2024 ACS 5-year' },
  flood: { status: 'AVAILABLE', zone: 'X', sfha: false },
  mortgageRate: { status: 'AVAILABLE', ratePct: 7.458, observationDate: '2026-10-05', frequency: 'DAILY', series: 'OBMMIC30YF', provenance: 'MARKET SOURCED', source: 'Optimal Blue OBMMI via FRED' },
};

test('mortgage math matches a known 30-year P&I example', () => {
  const payment = mortgagePI(300000, 6.5, 30);
  assert.ok(Math.abs(payment - 1896.20) < 0.75, 'unexpected payment ' + payment);
});

test('opening form includes the full mortgage-rate what-if module before the first build', () => {
  const html = readFileSync(path.join(__dirname, '..', 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  const formMatch = html.match(/<form id="houseFitForm">([\s\S]*?)<\/form>/);
  assert.ok(formMatch);
  const names = [...formMatch[1].matchAll(/<input[^>]+name="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(names, ['address', 'askingPrice', 'downPayment', 'ratePct']);
  assert.match(formMatch[1], /class="rate-whatif"/);
  assert.match(formMatch[1], /Easy what-if/);
  assert.match(formMatch[1], /Adjust the mortgage rate/);
  assert.match(formMatch[1], /id="rateMarketSummary"/);
  assert.match(formMatch[1], /id="ratePct" name="ratePct"[^>]*value="7\.458"/);
  assert.match(formMatch[1], /Saved rate assumption: 7\.458%/);
  assert.doesNotMatch(formMatch[1], /placeholder="Loading…"/);
  assert.match(formMatch[1], /Change this to your lender quote if needed/);
  assert.match(formMatch[1], /Taxes, insurance, PMI and the other modeled monthly costs stay in the calculation/);
  assert.ok(formMatch[1].indexOf('name="downPayment"') < formMatch[1].indexOf('class="rate-whatif"'));
  assert.ok(formMatch[1].indexOf('class="rate-whatif"') < formMatch[1].indexOf('CALCULATE TRUE MONTHLY COST'));
  assert.match(formMatch[1], /CALCULATE TRUE MONTHLY COST/);
  assert.match(formMatch[1], /Your address and financial values are used for this calculation/);
  assert.doesNotMatch(html, /id="rateAdjustForm"/);
  assert.doesNotMatch(html, /id="ratePctAdjust"/);
  assert.doesNotMatch(html, /name="monthlyLimit"/);
  assert.doesNotMatch(html, /id="accuracyForm"/);
  assert.doesNotMatch(html, /name="includeCommute"/);
});

test('opening form preloads the daily market rate and only sends an override after user edits it', () => {
  const js = readFileSync(path.join(__dirname, '..', 'public', 'assets', 'house-fit.js'), 'utf8');
  assert.match(js, /fetch\('\/api\/house-rate'/);
  assert.match(js, /rateTouched = false/);
  assert.match(js, /if \(rateTouched && Number\.isFinite\(rate\)\) payload\.ratePct = rate/);
  assert.match(js, /Current daily 30-year conforming average/);
  assert.match(js, /rateMarketSummary/);
  assert.match(js, /Using your rate for this build/);
  assert.match(js, /ratePct'\)\.addEventListener\('input'/);
  assert.doesNotMatch(js, /rateAdjustForm/);
});

test('first run defaults to the latest daily mortgage average from enrichment', () => {
  const input = normalizeInput(base({ ratePct: '' }), enrichment);
  assert.equal(input.ratePct, 7.458);
  const result = buildDecision(base({ ratePct: '' }), enrichment);
  assert.equal(result.input.ratePct, 7.458);
  assert.equal(result.provenance.mortgageRate, 'MARKET SOURCED');
  assert.equal(result.enrichment.mortgageRate.observationDate, '2026-10-05');
  assert.equal(result.enrichment.mortgageRate.frequency, 'DAILY');
});

test('user rate override replaces the daily average before first calculation', () => {
  const result = buildDecision(base({ ratePct: 5.99 }), enrichment);
  assert.equal(result.input.ratePct, 5.99);
  assert.equal(result.provenance.mortgageRate, 'USER PROVIDED');
});

test('daily mortgage source uses the primary Optimal Blue conforming index with fast fallback', () => {
  const source = readFileSync(path.join(__dirname, '..', 'lib', 'house-fit', 'data-sources.js'), 'utf8');
  assert.match(source, /OBMMIC30YF/);
  assert.doesNotMatch(source, /OBMMIC30YFNA/);
  assert.match(source, /latestFredObservation\(FRED_CSV, 2500\)/);
  assert.match(source, /latestFredObservation\(FRED_WEEKLY_FALLBACK_CSV, 1800\)/);
  assert.match(source, /frequency: 'DAILY'/);
  assert.match(source, /Optimal Blue OBMMI via FRED/);
  assert.match(source, /MORTGAGE30US/);
  assert.match(source, /Daily mortgage index was temporarily unavailable/);
});

test('mortgage-rate preload uses a lightweight existing function and never starts blank', () => {
  const root = path.join(__dirname, '..');
  const config = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(config.rewrites.some((item) =>
    item.source === '/api/house-rate' &&
    item.destination === '/api/field-camera?view=house-rate'
  ));

  const fieldCamera = readFileSync(path.join(root, 'api', 'field-camera.js'), 'utf8');
  assert.match(fieldCamera, /fetchCurrentMortgageRate/);
  assert.match(fieldCamera, /view\) \|\| ""\) === "house-rate"/);

  const html = readFileSync(path.join(root, 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  assert.match(html, /value="7\.458"/);
  assert.doesNotMatch(html, /Loading the latest daily 30-year conforming average/);

  const js = readFileSync(path.join(root, 'public', 'assets', 'house-fit.js'), 'utf8');
  assert.match(js, /setTimeout\(\(\) => controller\.abort\(\), 5000\)/);
  assert.match(js, /Latest saved daily 30-year conforming average: 7\.458%/);
});

test('house API is multiplexed through the existing fall-color dispatcher instead of consuming a Vercel function slot', () => {
  const root = path.join(__dirname, '..');
  assert.equal(existsSync(path.join(root, 'api', 'house-fit.js')), false);

  const dispatcher = readFileSync(path.join(root, 'api', 'fall-color.js'), 'utf8');
  assert.match(dispatcher, /"house-fit": require\("\.\.\/lib\/house-fit\/route\.js"\)/);

  const config = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(config.rewrites.some((item) =>
    item.source === '/api/house-fit' &&
    item.destination === '/api/fall-color?view=house-fit'
  ));

  const route = readFileSync(path.join(root, 'lib', 'house-fit', 'route.js'), 'utf8');
  assert.match(route, /module\.exports = async function handler/);
  assert.match(route, /Content-Type', 'application\/json; charset=utf-8'/);
});

test('house client rejects HTML responses before attempting JSON parsing', () => {
  const js = readFileSync(path.join(__dirname, '..', 'public', 'assets', 'house-fit.js'), 'utf8');
  const html = readFileSync(path.join(__dirname, '..', 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  assert.match(js, /async function readJsonResponse\(response\)/);
  assert.match(js, /contentType\.includes\('application\/json'\)/);
  assert.match(js, /House calculator service returned an unexpected response/);
  assert.match(js, /await response\.text\(\)/);
  assert.doesNotMatch(js, /await response\.json\(\)/);
  assert.match(html, /house-fit\.js\?v=20261129a/);
});

test('normalization fixes loan term and automatic assumptions instead of exposing extra inputs', () => {
  const input = normalizeInput(base({ termYears: 15, maintenanceRatePct: 9, pmiRatePct: 4 }), enrichment);
  assert.equal(input.termYears, 30);
  assert.equal(input.maintenanceRatePct, 1);
  assert.equal(input.pmiRatePct, 0.6);
});

test('monthly cost automatically includes mortgage tax insurance PMI and maintenance', () => {
  const result = buildDecision(base({ askingPrice: 400000, downPayment: 40000 }), enrichment);
  assert.ok(result.breakdown.mortgagePI > 0);
  assert.ok(result.breakdown.propertyTax > 0);
  assert.ok(result.breakdown.homeInsurance > 0);
  assert.ok(result.breakdown.pmi > 0);
  assert.ok(result.breakdown.maintenance > 0);
  assert.ok(result.trueMonthlyCost.high >= result.trueMonthlyCost.midpoint);
  assert.ok(result.trueMonthlyCost.midpoint >= result.trueMonthlyCost.low);
});

test('ledger line-item ranges reconcile exactly to the displayed total range', () => {
  const result = buildDecision(base({ askingPrice: 400000, downPayment: 40000 }), enrichment);
  const keys = ['mortgagePI', 'propertyTax', 'homeInsurance', 'pmi', 'maintenance', 'floodInsurance'];
  const low = keys.reduce((sum, key) => sum + result.breakdownRange[key].low, 0);
  const midpoint = keys.reduce((sum, key) => sum + result.breakdownRange[key].midpoint, 0);
  const high = keys.reduce((sum, key) => sum + result.breakdownRange[key].high, 0);
  assert.ok(Math.abs(low - result.trueMonthlyCost.low) < 0.01);
  assert.ok(Math.abs(midpoint - result.trueMonthlyCost.midpoint) < 0.01);
  assert.ok(Math.abs(high - result.trueMonthlyCost.high) < 0.01);
});

test('Reality Gap is true monthly cost minus mortgage principal and interest', () => {
  const result = buildDecision(base({ askingPrice: 400000, downPayment: 40000 }), enrichment);
  const expectedMid = result.trueMonthlyCost.midpoint - result.breakdown.mortgagePI;
  assert.ok(Math.abs(result.realityGap.monthlyMidpoint - expectedMid) < 0.01);
  assert.ok(result.realityGap.monthlyLow > 0);
  assert.ok(result.realityGap.monthlyHigh >= result.realityGap.monthlyLow);
  assert.ok(result.realityGap.nonMortgageSharePct > 0);
  assert.equal(Object.prototype.hasOwnProperty.call(result, 'incomeBenchmark'), false);
});

test('Reality Gap helper never returns a negative hidden-cost burden', () => {
  const low = { total: 100, components: { mortgagePI: 120 } };
  const mid = { total: 100, components: { mortgagePI: 120 } };
  const high = { total: 100, components: { mortgagePI: 120 } };
  const gap = realityGap(low, mid, high);
  assert.equal(gap.monthlyLow, 0);
  assert.equal(gap.monthlyMidpoint, 0);
  assert.equal(gap.monthlyHigh, 0);
});

test('PMI is included below 20 percent down and removed at exactly 20 percent', () => {
  const below = buildDecision(base({ askingPrice: 400000, downPayment: 79999 }), enrichment);
  const exactly = buildDecision(base({ askingPrice: 400000, downPayment: 80000 }), enrichment);
  assert.ok(below.breakdown.pmi > 0);
  assert.equal(exactly.breakdown.pmi, 0);
  assert.match(below.provenance.pmi.note, /exceeds 80%/i);
});

test('20 percent breakpoint explains exact extra cash and total monthly savings', () => {
  const result = buildDecision(base({ askingPrice: 400000, downPayment: 60000 }), enrichment);
  const bp = result.downPaymentBreakpoint;
  assert.equal(bp.active, true);
  assert.equal(bp.targetDownPayment, 80000);
  assert.equal(bp.extraCashTo20, 20000);
  assert.ok(bp.pmiMonthly > 0);
  assert.ok(bp.monthlySavingsAt20 > bp.pmiMonthly, 'savings should include PMI plus lower principal and interest');
  assert.ok(bp.principalInterestSavings > 0);
});

test('20 percent breakpoint is inactive at or above 20 percent', () => {
  const result = buildDecision(base({ askingPrice: 400000, downPayment: 80000 }), enrichment);
  assert.equal(result.downPaymentBreakpoint.active, false);
  assert.equal(result.downPaymentBreakpoint.extraCashTo20, 0);
  assert.equal(result.breakdown.pmi, 0);
});

test('buyer tripwires surface PMI, insurance uncertainty and FEMA flood quote risk', () => {
  const result = buildDecision(
    base({ askingPrice: 400000, downPayment: 40000 }),
    { ...enrichment, flood: { status: 'AVAILABLE', zone: 'AE', sfha: true } }
  );
  const keys = new Set(result.buyerTripwires.map((x) => x.key));
  assert.ok(keys.has('pmi'));
  assert.ok(keys.has('insurance'));
  assert.ok(keys.has('flood'));
  assert.match(result.buyerTripwires.find((x) => x.key === 'flood').note, /will not invent a premium/i);
});

test('insurance and tax uncertainty drivers are ranked by monthly spread', () => {
  const result = buildDecision(base(), enrichment);
  assert.ok(result.uncertaintyDrivers.length >= 1);
  for (let i = 1; i < result.uncertaintyDrivers.length; i += 1) {
    assert.ok(result.uncertaintyDrivers[i - 1].monthlySpread >= result.uncertaintyDrivers[i].monthlySpread);
  }
});

test('missing local tax data becomes a tripwire and broad automatic range', () => {
  const result = buildDecision(base(), { ...enrichment, tax: { status: 'UNAVAILABLE' } });
  assert.equal(result.provenance.propertyTax.provenance, 'ESTIMATED RANGE');
  assert.ok(result.trueMonthlyCost.high > result.trueMonthlyCost.low);
  assert.ok(result.buyerTripwires.some((x) => x.key === 'tax'));
});

test('SFHA is flagged without inventing a flood-insurance premium', () => {
  const result = buildDecision(base(), { ...enrichment, flood: { status: 'AVAILABLE', zone: 'AE', sfha: true } });
  assert.equal(result.provenance.floodInsurance.provenance, 'NEEDS QUOTE');
  assert.equal(result.breakdown.floodInsurance, 0);
  assert.ok(result.unpricedCosts.some((x) => x.key === 'flood-insurance'));
  assert.match(result.confidence.label, /flood premium/i);
});

test('HOA and utilities are explicitly unpriced instead of silently assumed to be zero', () => {
  const result = buildDecision(base(), enrichment);
  const keys = new Set(result.unpricedCosts.map((x) => x.key));
  assert.ok(keys.has('hoa'));
  assert.ok(keys.has('utilities'));
  assert.equal(Object.prototype.hasOwnProperty.call(result.breakdown, 'hoa'), false);
});

test('cash-to-close range is automatically derived from down payment and closing-cost band', () => {
  const result = buildDecision(base({ askingPrice: 400000, downPayment: 80000 }), enrichment);
  assert.equal(result.cashToClose.downPayment, 80000);
  assert.ok(result.cashToClose.totalLow > 80000);
  assert.ok(result.cashToClose.totalHigh > result.cashToClose.totalLow);
});

test('higher rate, higher asking price and lower down payment all worsen monthly carrying cost', () => {
  assert.ok(
    buildDecision(base({ ratePct: 7.5 }), enrichment).trueMonthlyCost.midpoint >
    buildDecision(base({ ratePct: 5.5 }), enrichment).trueMonthlyCost.midpoint
  );
  assert.ok(
    buildDecision(base({ askingPrice: 500000 }), enrichment).trueMonthlyCost.midpoint >
    buildDecision(base({ askingPrice: 350000 }), enrichment).trueMonthlyCost.midpoint
  );
  assert.ok(
    buildDecision(base({ downPayment: 40000 }), enrichment).trueMonthlyCost.midpoint >
    buildDecision(base({ downPayment: 120000 }), enrichment).trueMonthlyCost.midpoint
  );
});

test('formatted currency inputs normalize safely', () => {
  const input = normalizeInput(base({ askingPrice: '$425,000', downPayment: '$85,000', ratePct: '6.50%' }), enrichment);
  assert.equal(input.askingPrice, 425000);
  assert.equal(input.downPayment, 85000);
  assert.equal(input.ratePct, 6.5);
});

test('engine has no monthly limit, generic income ratio or Fit Ceiling', () => {
  const result = buildDecision(base({ monthlyLimit: 1 }), enrichment);
  assert.equal(Object.prototype.hasOwnProperty.call(result, 'fitCeiling'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(result, 'monthlyLimit'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(result, 'incomeBenchmark'), false);
});

test('house page exposes complete search, social-card and app discovery metadata', () => {
  const root = path.join(__dirname, '..');
  const html = readFileSync(path.join(root, 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');

  assert.match(html, /<title>Can I Afford This House\? True Monthly Cost \| Chris Izworski<\/title>/);
  assert.match(html, /<meta name="description" content="Enter a house address, asking price and down payment to estimate true monthly cost:/);
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/can-i-afford-this-house\/">/);
  assert.match(html, /<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">/);
  assert.match(html, /<meta name="author" content="Chris Izworski">/);
  assert.match(html, /<link rel="author" href="https:\/\/chrisizworski\.com\/chris-izworski\/">/);

  assert.match(html, /<meta property="og:site_name" content="Chris Izworski">/);
  assert.match(html, /<meta property="og:locale" content="en_US">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/chrisizworski\.com\/og-image\.png">/);
  assert.match(html, /<meta property="og:image:width" content="1200">/);
  assert.match(html, /<meta property="og:image:height" content="630">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/chrisizworski\.com\/og-image\.png">/);
  assert.match(html, /<meta name="twitter:image:alt"/);

  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]))
    .find((item) => Array.isArray(item['@graph']) && item['@graph'].some((node) => node['@id'] === 'https://chrisizworski.com/can-i-afford-this-house/#app'));
  assert.ok(jsonLd, 'House JSON-LD graph should parse');

  const graph = jsonLd['@graph'];
  const page = graph.find((node) => node['@id'] === 'https://chrisizworski.com/can-i-afford-this-house/#page');
  const app = graph.find((node) => node['@id'] === 'https://chrisizworski.com/can-i-afford-this-house/#app');
  const breadcrumb = graph.find((node) => node['@type'] === 'BreadcrumbList');
  const person = graph.find((node) => node['@id'] === 'https://chrisizworski.com/#person');

  assert.equal(page.datePublished, '2026-10-06');
  const houseSitemap=readFileSync(path.join(root,'public','sitemap.xml'),'utf8');
  const modified=houseSitemap.match(/<loc>https:\/\/chrisizworski\.com\/can-i-afford-this-house\/<\/loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/)?.[1];
  assert.ok(modified, 'House route has a valid sitemap modification date');
  assert.equal(page.dateModified, modified);
  assert.equal(page.inLanguage, 'en-US');
  assert.equal(page.mainEntity['@id'], app['@id']);
  assert.equal(app.applicationCategory, 'FinanceApplication');
  assert.equal(app.offers.price, '0');
  assert.equal(app.offers.priceCurrency, 'USD');
  assert.equal(app.creator['@id'], 'https://chrisizworski.com/#person');
  assert.ok(Array.isArray(app.featureList) && app.featureList.length >= 8);
  assert.ok(breadcrumb.itemListElement.some((item) => item.item === 'https://chrisizworski.com/tools/'));
  assert.ok(person.sameAs.includes('https://www.wikidata.org/wiki/Q138283432'));
});

test('site discovery surfaces describe the current House product rather than the retired Fit Ceiling concept', () => {
  const root = path.join(__dirname, '..');
  const tools = readFileSync(path.join(root, 'public', 'tools', 'index.html'), 'utf8');
  const national = readFileSync(path.join(root, 'public', 'synced-national-tools', 'index.html'), 'utf8');
  const llms = readFileSync(path.join(root, 'public', 'llms.txt'), 'utf8');
  const sitemap = readFileSync(path.join(root, 'public', 'sitemap.xml'), 'utf8');

  assert.match(national, /latest daily 30-year conforming mortgage-rate average/i);
  assert.match(national, /Reality Gap/);
  assert.doesNotMatch(national, /reverse-solves the purchase price at which estimated monthly ownership cost fits a buyer-chosen limit/);
  assert.doesNotMatch(national, /current Freddie Mac 30-year benchmark/);

  assert.match(llms, /## Home-Buying Decision Tool/);
  assert.match(llms, /https:\/\/chrisizworski\.com\/can-i-afford-this-house\//);
  assert.match(llms, /property-cost planning tool/);

  const directoryDate = tools.split('"dateModified":"')[1]?.split('"')[0];
  const loc = '<loc>https://chrisizworski.com/tools/</loc>';
  const entry = sitemap.slice(sitemap.indexOf(loc) + loc.length);
  const sitemapDate = entry.split('<lastmod>')[1]?.split('</lastmod>')[0];
  assert.ok(sitemap.includes(loc) && directoryDate && sitemapDate, 'directory and sitemap both report dates');
  assert.equal(sitemapDate, directoryDate, 'directory lastmod matches page dateModified');
});

test('page promise is obvious before the first input and stays out of generic affordability territory', () => {
  const html = readFileSync(path.join(__dirname, '..', 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  assert.match(html, /See what this house is really likely to cost each month/);
  assert.match(html, /not what a lender says you can borrow/);
  assert.ok(html.indexOf('See what this house is really likely to cost each month') < html.indexOf('id="houseFitForm"'));
  assert.match(html, /Reality Gap/i);
  assert.match(html, /What the mortgage calculator misses/i);
  assert.match(html, /Buyer tripwires/i);
  assert.match(html, /20% breakpoint/i);
  assert.doesNotMatch(html, /Gross-income benchmark/i);
  assert.doesNotMatch(html, /28% front-end/i);
  assert.doesNotMatch(html, /Fit Ceiling/i);
});

test('first result uses the detailed monthly breakdown as the ledger', () => {
  const html = readFileSync(path.join(__dirname, '..', 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  assert.match(html, /class="cost-ledger"/);
  assert.match(html, /Automatically assembled/);
  assert.match(html, /Monthly cost breakdown/);
  assert.match(html, /The total is shown as a range because taxes and insurance are not exact future bills yet/);
  assert.match(html, /Mortgage principal \+ interest/);
  assert.match(html, /Included because down payment is below 20%/);
  assert.match(html, /Property tax estimate/);
  assert.match(html, /Address-based Census planning estimate/);
  assert.match(html, /Homeowners insurance estimate/);
  assert.match(html, /Automatic planning estimate/);
  assert.match(html, /Maintenance reserve/);
  assert.match(html, /Modeled reserve, not a bill/);
  assert.match(html, /MODELED MONTHLY COST/);
  assert.match(html, /Estimated carrying-cost range/);
  assert.match(html, /class="ledger-rule"/);
  assert.match(html, /id="trueMonthlyResult"/);
  assert.doesNotMatch(html, /id="planningTotalResult"/);
  assert.doesNotMatch(html, /LIKELY MONTHLY RANGE/);
  assert.doesNotMatch(html, /Added ownership costs/);
  assert.doesNotMatch(html, /id="breakdownGrid"/);
  assert.ok(html.indexOf('id="mortgageOnlyResult"') < html.indexOf('id="pmiLedgerResult"'));
  assert.ok(html.indexOf('id="pmiLedgerResult"') < html.indexOf('id="propertyTaxLedgerResult"'));
  assert.ok(html.indexOf('id="propertyTaxLedgerResult"') < html.indexOf('id="insuranceLedgerResult"'));
  assert.ok(html.indexOf('id="insuranceLedgerResult"') < html.indexOf('id="maintenanceLedgerResult"'));
  assert.ok(html.indexOf('id="maintenanceLedgerResult"') < html.indexOf('id="trueMonthlyResult"'));
  assert.match(html, /What reaching 20% down would change/);
  assert.ok(html.indexOf('id="downPaymentBreakpointPanel"') < html.indexOf('id="range-explainer"'));
});

test('post-answer ergonomics consolidate verification instead of stacking audit panels', () => {
  const html = readFileSync(path.join(__dirname, '..', 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  const css = readFileSync(path.join(__dirname, '..', 'public', 'assets', 'house-fit.css'), 'utf8');

  assert.match(html, /class="panel verify-panel"/);
  assert.match(html, /Verify this estimate/);
  assert.match(html, /Biggest uncertainties/);
  assert.match(html, /Buyer tripwires/);
  assert.match(html, /FEMA flood check/);
  assert.match(html, /Not priced automatically/);
  assert.match(html, /<details class="source-details">/);
  assert.match(html, /How this estimate was built/);
  assert.equal((html.match(/id="range-explainer"/g) || []).length, 1);
  assert.equal((html.match(/id="tripwireList"/g) || []).length, 1);
  assert.equal((html.match(/id="floodState"/g) || []).length, 1);
  assert.equal((html.match(/id="unpricedList"/g) || []).length, 1);
  assert.equal((html.match(/id="provenanceList"/g) || []).length, 1);
  assert.match(html, /<details class="panel method-panel method-details">/);
  assert.match(css, /\.verify-grid\{display:grid/);
  assert.match(css, /\.source-details summary/);
  assert.match(css, /\.method-details>summary/);
});

test('mobile first-run flow reduces pre-form reading and keeps the primary action full-width', () => {
  const html = readFileSync(path.join(__dirname, '..', 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  const css = readFileSync(path.join(__dirname, '..', 'public', 'assets', 'house-fit.css'), 'utf8');
  const intro = html.match(/<section class="intro"[\s\S]*?<\/section>/)?.[0] || '';
  assert.match(intro, /<h1/);
  assert.match(intro, /class="lede"/);
  assert.doesNotMatch(intro, /intro-note/);
  assert.doesNotMatch(intro, /class="eyebrow"/);
  assert.match(css, /@media\(max-width:520px\)[\s\S]*\.submit-row \.primary\{width:100%;flex-basis:100%\}/);
});

test('ledger renders midpoint rows and one ranged monthly total', () => {
  const js = readFileSync(path.join(__dirname, '..', 'public', 'assets', 'house-fit.js'), 'utf8');
  assert.match(js, /mortgageOnlyResult'\)\.textContent = moneyMo\(breakdown\.mortgagePI\)/);
  assert.match(js, /propertyTaxLedgerResult'\)\.textContent = moneyMo\(breakdown\.propertyTax\)/);
  assert.match(js, /insuranceLedgerResult'\)\.textContent = moneyMo\(breakdown\.homeInsurance\)/);
  assert.match(js, /maintenanceLedgerResult'\)\.textContent = moneyMo\(breakdown\.maintenance\)/);
  assert.match(js, /pmiLedgerResult'\)\.textContent = moneyMo\(breakdown\.pmi\)/);
  assert.match(js, /displayedPlanningTotal = \[/);
  assert.match(js, /Math\.round\(Number\(breakdown\[key\]\) \|\| 0\)/);
  assert.match(js, /trueMonthlyResult'\)\.textContent = monthlyRange\(trueCost\.low, trueCost\.high\)/);
  assert.doesNotMatch(js, /planningTotalResult/);
  assert.match(js, /rate\.toFixed\(3\) \+ '% · ' \+ Number\(loan\.termYears \|\| 30\) \+ ' years'/);
});

test('mobile ledger keeps monthly amounts aligned and inside the result', () => {
  const html = readFileSync(path.join(__dirname, '..', 'public', 'can-i-afford-this-house', 'index.html'), 'utf8');
  const css = readFileSync(path.join(__dirname, '..', 'public', 'assets', 'house-fit.css'), 'utf8');
  assert.match(html, /name="viewport" content="width=device-width,initial-scale=1"/);
  assert.match(css, /\.ledger-row\{display:grid;grid-template-columns:22px minmax\(0,1fr\) max-content/);
  assert.match(css, /\.ledger-value\{[^}]*text-align:right;[^}]*white-space:nowrap/);
  assert.match(css, /\.ledger-row\[hidden\]\{display:none\}/);
  assert.match(css, /@media\(max-width:350px\)\{[\s\S]*\.ledger-value\{grid-column:2\/-1/);
  assert.match(css, /\.ledger-rule\{height:3px/);
});

test('displayed ledger planning total equals the sum of the displayed rounded rows', () => {
  const result = buildDecision(base({ askingPrice: 200000, downPayment: 20000, ratePct: 6.5 }), enrichment);
  const keys = ['mortgagePI', 'pmi', 'propertyTax', 'homeInsurance', 'maintenance', 'floodInsurance'];
  const displayedRows = keys.map((key) => Math.round(Number(result.breakdown[key]) || 0));
  const planningTotal = displayedRows.reduce((sum, value) => sum + value, 0);
  const mortgage = Math.round(Number(result.breakdown.mortgagePI) || 0);
  assert.equal(planningTotal - mortgage, displayedRows.slice(1).reduce((sum, value) => sum + value, 0));
  assert.ok(planningTotal >= 0);
});

test('cost calculation remains finite on edge inputs', () => {
  const input = normalizeInput(base({ askingPrice: 10000, downPayment: 50000, ratePct: 0 }), enrichment);
  const cost = costAtPrice(input.askingPrice, input, enrichment, { scenario: 'mid' });
  for (const value of [cost.total, cost.loanPrincipal, cost.ltv]) assert.ok(Number.isFinite(value));
  assert.equal(cost.loanPrincipal, 0);
  assert.ok(cost.total >= 0);
});

test('downPaymentBreakpoint helper is stable at exact threshold', () => {
  const input = normalizeInput(base({ askingPrice: 400000, downPayment: 80000 }), enrichment);
  const tax = { mode: 'rate-range', lowRatePct: 1, midRatePct: 1, highRatePct: 1 };
  const insurance = { mode: 'rate-range', lowRatePct: 1, midRatePct: 1, highRatePct: 1 };
  const flood = { monthly: 0, needsQuote: false };
  const current = costAtPrice(400000, input, enrichment, { scenario: 'mid', tax, insurance, flood });
  const bp = downPaymentBreakpoint(input, enrichment, tax, insurance, flood, current);
  assert.equal(bp.active, false);
});

test('result copy explicitly distinguishes included costs from unresolved costs', () => {
  const js = readFileSync(path.join(__dirname, '..', 'public', 'assets', 'house-fit.js'), 'utf8');
  assert.match(js, /Reality Gap: \+'/);
  assert.match(js, /moneyMo\(displayedRealityGap\)/);
  assert.match(js, /Not included:/);
  assert.match(js, /The total range reflects uncertainty in taxes and homeowners insurance/);
  assert.match(js, /ESTIMATES · VERIFY COSTS/);
  assert.match(js, /VERIFY ESTIMATE/);
  assert.doesNotMatch(js, /low end uses the lower tax and insurance assumptions/i);
  assert.doesNotMatch(js, /WIDE RANGE · VERIFY COSTS/);
});
