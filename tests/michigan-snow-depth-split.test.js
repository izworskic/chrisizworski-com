const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
const michigan=fs.readFileSync(path.join(root,'public/michigan-snow-depth/index.html'),'utf8');

test('Michigan snow depth has its own canonical decision page',()=>{
  assert.ok(michigan.includes('<link rel="canonical" href="https://chrisizworski.com/michigan-snow-depth/">'));
  assert.ok(michigan.includes('id="goodSnowForm"'));
  assert.ok(michigan.includes('Where Is the Good Snow?'));
  assert.ok(michigan.includes('national-snowpack-melt.vercel.app/assets/michigan-good-snow.js'));
  assert.ok(michigan.includes('href="/national-tools/snow/"'));
});

test('Michigan page does not claim national coverage',()=>{
  assert.ok(michigan.includes('Michigan winter trip finder'));
  assert.ok(michigan.includes('reachable Michigan snow field'));
  assert.doesNotMatch(michigan,/U\.S\. winter trip finder|nationwide good snow finder/i);
});

test('snow-depth entry aligns the search intent with actual available evidence and drive choices',()=>{
  assert.match(michigan, /<title>Michigan Snow Depth Map &amp; Snow Finder \| Chris Izworski<\/title>/);
  assert.match(michigan, /<h1>Michigan Snow Depth: Where Is the Good Snow\?<\/h1>/);
  assert.match(michigan, /snow on the ground in Michigan today or this weekend/);
  assert.match(michigan, /NOAA\/NOHRSC modeled snow depth with nearby measured reports/);
  assert.match(michigan, /2 to 5 hour drive/);
  assert.match(michigan, /<option value="2">2 hours<\/option>/);
  assert.match(michigan, /Snow depth estimates do not establish safe access or groomed trail conditions/);
  assert.match(michigan, /<noscript>[\s\S]*?https:\/\/www\.nohrsc\.noaa\.gov\//);
});
