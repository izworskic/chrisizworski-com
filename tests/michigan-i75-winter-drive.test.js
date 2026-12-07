'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const { readWeather, readBridge, displayDeadline, expiry } = require('../public/assets/michigan-i75-winter-drive.js');

const now = Date.parse('2026-12-03T17:00:00Z');
const current = new Date(now).toISOString();
const future = new Date(now + 60 * 60_000).toISOString();
const older = new Date(now - 60_000).toISOString();
const fixture = (id, ugc, patch={}) => ({id,properties:{
  id,event:'Winter Storm Warning',status:'Actual',messageType:'Alert',geocode:{UGC:ugc},
  severity:'Severe',sent:older,expires:future,...patch
}});
const pack = (...features) => ({type:'FeatureCollection',features});
const segment = (rows,id) => rows.find(r => r.id === id);
const verifiedAt = ago => ({state:'verified',source:'scheduled',checked_at:new Date(now-ago).toISOString(),
  fresh_until:new Date(now-ago+6*60_000).toISOString()});
const official = {fetched_at:current,official:{available:true,title:'Escort required',level:'escort',
  message:'High-profile vehicles must wait for an escort.',updated_text:'Dec 3 2026 11:32 AM',verification:verifiedAt(30_000)}};

test('county and forecast-zone records inform only the marked I-75 sections', () => {
  const rows = readWeather(pack(
    fixture('west',['MIZ034']),
    fixture('split',['MIC031','MIC017','MIZ004']),
    fixture('unrelated',['MIZ004'],{event:'Blizzard Warning'})
  ),now);
  assert.deepEqual(rows.map(r => [r.id,r.alerts.length]), [['bay',1],['west',1],['north',0],['straits',1]]);
  assert.equal(segment(rows,'north').partial,false);
});

test('affectedZones fallback; safety and freshness guards preserve explicit unknown', () => {
  const rows = readWeather(pack(
    fixture('zone',[],{affectedZones:['https://api.weather.gov/zones/forecast/MIZ028']}),
    fixture('bad',['MIC017'],{expires:'unknown'}),
    fixture('expired',['MIC129'],{sent:'2026-12-03T14:00:00Z',expires:'2026-12-03T15:00:00Z'}),
    fixture('test',['MIC031'],{status:'Test'}),
    fixture('smoke',['MIC031'],{event:'Air Quality Alert'}),
    fixture('ended',['MIZ017'],{sent:'2026-12-03T14:00:00Z',ends:older}),
    fixture('cancel',['MIC031'],{messageType:'Cancel'})
  ),now);
  assert.equal(segment(rows,'north').alerts[0].event,'Winter Storm Warning');
  assert.equal(segment(rows,'bay').partial,true);
  assert.equal(segment(rows,'west').alerts.length,0);
  assert.equal(segment(rows,'straits').alerts.length,0);
  assert.equal(readWeather(pack(fixture('no-zone',[])),now),null);
  assert.equal(readWeather({...pack(),pagination:{next:'cursor'}},now),null);
  assert.equal(readWeather({features:[]},now),null);
  assert.equal(readWeather(pack(),now).every(r => !r.partial && !r.alerts.length),true);
});

test('severe verified alerts sort ahead of later lesser alerts; duplicate identifiers collapse', () => {
  const p=fixture('one',['MIZ048'],{headline:'Original'});
  const rows=readWeather(pack(p,fixture('one',['MIZ048'],{headline:'Updated',sent:current}),
    fixture('two',['MIZ048'],{event:'Wind Advisory',severity:'Minor',sent:current})),now);
  assert.deepEqual(segment(rows,'bay').alerts.map(x=>x.headline),['Updated','']);
});

test('bridge report requires explicit fresh official status and original issue text', () => {
  assert.match(readBridge(official,now).message,/escort/);
  assert.equal(readBridge(official,now+expiry),null);
  assert.equal(readBridge({...official,official:{...official.official,level:'unknown'}},now),null);
  assert.equal(readBridge({...official,official:{...official.official,available:false}},now),null);
  assert.equal(readBridge({...official,official:{...official.official,updated_text:null}},now),null);
  assert.equal(readBridge({fetched_at:current,current_wind:{gust_mph:64}},now),null);
  // The /api/mackinac verification contract (#2184): only a verified check inside its window counts.
  const {verification:_v, ...unverified} = official.official;
  assert.equal(readBridge({...official,official:unverified},now),null,'no verification block, no report');
  assert.equal(readBridge({...official,official:{...official.official,retrieval:'authority-last-good',read_at:current,
    verification:{state:'unconfirmed',reason:'latest-check-failed'}}},now),null,'a reference-only report is never current');
  assert.equal(readBridge({...official,official:{...official.official,verification:verifiedAt(6*60_000+1000)}},now),null,'past the 6-minute window');
  assert.equal(readBridge(official,now).checked,now-30_000);
});

test('the check expires at the earliest shown source deadline, never a fresh five minutes for cached evidence', () => {
  const west=segment(readWeather(pack(fixture('near',['MIZ035'],{expires:new Date(now+30_000).toISOString()})),now),'west');
  const cached=readBridge({...official,fetched_at:new Date(now-4*60_000).toISOString(),
    official:{...official.official,verification:verifiedAt(4.5*60_000)}},now);
  assert.equal(displayDeadline(null,cached,now),now+60_000);
  assert.equal(displayDeadline([west],cached,now),now+30_000);
  assert.equal(displayDeadline([west],null,now),now+30_000);
  assert.equal(displayDeadline(null,null,now),now+expiry);
  // A just-fetched response resting on an older check expires with that check's window.
  const lateCheck=readBridge({...official,official:{...official.official,verification:verifiedAt(5.5*60_000)}},now);
  assert.equal(displayDeadline(null,lateCheck,now),now+30_000);
});

test('canonical, byline and official links remain crawlable before JS; no safe-route claim', () => {
  const html = fs.readFileSync('public/michigan-winter-weekends/index.html','utf8');
  const block = html.split('id="i75-winter-drive"')[1].split('</section>')[0];
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/michigan-winter-weekends\/">/);
  assert.match(html, /<p class="ed-byline">By Chris Izworski<\/p>/);
  assert.match(html, /href="#i75-winter-drive">Check the I/);
  assert.equal([...block.matchAll(/MiDrive\/map\?cameras=true/g)].length,4);
  assert.match(block,/Mackinac Bridge restrictions/);
  assert.match(block,/does not confirm that a road is clear/);
  assert.match(block,/vehicle restrictions/);
  assert.match(block,/^.{0,1800}data-drive-refresh hidden/s);
  assert.doesNotMatch(block,/safety score|road is safe/i);
});
