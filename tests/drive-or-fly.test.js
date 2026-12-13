const test = require('node:test');
const assert = require('node:assert/strict');
const compare = require('../public/drive-or-fly-calculator/trip.js');
const example = {people:2,miles:900,mpg:24,gas:3.60,tolls:50,rooms:160,wear:0,airTime:12,fees:60,ground:90,fare:240};

test('only distance doubles, extras stay with the group', () => {
  const {road, fuel, first, second} = compare(example);
  assert.equal(fuel,27000);
  assert.equal(road,48000);
  assert.equal(first.cost,63000);
  assert.equal(first.limit,16500);
  assert.equal(second,null);
});
test('whole-cent fare ceiling is affordable, one more cent is not', () => {
  for (let people=1;people<=12;people++) {
    const trip = {...example,people,tolls:49.99};
    const {road, first} = compare(trip);
    const bill = cents => compare({...trip,fare:cents/100}).first.cost;
    assert.ok(bill(first.limit)<=road);
    assert.ok(bill(first.limit+1)>road);
  }
});
test('second itinerary has independent costs, including an impossible fare target', () => {
  const {first,second} = compare({...example,another:true,fareB:0,feesB:0,groundB:480.01,timeB:17});
  assert.equal(first.cost,63000);
  assert.equal(second.limit,-1);
  assert.equal(second.cost,48001);
  assert.equal(second.hours,17);
});
test('page keeps one loader, creator, canonical and fallback arithmetic', () => {
  const html = require('node:fs').readFileSync(require.resolve('../public/drive-or-fly-calculator/index.html'),'utf8');
  assert.equal(html.match(/adsbygoogle\.js/g).length,1);
  assert.ok(html.includes('https://chrisizworski.com/#person'));
  assert.ok(html.includes('rel="canonical" href="https://chrisizworski.com/drive-or-fly-calculator/"'));
  assert.ok(html.includes('A $165 ticket would tie.'));
});
