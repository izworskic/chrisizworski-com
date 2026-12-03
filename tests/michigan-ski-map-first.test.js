'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const test=require('node:test');
const source=fs.readFileSync('scripts/generate-michigan-ski-pages.mjs','utf8');
const raw=fs.readFileSync('public/michigan-ski-hills/index.html','utf8');
const css=fs.readFileSync('public/assets/michigan-ski.css','utf8');
function before(s,left,right){
 const a=s.indexOf(left),b=s.indexOf(right);
 assert.ok(a>=0&&b>a,left+' should precede '+right);
}
test('Ski Hills puts the status answer and map before extended operator and trip planning',()=>{
 for(const s of [source,raw]){
  before(s,'id="ski-open-count"','id="ski-point-map"');
  before(s,'id="ski-map-reset"','id="ski-point-map"');
  before(s,'id="ski-point-map"','id="ski-operating-reports"');
  before(s,'id="ski-operating-reports"',s===source?' operatorPilot()+':'id="ski-operator-pilot-title"');
  assert.match(s,/<noscript><p data-ski-map-noscript>Interactive resort map unavailable without JavaScript.*?#ski-operating-reports/);
  for(const id of ['ski-open-count','ski-point-map','ski-operating-reports','ski-map-title','ski-resort-carousel','region']){
   assert.equal(s.split('id="'+id+'"').length,2,id);
  }
 }
 before(source,'id="ski-operating-reports"','id="ski-decision"');
 before(source,'id="ski-point-map"','id="ski-adults"');
 assert.match(raw,/<link rel="canonical" href="https:\/\/chrisizworski\.com\/michigan-ski-hills\/">/);
 assert.match(raw,/href="\/lake-effect-snow\/"/);
 assert.match(raw,/<script defer src="\/assets\/michigan-ski-map\.js\?/);
});

test('early map shell occupies space before JS but preserves an explicit no-JS alternative',()=>{
 assert.doesNotMatch(css,/html:not\(\.ski-js\) \.ski-map-explorer\{display:none\}/);
 assert.match(css,/html:has\(\[data-ski-map-noscript\]\) \.ski-map-explorer\{display:none\}/);
 assert.match(css,/\.ski-map-explorer \.ski-point-map\{min-height:/);
});
