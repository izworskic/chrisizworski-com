const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const read = p => readFileSync(join(__dirname, '..', p), 'utf8');

const html = read('public/mackinac-bridge-tolls/index.html');
const benchmark = JSON.parse(read('benchmarks/transport-365-growth.json'));
const toll = benchmark.experiments.find(x => x.id === 'mackinac-toll-price-led-ctr');
const meta = (name) => html.match(new RegExp('<meta name="' + name + '" content="([^"]+)"'))?.[1];
const property = (name) => html.match(new RegExp('<meta property="' + name + '" content="([^"]+)"'))?.[1];
const title = html.match(/<title>([^<]+)<\/title>/)?.[1];

test('Calculator-led toll search result preserves the tool and publisher, without keyword stuffing', () => {
  assert.equal(title, 'Mackinac Bridge Toll Calculator: How to Pay | Chris Izworski');
  assert.ok(title.length <= 60);
  assert.equal(title, toll.treatment.title);
  assert.equal(meta('description'), toll.treatment.metaDescription);
  assert.ok(meta('description').length <= 155);
  assert.doesNotMatch(meta('description'), /\$\d/, 'the result must not answer the bare fare; the fare stays on the page');
  assert.doesNotMatch(title, /\$\d/, 'the title must not answer the bare fare');
  assert.match(meta('description'), /car, RV or trailer by axle/);
  assert.match(meta('description'), /how to pay: cash, card, Apple Pay or MacPass/);
  assert.equal(property('og:title'), title);
  assert.equal(meta('twitter:title'), title);
  assert.equal(property('og:description'), meta('description'));
  assert.equal(meta('twitter:description'), meta('description'));
});

test('Official rate proof and callable calculator remain in server-rendered page', () => {
  assert.match(html, /<h1>Mackinac Bridge Toll 2026: \$4 for a Passenger Car<\/h1>/);
  assert.ok(html.includes(toll.treatment.firstAnswer), "The approved one-way/round-trip answer remains in server-rendered HTML");
  assert.match(html, /Passenger vehicles are \$2 per axle/);
  assert.match(html, /Motorhomes and other vehicles outside the passenger classification are \$5 per axle/);
  assert.match(html, /id="guideTollClass"/);
  assert.match(html, /id="guideLeadAxles"/);
  assert.match(html, /id="guideTowedAxles"/);
  assert.match(html, /id="guideTollTotal"/);
  assert.match(html, /id="guideCardOne"/);
  assert.match(html, /id="guideCardReturn"/);
  assert.match(html, /id="guideMacPassExample"/);
  assert.match(html, /src="\/assets\/mackinac-toll-calculator\.js\?v=20261207-quote"/);
  assert.match(html, /https:\/\/www\.mackinacbridge\.org\/fares-traffic\/fare-schedule\//);
  assert.match(html, /MacPass passenger vehicles not towing a trailer can qualify for a \$0 return crossing/);
});

test('Canonical, creator identity, structured data and sitemap stay aligned', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/mackinac-bridge-tolls\/">/);
  assert.match(html, /https:\/\/chrisizworski\.com\/#person/);
  assert.match(html, /<a href="https:\/\/chrisizworski\.com\/chris-izworski\/">Chris Izworski<\/a>/);
  const pageDate = html.match(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})"/)?.[1];
  assert.ok(pageDate && pageDate >= '2026-12-06', 'page date must include the calculator-first revision');
  assert.match(html, /"@type":"FAQPage"/);
  assert.match(html, /"name":"Mackinac Bridge Toll Calculator: How to Pay \| Chris Izworski"/);
  const sitemap = read('public/sitemap.xml');
  const sitemapDate = sitemap.match(/<loc>https:\/\/chrisizworski\.com\/mackinac-bridge-tolls\/<\/loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/)?.[1];
  assert.equal(sitemapDate, pageDate, 'canonical sitemap lastmod must equal the source date');
});

test('Toll-specific production smoke is scoped and confirms clean plus cache-busted traffic', () => {
  const action = read('.github/workflows/mackinac-toll-production-smoke.yml');
  assert.match(action, /workflow_dispatch:/);
  assert.match(action, /public\/mackinac-bridge-tolls\/\*\*/);
  assert.match(action, /for attempt in \$\(seq 1 32\)/);
  assert.match(action, /"\$clean" == \*"\$expected"\*/);
  assert.match(action, /"\$bust" == \*"\$expected"\*/);
  // Keep the post-deploy check aligned with the approved search result and on-page fare.
  for (const [key, value] of Object.entries({
    expected: `<title>${toll.treatment.title}</title>`,
    expected_desc: `<meta name="description" content="${toll.treatment.metaDescription}">`,
    fare: toll.treatment.firstAnswer
  })) {
    assert.ok(action.includes(`${key}='${value}'`), `stale production check for ${key}`);
    for (const response of ['clean', 'bust']) {
      assert.ok(action.includes(`"$${response}" == *"$${key}"*`), `${response} must verify ${key}`);
    }
  }
  assert.doesNotMatch(action, /\n\s*schedule:/);
});
