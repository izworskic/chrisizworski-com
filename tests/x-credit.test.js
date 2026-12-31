const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const xPreview = require('../lib/x-preview.js');
const byRoute = require('../lib/x-previews.json');
const cards = require('../config/x-cards.json');
test('X has one branded large card with alt text and leaves the original picture credited', async () => {
  const {creditMetadata} = await import('../lib/creator-metadata.mjs');
  for (const route of Object.keys(byRoute)) {
    const url = 'https://chrisizworski.com' + route;
    const original = '<meta property="og:image" content="original.jpg"><meta property="og:image:alt" content="Photo by A. Smith">';
    const page = '<head><title>Tool</title><link rel="canonical" href="'+url+'"><meta name="description" content="Tool.">'+original+
      '<meta name="twitter:image" content="original.jpg"><meta name="twitter:card" content="summary"></head><body>unchanged</body>';
    const out = creditMetadata(page);
    const card = xPreview(url);
    assert.ok(out.includes(original) && out.includes(card.image),route);
    assert.match(out,/name="twitter:image:alt" content="[^"]*Chris Izworski/);
    assert.ok(out.includes('content="summary_large_image"'));
    assert.equal(out.split('name="twitter:image"').length,2);
    assert.equal(creditMetadata(out),out);
    assert.ok(cards[byRoute[route][0]]);
  }
  assert.equal(xPreview('https://example.org/tools/'),null);
});
test('All static X cards are JPEGs in the deployment tree', () => {
  for(const key of Object.keys(cards)){
    const bytes=fs.readFileSync('public/assets/x-cards/'+key+'-chris-izworski.jpg');
    assert.ok(bytes.length < 5000000 && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length-2) === 0xffd9,key);
  }
});
